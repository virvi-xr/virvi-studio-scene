// Virvi in the scene: body + face Animator, speech over its head, the tablet prop, the reveal run, following the
// visitor around the studio, and opening the panel on a click or the first time the visitor walks up. Logic lives in
// animation.ts, walk.ts and studio/director.ts; this only wires.
import {
  Animator, Billboard, BillboardMode, ColliderLayer, engine, Entity, GltfContainer, InputAction,
  Material, MaterialTransparencyMode, MeshCollider, MeshRenderer, pointerEventsSystem, TextShape, Transform, VisibilityComponent,
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import type { Direction } from '../studio/director'
import type { Expression, Pose } from '../studio/moods'
import { SPEECH_MS, SpeechHold } from '../studio/speech'
import { cut, plateSize } from '../studio/chat'
import { animatorStates, ONCE_MS, presentYaw, revealTarget, shownPose, yawTowards } from './animation'
import { HOLOGRAM, VIRVI_SPOT, type Vec3 } from './positions'
import { localOf } from './root'
import { findPath, followGoal, inside, nearestSeat, nearestStand, pathLength, perched, perchPath } from './walk'

const SPEECH_WRAP = 1.8 // metres

const NEAR_M = 3
const WALK_SPEED = 1.5 // m/s
const RUN_SPEED = 3.4
/** Further than this to go and Virvi runs to catch up. */
const RUN_OVER_M = 5
const FOLLOW_EVERY_S = 0.3
/** The player has moved this far from where Virvi was heading: head for where they are now. */
const REPLAN_M = 1
/** Sitting (the studio paused), Virvi stays where it is. */
const STAYS: Pose[] = ['sit']
/** Thinking, building or dozing over a long build: Virvi works standing up on a seat near the player. */
const WORKS: Pose[] = ['think', 'use_tech', 'sleep']

type Moving = 'reveal' | 'follow' | 'perch' | null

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
  let moving: Moving = null
  let route: Vec3[] = []
  let speed = WALK_SPEED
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

  /** Walk (or run) along a path's corners; the pose plays once it gets there. */
  function go(path: Vec3[], how: Exclude<Moving, null>) {
    if (!path.length) return false
    route = path
    moving = how
    const far = how === 'reveal' || pathLength(Transform.get(entity).position, path) > RUN_OVER_M
    speed = far ? RUN_SPEED : WALK_SPEED
    play(far ? 'run' : 'walk', how === 'reveal' ? 'excited' : face)
    return true
  }

  const playerHere = (): Vec3 | null => {
    const seen = Transform.getOrNull(engine.PlayerEntity)?.position
    return seen ? localOf(seen) : null
  }

  const turnTo = (yaw: number) => { Transform.getMutable(entity).rotation = Quaternion.fromEulerDegrees(0, yaw, 0) }

  /** Face what matters from where Virvi stands: the design while presenting it, else the player, else the door. */
  function settleFacing() {
    const at = Transform.get(entity).position
    const player = playerHere()
    if (wanted.pose === 'point') turnTo(presentYaw(at, HOLOGRAM.position))
    else if (player && inside(player)) turnTo(yawTowards(at, player))
    else turnTo(VIRVI_SPOT.rotationY)
  }

  function arrived() {
    route = []
    if (moving === 'reveal') wanted = { pose: 'point', face: 'proud' }
    moving = null
    settleFacing()
    play(wanted.pose, wanted.face)
  }

  /** One frame of walking: along the route at `speed`, turned the way it goes. */
  function step(dt: number) {
    let left = speed * dt
    const t = Transform.getMutable(entity)
    while (left > 0 && route.length) {
      const next = route[0]
      const dx = next.x - t.position.x
      const dy = next.y - t.position.y
      const dz = next.z - t.position.z
      const flat = Math.hypot(dx, dz)
      const d = Math.max(flat, Math.abs(dy)) // a hop up or down takes as long as its height, at least
      if (flat > 0.001) t.rotation = Quaternion.fromEulerDegrees(0, yawTowards(t.position, next), 0)
      if (d <= left) {
        t.position = Vector3.create(next.x, next.y, next.z)
        left -= d
        route.shift()
      } else {
        const k = left / d
        t.position = Vector3.create(t.position.x + dx * k, t.position.y + dy * k, t.position.z + dz * k)
        left = 0
      }
    }
    if (!route.length) arrived()
  }

  /** Standing by: turn to keep the player in view, but not for every small step they take. */
  function faceIfTurned(me: Vec3, player: Vec3) {
    const want = yawTowards(me, player)
    const now = Quaternion.toEulerAngles(Transform.get(entity).rotation).y
    if (Math.abs(((want - now + 540) % 360) - 180) > 35) turnTo(want)
  }

  /** Keep up with the player in the studio; back to the spot by the door when they leave it. */
  function follow() {
    if (moving === 'reveal' || moving === 'perch' || STAYS.includes(wanted.pose)) return
    const me = Transform.get(entity).position
    const player = playerHere()
    if (WORKS.includes(wanted.pose)) {
      // At work: up on the seat nearest the player (or nearest Virvi when they're outside), and stay there
      if (!perched(me)) go(perchPath(me, nearestSeat(player && inside(player) ? player : me)), 'perch')
      else if (!moving && player && inside(player)) faceIfTurned(me, player)
      return
    }
    let goal = player && inside(player) ? followGoal(player, me) : Vector3.distance(me, home) > 0.3 ? home : null
    if (!goal && perched(me)) goal = nearestStand(me) // the work is done: hop down
    if (!goal) {
      if (!moving && player && inside(player) && wanted.pose !== 'point' && !WORKS.includes(wanted.pose)) {
        faceIfTurned(me, player)
      }
      return
    }
    const end = route[route.length - 1]
    if (moving && end && Math.hypot(end.x - goal.x, end.z - goal.z) < REPLAN_M) return
    go(findPath(me, goal), 'follow')
  }

  let nearCheck = 0
  let followCheck = 0
  let near = false
  let autoOpened = false
  engine.addSystem((dt) => {
    if (speechLeft > 0) {
      speechLeft -= dt * 1000
      if (speechLeft <= 0) setSpeech('')
    }
    if (moving) step(dt)
    if (onceLeft > 0) {
      onceLeft -= dt * 1000
      if (onceLeft <= 0) {
        finished = pose
        play(pose, face)
      }
    }
    followCheck += dt
    if (followCheck >= FOLLOW_EVERY_S) {
      followCheck = 0
      follow()
    }
    nearCheck += dt
    if (nearCheck >= 1) {
      nearCheck = 0
      const player = playerHere()
      const isNear = !!player && Vector3.distance(player, Transform.get(entity).position) < NEAR_M
      // The first time the visitor walks up, the chat opens; after that it's the launcher (Virvi now follows them about)
      if (isNear && !near && !autoOpened) { autoOpened = true; onInteract() }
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
        const player = playerHere()
        if (player && go(findPath(Transform.get(entity).position, revealTarget(player, Transform.get(entity).position)), 'reveal')) return
        wanted = { pose: 'point', face: 'proud' }
        settleFacing()
      }
      if (moving) return // the walk finishes first, then plays what's wanted
      play(wanted.pose, wanted.face)
    },
  }
}
