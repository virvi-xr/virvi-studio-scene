import { describe, it, expect } from 'vitest'
import { renameError, NAME_EMPTY, NAME_TOO_LONG } from '../src/studio/rename'

describe('renameError', () => {
  it('accepts a name', () => { expect(renameError('Star cape')).toBeNull() })
  it('refuses empty or blank', () => {
    expect(renameError('')).toBe(NAME_EMPTY)
    expect(renameError('   ')).toBe(NAME_EMPTY)
  })
  it('allows exactly 120 characters, trimmed', () => {
    expect(renameError('a'.repeat(120))).toBeNull()
    expect(renameError(` ${'a'.repeat(120)} `)).toBeNull()
  })
  it('refuses 121', () => { expect(renameError('a'.repeat(121))).toBe(NAME_TOO_LONG) })
})
