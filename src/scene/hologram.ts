// The hologram: one plane showing the server's render frames, spun by arrows or a drag (an emote view plays by itself
// until paused, with its sound), with world buttons beside it for the views, the pieces and the emote checks. Each visitor's scene draws only their own. Logic lives in
// studio/views.ts and studio/frames.ts; this only wires.
import { AudioSource, engine, Entity, InputAction, inputSystem, Material, MaterialTransparencyMode, MeshCollider, MeshRenderer, ColliderLayer, PointerEvents, pointerEventsSystem, PrimaryPointerInfo, TextShape, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import type { StudioClient } from '../api/client'
import type { DesignDetail } from '../api/types'
import type { WallEntry } from '../api/types'
import { actionRefusal, holoControls } from '../studio/roles'
import { isViewerRefusal } from '../studio/people'
import { plateSize } from '../studio/chat'
import { emoteSound, FrameCache, frameIndexAfterDrag, frameSrc, playAhead, playback, playsItself, soundTime, spinFrameCount } from '../studio/frames'
import type { LoopState } from '../studio/loop'
import { freshWallEntry, wallLabel, wallTakeoverEnds, type TakeoverAt } from '../studio/wall'
import { checkUi, viewChoices, ViewAsks, viewStatus, type ViewChoice } from '../studio/views'
import { worldButton, type WorldButton } from './buttons'
import { ROOT } from './root'
import { BACK, CLIP, FINE, LEFT_ARROW, MARKET, PLAY, RIGHT_ARROW, SOUND, type Rect } from './holo-layout'
import { createFinalize, type FinalizeDeps } from './finalize'
import { HOLOGRAM } from './positions'

export type HologramDeps = {
  client: Pick<StudioClient, 'renders' | 'setRenders' | 'emoteCheck' | 'clipping'> & FinalizeDeps['client']
  webOrigin: string
  refresh(): void
  openUrl(url: string): void
  /** Task 9: Finalize, Download and the wall toggle. */
  loop: FinalizeDeps['loop']
  say(text: string): void
  /** The visitor's wall opt-in changed. */
  onWallChange?(): void
}

const HOLD_FPS = 12
const MAX_VIEWS = 9
const MAX_PIECES = 6
const PREFETCH_SLOTS = 3 // with the plane and the wall's 3, the scene stays near 10 textures
const RENDERING = 'Rendering…'
const BUILDING = 'Virvi is building your design…'
const FAILED = 'That view didn’t render. Pick it again to try again.'

export function createHologram(plane: Entity, deps: HologramDeps) {
  // Buttons hang off a rig with the plane's position and turn, but not its scale
  const rig = engine.addEntity()
  Transform.create(rig, { parent: ROOT, position: Vector3.create(HOLOGRAM.position.x, HOLOGRAM.position.y, HOLOGRAM.position.z), rotation: Quaternion.fromEulerDegrees(0, HOLOGRAM.rotationY, 0) })
  MeshRenderer.setPlane(plane, [0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0])
  MeshCollider.setPlane(plane, ColliderLayer.CL_POINTER)
  const half = HOLOGRAM.size / 2

  const status = engine.addEntity()
  Transform.create(status, { parent: rig, position: Vector3.create(0, -half - 0.12, -0.62) })
  TextShape.create(status, { text: '', fontSize: 0.5, width: 1.5, textWrapping: true, textColor: Color4.fromHexString('#7fd6c2') })
  const plate = engine.addEntity()
  Transform.create(plate, { parent: status, position: Vector3.create(0, 0, 0.01), scale: Vector3.create(0, 0, 1) })
  MeshRenderer.setPlane(plate)
  Material.setPbrMaterial(plate, {
    albedoColor: Color4.create(0.106, 0.09, 0.149, 0.88), emissiveColor: Color3.fromHexString('#1b1726'), emissiveIntensity: 0.6,
    roughness: 1, metallic: 0, specularIntensity: 0, transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
  })
  // Shown on the plane itself while a build runs and there's nothing to spin yet
  const centre = engine.addEntity()
  Transform.create(centre, { parent: rig, position: Vector3.create(0, 0, -0.01) })
  TextShape.create(centre, { text: '', fontSize: 0.9, width: 1.4, height: 1.4, textWrapping: true, textColor: Color4.fromHexString('#e8fff9') })

  // Tiny planes behind the hologram that load the next frames before they're shown
  const prefetch = Array.from({ length: PREFETCH_SLOTS }, (_, i) => {
    const e = engine.addEntity()
    Transform.create(e, { parent: rig, position: Vector3.create(-0.3 + i * 0.1, 0, 0.3), scale: Vector3.create(0.01, 0.01, 0.01) })
    MeshRenderer.setPlane(e)
    return e
  })

  let state: LoopState | null = null
  const finalize = createFinalize(rig, { client: deps.client, loop: deps.loop, webOrigin: deps.webOrigin, openUrl: deps.openUrl, say: deps.say, now: () => Date.now(), redraw: () => redraw(), onWallChange: deps.onWallChange })
  let category: string | null = null
  let picked: string | null = null // view key
  let frame = 0
  let urls: string[] = []
  let shownSrc: string | null = null
  let note: string | null = null // a refusal or failure, until the next pick
  let setUrls: { id: string; urls: string[]; at: number } | null = null // `at`: when fetched (they're signed for an hour)
  let retry: string | null = null
  const asks = new ViewAsks()
  const busy = new Set<string>()
  let checking = false
  const cache = new FrameCache()
  let wallEntry: WallEntry | null = null // a wall entry has the plane, until the visitor goes back
  let wallShownId: string | null = null // the entry whose frames are in `urls`: a refresh of the same entry keeps the frame
  let wallAt: TakeoverAt = { designId: null, stage: '' }
  let paused = false // an emote view stopped by the visitor (Pause, the arrows or a drag), until Play or another view
  let playClock = 0
  let soundOn = true // the visitor's mute, kept across views
  let heard: string | null = null // the sound playing now
  // An emote's sound plays from the hologram, heard only by this visitor (each scene draws its own hologram)
  const audio = engine.addEntity()
  Transform.create(audio, { parent: rig })

  const ctl = () => holoControls(state?.detail?.role ?? null)
  // A viewer can't ask for renders: they see the views that are already ready (and the website link)
  const choices = (): ViewChoice[] => {
    const d = state?.detail
    if (!d || !category) return []
    const all = viewChoices(d, category)
    return ctl().requests ? all : all.filter((c) => c.walkThrough || viewStatus(d, c, category!).state === 'ready')
  }
  /** A refusal: the viewer note goes out as Virvi's line, anything else stays on the status text. */
  const refuse = (body: any, extra: object = {}) => {
    if (isViewerRefusal(body ?? {})) { deps.say(actionRefusal(body, new Date()).text); return null }
    return actionRefusal({ ...(body ?? {}), ...extra }, new Date()).text
  }
  const current = (): ViewChoice | null => choices().find((c) => c.key === picked) ?? null
  const designId = () => state?.detail?.design.id ?? null

  async function ask(choice: ViewChoice, key: string) {
    const id = designId()
    if (!id || !choice.request || busy.has(choice.key) || !ctl().requests) return
    busy.add(choice.key)
    let ok = false
    try {
      const r = choice.request.route === 'renders' ? await deps.client.renders(id, choice.request.body) : await deps.client.setRenders(id, choice.request.body)
      if (r.ok && r.body?.status === 'ready' && Array.isArray(r.body.urls) && choice.request.route === 'set-renders' && state?.detail) {
        const s = viewStatus(state.detail, choice, category ?? '')
        if (s.state === 'fetch_urls') setUrls = { id: s.id, urls: r.body.urls, at: Date.now() }
      }
      // A urls fetch that comes back without urls (the view moved on) counts as failed, so it is tried again
      ok = r.ok && (!key.startsWith('urls/') || Array.isArray(r.body?.urls))
      if (!r.ok) note = refuse(r.body)
      deps.refresh()
    } finally {
      if (!ok) asks.failed(key)
      busy.delete(choice.key)
      redraw()
    }
  }

  function pick(choice: ViewChoice) {
    wallEntry = null
    note = null
    if (choice.walkThrough) {
      const id = designId()
      if (id) deps.openUrl(`${deps.webOrigin}/studio/${encodeURIComponent(id)}`)
      return
    }
    picked = choice.key
    frame = 0
    paused = false
    retry = choice.key // a failed view is asked for again when picked
    redraw()
  }

  const checks = () => {
    const c = current()
    return c && state?.detail ? checkUi(state.detail, c, { ready: urls.length > 0, sending: checking }) : null
  }

  async function check(fine: boolean) {
    const c = current()
    const id = designId()
    const ui = checks()
    if (!c?.check || !id || !ui || !ctl().clipping || (fine ? ui.fineDisabled : ui.clipDisabled)) return
    checking = true // one report at a time: a double click can't send two
    note = null
    redraw()
    try {
      const r = fine
        ? await deps.client.emoteCheck(id, { emote: c.check.emote, bodyShape: c.check.bodyShape, state: 'fine' })
        : await deps.client.clipping(id, c.check)
      note = r.ok ? null : refuse(r.body, { emote: c.check.emote })
      deps.refresh()
    } finally {
      checking = false
      redraw()
    }
  }

  const at = (r: Rect) => ({ x: r.x, y: r.y, z: -0.02 })
  // ◀ ▶: one frame per press, and 12 frames a second while held
  let holding = 0
  let held = 0
  const step = (dir: number) => { frame = urls.length ? (frame + dir + urls.length) % urls.length : 0; showFrame() }
  /** The visitor took over an emote view's frames: it stops playing, so the frame they chose stays. */
  const takeOver = () => { if (animating() && !paused) { paused = true; redraw() } }
  const left = worldButton(rig, at(LEFT_ARROW), LEFT_ARROW, () => { takeOver(); holding = -1; held = 0; step(-1) }, () => { holding = 0 })
  const right = worldButton(rig, at(RIGHT_ARROW), RIGHT_ARROW, () => { takeOver(); holding = 1; held = 0; step(1) }, () => { holding = 0 })
  left.set('<')
  right.set('>')

  const viewButtons: WorldButton[] = Array.from({ length: MAX_VIEWS }, (_, i) =>
    worldButton(rig, { x: half + 0.62, y: half - 0.1 - i * 0.19, z: -0.02 }, { w: 0.62, h: 0.16 }, () => { const c = choices()[i]; if (c) pick(c) }))
  const pieceButtons: WorldButton[] = Array.from({ length: MAX_PIECES }, (_, i) =>
    worldButton(rig, { x: -half + 0.27 + i * 0.54, y: half + 0.14, z: -0.02 }, { w: 0.5, h: 0.16 }, () => {
      const p = state?.detail?.pieces[i]
      if (p) { wallEntry = null; category = p.category; picked = null; note = null; redraw() }
    }))
  const playButton = worldButton(rig, at(PLAY), PLAY, () => { paused = !paused; playClock = 0; redraw() })
  const soundButton = worldButton(rig, at(SOUND), SOUND, () => { soundOn = !soundOn; redraw() })
  const fineButton = worldButton(rig, at(FINE), FINE, () => void check(true))
  const clipButton = worldButton(rig, at(CLIP), CLIP, () => void check(false))
  // A wall entry's buttons take the right-hand column (its view buttons are hidden then): below the hologram is the lounge table
  const backButton = worldButton(rig, at(BACK), BACK, () => { wallEntry = null; frame = 0; redraw() })
  const marketButton = worldButton(rig, at(MARKET), MARKET, () => { if (wallEntry?.marketplaceUrl) deps.openUrl(wallEntry.marketplaceUrl) })
  backButton.set('Back to your design', 'on')
  marketButton.set('See it on the Marketplace')
  fineButton.set('Looks fine')
  clipButton.set('I see clipping')

  // A drag across the plane spins it
  let dragging = false
  let dragPx = 0
  let dragFrom = 0
  let lastYaw: number | null = null
  pointerEventsSystem.onPointerDown({ entity: plane, opts: { button: InputAction.IA_POINTER, hoverText: 'Drag to spin', maxDistance: 12 } }, () => {
    takeOver()
    dragging = true
    dragPx = 0
    dragFrom = frame
    lastYaw = null
  })

  engine.addSystem((dt) => {
    if (holding !== 0) {
      if (!inputSystem.isPressed(InputAction.IA_POINTER)) holding = 0
      held += dt
      while (holding !== 0 && held >= 1 / HOLD_FPS) { held -= 1 / HOLD_FPS; step(holding) }
    }
    if (dragging) {
      if (!inputSystem.isPressed(InputAction.IA_POINTER)) { dragging = false; return }
      const delta = PrimaryPointerInfo.getOrNull(engine.RootEntity)?.screenDelta?.x
      if (delta !== undefined && delta !== 0) dragPx += delta
      else {
        // Pointer locked: the camera turns instead, about 4 px per degree
        const yaw = Quaternion.toEulerAngles(Transform.get(engine.CameraEntity).rotation).y
        if (lastYaw !== null) dragPx += (((yaw - lastYaw + 540) % 360) - 180) * 4
        lastYaw = yaw
      }
      const n = urls.length
      const next = frameIndexAfterDrag(dragFrom, n, dragPx)
      if (next !== frame) { frame = next; showFrame() }
    }
  })

  /** The emote view on the plane, when it is one that plays by itself (not a wall entry's spin). */
  function animating(): { stride: number; interval: number } | null {
    const c = wallEntry ? null : current()
    if (!c || !playsItself(c.key) || urls.length < 2) return null
    return playback(state?.detail?.set.views[c.key]?.fps)
  }

  const viewFps = () => { const c = current(); return c ? state?.detail?.set.views[c.key]?.fps ?? null : null }
  /** The emote's sound for the view on the plane, whether or not it is playing. */
  const viewSound = () => (wallEntry ? null : emoteSound(state?.detail ?? null, picked))

  /** Play the sound while the emote plays (from where the frames are), stop it when they stop; back to its start on a loop. */
  function updateSound(looped: boolean) {
    const want = soundOn && !paused && !dragging && holding === 0 && animating() ? viewSound() : null
    if (want !== heard) {
      if (want) AudioSource.createOrReplace(audio, { audioClipUrl: want, playing: true, loop: true, global: true, volume: 1, currentTime: soundTime(frame, viewFps()) })
      else if (heard) AudioSource.getMutable(audio).playing = false
      heard = want
    } else if (want && looped) {
      const a = AudioSource.getMutable(audio)
      a.currentTime = a.currentTime === 0 ? 0.001 : 0 // a changed value, so the explorer seeks again
      a.playing = true
    }
  }

  // An emote view plays at the render's own speed, a frame (or every few) at a time
  engine.addSystem((dt) => {
    const play = paused || dragging || holding !== 0 ? null : animating()
    if (!play) { playClock = 0; updateSound(false); return }
    playClock += dt
    if (playClock < play.interval) return updateSound(false)
    playClock = Math.min(playClock - play.interval, play.interval) // a slow frame doesn't make it race to catch up
    const before = frame
    frame = (frame + play.stride) % urls.length
    showFrame()
    updateSound(frame < before)
  })

  let prefetchClock = 0
  engine.addSystem((dt) => {
    prefetchClock += dt
    if (prefetchClock < 0.25 || urls.length < 2) return
    prefetchClock = 0
    // Playing: the frames coming up next; otherwise the ones either side, for a spin
    const play = paused ? null : animating()
    const next = play ? playAhead(frame, urls.length, play.stride, PREFETCH_SLOTS) : cache.take(frame, urls.length, PREFETCH_SLOTS)
    next.forEach((i, slot) => texture(prefetch[slot], frameSrc(urls[i]), 1))
  })

  function texture(e: Entity, src: string | null, brightness: number) {
    const tex = src ? Material.Texture.Common({ src }) : undefined
    Material.setPbrMaterial(e, {
      texture: tex, emissiveTexture: tex,
      albedoColor: src ? Color4.create(brightness, brightness, brightness, 1) : Color4.create(0.5, 0.84, 0.76, 0.35),
      emissiveColor: src ? Color3.create(brightness, brightness, brightness) : Color3.fromHexString('#7fd6c2'),
      emissiveIntensity: src ? 1 : 1.2,
      roughness: 1, metallic: 0, specularIntensity: 0,
      transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
    })
  }

  let dim = false
  function showFrame() {
    const src = urls.length ? frameSrc(urls[Math.min(frame, urls.length - 1)]) : null
    const key = `${src}|${dim}`
    if (key === shownSrc) return
    shownSrc = key
    cache.markShown(frame)
    texture(plane, src, dim ? 0.35 : 1)
  }

  function drawWallEntry(e: WallEntry) {
    pieceButtons.forEach((b) => b.show(false))
    viewButtons.forEach((b) => b.show(false))
    fineButton.show(false)
    clipButton.show(false)
    playButton.show(false)
    soundButton.show(false)
    finalize.hide()
    if (e.frames.join('|') !== urls.join('|')) {
      urls = e.frames
      cache.reset(`wall/${e.designId}/${urls[0] ?? ''}`)
      prefetch.forEach((p) => Material.deleteFrom(p))
      if (wallShownId !== e.designId || frame >= urls.length) frame = 0
    }
    wallShownId = e.designId
    left.show(urls.length > 1)
    right.show(urls.length > 1)
    spinHint(urls.length > 1)
    backButton.show(true)
    marketButton.show(!!e.marketplaceUrl)
    dim = false
    showFrame()
    TextShape.getMutable(status).text = wallLabel(e)
  }

  function redraw() {
    if (wallEntry) return drawWallEntry(wallEntry)
    wallShownId = null
    backButton.show(false)
    marketButton.show(false)
    const detail = state?.detail ?? null
    const pieces = detail?.pieces ?? []
    if (!pieces.some((p) => p.category === category)) { category = pieces[0]?.category ?? null; picked = null }
    const list = choices()
    if (!list.some((c) => c.key === picked)) picked = list[defaultIndex(detail, list)]?.key ?? null
    const c = current()

    pieceButtons.forEach((b, i) => {
      const p = pieces[i]
      b.show(!!p && pieces.length > 1)
      if (p) b.set(p.name || p.category.replace(/_/g, ' '), p.category === category ? 'on' : 'idle')
    })
    viewButtons.forEach((b, i) => {
      const v = list[i]
      b.show(!!v)
      if (v) b.set(v.label, v.key === picked ? 'on' : 'idle')
    })

    const building = state?.view.stage === 'building'
    const lines: string[] = []
    let next: string[] = urls
    if (detail && c) {
      const s = viewStatus(detail, c, category ?? '')
      const key = busy.has(c.key) || !ctl().requests ? null : asks.next(detail, c, category ?? '', { building, retry: retry === c.key, haveUrls: setUrls, now: Date.now() })
      if (retry === c.key) retry = null
      if (key) void ask(c, key)
      if (s.state === 'ready') next = s.urls
      else if (s.state === 'fetch_urls' && setUrls?.id === s.id) next = setUrls.urls
      if (ctl().requests && (s.state === 'rendering' || busy.has(c.key))) lines.push(RENDERING)
      else if (ctl().requests && s.state === 'failed') lines.push(FAILED)
      if (s.state !== 'ready' && s.state !== 'fetch_urls' && !building) next = []
    } else next = []
    if (note) lines.push(note)

    const spun = c ? next.slice(0, spinFrameCount(c.key, next.length)) : next
    if (spun.join('|') !== urls.join('|')) { // render URLs are stable within the hour, so a re-read changes nothing
      urls = spun
      cache.reset(`${designId()}/${category}/${picked}/${urls[0] ?? ''}`)
      prefetch.forEach((e) => Material.deleteFrom(e)) // the last view's frames don't hold textures
      if (frame >= urls.length) frame = 0
    }
    left.show(urls.length > 1)
    right.show(urls.length > 1)
    const plays = !!animating()
    playButton.show(plays)
    if (plays) playButton.set(paused ? 'Play' : 'Pause', paused ? 'idle' : 'on')
    const hasSound = plays && !!viewSound()
    soundButton.show(hasSound)
    if (hasSound) soundButton.set(soundOn ? 'Sound on' : 'Muted', soundOn ? 'on' : 'idle')

    const ui = checks()
    fineButton.show(!!ui && !ui.fixing && ctl().clipping)
    clipButton.show(!!ui && !ui.fixing && ctl().clipping)
    if (ui) {
      fineButton.set('Looks fine', ui.fineDisabled ? 'off' : ui.state === 'fine' ? 'on' : 'idle')
      clipButton.set('I see clipping', ui.clipDisabled ? 'off' : ui.state === 'clipping' ? 'on' : 'idle')
      if (!building && ctl().clipping) lines.push(...ui.lines)
    }
    finalize.draw()
    dim = building
    showFrame()
    const statusText = lines.join('\n')
    if (TextShape.get(status).text !== statusText) {
      TextShape.getMutable(status).text = statusText
      const { width, height } = plateSize(statusText, 0.5, 1.5)
      Transform.getMutable(plate).scale = Vector3.create(width, height, 1)
    }
    const centreText = building && urls.length === 0 ? BUILDING : ''
    if (TextShape.get(centre).text !== centreText) TextShape.getMutable(centre).text = centreText
    spinHint(urls.length > 1, plays)
  }

  // "Drag to spin" only when there are frames to spin
  let hinted = true
  let hintText = 'Drag to spin'
  function spinHint(on: boolean, scrub = false) {
    const text = !on ? '' : scrub ? 'Drag to scrub' : 'Drag to spin'
    if (on === hinted && text === hintText) return
    hinted = on
    hintText = text
    const pe = PointerEvents.getMutableOrNull(plane)
    const info = pe?.pointerEvents[0]?.eventInfo
    if (info) { info.hoverText = text; info.showFeedback = on }
  }

  return {
    /** Show a wall entry's 12 frames on the plane (null puts the visitor's own design back). */
    showWallEntry(e: WallEntry | null) {
      wallEntry = e
      wallAt = { designId: designId(), stage: state?.view.stage ?? '' }
      redraw()
    },
    /** After a wall refetch: swap the shown entry's expired URLs for fresh ones, or go back if it left the wall. */
    refreshWallEntry(entries: WallEntry[]) {
      if (!wallEntry) return
      wallEntry = freshWallEntry(wallEntry, entries)
      redraw()
    },
    update(s: LoopState) {
      state = s
      if (wallEntry && wallTakeoverEnds(wallAt, { designId: designId(), stage: s.view.stage })) wallEntry = null
      asks.polled()
      finalize.update(s)
      redraw()
    },
  }
}

/** The view a design opens on: On avatar for a wearable (as the website), the first one otherwise. */
function defaultIndex(detail: DesignDetail | null, list: ViewChoice[]): number {
  return detail?.design.kind === 'wearable' && list.length > 1 ? 1 : 0
}
