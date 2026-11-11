import { describe, it, expect, vi, afterEach } from 'vitest'
import { StudioClient, type Fetcher } from '../src/api/client'

type Call = { url: string; init: { method: string; headers?: Record<string, string>; body?: string } }
const res = (status: number, body?: unknown) => ({ status, json: async () => { if (body === undefined) throw new Error('no body'); return body } })
const STUDIO = { studio: true, verified: true, accessToken: 'tok-1', user: { id: 'u' } }

function setup(opts: { signed?: (n: number) => any; plain?: (c: Call, n: number) => any } = {}) {
  const signedCalls: Call[] = []
  const plainCalls: Call[] = []
  let t = 0
  const signed: Fetcher = async (url, init) => {
    signedCalls.push({ url, init })
    const r = (opts.signed ?? ((n) => res(200, { ...STUDIO, accessToken: `tok-${n}` })))(signedCalls.length)
    if (r instanceof Error) throw r
    return r
  }
  const plain: Fetcher = async (url, init) => {
    const c = { url, init }
    plainCalls.push(c)
    const r = (opts.plain ?? (() => res(200, { fine: true })))(c, plainCalls.length)
    if (r instanceof Error) throw r
    return r
  }
  const client = new StudioClient('https://api.virvi.io', { signed, plain, now: () => t, displayName: () => 'Zed' })
  return { client, signedCalls, plainCalls, advance: (ms: number) => { t += ms } }
}

afterEach(() => vi.restoreAllMocks())

describe('signIn', () => {
  it('posts the display name through signed and stores a studio token', async () => {
    const { client, signedCalls, plainCalls } = setup()
    expect(await client.signIn()).toBe('studio')
    expect(signedCalls[0].url).toBe('https://api.virvi.io/api/auth/platform')
    expect(signedCalls[0].init.method).toBe('POST')
    expect(signedCalls[0].init.headers?.['content-type']).toBe('application/json')
    expect(JSON.parse(signedCalls[0].init.body!)).toEqual({ user: { displayName: 'Zed' } })
    await client.get('/api/studio/usage')
    expect(plainCalls[0].init.headers?.authorization ?? plainCalls[0].init.headers?.Authorization).toBe('Bearer tok-1')
  })
  it('guest and not_studio store no token', async () => {
    for (const [body, want] of [[{ verified: false, accessToken: 'g' }, 'guest'], [{ verified: true, accessToken: 'n' }, 'not_studio']] as const) {
      const { client, plainCalls } = setup({ signed: () => res(200, body) })
      expect(await client.signIn()).toBe(want)
      expect(await client.get('/x')).toEqual({ ok: false, status: 0, body: { code: 'not_signed_in' } })
      expect(plainCalls).toHaveLength(0)
    }
  })
  it('a thrown fetch or a non-2xx is unavailable, never not_studio', async () => {
    expect(await setup({ signed: () => new Error('boom') }).client.signIn()).toBe('unavailable')
    expect(await setup({ signed: () => res(503, { verified: true, accessToken: 'x' }) }).client.signIn()).toBe('unavailable')
    expect(await setup({ signed: () => res(200, { verified: true, accessToken: 'x' }) }).client.signIn()).toBe('not_studio')
  })
})

describe('signIn with a broken body', () => {
  it('an unparseable or non-object 2xx body is unavailable, and keeps the token', async () => {
    for (const broken of [{ status: 200, json: async () => { throw new SyntaxError('Unexpected end of JSON input') } }, res(200, 'oops'), res(200, null)]) {
      const { client, plainCalls } = setup({ signed: (n) => (n === 1 ? res(200, STUDIO) : broken) })
      expect(await client.signIn()).toBe('studio')
      expect(client.hasToken()).toBe(true)
      expect(await client.signIn()).toBe('unavailable')
      expect(client.hasToken()).toBe(true)
      await client.get('/x')
      expect(plainCalls[0].init.headers?.authorization).toBe('Bearer tok-1')
    }
  })
  it('hasToken is false before sign-in and after a guest re-sign', async () => {
    const { client } = setup({ signed: (n) => (n === 1 ? res(200, STUDIO) : res(200, { verified: false })) })
    expect(client.hasToken()).toBe(false)
    await client.signIn()
    expect(client.hasToken()).toBe(true)
    expect(await client.signIn()).toBe('guest')
    expect(client.hasToken()).toBe(false)
  })
})

