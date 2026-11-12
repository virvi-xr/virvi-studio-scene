// @ts-ignore provided by the Decentraland runtime
import { getSceneInformation } from '~system/Runtime'
// @ts-ignore provided by the Decentraland runtime
import { signedFetch } from '~system/SignedFetch'
// @ts-ignore provided by the Decentraland runtime
import { openExternalUrl } from '~system/RestrictedActions'
import { engine } from '@dcl/sdk/ecs'
import { getPlayer } from '@dcl/sdk/players'
import { readConfig, type SceneConfig } from './config'
import { StudioClient, type Fetcher } from './api/client'
import { buildLayout } from './scene/layout'
import { trackPlayers, playersHere, meWallet } from './scene/players'
import { InviteNotices } from './studio/people'
import { LOST_LINE, updateLines } from './studio/roles'
import { createVirvi } from './scene/virvi'
import { setFacing } from './scene/root'
import { createWall } from './scene/wall'
import { createHologram } from './scene/hologram'
import { Director } from './studio/director'
import { startStudioLoop, type StudioLoop } from './studio/loop'
import { CHECKOUT_FAILED_LINE, TopUpWatch, topupNext } from './studio/checkout'
import { mountPanel, openPanel, setPanelFace, updatePanel } from './ui/panel'

/** Signed fetch for the scene: keeps the real status (a non-2xx is not turned into a 200). */
export const signed: Fetcher = async (url, init) => {
  const r = await signedFetch({ url, init: { method: init.method, headers: init.headers ?? {}, body: init.body } })
  return { status: r.status, json: async () => JSON.parse(r.body) }
}

/** Plain fetch for everything else. */
export const plain: Fetcher = async (url, init) => {
  const r = await fetch(url, init)
  return { status: r.status, json: () => r.json() }
}

const openUrl = (url: string) => {
  try {
    void openExternalUrl({ url })
  } catch {
    // not available outside the Decentraland runtime
  }
}

// The SDK bundle wrapper calls the exported main(); do not call it again here.
export async function main() {
  const layout = buildLayout()
  let config: SceneConfig = readConfig(null)
  try {
    const info = await getSceneInformation({})
    config = readConfig({ metadata: info?.metadataJson })
    setFacing(config.facing)
  } catch {
    console.error('Virvi Design Studio: no scene information, using the defaults')
  }

  const client = new StudioClient(config.apiUrl, { signed, plain, now: () => Date.now(), displayName: () => getPlayer()?.name ?? '', webOrigin: config.webOrigin })
  const director = new Director()
  const virvi = createVirvi(layout.virvi, openPanel)
  let loop: StudioLoop | null = null
  const topWatch = new TopUpWatch()
  let wall: ReturnType<typeof createWall> | null = null
  const hologram = createHologram(layout.hologram, { client, webOrigin: config.webOrigin, refresh: () => loop?.refresh(), openUrl, loop: () => loop, say: virvi.say, onWallChange: () => wall?.refresh() })
  wall = createWall(layout.wallFrames, { client, showEntry: (e) => hologram.showWallEntry(e), refreshShown: (es) => hologram.refreshWallEntry(es), now: () => Date.now() })

  trackPlayers()
  const notices = new InviteNotices()
  loop = startStudioLoop(client, (state) => {
    const d = director.update(state, Date.now())
    // A collaboration line (lost access, new invites) replaces this update's stage line and holds the speech
    const line = updateLines(state.lost, notices.take(state.invites))
    virvi.apply(line ? { ...d, say: null } : d)
    if (line) virvi.say(line, { hold: true })
    hologram.update(state)
    if (topWatch.active && topWatch.check(state.usage, Date.now()) === 'done') { topWatch.close(); loop?.watchUsage(false) }
    updatePanel(state, d.mood.line, state.lost ? LOST_LINE : null)
    setPanelFace(d.mood.face)
  }, { now: () => Date.now(), onTick: (fn) => engine.addSystem(() => fn()) })

  let toppingUp = false
  const topUp = async () => {
    if (toppingUp) return
    toppingUp = true
    try {
      const url = await client.checkoutUrl(topupNext(1))
      if (!url) return virvi.say(CHECKOUT_FAILED_LINE)
      openUrl(url)
      topWatch.open(Date.now(), loop?.state().usage ?? null)
      loop?.watchUsage(true)
    } catch {
      virvi.say(CHECKOUT_FAILED_LINE)
    } finally {
      toppingUp = false
    }
  }
  mountPanel({ client, loop, webOrigin: config.webOrigin, openUrl, players: playersHere, meWallet, onTopUp: () => void topUp() })
}
