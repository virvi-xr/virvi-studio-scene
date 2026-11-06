// What the chat panel shows and sends. Pure: the panel only draws this.
import type { Message, PublicDesign, StudioKind, Usage } from '../api/types'
import type { Retry } from './state'
import { plainText } from './text'
import { openDesigns } from './loop'

export const MAX_PROMPT = 4000
export const MESSAGE_CHARS = 600

/** The website's new-design kinds and labels (vlm-v2 apps/web/src/lib/studio.ts KIND_CHOICES). */
export const KIND_CHOICES: [StudioKind, string][] = [['wearable', 'Wearable'], ['emote', 'Emote'], ['scene', 'Building or furniture']]

export const cut = (text: string, max: number): string => (text.length <= max ? text : `${text.slice(0, max - 1)}…`)

export const messageText = (m: Message): string => cut(m.role === 'agent' ? plainText(m.text) : m.text, MESSAGE_CHARS)

export const promptsLine = (usage: Usage | null): string => (usage ? `${usage.promptsLeft} prompts left today` : '')

export const outOfPrompts = (usage: Usage | null): boolean => !!usage && usage.promptsLeft <= 0

/** The design switcher: open designs, newest first. */
export const switcherDesigns = (designs: PublicDesign[]): PublicDesign[] => openDesigns(designs)

export type ProposalPick = { messageId: string; slots: { category: string; recommended: boolean; reason?: string }[]; ticked: string[] }

/** The newest agent message's proposal, with the recommended slots ticked; null when it has none. */
export function proposalSlots(messages: Message[]): ProposalPick | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role !== 'agent') continue
    if (!m.proposal) return null
    return { messageId: m.id, slots: m.proposal.slots, ticked: m.proposal.slots.filter((s) => s.recommended).map((s) => s.category) }
  }
  return null
}

export const toggleSlot = (ticked: string[], category: string): string[] =>
  ticked.includes(category) ? ticked.filter((c) => c !== category) : [...ticked, category]

/** The prompt POST body, or null when the text is empty or over 4000 characters. */
export function promptBody(text: string, slots: string[] | null): { text: string; selectedSlots?: string[] } | null {
  const t = text.trim()
  if (!t || t.length > MAX_PROMPT) return null
  return slots && slots.length > 0 ? { text: t, selectedSlots: slots } : { text: t }
}

/** The button after a failed prompt: Try again re-sends the last prompt; Keep going and Fix it don't use one. */
export function retryAction(retry: Retry, messages: Message[]): { label: string; body: object } | null {
  if (retry === 'continue') return { label: 'Keep going', body: { continue: true } }
  if (retry === 'fix_checks') return { label: 'Fix it', body: { fixChecks: true } }
  if (retry !== 'resend') return null
  const last = [...messages].reverse().find((m) => m.role === 'user')
  return last ? { label: 'Try again', body: { text: last.text } } : null
}
