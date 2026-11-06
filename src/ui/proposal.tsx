// A proposal's slots as tick-boxes; the ticked ones go with the next prompt as `selectedSlots`.
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import type { ProposalPick } from '../studio/chat'
import { C } from './kit'

export function Proposal(props: { pick: ProposalPick; ticked: string[]; onToggle: (category: string) => void }) {
  return (
    <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', padding: 10, margin: { bottom: 8 } }} uiBackground={{ color: C.card }}>
      {props.pick.slots.map((s) => {
        const on = props.ticked.includes(s.category)
        return (
          <UiEntity key={s.category} uiTransform={{ width: '100%', flexDirection: 'row', alignItems: 'center', margin: { bottom: 6 } }} onMouseDown={() => props.onToggle(s.category)}>
            <UiEntity uiTransform={{ width: 24, height: 24, margin: { right: 10 }, padding: 4 }} uiBackground={{ color: C.button }}>
              <UiEntity uiTransform={{ width: '100%', height: '100%' }} uiBackground={{ color: on ? C.accent : C.clear }} />
            </UiEntity>
            <Label value={s.category.replace(/_/g, ' ') + (s.reason ? ` · ${s.reason}` : '')} fontSize={17} color={C.text} textAlign="middle-left" textWrap="wrap" uiTransform={{ width: 480 }} />
          </UiEntity>
        )
      })}
    </UiEntity>
  )
}
