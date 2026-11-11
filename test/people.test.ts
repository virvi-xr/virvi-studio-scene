import { describe, it, expect } from 'vitest'
import {
  roleLabel, senderLabel, boxState, designLabel, inviteLine, VIEWER_NOTE, LEAVE_CONFIRM,
  peopleRefusal, acceptRefusal, isViewerRefusal, canPrompt, canLeave, showSenders,
  nearbyInvitable, inviteCandidates, candidateLabel, InviteNotices, type NearbyPlayer,
} from '../src/studio/people'
import type { DesignDetail, MyInvite, People, PublicDesign } from '../src/api/types'

const W1 = '0xAbCdEf0000000000000000000000000000000001'
const W2 = '0x0000000000000000000000000000000000000002'
const W3 = '0x0000000000000000000000000000000000000003'
const W4 = '0x0000000000000000000000000000000000000004'
const player = (userId: string, name: string, isGuest = false): NearbyPlayer => ({ userId, name, isGuest })

const detail = (over: { job?: unknown; messages?: unknown; members?: number } = {}): DesignDetail =>
  ({
    messages: over.messages ?? [],
    activeJob: over.job === undefined ? null : over.job,
    members: Array.from({ length: over.members ?? 1 }, (_, i) => ({ userId: `u${i}`, displayName: `N${i}`, role: 'owner', joinedAt: '' })),
  }) as unknown as DesignDetail

describe('copy', () => {
  it('roleLabel', () => {
    expect(roleLabel('owner')).toBe('Owner')
    expect(roleLabel('collaborator')).toBe('Collaborator')
    expect(roleLabel('viewer')).toBe('Viewer')
  })
  it('fixed strings', () => {
    expect(VIEWER_NOTE).toBe('You can view this design. Ask the owner to make you a collaborator to send prompts.')
    expect(LEAVE_CONFIRM).toBe('Leave this design? You keep the packages finalized while you were on it.')
  })
  it('senderLabel', () => {
    const m = (userId: string, displayName: string | null) => ({ role: 'user' as const, sender: { userId, displayName } })
    expect(senderLabel(m('a', 'Sam'), 'a')).toBe('You')
    expect(senderLabel(m('b', ' Sam '), 'a')).toBe('Sam')
    expect(senderLabel(m('b', null), 'a')).toBe('Someone')
    expect(senderLabel({ role: 'user', sender: null }, 'a')).toBeNull()
    expect(senderLabel({ role: 'agent', sender: null }, 'a')).toBeNull()
  })
  it('designLabel', () => {
    const d = (role: PublicDesign['role'], ownerName: string | null) => ({ role, ownerName }) as PublicDesign
    expect(designLabel(d('owner', 'Me'))).toBeNull()
    expect(designLabel(d('collaborator', 'Sam'))).toBe('Sam’s design · Collaborator')
    expect(designLabel(d('viewer', null))).toBe('Shared with you · Viewer')
  })
  it('inviteLine', () => {
    const i = (inviterName: string | null, role: MyInvite['role']) => ({ inviterName, role }) as MyInvite
    expect(inviteLine(i('Sam', 'viewer'))).toBe('Sam invited you as a viewer')
    expect(inviteLine(i(null, 'collaborator'))).toBe('You’re invited as a collaborator')
  })
  it('inviteLine: a blank or padded inviter name, as the website', () => {
    const i = (inviterName: string | null, role: MyInvite['role']) => ({ inviterName, role }) as MyInvite
    expect(inviteLine(i('   ', 'viewer'))).toBe('You’re invited as a viewer')
    expect(inviteLine(i('  Sam ', 'viewer'))).toBe('Sam invited you as a viewer')
  })
  it('peopleRefusal (wallet variants)', () => {
    const r = (code: string) => peopleRefusal({ code })
    expect(r('already_member')).toBe('That wallet is already on this design.')
    expect(r('already_invited')).toBe('That wallet already has an invite to this design.')
    expect(r('members_full')).toBe('This design is full. Remove someone or cancel an invite to make room.')
    expect(r('invite_limit')).toBe('You’ve sent today’s invites. Try again tomorrow.')
    expect(r('self')).toBe('That’s your own wallet.')
    expect(r('archived')).toBe('This design is archived. Unarchive it to invite people.')
    expect(r('boom')).toBe('Something went wrong. Try again.')
    expect(peopleRefusal({ error: 'x' })).toBe('Something went wrong. Try again.')
  })
  it('viewer refusal shows the viewer note', () => {
    expect(isViewerRefusal({ code: 'viewer' })).toBe(true)
    expect(isViewerRefusal({ code: 'self' })).toBe(false)
    expect(peopleRefusal({ code: 'viewer' })).toBe(VIEWER_NOTE)
    expect(acceptRefusal({ code: 'viewer' })).toBe(VIEWER_NOTE)
  })
  it('acceptRefusal', () => {
    expect(acceptRefusal({ code: 'already_member' })).toBe('You’re already on this design.')
    expect(acceptRefusal({ code: 'members_full' })).toBe('This design is full. Ask the owner to make room.')
    expect(acceptRefusal({ code: 'expired' })).toBe('This invite has expired. Ask the owner to send a new one.')
    expect(acceptRefusal({ code: 'used' })).toBe('This invite has already been used.')
    expect(acceptRefusal({ error: 'invite_not_found' })).toBe('This invite has already been used.')
    expect(acceptRefusal({ code: 'zzz' })).toBe('Something went wrong. Try again.')
  })
})

