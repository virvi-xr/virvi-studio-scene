import { describe, it, expect } from 'vitest'
import { moodFor } from '../src/studio/moods'
import { PAUSED_NOTE } from '../src/studio/copy'
import type { StudioView } from '../src/studio/state'

const m = (view: StudioView, waited = 0, revealed = false) => moodFor(view, waited, revealed)

describe('moodFor', () => {
  it('rows of the table', () => {
    expect(m({ stage: 'no_design' })).toEqual({ pose: 'wave', face: 'happy', line: "Hi! I'm Virvi. Tell me what you'd like to make." })
    expect(m({ stage: 'thinking' })).toEqual({ pose: 'idle', face: 'thinking', line: 'Let me think about that…' })
    expect(m({ stage: 'needs_input' })).toEqual({ pose: 'idle', face: 'thinking', line: 'I have a question for you. Take a look at the chat.' })
    expect(m({ stage: 'building', phase: 'x', progress: [] })).toEqual({ pose: 'use_tech', face: 'determined', line: "On it! I'm building your design." })
    expect(m({ stage: 'ready' }, 0, false)).toEqual({ pose: 'point', face: 'proud', line: 'Ta-da! Come see what I made.' })
    expect(m({ stage: 'ready' }, 0, true)).toEqual({ pose: 'run', face: 'excited', line: 'Ta-da! Come see what I made.' })
    expect(m({ stage: 'finalized' })).toEqual({ pose: 'jump', face: 'laughing', line: "It's yours! Download it on Virvi." })
    expect(m({ stage: 'guest' })).toEqual({ pose: 'wave', face: 'curious', line: 'Hi! Sign in with a wallet and I can design something for you.' })
    expect(m({ stage: 'not_studio' })).toEqual({ pose: 'idle', face: 'curious', line: 'My studio opens in Genesis City. Come find me there!' })
    expect(m({ stage: 'paused' })).toEqual({ pose: 'idle', face: 'curious', line: PAUSED_NOTE })
    expect(m({ stage: 'unavailable' })).toEqual({ pose: 'idle', face: 'curious', line: "The studio isn't open right now." })
  })
  it('falls asleep after a long build', () => {
    const b: StudioView = { stage: 'building', phase: null, progress: [] }
    expect(m(b, 179999).pose).toBe('use_tech')
    expect(m(b, 180000)).toMatchObject({ pose: 'sleep', face: 'sleepy' })
  })
  it('failed lines', () => {
    expect(m({ stage: 'failed', retry: 'resend' })).toEqual({ pose: 'idle', face: 'sad', line: "That didn't work, and it didn't use a prompt. Want me to try again?" })
    expect(m({ stage: 'failed', retry: 'continue' }).line).toBe('I ran out of time. Want me to keep going? It won\'t use a prompt.')
    expect(m({ stage: 'failed', retry: 'fix_checks' }).line).toBe("Something didn't pass the checker. I can fix it, and it won't use a prompt.")
  })
  it('signing in has no line', () => {
    expect(m({ stage: 'signing_in' }).line).toBeNull()
  })
})
