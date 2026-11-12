// Pure layout constants (no @dcl imports): metres, rotation in degrees. +Z is forward from the entrance.
export type Vec3 = { x: number; y: number; z: number }

export const PARCEL = 16
export const MAX_HEIGHT = 20

export const SPAWN: Vec3 = { x: 8, y: 0, z: 1 }

/**
 * The studio building (models/virvi-studio.glb, built by tools/studio.py from the owner's asset pack): placed at the
 * parcel centre, unrotated. Its floor is the ground, its open doorway faces the spawn (scene -Z, x 6.6 to 9.4) and the
 * gallery wall with 4 blank panels is at the back. It carries its own invisible colliders for the walls and furniture.
 */
export const STUDIO = { src: 'models/virvi-studio.glb', position: { x: 8, y: 0, z: 8 } as Vec3 }

/** Which way the studio's entrance faces. The layout below is written facing south (the entrance on the -Z side). */
export type Facing = 'south' | 'north'

/** A world point in the layout's frame: facing north, the studio is turned 180° about the parcel's centre. */
export const toLocal = (p: Vec3, facing: Facing): Vec3 => (facing === 'north' ? { x: 16 - p.x, y: p.y, z: 16 - p.z } : { x: p.x, y: p.y, z: p.z })

/** The round lounge table in the middle of the studio; the hologram floats over it. */
export const LOUNGE_TABLE = { position: { x: 8, y: 0, z: 8.15 } as Vec3, radius: 1.1, top: 0.6 }

/** Virvi's spot, facing the entrance (towards -Z, i.e. the spawn). */
export const VIRVI_SPOT = { position: { x: 8, y: 0, z: 3.5 } as Vec3, rotationY: 180 }

/** Hologram plane over the lounge table, facing the entrance (an unrotated plane faces -Z). */
export const HOLOGRAM_ROTATION_Y = 0
export const HOLOGRAM = { position: { x: 8, y: 1.75, z: 8.15 } as Vec3, size: 1.6, rotationY: HOLOGRAM_ROTATION_Y }

/**
 * Wall of fame: one picture on each of the building's 4 gallery panels (2.66 x 3.18 m, centred 2.75 m up, front face
 * at z 15.11), 2.3 m square and a little above centre so its label fits on the panel below it.
 */
export const WALL_FRAME_SIZE = 2.3
export const WALL_FRAME_DEPTH = 0.1
export const WALL_PANEL_FACE_Z = 15.11
export const WALL_FRAMES: Vec3[] = [2.91, 6.3, 9.7, 13.09].map((x) => ({ x, y: 2.95, z: WALL_PANEL_FACE_Z - WALL_FRAME_DEPTH / 2 }))

/** Between the tops of the panels (4.34) and the gallery's VIRVI sign (4.81). */
export const WALL_TITLE = {
  text: 'Made with Virvi Design Studio',
  position: { x: 8, y: 4.58, z: WALL_PANEL_FACE_Z - 0.02 } as Vec3,
  fontSize: 2
}

/** The building is pale stone and lilac; text on it is dark. */
export const COLORS = { accent: '#7fd6c2', panel: '#d8d0de', ink: '#3b3150', title: '#5b4a78', hologram: '#7fd6c2' }

/** Everything the Blender mockup needs, in one JSON-friendly object. */
export const LAYOUT = {
  spawn: SPAWN,
  studio: STUDIO,
  loungeTable: LOUNGE_TABLE,
  virvi: VIRVI_SPOT,
  hologram: HOLOGRAM,
  wallFrames: { size: WALL_FRAME_SIZE, depth: WALL_FRAME_DEPTH, centres: WALL_FRAMES },
  wallTitle: WALL_TITLE,
  colors: COLORS
}
