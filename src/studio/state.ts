// What the studio is doing, from API state. Pure: no ECS.
import type { ApiResult, SignInResult } from '../api/client'
import type { DesignDetail, Message, Usage } from '../api/types'

export type Retry = 'resend' | 'continue' | 'fix_checks' | null

export type StudioView =
  | { stage: 'signing_in' | 'guest' | 'not_studio' | 'paused' | 'unavailable' | 'no_design' | 'thinking' | 'needs_input' | 'ready' | 'finalized' }
  | { stage: 'building'; phase: string | null; progress: string[] }
  | { stage: 'failed'; retry: Retry }

export function viewOf(input: { signIn: SignInResult | null; usage: ApiResult<Usage> | null; detail: DesignDetail | null }): StudioView {
  const { signIn, usage, detail } = input
  if (signIn === null) return { stage: 'signing_in' }
  if (signIn === 'guest') return { stage: 'guest' }
  if (signIn === 'not_studio') return { stage: 'not_studio' }
  if (signIn === 'unavailable') return { stage: 'unavailable' }
  if (usage === null) return { stage: 'signing_in' }
  if (!usage.ok) return { stage: 'unavailable' }
  // A per-account pause: prompts are blocked, but finalize and download still work (stage-independent buttons)
  if (usage.body.paused) return { stage: 'paused' }
  if (detail === null) return { stage: 'no_design' }

  // A prompt in flight comes first: revising a finalized design shows the build, not the finalized stage
  const job = detail.activeJob
  if (job && job.type === 'prompt') {
    return job.phase === null ? { stage: 'thinking' } : { stage: 'building', phase: job.phase, progress: job.progress }
  }

  const revised = detail.pieces.filter((p) => p.revision)
  if (isFinalized(detail)) return { stage: 'finalized' }

  switch (detail.lastPrompt?.outcome) {
    case 'needs_input':
      if (newestAgentHasProposal(detail.messages)) return { stage: 'needs_input' }
      break
    case 'error':
    case 'timeout':
      return { stage: 'failed', retry: 'resend' }
    case 'ceiling':
    case 'turns':
      return { stage: 'failed', retry: 'continue' }
  }

  if (revised.some((p) => p.revision!.checker?.pass === false)) return { stage: 'failed', retry: 'fix_checks' }
  return revised.length > 0 ? { stage: 'ready' } : { stage: 'no_design' }
}

/** Every piece with a revision has that revision's package ready. */
export function isFinalized(detail: DesignDetail): boolean {
  const revised = detail.pieces.filter((p) => p.revision)
  return revised.length > 0 && revised.every((p) => p.finalized.some((f) => f.revision === p.revision!.number && f.status === 'ready'))
}

function newestAgentHasProposal(messages: Message[]): boolean {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'agent') return messages[i].proposal !== null
  }
  return false
}

export function pollDelayMs(view: StudioView, detail: DesignDetail | null, checkoutOpen: boolean): 5000 | 30000 {
  if (checkoutOpen || view.stage === 'thinking' || view.stage === 'building') return 5000
  if (!detail) return 30000
  if (detail.activeJob) return 5000
  const moving = (v: { status: string; pending?: boolean }) => v.status === 'queued' || v.pending === true
  if (detail.pieces.some((p) => Object.values(p.renders).some(moving))) return 5000
  if (Object.values(detail.set.views).some(moving)) return 5000
  return 30000
}

const FULL_REREAD_MS = 45 * 60_000
export const needsFullReread = (lastFullAt: number, now: number): boolean => now - lastFullAt >= FULL_REREAD_MS

/** `<category>:<revision>` for each piece with a revision, sorted, joined with `|`. */
export function revisionKeyOf(detail: DesignDetail): string | null {
  const keys = detail.pieces.filter((p) => p.revision).map((p) => `${p.category}:${p.revision!.number}`).sort()
  return keys.length > 0 ? keys.join('|') : null
}

/** Says when Virvi should run out and present a design: once per new revision, and once on arrival. */
export class RevealTracker {
  private seen = new Map<string, string>()

  shouldReveal(designId: string, revisionKey: string | null, view: StudioView): boolean {
    if (view.stage !== 'ready' || revisionKey === null) return false
    if (this.seen.get(designId) === revisionKey) return false
    this.seen.set(designId, revisionKey)
    return true
  }
}

/** Page 0 is the newest `size` messages, oldest first within the page. */
export function pageMessages(messages: Message[], page: number, size = 6): { items: Message[]; hasEarlier: boolean; hasLater: boolean } {
  const last = Math.max(0, Math.ceil(messages.length / size) - 1)
  const p = Math.min(Math.max(0, Math.floor(page)), last)
  const end = messages.length - p * size
  const start = Math.max(0, end - size)
  return { items: messages.slice(start, end), hasEarlier: start > 0, hasLater: p > 0 }
}
