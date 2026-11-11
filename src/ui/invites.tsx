// Invites to the visitor, at the top of the panel: who invited them, to what, and Accept / Decline.
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import type { MyInvite } from '../api/types'
import { inviteLine } from '../studio/people'
import { Btn, C } from './kit'

export function Invites(props: { invites: MyInvite[]; busy: boolean; onAccept: (i: MyInvite) => void; onDecline: (i: MyInvite) => void; refusal: string | null }) {
  const { invites, busy, onAccept, onDecline, refusal } = props
  if (invites.length === 0 && !refusal) return null
  return (
    <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', margin: { bottom: 8 } }}>
      {invites.slice(0, 3).map((i) => (
        <UiEntity key={i.id} uiTransform={{ width: '100%', flexDirection: 'column', padding: 8, margin: { bottom: 4 } }} uiBackground={{ color: C.card }}>
          <Label value={`${inviteLine(i)}: ${i.designName}`} fontSize={17} color={C.text} textWrap="wrap" textAlign="top-left" uiTransform={{ width: '100%' }} />
          <UiEntity uiTransform={{ flexDirection: 'row', margin: { top: 6 } }}>
            <Btn label="Accept" primary height={34} fontSize={16} disabled={busy} onPress={() => onAccept(i)} />
            <Btn label="Decline" height={34} fontSize={16} disabled={busy} onPress={() => onDecline(i)} />
          </UiEntity>
        </UiEntity>
      ))}
      {invites.length > 3 && <Label value={`And ${invites.length - 3} more.`} fontSize={16} color={C.dim} />}
      {refusal && <Label value={refusal} fontSize={16} color={C.red} textWrap="wrap" textAlign="top-left" uiTransform={{ width: '100%' }} />}
    </UiEntity>
  )
}
