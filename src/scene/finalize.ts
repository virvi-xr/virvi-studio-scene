// Finalize, Download on Virvi and the wall toggle: three world buttons beside the hologram. Payment happens on the
// website through a one-time link; this opens it, watches for the payment to land, and hands over. Logic lives in
// studio/checkout.ts; this only wires.
import type { Entity } from '@dcl/sdk/ecs'
import type { StudioClient } from '../api/client'
import { CHECKOUT_FAILED_LINE, CheckoutWatch, checkoutNext, hasReadyPackage, priceLabel, showFinalize, WALL_NOT_FINALIZED, wallToggle } from '../studio/checkout'
import { actionRefusal, holoControls } from '../studio/roles'
import type { LoopState, StudioLoop } from '../studio/loop'
import { isFinalized, revisionKeyOf } from '../studio/state'
import { worldButton } from './buttons'
import { DOWNLOAD, FINALIZE, WALL_TOGGLE, type Rect } from './holo-layout'

export type FinalizeDeps = {
  client: Pick<StudioClient, 'finalizeQuote' | 'finalizeRenders' | 'checkoutUrl' | 'setWall'>
  loop: () => Pick<StudioLoop, 'setCheckoutOpen' | 'refresh'> | null
  webOrigin: string
  openUrl(url: string): void
  say(text: string): void
  now(): number
  redraw(): void
  /** The visitor's wall opt-in changed: the public wall should be read again. */
  onWallChange?(): void
}

export function createFinalize(rig: Entity, deps: FinalizeDeps) {
  const at = (r: Rect) => ({ x: r.x, y: r.y, z: -0.02 })
  const watch = new CheckoutWatch()
  let state: LoopState | null = null
  let label: string | null = null // the Finalize button's price, for `quoteKey`
  let quoteKey: string | null = null
  let linking = false
  let walling = false
  let watching = false

  const id = () => state?.detail?.design.id ?? null

  async function finalize() {
    const designId = id()
    if (!designId || linking || !label) return
    linking = true
    try {
      try { await deps.client.finalizeRenders(designId) } catch { /* the checkout page still works */ }
      const url = await deps.client.checkoutUrl(checkoutNext(designId, null))
      if (!url) return deps.say(CHECKOUT_FAILED_LINE)
      deps.openUrl(url)
      watch.open(designId, deps.now(), state?.detail ?? null)
      watching = true
      deps.loop()?.setCheckoutOpen(true)
    } catch {
      deps.say(CHECKOUT_FAILED_LINE)
    } finally {
      linking = false
    }
  }

  async function toggleWall() {
    const detail = state?.detail
    const designId = id()
    if (!detail || !designId || walling) return
    walling = true
    try {
      const r = await deps.client.setWall(designId, { shown: !detail.wall.shown })
      if (!r.ok) deps.say(r.body.code === 'not_finalized' ? WALL_NOT_FINALIZED : actionRefusal(r.body, new Date()).text)
      deps.loop()?.refresh()
      if (r.ok) deps.onWallChange?.()
    } catch {
      deps.say(actionRefusal({}, new Date()).text)
    } finally {
      walling = false
      deps.redraw()
    }
  }

  const finalizeButton = worldButton(rig, at(FINALIZE), FINALIZE, () => void finalize())
  const downloadButton = worldButton(rig, at(DOWNLOAD), DOWNLOAD, () => {
    const designId = id()
    if (designId) deps.openUrl(`${deps.webOrigin}/studio/${encodeURIComponent(designId)}`)
  })
  const wallButton = worldButton(rig, at(WALL_TOGGLE), WALL_TOGGLE, () => void toggleWall())
  downloadButton.set('Download on Virvi', 'on')

  async function fetchQuote(designId: string, key: string) {
    quoteKey = key
    let next: string | null = null
    let failed = false
    try {
      const r = await deps.client.finalizeQuote(designId)
      if (r.ok) next = priceLabel(r.body)
      else failed = true
    } catch { failed = true }
    if (quoteKey !== key) return
    if (failed) quoteKey = null // the next poll asks again
    label = next
    deps.redraw()
  }

  return {
    update(s: LoopState) {
      state = s
      const detail = s.detail
      if (watching) {
        const settled = !!detail && detail.design.id === watch.designId && watch.settled(detail)
        if (settled || !watch.isOpen(deps.now()) || s.activeDesignId !== watch.designId) {
          watching = false
          watch.close()
          deps.loop()?.setCheckoutOpen(false)
          if (settled) { quoteKey = null; label = null }
        }
      }
      const designId = detail?.design.id ?? null
      const revKey = detail ? revisionKeyOf(detail) : null
      const key = designId && revKey ? `${designId}|${revKey}` : null
      if (key === null) { quoteKey = null; label = null }
      else if (key !== quoteKey && !isFinalized(detail!) && holoControls(detail!.role).finalize) void fetchQuote(designId!, key)
    },
    /** A wall entry has the hologram: none of the visitor's own buttons apply. */
    hide() {
      finalizeButton.show(false)
      downloadButton.show(false)
      wallButton.show(false)
    },
    /** After the hologram's own redraw: show what applies. */
    draw() {
      const detail = state?.detail ?? null
      const ctl = holoControls(detail?.role ?? null)
      const canFinalize = ctl.finalize && showFinalize(detail, label)
      finalizeButton.show(canFinalize)
      if (canFinalize) finalizeButton.set(linking ? 'Opening checkout…' : `Finalize ${label}`, linking ? 'off' : 'on')
      const wall = detail && ctl.wall ? wallToggle(detail) : null
      downloadButton.show(!!detail && hasReadyPackage(detail))
      wallButton.show(!!wall)
      if (wall) wallButton.set(wall.on ? `${wall.label}: on` : wall.label, !wall.toggle ? 'off' : wall.on ? 'on' : 'idle')
    },
  }
}
