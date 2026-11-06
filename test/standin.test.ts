import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

interface Gltf {
  nodes: { name?: string; mesh?: number }[]
  meshes: { primitives: { indices?: number }[] }[]
  accessors: { count: number }[]
  animations?: { name: string }[]
}

function readGlbJson(path: string): Gltf {
  const buf = readFileSync(path)
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB')
  const jsonLen = buf.readUInt32LE(12)
  if (buf.readUInt32LE(16) !== 0x4e4f534a) throw new Error('first chunk is not JSON')
  return JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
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
  it('stays under 1,500 triangles', () => {
    let tris = 0
    for (const mesh of gltf.meshes)
      for (const p of mesh.primitives) tris += p.indices === undefined ? 0 : gltf.accessors[p.indices].count / 3
    expect(tris).toBeGreaterThan(0)
    expect(tris).toBeLessThan(1500)
  })
})
