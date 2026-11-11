// Who has Virvi's speech. A collaboration line (lost access, new invites) holds it for SPEECH_MS: the director's stage
// lines can't replace it until then. Pure: the caller hands in the time.
export const SPEECH_MS = 6_000

export class SpeechHold {
  private until = -Infinity
  /** A collaboration line went up at `now`. */
  hold(now: number) { this.until = now + SPEECH_MS }
  held(now: number): boolean { return now < this.until }
  /** The director's stage line to show now, or null: none, or a collaboration line still holds the speech. */
  stage(line: string | null, now: number): string | null { return line !== null && !this.held(now) ? line : null }
}
