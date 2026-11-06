import { describe, it, expect } from 'vitest'
import { animatorStates, BODY_CLIPS, FACE_CLIPS, revealTarget, yawTowards } from '../src/scene/animation'
import type { Pose, Expression } from '../src/studio/moods'

const LOOPED: Pose[] = ['idle', 'walk', 'run', 'float', 'use_tech', 'sleep', 'sit']
const ONCE: Pose[] = ['wave', 'point', 'jump']

describe('animatorStates', () => {
  it('lists the 10 body clips and the 12 face_* clips', () => {
    const s = animatorStates('idle', 'happy')
    expect(s).toHaveLength(22)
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
  it('loops the idle-like poses and plays wave, point and jump once', () => {
    for (const pose of LOOPED) expect(animatorStates(pose, 'happy').find((x) => x.clip === pose)!.loop).toBe(true)
    for (const pose of ONCE) expect(animatorStates(pose, 'happy').find((x) => x.clip === pose)!.loop).toBe(false)
  })
  it('the face always loops', () => {
    const faces: Expression[] = ['sleepy', 'excited']
    for (const f of faces) expect(animatorStates('wave', f).find((x) => x.clip === `face_${f}`)!.loop).toBe(true)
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
