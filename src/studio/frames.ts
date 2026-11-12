// Render frames on the hologram: which frame a drag lands on, the frame URL, what to load ahead, and an emote view's
// playback and sound. Pure.
import type { DesignDetail } from '../api/types'

/** The frame format the scene asks for. The webp spike was inconclusive, and the server serves `?fmt=png`. */
export const FRAME_FORMAT: 'webp' | 'png' = 'png'

/** Pixels of drag per frame. */
export const DRAG_PX_PER_FRAME = 20
/** An orbit view's first frames are its eye-level ring; the rest of the sphere is not a horizontal spin. */
export const ORBIT_RING = 24
/** How many frames to load ahead of the current one, in each direction. */
export const PREFETCH_EACH_WAY = 6

const mod = (n: number, m: number) => ((n % m) + m) % m

export function frameIndexAfterDrag(current: number, frames: number, dragPx: number): number {
  if (frames <= 1) return 0
  return mod(current + Math.trunc(dragPx / DRAG_PX_PER_FRAME), frames)
}

export function frameSrcFor(url: string, format: 'webp' | 'png'): string {
  if (format !== 'png') return url
  return `${url}${url.includes('?') ? '&' : '?'}fmt=png`
}

export const frameSrc = (url: string): string => frameSrcFor(url, FRAME_FORMAT)

/** How many frames a view spins through: an orbit's ring, every frame otherwise. */
export const spinFrameCount = (viewKey: string, frames: number): number =>
  viewKey.startsWith('orbit-') ? Math.min(frames, ORBIT_RING) : frames

/** Which frames to load ahead, and which have already been asked for in the current view. */
export class FrameCache {
  private view: string | null = null
  private requested = new Set<number>()

  /** The next 6 frames each way, nearest first, alternating forward and back; never the current one or a repeat. */
  prefetchOrder(current: number, frames: number): number[] {
    const out: number[] = []
    if (frames <= 1) return out
    for (let step = 1; step <= PREFETCH_EACH_WAY; step++) {
      for (const i of [mod(current + step, frames), mod(current - step, frames)]) {
        if (i !== mod(current, frames) && !out.includes(i)) out.push(i)
      }
    }
    return out
  }

  /** Start a view; the same view keeps its record of what was asked for. */
  reset(view: string): void {
    if (view === this.view) return
    this.view = view
    this.requested.clear()
  }

  markShown(index: number): void { this.requested.add(index) }

  /** Up to `n` frames around `current` that haven't been asked for yet; they count as asked for from now on. */
  take(current: number, frames: number, n: number): number[] {
    this.markShown(current)
    const out = this.prefetchOrder(current, frames).filter((i) => !this.requested.has(i)).slice(0, n)
    out.forEach((i) => this.requested.add(i))
    return out
  }
}

/** The fastest the hologram swaps frames by itself: each new frame is a texture to load. */
export const PLAY_MAX_FPS = 12
/** Without a rate from the server, a play view's (the worker renders those at 12). */
export const PLAY_DEFAULT_FPS = 12

/** An emote view (a walk-around or a play view): it plays by itself rather than waiting to be spun. */
export const playsItself = (viewKey: string): boolean => viewKey.startsWith('walk-') || viewKey.startsWith('play-')

/**
 * How an emote view plays back: every `stride`-th frame, `interval` seconds apart, so it keeps the render's real speed
 * without swapping textures more than PLAY_MAX_FPS times a second.
 */
export function playback(fps: number | null | undefined): { stride: number; interval: number } {
  const rate = fps && fps > 0 ? fps : PLAY_DEFAULT_FPS
  const stride = Math.max(1, Math.round(rate / PLAY_MAX_FPS))
  return { stride, interval: stride / rate }
}

/** The frames to load next while playing: the next `n` it will show, in order. */
export const playAhead = (current: number, frames: number, stride: number, n: number): number[] =>
  frames <= 1 ? [] : Array.from({ length: n }, (_, k) => mod(current + (k + 1) * stride, frames)).filter((i, k, a) => i !== current && a.indexOf(i) === k)

/** The emote's sound to play with an emote view: an emote design's own (its revision's signed link), else none. */
export function emoteSound(detail: DesignDetail | null, viewKey: string | null): string | null {
  if (!detail || !viewKey || detail.design.kind !== 'emote' || !playsItself(viewKey)) return null
  return detail.pieces.find((p) => p.category === 'emote')?.revision?.sound ?? null
}

/** Where in the sound a frame falls: the frames step through the emote at `fps`, from its start. */
export const soundTime = (frame: number, fps: number | null | undefined): number => frame / (fps && fps > 0 ? fps : PLAY_DEFAULT_FPS)