describe('requests', () => {
  it('no studio calls before sign-in', async () => {
    const { client, plainCalls } = setup()
    for (const r of [await client.get('/a'), await client.post('/a', {}), await client.put('/a', {}), await client.usage()]) {
      expect(r).toEqual({ ok: false, status: 0, body: { code: 'not_signed_in' } })
    }
    expect(plainCalls).toHaveLength(0)
  })
  it('sends JSON bodies, and treats an empty body as {}', async () => {
    const { client, plainCalls } = setup({ plain: () => res(204) })
    await client.signIn()
    const r = await client.post('/api/studio/x', { a: 1 })
    expect(r).toEqual({ ok: true, status: 204, body: {} })
    expect(plainCalls[0].init.method).toBe('POST')
    expect(plainCalls[0].init.headers?.['content-type']).toBe('application/json')
    expect(plainCalls[0].init.body).toBe('{"a":1}')
  })
  it('error results carry the server body', async () => {
    const { client } = setup({ plain: () => res(429, { code: 'out_of_prompts', resetsAt: 'z' }) })
    await client.signIn()
    expect(await client.get('/x')).toEqual({ ok: false, status: 429, body: { code: 'out_of_prompts', resetsAt: 'z' } })
  })
  it('a thrown fetch is a network failure', async () => {
    const { client } = setup({ plain: () => new Error('offline') })
    await client.signIn()
    expect(await client.get('/x')).toEqual({ ok: false, status: 0, body: { code: 'network' } })
  })
})

describe('401 renewal', () => {
  it('re-signs once and retries once', async () => {
    const { client, signedCalls, plainCalls } = setup({ plain: (_c, n) => (n === 1 ? res(401, { code: 'x' }) : res(200, { v: 1 })) })
    await client.signIn()
    const r = await client.get<any>('/x')
    expect(r).toEqual({ ok: true, status: 200, body: { v: 1 } })
    expect(signedCalls).toHaveLength(2)
    expect(plainCalls).toHaveLength(2)
    expect(plainCalls[1].init.headers?.authorization ?? plainCalls[1].init.headers?.Authorization).toBe('Bearer tok-2')
  })
  it('concurrent 401s share one sign-in', async () => {
    const { client, signedCalls } = setup({ plain: (c) => (/tok-1/.test(JSON.stringify(c.init.headers)) ? res(401, {}) : res(200, {})) })
    await client.signIn()
    const [a, b] = await Promise.all([client.get('/a'), client.get('/b')])
    expect(a.ok && b.ok).toBe(true)
    expect(signedCalls).toHaveLength(2)
  })
  it('a second 401 is returned, not looped', async () => {
    const { client, signedCalls, plainCalls } = setup({ plain: () => res(401, { code: 'nope' }) })
    await client.signIn()
    const r = await client.get('/x')
    expect(r).toEqual({ ok: false, status: 401, body: { code: 'nope' } })
    expect(signedCalls).toHaveLength(2)
    expect(plainCalls).toHaveLength(2)
  })
  it('a prompt that 401s twice is POSTed exactly twice', async () => {
    const { client, plainCalls } = setup({ plain: () => res(401, {}) })
    await client.signIn()
    await client.prompt('d1', { text: 'hi' })
    expect(plainCalls.filter((c) => c.url.endsWith('/prompts') && c.init.method === 'POST')).toHaveLength(2)
  })
  it('a failed re-sign returns the 401 without retrying', async () => {
    const { client, plainCalls } = setup({ signed: (n) => (n === 1 ? res(200, STUDIO) : res(503, {})), plain: () => res(401, { code: 'expired' }) })
    await client.signIn()
    expect(await client.get('/x')).toEqual({ ok: false, status: 401, body: { code: 'expired' } })
    expect(plainCalls).toHaveLength(1)
  })
  it('a re-sign that comes back guest clears the token', async () => {
    const { client, plainCalls } = setup({
      signed: (n) => (n === 1 ? res(200, STUDIO) : res(200, { verified: false })),
      plain: () => res(401, {}),
    })
    await client.signIn()
    await client.get('/x')
    expect(plainCalls).toHaveLength(1)
    expect(await client.get('/y')).toEqual({ ok: false, status: 0, body: { code: 'not_signed_in' } })
    expect(plainCalls).toHaveLength(1)
  })
})

