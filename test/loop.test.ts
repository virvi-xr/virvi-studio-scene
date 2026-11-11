import { describe, it, expect } from 'vitest'
import { startStudioLoop, type LoopState } from '../src/studio/loop'
import type { ApiResult, SignInResult } from '../src/api/client'
import type { DesignDetail, MyInvite, People, PublicDesign, Usage } from '../src/api/types'

const ok = <T,>(body: T): ApiResult<T> => ({ ok: true, status: 200, body })
const design = (id: string, createdAt: string, archivedAt: string | null = null): PublicDesign =>
  ({ id, name: id, kind: 'wearable', agent: 'codex', status: 'idle', archivedAt, lastJobAt: null, finalizedAt: null, createdAt })
const detailOf = (id: string, over: Partial<DesignDetail> = {}): DesignDetail => ({
  design: design(id, ''), wall: {} as any, pieces: [], messages: [], activeJob: null, role: 'owner', members: [],
  set: { revisions: '', views: {}, checks: [], freeFixesLeft: {} }, lastPrompt: null, ...over,
})

function fake(opts: { signIn?: SignInResult; designs?: PublicDesign[] } = {}) {
  const calls: string[] = []
  const c = {
    calls,
    social: [] as string[], // invites and people reads, kept apart from `calls`
    inviteList: [] as MyInvite[],
    inviteFail: false,
    peopleOf: (id: string): People => ({ members: [{ userId: 'u-' + id, displayName: id, role: 'owner', joinedAt: '' }] as any }),
    peopleGate: null as null | Promise<void>,
    signInResult: opts.signIn ?? 'studio' as SignInResult,
    designList: opts.designs ?? [design('old', '2026-01-01'), design('new', '2026-03-01'), design('gone', '2026-04-01', '2026-04-02')],
    detail: (id: string) => detailOf(id),
    fail: null as null | string,
    usageResult: ok({ promptsLeft: 5, paused: false } as Usage) as ApiResult<Usage>,
    token: false,
    hasToken() { return c.token },
    async signIn() { calls.push('signIn'); if (c.fail === 'signIn') throw new Error('x'); c.token = c.signInResult === 'studio'; return c.signInResult },
    async renewIfDue() { calls.push('renewIfDue') },
    async usage() { calls.push('usage'); if (c.fail === 'usage') throw new Error('x'); return c.usageResult },
    async designs() { calls.push('designs'); return ok(c.designList) },
    async myInvites() { c.social.push('invites'); if (c.inviteFail) throw new Error('x'); return ok(c.inviteList) },
    async people(id: string) { c.social.push(`people:${id}`); if (c.peopleGate) await c.peopleGate; return ok(c.peopleOf(id)) },
    async design(id: string) { calls.push(`design:${id}`); if (c.fail === 'design') throw new Error('boom'); return ok(c.detail(id)) },
  }
  return c
}

function setup(client: ReturnType<typeof fake>) {
  const clock = { t: 1_000_000, fn: null as null | (() => void), now() { return clock.t }, onTick(f: () => void) { clock.fn = f } }
  const updates: LoopState[] = []
  const loop = startStudioLoop(client as any, (s) => updates.push(s), clock)
  /** One engine frame at `t`, then wait for whatever it started. */
  const frame = async (t = clock.t) => { clock.t = t; clock.fn!(); await loop.settled() }
  return { clock, updates, loop, frame }
}

