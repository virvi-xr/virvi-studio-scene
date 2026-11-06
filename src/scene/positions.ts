// Pure layout constants (no @dcl imports): metres, rotation in degrees. +Z is forward from the entrance.
export type Vec3 = { x: number; y: number; z: number }
export type Box = { position: Vec3; size: Vec3; rotationY?: number }

export const PARCEL = 16
export const MAX_HEIGHT = 20

export const SPAWN: Vec3 = { x: 8, y: 0, z: 1 }

/** Floor top is y 0; the slab sits just below it. */
export const FLOOR: Box = { position: { x: 8, y: -0.05, z: 8 }, size: { x: 16, y: 0.1, z: 16 } }

/** Low back wall; the wall of fame hangs on its front face (z 15.25). */
export const BACK_WALL: Box = { position: { x: 8, y: 1.9, z: 15.6 }, size: { x: 16, y: 3.8, z: 0.7 } }

/** Entrance arch: two posts and a lintel, 3.2 m wide and 3 m tall, centred on x 8. */
export const ARCH_POSTS: Box[] = [
  { position: { x: 6.55, y: 1.35, z: 0.5 }, size: { x: 0.3, y: 2.7, z: 0.3 } },
  { position: { x: 9.45, y: 1.35, z: 0.5 }, size: { x: 0.3, y: 2.7, z: 0.3 } }
]
export const ARCH_LINTEL: Box = { position: { x: 8, y: 2.85, z: 0.5 }, size: { x: 3.2, y: 0.3, z: 0.3 } }

/** Virvi's spot, facing the entrance (towards -Z, i.e. the spawn). */
export const VIRVI_SPOT = { position: { x: 8, y: 0, z: 3.5 } as Vec3, rotationY: 180 }

/** Pedestal + hologram sit 3 m to the left of the centre line so the wall of fame stays in view from the entrance. */
export const HOLOGRAM_ROTATION_Y = -20 // hologram face (-Z when unrotated) turns ~20 deg towards +X, the spawn / Virvi side
export const PEDESTAL: Box = { position: { x: 5, y: 0.4, z: 8 }, size: { x: 1.2, y: 0.8, z: 1.2 }, rotationY: HOLOGRAM_ROTATION_Y }

/** Hologram plane, centred above the pedestal, turned to face the entrance diagonally. */
export const HOLOGRAM = { position: { x: 5, y: 1.6, z: 8 } as Vec3, size: 1.6, rotationY: HOLOGRAM_ROTATION_Y }

/** Wall of fame: 3 frames of 2 x 2 m along z 15.2, centre height 2.2 m. */
export const WALL_FRAME_SIZE = 2
export const WALL_FRAME_DEPTH = 0.1
export const WALL_FRAMES: Vec3[] = [5.4, 8, 10.6].map((x) => ({ x, y: 2.2, z: 15.2 }))

export const WALL_TITLE = {
  text: 'Made with Virvi Design Studio',
  position: { x: 8, y: 3.5, z: 15.2 } as Vec3,
  fontSize: 3
}

export const COLORS = { floor: '#2a2438', wall: '#3b3150', accent: '#7fd6c2', frame: '#4a3f66', hologram: '#7fd6c2' }

/** Everything the Blender mockup needs, in one JSON-friendly object. */
export const LAYOUT = {
  spawn: SPAWN,
  floor: FLOOR,
  backWall: BACK_WALL,
  archPosts: ARCH_POSTS,
  archLintel: ARCH_LINTEL,
  virvi: VIRVI_SPOT,
  pedestal: PEDESTAL,
  hologram: HOLOGRAM,
  wallFrames: { size: WALL_FRAME_SIZE, depth: WALL_FRAME_DEPTH, centres: WALL_FRAMES },
  wallTitle: WALL_TITLE,
  colors: COLORS
}
