import { describe, it, expect } from 'vitest'
import { plainText } from '../src/studio/text'

describe('plainText', () => {
  it('strips emphasis, code, headings and links', () => {
    expect(plainText('**bold** and __also__ and *it* and _it2_')).toBe('bold and also and it and it2')
    expect(plainText('use `code` here')).toBe('use code here')
    expect(plainText('```ts\nconst a = 1\n```')).toBe('const a = 1')
    expect(plainText('## Title\ntext')).toBe('Title\ntext')
    expect(plainText('see [the docs](https://x.io/a_b) now')).toBe('see the docs now')
  })
  it('turns bullets into dots and collapses blank lines', () => {
    expect(plainText('- one\n* two')).toBe('• one\n• two')
    expect(plainText('a\n\n\n\n\nb\n')).toBe('a\n\nb')
  })
  it('leaves snake_case alone', () => {
    expect(plainText('a snake_case_name')).toBe('a snake_case_name')
  })
})
