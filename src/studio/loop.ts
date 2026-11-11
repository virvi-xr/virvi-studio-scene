// The poll loop, run from an engine system: sign in, then read usage, designs and the active design at the website's
// cadence. No ECS imports: the clock hands it a per-frame callback, so tests drive it with a fake one.
import type { ApiResult, SignInResult, StudioClient } from '../api/client'
import type { DesignDetail, MyInvite, People, PublicDesign, Usage } from '../api/types'
import { needsFullReread, pollDelayMs, viewOf, type StudioView } from './state'

export type LoopState = {
  view: StudioView
  detail: DesignDetail | null
  usage: Usage | null
  designs: PublicDesign[]
  activeDesignId: string | null
  /** Invites to the visitor, read every 60 s. A failed read keeps the last list. */
  invites: MyInvite[]
  /** The people on the active design; null until read, and after the design changes. */
  people: People | null
  /**
   * True for exactly one publish: the active design 404'd and was dropped. That publish carries the design landed on (its
   * detail and people), or no design when none is left; several losses before it are one.
   */
  lost: boolean
}

export type LoopClient = Pick<StudioClient, 'signIn' | 'hasToken' | 'renewIfDue' | 'usage' | 'designs' | 'design' | 'people' | 'myInvites'>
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
  /** Read the invites to the visitor on the next frame. */
  refreshInvites(): void
  /** Read the people on the active design on the next frame. */
  refreshPeople(): void
  /** The visitor accepted or declined this invite in-world: drop it from the list now, and keep it out of later reads. */
  answered(inviteId: string): void
  /** Resolves when the poll in flight (if any) is done. */
  settled(): Promise<void>
}

export const RETRY_MS = 30_000
export const INVITES_MS = 60_000

/** The member ids of a design, in one comparable string. */
const memberKey = (d: DesignDetail): string => d.members.map((m) => m.userId).sort().join(',')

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
  let invites: MyInvite[] = []
  let invitesDueAt = 0
  let people: People | null = null
  let peopleFor: string | null = null // the design `people` belongs to
  let peopleStale = false
  let lost = false
  let lostPending = false // a 404 dropped a design; announced with the next publish that has its replacement read
  const answeredIds = new Set<string>() // invites answered in-world this visit
  const lostIds = new Set<string>() // designs that 404'd this visit: never picked again on their own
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
    invites,
    people: peopleFor === activeDesignId ? people : null, // never another design's members
    lost,
  })
  const publish = () => onUpdate(state())
  /** Publish, with a pending loss announced in it. */
  const publishCarryingLost = () => {
    lost = lostPending
    lostPending = false
    publish()
    lost = false
  }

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

    // Invites to the visitor: studio sign-in only (we are past the check above), independent of the design
    if (clock.now() >= invitesDueAt) {
      invitesDueAt = clock.now() + INVITES_MS // before the await: a refreshInvites() during it stays asked for
      try {
        const r = await client.myInvites()
        if (r.ok) {
          const next = r.body.filter((i) => !answeredIds.has(i.id))
          // One left without an in-world answer (accepted on the website?): re-read the list so its design shows
          if (invites.some((i) => !next.some((n) => n.id === i.id))) needFull = true
          invites = next
        }
      } catch { /* keep the last list */ }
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
        activeDesignId = designs.find((d) => !lostIds.has(d.id))?.id ?? null
        picked = false
      }
    }

    if (activeDesignId === null) {
      detail = null
      people = null
      peopleFor = null
      needFull = true // look for a design made on the website
      lastFullAt = clock.now()
    } else {
      const r = await client.design(activeDesignId)
      if (stale()) return
      if (!r.ok) {
        if (r.status !== 404) throw new Error('design')
        // Gone (deleted, left, removed): drop it and land on the newest design still listed. Nothing is published until
        // the design landed on is read, so the lost line isn't met by a "no design" state in between.
        detail = null
        people = null
        peopleFor = null
        const gone = activeDesignId
        const announce = !lostIds.has(gone)
        lostIds.add(gone)
        const list = await client.designs()
        if (stale()) return
        if (list.ok) {
          designs = openDesigns(list.body)
          activeDesignId = designs.find((d) => !lostIds.has(d.id))?.id ?? null
          lastFullAt = clock.now()
        } else {
          activeDesignId = null
          needFull = true
        }
        picked = false
        if (announce) lostPending = true
        // A new pick is read at once (each 404 adds an id, so this ends); with none left, publish and wait the usual delay
        if (activeDesignId) { nextAt = clock.now(); return }
        publishCarryingLost()
        nextAt = clock.now() + pollDelayMs(state().view, null, false)
        return
      }
      if (detail?.activeJob && !r.body.activeJob) needUsage = true // a prompt was used, or given back
      // Someone joined or left (on the website, say): the people list is stale
      if (detail && detail.design.id === r.body.design.id && memberKey(detail) !== memberKey(r.body)) peopleStale = true
      detail = r.body
      if (full) { lastFullAt = clock.now(); needFull = false }
      if (full || peopleStale || peopleFor !== activeDesignId) {
        const id = activeDesignId
        peopleStale = false
        try {
          const p = await client.people(id)
          // Dropped if the visitor moved to another design meanwhile
          if (!stale() && activeDesignId === id && p.ok) { people = p.body; peopleFor = id }
        } catch { /* keep the last people */ }
        if (stale()) return
      }
    }
    publishCarryingLost()
    nextAt = needUsage ? clock.now() : Math.min(clock.now() + pollDelayMs(state().view, detail, checkoutOpen || usageWatch), invitesDueAt)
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
    select(id) { epoch++; if (id) lostIds.delete(id); activeDesignId = id; picked = id !== null; detail = null; people = null; peopleFor = null; nextAt = 0; again = true; if (id === null) needFull = true },
    refresh(opts) { if (opts?.full) needFull = true; nextAt = 0; again = true },
    refreshInvites() { invitesDueAt = 0; nextAt = 0; again = true },
    refreshPeople() { peopleStale = true; nextAt = 0; again = true },
    answered(inviteId) { answeredIds.add(inviteId); invites = invites.filter((i) => i.id !== inviteId) },
    setCheckoutOpen(open) { checkoutOpen = open; if (open) nextAt = Math.min(nextAt, clock.now() + 5000) },
    watchUsage(open) { usageWatch = open; if (open) nextAt = Math.min(nextAt, clock.now() + 5000) },
    settled: () => inFlight ?? Promise.resolve(),
  }
}
