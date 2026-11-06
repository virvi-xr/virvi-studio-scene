import { dashboardOriginFor } from './lib/urls'

export interface SceneConfig {
  apiUrl: string
  webOrigin: string
}

const DEFAULT_API_URL = 'https://virvi.io'

/** Pure parse of getSceneInformation's result: the `virvi` block of scene.json, with defaults. */
export function readConfig(info: { metadata?: string } | null): SceneConfig {
  let apiUrl = DEFAULT_API_URL
  try {
    const candidate = JSON.parse(info?.metadata || '{}')?.virvi?.apiUrl
    if (typeof candidate === 'string' && candidate.trim()) apiUrl = candidate.trim().replace(/\/+$/, '') || DEFAULT_API_URL
  } catch {
    // malformed metadata: keep the default
  }
  return { apiUrl, webOrigin: dashboardOriginFor(apiUrl) ?? DEFAULT_API_URL }
}
