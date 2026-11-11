// The People view: members, the owner's Nearby list, a link to manage people on the website, and Leave.
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import type { Member, Role } from '../api/types'
import type { NearbyPlayer } from '../studio/people'
import { canLeave, LEAVE_CONFIRM } from '../studio/people'
import { memberRows, nearbyRows } from '../studio/roles'
import { Btn, C } from './kit'

export type PeopleProps = {
  members: Member[]
  meId: string | null
  role: Role | null
  /** Empty for a non-owner. */
  nearby: NearbyPlayer[]
  isOwner: boolean
  /** The people haven't been read yet. */
  loading: boolean
  busy: boolean
  refusal: string | null
  leaveArmed: boolean
  onInvite: (p: NearbyPlayer, role: 'collaborator' | 'viewer') => void
  onManage: () => void
  onLeave: () => void
}

export function PeopleView(p: PeopleProps) {
  const near = nearbyRows(p.nearby)
  return (
    <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', margin: { bottom: 8 } }}>
      {memberRows(p.members, p.meId).map((r) => (
        <Label key={r.key} value={r.text} fontSize={18} color={C.text} uiTransform={{ margin: { bottom: 4 } }} />
      ))}
      {p.isOwner && (
        <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', margin: { top: 8 } }}>
          <Label value="Nearby" fontSize={18} color={C.accent} uiTransform={{ margin: { bottom: 4 } }} />
          {near.length === 0 && <Label value={p.loading ? 'Loading…' : 'Nobody else is here right now.'} fontSize={17} color={C.muted} />}
          {near.map((n) => (
            <UiEntity key={n.userId} uiTransform={{ width: '100%', flexDirection: 'row', alignItems: 'center', margin: { bottom: 4 } }}>
              <Label value={n.name || 'Someone'} fontSize={17} color={C.text} uiTransform={{ width: 170 }} />
              <Btn label="Invite" height={34} fontSize={16} disabled={p.busy} onPress={() => p.onInvite(n, 'collaborator')} />
              <Btn label="Invite as viewer" height={34} fontSize={16} disabled={p.busy} onPress={() => p.onInvite(n, 'viewer')} />
            </UiEntity>
          ))}
        </UiEntity>
      )}
      {p.refusal && <Label value={p.refusal} fontSize={17} color={C.red} textWrap="wrap" textAlign="top-left" uiTransform={{ width: '100%', margin: { top: 4 } }} />}
      <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', margin: { top: 8 } }}>
        <Btn label="Manage people on Virvi" onPress={p.onManage} />
        {canLeave(p.role) && (
          <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', margin: { top: 6 } }}>
            {p.leaveArmed && <Label value={LEAVE_CONFIRM} fontSize={17} color={C.dim} textWrap="wrap" textAlign="top-left" uiTransform={{ width: '100%', margin: { bottom: 4 } }} />}
            <Btn label={p.leaveArmed ? 'Leave' : 'Leave this design'} disabled={p.busy} onPress={p.onLeave} />
          </UiEntity>
        )}
      </UiEntity>
    </UiEntity>
  )
}
