import { describe, it, expect } from 'vitest'
// @ts-expect-error plain .mjs tool, no type declarations
import { computeBudget, formatBudget, LIMITS } from '../tools/budget.mjs'

describe('scene budget', () => {
  const report = computeBudget('.')

  it('lists every shipped model with its numbers', () => {
    const names = report.models.map((m: { name: string }) => m.name)
    expect(names).toContain('virvi.glb')
    expect(names).toContain('virvi-tablet.glb')
    const virvi = report.models.find((m: { name: string }) => m.name === 'virvi.glb')
    expect(virvi.triangles).toBeGreaterThan(0)
    expect(virvi.materials).toBeGreaterThan(0)
  })
  it('stays under the 15 MB hard limit', () => {
    if (!report.bundle.exists) console.log('bin/index.js not built, counted as 0 bytes (run npm run build for the full number)')
    expect(report.totalBytes).toBeLessThan(LIMITS.hardBytes)
    expect(report.over).toBe(false)
  })
  it('stays under 10,000 triangles', () => {
    expect(report.totals.triangles).toBeLessThan(LIMITS.triangles)
  })
  it('prints a table', () => {
    const text = formatBudget(report)
    expect(text).toContain('virvi.glb')
    expect(text).toContain('TOTAL')
  })
})
