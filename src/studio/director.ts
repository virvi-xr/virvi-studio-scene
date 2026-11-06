// Turns each loop update into what Virvi does: the mood, whether to run out and present, and a new line to say. Pure.
import type { LoopState } from './loop'
import { moodFor, type Mood } from './moods'
import { RevealTracker, revisionKeyOf } from './state'

export type Direction = { mood: Mood; reveal: boolean; say: string | null }

export class Director {
  private reveals = new RevealTracker()
  private buildingSince: number | null = null
  private lastLine: string | null = null

  update(s: LoopState, now: number): Direction {
    if (s.view.stage === 'building') this.buildingSince ??= now
    else this.buildingSince = null
    const reveal = !!s.detail && !!s.activeDesignId && this.reveals.shouldReveal(s.activeDesignId, revisionKeyOf(s.detail), s.view)
    const mood = moodFor(s.view, this.buildingSince === null ? 0 : now - this.buildingSince, reveal)
    const say = mood.line !== null && mood.line !== this.lastLine ? mood.line : null
    this.lastLine = mood.line
    return { mood, reveal, say }
  }
}
