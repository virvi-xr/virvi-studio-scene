// The views the hologram offers for a piece, with the render request each needs. Pure. View keys and request bodies
// follow the server's (vlm-v2 apps/server/src/studio/designs.ts viewKey/setViewKey, routes/studio.ts renders/set-renders).
import type { DesignDetail } from '../api/types'

export type ViewCheck = { emote: string; bodyShape: 'male'; outfit: 'default' }

export type ViewChoice = {
  key: string
  label: string
  request: { route: 'renders' | 'set-renders'; body: object } | null
  walkThrough?: true
  /** An emote view the visitor can mark "Looks fine" or report clipping on (a set view: the server checks those). */
  check?: ViewCheck
}

export const BASE_EMOTES = ['idle', 'wave', 'dance', 'clap', 'walk', 'run', 'jump'] as const
export const OWN_EMOTE = 'own'

const MALE = 'male' as const
const DEFAULT = 'default' as const
const title = (s: string) => s[0].toUpperCase() + s.slice(1)

export function viewChoices(detail: DesignDetail, pieceCategory: string): ViewChoice[] {
  const kind = detail.design.kind
  if (!detail.pieces.some((p) => p.category === pieceCategory)) return []
  const category = pieceCategory

  if (kind === 'scene') {
    const inspect: ViewChoice = { key: 'orbit-scene', label: 'Inspect', request: { route: 'renders', body: { category, mode: 'orbit' } } }
    if (category === 'building') return [inspect, { key: 'tour', label: 'Walk through it', request: null, walkThrough: true }]
    return [inspect, { key: 'scale', label: 'Scale', request: { route: 'renders', body: { category, mode: 'scale' } } }]
  }

  if (kind === 'emote') {
    return [
      { key: `emote-${MALE}-${DEFAULT}`, label: 'On avatar', request: { route: 'renders', body: { category: 'emote', bodyShape: MALE, outfit: DEFAULT, emote: null } } },
      {
        key: `walk-${MALE}-${DEFAULT}-${OWN_EMOTE}`, label: 'Your emote',
        request: { route: 'set-renders', body: { bodyShape: MALE, outfit: DEFAULT, emote: null } },
        check: { emote: OWN_EMOTE, bodyShape: MALE, outfit: DEFAULT },
      },
    ]
  }

  const set = detail.pieces.length > 1
  return [
    { key: `orbit-${MALE}`, label: 'Inspect', request: { route: 'renders', body: { category, bodyShape: MALE, mode: 'orbit' } } },
    { key: `spin-${MALE}-${DEFAULT}`, label: 'On avatar', request: { route: 'renders', body: { category, bodyShape: MALE, outfit: DEFAULT, emote: null } } },
    ...BASE_EMOTES.map((emote): ViewChoice => set
      ? {
          key: `walk-${MALE}-${DEFAULT}-${emote}`, label: title(emote),
          request: { route: 'set-renders', body: { bodyShape: MALE, outfit: DEFAULT, emote } },
          check: { emote, bodyShape: MALE, outfit: DEFAULT },
        }
      : { key: `spin-${MALE}-${DEFAULT}-${emote}`, label: title(emote), request: { route: 'renders', body: { category, bodyShape: MALE, outfit: DEFAULT, emote } } }),
  ]
}

export type ViewStatus =
  | { state: 'ready'; urls: string[] }
  /** A ready set view: its urls come from POSTing set-renders. `id` changes when the render does. */
  | { state: 'fetch_urls'; id: string }
  | { state: 'rendering' | 'failed' | 'missing' | 'link' }

export function viewStatus(detail: DesignDetail, choice: ViewChoice, pieceCategory: string): ViewStatus {
  if (choice.walkThrough) return { state: 'link' }
  if (choice.request?.route === 'set-renders') {
    const v = detail.set.views[choice.key]
    if (!v) return { state: 'missing' }
    if (v.status === 'ready') return { state: 'fetch_urls', id: `${detail.set.revisions}/${choice.key}/${v.renderedAt}` }
    return { state: v.status === 'failed' ? 'failed' : 'rendering' }
  }
  const v = detail.pieces.find((p) => p.category === pieceCategory)?.renders[choice.key]
  if (!v) return { state: 'missing' }
  if (v.status === 'ready') return v.urls.length > 0 ? { state: 'ready', urls: v.urls } : { state: 'missing' }
  return { state: v.status === 'failed' ? 'failed' : 'rendering' }
}