describe('startStudioLoop', () => {
  it('first tick: signIn, usage, designs, then the newest non-archived design', async () => {
    const c = fake()
    const { frame, updates, loop } = setup(c)
    await frame()
    expect(c.calls).toEqual(['signIn', 'usage', 'designs', 'design:new'])
    const s = updates[updates.length - 1]
    expect(s.activeDesignId).toBe('new')
    expect(s.detail?.design.id).toBe('new')
    expect(s.usage?.promptsLeft).toBe(5)
    expect(s.designs.map((d) => d.id)).toEqual(['new', 'old'])
    expect(s.view.stage).toBe('no_design')
    expect(loop.state()).toEqual(s)
  })

  it('re-signs when the client lost its token after a studio sign-in (a re-sign came back guest)', async () => {
    const c = fake()
    const { frame, clock, updates } = setup(c)
    await frame()
    c.calls.length = 0
    c.token = false // a 401 re-sign inside the client came back guest
    c.signInResult = 'guest'
    await frame(clock.t + 30_000)
    expect(c.calls).toEqual(['signIn'])
    expect(updates[updates.length - 1].view.stage).toBe('guest')
  })
  it('polls the design again after pollDelayMs, not before', async () => {
    const c = fake()
    const { frame, clock } = setup(c)
    await frame()
    c.calls.length = 0
    const t0 = clock.t
    await frame(t0 + 29_999)
    expect(c.calls).toEqual([])
    await frame(t0 + 30_000)
    expect(c.calls).toEqual(['renewIfDue', 'design:new'])
  })

  it('polls every 5 s while a job runs', async () => {
    const c = fake()
    c.detail = (id) => detailOf(id, { activeJob: { id: 'j', type: 'prompt', status: 'running', phase: null, progress: [] } })
    const { frame, clock, updates } = setup(c)
    await frame()
    expect(updates[updates.length - 1].view.stage).toBe('thinking')
    c.calls.length = 0
    await frame(clock.t + 5_000)
    expect(c.calls).toEqual(['renewIfDue', 'design:new'])
  })

  it('re-reads usage when a job ends', async () => {
    const c = fake()
    c.detail = (id) => detailOf(id, { activeJob: { id: 'j', type: 'prompt', status: 'running', phase: null, progress: [] } })
    const { frame, clock } = setup(c)
    await frame()
    c.detail = (id) => detailOf(id)
    await frame(clock.t + 5_000)
    c.calls.length = 0
    await frame(clock.t + 30_000)
    expect(c.calls).toEqual(['renewIfDue', 'usage', 'design:new'])
  })

  it('asks the client to renew on every poll; the client renews once the pass is 10 min old', async () => {
    const c = fake()
    const { frame, clock } = setup(c)
    await frame()
    for (let i = 0; i < 20; i++) await frame(clock.t + 30_000)
    expect(c.calls.filter((x) => x === 'renewIfDue')).toHaveLength(20)
    // renewIfDue runs before the request it guards
    expect(c.calls.slice(-2)).toEqual(['renewIfDue', 'design:new'])
  })

  it('does a full re-read (usage, designs, design) at 45 min', async () => {
    const c = fake()
    const { frame, clock } = setup(c)
    const start = clock.t
    await frame()
    while (clock.t < start + 44 * 60_000) await frame(clock.t + 30_000)
    expect(c.calls.filter((x) => x === 'designs')).toHaveLength(1)
    c.calls.length = 0
    await frame(start + 45 * 60_000)
    expect(c.calls).toEqual(['renewIfDue', 'usage', 'designs', 'design:new'])
  })

  it('not_studio: no studio calls at all, ever', async () => {
    const c = fake({ signIn: 'not_studio' })
    const { frame, clock, updates } = setup(c)
    await frame()
    for (let i = 0; i < 10; i++) await frame(clock.t + 60 * 60_000)
    expect(c.calls).toEqual(['signIn'])
    expect(updates[updates.length - 1].view.stage).toBe('not_studio')
  })

  it('guest: shows the guest view and makes no studio calls', async () => {
    const c = fake({ signIn: 'guest' })
    const { frame, clock, updates } = setup(c)
    await frame()
    await frame(clock.t + 60 * 60_000)
    expect(c.calls).toEqual(['signIn'])
    expect(updates[updates.length - 1].view.stage).toBe('guest')
  })

  it('unavailable: shows it and tries signing in again after 30 s', async () => {
    const c = fake({ signIn: 'unavailable' })
    const { frame, clock, updates } = setup(c)
    await frame()
    expect(updates[updates.length - 1].view.stage).toBe('unavailable')
    await frame(clock.t + 29_000)
    expect(c.calls).toEqual(['signIn'])
    c.signInResult = 'studio'
    await frame(clock.t + 1_000)
    expect(c.calls).toEqual(['signIn', 'signIn', 'usage', 'designs', 'design:new'])
  })

  it('a thrown error keeps the last state, retries after 30 s and never throws out of the system', async () => {
    const c = fake()
    c.detail = (id) => detailOf(id, { activeJob: { id: 'j', type: 'prompt', status: 'running', phase: null, progress: [] } })
    const { frame, clock, updates } = setup(c)
    await frame()
    const before = updates[updates.length - 1]
    const n = updates.length
    c.fail = 'design'
    await expect(frame(clock.t + 5_000)).resolves.toBeUndefined()
    expect(updates.length).toBe(n)
    c.calls.length = 0
    await frame(clock.t + 29_000)
    expect(c.calls).toEqual([])
    c.fail = null
    await frame(clock.t + 1_000)
    expect(c.calls).toEqual(['renewIfDue', 'design:new'])
    expect(updates[updates.length - 1].view).toEqual(before.view)
  })

  it('a sign-in that throws is retried after 30 s', async () => {
    const c = fake()
    c.fail = 'signIn'
    const { frame, clock } = setup(c)
    await frame()
    c.fail = null
    await frame(clock.t + 30_000)
    expect(c.calls).toEqual(['signIn', 'signIn', 'usage', 'designs', 'design:new'])
  })

  it('no frames run while a poll is in flight', async () => {
    const c = fake()
    let release!: () => void
    const gate = new Promise<void>((r) => { release = r })
    const signIn = c.signIn
    c.signIn = async () => { await gate; return signIn() }
    const { clock, loop } = setup(c)
    clock.fn!()
    clock.fn!()
    clock.fn!()
    release()
    await loop.settled()
    expect(c.calls.filter((x) => x === 'signIn')).toHaveLength(1)
  })

  it('no designs: no design call, and the design list is read again on the next poll', async () => {
    const c = fake({ designs: [] })
    const { frame, clock, updates } = setup(c)
    await frame()
    expect(c.calls).toEqual(['signIn', 'usage', 'designs'])
    expect(updates[updates.length - 1].activeDesignId).toBeNull()
    c.calls.length = 0
    await frame(clock.t + 30_000)
    expect(c.calls).toEqual(['renewIfDue', 'usage', 'designs'])
  })

  it('select switches the active design and reads it at once', async () => {
    const c = fake()
    const { frame, loop } = setup(c)
    await frame()
    c.calls.length = 0
    loop.select('old')
    await frame()
    expect(c.calls).toEqual(['renewIfDue', 'design:old'])
    expect(loop.state().activeDesignId).toBe('old')
  })

  it('refresh({ full: true }) re-reads everything on the next frame and keeps the picked design', async () => {
    const c = fake()
    const { frame, loop } = setup(c)
    await frame()
    loop.select('old')
    await frame()
    c.calls.length = 0
    loop.refresh({ full: true })
    await frame()
    expect(c.calls).toEqual(['renewIfDue', 'usage', 'designs', 'design:old'])
  })

  it('a design that is gone (404) is dropped, the list re-read and the newest listed design selected', async () => {
    const c = fake()
    const { frame, clock, loop } = setup(c)
    await frame()
    const design = c.design
    c.design = async (id: string) => { c.calls.push(`design:${id}`); return { ok: false, status: 404, body: {} } as any }
    c.calls.length = 0
    c.designList = [design0()]
    await frame(clock.t + 30_000)
    c.design = design
    await frame()
    expect(c.calls).toEqual(['renewIfDue', 'design:new', 'designs', 'renewIfDue', 'design:only'])
    expect(loop.state().activeDesignId).toBe('only')
  })

  it('select during a poll: the old design is dropped and the new one is read at once', async () => {
    const c = fake()
    const { frame, clock, loop, updates } = setup(c)
    await frame()
    let release!: () => void
    const gate = new Promise<void>((r) => { release = r })
    const design = c.design
    let entered!: () => void
    const inDesign = new Promise<void>((r) => { entered = r })
    c.design = async (id: string) => { entered(); await gate; return design(id) }
    clock.t += 30_000
    clock.fn!()
    await inDesign // the poll for 'new' is now waiting on the server
    expect(c.calls.slice(-1)).toEqual(['renewIfDue'])
    loop.select('old')
    release()
    await loop.settled()
    expect(updates.every((u) => !u.detail || u.detail.design.id === u.activeDesignId)).toBe(true)
    expect(loop.state().activeDesignId).toBe('old')
    c.design = design
    c.calls.length = 0
    await frame() // same instant: no 30 s wait
    expect(c.calls).toEqual(['renewIfDue', 'design:old'])
    expect(loop.state().detail?.design.id).toBe('old')
  })

  it('refresh during a poll polls again right after it', async () => {
    const c = fake()
    const { frame, clock, loop } = setup(c)
    await frame()
    let release!: () => void
    const gate = new Promise<void>((r) => { release = r })
    const design = c.design
    let entered!: () => void
    const inDesign = new Promise<void>((r) => { entered = r })
    c.design = async (id: string) => { entered(); await gate; return design(id) }
    clock.t += 30_000
    clock.fn!()
    await inDesign
    loop.refresh({ full: true })
    release()
    await loop.settled()
    c.design = design
    c.calls.length = 0
    await frame()
    expect(c.calls).toEqual(['renewIfDue', 'usage', 'designs', 'design:new'])
  })
})

