// Everything in the scene hangs off one root, so the whole studio can be turned to face north (scene.json
// "virvi": { "facing": "north" }): the root then sits at the parcel's far corner, turned 180°, and a point (x, z)
// in positions.ts lands at (16 - x, 16 - z). Facing south (the default), the root does nothing.
import { engine, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { toLocal, type Facing, type Vec3 } from './positions'

export const ROOT = engine.addEntity()
Transform.create(ROOT, {})

let facing: Facing = 'south'

export function setFacing(f: Facing) {
  facing = f
  Transform.createOrReplace(ROOT, f === 'north'
    ? { position: Vector3.create(16, 0, 16), rotation: Quaternion.fromEulerDegrees(0, 180, 0) }
    : {})
}

/** A world position (the player's) in the root's frame, where the layout's positions live. */
export const localOf = (p: Vec3): Vec3 => toLocal(p, facing)
