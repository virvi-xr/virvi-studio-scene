import { dashboardOriginFor } from './lib/urls'

export interface SceneConfig {
  apiUrl: string
  webOrigin: string
}

const DEFAULT_API_URL = 'https://virvi.io'

/** Pure parse of getSceneInformation's result: the `virvi` block of scene.json, with defaults. */
export function readConfig(info: { metadata?: string } | null): SceneConfig {
  let apiUrl = DEFAULT_API_URL
  let webOrigin: string | null = null
  try {
    const virvi = JSON.parse(info?.metadata || '{}')?.virvi
    const candidate = virvi?.apiUrl
    if (typeof candidate === 'string' && candidate.trim()) apiUrl = candidate.trim().replace(/\/+$/, '') || DEFAULT_API_URL
    // Optional: where the website is, when it can't be derived from the API URL (a local website on another port)
    const web = virvi?.webOrigin
    if (typeof web === 'string' && /^https?:\/\/[^\s/]+\/*$/i.test(web.trim())) webOrigin = web.trim().replace(/\/+$/, '')
  } catch {
    // malformed metadata: keep the default
  }
  return { apiUrl, webOrigin: webOrigin ?? dashboardOriginFor(apiUrl) ?? DEFAULT_API_URL }
}
