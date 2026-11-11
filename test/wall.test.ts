import { describe, it, expect } from 'vitest'
import type { WallEntry } from '../src/api/types'
import { WallRotation, wallLabel, truncateLabel, wallSpinFrame, slotAssign, wallTakeoverEnds, freshWallEntry, EMPTY_WALL_TEXT } from '../src/studio/wall'

const entry = (n: number, over: Partial<WallEntry> = {}): WallEntry => ({
  designId: `d${n}`, name: `Design ${n}`, kind: 'wearable', creator: `maker${n}`, marketplaceUrl: null, shownAt: '2026-01-01', frames: Array.from({ length: 12 }, (_, i) => `u${n}/${i}`), ...over,
})
const many = (n: number) => Array.from({ length: n }, (_, i) => entry(i))
const ids = (l: WallEntry[]) => l.map((e) => e.designId)

describe('WallRotation', () => {
  it('shows only what it has when there are fewer entries than slots, without rotating', () => {
    const r = new WallRotation()
    r.load(many(2), 0)
    expect(ids(r.visible(0))).toEqual(['d0', 'd1'])
    expect(ids(r.visible(100_000))).toEqual(['d0', 'd1'])
  })
  it('rotates one slot every 8 s', () => {
    const r = new WallRotation()
    r.load(many(5), 1000)
    expect(ids(r.visible(1000))).toEqual(['d0', 'd1', 'd2'])
    expect(ids(r.visible(8999))).toEqual(['d0', 'd1', 'd2'])
    expect(ids(r.visible(9000))).toEqual(['d1', 'd2', 'd3'])
    expect(ids(r.visible(17000))).toEqual(['d2', 'd3', 'd4'])
    expect(ids(r.visible(25000))).toEqual(['d3', 'd4', 'd0'])
    expect(ids(r.visible(1000 + 5 * 8000))).toEqual(['d0', 'd1', 'd2'])
  })
  it('cycles through every entry', () => {
    const r = new WallRotation()
    r.load(many(7), 0)
    const seen = new Set<string>()
    for (let t = 0; t < 7; t++) ids(r.visible(t * 8000)).forEach((i) => seen.add(i))
    expect(seen.size).toBe(7)
  })
  it('refetches after 30 minutes, and when nothing was ever loaded', () => {
    const r = new WallRotation()
    expect(r.needsRefetch(0)).toBe(true)
    r.load(many(3), 5000)
    expect(r.needsRefetch(5000 + 30 * 60_000 - 1)).toBe(false)
    expect(r.needsRefetch(5000 + 30 * 60_000)).toBe(true)
  })
  it('an empty list is an empty wall (and counts as loaded)', () => {
    const r = new WallRotation()
    r.load([], 0)
    expect(r.visible(50_000)).toEqual([])
    expect(r.loaded).toBe(true)
    expect(r.needsRefetch(1000)).toBe(false)
  })
  it('a reload restarts the rotation', () => {
    const r = new WallRotation()
    r.load(many(5), 0)
    r.load(many(5), 20_000)
    expect(ids(r.visible(20_000))).toEqual(['d0', 'd1', 'd2'])
  })
  it('passes the creator through', () => {
    const r = new WallRotation()
    r.load([entry(1, { creator: 'Ana' })], 0)
    expect(r.visible(0)[0].creator).toBe('Ana')
  })
})

describe('labels', () => {
  it('is the name, then "by creator" on the next line', () => {
    expect(wallLabel(entry(1, { name: 'Moon boots', creator: 'Ana' }))).toBe('Moon boots\nby Ana')
  })
  it('truncates each line to 28 characters with an ellipsis', () => {
    expect(truncateLabel('a'.repeat(28))).toBe('a'.repeat(28))
    expect(truncateLabel('a'.repeat(29))).toBe('a'.repeat(27) + '…')
    const l = wallLabel(entry(1, { name: 'n'.repeat(40), creator: 'c'.repeat(40) })).split('\n')
    expect(l[0]).toHaveLength(28)
    expect(l[1]).toHaveLength(28)
    expect(l[1].endsWith('…')).toBe(true)
  })
  it('drops the creator line when there is none', () => {
    expect(wallLabel(entry(1, { creator: '' }))).toBe(entry(1).name)
  })
  it('has the empty copy', () => expect(EMPTY_WALL_TEXT).toBe('Be the first on the wall!'))
})

describe('wallSpinFrame', () => {
  it('advances at 2 fps over the entry frames', () => {
    expect(wallSpinFrame(0, 12)).toBe(0)
    expect(wallSpinFrame(499, 12)).toBe(0)
    expect(wallSpinFrame(500, 12)).toBe(1)
    expect(wallSpinFrame(6000, 12)).toBe(0)
    expect(wallSpinFrame(5500, 12)).toBe(11)
  })
  it('is 0 with no frames', () => expect(wallSpinFrame(9999, 0)).toBe(0))
})

describe('slotAssign', () => {
  it('puts a single entry in the middle', () => {
    const e = entry(1)
    expect(slotAssign([e], 3)).toEqual([null, e, null])
  })
  it('on the 4 gallery panels, a single entry takes the left of the middle two (the turning panel)', () => {
    const e = entry(1)
    expect(slotAssign([e], 4)).toEqual([null, e, null, null])
    expect(slotAssign([e], 1)).toEqual([e])
  })
  it('fills 4 panels in order', () => {
    const [a, b, c, d] = many(4)
    expect(slotAssign([a, b], 4)).toEqual([a, b, null, null])
    expect(slotAssign([a, b, c, d], 4)).toEqual([a, b, c, d])
  })
  it('fills in order otherwise', () => {
    const [a, b, c] = many(3)
    expect(slotAssign([a, b], 3)).toEqual([a, b, null])
    expect(slotAssign([a, b, c], 3)).toEqual([a, b, c])
    expect(slotAssign([], 3)).toEqual([null, null, null])
  })
})

describe('wallTakeoverEnds', () => {
  const at = { designId: 'a', stage: 'ready' }
  it('ends when the design or its stage changes', () => {
    expect(wallTakeoverEnds(at, { designId: 'a', stage: 'ready' })).toBe(false)
    expect(wallTakeoverEnds(at, { designId: 'b', stage: 'ready' })).toBe(true)
    expect(wallTakeoverEnds(at, { designId: 'a', stage: 'building' })).toBe(true)
    expect(wallTakeoverEnds(at, { designId: null, stage: 'empty' })).toBe(true)
  })
})

describe('freshWallEntry', () => {
  it('returns the refetched entry with its new frames', () => {
    const old = entry(2)
    const fresh = entry(2, { frames: ['new/0'] })
    expect(freshWallEntry(old, [entry(1), fresh])).toBe(fresh)
  })
  it('is null when the entry has left the wall', () => {
    expect(freshWallEntry(entry(9), many(3))).toBeNull()
    expect(freshWallEntry(entry(9), [])).toBeNull()
  })
})
