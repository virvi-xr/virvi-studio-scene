import { describe, it, expect } from 'vitest'
import { askKeyFor, checkUi, FIXING_TEXT, fixesLeftText, viewChoices, viewStatus, ViewAsks, SET_URLS_MAX_AGE_MS, WAIT_TO_REPORT, type ViewChoice } from '../src/studio/views'
import type { DesignDetail, Piece, StudioKind, View } from '../src/api/types'

const piece = (category: string, renders: Record<string, View> = {}): Piece => ({
  id: category, category, name: category, renders, finalized: [],
  revision: { number: 1, changeKind: 'x', checker: { pass: true, failures: 0, warnings: 0 }, createdAt: '' },
})
const detail = (kind: StudioKind, pieces: Piece[], views: DesignDetail['set']['views'] = {}): DesignDetail => ({
  design: { id: 'd1', name: 'D', kind } as any, wall: {} as any, pieces, messages: [], activeJob: null,
  set: { revisions: 'r1', views, checks: [], freeFixesLeft: {} }, lastPrompt: null,
})
const keys = (c: ViewChoice[]) => c.map((v) => v.key)
const labels = (c: ViewChoice[]) => c.map((v) => v.label)
const EMOTES = ['idle', 'wave', 'dance', 'clap', 'walk', 'run', 'jump']

describe('viewChoices: a wearable piece', () => {
  const c = viewChoices(detail('wearable', [piece('hat')]), 'hat')
  it('Inspect, On avatar, then the seven emotes', () => {
    expect(labels(c)).toEqual(['Inspect', 'On avatar', 'Idle', 'Wave', 'Dance', 'Clap', 'Walk', 'Run', 'Jump'])
  })
  it('Inspect asks for the orbit, On avatar for the default spin', () => {
    expect(c[0].request).toEqual({ route: 'renders', body: { category: 'hat', bodyShape: 'male', mode: 'orbit' } })
    expect(c[1].request).toEqual({ route: 'renders', body: { category: 'hat', bodyShape: 'male', outfit: 'default', emote: null } })
  })
  it('a single piece plays its emotes as set views too (as the website), each with its clipping check', () => {
    expect(keys(c)).toEqual(['orbit-male', 'spin-male-default', ...EMOTES.map((e) => `walk-male-default-${e}`)])
    expect(c[3].request).toEqual({ route: 'set-renders', body: { bodyShape: 'male', outfit: 'default', emote: 'wave' } })
    expect(c[3].check).toEqual({ emote: 'wave', bodyShape: 'male', outfit: 'default' })
    expect(c[0].check).toBeUndefined()
    expect(c[1].check).toBeUndefined()
  })
})

describe('viewChoices: a wearable design with more than one piece', () => {
  const c = viewChoices(detail('wearable', [piece('hat'), piece('upper_body')]), 'upper_body')
  it('the piece views for the selected piece, the emotes on every piece worn, by set-renders', () => {
    expect(keys(c)).toEqual(['orbit-male', 'spin-male-default', ...EMOTES.map((e) => `walk-male-default-${e}`)])
    expect(c[0].request).toEqual({ route: 'renders', body: { category: 'upper_body', bodyShape: 'male', mode: 'orbit' } })
    expect(c[2].request).toEqual({ route: 'set-renders', body: { bodyShape: 'male', outfit: 'default', emote: 'idle' } })
    expect(c[8].request).toEqual({ route: 'set-renders', body: { bodyShape: 'male', outfit: 'default', emote: 'jump' } })
  })
  it('set views carry their clipping check', () => {
    expect(c[3].check).toEqual({ emote: 'wave', bodyShape: 'male', outfit: 'default' })
    expect(c[0].check).toBeUndefined()
  })
})

describe('viewChoices: an emote design', () => {
  const c = viewChoices(detail('emote', [piece('emote')]), 'emote')
  it('plays its own emote from the front, side and back, then all around: set views, each checkable', () => {
    expect(keys(c)).toEqual(['play-male-default-own-front', 'play-male-default-own-side', 'play-male-default-own-back', 'walk-male-default-own'])
    expect(c.map((v) => v.label)).toEqual(['Front', 'Side', 'Back', 'All around'])
    expect(c[2].request).toEqual({ route: 'set-renders', body: { bodyShape: 'male', outfit: 'default', emote: null, angle: 'back' } })
    expect(c[3].request).toEqual({ route: 'set-renders', body: { bodyShape: 'male', outfit: 'default', emote: null } })
    for (const v of c) expect(v.check).toEqual({ emote: 'own', bodyShape: 'male', outfit: 'default' })
    expect(c.some((v) => v.key.startsWith('orbit') || v.key.startsWith('emote-'))).toBe(false)
  })
})

