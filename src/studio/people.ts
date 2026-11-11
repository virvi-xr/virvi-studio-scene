import type { DesignDetail, Message, MyInvite, People, PublicDesign, Role } from '../api/types'

// People rules and copy for in-world collaboration. Pure: no ECS. Strings are copied verbatim from the website
// (apps/web/src/lib/studio-people.ts, studio-support.ts), typographic apostrophes included.

/** Instead of the message box, for a viewer. */
export const VIEWER_NOTE = 'You can view this design. Ask the owner to make you a collaborator to send prompts.'
export const LEAVE_CONFIRM = 'Leave this design? You keep the packages finalized while you were on it.'

export const roleLabel = (role: Role | string): string => (role === 'owner' ? 'Owner' : role === 'viewer' ? 'Viewer' : 'Collaborator')

/** Owner or collaborator. Null (Virvi support) can't prompt from the scene. */
export const canPrompt = (role: Role | null): boolean => role === 'owner' || role === 'collaborator'
/** The owner can't leave (the server answers 400 owner). */
export const canLeave = (role: Role | null): boolean => role === 'collaborator' || role === 'viewer'
/** Sender names show once a design has more than one member. */
export const showSenders = (detail: Pick<DesignDetail, 'members'>): boolean => detail.members.length > 1

/** The name over a person's message: You for my own, else theirs; null for non-person messages or no sender. */
export function senderLabel(m: Pick<Message, 'role' | 'sender'>, meId: string | null | undefined): string | null {
  if (m.role !== 'user' || !m.sender) return null
  if (meId && m.sender.userId === meId) return 'You'
  return m.sender.displayName?.trim() || 'Someone'
}

/** Who sent the prompt running now: the newest user message's sender. */
function promptSenderId(messages: Pick<Message, 'role' | 'sender'>[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'user') return messages[i].sender?.userId ?? null
  }
  return null
}

/** The "Working on ..." line while a prompt job runs; null when none does. */
export function boxState(detail: Pick<DesignDetail, 'activeJob' | 'messages'>, meId: string | null | undefined): string | null {
  const job = detail.activeJob
  if (job?.type !== 'prompt') return null
  if (meId && promptSenderId(detail.messages) === meId) return 'Working on your prompt'
  const name = job.senderName?.trim()
  return name ? `Working on ${name}’s prompt` : 'Working on someone else’s prompt'
}

/** The switcher's label for a shared design; null for the visitor's own. */
export function designLabel(d: Pick<PublicDesign, 'role' | 'ownerName'>): string | null {
  if (d.role === 'owner') return null
  const who = d.ownerName?.trim()
  return `${who ? `${who}’s design` : 'Shared with you'} · ${roleLabel(d.role)}`
}

/** As the website's invite row: the inviter's name, or "You’re invited" when it is blank. */
export function inviteLine(i: Pick<MyInvite, 'inviterName' | 'role'>): string {
  const who = i.inviterName?.trim()
  return `${who ? `${who} invited you` : 'You’re invited'} as a ${i.role}`
}

type Refusal = { code?: string; error?: string }
const codeOf = (b: Refusal) => b.code ?? b.error

export const isViewerRefusal = (b: Refusal): boolean => codeOf(b) === 'viewer'

/** An invite (by wallet), member or leave route's refusal, in a line. */
export function peopleRefusal(body: Refusal): string {
  switch (codeOf(body)) {
    case 'viewer': return VIEWER_NOTE
    case 'already_member': return 'That wallet is already on this design.'
    case 'already_invited': return 'That wallet already has an invite to this design.'
    case 'members_full': return 'This design is full. Remove someone or cancel an invite to make room.'
    case 'invite_limit': return 'You’ve sent today’s invites. Try again tomorrow.'
    case 'self': return 'That’s your own wallet.'
    case 'archived': return 'This design is archived. Unarchive it to invite people.'
    default: return 'Something went wrong. Try again.'
  }
}

