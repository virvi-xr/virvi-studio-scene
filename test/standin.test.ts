import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

interface Gltf {
  nodes: { name?: string; mesh?: number; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }[]
  meshes: { primitives: { indices?: number; material?: number; attributes: { POSITION: number } }[] }[]
  accessors: { count: number; bufferView: number; byteOffset?: number; min?: number[]; max?: number[] }[]
  bufferViews: { byteOffset?: number; byteStride?: number }[]
  materials: { pbrMetallicRoughness?: { baseColorTexture?: { index: number } } }[]
  textures?: { source: number }[]
  images?: unknown[]
  skins?: { joints: number[] }[]
  animations?: { name: string; channels: { sampler: number; target: { node: number; path: string } }[]; samplers: { output: number }[] }[]
}

function readGlb(path: string): { gltf: Gltf; bin: Buffer } {
  const buf = readFileSync(path)
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB')
  const jsonLen = buf.readUInt32LE(12)
  if (buf.readUInt32LE(16) !== 0x4e4f534a) throw new Error('first chunk is not JSON')
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
  const binStart = 20 + jsonLen + 8
  return { gltf, bin: buf.subarray(binStart) }
}

const readGlbJson = (path: string): Gltf => readGlb(path).gltf

/** The last VEC3 float value of an animation sampler output accessor. */
function lastVec3(g: { gltf: Gltf; bin: Buffer }, accessor: number): number[] {
  const a = g.gltf.accessors[accessor]
  const bv = g.gltf.bufferViews[a.bufferView]
  const stride = bv.byteStride ?? 12
  const off = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0) + (a.count - 1) * stride
  return [0, 1, 2].map((i) => g.bin.readFloatLE(off + i * 4))
}

type Mat = number[] // column-major 4x4
const mul = (a: Mat, b: Mat): Mat => {
  const o = new Array(16).fill(0)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]
  return o
}
function trs(n: Gltf['nodes'][number]): Mat {
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1]
  const [sx, sy, sz] = n.scale ?? [1, 1, 1]
  const [tx, ty, tz] = n.translation ?? [0, 0, 0]
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1
  ]
}

const BODY = ['idle', 'walk', 'run', 'wave', 'point', 'jump', 'sit', 'float', 'use_tech', 'sleep']
const FACES = ['happy', 'excited', 'curious', 'wink', 'laughing', 'surprised', 'determined', 'thinking', 'silly', 'proud', 'sad', 'sleepy']
const BONES = [
  'root', 'hips', 'spine', 'chest', 'neck', 'head', 'ear.L', 'ear.R',
  'upper_arm.L', 'upper_arm.R', 'forearm.L', 'forearm.R', 'hand.L', 'hand.R',
  'thigh.L', 'thigh.R', 'shin.L', 'shin.R', 'foot.L', 'foot.R', 'tail.1', 'tail.2'
]

describe('stand-in virvi.glb', () => {
  const gltf = readGlbJson('models/virvi.glb')
  const nodeNames = gltf.nodes.map((n) => n.name)

  it('has all 22 animations', () => {
    const names = (gltf.animations ?? []).map((a) => a.name)
    const expected = [...BODY, ...FACES.map((f) => `face_${f}`)]
    expect(expected).toHaveLength(22)
    for (const name of expected) expect(names, name).toContain(name)
  })
  it('has the contract bones', () => {
    for (const bone of BONES) expect(nodeNames, bone).toContain(bone)
  })
  it('has 12 face_* quads', () => {
    for (const f of FACES) expect(nodeNames, f).toContain(`face_${f}`)
    expect(nodeNames.filter((n) => n?.startsWith('face_'))).toHaveLength(12)
  })
  const glb = readGlb('models/virvi.glb')
  const idx = (name: string) => nodeNames.indexOf(name)
  const faceNodes = FACES.map((f) => gltf.nodes[idx(`face_${f}`)])

  it('parents the 12 face quads to the head bone', () => {
    const head = gltf.nodes[idx('head')]
    for (const f of FACES) expect(head.children, f).toContain(idx(`face_${f}`))
  })
  it('shares one material and one texture across the face quads', () => {
    const mats = new Set(faceNodes.map((n) => gltf.meshes[n.mesh as number].primitives[0].material))
    expect(mats.size).toBe(1)
    const mat = gltf.materials[[...mats][0] as number]
    expect(mat.pbrMetallicRoughness?.baseColorTexture).toBeDefined()
    expect(gltf.images ?? []).toHaveLength(1)
    expect(gltf.textures ?? []).toHaveLength(1)
  })
  it('is about 0.76 m tall with its feet at the origin', () => {
    const parent = new Map<number, number>()
    gltf.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => parent.set(c, i)))
    const world = (i: number): Mat => (parent.has(i) ? mul(world(parent.get(i) as number), trs(gltf.nodes[i])) : trs(gltf.nodes[i]))
    let minY = Infinity
    let maxY = -Infinity
    gltf.nodes.forEach((n, i) => {
      if (n.mesh === undefined || n.name?.startsWith('face_')) return
      for (const p of gltf.meshes[n.mesh].primitives) {
        const a = gltf.accessors[p.attributes.POSITION]
        const m = world(i)
        for (const cx of [0, 1]) for (const cy of [0, 1]) for (const cz of [0, 1]) {
          const v = [(cx ? a.max : a.min)![0], (cy ? a.max : a.min)![1], (cz ? a.max : a.min)![2]]
          const y = m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]
          minY = Math.min(minY, y)
          maxY = Math.max(maxY, y)
        }
      }
    })
    expect(maxY).toBeGreaterThan(0.71)
    expect(maxY).toBeLessThan(0.81)
    expect(Math.abs(minY)).toBeLessThan(0.05)
  })
  it('lists every contract bone as a joint of the skin', () => {
    const joints = new Set((gltf.skins ?? [])[0].joints.map((j) => gltf.nodes[j].name))
    for (const bone of BONES) expect(joints.has(bone), bone).toBe(true)
  })
  it('each face_<x> animation has 12 scale channels ending at 1 for its own quad and 0 for the rest', () => {
    for (const f of FACES) {
      const anim = (gltf.animations ?? []).find((a) => a.name === `face_${f}`)!
      const scales = anim.channels.filter((c) => c.target.path === 'scale')
      expect(scales, f).toHaveLength(12)
      for (const c of scales) {
        const end = lastVec3(glb, anim.samplers[c.sampler].output)
        const own = gltf.nodes[c.target.node].name === `face_${f}`
        for (const v of end) expect(v, `${f} on ${gltf.nodes[c.target.node].name}`).toBeCloseTo(own ? 1 : 0, 5)
      }
    }
  })
  it('rests with face_happy at scale 1 and the other 11 at 0', () => {
    FACES.forEach((f, i) => {
      const s = faceNodes[i].scale ?? [1, 1, 1]
      for (const v of s) expect(v, f).toBeCloseTo(f === 'happy' ? 1 : 0, 5)
    })
  })
  it('stays under 1,500 triangles', () => {
    let tris = 0
    for (const mesh of gltf.meshes)
      for (const p of mesh.primitives) tris += p.indices === undefined ? 0 : gltf.accessors[p.indices].count / 3
    expect(tris).toBeGreaterThan(0)
    expect(tris).toBeLessThan(1500)
  })
})
