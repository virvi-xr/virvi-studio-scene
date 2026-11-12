import { describe, it, expect } from 'vitest'
import { readConfig } from '../src/config'
import { dashboardOriginFor } from '../src/lib/urls'

const DEFAULTS = { apiUrl: 'https://virvi.io', webOrigin: 'https://virvi.io', facing: 'south' }

describe('readConfig', () => {
  it('turns the studio north only when asked', () => {
    expect(readConfig({ metadata: JSON.stringify({ virvi: { facing: 'north' } }) }).facing).toBe('north')
    expect(readConfig({ metadata: JSON.stringify({ virvi: { facing: 'east' } }) }).facing).toBe('south')
  })
  it('defaults with no metadata', () => {
    expect(readConfig(null)).toEqual(DEFAULTS)
    expect(readConfig({})).toEqual(DEFAULTS)
    expect(readConfig({ metadata: '{}' })).toEqual(DEFAULTS)
  })
  it('reads virvi.apiUrl and derives the web origin', () => {
    const metadata = JSON.stringify({ virvi: { apiUrl: 'http://localhost:3001' } })
    expect(readConfig({ metadata })).toEqual({ apiUrl: 'http://localhost:3001', webOrigin: 'http://localhost:3000', facing: 'south' })
  })
  it('strips trailing slashes from apiUrl', () => {
    expect(readConfig({ metadata: JSON.stringify({ virvi: { apiUrl: 'https://virvi.io/' } }) })).toEqual(DEFAULTS)
    expect(readConfig({ metadata: JSON.stringify({ virvi: { apiUrl: 'http://localhost:3001//' } }) }).apiUrl).toBe('http://localhost:3001')
  })
  it('takes an explicit virvi.webOrigin over the derived one (local development)', () => {
    const meta = JSON.stringify({ virvi: { apiUrl: 'http://localhost:3010', webOrigin: 'http://localhost:3002/' } })
    expect(readConfig({ metadata: meta })).toEqual({ apiUrl: 'http://localhost:3010', webOrigin: 'http://localhost:3002', facing: 'south' })
  })
  it('ignores a webOrigin that is not http(s)', () => {
    const meta = JSON.stringify({ virvi: { apiUrl: 'https://virvi.io', webOrigin: 'javascript:alert(1)' } })
    expect(readConfig({ metadata: meta }).webOrigin).toBe('https://virvi.io')
  })
  it('falls back to defaults on malformed JSON', () => {
    expect(readConfig({ metadata: '{nope' })).toEqual(DEFAULTS)
  })
  it('ignores a non-string apiUrl', () => {
    expect(readConfig({ metadata: JSON.stringify({ virvi: { apiUrl: 5 } }) })).toEqual(DEFAULTS)
  })
})

describe('dashboardOriginFor', () => {
  it('returns the derived origin for parseable API URLs', () => {
    expect(dashboardOriginFor('https://api.virvi.io')).toBe('https://virvi.io')
    expect(dashboardOriginFor('https://api.staging.virvi.io')).toBe('https://staging.virvi.io')
    expect(dashboardOriginFor('http://localhost:3010')).toBe('http://localhost:3000')
    expect(dashboardOriginFor('http://127.0.0.1:3010')).toBe('http://localhost:3000')
    expect(dashboardOriginFor('https://virvi.example.com:8443/base')).toBe('https://virvi.example.com:8443')
  })
  it('returns null instead of falling back to virvi.io', () => {
    expect(dashboardOriginFor('not a url')).toBeNull()
    expect(dashboardOriginFor('http://[::1]:3010')).toBeNull()
    expect(dashboardOriginFor('https://user:pw@virvi.example.com')).toBeNull()
    expect(dashboardOriginFor('')).toBeNull()
  })
})
