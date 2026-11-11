VIRVI DESIGN STUDIO — DECENTRALAND GLB
=====================================

Files
  virvi_design_studio_16x16.glb       Full building, interior furniture and props.
  virvi_design_studio_shell_16x16.glb Building architecture only with blank gallery frames.
  build_virvi_studio.py               Parametric source script to rebuild / customize.
  virvi_brand_texture.png             Separate copy of the sign asset; embedded in both GLBs.

Specifications
  Footprint: 16.0 x 16.0 meters (exact scene bounds), one parcel.
  Maximum height: 7.15 meters.
  Coordinates: glTF Y-up, ground at y=0, centered on local X/Z origin.
  Rendering: GLB 2.0 with embedded materials and logo texture.
  Intended use: Decentraland SDK7 scene.
  Gallery: 4 EMPTY plain panels; no photographs, digital art or gallery images.
  Transparent front and side glass; rounded entrance frame.

Example SDK7 placement for a scene with its origin at the southwest corner
(put the GLB inside your scene's models folder):

  import { engine, Transform, GltfContainer } from '@dcl/sdk/ecs'
  const studio = engine.addEntity()
  Transform.create(studio, {
    position: { x: 8, y: 0, z: 8 },
    scale: { x: 1, y: 1, z: 1 }
  })
  GltfContainer.create(studio, {
    src: 'models/virvi_design_studio_16x16.glb'
  })

Notes
  - Geometry is an original lightweight recreation of the prior concept images,
    not an exact reconstruction of the AI-rendered architecture.
  - The sign text is a texture. All gallery panels are blank solid-color meshes.
  - The model is visual only; add colliders, interaction and lighting behavior as
    needed in your Decentraland SDK7 project.
  - Glass may appear different across viewers depending on alpha/transparency.
  - Edit the source script's gallery-frame meshes or replace their material to
    install your own artworks later.
  - Recommended: do NOT enable collisions for the front glass doors if you want
    players to walk through the entrance without door animation logic.
