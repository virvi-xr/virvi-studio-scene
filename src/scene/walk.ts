// Where Virvi can walk inside the studio, and how it gets from one spot to another around the furniture. Pure (no
// @dcl imports), in the layout's frame (positions.ts: facing south, the entrance on the -Z side).
import type { Vec3 } from './positions'

type Box = { x: number; z: number; w: number; d: number }

/** The inside faces of the building's walls (tools/studio.py COLLIDERS: scene x = 8 + blender x, scene z = 8 + blender y). */
export const INTERIOR = { minX: 0.4, maxX: 15.6, minZ: 0.625, maxZ: 15.5 }

/** The furniture's colliders, as floor boxes (centre and size). */
export const OBSTACLES: Box[] = [
  { x: 2.75, z: 3.75, w: 3.45, d: 1.15 }, // reception
  { x: 8, z: 8.15, w: 2.1, d: 2.1 }, // lounge table
  { x: 5.9, z: 9.2, w: 1, d: 1 }, // poufs
  { x: 10.13, z: 9.15, w: 1, d: 1 },
  { x: 8, z: 6.15, w: 1, d: 1 },
  { x: 13.53, z: 7.25, w: 2.15, d: 5.2 }, // workbench
  { x: 1.95, z: 12.35, w: 1.02, d: 1.02 }, // planters
  { x: 14.08, z: 12.35, w: 1.02, d: 1.02 },
  { x: 8, z: 14.96, w: 12.1, d: 0.72 }, // bench
  { x: 6.645, z: 1.25, w: 0.22, d: 1.42 }, // the open door leaves
  { x: 9.355, z: 1.25, w: 0.22, d: 1.42 },
]

/** Virvi's footprint: how far its middle keeps from walls and furniture. */
export const RADIUS = 0.35

/** A player above this is on the roof, not in the studio. */
const ROOF_Y = 3

/** The player is inside the building, on its floor. */
export const inside = (p: Vec3): boolean =>
  p.x > INTERIOR.minX && p.x < INTERIOR.maxX && p.z > INTERIOR.minZ && p.z < INTERIOR.maxZ && p.y < ROOF_Y

/** Virvi fits here: inside the walls and clear of the furniture. */
export function free(x: number, z: number): boolean {
  if (x < INTERIOR.minX + RADIUS || x > INTERIOR.maxX - RADIUS || z < INTERIOR.minZ + RADIUS || z > INTERIOR.maxZ - RADIUS) return false
  return !OBSTACLES.some((b) => Math.abs(x - b.x) < b.w / 2 + RADIUS && Math.abs(z - b.z) < b.d / 2 + RADIUS)
}

// A 0.25 m grid over the parcel for the search
const CELL = 0.25
const N = 64
const idx = (i: number, j: number) => j * N + i
const cellOf = (v: number) => Math.min(N - 1, Math.max(0, Math.floor(v / CELL)))
const centre = (i: number) => (i + 0.5) * CELL
const FREE: boolean[] = []
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) FREE[idx(i, j)] = free(centre(i), centre(j))

/** The free cell nearest to a point (a ring search outwards), or null when the whole grid is blocked. */
function nearestFree(x: number, z: number): [number, number] | null {
  const ci = cellOf(x)
  const cj = cellOf(z)
  for (let r = 0; r < N; r++) {
    let best: [number, number] | null = null
    let bestD = Infinity
    for (let j = cj - r; j <= cj + r; j++) {
      for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= N || j >= N || !FREE[idx(i, j)]) continue
        const d = (centre(i) - x) ** 2 + (centre(j) - z) ** 2
        if (d < bestD) { bestD = d; best = [i, j] }
      }
    }
    if (best) return best
  }
  return null
}

/** The closest point to `p` where Virvi fits (p itself when it does). */
export function nearestStand(p: Vec3): Vec3 {
  if (free(p.x, p.z)) return { x: p.x, y: 0, z: p.z }
  const c = nearestFree(p.x, p.z)
  return c ? { x: centre(c[0]), y: 0, z: centre(c[1]) } : { x: p.x, y: 0, z: p.z }
}

