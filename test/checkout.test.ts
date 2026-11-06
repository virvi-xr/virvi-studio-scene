import { describe, it, expect } from 'vitest'
import { TopUpWatch, topUpLanded, CheckoutWatch, CHECKOUT_MS, checkoutNext, priceLabel, topupNext, WALL_NOT_FINALIZED, wallToggle, showFinalize, hasReadyPackage } from '../src/studio/checkout'
import { handoffUrlFor } from '../src/lib/urls'
import type { DesignDetail, FinalizeQuote } from '../src/api/types'

const quote = (o: Partial<FinalizeQuote> = {}): FinalizeQuote =>
  ({ pieces: [], lines: [], totalCents: 0, creditCents: 0, dueCents: 0, blocked: [], giftsUsed: 0, notes: [], ...o }) as FinalizeQuote

const p = (state: string) => ({ category: 'hat', name: 'Hat', revisionNumber: 1, state, kind: 'first', checker: null }) as any

describe('priceLabel', () => {
  it('formats due with two decimals', () => {
    expect(priceLabel(quote({ dueCents: 1250 }))).toBe('$12.50')
    expect(priceLabel(quote({ dueCents: 900 }))).toBe('$9.00')
    expect(priceLabel(quote({ dueCents: 5 }))).toBe('$0.05')
  })
  it('is free with credit or gifts when nothing is due', () => {
    expect(priceLabel(quote({ creditCents: 500 }))).toBe('Free with your credit')
    expect(priceLabel(quote({ giftsUsed: 1 }))).toBe('Free with your credit')
  })
  it('is null when blocked, or when nothing is due and nothing covers it', () => {
    expect(priceLabel(quote({ dueCents: 900, blocked: ['hat'] }))).toBeNull()
    expect(priceLabel(quote())).toBeNull()
    expect(priceLabel(quote({ pieces: [p('entitled'), p('none')] }))).toBeNull()
  })
  it('is Free when nothing is due but a piece is payable (an admin, or fully waived)', () => {
    expect(priceLabel(quote({ pieces: [p('payable')], totalCents: 0 }))).toBe('Free')
    expect(priceLabel(quote({ pieces: [p('entitled'), p('payable')] }))).toBe('Free')
    expect(priceLabel(quote({ pieces: [p('payable')], blocked: ['hat'] }))).toBeNull()
    expect(priceLabel(quote({ pieces: [p('payable')], creditCents: 500 }))).toBe('Free with your credit')
  })
})

describe('checkoutNext / topupNext', () => {
  it('matches the website', () => {
    expect(checkoutNext('d1', null)).toBe('/studio/checkout/?design=d1')
    expect(checkoutNext('d1', [])).toBe('/studio/checkout/?design=d1')
    expect(checkoutNext('d1', ['hat', 'upper_body'])).toBe('/studio/checkout/?design=d1&categories=hat,upper_body')
    expect(topupNext(2)).toBe('/studio/checkout/?topup=2')
  })
  it('is encoded whole by handoffUrlFor', () => {
    const url = handoffUrlFor('https://virvi.io', 'c', checkoutNext('d1', ['a', 'b']))!
    expect(url).toContain('next=%2Fstudio%2Fcheckout%2F%3Fdesign%3Dd1%26categories%3Da%2Cb')
  })
})

const detail = (finalized: { revision: number; status: string }[], wall: any = {}): DesignDetail =>
  ({ wall, pieces: [{ category: 'hat', revision: { number: 2 }, finalized }] }) as any

describe('CheckoutWatch', () => {
  it('times out after 15 minutes', () => {
    const w = new CheckoutWatch()
    expect(w.isOpen(0)).toBe(false)
    w.open('d1', 1000, detail([]))
    expect(w.isOpen(1000 + CHECKOUT_MS - 1)).toBe(true)
    expect(w.isOpen(1000 + CHECKOUT_MS)).toBe(false)
    expect(CHECKOUT_MS).toBe(15 * 60_000)
  })
  it('is not settled on packaging, settled on a new ready, not on one already there', () => {
    const w = new CheckoutWatch()
    w.open('d1', 0, detail([{ revision: 1, status: 'ready' }]))
    expect(w.settled(detail([{ revision: 1, status: 'ready' }]))).toBe(false)
    expect(w.settled(detail([{ revision: 1, status: 'ready' }, { revision: 2, status: 'packaging' }]))).toBe(false)
    expect(w.settled(detail([{ revision: 1, status: 'ready' }, { revision: 2, status: 'ready' }]))).toBe(true)
  })
  it('is not settled when not open', () => {
    expect(new CheckoutWatch().settled(detail([{ revision: 2, status: 'ready' }]))).toBe(false)
  })
})

