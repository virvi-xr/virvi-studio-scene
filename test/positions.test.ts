import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import * as P from '../src/scene/positions'

const json = JSON.parse(readFileSync(fileURLToPath(new URL('../docs/layout/positions.json', import.meta.url)), 'utf8'))

// The building's footprint, in scene coordinates (tools/studio.py: scene x = 8 + source x, z = 8 + source y)
const DOORWAY = { minX: 6.6, maxX: 9.4, z: 0.4 }
const POUFS = [{ x: 5.9, z: 9.2 }, { x: 10.12, z: 9.15 }, { x: 8, z: 6.15 }]
const POUF_R = 0.6
const RECEPTION = { minX: 1.0, maxX: 4.5, minZ: 3.2, maxZ: 4.3 }

describe('layout positions', () => {
  it('docs/layout/positions.json matches the constants (no drift)', () => {
    expect(json).toEqual(JSON.parse(JSON.stringify(P.LAYOUT)))
  })
  it('places the building at the parcel centre', () => {
    expect(P.STUDIO.position).toEqual({ x: 8, y: 0, z: 8 })
    expect(P.STUDIO.src).toBe('models/virvi-studio.glb')
  })
  it('spawns inside, just past the doorway, with Virvi between the door and the lounge', () => {
    expect(P.SPAWN.x).toBeGreaterThan(DOORWAY.minX)
    expect(P.SPAWN.x).toBeLessThan(DOORWAY.maxX)
    expect(P.SPAWN.z).toBeGreaterThan(DOORWAY.z)
    expect(P.VIRVI_SPOT.position.z).toBeGreaterThan(P.SPAWN.z)
    expect(P.VIRVI_SPOT.position.z).toBeLessThan(P.LOUNGE_TABLE.position.z - P.LOUNGE_TABLE.radius)
    expect(P.VIRVI_SPOT.rotationY).toBe(180)
  })
  it("keeps Virvi's spot clear of the furniture", () => {
    const v = P.VIRVI_SPOT.position
    for (const p of POUFS) expect(Math.hypot(v.x - p.x, v.z - p.z)).toBeGreaterThan(POUF_R + 0.5)
    expect(v.x < RECEPTION.minX || v.x > RECEPTION.maxX || v.z < RECEPTION.minZ || v.z > RECEPTION.maxZ).toBe(true)
  })
  it('floats the hologram over the lounge table, facing the entrance', () => {
    expect([P.HOLOGRAM.position.x, P.HOLOGRAM.position.z]).toEqual([P.LOUNGE_TABLE.position.x, P.LOUNGE_TABLE.position.z])
    expect(P.HOLOGRAM.position.y - P.HOLOGRAM.size / 2).toBeGreaterThan(P.LOUNGE_TABLE.top)
    expect(P.HOLOGRAM.rotationY).toBe(0)
  })
  it('hangs one picture on each of the 4 gallery panels, against their faces', () => {
    expect(P.WALL_FRAMES).toHaveLength(4)
    const xs = P.WALL_FRAMES.map((f) => f.x)
    expect(xs[0] + xs[3]).toBeCloseTo(16, 1)
    expect(xs[1] + xs[2]).toBeCloseTo(16, 1)
    for (const f of P.WALL_FRAMES) {
      expect(f.z + P.WALL_FRAME_DEPTH / 2).toBeCloseTo(P.WALL_PANEL_FACE_Z, 5)
      // inside a 2.66 x 3.18 m panel centred 2.75 m up
      expect(P.WALL_FRAME_SIZE).toBeLessThan(2.66)
      expect(f.y - P.WALL_FRAME_SIZE / 2).toBeGreaterThan(2.75 - 3.18 / 2)
      expect(f.y + P.WALL_FRAME_SIZE / 2).toBeLessThan(2.75 + 3.18 / 2)
    }
    for (let i = 1; i < 4; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(P.WALL_FRAME_SIZE)
  })
  it('puts the title between the panels and the gallery sign', () => {
    expect(P.WALL_TITLE.position.y).toBeGreaterThan(4.34)
    expect(P.WALL_TITLE.position.y).toBeLessThan(4.81)
  })
  it('keeps everything inside the parcel and under 20 m', () => {
    const items = [
      ...P.WALL_FRAMES.map((c) => ({ c, hx: P.WALL_FRAME_SIZE / 2, hz: P.WALL_FRAME_DEPTH / 2, top: c.y + P.WALL_FRAME_SIZE / 2 })),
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
})

describe('facing north', () => {
  it('turns the studio about the parcel centre: the spawn goes to the north edge, the centre stays put', () => {
    expect(P.toLocal({ x: 8, y: 0, z: 15 }, 'north')).toEqual({ x: 8, y: 0, z: 1 })
    expect(P.toLocal({ x: 3, y: 2, z: 4 }, 'north')).toEqual({ x: 13, y: 2, z: 12 })
    expect(P.toLocal({ x: 8, y: 1, z: 8 }, 'north')).toEqual({ x: 8, y: 1, z: 8 })
    expect(P.toLocal({ x: 3, y: 2, z: 4 }, 'south')).toEqual({ x: 3, y: 2, z: 4 })
  })
})