describe('renewIfDue', () => {
  it('re-signs at 10 minutes, not at 9', async () => {
    const { client, signedCalls, advance } = setup()
    await client.signIn()
    advance(9 * 60_000)
    await client.renewIfDue()
    expect(signedCalls).toHaveLength(1)
    advance(60_000)
    await client.renewIfDue()
    expect(signedCalls).toHaveLength(2)
    advance(9 * 60_000)
    await client.renewIfDue() // clock restarted at the re-sign
    expect(signedCalls).toHaveLength(2)
  })
  it('keeps the current token when the renewal fails', async () => {
    const { client, plainCalls, advance } = setup({ signed: (n) => (n === 1 ? res(200, STUDIO) : new Error('x')) })
    await client.signIn()
    advance(11 * 60_000)
    await client.renewIfDue()
    await client.get('/x')
    expect(plainCalls).toHaveLength(1)
  })
  it('does nothing when never signed in', async () => {
    const { client, signedCalls } = setup()
    await client.renewIfDue()
    expect(signedCalls).toHaveLength(0)
  })
})

describe('checkoutUrl', () => {
  it('hands off then builds the link', async () => {
    const { client, plainCalls } = setup({ plain: () => res(200, { code: 'abc 1', expiresAt: 'z' }) })
    await client.signIn()
    const url = await client.checkoutUrl('/studio/checkout/?design=abc&categories=hat,mask')
    expect(plainCalls[0].url).toBe('https://api.virvi.io/api/auth/handoff')
    expect(plainCalls[0].init.body).toBe('{}')
    expect(url).toBe('https://virvi.io/auth/handoff/#code=abc%201&next=%2Fstudio%2Fcheckout%2F%3Fdesign%3Dabc%26categories%3Dhat%2Cmask')
  })
  it('uses an explicit web origin when one is configured', async () => {
    const signed = async () => res(200, { accessToken: 't', verified: true, studio: true, user: { id: 'u', displayName: 'Z' } })
    const plain = async () => res(200, { code: 'c' })
    const client = new StudioClient('http://localhost:3010', { signed, plain, now: () => 0, displayName: () => 'Z', webOrigin: 'http://localhost:3002' })
    await client.signIn()
    expect(await client.checkoutUrl('/n')).toBe('http://localhost:3002/auth/handoff/#code=c&next=%2Fn')
  })
  it('null when the hand-off fails or has no code', async () => {
    const a = setup({ plain: () => res(500, {}) })
    await a.client.signIn()
    expect(await a.client.checkoutUrl('/n')).toBeNull()
    const b = setup({ plain: () => res(200, {}) })
    await b.client.signIn()
    expect(await b.client.checkoutUrl('/n')).toBeNull()
    expect(await setup().client.checkoutUrl('/n')).toBeNull()
  })
})

