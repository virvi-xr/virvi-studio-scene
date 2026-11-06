import { describe, it, expect } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
// @ts-expect-error plain .mjs tool, no type declarations
import { computeBudget, formatBudget, shippedFiles, LIMITS } from '../tools/budget.mjs'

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

describe('what ships', () => {
  const fixture = () => {
    const dir = mkdtempSync(join(tmpdir(), 'budget-'))
    const put = (p: string, size: number) => {
      mkdirSync(join(dir, p, '..'), { recursive: true })
      writeFileSync(join(dir, p), Buffer.alloc(size))
    }
    put('scene.json', 100)
    put('main.crdt', 10)
    put('bin/index.js', 1000)
    put('fonts/a.ttf', 5000)
    put('src/big.bin', 99999)
    put('docs/x.png', 99999)
    put('node_modules/pkg/index.js', 99999)
    put('.git/obj', 99999)
    put('bin/index.js.map', 99999)
    writeFileSync(join(dir, '.dclignore'), 'src\ndocs\n')
    return dir
  }
  it('counts an extra shipped folder and skips ignored ones', () => {
    const dir = fixture()
    const paths = shippedFiles(dir).map((f: { path: string }) => f.path).sort()
    expect(paths).toEqual(['bin/index.js', 'fonts/a.ttf', 'main.crdt', 'scene.json'])
    const r = computeBudget(dir)
    expect(r.totalBytes).toBe(6110)
    expect(r.assetFolders.map((f: { name: string }) => f.name)).toContain('fonts/')
  })
  it('ships the real repo without src, tests, tools or docs', () => {
    const paths = shippedFiles('.').map((f: { path: string }) => f.path)
    expect(paths).toContain('scene.json')
    expect(paths).toContain('main.crdt')
    expect(paths.filter((p: string) => /^(src|test|tools|docs|node_modules)\//.test(p))).toEqual([])
  })
})
