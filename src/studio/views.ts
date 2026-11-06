// The views the hologram offers for a piece, with the render request each needs. Pure. View keys and request bodies
// follow the server's (vlm-v2 apps/server/src/studio/designs.ts viewKey/setViewKey, routes/studio.ts renders/set-renders).
import type { DesignDetail } from '../api/types'

export type ViewCheck = { emote: string; bodyShape: 'male'; outfit: 'default' }

export type ViewChoice = {
  key: string
  label: string
  request: { route: 'renders' | 'set-renders'; body: object } | null
  walkThrough?: true
  /** An emote view the visitor can mark "Looks fine" or report clipping on (a set view: the server checks those). */
  check?: ViewCheck
}

export const BASE_EMOTES = ['idle', 'wave', 'dance', 'clap', 'walk', 'run', 'jump'] as const
export const OWN_EMOTE = 'own'

const MALE = 'male' as const
const DEFAULT = 'default' as const
const title = (s: string) => s[0].toUpperCase() + s.slice(1)

export function viewChoices(detail: DesignDetail, pieceCategory: string): ViewChoice[] {
  const kind = detail.design.kind
  if (!detail.pieces.some((p) => p.category === pieceCategory)) return []
  const category = pieceCategory

  if (kind === 'scene') {
    const inspect: ViewChoice = { key: 'orbit-scene', label: 'Inspect', request: { route: 'renders', body: { category, mode: 'orbit' } } }
    if (category === 'building') return [inspect, { key: 'tour', label: 'Walk through it', request: null, walkThrough: true }]
    return [inspect, { key: 'scale', label: 'Scale', request: { route: 'renders', body: { category, mode: 'scale' } } }]
  }

  if (kind === 'emote') {
    return [
      { key: `emote-${MALE}-${DEFAULT}`, label: 'On avatar', request: { route: 'renders', body: { category: 'emote', bodyShape: MALE, outfit: DEFAULT, emote: null } } },
      {
        key: `walk-${MALE}-${DEFAULT}-${OWN_EMOTE}`, label: 'Your emote',
        request: { route: 'set-renders', body: { bodyShape: MALE, outfit: DEFAULT, emote: null } },
        check: { emote: OWN_EMOTE, bodyShape: MALE, outfit: DEFAULT },
      },
    ]
  }

  // Emotes are checked with every piece worn, as on the website (EmotesStep.tsx): set views, whatever the piece count
  return [
    { key: `orbit-${MALE}`, label: 'Inspect', request: { route: 'renders', body: { category, bodyShape: MALE, mode: 'orbit' } } },
    { key: `spin-${MALE}-${DEFAULT}`, label: 'On avatar', request: { route: 'renders', body: { category, bodyShape: MALE, outfit: DEFAULT, emote: null } } },
    ...BASE_EMOTES.map((emote): ViewChoice => ({
      key: `walk-${MALE}-${DEFAULT}-${emote}`, label: title(emote),
      request: { route: 'set-renders', body: { bodyShape: MALE, outfit: DEFAULT, emote } },
      check: { emote, bodyShape: MALE, outfit: DEFAULT },
    })),
  ]
}

export type ViewStatus =
  | { state: 'ready'; urls: string[] }
  /** A ready set view: its urls come from POSTing set-renders. `id` changes when the render does. */
  | { state: 'fetch_urls'; id: string }
  | { state: 'rendering' | 'failed' | 'missing' | 'link' }

export function viewStatus(detail: DesignDetail, choice: ViewChoice, pieceCategory: string): ViewStatus {
  if (choice.walkThrough) return { state: 'link' }
  if (choice.request?.route === 'set-renders') {
    const v = detail.set.views[choice.key]
    if (!v) return { state: 'missing' }
    if (v.status === 'ready') return { state: 'fetch_urls', id: `${detail.set.revisions}/${choice.key}/${v.renderedAt}` }
    return { state: v.status === 'failed' ? 'failed' : 'rendering' }
  }
  const v = detail.pieces.find((p) => p.category === pieceCategory)?.renders[choice.key]
  if (!v) return { state: 'missing' }
  if (v.status === 'ready') return v.urls.length > 0 ? { state: 'ready', urls: v.urls } : { state: 'missing' }
  return { state: v.status === 'failed' ? 'failed' : 'rendering' }
}

