import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import * as P from '../src/scene/positions'

const json = JSON.parse(readFileSync(fileURLToPath(new URL('../docs/layout/positions.json', import.meta.url)), 'utf8'))

function boxes(): P.Box[] {
  return [P.FLOOR, P.BACK_WALL, ...P.ARCH_POSTS, P.ARCH_LINTEL, P.PEDESTAL]
}

describe('layout positions', () => {
  it('docs/layout/positions.json matches the constants (no drift)', () => {
    expect(json).toEqual(JSON.parse(JSON.stringify(P.LAYOUT)))
  })
  it('puts Virvi, pedestal and hologram where the brief says', () => {
    expect(P.VIRVI_SPOT.position).toEqual({ x: 8, y: 0, z: 3.5 })
    expect(P.VIRVI_SPOT.rotationY).toBe(180)
    expect([P.PEDESTAL.position.x, P.PEDESTAL.position.z]).toEqual([5, 8])
    expect(P.HOLOGRAM.position).toEqual({ x: 5, y: 1.6, z: 8 })
    expect(P.HOLOGRAM.rotationY).toBe(-20)
    expect(P.PEDESTAL.rotationY).toBe(P.HOLOGRAM.rotationY)
    expect(P.HOLOGRAM.size).toBe(1.6)
  })
  it('keeps the wall of fame in view from the spawn', () => {
    // Project the hologram's and pedestal's right-hand edges from the spawn onto the wall plane: they must land left of frame 1.
    const frameMinX = P.WALL_FRAMES[0].x - P.WALL_FRAME_SIZE / 2
    const wallZ = P.WALL_FRAMES[0].z
    const edges = [
      P.HOLOGRAM.position.x + (P.HOLOGRAM.size / 2) * Math.cos((P.HOLOGRAM.rotationY * Math.PI) / 180),
      P.PEDESTAL.position.x + P.PEDESTAL.size.x * 0.85
    ]
    for (const x of edges) {
      const z = P.HOLOGRAM.position.z
      const atWall = P.SPAWN.x + ((x - P.SPAWN.x) * (wallZ - P.SPAWN.z)) / (z - P.SPAWN.z)
      expect(atWall).toBeLessThan(frameMinX)
    }
  })
  it('has 3 evenly spaced frames around x 8 on z 15.2', () => {
    expect(P.WALL_FRAMES).toHaveLength(3)
    expect(P.WALL_FRAMES.every((f) => f.z === 15.2)).toBe(true)
    const xs = P.WALL_FRAMES.map((f) => f.x)
    expect(xs[1]).toBe(8)
    expect(xs[1] - xs[0]).toBeCloseTo(xs[2] - xs[1])
    expect(xs[1] - xs[0]).toBeGreaterThan(P.WALL_FRAME_SIZE)
  })
  it('keeps everything inside the parcel and under 20 m', () => {
    const items = [
      ...boxes().map((b) => ({ c: b.position, hx: b.size.x / 2, hz: b.size.z / 2, top: b.position.y + b.size.y / 2 })),
      ...P.WALL_FRAMES.map((c) => ({ c, hx: 1, hz: P.WALL_FRAME_DEPTH / 2, top: c.y + 1 })),
      { c: P.HOLOGRAM.position, hx: P.HOLOGRAM.size / 2, hz: 0, top: P.HOLOGRAM.position.y + P.HOLOGRAM.size / 2 }
    ]
    for (const i of items) {
      expect(i.c.x - i.hx).toBeGreaterThanOrEqual(0)
      expect(i.c.x + i.hx).toBeLessThanOrEqual(16)
      expect(i.c.z - i.hz).toBeGreaterThanOrEqual(0)
      expect(i.c.z + i.hz).toBeLessThanOrEqual(16)
      expect(i.top).toBeLessThan(P.MAX_HEIGHT)
    }
    for (const p of [P.SPAWN, P.VIRVI_SPOT.position, P.WALL_TITLE.position]) {
      expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(16)
      expect(p.z).toBeGreaterThanOrEqual(0); expect(p.z).toBeLessThanOrEqual(16)
    }
  })
  it('hangs the frames on the wall face and not through the floor', () => {
    const face = P.BACK_WALL.position.z - P.BACK_WALL.size.z / 2
    for (const f of P.WALL_FRAMES) expect(f.z + P.WALL_FRAME_DEPTH / 2).toBeCloseTo(face, 5)
    expect(P.WALL_FRAMES[0].y - 1).toBeGreaterThan(0)
  })
})
