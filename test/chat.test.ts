import { describe, it, expect } from 'vitest'
import { cut, cutWords, buttonWidth, messageText, bubbleHeight, canExpand, fullText, promptSuggestions, EXPANDED_CHARS, plateSize, progressLines, promptsLine, outOfPrompts, switcherDesigns, proposalSlots, toggleSlot, promptBody, retryAction, KIND_CHOICES, MAX_PROMPT, showsStudio, promptsBlocked } from '../src/studio/chat'
import type { Message, PublicDesign, Usage } from '../src/api/types'

const msg = (role: Message['role'], text: string, proposal: Message['proposal'] = null): Message =>
  ({ id: text, role, agent: null, text, proposal, jobId: null, createdAt: '' })
const design = (id: string, createdAt: string, archivedAt: string | null = null): PublicDesign =>
  ({ id, name: id, kind: 'wearable', agent: 'codex', status: 'idle', archivedAt, lastJobAt: null, finalizedAt: null, createdAt })

describe('cut and messageText', () => {
  it('cuts to 600 characters with an ellipsis', () => {
    const t = cut('a'.repeat(700), 600)
    expect(t).toHaveLength(600)
    expect(t.endsWith('…')).toBe(true)
    expect(cut('short', 600)).toBe('short')
    expect(cut('a'.repeat(600), 600)).toBe('a'.repeat(600))
  })
  it('every message shows its Markdown as rich text, cut to a short version', () => {
    expect(messageText(msg('agent', '**Bold** and `code`'))).toBe('<b>Bold</b> and code')
    expect(messageText(msg('user', '# Agent Task: **Build** it'))).toBe('<b>Agent Task: <b>Build</b> it</b>')
    expect(messageText(msg('agent', 'x'.repeat(900)))).toHaveLength(360)
    expect(messageText(msg('user', 'line one\n\nline two'))).toBe('line one\n\nline two')
    expect(messageText(msg('agent', Array.from({ length: 10 }, (_, i) => `- item ${i}`).join('\n'))).split('\n')).toHaveLength(6)
  })
})

describe('prompts', () => {
  it('the prompts line', () => {
    expect(promptsLine({ promptsLeft: 7 } as Usage)).toBe('7 prompts left today')
    expect(promptsLine(null)).toBe('')
  })
  it('out of prompts at zero', () => {
    expect(outOfPrompts({ promptsLeft: 0 } as Usage)).toBe(true)
    expect(outOfPrompts({ promptsLeft: 1 } as Usage)).toBe(false)
    expect(outOfPrompts(null)).toBe(false)
  })
  it('a prompt is 1-4000 characters, trimmed; slots ride along when given', () => {
    expect(MAX_PROMPT).toBe(4000)
    expect(promptBody('  a hat  ', null)).toEqual({ text: 'a hat' })
    expect(promptBody('a hat', ['hat', 'feet'])).toEqual({ text: 'a hat', selectedSlots: ['hat', 'feet'] })
    expect(promptBody('   ', null)).toBeNull()
    expect(promptBody('x'.repeat(4001), null)).toBeNull()
    expect(promptBody('x'.repeat(4000), null)).toEqual({ text: 'x'.repeat(4000) })
  })
  it('an empty slot pick sends no slots', () => {
    expect(promptBody('ok', [])).toEqual({ text: 'ok' })
  })
})

describe('switcherDesigns', () => {
  it('open (non-archived) designs, newest first', () => {
    const list = switcherDesigns([design('a', '2026-01-01'), design('b', '2026-03-01'), design('c', '2026-02-01', '2026-02-02')])
    expect(list.map((d) => d.id)).toEqual(['b', 'a'])
  })
})

describe('proposal slots', () => {
  const proposal = { slots: [{ category: 'hat', recommended: true }, { category: 'feet', recommended: false }, { category: 'upper_body', recommended: true }] }
  it('the newest agent message proposal, with the recommended ones ticked', () => {
    const p = proposalSlots([msg('agent', 'old', proposal), msg('user', 'q'), msg('agent', 'new', proposal)])
    expect(p).toEqual({ messageId: 'new', slots: proposal.slots, ticked: ['hat', 'upper_body'] })
  })
  it('none when the newest agent message has no proposal', () => {
    expect(proposalSlots([msg('agent', 'a', proposal), msg('agent', 'b')])).toBeNull()
    expect(proposalSlots([])).toBeNull()
  })
  it('toggleSlot adds and removes', () => {
    expect(toggleSlot(['hat'], 'feet')).toEqual(['hat', 'feet'])
    expect(toggleSlot(['hat', 'feet'], 'hat')).toEqual(['feet'])
  })
})

