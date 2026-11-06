// The poll loop, run from an engine system: sign in, then read usage, designs and the active design at the website's
// cadence. No ECS imports: the clock hands it a per-frame callback, so tests drive it with a fake one.
import type { ApiResult, SignInResult, StudioClient } from '../api/client'
import type { DesignDetail, PublicDesign, Usage } from '../api/types'
import { needsFullReread, pollDelayMs, viewOf, type StudioView } from './state'

export type LoopState = { view: StudioView; detail: DesignDetail | null; usage: Usage | null; designs: PublicDesign[]; activeDesignId: string | null }

export type LoopClient = Pick<StudioClient, 'signIn' | 'hasToken' | 'renewIfDue' | 'usage' | 'designs' | 'design'>
export type LoopClock = { now(): number; onTick(fn: () => void): void }

export interface StudioLoop {
  state(): LoopState
  /** Make `id` the active design and read it on the next frame. */
  select(id: string | null): void
  /** Poll on the next frame; `full` re-reads usage and the design list too (after a send or a new design). */
  refresh(opts?: { full?: boolean }): void
  /** A checkout is open on the website: poll every 5 s. */
  setCheckoutOpen(open: boolean): void
  /** A top-up checkout is open: poll every 5 s and re-read usage on each poll. */
  watchUsage(open: boolean): void
  /** Resolves when the poll in flight (if any) is done. */
  settled(): Promise<void>
}

export const RETRY_MS = 30_000

/** Not archived, newest first. */
export const openDesigns = (designs: PublicDesign[]): PublicDesign[] =>
  designs.filter((d) => !d.archivedAt).sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))

export function startStudioLoop(client: LoopClient, onUpdate: (state: LoopState) => void, clock: LoopClock): StudioLoop {
  let signIn: SignInResult | null = null
  let usageResult: ApiResult<Usage> | null = null
  let detail: DesignDetail | null = null
  let designs: PublicDesign[] = []
  let activeDesignId: string | null = null
  let picked = false // the visitor chose the active design; keep it across full reads while it is open
  let needFull = true
  let needUsage = false
  let lastFullAt = 0
  let checkoutOpen = false
  let usageWatch = false
  let nextAt = 0
  let inFlight: Promise<void> | null = null
  let epoch = 0 // bumped by select: a step that started before it drops what it read
  let again = false // select or refresh during a step: poll again right after it

  const state = (): LoopState => ({
    view: viewOf({ signIn, usage: usageResult, detail }),
    detail,
    usage: usageResult?.ok ? usageResult.body : null,
    designs,
    activeDesignId,
  })
  const publish = () => onUpdate(state())

  async function step(): Promise<void> {
    const mine = epoch
    const stale = () => epoch !== mine
    // Also when the client lost its pass after a studio sign-in (a re-sign inside it came back guest or not_studio)
    if (signIn !== 'studio' || !client.hasToken()) {
      signIn = await client.signIn()
      if (signIn !== 'studio') {
        usageResult = null
        detail = null
        publish()
        // A guest or a scene outside the studio never becomes the studio in this session; the server may come back
        nextAt = signIn === 'unavailable' ? clock.now() + RETRY_MS : Infinity
        return
      }
      needFull = true
    } else {
      await client.renewIfDue()
    }

    const full = needFull || needsFullReread(lastFullAt, clock.now())
    if (full || needUsage || usageWatch) {
      usageResult = await client.usage()
      needUsage = false
      if (!usageResult.ok) {
        publish()
        nextAt = clock.now() + RETRY_MS
        return
      }
    }
    if (stale()) return
    if (full) {
      const r = await client.designs()
      if (stale()) return
      if (!r.ok) throw new Error('designs')
      designs = openDesigns(r.body)
      if (!picked || !designs.some((d) => d.id === activeDesignId)) {
        activeDesignId = designs[0]?.id ?? null
        picked = false
      }
    }

    if (activeDesignId === null) {
      detail = null
      needFull = true // look for a design made on the website
      lastFullAt = clock.now()
    } else {
      const r = await client.design(activeDesignId)
      if (stale()) return
      if (!r.ok) {
        if (r.status !== 404) throw new Error('design')
        // Gone (deleted, or another account): start over from the design list
        activeDesignId = null
        picked = false
        detail = null
        needFull = true
        publish()
        nextAt = clock.now()
        return
      }
      if (detail?.activeJob && !r.body.activeJob) needUsage = true // a prompt was used, or given back
      detail = r.body
      if (full) { lastFullAt = clock.now(); needFull = false }
    }
    publish()
    nextAt = needUsage ? clock.now() : clock.now() + pollDelayMs(state().view, detail, checkoutOpen || usageWatch)
  }

  clock.onTick(() => {
    if (inFlight || clock.now() < nextAt) return
    again = false
    inFlight = step()
      .catch(() => { nextAt = clock.now() + RETRY_MS }) // the last state stands
      .finally(() => {
        inFlight = null
        if (again) nextAt = 0 // asked for during the step: don't wait out the delay it set
      })
  })

  return {
    state,
    select(id) { epoch++; activeDesignId = id; picked = id !== null; detail = null; nextAt = 0; again = true; if (id === null) needFull = true },
    refresh(opts) { if (opts?.full) needFull = true; nextAt = 0; again = true },
    setCheckoutOpen(open) { checkoutOpen = open; if (open) nextAt = Math.min(nextAt, clock.now() + 5000) },
    watchUsage(open) { usageWatch = open; if (open) nextAt = Math.min(nextAt, clock.now() + 5000) },
    settled: () => inFlight ?? Promise.resolve(),
  }
}
