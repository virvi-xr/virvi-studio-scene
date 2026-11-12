// The Virvi button shown while the chat is closed: Virvi's current face, its name and what it's doing, with a status
// dot that pulses while it works. Pressing it opens the chat again.
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import type { Expression } from '../studio/moods'
import { dotAlpha, faceUvs, launcherStatus, type Tone } from '../studio/launcher'
import type { StudioView } from '../studio/state'
import { C } from './kit'

const TONE: Record<Tone, Color4> = {
  working: C.accent,
  attention: Color4.fromHexString('#ffc857'),
  ready: Color4.fromHexString('#9be37a'),
  trouble: C.red,
  idle: C.dim,
  off: C.muted,
}

const FUR = Color4.create(0.95, 0.95, 0.98, 1)

export function Launcher(props: { view: StudioView; face: Expression; onOpen: () => void }) {
  const { label, tone } = launcherStatus(props.view)
  const dot = TONE[tone]
  return (
    <UiEntity
      uiTransform={{ positionType: 'absolute', position: { right: 30, top: 110 }, flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 16 }}
      uiBackground={{ color: C.bg }}
      onMouseDown={props.onOpen}
    >
      <UiEntity uiTransform={{ width: 64, height: 64, borderRadius: 32, flexShrink: 0 }} uiBackground={{ color: FUR }}>
        <UiEntity
          uiTransform={{ width: 64, height: 64 }}
          uiBackground={{ textureMode: 'stretch', texture: { src: 'models/virvi-faces.png' }, uvs: faceUvs(props.face) }}
        />
        <UiEntity
          uiTransform={{ positionType: 'absolute', position: { right: -2, bottom: -2 }, width: 20, height: 20, borderRadius: 10, borderWidth: 3, borderColor: C.bg }}
          uiBackground={{ color: Color4.create(dot.r, dot.g, dot.b, dotAlpha(tone, Date.now())) }}
        />
      </UiEntity>
      <UiEntity uiTransform={{ flexDirection: 'column', margin: { left: 12, right: 6 } }}>
        <Label value="Virvi" fontSize={20} color={C.text} textAlign="middle-left" uiTransform={{ height: 26 }} />
        <Label value={label} fontSize={15} color={dot} textAlign="middle-left" uiTransform={{ height: 20 }} />
        <Label value="Click to chat" fontSize={12} color={C.muted} textAlign="middle-left" uiTransform={{ height: 16 }} />
      </UiEntity>
    </UiEntity>
  )
}