describe('retryAction', () => {
  const messages = [msg('user', 'first'), msg('agent', 'a'), msg('user', 'make it red'), msg('agent', 'b')]
  it('Try again re-sends the last prompt', () => {
    expect(retryAction('resend', messages)).toEqual({ label: 'Try again', body: { text: 'make it red' } })
    expect(retryAction('resend', [])).toBeNull()
  })
  it('Keep going and Fix it are free', () => {
    expect(retryAction('continue', messages)).toEqual({ label: 'Keep going', body: { continue: true } })
    expect(retryAction('fix_checks', messages)).toEqual({ label: 'Fix it', body: { fixChecks: true } })
    expect(retryAction(null, messages)).toBeNull()
  })
})

describe('KIND_CHOICES', () => {
  it('copies the website kinds', () => {
    expect(KIND_CHOICES).toEqual([['wearable', 'Wearable'], ['emote', 'Emote'], ['scene', 'Building or furniture']])
  })
})

describe('studio stages', () => {
  it('a paused account still sees its designs, but can neither prompt nor start one', () => {
    expect(showsStudio('paused')).toBe(true)
    expect(promptsBlocked('paused')).toBe(true)
    for (const st of ['no_design', 'ready', 'finalized', 'needs_input', 'failed'] as const) expect(promptsBlocked(st)).toBe(false)
    for (const st of ['guest', 'signing_in', 'unavailable', 'not_studio'] as const) expect(showsStudio(st)).toBe(false)
  })
})

describe('bubbleHeight', () => {
  it('grows with the wrapped lines of its text', () => {
    const one = bubbleHeight('short', 17, 560)
    const many = bubbleHeight('x'.repeat(280), 17, 560)
    expect(one).toBeGreaterThan(17)
    expect(many).toBeGreaterThan(one * 3)
  })
  it('is never below one line', () => {
    expect(bubbleHeight('', 17, 560)).toBe(bubbleHeight('a', 17, 560))
  })
})

describe('progressLines', () => {
  it('keeps the last two, cleaned and shortened', () => {
    const lines = progressLines(['one', '**two**', 'x'.repeat(200)])
    expect(lines).toEqual(['two', 'x'.repeat(79) + '…'])
  })
  it('is empty for no progress', () => {
    expect(progressLines([])).toEqual([])
  })
})

describe('plateSize', () => {
  it('is empty for no text', () => {
    expect(plateSize('', 1, 2)).toEqual({ width: 0, height: 0 })
  })
  it('fits short text and grows taller, not wider, past the wrap width', () => {
    const short = plateSize('Hi!', 1, 2)
    const long = plateSize('x'.repeat(200), 1, 2)
    expect(short.width).toBeLessThan(1)
    expect(long.width).toBeLessThanOrEqual(2 + 0.25)
    expect(long.height).toBeGreaterThan(short.height * 3)
  })
  it('counts each line of a multi-line text', () => {
    expect(plateSize('a\nb', 1, 2).height).toBeGreaterThan(plateSize('a', 1, 2).height)
  })
})

describe('cutWords', () => {
  it('cuts at the last space before the limit and adds an ellipsis', () => {
    expect(cutWords('the checked locomotion views', 20)).toBe('the checked…')
  })
  it('leaves short text alone and hard-cuts a single long word', () => {
    expect(cutWords('short', 20)).toBe('short')
    expect(cutWords('x'.repeat(30), 10)).toBe('x'.repeat(9) + '…')
  })
})

describe('buttonWidth', () => {
  it('fits the label at its font size, plus padding, and grows with the label', () => {
    expect(buttonWidth('Invite', 18)).toBeGreaterThan(6 * 18 * 0.45)
    expect(buttonWidth('New design', 18)).toBeGreaterThan(buttonWidth('Invite', 18))
  })
})

describe('opening a message', () => {
  it('keeps paragraphs in the full text and offers it only when there is more to show', () => {
    const long = msg('agent', `**Done.**\n\n${'word '.repeat(120)}`)
    expect(fullText(long).startsWith('<b>Done.</b>\n\nword')).toBe(true)
    expect(canExpand(long)).toBe(true)
    expect(canExpand(msg('agent', 'Short and sweet.'))).toBe(false)
    expect(fullText(msg('agent', 'x'.repeat(5000)))).toHaveLength(EXPANDED_CHARS)
  })
  it('counts each paragraph as its own lines', () => {
    expect(bubbleHeight('a\nb\nc', 17, 560)).toBe(bubbleHeight('a', 17, 560) * 3)
  })
})

describe('promptSuggestions', () => {
  it('offers starters, then follow-ups once Virvi has answered', () => {
    expect(promptSuggestions('emote', [])).toContain('A happy victory dance')
    expect(promptSuggestions('wearable', [msg('agent', 'Built it')])).toContain('Add a glowing trim')
    for (const k of ['wearable', 'emote', 'scene'] as const) {
      expect(promptSuggestions(k, [])).toHaveLength(3)
      for (const t of promptSuggestions(k, [])) expect(buttonWidth(t, 15)).toBeLessThan(290)
    }
  })
})