/** A straight walk from a to b stays clear of the walls and furniture. */
export function clearLine(a: Vec3, b: Vec3): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1))
  for (let s = 1; s <= steps; s++) {
    const t = s / steps
    if (!free(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false
  }
  return true
}

/**
 * The corners of a walk from `from` to (the nearest free spot to) `to`, around the furniture: A* over the grid, then
 * pulled tight so Virvi only turns where it has to. Empty when it is already there or there is no way through.
 */
export function findPath(from: Vec3, to: Vec3): Vec3[] {
  const goal = nearestStand(to)
  const start = { x: from.x, y: 0, z: from.z }
  if (Math.hypot(goal.x - start.x, goal.z - start.z) < 0.05) return []
  if (clearLine(start, goal)) return [goal]
  const s = free(start.x, start.z) ? [cellOf(start.x), cellOf(start.z)] : nearestFree(start.x, start.z)
  const g = nearestFree(goal.x, goal.z)
  if (!s || !g) return []
  const cells = astar(s[0], s[1], g[0], g[1])
  if (!cells) return []
  const points = [start, ...cells.slice(1, -1).map(([i, j]) => ({ x: centre(i), y: 0, z: centre(j) })), goal]
  // Pull the path tight: from each corner, jump to the furthest point still in a straight line
  const out: Vec3[] = []
  let at = 0
  while (at < points.length - 1) {
    let next = points.length - 1
    while (next > at + 1 && !clearLine(points[at], points[next])) next--
    out.push(points[next])
    at = next
  }
  return out
}

function astar(si: number, sj: number, gi: number, gj: number): [number, number][] | null {
  const start = idx(si, sj)
  const goal = idx(gi, gj)
  const g = new Map<number, number>([[start, 0]])
  const came = new Map<number, number>()
  const open = new Set<number>([start])
  const h = (k: number) => Math.hypot((k % N) - gi, Math.floor(k / N) - gj)
  const f = new Map<number, number>([[start, h(start)]])
  while (open.size) {
    let cur = -1
    let best = Infinity
    for (const k of open) { const v = f.get(k)!; if (v < best) { best = v; cur = k } }
    if (cur === goal) {
      const path: [number, number][] = []
      for (let k: number | undefined = cur; k !== undefined; k = came.get(k)) path.unshift([k % N, Math.floor(k / N)])
      return path
    }
    open.delete(cur)
    const ci = cur % N
    const cj = Math.floor(cur / N)
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue
        const ni = ci + di
        const nj = cj + dj
        if (ni < 0 || nj < 0 || ni >= N || nj >= N || !FREE[idx(ni, nj)]) continue
        if (di && dj && (!FREE[idx(ci + di, cj)] || !FREE[idx(ci, cj + dj)])) continue // no cutting corners
        const k = idx(ni, nj)
        const ng = g.get(cur)! + (di && dj ? Math.SQRT2 : 1)
        if (ng < (g.get(k) ?? Infinity)) {
          came.set(k, cur)
          g.set(k, ng)
          f.set(k, ng + h(k))
          open.add(k)
        }
      }
    }
  }
  return null
}

/** How far Virvi lets the player get before following, and how close it comes. */
export const FOLLOW_START = 2.6
export const FOLLOW_GAP = 1.4

/** Where Virvi heads to keep up with the player: FOLLOW_GAP from them on its own side, or null when close enough. */
export function followGoal(player: Vec3, me: Vec3): Vec3 | null {
  const dx = me.x - player.x
  const dz = me.z - player.z
  const d = Math.hypot(dx, dz)
  if (d <= FOLLOW_START) return null
  return nearestStand({ x: player.x + (dx / d) * FOLLOW_GAP, y: 0, z: player.z + (dz / d) * FOLLOW_GAP })
}

export const pathLength = (from: Vec3, path: Vec3[]): number =>
  path.reduce((sum, p, i) => sum + Math.hypot(p.x - (i ? path[i - 1] : from).x, p.z - (i ? path[i - 1] : from).z), 0)

/** The poufs Virvi stands on while it works (tools/studio.py COLLIDERS pouf_1..3), and how high their tops are. */
export const SEATS: Vec3[] = [{ x: 5.9, y: 0.53, z: 9.2 }, { x: 10.13, y: 0.53, z: 9.15 }, { x: 8, y: 0.53, z: 6.15 }]

/** The seat closest to `p`: where the player can see Virvi working. */
export const nearestSeat = (p: Vec3): Vec3 =>
  SEATS.reduce((best, s) => (Math.hypot(s.x - p.x, s.z - p.z) < Math.hypot(best.x - p.x, best.z - p.z) ? s : best))

/** The walk to a seat and the hop onto it: round the furniture to its side, then up onto its middle. */
export function perchPath(from: Vec3, seat: Vec3): Vec3[] {
  return [...findPath(from, seat), { x: seat.x, y: seat.y, z: seat.z }]
}

/** Virvi is up on a seat. */
export const perched = (p: Vec3): boolean => p.y > 0.1
