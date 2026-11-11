// The players in the scene right now, for the People view's Nearby list. Thin: the rules live in studio/people.ts.
import { getPlayer, onEnterScene, onLeaveScene } from '@dcl/sdk/players'
import type { NearbyPlayer } from '../studio/people'

const here = new Map<string, NearbyPlayer>() // wallet (lower-case) -> player

export function trackPlayers() {
  onEnterScene((p) => { here.set(p.userId.toLowerCase(), { userId: p.userId, name: p.name, isGuest: p.isGuest }) })
  onLeaveScene((id) => { here.delete(id.toLowerCase()) })
}

export const playersHere = (): NearbyPlayer[] => [...here.values()]
/** The local player's wallet. */
export const meWallet = (): string | null => getPlayer()?.userId ?? null