describe('wallToggle', () => {
  const fin = [{ revision: 2, status: 'ready' }]
  it('hides the toggle until any package is ready', () => {
    expect(wallToggle(detail([]))).toBeNull()
    expect(wallToggle(detail([{ revision: 2, status: 'packaging' }], { shown: false, hidden: false }))).toBeNull()
  })
  it('reflects shown', () => {
    expect(wallToggle(detail(fin, { shown: true, hidden: false }))).toEqual({ label: 'Show it on the wall', on: true, toggle: true })
    expect(wallToggle(detail(fin, { shown: false, hidden: false }))).toEqual({ label: 'Show it on the wall', on: false, toggle: true })
  })
  it('says hidden by Virvi without a toggle', () => {
    expect(wallToggle(detail(fin, { shown: true, hidden: true }))).toEqual({ label: 'Hidden by Virvi', on: false, toggle: false })
  })
  it('survives a later revision: an older ready package still counts', () => {
    const revised = { wall: { shown: true, hidden: false }, pieces: [{ category: 'hat', revision: { number: 3 }, finalized: [{ revision: 2, status: 'ready' }] }] } as any
    expect(hasReadyPackage(revised)).toBe(true)
    expect(wallToggle(revised)).toEqual({ label: 'Show it on the wall', on: true, toggle: true })
    expect(hasReadyPackage(detail([]))).toBe(false)
  })
  it('has the not-finalized copy', () => expect(WALL_NOT_FINALIZED).toBe('Finalize this design to show it on the wall.'))
})

describe('showFinalize', () => {
  const d = (o: any = {}) => ({ pieces: [{ category: 'hat', revision: { number: 2 }, finalized: [] }], activeJob: null, ...o }) as any
  it('shows with a price, a revision, no prompt running and something not yet finalized', () => {
    expect(showFinalize(d(), '$9.00')).toBe(true)
    expect(showFinalize(d(), null)).toBe(false)
    expect(showFinalize(null, '$9.00')).toBe(false)
    expect(showFinalize(d({ activeJob: { type: 'prompt' } }), '$9.00')).toBe(false)
    expect(showFinalize(d({ activeJob: { type: 'render' } }), '$9.00')).toBe(true)
    expect(showFinalize(d({ pieces: [{ category: 'hat', revision: null, finalized: [] }] }), '$9.00')).toBe(false)
    expect(showFinalize(d({ pieces: [{ category: 'hat', revision: { number: 2 }, finalized: [{ revision: 2, status: 'ready' }] }] }), '$9.00')).toBe(false)
  })
})

describe('TopUpWatch', () => {
  const u = (o: any = {}) => ({ promptsLeft: 0, credits: 0, giftedPrompts: 0, ...o }) as any
  it('waits until a count rises', () => {
    const w = new TopUpWatch()
    w.open(0, u())
    expect(w.check(u(), 5000)).toBe('waiting')
    expect(w.check(u({ promptsLeft: 10 }), 10000)).toBe('done')
    const g = new TopUpWatch(); g.open(0, u())
    expect(g.check(u({ giftedPrompts: 1 }), 5000)).toBe('done')
    expect(topUpLanded(u({ credits: 1 }), u({ credits: 2 }))).toBe(true)
  })
  it('times out after 15 minutes', () => {
    const w = new TopUpWatch(); w.open(0, u())
    expect(w.check(u(), CHECKOUT_MS - 1)).toBe('waiting')
    expect(w.check(u(), CHECKOUT_MS)).toBe('done')
  })
  it('takes the first usage as the baseline when none was known', () => {
    const w = new TopUpWatch(); w.open(0, null)
    expect(w.check(u(), 1)).toBe('waiting')
    expect(w.check(u({ promptsLeft: 3 }), 2)).toBe('done')
  })
})
