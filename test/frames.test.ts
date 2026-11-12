import { describe, it, expect } from 'vitest'
import { FRAME_FORMAT, FrameCache, frameIndexAfterDrag, frameSrc, frameSrcFor, emoteSound, playAhead, playback, playsItself, soundTime, spinFrameCount } from '../src/studio/frames'

describe('frameIndexAfterDrag', () => {
  it('moves one frame per 20 px', () => {
    expect(frameIndexAfterDrag(3, 36, 20)).toBe(4)
    expect(frameIndexAfterDrag(3, 36, 60)).toBe(6)
    expect(frameIndexAfterDrag(3, 36, -40)).toBe(1)
  })
  it('ignores less than 20 px', () => {
    expect(frameIndexAfterDrag(3, 36, 19)).toBe(3)
    expect(frameIndexAfterDrag(3, 36, -19)).toBe(3)
  })
  it('wraps both ways', () => {
    expect(frameIndexAfterDrag(35, 36, 20)).toBe(0)
    expect(frameIndexAfterDrag(0, 36, -20)).toBe(35)
    expect(frameIndexAfterDrag(0, 36, -20 * 37)).toBe(35)
  })
  it('stays at 0 with no frames', () => {
    expect(frameIndexAfterDrag(0, 0, 100)).toBe(0)
    expect(frameIndexAfterDrag(5, 1, 100)).toBe(0)
  })
})

describe('frameSrc', () => {
  it('uses png by default (the spike was inconclusive about webp)', () => {
    expect(FRAME_FORMAT).toBe('png')
  })
  it('png mode adds fmt=png with ? or &', () => {
    expect(frameSrcFor('https://virvi.io/api/studio/render-frames/abc', 'png')).toBe('https://virvi.io/api/studio/render-frames/abc?fmt=png')
    expect(frameSrcFor('https://virvi.io/api/studio/render-frames/abc?x=1', 'png')).toBe('https://virvi.io/api/studio/render-frames/abc?x=1&fmt=png')
  })
  it('webp mode leaves the URL alone', () => {
    expect(frameSrcFor('https://virvi.io/f/abc', 'webp')).toBe('https://virvi.io/f/abc')
    expect(frameSrcFor('https://virvi.io/f/abc?x=1', 'webp')).toBe('https://virvi.io/f/abc?x=1')
  })
  it('frameSrc follows FRAME_FORMAT', () => {
    expect(frameSrc('https://virvi.io/f/abc')).toBe(frameSrcFor('https://virvi.io/f/abc', FRAME_FORMAT))
  })
})

describe('spinFrameCount', () => {
  it('an orbit view spins its eye-level ring only', () => {
    expect(spinFrameCount('orbit-male', 122)).toBe(24)
    expect(spinFrameCount('orbit-scene', 24)).toBe(24)
    expect(spinFrameCount('orbit-female', 10)).toBe(10)
  })
  it('other views spin every frame', () => {
    expect(spinFrameCount('spin-male-default', 36)).toBe(36)
    expect(spinFrameCount('walk-male-default-own', 48)).toBe(48)
  })
})

describe('FrameCache', () => {
  it('gives the next 6 frames in each direction, nearest first', () => {
    const c = new FrameCache()
    expect(c.prefetchOrder(10, 36)).toEqual([11, 9, 12, 8, 13, 7, 14, 6, 15, 5, 16, 4])
  })
  it('wraps and never repeats or includes the current frame', () => {
    const c = new FrameCache()
    expect(c.prefetchOrder(0, 36)).toEqual([1, 35, 2, 34, 3, 33, 4, 32, 5, 31, 6, 30])
    expect(c.prefetchOrder(0, 5)).toEqual([1, 4, 2, 3])
    expect(c.prefetchOrder(0, 1)).toEqual([])
    expect(c.prefetchOrder(0, 0)).toEqual([])
  })
  it('take hands out frames not yet requested for this view, then nothing new', () => {
    const c = new FrameCache()
    c.reset('a')
    expect(c.take(10, 36, 4)).toEqual([11, 9, 12, 8])
    expect(c.take(10, 36, 4)).toEqual([13, 7, 14, 6])
    expect(c.take(11, 36, 4)).toEqual([15, 16, 17, 5])
    expect(c.take(11, 36, 4)).toEqual([])
    c.markShown(18)
    expect(c.take(13, 36, 4)).toEqual([19])
  })
  it('reset for another view starts over; the same view keeps its record', () => {
    const c = new FrameCache()
    c.reset('a')
    c.take(0, 36, 2)
    c.reset('a')
    expect(c.take(0, 36, 2)).toEqual([2, 34])
    c.reset('b')
    expect(c.take(0, 36, 2)).toEqual([1, 35])
  })
})

describe('emote playback', () => {
  it('plays walk-arounds and play views by themselves, not spins or orbits', () => {
    expect(playsItself('play-male-default-own-back')).toBe(true)
    expect(playsItself('walk-male-default-dance')).toBe(true)
    expect(playsItself('spin-male-default')).toBe(false)
    expect(playsItself('orbit-male')).toBe(false)
  })
  it('keeps the real speed, at most 12 new frames a second', () => {
    expect(playback(12)).toEqual({ stride: 1, interval: 1 / 12 })
    expect(playback(24)).toEqual({ stride: 2, interval: 2 / 24 })
    expect(playback(7.2)).toEqual({ stride: 1, interval: 1 / 7.2 })
    expect(playback(null)).toEqual({ stride: 1, interval: 1 / 12 })
  })
  it('loads the frames it will show next, wrapping round', () => {
    expect(playAhead(34, 36, 1, 3)).toEqual([35, 0, 1])
    expect(playAhead(118, 120, 2, 3)).toEqual([0, 2, 4])
    expect(playAhead(0, 1, 1, 3)).toEqual([])
  })
})

describe('emote sound', () => {
  const withSound = (kind: string, sound: string | null) => ({
    design: { kind }, pieces: [{ category: kind === 'emote' ? 'emote' : 'hat', revision: { sound } }],
  }) as any
  it("plays an emote design's own sound with its emote views only", () => {
    const d = withSound('emote', 'https://api.virvi.io/api/studio/piece-sounds/t/fart.ogg')
    expect(emoteSound(d, 'play-male-default-own-front')).toBe('https://api.virvi.io/api/studio/piece-sounds/t/fart.ogg')
    expect(emoteSound(d, 'walk-male-default-own')).toBe('https://api.virvi.io/api/studio/piece-sounds/t/fart.ogg')
    expect(emoteSound(d, 'emote-male-default')).toBeNull()
    expect(emoteSound(withSound('emote', null), 'play-male-default-own-front')).toBeNull()
    expect(emoteSound(withSound('wearable', 'x'), 'walk-male-default-dance')).toBeNull()
    expect(emoteSound(null, 'play-male-default-own-front')).toBeNull()
  })
  it('starts the sound where the frames are', () => {
    expect(soundTime(18, 12)).toBe(1.5)
    expect(soundTime(48, 24)).toBe(2)
    expect(soundTime(6, null)).toBe(0.5)
  })
})
