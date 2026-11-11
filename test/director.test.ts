import { describe, it, expect } from 'vitest'
import { Director } from '../src/studio/director'
import type { LoopState } from '../src/studio/loop'
import type { DesignDetail, Piece } from '../src/api/types'
import type { StudioView } from '../src/studio/state'

const piece = (n: number): Piece => ({
  id: 'hat', category: 'hat', name: 'hat', renders: {}, finalized: [],
  revision: { number: n, changeKind: 'x', checker: { pass: true, failures: 0, warnings: 0 }, createdAt: '' },
})
const detail = (rev: number): DesignDetail => ({
  design: { id: 'd1' } as any, wall: {} as any, pieces: [piece(rev)], messages: [], activeJob: null,
  set: { revisions: '', views: {}, checks: [], freeFixesLeft: {} }, lastPrompt: null,
})
const state = (view: StudioView, d: DesignDetail | null = null): LoopState =>
  ({ view, detail: d, usage: null, designs: [], activeDesignId: d ? 'd1' : null, invites: [], people: null, lost: false })
const building: StudioView = { stage: 'building', phase: 'modelling', progress: [] }

describe('Director', () => {
  it('reveals once per new revision: run first, then point', () => {
    const dir = new Director()
    const a = dir.update(state({ stage: 'ready' }, detail(1)), 0)
    expect(a.reveal).toBe(true)
    expect(a.mood.pose).toBe('run')
    const b = dir.update(state({ stage: 'ready' }, detail(1)), 5_000)
    expect(b.reveal).toBe(false)
    expect(b.mood).toMatchObject({ pose: 'point', face: 'proud' })
    expect(dir.update(state({ stage: 'ready' }, detail(2)), 10_000).reveal).toBe(true)
  })

  it('counts how long a build has run, and dozes off after 3 min', () => {
    const dir = new Director()
    expect(dir.update(state(building, detail(1)), 1_000).mood.pose).toBe('use_tech')
    expect(dir.update(state(building, detail(1)), 1_000 + 179_000).mood.pose).toBe('use_tech')
    expect(dir.update(state(building, detail(1)), 1_000 + 180_000).mood.pose).toBe('sleep')
    dir.update(state({ stage: 'thinking' }, detail(1)), 200_000)
    expect(dir.update(state(building, detail(1)), 210_000).mood.pose).toBe('use_tech')
  })

  it('says a line only when it changes', () => {
    const dir = new Director()
    expect(dir.update(state({ stage: 'no_design' }), 0).say).toBe("Hi! I'm Virvi. Tell me what you'd like to make.")
    expect(dir.update(state({ stage: 'no_design' }), 1).say).toBeNull()
    expect(dir.update(state({ stage: 'signing_in' }), 2).say).toBeNull()
    expect(dir.update(state({ stage: 'no_design' }), 3).say).toBe("Hi! I'm Virvi. Tell me what you'd like to make.")
  })
})
