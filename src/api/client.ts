import { handoffUrlFor } from '../lib/urls'
import type { DesignDetail, MyInvite, People, Role, FinalizeQuote, PublicDesign, StudioKind, Usage, WallEntry, WallState } from './types'

export type Fetcher = (
  url: string,
  init: { method: string; headers?: Record<string, string>; body?: string },
) => Promise<{ status: number; json(): Promise<any> }>

export type SignInResult = 'studio' | 'guest' | 'not_studio' | 'unavailable'

export type ApiResult<T> =
  | { ok: true; status: number; body: T }
  | { ok: false; status: number; body: { code?: string; error?: string; resetsAt?: string; categories?: string[]; emote?: string } }

export interface StudioClientDeps {
  signed: Fetcher
  plain: Fetcher
  now: () => number
  displayName: () => string
  /** The website, when set explicitly (scene.json virvi.webOrigin); otherwise derived from the API URL. */
  webOrigin?: string
}

const RENEW_AFTER_MS = 10 * 60_000
const NOT_SIGNED_IN: ApiResult<never> = { ok: false, status: 0, body: { code: 'not_signed_in' } }

export class StudioClient {
  private token: string | null = null
  private signedInAt = 0
  private who: { id: string; displayName: string } | null = null
  private signing: Promise<SignInResult> | null = null

  constructor(private apiUrl: string, private deps: StudioClientDeps) {}

  /** Sign in as the visitor through a signed fetch; only a studio result keeps a token. */
  signIn(): Promise<SignInResult> {
    if (!this.signing) {
      this.signing = this.doSignIn().finally(() => { this.signing = null })
    }
    return this.signing
  }

