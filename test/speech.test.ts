import { describe, it, expect } from 'vitest'
import { SPEECH_MS, SpeechHold } from '../src/studio/speech'
import { LOST_LINE, updateLines } from '../src/studio/roles'

describe('SpeechHold', () => {
  it('a stage line shows when nothing is held', () => {
    const h = new SpeechHold()
    expect(h.held(0)).toBe(false)
    expect(h.stage('Hi! I’m Virvi.', 0)).toBe('Hi! I’m Virvi.')
    expect(h.stage(null, 0)).toBeNull()
  })

  it('the lost and invite line is not overwritten by the next poll’s mood line within SPEECH_MS', () => {
    const h = new SpeechHold()
    const t0 = 1_000_000
    const line = updateLines(true, [{ inviterName: 'Ana', designName: 'Red hat' }])!
    expect(line).toBe(`${LOST_LINE} Ana invited you to Red hat.`)
    h.hold(t0)
    expect(h.held(t0)).toBe(true)
    // A job poll 5 s later brings a new stage line: the collaboration line stays
    expect(h.stage('Working on it…', t0 + 5_000)).toBeNull()
    expect(h.stage('Working on it…', t0 + SPEECH_MS - 1)).toBeNull()
    // Once it has been up for SPEECH_MS, the director has the speech again
    expect(h.held(t0 + SPEECH_MS)).toBe(false)
    expect(h.stage('Working on it…', t0 + SPEECH_MS)).toBe('Working on it…')
  })

  it('a new hold restarts the time', () => {
    const h = new SpeechHold()
    h.hold(0)
    h.hold(4_000)
    expect(h.stage('x', SPEECH_MS)).toBeNull()
    expect(h.stage('x', 4_000 + SPEECH_MS)).toBe('x')
  })
})
