// Parsed by hand: the scene runtime has no global URL

/** The website origin for an API URL, or null when it can't be derived (userinfo, IPv6, garbage). */
export function dashboardOriginFor(apiUrl: string): string | null {
  const m = /^(https?:)\/\/([^/:?#@[\]]+)(?::(\d+))?(?:[/?#]|$)/i.exec(String(apiUrl).trim())
  if (!m) return null
  const protocol = m[1].toLowerCase()
  const hostname = m[2].toLowerCase()
  const isDefaultPort = (protocol === 'https:' && m[3] === '443') || (protocol === 'http:' && m[3] === '80')
  const port = m[3] && !isDefaultPort ? `:${m[3]}` : ''
  if (hostname === 'localhost' || hostname === '127.0.0.1') return 'http://localhost:3000'
  if (hostname.startsWith('api.')) return `${protocol}//${hostname.slice(4)}${port}`
  if (hostname.includes('-api.')) return `${protocol}//${hostname.replace('-api.', '.')}${port}`
  return `${protocol}//${hostname}${port}`
}
