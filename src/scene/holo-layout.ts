// Where the hologram's world buttons sit, in the rig's frame (metres from the plane's centre), and how big their
// labels can be. Pure, so the tests can check nothing overlaps and every label fits its button.
import { HOLOGRAM } from './positions'

export type Rect = { x: number; y: number; w: number; h: number }

const half = HOLOGRAM.size / 2
const GAP = 0.08

export const ARROW = { w: 0.2, h: 0.3 }
export const LEFT_ARROW: Rect = { x: -half - 0.17, y: 0, ...ARROW }
export const RIGHT_ARROW: Rect = { x: half + 0.17, y: 0, ...ARROW }

/** The left column: the clipping check, pause/play, then Finalize, Download and the wall toggle. Clear of the ◀ arrow. */
const SIDE_W = 1.1
const SIDE_H = 0.18
const sideX = LEFT_ARROW.x - ARROW.w / 2 - GAP - SIDE_W / 2
const side = (y: number): Rect => ({ x: sideX, y, w: SIDE_W, h: SIDE_H })
export const FINE = side(0.24)
export const CLIP = side(0.02)
/** Pause or play an emote view, and its sound on or off, side by side between the checks and Finalize. */
const HALF_W = (SIDE_W - GAP) / 2
export const PLAY: Rect = { x: sideX - (SIDE_W - HALF_W) / 2, y: -0.19, w: HALF_W, h: SIDE_H }
export const SOUND: Rect = { x: sideX + (SIDE_W - HALF_W) / 2, y: -0.19, w: HALF_W, h: SIDE_H }
export const FINALIZE = side(-0.4)
export const DOWNLOAD = side(-0.62)
export const WALL_TOGGLE = side(-0.84)

/** A wall entry's Back and Marketplace buttons, right of the ▶ arrow. */
const ENTRY_W = 1.4
const entryX = RIGHT_ARROW.x + ARROW.w / 2 + GAP + ENTRY_W / 2
export const BACK: Rect = { x: entryX, y: 0.15, w: ENTRY_W, h: SIDE_H }
export const MARKET: Rect = { x: entryX, y: -0.07, w: ENTRY_W, h: SIDE_H }

/** Roughly how wide one character of a TextShape is at fontSize 1, and how tall a line is. */
export const CHAR_W = 0.062
export const LINE_H = 0.17

/** The biggest fontSize (at most 1) at which `label` fits inside a w x h button with a little margin. */
export function labelFontSize(label: string, w: number, h: number): number {
  const byHeight = (h * 0.85) / LINE_H
  const byWidth = label.length ? (w * 0.88) / (label.length * CHAR_W) : 1
  return Math.min(1, byHeight, byWidth)
}

export const overlaps = (a: Rect, b: Rect): boolean =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2