/** Accepting an invite refused, in the accepter's terms. */
export function acceptRefusal(body: Refusal): string {
  switch (codeOf(body)) {
    case 'already_member': return 'You’re already on this design.'
    case 'members_full': return 'This design is full. Ask the owner to make room.'
    case 'expired': return 'This invite has expired. Ask the owner to send a new one.'
    case 'used':
    case 'invite_not_found': return 'This invite has already been used.' // 404: accepted, declined or cancelled meanwhile
    default: return peopleRefusal(body)
  }
}

/** `userId` is the player's wallet address. */
export type NearbyPlayer = { userId: string; name: string; isGuest: boolean }

/**
 * Players next to the owner who can be invited: drops guests, the visitor, wallets with an open invite (expiring after
 * `now`, in ms; an expired one can be invited again) and members.
 * Empty unless the visitor is the owner (only the owner's People carries `invites`).
 *
 * Limitation: the server's members carry a Virvi user id and display name, not a wallet, so a member can only be matched
 * by display name (case-insensitive), as a best effort. A member missed this way is still refused by the server with
 * `already_member`, which the panel shows through `peopleRefusal`.
 */
export function nearbyInvitable(players: NearbyPlayer[], meWallet: string | null, people: People | null, now: number): NearbyPlayer[] {
  if (!people?.invites) return []
  const me = meWallet?.toLowerCase() ?? null
  const invited = new Set(people.invites.flatMap((i) => (i.wallet && Date.parse(i.expiresAt) > now ? [i.wallet.toLowerCase()] : [])))
  const memberNames = new Set(people.members.flatMap((m) => (m.displayName?.trim() ? [m.displayName.trim().toLowerCase()] : [])))
  return players
    .filter((p) => {
      if (p.isGuest) return false
      const w = p.userId.toLowerCase()
      return w !== me && !invited.has(w) && !memberNames.has(p.name.trim().toLowerCase())
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

export type CandidateState = 'invite' | 'member' | 'invited' | 'guest'
export type InviteCandidate = { player: NearbyPlayer; state: CandidateState }

const CANDIDATE_LABELS: Record<CandidateState, string> = { invite: 'Invite', member: 'On this design', invited: 'Invited', guest: 'Guest' }
export const candidateLabel = (s: CandidateState): string => CANDIDATE_LABELS[s]

/**
 * The owner's invite picker: everyone else in the scene, each with what can be done for them. Invitable people
 * first, then the rest, each group by name. Nobody for a non-owner (people.invites is the owner's view only).
 * Members are matched by name (the server's members carry no wallet); the server's already_member is the backstop.
 */
export function inviteCandidates(players: NearbyPlayer[], meWallet: string | null, people: People | null, now: number): InviteCandidate[] {
  if (!people?.invites) return []
  const me = meWallet?.toLowerCase() ?? null
  const invited = new Set(people.invites.flatMap((i) => (i.wallet && Date.parse(i.expiresAt) > now ? [i.wallet.toLowerCase()] : [])))
  const memberNames = new Set(people.members.flatMap((m) => (m.displayName?.trim() ? [m.displayName.trim().toLowerCase()] : [])))
  const state = (p: NearbyPlayer): CandidateState => {
    if (memberNames.has(p.name.trim().toLowerCase())) return 'member'
    if (invited.has(p.userId.toLowerCase())) return 'invited'
    if (p.isGuest) return 'guest'
    return 'invite'
  }
  return players
    .filter((p) => p.userId.toLowerCase() !== me)
    .map((p) => ({ player: p, state: state(p) }))
    .sort((a, b) => (a.state === 'invite' ? 0 : 1) - (b.state === 'invite' ? 0 : 1) || a.player.name.localeCompare(b.player.name))
}

/** Invites already announced this visit: an id is announced once, even if re-sent or seen again. */
export class InviteNotices {
  private seen = new Set<string>()
  take(invites: MyInvite[]): MyInvite[] {
    const fresh = invites.filter((i) => !this.seen.has(i.id))
    for (const i of fresh) this.seen.add(i.id)
    return fresh
  }
}