describe('viewChoices: a scene design', () => {
  it('a building: Inspect and Walk through it', () => {
    const c = viewChoices(detail('scene', [piece('building')]), 'building')
    expect(keys(c)).toEqual(['orbit-scene', 'tour'])
    expect(c[0].request).toEqual({ route: 'renders', body: { category: 'building', mode: 'orbit' } })
    expect(c[1]).toEqual({ key: 'tour', label: 'Walk through it', request: null, walkThrough: true })
  })
  it('furniture: Inspect and Scale', () => {
    const c = viewChoices(detail('scene', [piece('building'), piece('furniture_chair')]), 'furniture_chair')
    expect(keys(c)).toEqual(['orbit-scene', 'scale'])
    expect(labels(c)).toEqual(['Inspect', 'Scale'])
    expect(c[1].request).toEqual({ route: 'renders', body: { category: 'furniture_chair', mode: 'scale' } })
  })
})

describe('viewChoices: nothing to show', () => {
  it('no views for a category the design does not have', () => {
    expect(viewChoices(detail('wearable', [piece('hat')]), 'feet')).toEqual([])
    expect(viewChoices(detail('wearable', []), 'hat')).toEqual([])
  })
})

describe('viewStatus', () => {
  const ready = (urls: string[], over: Partial<View> = {}): View => ({ status: 'ready', frames: urls.length, urls, renderedAt: 't', ...over })
  it('a ready piece view gives its urls; an orbit still filling in is ready too', () => {
    const d = detail('wearable', [piece('hat', { 'spin-male-default': ready(['a', 'b']), 'orbit-male': ready(['o'], { pending: true }) })])
    const [inspect, avatar] = viewChoices(d, 'hat')
    expect(viewStatus(d, avatar, 'hat')).toEqual({ state: 'ready', urls: ['a', 'b'] })
    expect(viewStatus(d, inspect, 'hat')).toEqual({ state: 'ready', urls: ['o'] })
  })
  it('missing, queued and failed piece views', () => {
    const d = detail('wearable', [piece('hat', {
      'spin-male-default': { status: 'queued', frames: 0, urls: [], renderedAt: '' },
      'orbit-male': { status: 'failed', frames: 0, urls: [], renderedAt: '' },
    })])
    const c = viewChoices(d, 'hat')
    expect(viewStatus(d, c[0], 'hat')).toEqual({ state: 'failed' })
    expect(viewStatus(d, c[1], 'hat')).toEqual({ state: 'rendering' })
    expect(viewStatus(d, c[3], 'hat')).toEqual({ state: 'missing' })
  })
  it('a ready view with no urls has to be asked for again', () => {
    const d = detail('wearable', [piece('hat', { 'spin-male-default': ready([]) })])
    expect(viewStatus(d, viewChoices(d, 'hat')[1], 'hat')).toEqual({ state: 'missing' })
  })
  it('set views: their urls come from asking set-renders once ready', () => {
    const d = detail('emote', [piece('emote')], {
      'walk-male-default-own': { status: 'ready', frames: 48, fps: 24, renderedAt: 't' },
    })
    const set = viewChoices(d, 'emote')[3]
    expect(viewStatus(d, set, 'emote')).toEqual({ state: 'fetch_urls', id: 'r1/walk-male-default-own/t' })
    const queued = detail('emote', [piece('emote')], { 'walk-male-default-own': { status: 'queued', frames: 0, fps: null, renderedAt: '' } })
    expect(viewStatus(queued, set, 'emote')).toEqual({ state: 'rendering' })
    expect(viewStatus(detail('emote', [piece('emote')]), set, 'emote')).toEqual({ state: 'missing' })
  })
  it('the walk-through is a link', () => {
    const d = detail('scene', [piece('building')])
    expect(viewStatus(d, viewChoices(d, 'building')[1], 'building')).toEqual({ state: 'link' })
  })
})

