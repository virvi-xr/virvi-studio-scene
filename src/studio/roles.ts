import type { Member, MyInvite, Role } from '../api/types'
import { refusalText, type RefusalBody, type RefusalAction } from './copy'
import { canPrompt, isViewerRefusal, roleLabel, VIEWER_NOTE, type NearbyPlayer } from './people'

// What each role sees in the scene, and the small rules the People view and Virvi's lines need. Pure: no ECS.

export type HoloControls = { requests: boolean; clipping: boolean; finalize: boolean; wall: boolean }

/** Which hologram controls show for a role. Download always stays. The wall toggle is the owner's (the server backs it). */
export function holoControls(role: Role | null): HoloControls {
  const can = canPrompt(role)
  return { requests: can, clipping: can, finalize: can, wall: role === 'owner' }
}

/** A refusal in a line; a viewer refusal (the role changed mid-session) shows the viewer note. */
export function actionRefusal(body: RefusalBody & { error?: string }, now: Date): { text: string; action?: RefusalAction } {
  return isViewerRefusal(body) ? { text: VIEWER_NOTE } : refusalText(body, now)
}

export const inviteSay = (i: Pick<MyInvite, 'inviterName' | 'designName'>): string => `${i.inviterName?.trim() || 'Someone'} invited you to ${i.designName}.`
export const LOST_LINE = 'You’re no longer on that design.'

/** One Virvi line for an update: the lost line first, then the new invites (the first, and a count of the rest). */
export function updateLines(lost: boolean, invites: Pick<MyInvite, 'inviterName' | 'designName'>[]): string | null {
  const parts: string[] = []
  if (lost) parts.push(LOST_LINE)
  if (invites.length > 0) {
    const more = invites.length - 1
    parts.push(more === 0 ? inviteSay(invites[0]) : `${inviteSay(invites[0])} And ${more} more invite${more === 1 ? '' : 's'} in the panel.`)
  }
  return parts.length ? parts.join(' ') : null
}

/** Top up shows unless the active design is one the visitor can't prompt on (no design: it shows). */
export const topUpAllowed = (detail: { role: Role | null } | null): boolean => !detail || canPrompt(detail.role)

/** The refusal line to draw; the viewer note isn't repeated when it already replaces the input. */
export const refusalToShow = (text: string | null, viewer: boolean): string | null => (viewer && text === VIEWER_NOTE ? null : text)

export const LEAVE_CONFIRM_MS = 6000

/** Leave's second-click confirm: the first click arms it for 6 s, the second leaves. */
export class LeaveConfirm {
  private at: number | null = null
  armed(now: number): boolean { return this.at !== null && now - this.at < LEAVE_CONFIRM_MS }
  click(now: number): 'confirm' | 'leave' {
    if (this.armed(now)) { this.at = null; return 'leave' }
    this.at = now
    return 'confirm'
  }
  reset() { this.at = null }
}

export const NEARBY_MAX = 6
export const nearbyRows = (players: NearbyPlayer[]): NearbyPlayer[] => players.slice(0, NEARBY_MAX)

/** A member's row: name, "(You)" for the visitor, then the role. */
export function memberRows(members: Member[], meId: string | null): { key: string; text: string }[] {
  return members.map((m) => ({ key: m.userId, text: `${m.displayName?.trim() || 'Someone'}${meId && m.userId === meId ? ' (You)' : ''} · ${roleLabel(m.role)}` }))
}
