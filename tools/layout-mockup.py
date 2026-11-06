"""Layout mockup: renders the greybox from docs/layout/positions.json (written from src/scene/positions.ts).

Run headless:  "/Applications/Blender 4.4.app/Contents/MacOS/Blender" -b -P tools/layout-mockup.py
Writes docs/layout/spawn.png, top.png and pedestal.png. Scene (x, y, z) maps to Blender (x, z, y).
"""
import json, math, os
import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
L = json.load(open(os.path.join(ROOT, "docs/layout/positions.json")))

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
for engine in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
    try:
        sc.render.engine = engine
        break
    except TypeError:
        pass
sc.render.resolution_x, sc.render.resolution_y = 1280, 720
sc.render.image_settings.file_format = "PNG"
sc.view_settings.view_transform = "Standard"


def B(p):
    return Vector((p["x"], p["z"], p["y"]))


def hexc(h, a=1.0):
    h = h.lstrip("#")
    return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)) + (a,)


def mat(name, colour, alpha=1.0, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = True  # single-sided, like the SDK plane (see the facing note below)
    try:
        m.show_transparent_back = False
    except Exception:
        pass
    n = next(x for x in m.node_tree.nodes if x.type == "BSDF_PRINCIPLED")
    n.inputs["Base Color"].default_value = hexc(colour)
    n.inputs["Roughness"].default_value = 1.0
    n.inputs["Alpha"].default_value = alpha
    if emit:
        n.inputs["Emission Color"].default_value = hexc(colour)
        n.inputs["Emission Strength"].default_value = emit
    if alpha < 1:
        try:
            m.surface_render_method = "BLENDED"
        except Exception:
            m.blend_method = "BLEND"
    return m


def box(b, m, name):
    bpy.ops.mesh.primitive_cube_add(size=1, location=B(b["position"]))
    o = bpy.context.object
    o.name = name
    o.scale = (b["size"]["x"], b["size"]["z"], b["size"]["y"])
    o.rotation_euler[2] = math.radians(-b.get("rotationY", 0))  # scene yaw is clockwise from above
    o.data.materials.append(m)
    return o


C = L["colors"]
mf, mw, ma, mfr = mat("floor", C["floor"]), mat("wall", C["wall"]), mat("accent", C["accent"]), mat("frame", C["frame"])
box(L["floor"], mf, "floor")
box(L["backWall"], mw, "backWall")
for i, p in enumerate(L["archPosts"]):
    box(p, ma, "post%d" % i)
box(L["archLintel"], ma, "lintel")
box(L["pedestal"], mw, "pedestal")
fs = L["wallFrames"]
for i, c in enumerate(fs["centres"]):
    box({"position": c, "size": {"x": fs["size"], "y": fs["size"], "z": fs["depth"]}}, mfr, "frame%d" % i)

h = L["hologram"]
bpy.ops.mesh.primitive_plane_add(size=1, location=B(h["position"]))
ho = bpy.context.object
# Facing convention (assumed, to be confirmed in the explorer): an unrotated SDK plane is visible from -Z,
# i.e. from the entrance side. Blender's plane normal is +Z; rotating 90 deg about X turns it to -Y
# (= scene -Z). The material is single-sided, so a plane facing away would show up as missing.
ho.rotation_euler = (math.radians(90), 0, math.radians(-h["rotationY"]))
ho.scale = (h["size"], h["size"], 1)
ho.data.materials.append(mat("holo", C["hologram"], 0.35, 1.2))  # same alpha and emissive intensity as layout.ts

# Title: faces -Y (towards the entrance), readable from the studio
t = L["wallTitle"]
bpy.ops.object.text_add(location=B(t["position"]))
to = bpy.context.object
to.data.body = t["text"]
to.data.align_x = "CENTER"
to.data.align_y = "CENTER"
to.data.size = 0.3
to.rotation_euler = (math.radians(90), 0, 0)
to.data.materials.append(mat("title", C["accent"], emit=1.0))

# Virvi: the glb imports facing -Y, which is towards the spawn
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "models/virvi.glb"))
v = L["virvi"]
roots = [o for o in bpy.context.selected_objects if o.parent is None]
# Orientation: an unrotated glb faces scene +Z. The glTF importer maps glTF +Z (front) to Blender -Y, which
# is scene -Z, so an unrotated glb needs a 180 deg turn about Z to match; the scene's rotationY (about Y,
# left-handed, so negated for Blender's Z) is applied on top: z = 180 - rotationY. With rotationY 180
# that is 0, i.e. the import orientation: facing -Y, towards the spawn.
for o in roots:
    o.location = B(v["position"])
    o.rotation_euler[2] += math.radians(180 - v["rotationY"])

# Light
sc.world = bpy.data.worlds.new("w")
sc.world.use_nodes = True
bg = next(x for x in sc.world.node_tree.nodes if x.type == "BACKGROUND")
bg.inputs["Color"].default_value = (0.3, 0.28, 0.36, 1)
bg.inputs["Strength"].default_value = 1.0
bpy.ops.object.light_add(type="SUN", location=(8, 4, 12))
sun = bpy.context.object
sun.rotation_euler = (math.radians(45), 0, math.radians(20))
sun.data.energy = 3.0
bpy.ops.object.light_add(type="AREA", location=(8, 8, 3.7))
bpy.context.object.data.energy = 600
bpy.context.object.data.size = 8


def shoot(name, loc, rot, ortho=None, fov=90):
    bpy.ops.object.camera_add(location=loc, rotation=rot)
    cam = bpy.context.object
    if ortho:
        cam.data.type = "ORTHO"
        cam.data.ortho_scale = ortho
    else:
        cam.data.lens_unit = "FOV"
        cam.data.angle = math.radians(fov)
    sc.camera = cam
    sc.render.filepath = os.path.join(ROOT, "docs/layout", name + ".png")
    bpy.ops.render.render(write_still=True)


def look_at(loc, target):
    return (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


s = L["spawn"]
shoot("spawn", (s["x"], s["z"], 1.6), (math.radians(90), 0, 0))
# Angled overview: high, behind-left of the entrance, looking at the middle of the parcel
shoot("top", (-7, -8, 17), look_at((-7, -8, 17), (8, 8, 0.5)), fov=60)
# Beside the pedestal: 3.5 m in front of it on the entrance side, eye height, looking at the hologram
shoot("pedestal", (5.9, 4.5, 1.6), look_at((5.9, 4.5, 1.6), (5, 8, 1.3)), fov=75)
