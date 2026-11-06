import { describe, it, expect } from 'vitest'
import { viewOf, pollDelayMs, needsFullReread, RevealTracker, revisionKeyOf, pageMessages } from '../src/studio/state'
import type { ApiResult, SignInResult } from '../src/api/client'
import type { DesignDetail, Message, Piece, Usage } from '../src/api/types'

const usage = (over: Partial<Usage> = {}): ApiResult<Usage> => ({ ok: true, status: 200, body: { paused: false, ...over } as Usage })
const piece = (category: string, n: number | null, over: Partial<Piece> = {}): Piece => ({
  id: category, category, name: category, renders: {}, finalized: [],
  revision: n === null ? null : { number: n, changeKind: 'x', checker: { pass: true, failures: 0, warnings: 0 }, createdAt: '' },
  ...over,
})
const msg = (role: Message['role'], proposal: Message['proposal'] = null, id = 'm'): Message => ({ id, role, agent: null, text: id, proposal, jobId: null, createdAt: '' })
const detail = (over: Partial<DesignDetail> = {}): DesignDetail => ({
  design: {} as any, wall: {} as any, pieces: [piece('hat', 1)], messages: [], activeJob: null,
  set: { revisions: '', views: {}, checks: [], freeFixesLeft: {} }, lastPrompt: null, ...over,
})
const job = (over: any = {}) => ({ id: 'j', type: 'prompt', status: 'queued', phase: null, progress: [], ...over })
const view = (d: DesignDetail | null, signIn: SignInResult | null = 'studio', u: ApiResult<Usage> | null = usage()) => viewOf({ signIn, usage: u, detail: d })

describe('viewOf sign-in and usage', () => {
  it('sign-in states', () => {
    expect(view(null, null)).toEqual({ stage: 'signing_in' })
    expect(view(null, 'guest')).toEqual({ stage: 'guest' })
    expect(view(null, 'not_studio')).toEqual({ stage: 'not_studio' })
    expect(view(null, 'unavailable')).toEqual({ stage: 'unavailable' })
  })
  it('usage states', () => {
    expect(view(null, 'studio', null)).toEqual({ stage: 'signing_in' })
    expect(view(null, 'studio', { ok: false, status: 404, body: {} })).toEqual({ stage: 'unavailable' })
    expect(view(null, 'studio', { ok: false, status: 500, body: {} })).toEqual({ stage: 'unavailable' })
    expect(view(detail(), 'studio', usage({ paused: true }))).toEqual({ stage: 'paused' })
    expect(view(null, 'studio', usage({ paused: true }))).toEqual({ stage: 'paused' })
  })
  it('no detail is no_design', () => {
    expect(view(null)).toEqual({ stage: 'no_design' })
  })
})

describe('viewOf design', () => {
  it('finalized when every revised piece has its revision ready', () => {
    const ready = { revision: 2, kind: 'first', status: 'ready', amountCents: 0, paidAt: null }
    const d = detail({ pieces: [piece('hat', 2, { finalized: [ready] }), piece('shoes', null)] })
    expect(view(d)).toEqual({ stage: 'finalized' })
    const old = detail({ pieces: [piece('hat', 3, { finalized: [ready] })] })
    expect(view(old).stage).not.toBe('finalized')
    const packaging = detail({ pieces: [piece('hat', 2, { finalized: [{ ...ready, status: 'packaging' }] })] })
    expect(view(packaging).stage).not.toBe('finalized')
    const half = detail({ pieces: [piece('hat', 2, { finalized: [ready] }), piece('shoes', 1)] })
    expect(view(half).stage).not.toBe('finalized')
    expect(view(detail({ pieces: [piece('hat', null)] })).stage).toBe('no_design')
  })
  it('active prompt jobs', () => {
    expect(view(detail({ activeJob: job() }))).toEqual({ stage: 'thinking' })
    expect(view(detail({ activeJob: job({ status: 'taken' }) }))).toEqual({ stage: 'thinking' })
    expect(view(detail({ activeJob: job({ status: 'taken', phase: 'building', progress: ['a', 'b'] }) }))).toEqual({ stage: 'building', phase: 'building', progress: ['a', 'b'] })
    expect(view(detail({ activeJob: job({ status: 'taken', phase: 'planning' }) })).stage).toBe('building')
  })
  it('revising a finalized design shows the build, not the finalized stage', () => {
    const ready = { revision: 2, kind: 'first', status: 'ready', amountCents: 0, paidAt: null }
    const fin = [piece('hat', 2, { finalized: [ready] })]
    expect(view(detail({ pieces: fin, activeJob: job() }))).toEqual({ stage: 'thinking' })
    expect(view(detail({ pieces: fin, activeJob: job({ status: 'taken', phase: 'building', progress: ['a'] }) }))).toEqual({ stage: 'building', phase: 'building', progress: ['a'] })
    expect(view(detail({ pieces: fin, activeJob: job({ type: 'render' }) }))).toEqual({ stage: 'finalized' })
  })
  it('render and finalize jobs do not change the stage', () => {
    expect(view(detail({ activeJob: job({ type: 'render' }) })).stage).toBe('ready')
    expect(view(detail({ activeJob: job({ type: 'finalize' }) })).stage).toBe('ready')
  })
  it('prompt outcomes', () => {
    const o = (outcome: string | null, d: Partial<DesignDetail> = {}) => view(detail({ lastPrompt: { jobId: 'j', outcome, status: 'done' }, ...d }))
    const proposal = { slots: [] }
    expect(o('needs_input', { messages: [msg('user'), msg('agent', proposal)] })).toEqual({ stage: 'needs_input' })
    expect(o('needs_input', { messages: [msg('agent', proposal), msg('agent', null)] }).stage).toBe('ready')
    expect(o('needs_input', { messages: [] }).stage).toBe('ready')
    expect(o('error')).toEqual({ stage: 'failed', retry: 'resend' })
    expect(o('timeout')).toEqual({ stage: 'failed', retry: 'resend' })
    expect(o('ceiling')).toEqual({ stage: 'failed', retry: 'continue' })
    expect(o('turns')).toEqual({ stage: 'failed', retry: 'continue' })
    expect(o('ok')).toEqual({ stage: 'ready' })
  })
  it('a failing checker means fix_checks', () => {
    const bad = piece('hat', 1)
    bad.revision!.checker = { pass: false, failures: 1, warnings: 0 }
    expect(view(detail({ pieces: [bad], lastPrompt: { jobId: 'j', outcome: 'ok', status: 'done' } }))).toEqual({ stage: 'failed', retry: 'fix_checks' })
  })
  it('no revisions means no_design', () => {
    expect(view(detail({ pieces: [] })).stage).toBe('no_design')
  })
})

