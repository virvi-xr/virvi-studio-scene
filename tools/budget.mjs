// Scene budget check: node tools/budget.mjs (run `npm run build` first for the bundle size).
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readGlb, countTriangles } from './glb.mjs'

export const LIMITS = { hardBytes: 15 * 1024 * 1024, triangles: 10000, materials: 20, textures: 10 }
// Folders whose files ship with the scene, besides models/ (reported per model).
const ASSET_DIRS = ['images', 'sounds', 'audio', 'assets', 'textures']

function dirBytes(dir) {
  let total = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    total += entry.isDirectory() ? dirBytes(p) : statSync(p).size
  }
  return total
}

/** Measure the scene rooted at `root`. A missing bin/index.js counts as 0 bytes. */
export function computeBudget(root = '.') {
  const modelsDir = join(root, 'models')
  const models = existsSync(modelsDir)
    ? readdirSync(modelsDir)
        .filter((f) => f.endsWith('.glb'))
        .sort()
        .map((name) => {
          const path = join(modelsDir, name)
          const { gltf } = readGlb(path)
          return {
            name,
            bytes: statSync(path).size,
            triangles: Math.round(countTriangles(gltf)),
            materials: (gltf.materials ?? []).length,
            textures: (gltf.images ?? []).length
          }
        })
    : []
  const bundlePath = join(root, 'bin', 'index.js')
  const bundle = { exists: existsSync(bundlePath), bytes: existsSync(bundlePath) ? statSync(bundlePath).size : 0 }
  const modelsBytes = existsSync(modelsDir) ? dirBytes(modelsDir) : 0
  const assetFolders = ASSET_DIRS.filter((d) => existsSync(join(root, d))).map((d) => ({ name: d, bytes: dirBytes(join(root, d)) }))
  const totals = models.reduce(
    (t, m) => ({ triangles: t.triangles + m.triangles, materials: t.materials + m.materials, textures: t.textures + m.textures }),
    { triangles: 0, materials: 0, textures: 0 }
  )
  const totalBytes = bundle.bytes + modelsBytes + assetFolders.reduce((s, f) => s + f.bytes, 0)
  const warnings = []
  if (totals.triangles > LIMITS.triangles) warnings.push(`${totals.triangles} triangles is over the soft limit of ${LIMITS.triangles}`)
  if (totals.materials > LIMITS.materials) warnings.push(`${totals.materials} materials is over the soft limit of ${LIMITS.materials}`)
  if (totals.textures > LIMITS.textures) warnings.push(`${totals.textures} textures is over the soft limit of ${LIMITS.textures}`)
  if (!bundle.exists) warnings.push('bin/index.js not found, counted as 0 bytes (run npm run build)')
  return { models, bundle, modelsBytes, assetFolders, totals, totalBytes, warnings, over: totalBytes > LIMITS.hardBytes }
}

const kb = (b) => `${(b / 1024).toFixed(1)} KB`
const mb = (b) => `${(b / 1024 / 1024).toFixed(2)} MB`

export function formatBudget(r) {
  const w = Math.max(18, ...r.models.map((m) => m.name.length))
  const row = (a, b, c, d, e) => `${a.padEnd(w)} ${String(b).padStart(10)} ${String(c).padStart(10)} ${String(d).padStart(10)} ${String(e).padStart(10)}`
  const lines = [row('model', 'size', 'triangles', 'materials', 'textures')]
  for (const m of r.models) lines.push(row(m.name, kb(m.bytes), m.triangles, m.materials, m.textures))
  lines.push(row('TOTAL (models)', kb(r.modelsBytes), r.totals.triangles, r.totals.materials, r.totals.textures))
  lines.push(row('limit (soft)', '', LIMITS.triangles, LIMITS.materials, LIMITS.textures))
  lines.push('')
  lines.push(`bin/index.js   ${r.bundle.exists ? kb(r.bundle.bytes) : 'not built (0)'}`)
  lines.push(`models/        ${kb(r.modelsBytes)}`)
  for (const f of r.assetFolders) lines.push(`${(f.name + '/').padEnd(14)} ${kb(f.bytes)}`)
  lines.push(`SHIPPED TOTAL  ${mb(r.totalBytes)} of ${mb(LIMITS.hardBytes)} hard limit`)
  for (const m of r.warnings) lines.push(`WARNING: ${m}`)
  if (r.over) lines.push('FAIL: over the 15 MB hard limit')
  return lines.join('\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const report = computeBudget('.')
  console.log(formatBudget(report))
  process.exit(report.over ? 1 : 0)
}
