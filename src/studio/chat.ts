// What the chat panel shows and sends. Pure: the panel only draws this.
import type { Message, PublicDesign, StudioKind, Usage } from '../api/types'
import type { Retry, StudioView } from './state'
import { plainText } from './text'
import { openDesigns } from './loop'

export const MAX_PROMPT = 4000

/** Stages where the panel shows the designs and chat. A paused account still sees them (to finalize and download). */
const STUDIO_STAGES: ReadonlySet<StudioView['stage']> = new Set(['no_design', 'thinking', 'needs_input', 'building', 'ready', 'failed', 'finalized', 'paused'])
export const showsStudio = (stage: StudioView['stage']): boolean => STUDIO_STAGES.has(stage)
/** A paused account can't send a prompt or start a design. */
export const promptsBlocked = (stage: StudioView['stage']): boolean => stage === 'paused'
export const MESSAGE_CHARS = 360

/** The website's new-design kinds and labels (vlm-v2 apps/web/src/lib/studio.ts KIND_CHOICES). */
export const KIND_CHOICES: [StudioKind, string][] = [['wearable', 'Wearable'], ['emote', 'Emote'], ['scene', 'Building or furniture']]

export const cut = (text: string, max: number): string => (text.length <= max ? text : `${text.slice(0, max - 1)}…`)

/** Cut at the last word boundary that fits (a single long word is hard-cut). */
export function cutWords(text: string, max: number): string {
  if (text.length <= max) return text
  const head = text.slice(0, max - 1)
  const space = head.lastIndexOf(' ')
  return `${(space > max * 0.5 ? head.slice(0, space) : head).replace(/[\s,;:.\-–—]+$/, '')}…`
}

/** A button's width for its label: about 0.5 em a character plus padding, so the label never wraps. */
export const buttonWidth = (label: string, fontSize: number): number => Math.ceil(label.length * fontSize * 0.5 + 30)

/** Every message is cleaned of markdown and flattened to one paragraph, then cut: the panel shows a short version. */
export const messageText = (m: Message): string => cutWords(plainText(m.text).replace(/\s+/g, ' ').trim(), MESSAGE_CHARS)

/**
 * React-ECS labels don't grow to fit wrapped text, so each bubble is given a height: an estimate of the wrapped lines
 * at this font size and width (about 0.47 em a character), at 1.35 lines.
 */
export function bubbleHeight(text: string, fontSize: number, widthPx: number): number {
  const perLine = Math.max(1, Math.floor(widthPx / (fontSize * 0.47)))
  const lines = text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / perLine)), 0)
  return Math.ceil(lines * fontSize * 1.35)
}

/** An opened message: cleaned of markdown but keeping its paragraphs, cut only when very long. */
export const EXPANDED_CHARS = 3000
export const fullText = (m: Message): string => cutWords(plainText(m.text).replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n'), EXPANDED_CHARS)

/** Whether opening a message would show more than its short version. */
export const canExpand = (m: Message): boolean => fullText(m).replace(/\s+/g, ' ').trim() !== messageText(m)

/** How many messages the scrolling chat holds before an Earlier button. */
export const CHAT_PAGE = 30

/** Starters for an empty design, then follow-ups once Virvi has built something. Three of each, by kind. */
const STARTERS: Record<StudioKind, string[]> = {
  wearable: ['A glowing crystal crown', 'A cosy hoodie with cat ears', 'Neon cyberpunk sneakers'],
  emote: ['A happy victory dance', 'A dramatic theatre bow', 'Summon a swirl of sparkles'],
  scene: ['A cosy reading nook chair', 'A little neon food stall', 'A floating crystal lamp'],
}
const FOLLOW_UPS: Record<StudioKind, string[]> = {
  wearable: ['Make the colours bolder', 'Add a glowing trim', 'Make it a bit simpler'],
  emote: ['Make it faster', 'Make it bigger and bouncier', 'End on a strong pose'],
  scene: ['Make it smaller', 'Add warm lights', 'Try pastel colours'],
}
export function promptSuggestions(kind: StudioKind, messages: Message[]): string[] {
  return messages.some((m) => m.role === 'agent') ? FOLLOW_UPS[kind] : STARTERS[kind]
}

/** The hologram's progress readout: the last two lines, cleaned and shortened. */
export const progressLines = (progress: string[]): string[] => progress.slice(-2).map((l) => cut(plainText(l).replace(/\s+/g, ' ').trim(), 80)).filter(Boolean)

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

/**
 * A backing plate for world text (TextShape): its size in metres for this text, font size and wrap width. TextShape
 * reports no size, so this estimates it: about 0.075 m a character and 0.17 m a line per font-size unit.
 */
export function plateSize(text: string, fontSize: number, wrapWidth: number): { width: number; height: number } {
  if (!text) return { width: 0, height: 0 }
  const charW = fontSize * 0.075
  const perLine = Math.max(1, Math.floor(wrapWidth / charW))
  const lines = text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / perLine)), 0)
  const longest = Math.min(perLine, Math.max(...text.split('\n').map((l) => l.length)))
  return { width: +(longest * charW + 0.24).toFixed(3), height: +(lines * fontSize * 0.17 + 0.16).toFixed(3) }
}
