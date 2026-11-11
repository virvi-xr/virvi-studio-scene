// The panel's colours and its one button.
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { buttonWidth } from '../studio/chat'

export const C = {
  bg: Color4.create(0.106, 0.09, 0.149, 0.94),
  card: Color4.create(0.165, 0.141, 0.22, 1),
  mine: Color4.create(0.231, 0.192, 0.314, 1),
  button: Color4.create(0.231, 0.192, 0.314, 1),
  accent: Color4.fromHexString('#7fd6c2'),
  onAccent: Color4.fromHexString('#1b1726'),
  text: Color4.White(),
  dim: Color4.create(0.75, 0.72, 0.82, 1),
  muted: Color4.create(0.54, 0.51, 0.6, 1),
  red: Color4.fromHexString('#ff7a7a'),
  clear: Color4.create(0, 0, 0, 0),
}

export function Btn(props: { label: string; onPress: () => void; disabled?: boolean; primary?: boolean; width?: number; height?: number; fontSize?: number; key?: string | number }) {
  const { label, onPress, disabled, primary, width, height, fontSize } = props
  const bg = disabled ? C.card : primary ? C.accent : C.button
  return (
    <UiEntity
      uiTransform={{ width: width ?? buttonWidth(label, fontSize ?? 18), height: height ?? 40, flexShrink: 0, margin: { right: 8 }, alignItems: 'center', justifyContent: 'center' }}
      uiBackground={{ color: bg }}
      onMouseDown={() => { if (!disabled) onPress() }}
    >
      <Label value={label} fontSize={fontSize ?? 18} textWrap="nowrap" color={disabled ? C.muted : primary ? C.onAccent : C.text} />
    </UiEntity>
  )
}
