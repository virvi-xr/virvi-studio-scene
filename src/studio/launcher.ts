// The little Virvi button that brings the chat back once it's closed: Virvi's face and a word on what it's up to.
// Pure: ui/launcher.tsx draws it.
import { EXPRESSIONS } from '../scene/animation'
import type { Expression } from './moods'
import type { StudioView } from './state'

/** working: building or thinking (the dot pulses); attention: it's waiting on the visitor; off: the studio is closed. */
export type Tone = 'working' | 'attention' | 'ready' | 'trouble' | 'idle' | 'off'

export function launcherStatus(view: StudioView): { label: string; tone: Tone } {
  switch (view.stage) {
    case 'thinking': return { label: 'Thinking…', tone: 'working' }
    case 'building': return { label: 'Building…', tone: 'working' }
    case 'needs_input': return { label: 'Has a question', tone: 'attention' }
    case 'ready': return { label: 'Design ready', tone: 'ready' }
    case 'finalized': return { label: 'Finalized', tone: 'ready' }
    case 'failed': return { label: 'Hit a snag', tone: 'trouble' }
    case 'no_design': return { label: 'Ready for ideas', tone: 'idle' }
    case 'guest': return { label: 'Sign in to design', tone: 'idle' }
    case 'signing_in': return { label: 'Waking up…', tone: 'idle' }
    case 'paused': return { label: 'Taking a break', tone: 'off' }
    case 'unavailable':
    case 'not_studio': return { label: 'Studio closed', tone: 'off' }
  }
}

/** The dot's opacity: working pulses about once a second, attention blinks slower, the rest hold steady. */
export function dotAlpha(tone: Tone, nowMs: number): number {
  if (tone === 'working') return 0.55 + 0.45 * Math.sin((nowMs / 1000) * Math.PI * 2)
  if (tone === 'attention') return Math.floor(nowMs / 700) % 2 ? 0.35 : 1
  return 1
}

/**
 * The UVs (bottom-left, top-left, top-right, bottom-right; v up) of one face in models/virvi-faces.png: a 4 x 3 grid
 * in EXPRESSIONS order, left to right from the top (tools/virvi_faces.py).
 */
export function faceUvs(face: Expression): number[] {
  const i = Math.max(0, EXPRESSIONS.indexOf(face))
  const col = i % 4
  const row = Math.floor(i / 4)
  const u0 = col / 4
  const u1 = (col + 1) / 4
  const v1 = 1 - row / 3
  const v0 = 1 - (row + 1) / 3
  return [u0, v0, u0, v1, u1, v1, u1, v0]
}
