// Minimal GLB reader shared by tools/budget.mjs and test/standin.test.ts.
import { readFileSync } from 'node:fs'

/** Parse a .glb into its glTF JSON and binary chunk. */
export function readGlb(path) {
  const buf = readFileSync(path)
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${path}: not a GLB`)
  const jsonLen = buf.readUInt32LE(12)
  if (buf.readUInt32LE(16) !== 0x4e4f534a) throw new Error(`${path}: first chunk is not JSON`)
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
  const binStart = 20 + jsonLen + 8
  return { gltf, bin: buf.subarray(binStart) }
}

/** Triangles in a glTF (indexed triangle primitives only, like the stand-in). */
export function countTriangles(gltf) {
  let tris = 0
  for (const mesh of gltf.meshes ?? [])
    for (const p of mesh.primitives) {
      const count = p.indices !== undefined ? gltf.accessors[p.indices].count : gltf.accessors[p.attributes.POSITION].count
      tris += count / 3
    }
  return tris
}
