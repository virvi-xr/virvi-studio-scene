import { describe, expect, it } from 'vitest'
import { cutRich, richText, visible } from '../src/studio/markdown'

describe('richText', () => {
  it('turns Markdown into the tags labels understand', () => {
    expect(richText('**bold**, *it*, _also_, ***both***')).toBe('<b>bold</b>, <i>it</i>, <i>also</i>, <b><i>both</i></b>')
    expect(richText('## Plan\nDo it')).toBe('<b>Plan</b>\nDo it')
    expect(richText('- one\n* two\n  - nested\n1. first\n2) second')).toBe('• one\n• two\n   • nested\n1. first\n2. second')
    expect(richText('- [ ] todo\n- [x] done')).toBe('☐ todo\n☑ done')
    expect(richText('> quoted')).toBe('<i>quoted</i>')
    expect(richText('See [the docs](https://x.y) and ![pic](a.png)')).toBe('See the docs and pic')
  })
  it('keeps code as written, without Markdown inside it', () => {
    expect(richText('Run `a_b_c *x*` now')).toBe('Run a_b_c *x* now')
    expect(richText('```js\nconst **a** = 1\n```')).toBe('const **a** = 1')
  })
  it('joins soft-wrapped lines and keeps paragraph breaks', () => {
    expect(richText('one\ntwo\n\nthree')).toBe('one two\n\nthree')
    expect(richText('a\n\n\n\nb')).toBe('a\n\nb')
  })
  it('shows tables as rows and drops rules', () => {
    expect(richText('| A | B |\n|---|---|\n| 1 | 2 |')).toBe('A  ·  B\n1  ·  2')
    expect(richText('above\n\n---\n\nbelow')).toBe('above\n\n\n\nbelow'.replace(/\n{3,}/g, '\n\n'))
  })
  it('leaves snake_case and stray brackets alone', () => {
    expect(richText('file_name_here and 2 * 3 * 4')).toBe('file_name_here and 2 * 3 * 4')
    expect(richText('a <color=red>tag</color>')).toBe('a ‹color=red>tag‹/color>')
    expect(richText('x < 3 and <3')).toBe('x < 3 and <3')
  })
})

describe('cutRich', () => {
  it('counts only visible characters and closes open tags', () => {
    const r = cutRich(`<b>${'word '.repeat(40)}</b>`, 50)
    expect(r.endsWith('…</b>')).toBe(true)
    expect(visible(r).length).toBeLessThanOrEqual(50)
    expect(cutRich('<b>short</b>', 50)).toBe('<b>short</b>')
  })
  it('cuts by lines too', () => {
    expect(cutRich('a\nb\nc', 100, 2)).toBe('a\nb…')
  })
})
