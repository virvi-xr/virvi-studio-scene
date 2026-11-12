import { describe, it, expect } from 'vitest'
// @ts-expect-error plain .mjs tool, no type declarations
import { readGlb } from '../tools/glb.mjs'
import { STUDIO } from '../src/scene/positions'

type Gltf = {
  nodes: { name?: string; mesh?: number; translation?: number[]; rotation?: number[]; scale?: number[] }[]
  meshes: { primitives: { attributes: { POSITION: number } }[] }[]
  accessors: { min?: number[]; max?: number[] }[]
  materials: { name?: string }[]
  images?: unknown[]
}

const gltf: Gltf = readGlb(STUDIO.src).gltf

/** A node's box in scene coordinates, with the building at (8, 0, 8): the explorer turns glTF +X into scene -X. */
function sceneBox(nodeName: string) {
  const node = gltf.nodes.find((n) => n.name === nodeName)!
  const acc = gltf.meshes[node.mesh!].primitives.map((p) => gltf.accessors[p.attributes.POSITION])
  const min = [0, 1, 2].map((i) => Math.min(...acc.map((a) => a.min![i])))
  const max = [0, 1, 2].map((i) => Math.max(...acc.map((a) => a.max![i])))
  return { minX: 8 - max[0], maxX: 8 - min[0], minY: min[1], maxY: max[1], minZ: 8 + min[2], maxZ: 8 + max[2] }
}

describe('virvi-studio.glb (tools/studio.py)', () => {
  it('keeps the material and texture count small', () => {
    expect(gltf.materials.map((m) => m.name).sort()).toEqual(['studio_glass', 'studio_glow', 'studio_sign', 'studio_solid'])
    expect((gltf.images ?? []).length).toBeLessThanOrEqual(4)
  })
  it('bakes every placement into the meshes (no node transforms)', () => {
    for (const n of gltf.nodes) {
      expect(n.translation, n.name).toBeUndefined()
      expect(n.rotation, n.name).toBeUndefined()
      expect(n.scale, n.name).toBeUndefined()
    }
  })
  it('stays inside the parcel, on or above the ground', () => {
    for (const n of gltf.nodes.filter((n) => n.mesh !== undefined)) {
      const b = sceneBox(n.name!)
      expect(b.minX, n.name).toBeGreaterThan(0)
      expect(b.maxX, n.name).toBeLessThan(16)
      expect(b.minZ, n.name).toBeGreaterThan(0)
      expect(b.maxZ, n.name).toBeLessThan(16)
      expect(b.minY, n.name).toBeGreaterThanOrEqual(0)
      expect(b.maxY, n.name).toBeLessThan(20)
    }
  })
  it('has colliders for the walls and furniture', () => {
    const names = gltf.nodes.map((n) => n.name)
    for (const c of ['wall_west', 'wall_east', 'wall_back', 'front_west', 'front_east', 'door_west', 'door_east', 'reception', 'lounge_table', 'workbench', 'bench', 'roof', 'front_lintel'])
      expect(names).toContain(`${c}_collider`)
  })
  it('leaves the doorway open between the open door leaves: no collider between x 6.8 and 9.2 at the front', () => {
    for (const n of gltf.nodes.filter((n) => n.name?.endsWith('_collider'))) {
      const b = sceneBox(n.name!)
      const blocks = b.minX < 9.2 && b.maxX > 6.8 && b.minZ < 2 && b.minY < 2.5 // walking height: the lintel and roof are above it
      expect(blocks, n.name).toBe(false)
    }
  })
  it('closes the roof over the whole building, above head height', () => {
    const roof = sceneBox('roof_collider')
    expect(roof.minY).toBeGreaterThan(6)
    expect(roof.maxX - roof.minX).toBeGreaterThan(15.5)
    expect(roof.maxZ - roof.minZ).toBeGreaterThan(15.5)
    expect(sceneBox('front_lintel_collider').minY).toBeGreaterThan(3)
  })
  it('puts the entrance at the front (scene -Z) and the gallery wall at the back', () => {
    expect(sceneBox('front_west_collider').maxZ).toBeLessThan(1)
    expect(sceneBox('wall_back_collider').minZ).toBeGreaterThan(15)
    expect(sceneBox('wall_west_collider').maxX).toBeLessThan(1)
  })
})
