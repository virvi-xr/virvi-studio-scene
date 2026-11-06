import { describe, it, expect } from 'vitest'
import { viewChoices, viewStatus, type ViewChoice } from '../src/studio/views'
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
    expect(keys(c)).toEqual(['orbit-male', 'spin-male-default', ...EMOTES.map((e) => `spin-male-default-${e}`)])
  })
  it('Inspect asks for the orbit, On avatar for the default spin', () => {
    expect(c[0].request).toEqual({ route: 'renders', body: { category: 'hat', bodyShape: 'male', mode: 'orbit' } })
    expect(c[1].request).toEqual({ route: 'renders', body: { category: 'hat', bodyShape: 'male', outfit: 'default', emote: null } })
  })
  it('each emote view asks for that emote on the piece', () => {
    expect(c[3].request).toEqual({ route: 'renders', body: { category: 'hat', bodyShape: 'male', outfit: 'default', emote: 'wave' } })
  })
  it('a single piece has no clipping checks (the server checks set views only)', () => {
    expect(c.every((v) => v.check === undefined)).toBe(true)
  })
})

describe('viewChoices: a wearable design with more than one piece', () => {
  const c = viewChoices(detail('wearable', [piece('hat'), piece('upper_body')]), 'upper_body')
  it('keeps the piece views and plays the emotes on every piece worn, by set-renders', () => {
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
  it('its own emote by renders (no orbit), plus the set view with emote null', () => {
    expect(keys(c)).toEqual(['emote-male-default', 'walk-male-default-own'])
    expect(c[0].request).toEqual({ route: 'renders', body: { category: 'emote', bodyShape: 'male', outfit: 'default', emote: null } })
    expect(c[1].request).toEqual({ route: 'set-renders', body: { bodyShape: 'male', outfit: 'default', emote: null } })
    expect(c[1].check).toEqual({ emote: 'own', bodyShape: 'male', outfit: 'default' })
    expect(c.some((v) => v.key.startsWith('orbit'))).toBe(false)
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
      'spin-male-default-wave': { status: 'failed', frames: 0, urls: [], renderedAt: '' },
    })])
    const c = viewChoices(d, 'hat')
    expect(viewStatus(d, c[0], 'hat')).toEqual({ state: 'missing' })
    expect(viewStatus(d, c[1], 'hat')).toEqual({ state: 'rendering' })
    expect(viewStatus(d, c[3], 'hat')).toEqual({ state: 'failed' })
  })
  it('a ready view with no urls has to be asked for again', () => {
    const d = detail('wearable', [piece('hat', { 'spin-male-default': ready([]) })])
    expect(viewStatus(d, viewChoices(d, 'hat')[1], 'hat')).toEqual({ state: 'missing' })
  })
  it('set views: their urls come from asking set-renders once ready', () => {
    const d = detail('emote', [piece('emote')], {
      'walk-male-default-own': { status: 'ready', frames: 48, fps: 24, renderedAt: 't' },
    })
    const set = viewChoices(d, 'emote')[1]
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
