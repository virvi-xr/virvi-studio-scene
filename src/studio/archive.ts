// Archiving a design from the studio panel: the copy. Pure: no ECS. The owner archives (PATCH archived: true); the design
// leaves the switcher and stops counting as open, and comes back from the Archived tab on the website.
import { cutWords } from './chat'

export const ARCHIVE_LABEL = 'Archive'
export const ARCHIVE_ARMED_LABEL = 'Yes, archive'
export const KEEP_LABEL = 'Keep it'

/** Shown while the first click has armed the confirm. */
export const archiveConfirm = (name: string | null): string =>
  `Archive ${name ? `“${cutWords(name, 40)}”` : 'this design'}? It leaves your list and stops counting as an open design. You can bring it back from Archived on Virvi’s website.`

/** The button under the open-design-limit refusal. */
export const archiveCurrentLabel = (name: string | null): string => (name ? `Archive “${cutWords(name, 24)}”` : 'Archive this design')
