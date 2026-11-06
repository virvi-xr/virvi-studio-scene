// Render frames on the hologram: which frame a drag lands on, the frame URL, and what to load ahead. Pure.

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
