// Finalizing and paying: the price on the button, the website's checkout paths, and knowing when a payment landed. Pure.
import type { DesignDetail, FinalizeQuote, Usage } from '../api/types'
import { isFinalized, revisionKeyOf } from './state'

export const CHECKOUT_MS = 15 * 60_000
export const CHECKOUT_FAILED_LINE = "I couldn't make your checkout link. Try again in a moment."
export const WALL_NOT_FINALIZED = 'Finalize this design to show it on the wall.'

/**
 * The Finalize button's label; null when there is nothing to finalize (blocked, or nothing due, nothing covering it and
 * nothing payable). Nothing due on a payable piece with no credit (an admin, or fully waived) is 'Free'.
 */
export function priceLabel(quote: FinalizeQuote): string | null {
  if (quote.blocked.length > 0) return null
  if (quote.dueCents > 0) return `$${Math.floor(quote.dueCents / 100)}.${String(quote.dueCents % 100).padStart(2, '0')}`
  if (quote.creditCents > 0 || quote.giftsUsed > 0) return 'Free with your credit'
  if (quote.pieces.some((p) => p.state === 'payable') || quote.lines.length > 0) return 'Free'
  return null
}

/** The website's checkoutHref (apps/web/src/lib/studio.ts), copied. */
export function checkoutNext(designId: string, categories: string[] | null): string {
  return `/studio/checkout/?design=${designId}${categories?.length ? `&categories=${categories.join(',')}` : ''}`
}

export const topupNext = (packs: number): string => `/studio/checkout/?topup=${packs}`

const readyKeys = (detail: DesignDetail): Set<string> => {
  const keys = new Set<string>()
  for (const p of detail.pieces) for (const f of p.finalized) if (f.status === 'ready') keys.add(`${p.category}:${f.revision}`)
  return keys
}

/** A checkout open on the website: keeps polling at 5 s, and says when a new ready entitlement shows up. */
export class CheckoutWatch {
  private openAt: number | null = null
  private before = new Set<string>()
  designId: string | null = null

  open(designId: string, at: number, detail: DesignDetail | null) {
    this.designId = designId
    this.openAt = at
    this.before = detail ? readyKeys(detail) : new Set()
  }

  close() { this.openAt = null }

  isOpen(now: number): boolean { return this.openAt !== null && now - this.openAt < CHECKOUT_MS }

  /** A piece gained a ready entry that wasn't there at open. Not clock-based. */
  settled(detail: DesignDetail): boolean {
    if (this.openAt === null) return false
    for (const k of readyKeys(detail)) if (!this.before.has(k)) return true
    return false
  }
}

export type WallToggle = { label: string; on: boolean; toggle: boolean }

/** Any piece has a ready package, of any revision: it survives a later revision (and a paused account). */
export const hasReadyPackage = (detail: DesignDetail): boolean => readyKeys(detail).size > 0

/** The Finalize button: a price, a revision, no prompt running, and something not finalized yet. Not stage-based. */
export function showFinalize(detail: DesignDetail | null, label: string | null): boolean {
  return !!detail && !!revisionKeyOf(detail) && detail.activeJob?.type !== 'prompt' && !isFinalized(detail) && label !== null
}

/** The wall button: once any package is ready; "Hidden by Virvi" (no toggle) when the owner hid it. */
export function wallToggle(detail: DesignDetail): WallToggle | null {
  if (!hasReadyPackage(detail)) return null
  if (detail.wall?.hidden) return { label: 'Hidden by Virvi', on: false, toggle: false }
  return { label: 'Show it on the wall', on: !!detail.wall?.shown, toggle: true }
}

/** Did a top-up land: any of the prompt counts rose above what they were when the link opened. */
export function topUpLanded(before: Usage, now: Usage): boolean {
  return now.promptsLeft > before.promptsLeft || now.credits > before.credits || now.giftedPrompts > before.giftedPrompts
}

/** A top-up checkout open on the website: the usage is re-read every 5 s until it rises or 15 min pass. */
export class TopUpWatch {
  private openAt: number | null = null
  private before: Usage | null = null

  open(at: number, usage: Usage | null) { this.openAt = at; this.before = usage }
  get active(): boolean { return this.openAt !== null }
  close() { this.openAt = null; this.before = null }

  /** 'done' once it landed or timed out (the caller closes the watch); the first usage seen is the baseline if none was known. */
  check(usage: Usage | null, now: number): 'waiting' | 'done' {
    if (this.openAt === null) return 'done'
    if (now - this.openAt >= CHECKOUT_MS) return 'done'
    if (!usage) return 'waiting'
    if (!this.before) { this.before = usage; return 'waiting' }
    return topUpLanded(this.before, usage) ? 'done' : 'waiting'
  }
}