  private async doSignIn(): Promise<SignInResult> {
    let data: any
    try {
      const r = await this.deps.signed(`${this.apiUrl}/api/auth/platform`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ user: { displayName: this.deps.displayName() } }),
      })
      if (r.status < 200 || r.status >= 300) return 'unavailable'
      data = await r.json()
    } catch {
      return 'unavailable' // keeps whatever token we have
    }
    // A truncated or unparseable 2xx body says nothing about the visitor: keep the token, like a network failure
    if (!data || typeof data !== 'object') return 'unavailable'
    if (data.verified !== true) { this.clear(); return 'guest' }
    if (data.studio !== true || typeof data.accessToken !== 'string') { this.clear(); return 'not_studio' }
    this.token = data.accessToken
    const u = data.user
    this.who = u && typeof u.id === 'string' && u.id
      ? { id: u.id, displayName: typeof u.displayName === 'string' && u.displayName ? u.displayName : this.deps.displayName() }
      : null
    this.signedInAt = this.deps.now()
    return 'studio'
  }

  private clear(): void { this.token = null; this.who = null }

  /** The visitor's own user id and name, from the last studio sign-in. Cleared with the token. */
  me(): { id: string; displayName: string } | null { return this.who }

  /** A studio pass is held. A re-sign that comes back guest or not_studio clears it; the loop then signs in again. */
  hasToken(): boolean { return this.token !== null }

  /** Re-sign when the pass is 10 minutes old. A failure keeps the current token until it 401s. */
  async renewIfDue(): Promise<void> {
    if (!this.token || this.deps.now() - this.signedInAt < RENEW_AFTER_MS) return
    await this.signIn()
  }

  get<T>(path: string): Promise<ApiResult<T>> { return this.request<T>('GET', path) }
  post<T>(path: string, body?: unknown): Promise<ApiResult<T>> { return this.request<T>('POST', path, body ?? {}) }
  delete<T>(path: string): Promise<ApiResult<T>> { return this.request<T>('DELETE', path) }
  put<T>(path: string, body: unknown): Promise<ApiResult<T>> { return this.request<T>('PUT', path, body) }
  patch<T>(path: string, body: unknown): Promise<ApiResult<T>> { return this.request<T>('PATCH', path, body) }

  private async request<T>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
    const used = this.token
    if (!used) return NOT_SIGNED_IN
    const first = await this.send<T>(method, path, used, body)
    if (first.status !== 401) return first
    // The pass is gone. If another request already renewed it, just retry; otherwise re-sign (shared) once.
    if (this.token === used) await this.signIn()
    // No new token (re-sign failed or came back non-studio): the 401 stands, no retry with the rejected one.
    if (!this.token || this.token === used) return first
    return this.send<T>(method, path, this.token, body)
  }

  private async send<T>(method: string, path: string, token: string, body?: unknown): Promise<ApiResult<T>> {
    const headers: Record<string, string> = { authorization: `Bearer ${token}` }
    if (body !== undefined) headers['content-type'] = 'application/json'
    return this.call<T>(this.deps.plain, method, path, headers, body)
  }

  private async call<T>(fetcher: Fetcher, method: string, path: string, headers: Record<string, string>, body?: unknown): Promise<ApiResult<T>> {
    try {
      const r = await fetcher(`${this.apiUrl}${path}`, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      })
      const data = await readBody(r)
      return r.status >= 200 && r.status < 300 ? { ok: true, status: r.status, body: data as T } : { ok: false, status: r.status, body: data }
    } catch {
      return { ok: false, status: 0, body: { code: 'network' } }
    }
  }

  /** A hand-off link that opens the website signed in, landing on `next`. Null on any failure. */
  async checkoutUrl(next: string): Promise<string | null> {
    const r = await this.post<{ code?: string }>('/api/auth/handoff', {})
    if (!r.ok || typeof r.body.code !== 'string' || !r.body.code) return null
    return handoffUrlFor(this.apiUrl, r.body.code, next, this.deps.webOrigin)
  }

  usage() { return this.get<Usage>('/api/studio/usage') }
  designs() { return this.get<PublicDesign[]>('/api/studio/designs') }
  design(id: string) { return this.get<DesignDetail>(`/api/studio/designs/${enc(id)}`) }
  createDesign(kind: StudioKind, name?: string) {
    return this.post<PublicDesign>('/api/studio/designs', { kind, agent: 'codex', ...(name ? { name } : {}) })
  }
  renameDesign(id: string, name: string) { return this.patch<PublicDesign>(`/api/studio/designs/${enc(id)}`, { name: name.trim() }) }
  /** The owner archives a design: it leaves the open list (and comes back from the website's Archived tab). */
  archiveDesign(id: string) { return this.patch<PublicDesign>(`/api/studio/designs/${enc(id)}`, { archived: true }) }
  prompt(id: string, body: unknown) { return this.post<any>(`/api/studio/designs/${enc(id)}/prompts`, body) }
  renders(id: string, body: unknown) { return this.post<any>(`/api/studio/designs/${enc(id)}/renders`, body) }
  setRenders(id: string, body: unknown) { return this.post<any>(`/api/studio/designs/${enc(id)}/set-renders`, body) }
  emoteCheck(id: string, body: unknown) { return this.post<any>(`/api/studio/designs/${enc(id)}/emote-checks`, body) }
  clipping(id: string, body: unknown) { return this.post<any>(`/api/studio/designs/${enc(id)}/clipping`, body) }
  finalizeQuote(id: string) { return this.get<FinalizeQuote>(`/api/studio/designs/${enc(id)}/finalize`) }
  finalizeRenders(id: string) { return this.post<any>(`/api/studio/designs/${enc(id)}/finalize-renders`) }
  setWall(id: string, body: { shown: boolean; marketplaceUrl?: string | null }) {
    return this.put<WallState>(`/api/studio/designs/${enc(id)}/wall`, body)
  }
  people(id: string) { return this.get<People>(`/api/studio/designs/${enc(id)}/people`) }
  inviteWallet(id: string, wallet: string, role: Exclude<Role, 'owner'>) {
    return this.post<{ invite: { id: string; email: string | null; wallet: string | null; role: Role; expiresAt: string; link: string } }>(
      `/api/studio/designs/${enc(id)}/invites`, { wallet: wallet.toLowerCase(), role })
  }
  myInvites() { return this.get<MyInvite[]>('/api/studio/invites') }
  acceptInvite(inviteId: string) { return this.post<{ designId: string; role: Role }>(`/api/studio/invites/${enc(inviteId)}/accept`) }
  declineInvite(inviteId: string) { return this.post<unknown>(`/api/studio/invites/${enc(inviteId)}/decline`) }
  leave(id: string): Promise<ApiResult<unknown>> {
    if (!this.who) return Promise.resolve(NOT_SIGNED_IN)
    return this.delete<unknown>(`/api/studio/designs/${enc(id)}/members/${enc(this.who.id)}`)
  }
  /** The public wall: no pass, no sign-in needed. */
  wall(limit: number, offset: number) {
    return this.call<{ entries: WallEntry[] }>(this.deps.plain, 'GET', `/api/studio/wall?limit=${whole(limit, 12)}&offset=${whole(offset, 0)}`, {})
  }
}

const enc = encodeURIComponent

async function readBody(r: { json(): Promise<any> }): Promise<any> {
  try {
    const v = await r.json()
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

/** A non-negative integer, or the fallback for NaN, negatives and non-numbers. */
function whole(n: number, fallback: number): number {
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback
}