describe('rules', () => {
  it('canPrompt / canLeave', () => {
    expect(canPrompt('owner')).toBe(true)
    expect(canPrompt('collaborator')).toBe(true)
    expect(canPrompt('viewer')).toBe(false)
    expect(canPrompt(null)).toBe(false)
    expect(canLeave('owner')).toBe(false)
    expect(canLeave(null)).toBe(false)
    expect(canLeave('collaborator')).toBe(true)
    expect(canLeave('viewer')).toBe(true)
  })
  it('showSenders needs more than one member', () => {
    expect(showSenders(detail({ members: 1 }))).toBe(false)
    expect(showSenders(detail({ members: 2 }))).toBe(true)
  })
})

describe('boxState', () => {
  const msgs = (id: string) => [
    { role: 'user', sender: { userId: 'old', displayName: 'Old' } },
    { role: 'agent', sender: null },
    { role: 'user', sender: { userId: id, displayName: 'X' } },
  ]
  it('null without a prompt job', () => {
    expect(boxState(detail(), 'me')).toBeNull()
    expect(boxState(detail({ job: { type: 'render', senderName: 'Sam' } }), 'me')).toBeNull()
  })
  it('my own prompt', () => {
    expect(boxState(detail({ job: { type: 'prompt', senderName: 'Me' }, messages: msgs('me') }), 'me')).toBe('Working on your prompt')
  })
  it('someone else’s', () => {
    expect(boxState(detail({ job: { type: 'prompt', senderName: ' Sam ' }, messages: msgs('sam') }), 'me')).toBe('Working on Sam’s prompt')
  })
  it('nameless', () => {
    expect(boxState(detail({ job: { type: 'prompt', senderName: null }, messages: msgs('sam') }), 'me')).toBe('Working on someone else’s prompt')
    expect(boxState(detail({ job: { type: 'prompt', senderName: null }, messages: [] }), null)).toBe('Working on someone else’s prompt')
  })
})