describe('typed helpers', () => {
  it('hit the right routes', async () => {
    const { client, plainCalls } = setup()
    await client.signIn()
    await client.usage(); await client.designs(); await client.design('d'); await client.createDesign('scene', 'N')
    await client.prompt('d', { text: 't' }); await client.renders('d', {}); await client.setRenders('d', {})
    await client.emoteCheck('d', {}); await client.clipping('d', {}); await client.finalizeQuote('d')
    await client.finalizeRenders('d'); await client.setWall('d', { shown: true })
    const seen = plainCalls.map((c) => `${c.init.method} ${c.url.replace('https://api.virvi.io', '')}`)
    expect(seen).toEqual([
      'GET /api/studio/usage', 'GET /api/studio/designs', 'GET /api/studio/designs/d', 'POST /api/studio/designs',
      'POST /api/studio/designs/d/prompts', 'POST /api/studio/designs/d/renders', 'POST /api/studio/designs/d/set-renders',
      'POST /api/studio/designs/d/emote-checks', 'POST /api/studio/designs/d/clipping', 'GET /api/studio/designs/d/finalize',
      'POST /api/studio/designs/d/finalize-renders', 'PUT /api/studio/designs/d/wall',
    ])
    expect(JSON.parse(plainCalls[3].init.body!)).toEqual({ kind: 'scene', agent: 'codex', name: 'N' })
  })
  it('createDesign omits an absent name', async () => {
    const { client, plainCalls } = setup()
    await client.signIn()
    await client.createDesign('emote')
    expect(JSON.parse(plainCalls[0].init.body!)).toEqual({ kind: 'emote', agent: 'codex' })
  })
  it('renameDesign PATCHes the trimmed name to the design', async () => {
    const { client, plainCalls } = setup()
    await client.signIn()
    await client.renameDesign('d/1', '  New name  ')
    expect(plainCalls[0].init.method).toBe('PATCH')
    expect(plainCalls[0].url).toBe('https://api.virvi.io/api/studio/designs/d%2F1')
    expect(JSON.parse(plainCalls[0].init.body!)).toEqual({ name: 'New name' })
  })
  it('renameDesign without a pass is not_signed_in and sends nothing', async () => {
    const { client, plainCalls } = setup()
    const r = await client.renameDesign('d', 'x')
    expect(r).toEqual({ ok: false, status: 0, body: { code: 'not_signed_in' } })
    expect(plainCalls).toHaveLength(0)
  })
  it('archiveDesign PATCHes archived: true to the design', async () => {
    const { client, plainCalls } = setup()
    await client.signIn()
    await client.archiveDesign('d/1')
    expect(plainCalls[0].init.method).toBe('PATCH')
    expect(plainCalls[0].url).toBe('https://api.virvi.io/api/studio/designs/d%2F1')
    expect(JSON.parse(plainCalls[0].init.body!)).toEqual({ archived: true })
  })
  it('archiveDesign without a pass is not_signed_in and sends nothing', async () => {
    const { client, plainCalls } = setup()
    expect(await client.archiveDesign('d')).toEqual({ ok: false, status: 0, body: { code: 'not_signed_in' } })
    expect(plainCalls).toHaveLength(0)
  })
  it('wall coerces limit and offset to safe integers', async () => {
    const { client, plainCalls } = setup()
    await client.wall(NaN, -3)
    await client.wall(7.9, 2.5)
    expect(plainCalls.map((c) => c.url.split('?')[1])).toEqual(['limit=12&offset=0', 'limit=7&offset=2'])
  })
  it('wall is unauthenticated, even when not signed in', async () => {
    const { client, plainCalls } = setup({ plain: () => res(200, { entries: [] }) })
    const r = await client.wall(12, 24)
    expect(r.ok).toBe(true)
    expect(plainCalls[0].url).toBe('https://api.virvi.io/api/studio/wall?limit=12&offset=24')
    expect(JSON.stringify(plainCalls[0].init.headers ?? {}).toLowerCase()).not.toContain('authorization')
  })
})