describe('pollDelayMs', () => {
  const v = { stage: 'ready' } as const
  it('is 5 s while something is moving', () => {
    expect(pollDelayMs(v, detail(), false)).toBe(30000)
    expect(pollDelayMs(v, null, false)).toBe(30000)
    expect(pollDelayMs(v, detail({ activeJob: job() }), false)).toBe(5000)
    expect(pollDelayMs(v, detail(), true)).toBe(5000)
    const q = (s: string, pending?: boolean) => detail({ pieces: [piece('hat', 1, { renders: { a: { status: s, frames: 0, urls: [], renderedAt: '', pending } } })] })
    expect(pollDelayMs(v, q('queued'), false)).toBe(5000)
    expect(pollDelayMs(v, q('ready', true), false)).toBe(5000)
    expect(pollDelayMs(v, q('ready'), false)).toBe(30000)
  })
  it('is 5 s while a prompt is thinking or building even without detail', () => {
    expect(pollDelayMs({ stage: 'thinking' }, null, false)).toBe(5000)
    expect(pollDelayMs({ stage: 'building', phase: null, progress: [] }, null, false)).toBe(5000)
  })
})

describe('needsFullReread', () => {
  it('is true at 45 minutes', () => {
    expect(needsFullReread(0, 45 * 60_000 - 1)).toBe(false)
    expect(needsFullReread(0, 45 * 60_000)).toBe(true)
  })
})

describe('revisionKeyOf and RevealTracker', () => {
  it('builds a sorted key', () => {
    expect(revisionKeyOf(detail({ pieces: [piece('shoes', 2), piece('hat', 1), piece('x', null)] }))).toBe('hat:1|shoes:2')
    expect(revisionKeyOf(detail({ pieces: [piece('x', null)] }))).toBeNull()
  })
  it('reveals once per revision, on arrival too', () => {
    const t = new RevealTracker()
    const ready = { stage: 'ready' } as const
    expect(t.shouldReveal('d', 'hat:1', { stage: 'building', phase: null, progress: [] })).toBe(false)
    expect(t.shouldReveal('d', 'hat:1', ready)).toBe(true)
    expect(t.shouldReveal('d', 'hat:1', ready)).toBe(false)
    expect(t.shouldReveal('d', 'hat:2', ready)).toBe(true)
    expect(t.shouldReveal('d', 'hat:2', ready)).toBe(false)
    expect(new RevealTracker().shouldReveal('d', 'hat:2', ready)).toBe(true)
    expect(new RevealTracker().shouldReveal('d', null, ready)).toBe(false)
  })
})

describe('pageMessages', () => {
  const ms = Array.from({ length: 14 }, (_, i) => msg('user', null, `m${i}`))
  it('pages from the newest', () => {
    const p0 = pageMessages(ms, 0)
    expect(p0.items.map((x) => x.id)).toEqual(['m8', 'm9', 'm10', 'm11', 'm12', 'm13'])
    expect(p0).toMatchObject({ hasEarlier: true, hasLater: false })
    const p1 = pageMessages(ms, 1)
    expect(p1.items.map((x) => x.id)).toEqual(['m2', 'm3', 'm4', 'm5', 'm6', 'm7'])
    expect(p1).toMatchObject({ hasEarlier: true, hasLater: true })
    const p2 = pageMessages(ms, 2)
    expect(p2.items.map((x) => x.id)).toEqual(['m0', 'm1'])
    expect(p2).toMatchObject({ hasEarlier: false, hasLater: true })
  })
  it('handles short and empty lists and out-of-range pages', () => {
    expect(pageMessages([], 0)).toEqual({ items: [], hasEarlier: false, hasLater: false })
    expect(pageMessages(ms.slice(0, 6), 0)).toMatchObject({ hasEarlier: false, hasLater: false })
    expect(pageMessages(ms, 9).items.map((x) => x.id)).toEqual(['m0', 'm1'])
    expect(pageMessages(ms, -1).hasLater).toBe(false)
  })
})
