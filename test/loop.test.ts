import { describe, it, expect } from 'vitest'
import { startStudioLoop, type LoopState } from '../src/studio/loop'
import type { ApiResult, SignInResult } from '../src/api/client'
import type { DesignDetail, PublicDesign, Usage } from '../src/api/types'

const ok = <T,>(body: T): ApiResult<T> => ({ ok: true, status: 200, body })
const design = (id: string, createdAt: string, archivedAt: string | null = null): PublicDesign =>
  ({ id, name: id, kind: 'wearable', agent: 'codex', status: 'idle', archivedAt, lastJobAt: null, finalizedAt: null, createdAt })
const detailOf = (id: string, over: Partial<DesignDetail> = {}): DesignDetail => ({
  design: design(id, ''), wall: {} as any, pieces: [], messages: [], activeJob: null,
  set: { revisions: '', views: {}, checks: [], freeFixesLeft: {} }, lastPrompt: null, ...over,
})

function fake(opts: { signIn?: SignInResult; designs?: PublicDesign[] } = {}) {
  const calls: string[] = []
  const c = {
    calls,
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

  it('a design that is gone (404) falls back to a full read', async () => {
    const c = fake()
    const { frame, clock, loop } = setup(c)
    await frame()
    const design = c.design
    c.design = async (id: string) => { c.calls.push(`design:${id}`); return { ok: false, status: 404, body: {} } as any }
    c.calls.length = 0
    await frame(clock.t + 30_000)
    c.design = design
    c.designList = [design0()]
    await frame()
    expect(c.calls).toEqual(['renewIfDue', 'design:new', 'renewIfDue', 'usage', 'designs', 'design:only'])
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