describe('token hygiene', () => {
  it('never reaches console or a returned value', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m))
    const { client } = setup({ plain: (_c, n) => (n === 1 ? res(401, {}) : res(200, { a: 1 })) })
    const out = [await client.signIn(), await client.get('/x'), await client.checkoutUrl('/n')]
    expect(JSON.stringify(out)).not.toMatch(/tok-/)
    for (const s of spies) expect(s).not.toHaveBeenCalled()
  })
})

describe('collaboration calls', () => {
  const ME = { ...STUDIO, user: { id: 'u-1', displayName: 'Ada', email: 'a@b.c', role: 'user' } }
  async function signedIn(plain?: (c: Call, n: number) => any) {
    const s = setup({ signed: () => res(200, ME), plain })
    await s.client.signIn()
    return s
  }

  it('me() reflects a studio sign-in, and is cleared by a guest or not_studio re-sign', async () => {
    const { client } = setup({ signed: (n) => (n === 1 ? res(200, ME) : n === 2 ? res(200, { verified: false }) : n === 3 ? res(200, ME) : res(200, { verified: true })) })
    expect(client.me()).toBeNull()
    await client.signIn()
    expect(client.me()).toEqual({ id: 'u-1', displayName: 'Ada' })
    await client.signIn()
    expect(client.me()).toBeNull()
    await client.signIn()
    expect(client.me()).not.toBeNull()
    await client.signIn()
    expect(client.me()).toBeNull()
  })
  it('an unavailable re-sign keeps me', async () => {
    const { client } = setup({ signed: (n) => (n === 1 ? res(200, ME) : res(503, {})) })
    await client.signIn()
    await client.signIn()
    expect(client.me()).toEqual({ id: 'u-1', displayName: 'Ada' })
  })
  it('people', async () => {
    const { client, plainCalls } = await signedIn()
    await client.people('d 1')
    expect(plainCalls[0].url).toBe('https://api.virvi.io/api/studio/designs/d%201/people')
    expect(plainCalls[0].init.method).toBe('GET')
  })
  it('inviteWallet posts a lower-cased wallet and the role', async () => {
    const { client, plainCalls } = await signedIn()
    await client.inviteWallet('d1', '0xABCdef', 'viewer')
    expect(plainCalls[0].url).toBe('https://api.virvi.io/api/studio/designs/d1/invites')
    expect(plainCalls[0].init.method).toBe('POST')
    expect(JSON.parse(plainCalls[0].init.body!)).toEqual({ wallet: '0xabcdef', role: 'viewer' })
  })
  it('myInvites, acceptInvite, declineInvite', async () => {
    const { client, plainCalls } = await signedIn()
    await client.myInvites()
    await client.acceptInvite('i1')
    await client.declineInvite('i1')
    expect(plainCalls.map((c) => [c.init.method, c.url])).toEqual([
      ['GET', 'https://api.virvi.io/api/studio/invites'],
      ['POST', 'https://api.virvi.io/api/studio/invites/i1/accept'],
      ['POST', 'https://api.virvi.io/api/studio/invites/i1/decline'],
    ])
  })
  it('leave deletes the visitor’s own membership, using me().id', async () => {
    const { client, plainCalls } = await signedIn((): any => res(204))
    const r = await client.leave('d1')
    expect(plainCalls[0].init.method).toBe('DELETE')
    expect(plainCalls[0].url).toBe('https://api.virvi.io/api/studio/designs/d1/members/u-1')
    expect(plainCalls[0].init.body).toBeUndefined()
    expect(r.ok).toBe(true)
  })
  it('leave without me is not_signed_in and sends nothing', async () => {
    const { client, plainCalls } = setup()
    expect(await client.leave('d1')).toEqual({ ok: false, status: 0, body: { code: 'not_signed_in' } })
    expect(plainCalls).toHaveLength(0)
  })
})
