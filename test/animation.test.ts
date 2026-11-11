import { describe, it, expect } from 'vitest'
import { animatorStates, BODY_CLIPS, FACE_CLIPS, ONCE_MS, PRESENT_TURN, presentYaw, revealTarget, shownPose, yawTowards } from '../src/scene/animation'
import type { Pose, Expression } from '../src/studio/moods'

const LOOPED: Pose[] = ['idle', 'walk', 'run', 'point', 'float', 'use_tech', 'sleep', 'sit', 'think', 'sad']
const ONCE: Pose[] = ['wave', 'jump']

describe('animatorStates', () => {
  it('lists the 12 body clips and the 12 face_* clips', () => {
    const s = animatorStates('idle', 'happy')
    expect(s).toHaveLength(24)
    expect(s.map((x) => x.clip)).toEqual([...BODY_CLIPS, ...FACE_CLIPS])
    expect(FACE_CLIPS.every((c) => c.startsWith('face_'))).toBe(true)
  })
  it('plays exactly one body clip and one face clip at weight 1, the rest stopped', () => {
    for (const pose of [...LOOPED, ...ONCE]) {
      const s = animatorStates(pose, 'proud')
      const playing = s.filter((x) => x.playing)
      expect(playing.map((x) => x.clip)).toEqual([pose, 'face_proud'])
      expect(playing.every((x) => x.weight === 1)).toBe(true)
      expect(s.filter((x) => !x.playing).every((x) => x.weight === 0)).toBe(true)
    }
  })
  it('loops the held poses and plays wave and jump once', () => {
    for (const pose of LOOPED) expect(animatorStates(pose, 'happy').find((x) => x.clip === pose)!.loop).toBe(true)
    for (const pose of ONCE) expect(animatorStates(pose, 'happy').find((x) => x.clip === pose)!.loop).toBe(false)
  })
  it('the face always loops', () => {
    const faces: Expression[] = ['sleepy', 'excited']
    for (const f of faces) expect(animatorStates('wave', f).find((x) => x.clip === `face_${f}`)!.loop).toBe(true)
  })
})

describe('once-only poses', () => {
  it('wave and jump have a length, and nothing else does', () => {
    expect(Object.keys(ONCE_MS).sort()).toEqual(['jump', 'wave'])
    expect(ONCE_MS.wave).toBe(2000)
    expect(ONCE_MS.jump).toBe(1500)
  })
  it('a finished wave or jump gives way to idle while it is still wanted', () => {
    expect(shownPose('wave', 'wave')).toBe('idle')
    expect(shownPose('jump', 'jump')).toBe('idle')
  })
  it('anything not yet finished shows as itself', () => {
    expect(shownPose('wave', null)).toBe('wave')
    expect(shownPose('point', 'wave')).toBe('point')
    expect(shownPose('wave', 'jump')).toBe('wave')
  })
})

describe('presentYaw', () => {
  it('puts the design 60 degrees to the right of where Virvi faces', () => {
    expect(PRESENT_TURN).toBe(60)
    expect(presentYaw({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 5 })).toBeCloseTo(-60)
    expect(presentYaw({ x: 0, y: 0, z: 0 }, { x: 5, y: 0, z: 0 })).toBeCloseTo(30)
  })
})

describe('revealTarget', () => {
  it('stops 1.2 m from the player, on the side Virvi comes from', () => {
    const t = revealTarget({ x: 8, y: 0, z: 2 }, { x: 8, y: 0, z: 8 })
    expect(t.x).toBeCloseTo(8)
    expect(t.z).toBeCloseTo(3.2)
    expect(t.y).toBe(0)
  })
  it('works on a diagonal', () => {
    const t = revealTarget({ x: 4, y: 0, z: 4 }, { x: 7, y: 0, z: 8 })
    expect(Math.hypot(t.x - 4, t.z - 4)).toBeCloseTo(1.2)
    expect(t.x).toBeCloseTo(4 + 0.72)
    expect(t.z).toBeCloseTo(4 + 0.96)
  })
  it('stays on the floor even if the player jumps', () => {
    expect(revealTarget({ x: 8, y: 3, z: 2 }, { x: 8, y: 0, z: 8 }).y).toBe(0)
  })
  it('a player already closer than 1.2 m: Virvi stays where it is', () => {
    const t = revealTarget({ x: 8, y: 0, z: 7.5 }, { x: 8, y: 0, z: 8 })
    expect(t).toEqual({ x: 8, y: 0, z: 8 })
  })
  it('clamps inside the parcel, 0.5..15.5', () => {
    const t = revealTarget({ x: 0.1, y: 0, z: -3 }, { x: -5, y: 0, z: -9 })
    expect(t.x).toBeGreaterThanOrEqual(0.5)
    expect(t.z).toBeGreaterThanOrEqual(0.5)
    const u = revealTarget({ x: 16, y: 0, z: 16 }, { x: 30, y: 0, z: 30 })
    expect(u.x).toBeLessThanOrEqual(15.5)
    expect(u.z).toBeLessThanOrEqual(15.5)
  })
})

describe('yawTowards', () => {
  it('0 deg faces +Z, 90 faces +X, 180 faces -Z', () => {
    expect(yawTowards({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 5 })).toBeCloseTo(0)
    expect(yawTowards({ x: 0, y: 0, z: 0 }, { x: 5, y: 0, z: 0 })).toBeCloseTo(90)
    expect(Math.abs(yawTowards({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -5 }))).toBeCloseTo(180)
    expect(yawTowards({ x: 0, y: 0, z: 0 }, { x: -5, y: 0, z: 0 })).toBeCloseTo(-90)
  })
})