/** Which render a request belongs to: a set view to the design's set of revisions, a piece view to that piece's revision. */
export function askKeyFor(detail: DesignDetail, choice: ViewChoice, pieceCategory: string): string {
  if (choice.request?.route === 'set-renders') return `set/${detail.design.id}/${detail.set.revisions}/${choice.key}`
  const revision = detail.pieces.find((p) => p.category === pieceCategory)?.revision?.number ?? null
  return `piece/${detail.design.id}/${pieceCategory}/${choice.key}/${revision}`
}

/**
 * What the hologram should POST for the view on screen, once per render: a missing view's request, or a ready set
 * view's urls. A failed view is asked for again only when picked again; a failed urls fetch on the next poll or pick.
 */
export class ViewAsks {
  private asked = new Set<string>()
  private failedUrls = new Set<string>()

  /** The key to ask under (now marked as asked), or null when there is nothing to ask. */
  next(detail: DesignDetail, choice: ViewChoice, pieceCategory: string, opts: { building: boolean; retry: boolean; haveUrls: string | null }): string | null {
    const s = viewStatus(detail, choice, pieceCategory)
    let key: string
    if (s.state === 'fetch_urls') {
      if (opts.haveUrls === s.id) return null
      key = `urls/${s.id}`
    } else if (!opts.building && (s.state === 'missing' || (s.state === 'failed' && opts.retry))) {
      key = askKeyFor(detail, choice, pieceCategory)
    } else return null
    if (opts.retry) this.asked.delete(key)
    if (this.asked.has(key)) return null
    this.asked.add(key)
    return key
  }

  /** The ask under `key` went wrong. A urls fetch is tried again after the next poll; a render request on a pick. */
  failed(key: string): void {
    if (key.startsWith('urls/')) this.failedUrls.add(key)
  }

  /** A poll came in: failed urls fetches may go again. */
  polled(): void {
    this.failedUrls.forEach((k) => this.asked.delete(k))
    this.failedUrls.clear()
  }
}

export type CheckUi = {
  fixing: boolean
  fineDisabled: boolean
  clipDisabled: boolean
  state: 'unchecked' | 'fine' | 'clipping' | 'fixing'
  lines: string[]
}

export const FIXING_TEXT = 'Being fixed… The agent is looking at frames of this emote. It renders again when it’s done.'
export const WAIT_TO_REPORT = 'You can report clipping once the agent has finished.'
export const fixesLeftText = (n: number) => `${n} free fix${n === 1 ? '' : 'es'} left for this emote`

/** Looks fine / I see clipping as on the website's EmotesStep: disabled until the view shows, clipping also while a prompt runs. */
export function checkUi(detail: DesignDetail, choice: ViewChoice, opts: { ready: boolean; sending: boolean }): CheckUi | null {
  const c = choice.check
  if (!c) return null
  const busy = detail.activeJob?.type === 'prompt'
  const fixing = busy && detail.activeJob?.fixClipping?.emote === c.emote
  const checked = detail.set.checks.find((x) => x.emote === c.emote && x.bodyShape === c.bodyShape)?.state
  const state = fixing ? 'fixing' : checked === 'fine' || checked === 'clipping' ? checked : 'unchecked'
  if (fixing) return { fixing, fineDisabled: true, clipDisabled: true, state, lines: [FIXING_TEXT] }
  const lines = [fixesLeftText(detail.set.freeFixesLeft[c.emote] ?? 0)]
  if (busy && opts.ready) lines.push(WAIT_TO_REPORT)
  return { fixing, fineDisabled: !opts.ready || opts.sending, clipDisabled: !opts.ready || opts.sending || busy, state, lines }
}
