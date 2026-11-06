// @ts-ignore provided by the Decentraland runtime
import { getSceneInformation } from '~system/Runtime'
// @ts-ignore provided by the Decentraland runtime
import { signedFetch } from '~system/SignedFetch'
import { readConfig } from './config'
import type { Fetcher } from './api/client'
import { buildLayout } from './scene/layout'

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

// The SDK bundle wrapper calls the exported main(); do not call it again here.
export async function main() {
  buildLayout()
  try {
    const info = await getSceneInformation({})
    const config = readConfig({ metadata: info?.metadataJson })
    console.log('Virvi Design Studio: API', config.apiUrl)
  } catch (err) {
    console.error('Virvi Design Studio failed to start:', err)
  }
}
