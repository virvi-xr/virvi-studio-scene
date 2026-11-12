import { describe, it, expect } from 'vitest'
import { clearLine, findPath, FOLLOW_GAP, followGoal, free, inside, nearestStand, OBSTACLES, pathLength } from '../src/scene/walk'
import { VIRVI_SPOT, LOUNGE_TABLE, type Vec3 } from '../src/scene/positions'

const p = (x: number, z: number, y = 0): Vec3 => ({ x, y, z })

/** Every leg of the walk is clear of the walls and furniture. */
const walkable = (from: Vec3, path: Vec3[]) => path.every((pt, i) => clearLine(i ? path[i - 1] : from, pt))

describe('walk', () => {
  it("Virvi's spot is free and the lounge table is not", () => {
    expect(free(VIRVI_SPOT.position.x, VIRVI_SPOT.position.z)).toBe(true)
    expect(free(LOUNGE_TABLE.position.x, LOUNGE_TABLE.position.z)).toBe(false)
    for (const b of OBSTACLES) expect(free(b.x, b.z)).toBe(false)
  })
  it('knows the player is inside the studio, not in the street or on the roof', () => {
    expect(inside(p(8, 10))).toBe(true)
    expect(inside(p(8, -3))).toBe(false) // in the street, off the parcel
    expect(inside(p(8, 10, 6.7))).toBe(false)
  })
  it('goes straight when nothing is in the way', () => {
    expect(findPath(p(8, 3.5), p(4, 6))).toEqual([p(4, 6)])
  })
  it('walks round the lounge table and poufs rather than through them', () => {
    const from = p(8, 4.5)
    const path = findPath(from, p(8, 11.5))
    expect(path.length).toBeGreaterThan(1)
    expect(walkable(from, path)).toBe(true)
    expect(path[path.length - 1]).toEqual(p(8, 11.5))
    expect(pathLength(from, path)).toBeLessThan(12)
  })
  it('gets behind the workbench and back to the door from the far corner', () => {
    const from = p(14.8, 14.5)
    const path = findPath(from, VIRVI_SPOT.position)
    expect(walkable(from, path)).toBe(true)
    expect(path[path.length - 1]).toEqual(p(VIRVI_SPOT.position.x, VIRVI_SPOT.position.z))
  })
  it('stops short at the nearest free spot when the target is inside furniture', () => {
    const goal = nearestStand(LOUNGE_TABLE.position)
    expect(free(goal.x, goal.z)).toBe(true)
    expect(Math.hypot(goal.x - 8, goal.z - 8.15)).toBeLessThan(2)
  })
  it('is already there: no walk', () => {
    expect(findPath(p(4, 6), p(4, 6))).toEqual([])
  })
  it('follows only once the player is a little way off, and stops FOLLOW_GAP from them on its own side', () => {
    expect(followGoal(p(4, 6), p(5, 6))).toBeNull()
    const goal = followGoal(p(3, 10), p(8, 3.5))!
    expect(Math.hypot(goal.x - 3, goal.z - 10)).toBeCloseTo(FOLLOW_GAP, 5)
    expect(goal.z).toBeLessThan(10)
  })
})