describe('askKeyFor', () => {
  it('a set view belongs to the set of revisions, not to the piece', () => {
    const a = detail('wearable', [piece('hat'), piece('feet')])
    const b = { ...a, pieces: [piece('hat'), { ...piece('feet'), revision: { ...piece('feet').revision!, number: 2 } }], set: { ...a.set, revisions: 'r2' } }
    const wave = viewChoices(a, 'hat')[3]
    expect(askKeyFor(a, wave, 'hat')).toBe('set/d1/r1/walk-male-default-wave')
    // Another piece changed: the hat's revision is the same, the set's isn't
    expect(askKeyFor(b, wave, 'hat')).toBe('set/d1/r2/walk-male-default-wave')
  })
  it('a piece view belongs to its piece revision', () => {
    const a = detail('wearable', [piece('hat')])
    expect(askKeyFor(a, viewChoices(a, 'hat')[1], 'hat')).toBe('piece/d1/hat/spin-male-default/1')
  })
})

describe('ViewAsks', () => {
  const opts = { building: false, retry: false, haveUrls: null, now: 0 }
  const d = detail('wearable', [piece('hat')])
  const [inspect] = viewChoices(d, 'hat')
  const wave = viewChoices(d, 'hat')[3]
  it('asks for a missing view once', () => {
    const asks = new ViewAsks()
    expect(asks.next(d, inspect, 'hat', opts)).toBe('piece/d1/hat/orbit-male/1')
    expect(asks.next(d, inspect, 'hat', opts)).toBeNull()
  })
  it('not while building', () => {
    expect(new ViewAsks().next(d, inspect, 'hat', { ...opts, building: true })).toBeNull()
  })
  it('a missing set view is asked for again once the set changes', () => {
    const asks = new ViewAsks()
    expect(asks.next(d, wave, 'hat', opts)).toBe('set/d1/r1/walk-male-default-wave')
    expect(asks.next(d, wave, 'hat', opts)).toBeNull()
    const changed = { ...d, set: { ...d.set, revisions: 'r2' } }
    expect(asks.next(changed, wave, 'hat', opts)).toBe('set/d1/r2/walk-male-default-wave')
  })
  it('a failed view only on a pick', () => {
    const failed = detail('wearable', [piece('hat', { 'orbit-male': { status: 'failed', frames: 0, urls: [], renderedAt: '' } })])
    const asks = new ViewAsks()
    expect(asks.next(failed, inspect, 'hat', opts)).toBeNull()
    expect(asks.next(failed, inspect, 'hat', { ...opts, retry: true })).toBe('piece/d1/hat/orbit-male/1')
    expect(asks.next(failed, inspect, 'hat', opts)).toBeNull()
    expect(asks.next(failed, inspect, 'hat', { ...opts, retry: true })).toBe('piece/d1/hat/orbit-male/1')
  })
  it("a ready set view's urls: fetched once, not when held, again after a failure on the next poll or a pick", () => {
    const ready = detail('wearable', [piece('hat')], { 'walk-male-default-wave': { status: 'ready', frames: 36, fps: 24, renderedAt: 't' } })
    const asks = new ViewAsks()
    expect(asks.next(ready, wave, 'hat', { ...opts, haveUrls: { id: 'r1/walk-male-default-wave/t', at: 0 } })).toBeNull()
    const key = asks.next(ready, wave, 'hat', opts)
    expect(key).toBe('urls/r1/walk-male-default-wave/t')
    expect(asks.next(ready, wave, 'hat', opts)).toBeNull()
    asks.failed(key!)
    expect(asks.next(ready, wave, 'hat', opts)).toBeNull() // not straight away (that would loop)
    asks.polled()
    expect(asks.next(ready, wave, 'hat', opts)).toBe(key)
    asks.failed(key!)
    expect(asks.next(ready, wave, 'hat', { ...opts, retry: true })).toBe(key)
  })
  it("held set-view urls are fetched again once they're 45 minutes old, once per held copy", () => {
    const ready = detail('wearable', [piece('hat')], { 'walk-male-default-wave': { status: 'ready', frames: 36, fps: 24, renderedAt: 't' } })
    const id = 'r1/walk-male-default-wave/t'
    const asks = new ViewAsks()
    const held = { id, at: 1_000 }
    expect(asks.next(ready, wave, 'hat', { ...opts, haveUrls: held, now: 1_000 + SET_URLS_MAX_AGE_MS - 1 })).toBeNull()
    const key = asks.next(ready, wave, 'hat', { ...opts, haveUrls: held, now: 1_000 + SET_URLS_MAX_AGE_MS })
    expect(key).toBe(`urls/${id}@1000`)
    expect(asks.next(ready, wave, 'hat', { ...opts, haveUrls: held, now: 1_000 + SET_URLS_MAX_AGE_MS + 5 })).toBeNull() // asked: no loop
    asks.failed(key!)
    asks.polled()
    expect(asks.next(ready, wave, 'hat', { ...opts, haveUrls: held, now: 1_000 + SET_URLS_MAX_AGE_MS + 10 })).toBe(key) // retried after a poll
    const renewed = { id, at: 1_000 + SET_URLS_MAX_AGE_MS + 20 }
    expect(asks.next(ready, wave, 'hat', { ...opts, haveUrls: renewed, now: renewed.at + 1 })).toBeNull()
    expect(asks.next(ready, wave, 'hat', { ...opts, haveUrls: renewed, now: renewed.at + SET_URLS_MAX_AGE_MS })).toBe(`urls/${id}@${renewed.at}`)
    expect(SET_URLS_MAX_AGE_MS).toBe(45 * 60_000)
  })
  it('a failed render request is not retried on a poll', () => {
    const asks = new ViewAsks()
    const key = asks.next(d, inspect, 'hat', opts)!
    asks.failed(key)
    asks.polled()
    expect(asks.next(d, inspect, 'hat', opts)).toBeNull()
  })
})

