VIRVI STUDIO — VERSION 3

START HERE
Use Virvi_Studio_16x16_Furnished.glb or Virvi_Studio_16x16_Empty_Gallery.glb.
Both are self-contained GLB 2.0 files with embedded sign textures.
The Empty_Gallery variant is the architectural shell; both versions keep the four gallery panels blank.

WHAT WAS FIXED
- Flat architectural faces now use correct flat normals, eliminating the dark curved-looking gradients.
- Two real framed glass door leaves, mounted handles, hinges, and a marked entrance.
- Doors are supplied open at 82 degrees, on separate named pivot nodes.
- Vertical mullions/supports and door-frame bars terminate inside adjoining geometry.
- No raised decorative arch band crosses the entry.
- Front glass reaches the surrounding arch; materials and sign contrast are improved.

MODEL DETAILS
Meters; glTF Y-up; footprint 16 x 16 m; total height 7.15 m.
Model is centered horizontally, floor bottom at height 0.
For a single parcel, the original placement convention is position (8, 0, 8), scale 1.
Door pivot nodes: Entrance_Door_Left and Entrance_Door_Right.
Static open doors are included. Automatic opening, interaction logic, and runtime collision settings are not included.
Preview lighting/ground/cameras are excluded from the GLBs.

EDIT OR REBUILD
Virvi_Studio.blend is the editable furnished scene, with packed textures and preview setup.
build_virvi_studio.py is the UPDATED builder, not the legacy generator.
It uses the included source/Base_*.glb inputs and virvi_brand_texture.png.
Run with Blender 3.6 or a compatible version:
  blender --background --factory-startup --python build_virvi_studio.py
Add -- --render to regenerate the three previews.
The source/ folder contains construction inputs; use the finished GLBs at the package root in your scene.
The builder reads virvi_brand_texture.png on every run. Existing downstream sign replacement can continue.

VALIDATION
Run: blender --background --factory-startup --python-exit-code 1 --python verify_models.py
VERIFICATION.json records file hashes, triangle counts, dimensions and geometric checks.
Both models were reopened after export. Checks cover attached bar ends, two complete door leaves,
a 2 m-wide by 2.4 m-high sampled walking path, four blank panels, and finite geometry.
This is asset validation, not an in-world scene playtest.