const design0 = () => design('only', '2026-05-01')

describe('watchUsage', () => {
  it('re-reads usage every 5 s while watched, and stops when cleared', async () => {
    const c = fake()
    const { frame, clock, loop } = setup(c)
    await frame()
    c.calls.length = 0
    loop.watchUsage(true)
    await frame(clock.t + 5_000)
    expect(c.calls).toContain('usage')
    c.calls.length = 0
    await frame(clock.t + 5_000)
    expect(c.calls).toContain('usage')
    loop.watchUsage(false)
    c.calls.length = 0
    await frame(clock.t + 5_000) // the delay set while watched was 5 s; this poll is the last one
    c.calls.length = 0
    await frame(clock.t + 5_000)
    expect(c.calls).toEqual([])
  })
})

describe('invites, people and losing access', () => {
  it('invites: read on the first studio poll, then every 60 s', async () => {
    const c = fake()
    c.inviteList = [{ id: 'i1', designId: 'd', designName: 'D', inviterName: 'Ann', role: 'viewer', expiresAt: '' }]
    const { frame, clock, loop } = setup(c)
    await frame()
    expect(c.social.filter((x) => x === 'invites')).toHaveLength(1)
    expect(loop.state().invites.map((i) => i.id)).toEqual(['i1'])
    await frame(clock.t + 30_000)
    expect(c.social.filter((x) => x === 'invites')).toHaveLength(1)
    await frame(clock.t + 30_000)
    expect(c.social.filter((x) => x === 'invites')).toHaveLength(2)
  })

  it('invites: even when polls are slower than 60 s (checkout closed, long idle delay), the next poll is due by then', async () => {
    const c = fake()
    const { frame, clock } = setup(c)
    await frame()
    c.social.length = 0
    await frame(clock.t + 60_000)
    expect(c.social).toContain('invites')
  })

  it.each(['guest', 'not_studio'] as const)('no invites call for a %s visitor', async (signIn) => {
    const c = fake({ signIn })
    const { frame, clock } = setup(c)
    await frame()
    await frame(clock.t + 3_600_000)
    expect(c.social).toEqual([])
  })

  it('refreshInvites() re-reads them on the next frame', async () => {
    const c = fake()
    const { frame, loop } = setup(c)
    await frame()
    c.social.length = 0
    c.inviteList = [{ id: 'i2' } as any]
    loop.refreshInvites()
    await frame()
    expect(c.social).toEqual(['invites'])
    expect(loop.state().invites.map((i) => i.id)).toEqual(['i2'])
  })

  it('a failed invites read keeps the last list and the rest of the poll goes on', async () => {
    const c = fake()
    c.inviteList = [{ id: 'i1' } as any]
    const { frame, loop, clock } = setup(c)
    await frame()
    c.inviteFail = true
    loop.refreshInvites()
    c.calls.length = 0
    await frame(clock.t)
    expect(loop.state().invites.map((i) => i.id)).toEqual(['i1'])
    expect(c.calls).toContain('design:new')
  })

  it('people: read for the active design on the first read, on select and on full reads', async () => {
    const c = fake()
    const { frame, loop } = setup(c)
    await frame()
    expect(c.social.filter((x) => x.startsWith('people'))).toEqual(['people:new'])
    expect(loop.state().people?.members[0].userId).toBe('u-new')
    loop.select('old')
    expect(loop.state().people).toBeNull()
    await frame()
    expect(loop.state().people?.members[0].userId).toBe('u-old')
    c.social.length = 0
    loop.refresh({ full: true })
    await frame()
    expect(c.social.filter((x) => x.startsWith('people'))).toEqual(['people:old'])
  })

  it('people: not re-read on a plain poll; refreshPeople() reads again', async () => {
    const c = fake()
    const { frame, loop, clock } = setup(c)
    await frame()
    c.social.length = 0
    await frame(clock.t + 30_000)
    expect(c.social.filter((x) => x.startsWith('people'))).toEqual([])
    loop.refreshPeople()
    await frame()
    expect(c.social.filter((x) => x.startsWith('people'))).toEqual(['people:new'])
  })

  it('people for a design that stopped being active are dropped', async () => {
    const c = fake()
    const { frame, loop, clock } = setup(c)
    await frame()
    let release!: () => void
    c.peopleGate = new Promise<void>((r) => { release = r })
    loop.refresh({ full: true })
    clock.fn!() // the poll reads design:new then waits on people:new
    await new Promise((r) => setTimeout(r, 0))
    loop.select('old')
    c.peopleGate = null
    release()
    await loop.settled()
    expect(loop.state().people).toBeNull()
    await frame()
    expect(loop.state().people?.members[0].userId).toBe('u-old')
  })

  it('a 404 on the active design: lost is published once, together with the newest listed design’s detail and people', async () => {
    const c = fake()
    const { frame, loop, clock, updates } = setup(c)
    await frame()
    const design = c.design
    c.design = async (id: string) => { c.calls.push(`design:${id}`); return id === 'new' ? ({ ok: false, status: 404, body: {} } as any) : design(id) }
    c.designList = [design0(), design('older', '2026-01-01')]
    c.calls.length = 0
    const n = updates.length
    await frame(clock.t + 30_000)
    // No in-between publish with no detail (that would greet as if there were no design)
    expect(updates.slice(n)).toEqual([])
    expect(loop.state().activeDesignId).toBe('only')
    await frame()
    const dropped = updates.slice(n)
    expect(dropped).toHaveLength(1)
    expect(dropped[0]).toMatchObject({ lost: true, activeDesignId: 'only' })
    expect(dropped[0].detail?.design.id).toBe('only')
    expect(dropped[0].people?.members[0].userId).toBe('u-only')
    expect(loop.state().lost).toBe(false)
    await frame(clock.t + 30_000)
    expect(updates.filter((u) => u.lost)).toHaveLength(1)
  })

  it('a 404 with no design left selects none', async () => {
    const c = fake()
    const { frame, loop, clock, updates } = setup(c)
    await frame()
    c.design = async () => ({ ok: false, status: 404, body: {} }) as any
    c.designList = []
    await frame(clock.t + 30_000)
    expect(updates[updates.length - 1]).toMatchObject({ lost: true, activeDesignId: null, detail: null, people: null })
    expect(loop.state().activeDesignId).toBeNull()
  })

  it('404 with a lagging list: the lost id is not re-selected, lost is published once, no request per frame', async () => {
    const c = fake()
    const { frame, loop, clock, updates } = setup(c)
    await frame()
    c.design = async (id: string) => { c.calls.push(`design:${id}`); return { ok: false, status: 404, body: {} } as any }
    // the list still contains 'new'
    await frame(clock.t + 30_000)
    expect(loop.state().activeDesignId).toBe('old') // newest listed that is not lost
    await frame() // 'old' 404s too -> none left
    expect(loop.state().activeDesignId).toBeNull()
    // Both losses are carried to the one publish that has no design left
    expect(updates.filter((u) => u.lost)).toHaveLength(1)
    expect(updates.filter((u) => u.lost)[0]).toMatchObject({ activeDesignId: null, detail: null })
    c.calls.length = 0
    await frame() // same instant: waits the usual delay
    expect(c.calls).toEqual([])
    await frame(clock.t + 30_000)
    expect(c.calls.filter((x) => x.startsWith('design:'))).toEqual([]) // lost ids stay out
    expect(updates.filter((u) => u.lost)).toHaveLength(1)
  })

  it('people never show another design on a full read that changes the active design', async () => {
    const c = fake()
    const { frame, loop, clock } = setup(c)
    await frame()
    expect(loop.state().people?.members[0].userId).toBe('u-new')
    c.designList = [design('other', '2026-09-01')]
    c.peopleOf = () => { throw new Error('x') }
    loop.refresh({ full: true })
    await frame(clock.t)
    expect(loop.state().activeDesignId).toBe('other')
    expect(loop.state().people).toBeNull()
  })

  it('people: re-read on a plain poll when the design’s member ids change, not when they stay the same', async () => {
    const c = fake()
    const m = (id: string) => ({ userId: id, displayName: id, role: 'collaborator', joinedAt: '' }) as any
    let members = [m('u1')]
    c.detail = (id: string) => detailOf(id, { members })
    const { frame, clock } = setup(c)
    await frame()
    c.social.length = 0
    members = [m('u1')] // a new array, same ids
    await frame(clock.t + 30_000)
    expect(c.social.filter((x) => x.startsWith('people'))).toEqual([])
    members = [m('u1'), m('u2')] // someone joined on the website
    await frame(clock.t + 30_000)
    expect(c.social.filter((x) => x.startsWith('people'))).toEqual(['people:new'])
    members = [m('u2')] // someone left
    await frame(clock.t + 30_000)
    expect(c.social.filter((x) => x.startsWith('people'))).toEqual(['people:new', 'people:new'])
  })

  it('an invite that leaves the list without an in-world answer (accepted on the website) triggers a full re-read', async () => {
    const c = fake()
    c.inviteList = [{ id: 'i1' } as any, { id: 'i2' } as any]
    const { frame, loop, clock } = setup(c)
    await frame()
    c.calls.length = 0
    c.inviteList = [{ id: 'i2' } as any]
    loop.refreshInvites()
    await frame(clock.t)
    expect(c.calls).toContain('designs')
    expect(c.calls).toContain('usage')
  })

  it('answered(): the invite leaves the list at once, and its leaving the server list is no full re-read', async () => {
    const c = fake()
    c.inviteList = [{ id: 'i1' } as any, { id: 'i2' } as any]
    const { frame, loop, clock } = setup(c)
    await frame()
    loop.answered('i1')
    expect(loop.state().invites.map((i) => i.id)).toEqual(['i2'])
    // A read that was already on its way still lists it: it stays out
    loop.refreshInvites()
    await frame(clock.t)
    expect(loop.state().invites.map((i) => i.id)).toEqual(['i2'])
    c.calls.length = 0
    c.inviteList = [{ id: 'i2' } as any]
    loop.refreshInvites()
    await frame(clock.t)
    expect(c.calls).not.toContain('designs')
  })

  it('refreshInvites() during an in-flight invites fetch is not overwritten', async () => {
    const c = fake()
    const { frame, loop, clock } = setup(c)
    await frame()
    let release!: () => void
    const gate = new Promise<void>((r) => { release = r })
    const inv = c.myInvites
    c.myInvites = async () => { await gate; return inv() }
    loop.refreshInvites()
    clock.fn!()
    await new Promise((r) => setTimeout(r, 0))
    loop.refreshInvites() // asked for again while the fetch is in flight
    c.myInvites = inv
    release()
    await loop.settled()
    c.social.length = 0
    await frame()
    expect(c.social).toContain('invites')
  })
})
