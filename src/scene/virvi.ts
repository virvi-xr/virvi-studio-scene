// Virvi in the scene: body + face Animator, speech over its head, the tablet prop, the reveal run, and opening the
// panel on a click or when the visitor walks up. Logic lives in animation.ts and studio/director.ts; this only wires.
import {
  Animator, Billboard, BillboardMode, ColliderLayer, EasingFunction, engine, Entity, GltfContainer, InputAction,
  Material, MaterialTransparencyMode, MeshCollider, MeshRenderer, pointerEventsSystem, TextShape, Transform, Tween, tweenSystem, VisibilityComponent,
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import type { Direction } from '../studio/director'
import type { Expression, Pose } from '../studio/moods'
import { SPEECH_MS, SpeechHold } from '../studio/speech'
import { cut, plateSize } from '../studio/chat'
import { animatorStates, ONCE_MS, presentYaw, revealTarget, shownPose, yawTowards } from './animation'
import { HOLOGRAM, VIRVI_SPOT, type Vec3 } from './positions'
import { localOf } from './root'

const SPEECH_WRAP = 1.8 // metres

const NEAR_M = 3
const RUN_MS = 1_000
const WALK_HOME_MS = 2_000

export interface Virvi {
  apply(d: Direction): void
  /**
   * Say something over its head for a few seconds. `hold`: a collaboration line (lost, invites), which the director's
   * stage lines can't replace until it has been up for SPEECH_MS.
   */
  say(text: string, opts?: { hold?: boolean }): void
}

export function createVirvi(entity: Entity, onInteract: () => void): Virvi {
  const home: Vec3 = { ...VIRVI_SPOT.position }
  let pose: Pose = 'idle'
  let face: Expression = 'happy'
  let moving: 'reveal' | 'home' | null = null
  let atHome = true
  let wanted: { pose: Pose; face: Expression } = { pose, face }
  // A wave or jump that has played through: Virvi idles instead until something else is wanted
  let finished: Pose | null = null
  let onceLeft = 0

  Animator.create(entity, { states: animatorStates(pose, face) })

  // A box around Virvi takes the clicks: the skinned model's own meshes don't follow its animation for the pointer
  const hit = engine.addEntity()
  Transform.create(hit, { parent: entity, position: Vector3.create(0, 0.4, 0), scale: Vector3.create(0.6, 0.8, 0.6) })
  MeshCollider.setBox(hit, ColliderLayer.CL_POINTER)
  pointerEventsSystem.onPointerDown({ entity: hit, opts: { button: InputAction.IA_POINTER, hoverText: 'Talk to Virvi', maxDistance: 10 } }, onInteract)

  const speech = engine.addEntity()
  Transform.create(speech, { parent: entity, position: Vector3.create(0, 1.15, 0) })
  Billboard.create(speech, { billboardMode: BillboardMode.BM_Y })
  TextShape.create(speech, { text: '', fontSize: 0.9, width: SPEECH_WRAP, textWrapping: true, textColor: Color4.White() })
  // The bubble behind the words, sized to them
  const bubble = engine.addEntity()
  Transform.create(bubble, { parent: speech, position: Vector3.create(0, 0, 0.02), scale: Vector3.create(0, 0, 1) })
  MeshRenderer.setPlane(bubble)
  Material.setPbrMaterial(bubble, {
    albedoColor: Color4.create(0.106, 0.09, 0.149, 0.88), emissiveColor: Color3.fromHexString('#1b1726'), emissiveIntensity: 0.6,
    roughness: 1, metallic: 0, specularIntensity: 0, transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
  })
  const setSpeech = (text: string) => {
    TextShape.getMutable(speech).text = text
    const { width, height } = plateSize(text, 0.9, SPEECH_WRAP)
    Transform.getMutable(bubble).scale = Vector3.create(width, height, 1)
  }
  let speechLeft = 0
  const hold = new SpeechHold()

  const tablet = engine.addEntity()
  // The floating screen of the use_tech pose, at chest height in front (tools/virvi.py HOLO_AT)
  Transform.create(tablet, { parent: entity, position: Vector3.create(0, 0.265, 0.2) })
  GltfContainer.create(tablet, { src: 'models/virvi-tablet.glb' })
  VisibilityComponent.create(tablet, { visible: false })

  function play(want: Pose, f: Expression) {
    if (want !== finished) finished = null
    const p = shownPose(want, finished)
    if (p === pose && f === face) return
    const restart = p !== pose
    pose = p
    face = f
    // One body clip and one face clip; a new body clip starts from its first frame (wave, point and jump play once)
    Animator.getMutable(entity).states = animatorStates(p, f).map((s) => (restart && s.clip === p ? { ...s, shouldReset: true } : s))
    VisibilityComponent.getMutable(tablet).visible = p === 'use_tech'
    if (restart) onceLeft = ONCE_MS[p] ?? 0
  }

  function moveTo(to: Vec3, ms: number, how: 'reveal' | 'home') {
    const from = Transform.get(entity).position
    Transform.getMutable(entity).rotation = Quaternion.fromEulerDegrees(0, yawTowards(from, to), 0)
    Tween.createOrReplace(entity, {
      mode: Tween.Mode.Move({ start: Vector3.clone(from), end: Vector3.create(to.x, to.y, to.z) }),
      duration: ms,
      easingFunction: EasingFunction.EF_EASEOUTQUAD,
    })
    moving = how
    play(how === 'reveal' ? 'run' : 'walk', how === 'reveal' ? 'excited' : face)
  }

  function arrived() {
    Tween.deleteFrom(entity)
    const at = Transform.get(entity).position
    if (moving === 'reveal') {
      atHome = false
      // Side-on to the design, so Virvi faces the visitor and points across at it
      Transform.getMutable(entity).rotation = Quaternion.fromEulerDegrees(0, presentYaw(at, HOLOGRAM.position), 0)
      wanted = { pose: 'point', face: 'proud' }
    } else {
      atHome = true
      Transform.getMutable(entity).rotation = Quaternion.fromEulerDegrees(0, VIRVI_SPOT.rotationY, 0)
    }
    moving = null
    play(wanted.pose, wanted.face)
  }

  let nearCheck = 0
  let near = false
  engine.addSystem((dt) => {
    if (speechLeft > 0) {
      speechLeft -= dt * 1000
      if (speechLeft <= 0) setSpeech('')
    }
    if (moving && tweenSystem.tweenCompleted(entity)) arrived()
    if (onceLeft > 0) {
      onceLeft -= dt * 1000
      if (onceLeft <= 0) {
        finished = pose
        play(pose, face)
      }
    }
    nearCheck += dt
    if (nearCheck >= 1) {
      nearCheck = 0
      const seen = Transform.getOrNull(engine.PlayerEntity)?.position
      const player = seen ? localOf(seen) : undefined
      const me = Transform.get(entity).position
      const isNear = !!player && Vector3.distance(player, me) < NEAR_M
      if (isNear && !near) onInteract() // on walking up, not every second while standing there
      near = isNear
    }
  })

  const say = (text: string, opts?: { hold?: boolean }) => {
    if (opts?.hold) hold.hold(Date.now())
    setSpeech(cut(text, 120))
    speechLeft = SPEECH_MS
  }

  return {
    say,
    apply(d) {
      const line = hold.stage(d.say, Date.now())
      if (line) say(line)
      wanted = { pose: d.mood.pose, face: d.mood.face }
      if (d.reveal) {
        const seen = Transform.getOrNull(engine.PlayerEntity)?.position
      const player = seen ? localOf(seen) : undefined
        if (player) return moveTo(revealTarget(player, Transform.get(entity).position), RUN_MS, 'reveal')
        wanted = { pose: 'point', face: 'proud' }
      }
      if (moving) return // the run or walk finishes first, then plays what's wanted
      // Back to its spot once the design it was presenting moves on (a new prompt, a failure, …)
      if (!atHome && d.mood.pose !== 'point') return moveTo(home, WALK_HOME_MS, 'home')
      play(wanted.pose, wanted.face)
    },
  }
}
