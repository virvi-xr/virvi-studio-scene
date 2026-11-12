// The wall of fame in the world: a picture on each of the gallery's 4 panels, showing finished designs whose owners opted
// in. Logic lives in studio/wall.ts; this only wires. Textures: one per panel (the second one swaps through its 12 frames).
import { engine, Entity, TextAlignMode, InputAction, Material, MaterialTransparencyMode, pointerEventsSystem, TextShape, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import type { StudioClient } from '../api/client'
import type { WallEntry } from '../api/types'
import { frameSrc } from '../studio/frames'
import { EMPTY_WALL_TEXT, RETRY_MS, WALL_LIMIT, WallRotation, slotAssign, wallLabel, wallSpinFrame } from '../studio/wall'
import { COLORS, WALL_FRAME_SIZE, WALL_FRAMES } from './positions'
import { ROOT } from './root'

export type WallDeps = {
  client: Pick<StudioClient, 'wall'>
  /** Puts an entry on the hologram (the hologram offers the Marketplace link and the way back). */
  showEntry(e: WallEntry): void
  /** After each successful load: the entry on the hologram gets its fresh URLs (or ends). */
  refreshShown(entries: WallEntry[]): void
  now(): number
}

const SLOTS = WALL_FRAMES.length
/** The panel that slowly turns its design; also where a lone entry goes (studio/wall.ts slotAssign). */
const MIDDLE = 1
const LABEL_DROP = WALL_FRAME_SIZE / 2 + 0.3

export function createWall(panels: Entity[], deps: WallDeps) {
  const rotation = new WallRotation(SLOTS)
  let fetching = false
  let forced = false
  let retryAt = 0
  let assigned: (WallEntry | null)[] = Array(SLOTS).fill(null)
  let assignKey = ''
  let shownFrame: (string | null)[] = Array(SLOTS).fill(null)
  let shownEmpty = ''
  const armed: boolean[] = Array(SLOTS).fill(false)

  const labels = WALL_FRAMES.map((c) => {
    const e = engine.addEntity()
    Transform.create(e, { parent: ROOT, position: Vector3.create(c.x, c.y - LABEL_DROP, c.z - 0.08) })
    TextShape.create(e, { text: '', fontSize: 1.3, width: WALL_FRAME_SIZE, textColor: Color4.fromHexString(COLORS.ink) })
    return e
  })
  const empty = engine.addEntity()
  // Inside the panel a lone entry would take, wrapped to its width (between panels it ran over the frames)
  Transform.create(empty, { parent: ROOT, position: Vector3.create(WALL_FRAMES[MIDDLE].x, WALL_FRAMES[MIDDLE].y, WALL_FRAMES[MIDDLE].z - 0.1) })
  TextShape.create(empty, {
    text: '', fontSize: 2.2, width: WALL_FRAME_SIZE * 0.8, height: WALL_FRAME_SIZE * 0.8, textWrapping: true,
    textAlign: TextAlignMode.TAM_MIDDLE_CENTER, textColor: Color4.fromHexString(COLORS.title),
  })

  function paint(slot: number, src: string | null) {
    if (shownFrame[slot] === src) return
    shownFrame[slot] = src
    if (!src) {
      Material.setPbrMaterial(panels[slot], { albedoColor: Color4.fromHexString(COLORS.panel), roughness: 1, metallic: 0, specularIntensity: 0 })
      return
    }
    const tex = Material.Texture.Common({ src })
    Material.setPbrMaterial(panels[slot], {
      texture: tex, emissiveTexture: tex,
      albedoColor: Color4.White(), emissiveColor: Color3.White(), emissiveIntensity: 1,
      roughness: 1, metallic: 0, specularIntensity: 0,
      transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
    })
  }

  function arm(slot: number, on: boolean) {
    if (armed[slot] === on) return
    armed[slot] = on
    if (on) {
      pointerEventsSystem.onPointerDown(
        { entity: panels[slot], opts: { button: InputAction.IA_POINTER, hoverText: 'Look closer', maxDistance: 14 } },
        () => { const e = assigned[slot]; if (e) deps.showEntry(e) },
      )
    } else pointerEventsSystem.removeOnPointerDown(panels[slot])
  }

  function draw(now: number) {
    const next = slotAssign(rotation.visible(now), SLOTS)
    const key = next.map((e) => e?.designId ?? '').join('|')
    if (key !== assignKey) {
      assignKey = key
      assigned = next
      next.forEach((e, i) => { TextShape.getMutable(labels[i]).text = e ? wallLabel(e) : ''; arm(i, !!e) })
    }
    assigned.forEach((e, i) => {
      if (!e || !e.frames.length) return paint(i, null)
      const f = i === MIDDLE ? wallSpinFrame(now, e.frames.length) : 0
      paint(i, frameSrc(e.frames[f]))
    })
    const emptyText = rotation.loaded && rotation.count === 0 ? EMPTY_WALL_TEXT : ''
    if (emptyText !== shownEmpty) { shownEmpty = emptyText; TextShape.getMutable(empty).text = emptyText }
  }

  async function fetchWall() {
    fetching = true
    try {
      const r = await deps.client.wall(WALL_LIMIT, 0)
      if (r.ok && Array.isArray(r.body?.entries)) {
        rotation.load(r.body.entries, deps.now())
        assignKey = '' // fresh signed URLs: redraw the panels
        retryAt = 0
        forced = false // only a successful read settles a forced refresh; a failed one retries in 60 s
        deps.refreshShown(r.body.entries)
      } else retryAt = deps.now() + RETRY_MS // keeps the last entries
    } catch {
      retryAt = deps.now() + RETRY_MS
    } finally {
      fetching = false
    }
  }

  engine.addSystem(() => {
    const now = deps.now()
    if (!fetching && now >= retryAt && (forced || rotation.needsRefetch(now))) void fetchWall()
    draw(now)
  })

  return {
    /** Read the wall again soon (the visitor's own opt-in changed). */
    refresh() { forced = true },
  }
}
