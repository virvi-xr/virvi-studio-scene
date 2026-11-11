// The wall of fame: which entries the panels show and when, labels, the middle panel's slow spin. Pure.
import type { WallEntry } from '../api/types'

export const WALL_LIMIT = 12
export const ROTATE_MS = 8_000
export const REFETCH_MS = 30 * 60_000 // under the 1-2 h signed-URL expiry
export const RETRY_MS = 60_000
export const SPIN_FPS = 2
export const LABEL_MAX = 28
export const EMPTY_WALL_TEXT = 'Be the first on the wall!'

export class WallRotation {
  private entries: WallEntry[] = []
  private loadedAt: number | null = null

  constructor(private readonly slots = 3) {}

  /** Replace the entries; the rotation starts again from the first. */
  load(entries: WallEntry[], now = 0): void {
    this.entries = entries
    this.loadedAt = now
  }

  get loaded(): boolean { return this.loadedAt !== null }
  get count(): number { return this.entries.length }

  /** The entries on the panels now: all of them when there are no more than the slots, else a window moving one entry every 8 s. */
  visible(now: number): WallEntry[] {
    const n = this.entries.length
    if (n <= this.slots) return this.entries.slice()
    const start = Math.floor(Math.max(0, now - (this.loadedAt ?? 0)) / ROTATE_MS) % n
    return Array.from({ length: this.slots }, (_, i) => this.entries[(start + i) % n])
  }

  needsRefetch(now: number): boolean {
    return this.loadedAt === null || now - this.loadedAt >= REFETCH_MS
  }
}

export function truncateLabel(s: string, max = LABEL_MAX): string {
  const chars = Array.from(s)
  return chars.length <= max ? s : chars.slice(0, max - 1).join('') + '…'
}

/** `<name>` then `by <creator>`, each cut to 28 characters. */
export function wallLabel(e: Pick<WallEntry, 'name' | 'creator'>): string {
  const name = truncateLabel(e.name)
  return e.creator ? `${name}\n${truncateLabel(`by ${e.creator}`)}` : name
}

/** The middle panel's frame: 12 frames at 2 fps. */
export function wallSpinFrame(now: number, frames: number): number {
  if (frames <= 0) return 0
  return Math.floor(now / (1000 / SPIN_FPS)) % frames
}

/** Entries to panels: a lone entry hangs in the middle (the left of the middle two, for an even count), otherwise in order. */
export function slotAssign(visible: WallEntry[], slots: number): (WallEntry | null)[] {
  if (visible.length === 1 && slots > 1) return Array.from({ length: slots }, (_, i) => (i === Math.floor((slots - 1) / 2) ? visible[0] : null))
  return Array.from({ length: slots }, (_, i) => visible[i] ?? null)
}

export type TakeoverAt = { designId: string | null; stage: string }

/** A wall entry on the hologram gives way when the visitor's own design changes or moves to another stage. */
export function wallTakeoverEnds(opened: TakeoverAt, now: TakeoverAt): boolean {
  return opened.designId !== now.designId || opened.stage !== now.stage
}

/** After a wall refetch: the entry on the hologram with its fresh signed URLs, or null when it has left the wall (the takeover ends). */
export function freshWallEntry(current: Pick<WallEntry, 'designId'>, entries: WallEntry[]): WallEntry | null {
  return entries.find((e) => e.designId === current.designId) ?? null
}
