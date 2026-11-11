import { describe, it, expect } from 'vitest'
import { holoControls, actionRefusal, inviteSay, LOST_LINE, LeaveConfirm, NEARBY_MAX, nearbyRows, memberRows, LEAVE_CONFIRM_MS } from '../src/studio/roles'
import { VIEWER_NOTE } from '../src/studio/people'

describe('holoControls', () => {
  it('owner gets everything', () => {
    expect(holoControls('owner')).toEqual({ requests: true, clipping: true, finalize: true, wall: true })
  })
  it('collaborator has no wall toggle', () => {
    expect(holoControls('collaborator')).toEqual({ requests: true, clipping: true, finalize: true, wall: false })
  })
  it('viewer and support get none', () => {
    const none = { requests: false, clipping: false, finalize: false, wall: false }
    expect(holoControls('viewer')).toEqual(none)
    expect(holoControls(null)).toEqual(none)
  })
})

describe('actionRefusal', () => {
  it('maps a viewer refusal to the note', () => {
    expect(actionRefusal({ code: 'viewer' }, new Date()).text).toBe(VIEWER_NOTE)
    expect(actionRefusal({ error: 'viewer' }, new Date()).text).toBe(VIEWER_NOTE)
  })
  it('keeps the usual copy and action otherwise', () => {
    expect(actionRefusal({ code: 'busy' }, new Date()).text).toBe('The agent is still working on your last message.')
    expect(actionRefusal({ code: 'checks_failed' }, new Date()).action).toBe('fix')
  })
})

describe('Virvi lines', () => {
  it('inviteSay', () => {
    expect(inviteSay({ inviterName: 'Ana', designName: 'Red hat' })).toBe('Ana invited you to Red hat.')
    expect(inviteSay({ inviterName: null, designName: 'Red hat' })).toBe('Someone invited you to Red hat.')
  })
  it('lost line', () => expect(LOST_LINE).toBe('You’re no longer on that design.'))
})

describe('LeaveConfirm', () => {
  it('first click asks, second leaves', () => {
    const c = new LeaveConfirm()
    expect(c.armed(0)).toBe(false)
    expect(c.click(0)).toBe('confirm')
    expect(c.armed(1000)).toBe(true)
    expect(c.click(1000)).toBe('leave')
    expect(c.armed(1001)).toBe(false)
  })
  it('resets after 6 s', () => {
    const c = new LeaveConfirm()
    c.click(0)
    expect(c.armed(LEAVE_CONFIRM_MS - 1)).toBe(true)
    expect(c.armed(LEAVE_CONFIRM_MS)).toBe(false)
    expect(c.click(LEAVE_CONFIRM_MS + 1)).toBe('confirm')
  })
  it('reset clears it', () => {
    const c = new LeaveConfirm()
    c.click(0)
    c.reset()
    expect(c.armed(1)).toBe(false)
  })
})

describe('lists', () => {
  it('caps nearby players at 6', () => {
    const l = Array.from({ length: 9 }, (_, i) => ({ userId: `0x${i}`, name: `P${i}`, isGuest: false }))
    expect(NEARBY_MAX).toBe(6)
    expect(nearbyRows(l)).toHaveLength(6)
  })
  it('memberRows marks me and labels roles', () => {
    const rows = memberRows([
      { userId: 'a', displayName: 'Ana', role: 'owner', joinedAt: '' },
      { userId: 'b', displayName: null, role: 'viewer', joinedAt: '' },
    ], 'a')
    expect(rows).toEqual([{ key: 'a', text: 'Ana (You) · Owner' }, { key: 'b', text: 'Someone · Viewer' }])
  })
})