describe('nearbyInvitable', () => {
  const NOW = Date.parse('2026-11-10T12:00:00Z')
  const LATER = '2026-11-17T12:00:00Z'
  const EARLIER = '2026-11-09T12:00:00Z'
  const owner = (over: Partial<People> = {}): People => ({ members: [], invites: [], ...over })
  const names = (l: NearbyPlayer[]) => l.map((p) => p.name)
  it('returns nothing unless the visitor is the owner', () => {
    expect(nearbyInvitable([player(W2, 'A')], W1, null, NOW)).toEqual([])
    expect(nearbyInvitable([player(W2, 'A')], W1, { members: [] }, NOW)).toEqual([])
  })
  it('drops guests, self, invited wallets and members, case-insensitively; sorts by name', () => {
    const people = owner({
      members: [{ userId: 'u9', displayName: 'MEMBER', role: 'collaborator', joinedAt: '' }],
      invites: [{ id: 'i', email: null, wallet: W3.toUpperCase().replace('0X', '0x'), role: 'viewer', expiresAt: LATER }],
    })
    const out = nearbyInvitable(
      [player(W4, 'Zed'), player(W2, 'guest', true), player(W1.toLowerCase(), 'Me'), player(W3, 'Invited'), player('0x5', 'member'), player('0x6', 'Amy')],
      W1,
      people,
      NOW,
    )
    expect(names(out)).toEqual(['Amy', 'Zed'])
  })
  it('works without a meWallet', () => {
    expect(names(nearbyInvitable([player(W2, 'B'), player(W4, 'A')], null, owner(), NOW))).toEqual(['A', 'B'])
  })
  it('an expired invite does not hold a player back: they can be invited again', () => {
    const inv = (wallet: string, expiresAt: string) => ({ id: wallet, email: null, wallet, role: 'viewer' as const, expiresAt })
    const people = owner({ invites: [inv(W2, EARLIER), inv(W3, new Date(NOW).toISOString()), inv(W4, LATER)] })
    expect(names(nearbyInvitable([player(W2, 'Gone'), player(W3, 'Now'), player(W4, 'Open')], W1, people, NOW))).toEqual(['Gone', 'Now'])
  })
})

describe('inviteCandidates', () => {
  const NOW = Date.parse('2026-11-10T12:00:00Z')
  const LATER = '2026-11-17T12:00:00Z'
  const people: People = {
    members: [{ userId: 'u9', displayName: 'Mia', role: 'collaborator', joinedAt: '' }],
    invites: [{ id: 'i', email: null, wallet: W3, role: 'viewer', expiresAt: LATER }],
  }
  it('lists everyone else in the scene with what can be done for them, invitable first, then by name', () => {
    const out = inviteCandidates([player(W4, 'Zed'), player(W2, 'Gus', true), player(W1, 'Me'), player(W3, 'Ivy'), player('0x5', 'mia'), player('0x6', 'Amy')], W1, people, NOW)
    expect(out.map((c) => [c.player.name, c.state])).toEqual([
      ['Amy', 'invite'], ['Zed', 'invite'], ['Gus', 'guest'], ['Ivy', 'invited'], ['mia', 'member'],
    ])
  })
  it('lists nobody for a non-owner (no invites list) and nobody when the scene is empty', () => {
    expect(inviteCandidates([player(W2, 'A')], W1, { members: [] }, NOW)).toEqual([])
    expect(inviteCandidates([], W1, people, NOW)).toEqual([])
  })
  it('stateLabel names each state', () => {
    expect(['invite', 'member', 'invited', 'guest'].map((s) => candidateLabel(s as any))).toEqual(['Invite', 'On this design', 'Invited', 'Guest'])
  })
})

describe('InviteNotices', () => {
  const inv = (id: string) => ({ id }) as MyInvite
  it('announces each id once per visit', () => {
    const n = new InviteNotices()
    expect(n.take([inv('a')]).map((i) => i.id)).toEqual(['a'])
    expect(n.take([inv('a')])).toEqual([])
    expect(n.take([inv('a'), inv('b')]).map((i) => i.id)).toEqual(['b'])
    n.take([])
    expect(n.take([inv('a')])).toEqual([])
  })
})
