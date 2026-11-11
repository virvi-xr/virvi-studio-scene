// The owner's invite picker: pick a role once, then invite anyone standing in the scene with one press.
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { candidateLabel, roleLabel, type InviteCandidate, type NearbyPlayer } from '../studio/people'
import { Btn, C } from './kit'

export type InviteRole = 'collaborator' | 'viewer'

export type InvitePickerProps = {
  candidates: InviteCandidate[]
  role: InviteRole
  loading: boolean
  busy: boolean
  refusal: string | null
  onRole(role: InviteRole): void
  onInvite(p: NearbyPlayer): void
  onEmail(): void
}

const MAX_ROWS = 8

export function InvitePicker(p: InvitePickerProps) {
  const rows = p.candidates.slice(0, MAX_ROWS)
  return (
    <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', margin: { bottom: 8 } }}>
      <Label value="Invite someone here" fontSize={20} color={C.accent} uiTransform={{ height: 28, margin: { bottom: 6 } }} />
      <UiEntity uiTransform={{ width: '100%', flexDirection: 'row', alignItems: 'center', margin: { bottom: 10 } }}>
        <Label value="Invite as" fontSize={17} color={C.dim} uiTransform={{ width: 90 }} />
        {(['collaborator', 'viewer'] as const).map((r) => (
          <Btn key={r} label={roleLabel(r)} primary={p.role === r} onPress={() => p.onRole(r)} height={36} fontSize={17} />
        ))}
      </UiEntity>
      <Label value={p.role === 'collaborator' ? 'Collaborators can send prompts and finalize.' : 'Viewers can watch and download, not prompt.'}
        fontSize={15} color={C.muted} uiTransform={{ height: 22, margin: { bottom: 8 } }} />
      {rows.length === 0 && (
        <Label value={p.loading ? 'Loading…' : 'Nobody else is here right now.'} fontSize={17} color={C.muted} uiTransform={{ height: 26, margin: { bottom: 6 } }} />
      )}
      {rows.map((c) => (
        <UiEntity key={c.player.userId} uiTransform={{ width: '100%', height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: { left: 10, right: 4 }, margin: { bottom: 4 } }}
          uiBackground={{ color: C.card }}>
          <Label value={c.player.name || 'Someone'} fontSize={18} color={C.text} textAlign="middle-left" uiTransform={{ width: 330 }} />
          {c.state === 'invite'
            ? <Btn label={`Invite as ${roleLabel(p.role).toLowerCase()}`} primary disabled={p.busy} onPress={() => p.onInvite(c.player)} height={36} fontSize={16} />
            : <Label value={candidateLabel(c.state)} fontSize={16} color={C.muted} uiTransform={{ margin: { right: 12 } }} />}
        </UiEntity>
      ))}
      {p.candidates.length > MAX_ROWS && <Label value={`And ${p.candidates.length - MAX_ROWS} more nearby.`} fontSize={15} color={C.muted} uiTransform={{ height: 22 }} />}
      {p.refusal && <Label value={p.refusal} fontSize={17} color={C.red} textWrap="wrap" textAlign="top-left" uiTransform={{ width: '100%', height: 48, margin: { top: 4 } }} />}
      <UiEntity uiTransform={{ width: '100%', flexDirection: 'row', margin: { top: 8 } }}>
        <Btn label="Invite by email on Virvi" onPress={p.onEmail} height={36} fontSize={16} />
      </UiEntity>
    </UiEntity>
  )
}
