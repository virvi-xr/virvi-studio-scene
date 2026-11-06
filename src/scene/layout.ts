import { engine, Entity, GltfContainer, Material, MaterialTransparencyMode, MeshCollider, MeshRenderer, TextShape, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import * as P from './positions'

const hex = (h: string) => Color3.fromHexString(h)

function flat(entity: Entity, colour: string) {
  Material.setPbrMaterial(entity, { albedoColor: Color4.fromHexString(colour), roughness: 1, metallic: 0, specularIntensity: 0 })
}

function box(b: P.Box, colour: string): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(b.position.x, b.position.y, b.position.z), rotation: Quaternion.fromEulerDegrees(0, b.rotationY ?? 0, 0), scale: Vector3.create(b.size.x, b.size.y, b.size.z) })
  MeshRenderer.setBox(e)
  MeshCollider.setBox(e)
  flat(e, colour)
  return e
}

export type Layout = { virvi: Entity; hologram: Entity; pedestal: Entity; wallFrames: Entity[]; wallTitle: Entity }

/** Greybox studio: floor, low back wall, entrance arch, Virvi's spot, pedestal + hologram, wall of fame. */
export function buildLayout(): Layout {
  box(P.FLOOR, P.COLORS.floor)
  box(P.BACK_WALL, P.COLORS.wall)
  P.ARCH_POSTS.forEach((p) => box(p, P.COLORS.accent))
  box(P.ARCH_LINTEL, P.COLORS.accent)
  const pedestal = box(P.PEDESTAL, P.COLORS.wall)

  const virvi = engine.addEntity()
  Transform.create(virvi, {
    position: Vector3.create(P.VIRVI_SPOT.position.x, P.VIRVI_SPOT.position.y, P.VIRVI_SPOT.position.z),
    rotation: Quaternion.fromEulerDegrees(0, P.VIRVI_SPOT.rotationY, 0)
  })
  GltfContainer.create(virvi, { src: 'models/virvi.glb' })

  const hologram = engine.addEntity()
  Transform.create(hologram, {
    position: Vector3.create(P.HOLOGRAM.position.x, P.HOLOGRAM.position.y, P.HOLOGRAM.position.z),
    rotation: Quaternion.fromEulerDegrees(0, P.HOLOGRAM.rotationY, 0),
    scale: Vector3.create(P.HOLOGRAM.size, P.HOLOGRAM.size, 1)
  })
  MeshRenderer.setPlane(hologram)
  Material.setPbrMaterial(hologram, {
    albedoColor: Color4.create(0.5, 0.84, 0.76, 0.35),
    emissiveColor: hex(P.COLORS.hologram),
    emissiveIntensity: 1.2,
    roughness: 1,
    metallic: 0,
    specularIntensity: 0,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND
  })

  const wallFrames = P.WALL_FRAMES.map((c) =>
    box({ position: c, size: { x: P.WALL_FRAME_SIZE, y: P.WALL_FRAME_SIZE, z: P.WALL_FRAME_DEPTH } }, P.COLORS.frame)
  )

  const wallTitle = engine.addEntity()
  Transform.create(wallTitle, { position: Vector3.create(P.WALL_TITLE.position.x, P.WALL_TITLE.position.y, P.WALL_TITLE.position.z) })
  TextShape.create(wallTitle, { text: P.WALL_TITLE.text, fontSize: P.WALL_TITLE.fontSize, textColor: Color4.fromHexString(P.COLORS.accent) })

  return { virvi, hologram, pedestal, wallFrames, wallTitle }
}
