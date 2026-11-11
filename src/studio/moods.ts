// What Virvi does and says for each stage. Pure: the ECS side plays the pose and face.
import { PAUSED_NOTE } from './copy'
import type { StudioView } from './state'

export type Pose = 'idle' | 'walk' | 'run' | 'wave' | 'point' | 'jump' | 'sit' | 'float' | 'use_tech' | 'sleep' | 'think' | 'sad'
export type Expression = 'happy' | 'excited' | 'curious' | 'wink' | 'laughing' | 'surprised' | 'determined' | 'thinking' | 'silly' | 'proud' | 'sad' | 'sleepy'

export type Mood = { pose: Pose; face: Expression; line: string | null }

/** A build that has gone on this long and Virvi dozes off. */
export const SLEEP_AFTER_MS = 180_000

export function moodFor(view: StudioView, waitedMs: number, justRevealed: boolean): Mood {
  switch (view.stage) {
    case 'signing_in': return { pose: 'idle', face: 'curious', line: null }
    case 'no_design': return { pose: 'wave', face: 'happy', line: "Hi! I'm Virvi. Tell me what you'd like to make." }
    case 'guest': return { pose: 'wave', face: 'curious', line: 'Hi! Sign in with a wallet and I can design something for you.' }
    case 'not_studio': return { pose: 'idle', face: 'curious', line: 'My studio opens in Genesis City. Come find me there!' }
    case 'paused': return { pose: 'sit', face: 'curious', line: PAUSED_NOTE }
    case 'unavailable': return { pose: 'sit', face: 'curious', line: "The studio isn't open right now." }
    case 'thinking': return { pose: 'think', face: 'thinking', line: 'Let me think about that…' }
    case 'needs_input': return { pose: 'think', face: 'thinking', line: 'I have a question for you. Take a look at the chat.' }
    case 'building': {
      const line = "On it! I'm building your design."
      return waitedMs >= SLEEP_AFTER_MS ? { pose: 'sleep', face: 'sleepy', line } : { pose: 'use_tech', face: 'determined', line }
    }
    case 'ready': {
      const line = 'Ta-da! Come see what I made.'
      return justRevealed ? { pose: 'run', face: 'excited', line } : { pose: 'point', face: 'proud', line }
    }
    case 'failed': return { pose: 'sad', face: 'sad', line: failedLine(view.retry) }
    case 'finalized': return { pose: 'jump', face: 'laughing', line: "It's yours! Download it on Virvi." }
  }
}

function failedLine(retry: 'resend' | 'continue' | 'fix_checks' | null): string {
  if (retry === 'continue') return 'I ran out of time. Want me to keep going? It won\'t use a prompt.'
  if (retry === 'fix_checks') return "Something didn't pass the checker. I can fix it, and it won't use a prompt."
  return "That didn't work, and it didn't use a prompt. Want me to try again?"
}
