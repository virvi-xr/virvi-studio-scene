// "New design": the kind picker, with the website's three kinds.
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import type { StudioKind } from '../api/types'
import { KIND_CHOICES } from '../studio/chat'
import { Btn, C } from './kit'

export function KindPicker(props: { busy: boolean; onPick: (kind: StudioKind) => void; onCancel: (() => void) | null }) {
  return (
    <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', padding: 16, margin: { top: 8, bottom: 8 } }} uiBackground={{ color: C.card }}>
      <Label value="What do you want to make?" fontSize={22} color={C.text} uiTransform={{ margin: { bottom: 12 } }} />
      <UiEntity uiTransform={{ width: '100%', flexDirection: 'row', flexWrap: 'wrap' }}>
        {KIND_CHOICES.map(([kind, label]) => (
          <Btn key={kind} label={label} disabled={props.busy} onPress={() => props.onPick(kind)} primary />
        ))}
        {props.onCancel && <Btn label="×" onPress={props.onCancel} width={40} />}
      </UiEntity>
    </UiEntity>
  )
}
