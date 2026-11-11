// World buttons: a flat panel with a label, clickable, that can be hidden (and stops taking clicks while hidden).
import { ColliderLayer, TextAlignMode, engine, Entity, InputAction, Material, MeshCollider, MeshRenderer, pointerEventsSystem, TextShape, Transform, VisibilityComponent } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import type { Vec3 } from './positions'
import { labelFontSize } from './holo-layout'

export type ButtonLook = 'idle' | 'on' | 'off'

const LOOKS: Record<ButtonLook, string> = { idle: '#3b3150', on: '#7fd6c2', off: '#2a2438' }
const TEXT: Record<ButtonLook, string> = { idle: '#ffffff', on: '#1b1726', off: '#8a8299' }

export interface WorldButton {
  entity: Entity
  set(label: string, look?: ButtonLook): void
  show(on: boolean): void
}

export function worldButton(parent: Entity, at: Vec3, size: { w: number; h: number }, onDown: () => void, onUp?: () => void): WorldButton {
  const e = engine.addEntity()
  Transform.create(e, { parent, position: Vector3.create(at.x, at.y, at.z), scale: Vector3.create(size.w, size.h, 1) })
  MeshRenderer.setPlane(e)
  VisibilityComponent.create(e, { visible: true })
  const text = engine.addEntity()
  // A child of the button would be squashed by its scale, so the label is the button's sibling, just in front of it
  Transform.create(text, { parent, position: Vector3.create(at.x, at.y, at.z - 0.01) })
  TextShape.create(text, { text: '', fontSize: 1, textAlign: TextAlignMode.TAM_MIDDLE_CENTER, textColor: Color4.White() })
  VisibilityComponent.create(text, { visible: true })

  let look: ButtonLook | null = null
  let label = ''
  let shown = true // so the first show(false) below hides it
  const opts = { button: InputAction.IA_POINTER, maxDistance: 12 }

  const button: WorldButton = {
    entity: e,
    set(l, k = 'idle') {
      if (l !== label) {
        label = l
        const t = TextShape.getMutable(text)
        t.text = l
        t.fontSize = labelFontSize(l, size.w, size.h)
      }
      if (k !== look) {
        look = k
        Material.setPbrMaterial(e, { albedoColor: Color4.fromHexString(LOOKS[k]), emissiveColor: Color3.fromHexString(LOOKS[k]), emissiveIntensity: 0.4, roughness: 1, metallic: 0, specularIntensity: 0 })
        TextShape.getMutable(text).textColor = Color4.fromHexString(TEXT[k])
      }
    },
    show(on) {
      if (on === shown) return
      shown = on
      VisibilityComponent.getMutable(e).visible = on
      VisibilityComponent.getMutable(text).visible = on
      if (on) {
        MeshCollider.setPlane(e, ColliderLayer.CL_POINTER)
        pointerEventsSystem.onPointerDown({ entity: e, opts: { ...opts, hoverText: label } }, onDown)
        if (onUp) pointerEventsSystem.onPointerUp({ entity: e, opts }, onUp)
      } else {
        MeshCollider.deleteFrom(e)
        pointerEventsSystem.removeOnPointerDown(e)
        if (onUp) pointerEventsSystem.removeOnPointerUp(e)
      }
    },
  }
  button.set('')
  button.show(false)
  return button
}
