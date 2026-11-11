// Virvi's Animator states and the reveal run's target. Pure (no @dcl imports).
import type { Expression, Pose } from '../studio/moods'
import { PARCEL, type Vec3 } from './positions'

export const BODY_CLIPS: Pose[] = ['idle', 'walk', 'run', 'wave', 'point', 'jump', 'sit', 'float', 'use_tech', 'sleep', 'think', 'sad']
export const EXPRESSIONS: Expression[] = [
  'happy', 'excited', 'curious', 'wink', 'laughing', 'surprised', 'determined', 'thinking', 'silly', 'proud', 'sad', 'sleepy',
]
export const FACE_CLIPS = EXPRESSIONS.map((e) => `face_${e}`)

/** Played once, then Virvi settles into idle; everything else loops. Each one's length (tools/virvi.py, 24 fps). */
export const ONCE_MS: Partial<Record<Pose, number>> = { wave: 2000, jump: 1500 }
const ONCE = Object.keys(ONCE_MS) as Pose[]

/** The pose to show: a once-only pose that has already played (`finished`) gives way to idle until something else is wanted. */
export const shownPose = (wanted: Pose, finished: Pose | null): Pose => (wanted === finished ? 'idle' : wanted)

/** While presenting, the design stands this far (degrees) to Virvi's right, so it faces the visitor and points sideways. */
export const PRESENT_TURN = 60

/** The Y rotation (degrees) that puts `target` PRESENT_TURN degrees to the right of a +Z-facing model at `from`. */
export const presentYaw = (from: Vec3, target: Vec3): number => yawTowards(from, target) - PRESENT_TURN

export type AnimState = { clip: string; playing: boolean; loop: boolean; weight: number }

/** One body clip and one face clip playing at weight 1, every other clip stopped. */
export function animatorStates(pose: Pose, face: Expression): AnimState[] {
  return [
    ...BODY_CLIPS.map((clip) => ({ clip, playing: clip === pose, loop: !ONCE.includes(clip), weight: clip === pose ? 1 : 0 })),
    ...FACE_CLIPS.map((clip) => ({ clip, playing: clip === `face_${face}`, loop: true, weight: clip === `face_${face}` ? 1 : 0 })),
  ]
}

/** How far in front of the player Virvi stops. */
export const REVEAL_DISTANCE = 1.2
const MARGIN = 0.5

const clamp = (n: number) => Math.min(PARCEL - MARGIN, Math.max(MARGIN, n))

/** 1.2 m from the player on Virvi's side, on the floor and inside the parcel. Closer than that, Virvi stays put. */
export function revealTarget(player: Vec3, virvi: Vec3): Vec3 {
  const dx = virvi.x - player.x
  const dz = virvi.z - player.z
  const d = Math.hypot(dx, dz)
  if (d <= REVEAL_DISTANCE) return { x: clamp(virvi.x), y: 0, z: clamp(virvi.z) }
  return { x: clamp(player.x + (dx / d) * REVEAL_DISTANCE), y: 0, z: clamp(player.z + (dz / d) * REVEAL_DISTANCE) }
}

/** The Y rotation (degrees) that turns a +Z-facing model at `from` towards `to`. */
export const yawTowards = (from: Vec3, to: Vec3): number => (Math.atan2(to.x - from.x, to.z - from.z) * 180) / Math.PI
