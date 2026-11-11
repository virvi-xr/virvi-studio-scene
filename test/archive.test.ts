import { describe, expect, it } from 'vitest'
import { ARCHIVE_ARMED_LABEL, ARCHIVE_LABEL, archiveConfirm, archiveCurrentLabel, KEEP_LABEL } from '../src/studio/archive'
import { LeaveConfirm } from '../src/studio/roles'

describe('archive copy', () => {
  it('names the design and says how to get it back', () => {
    expect(archiveConfirm('Neon hoodie')).toBe('Archive “Neon hoodie”? It leaves your list and stops counting as an open design. You can bring it back from Archived on Virvi’s website.')
    expect(archiveConfirm(null)).toMatch(/^Archive this design\?/)
  })
  it('cuts a long name at a word', () => {
    const long = 'A very long design name that goes on and on and on past forty characters'
    expect(archiveConfirm(long)).toContain("“A very long design name that goes on…”")
  })
  it('labels the buttons', () => {
    expect([ARCHIVE_LABEL, ARCHIVE_ARMED_LABEL, KEEP_LABEL]).toEqual(['Archive', 'Yes, archive', 'Keep it'])
    expect(archiveCurrentLabel('Neon hoodie')).toBe('Archive “Neon hoodie”')
    expect(archiveCurrentLabel(null)).toBe('Archive this design')
  })
})

describe('archive confirm (the second-click confirm)', () => {
  it('the first press arms, a second within 6 s archives, a late one arms again', () => {
    const c = new LeaveConfirm()
    expect(c.click(0)).toBe('confirm')
    expect(c.armed(5_999)).toBe(true)
    expect(c.click(5_999)).toBe('leave')
    expect(c.click(10_000)).toBe('confirm')
    expect(c.click(16_001)).toBe('confirm')
  })
})
