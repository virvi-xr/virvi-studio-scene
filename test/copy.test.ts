import { describe, it, expect } from 'vitest'
import { refusalText, untilReset, PAUSED_NOTE } from '../src/studio/copy'

const now = new Date('2026-01-01T00:00:00Z')

describe('untilReset', () => {
  it('formats minutes and hours', () => {
    expect(untilReset('2026-01-01T00:20:00Z', now)).toBe('20 min')
    expect(untilReset('2026-01-01T03:20:00Z', now)).toBe('3 h 20 min')
    expect(untilReset('2025-12-31T00:00:00Z', now)).toBe('0 min')
  })
})

describe('refusalText', () => {
  it('matches the website copy', () => {
    expect(refusalText({ code: 'allowance', resetsAt: '2026-01-01T03:20:00Z' }, now)).toEqual({
      text: 'You’ve used today’s prompts. More at midnight UTC (in 3 h 20 min).', action: 'topup',
    })
    expect(refusalText({ code: 'allowance' }, now)).toEqual({ text: 'You’ve used today’s prompts. More at midnight UTC.', action: 'topup' })
    expect(refusalText({ code: 'cost_ceiling' }, now)).toEqual({ text: 'The studio needs a rest for today. Come back tomorrow.' })
    expect(refusalText({ code: 'busy' }, now)).toEqual({ text: 'The agent is still working on your last message.' })
    expect(refusalText({ code: 'not_seen' }, now)).toEqual({ text: 'Play that emote first, then report what you see.' })
    expect(refusalText({ code: 'payments_unavailable' }, now)).toEqual({ text: 'Payments aren’t available right now.' })
    expect(refusalText({ code: 'rate_unavailable' }, now)).toEqual({ text: 'MANA pricing is unavailable right now. Try again in a minute, or pay by card.' })
  })
  it('open_design_limit drops the upgrade and offers to archive', () => {
    expect(refusalText({ code: 'open_design_limit' }, now)).toEqual({ text: 'Your plan has room for one open design. Archive or finalize the one you have to start another.', action: 'archive' })
  })
  it('checks_failed names the pieces', () => {
    expect(refusalText({ code: 'checks_failed', categories: ['upper_body', 'hat'] }, now)).toEqual({
      text: 'upper body and hat failed the checker. Ask the agent to fix it: it doesn’t use a prompt.', action: 'fix',
    })
    expect(refusalText({ code: 'checks_failed' }, now).text).toBe('A piece failed the checker. Ask the agent to fix it: it doesn’t use a prompt.')
  })
  it('clipping_fix_limit names the emote', () => {
    const tail = ' twice. Describe what you see in a prompt and the agent will take another look.'
    expect(refusalText({ code: 'clipping_fix_limit', emote: 'dance' }, now).text).toBe('We’ve tried to fix the clipping in the dance' + tail)
    expect(refusalText({ code: 'clipping_fix_limit', emote: 'own' }, now).text).toBe('We’ve tried to fix the clipping in the emote' + tail)
    expect(refusalText({ code: 'clipping_fix_limit' }, now).text).toBe('We’ve tried to fix the clipping in the emote' + tail)
  })
  it('falls back for unknown codes', () => {
    expect(refusalText({ code: 'wat' }, now)).toEqual({ text: 'Something went wrong. Try again in a moment.' })
    expect(refusalText({}, now)).toEqual({ text: 'Something went wrong. Try again in a moment.' })
  })
})

describe('PAUSED_NOTE', () => {
  it("is the website's copy", () => {
    expect(PAUSED_NOTE).toBe('Your studio access is paused, so you can’t send new messages. You can still finalize and download your designs. Contact support@virvi.io.')
  })
})
