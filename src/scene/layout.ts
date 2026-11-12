import { ColliderLayer, engine, Entity, GltfContainer, Material, MaterialTransparencyMode, MeshCollider, MeshRenderer, TextShape, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import * as P from './positions'
import { ROOT } from './root'

const hex = (h: string) => Color3.fromHexString(h)

function flat(entity: Entity, colour: string) {
  Material.setPbrMaterial(entity, { albedoColor: Color4.fromHexString(colour), roughness: 1, metallic: 0, specularIntensity: 0 })
}

export type Layout = { virvi: Entity; hologram: Entity; wallFrames: Entity[]; wallTitle: Entity }

/** The studio building, Virvi's spot, the hologram over the lounge table, and the wall of fame on the gallery panels. */
export function buildLayout(): Layout {
  const studio = engine.addEntity()
  Transform.create(studio, { parent: ROOT, position: Vector3.create(P.STUDIO.position.x, P.STUDIO.position.y, P.STUDIO.position.z) })
  // The building's *_collider boxes block walking only, so they never get in the way of clicks
  GltfContainer.create(studio, { src: P.STUDIO.src, invisibleMeshesCollisionMask: ColliderLayer.CL_PHYSICS, visibleMeshesCollisionMask: 0 })

  const virvi = engine.addEntity()
  Transform.create(virvi, { parent: ROOT,
    position: Vector3.create(P.VIRVI_SPOT.position.x, P.VIRVI_SPOT.position.y, P.VIRVI_SPOT.position.z),
    rotation: Quaternion.fromEulerDegrees(0, P.VIRVI_SPOT.rotationY, 0)
  })
  GltfContainer.create(virvi, { src: 'models/virvi.glb' })

  const hologram = engine.addEntity()
  Transform.create(hologram, { parent: ROOT,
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

  // A picture on each gallery panel (wall.ts paints them); a box so it has a little depth, clickable to look closer
  const wallFrames = P.WALL_FRAMES.map((c) => {
    const e = engine.addEntity()
    Transform.create(e, { parent: ROOT, position: Vector3.create(c.x, c.y, c.z), scale: Vector3.create(P.WALL_FRAME_SIZE, P.WALL_FRAME_SIZE, P.WALL_FRAME_DEPTH) })
    MeshRenderer.setBox(e)
    MeshCollider.setBox(e, ColliderLayer.CL_POINTER)
    Material.setPbrMaterial(e, { albedoColor: Color4.fromHexString(P.COLORS.panel), roughness: 1, metallic: 0, specularIntensity: 0 })
    return e
  })

  const wallTitle = engine.addEntity()
  Transform.create(wallTitle, { parent: ROOT, position: Vector3.create(P.WALL_TITLE.position.x, P.WALL_TITLE.position.y, P.WALL_TITLE.position.z) })
  TextShape.create(wallTitle, { text: P.WALL_TITLE.text, fontSize: P.WALL_TITLE.fontSize, textColor: Color4.fromHexString(P.COLORS.title) })

  return { virvi, hologram, wallFrames, wallTitle }
}
