import { describe, expect, it } from 'vitest'
import * as L from '../src/scene/holo-layout'
import { HOLOGRAM } from '../src/scene/positions'

const plane: L.Rect = { x: 0, y: 0, w: HOLOGRAM.size, h: HOLOGRAM.size }

describe('hologram buttons', () => {
  it('keep clear of each other, the arrows and the plane when shown together', () => {
    const own = [L.LEFT_ARROW, L.RIGHT_ARROW, L.FINE, L.CLIP, L.PLAY, L.SOUND, L.FINALIZE, L.DOWNLOAD, L.WALL_TOGGLE]
    const entry = [L.LEFT_ARROW, L.RIGHT_ARROW, L.BACK, L.MARKET]
    for (const set of [own, entry]) {
      set.forEach((a, i) => set.slice(i + 1).forEach((b) => expect(L.overlaps(a, b), JSON.stringify([a, b])).toBe(false)))
      set.filter((r) => r.w > L.ARROW.w).forEach((r) => expect(L.overlaps(r, plane)).toBe(false))
    }
  })

  it('stay above the lounge table', () => {
    expect(HOLOGRAM.position.y + L.WALL_TOGGLE.y - L.WALL_TOGGLE.h / 2).toBeGreaterThan(0.6)
  })

  it('shrink a long label to fit its button and leave short ones full size', () => {
    const long = 'Finalize Free with your credit'
    const size = L.labelFontSize(long, L.FINALIZE.w, L.FINALIZE.h)
    expect(long.length * L.CHAR_W * size).toBeLessThanOrEqual(L.FINALIZE.w * 0.9)
    expect(size).toBeGreaterThan(0.45)
    expect(L.labelFontSize('<', L.ARROW.w, L.ARROW.h)).toBe(1)
    expect(L.labelFontSize('I see clipping', L.CLIP.w, L.CLIP.h) * L.LINE_H).toBeLessThanOrEqual(L.CLIP.h)
  })
})