describe('checkUi', () => {
  const d = detail('wearable', [piece('hat')])
  const wave = viewChoices(d, 'hat')[3]
  const job = (fixClipping: any = null) => ({ id: 'j', type: 'prompt', status: 'running', phase: null, progress: [], fixClipping })
  it('none on a view without a check', () => {
    expect(checkUi(d, viewChoices(d, 'hat')[0], { ready: true, sending: false })).toBeNull()
  })
  it('shows the free fixes left, the website way', () => {
    const withFixes = { ...d, set: { ...d.set, freeFixesLeft: { wave: 2 } } }
    expect(checkUi(withFixes, wave, { ready: true, sending: false })).toEqual({ fixing: false, fineDisabled: false, clipDisabled: false, state: 'unchecked', lines: ['2 free fixes left for this emote'] })
    expect(fixesLeftText(1)).toBe('1 free fix left for this emote')
    expect(checkUi(d, wave, { ready: true, sending: false })!.lines).toEqual(['0 free fixes left for this emote'])
  })
  it('disabled until the view shows, and while a report is in flight', () => {
    expect(checkUi(d, wave, { ready: false, sending: false })).toMatchObject({ fineDisabled: true, clipDisabled: true })
    expect(checkUi(d, wave, { ready: true, sending: true })).toMatchObject({ fineDisabled: true, clipDisabled: true })
  })
  it('clipping waits while a prompt runs', () => {
    const busy = { ...d, activeJob: job() }
    const ui = checkUi(busy, wave, { ready: true, sending: false })!
    expect(ui).toMatchObject({ fineDisabled: false, clipDisabled: true })
    expect(ui.lines).toContain(WAIT_TO_REPORT)
  })
  it('being fixed: no buttons, the fixing line', () => {
    const fixing = { ...d, activeJob: job({ emote: 'wave', bodyShape: 'male', outfit: 'default' }) }
    expect(checkUi(fixing, wave, { ready: true, sending: false })).toEqual({ fixing: true, fineDisabled: true, clipDisabled: true, state: 'fixing', lines: [FIXING_TEXT] })
  })
  it('the recorded check', () => {
    const fine = { ...d, set: { ...d.set, checks: [{ emote: 'wave', bodyShape: 'male', state: 'fine' }] } }
    expect(checkUi(fine, wave, { ready: true, sending: false })!.state).toBe('fine')
  })
})
