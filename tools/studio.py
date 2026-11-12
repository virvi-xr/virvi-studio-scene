"""The studio building for the scene, from the owner's asset pack (tools/studio/, see VIRVI_STUDIO_README.txt there).

    "/Applications/Blender 4.4.app/Contents/MacOS/Blender" -b -P tools/studio.py [-- --preview DIR]

Reads tools/studio/Virvi_Studio_16x16_Furnished.glb (the pack's version 3, with its doors standing open inward; and the
sign, tools/studio/virvi_sign.png) and writes models/virvi-studio.glb, ready to place at (8, 0, 8) with no rotation
(src/scene/positions.ts STUDIO). On the way it:
  - makes the door hardware plain boxes (rails, stiles, hinges, handles, the portal frame) and simplifies the ENTRY
    lettering: the pack's bevels cost about 2,000 triangles the scene can't spare;
  - turns the work chairs' backs to the room side, so they face the monitors;
  - lowers it so the floor is the ground (y 0) and nothing goes below it, and pulls it 2 cm in from the parcel edge;
  - turns it round so the entrance faces the spawn (scene -Z) and the gallery wall is at the back (scene +Z);
  - swaps the pack's sign for the real Virvi branding (tools/studio_sign.py): white on the dark fascia outside, navy on
    the gallery wall inside;
  - folds its 18 materials into 4: one palette for every solid colour (with a metal/roughness palette), one glowing
    palette for the LEDs and screens, the glass, and the sign;
  - adds invisible *_collider boxes for the walls (the doorway left open), the open door leaves and the furniture.
In scene coordinates the result is: scene x = 8 + source x, scene z = 8 + source y (source = the asset script's
Z-up coordinates), heights 0.21 lower. With --preview DIR it renders a few views.
"""
import math
import os
import sys
import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "tools", "studio", "Virvi_Studio_16x16_Furnished.glb")
OUT = os.path.join(ROOT, "models", "virvi-studio.glb")
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = ARGS[ARGS.index("--preview") + 1] if "--preview" in ARGS else None

FLOOR = 0.21    # the source floor slab's top
INSET = 0.9975  # 16 m -> 15.96 m, 2 cm clear of each parcel edge
# Detailed little parts that become plain boxes of the same size and placement
BOXED = ("Door_Left_", "Door_Right_", "Entry_portal_", "Entry_inset_welcome_mat", "Entry_label_plaque")
KEEP_DETAIL = ("Door_Left_glass", "Door_Right_glass")
SIMPLIFY = {"ENTRY_sign": 0.35}  # name prefix -> decimate ratio

# Invisible colliders, in source x/y with heights above the floor: (name, centre x, centre y, size x, size y, height[,
# bottom]); without a bottom they stand on the floor
COLLIDERS = [
    ("wall_west", -7.75, 0, 0.3, 15.9, 6.6),
    ("wall_east", 7.75, 0, 0.3, 15.9, 6.6),
    ("wall_back", 0, 7.7, 15.9, 0.4, 6.6),
    ("front_west", -4.68, -7.6, 6.45, 0.45, 6.6),   # the doorway: between x -1.46 and 1.46
    ("front_east", 4.68, -7.6, 6.45, 0.45, 6.6),
    ("door_west", -1.355, -6.75, 0.22, 1.42, 3.2),  # the door leaves, standing open inward along the doorway's sides
    ("door_east", 1.355, -6.75, 0.22, 1.42, 3.2),
    ("front_lintel", 0, -7.6, 2.95, 0.45, 3.2, 3.4),  # above the doorway, up to the sign
    ("roof", 0, 0, 16.0, 16.0, 0.35, 6.6),            # the parapet roof: you can stand on it, not fall in
    ("reception", -5.25, -4.25, 3.45, 1.15, 1.03),
    ("lounge_table", 0, 0.15, 2.1, 2.1, 0.6),
    ("pouf_1", -2.1, 1.2, 1.0, 1.0, 0.53),
    ("pouf_2", 2.13, 1.15, 1.0, 1.0, 0.53),
    ("pouf_3", 0, -1.85, 1.0, 1.0, 0.53),
    ("workbench", 5.53, -0.75, 2.15, 5.2, 0.75),
    ("planter_west", -6.05, 4.35, 1.02, 1.02, 0.7),
    ("planter_east", 6.08, 4.35, 1.02, 1.02, 0.7),
    ("bench", 0, 6.96, 12.1, 0.72, 0.44),
]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=SRC)


def to_srgb(c):
    return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


def principled(m):
    return next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


# ----------------------------------------------------------------- clean up the hierarchy and drop the door
meshes = [o for o in bpy.data.objects if o.type == "MESH"]
for o in meshes:
    mw = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = mw
# The work chairs' backs came on the desk side of the seats (sitting would face away from the monitors): put each back
# on the far side of its seat, mirrored about the seat's centre (x 3.95). Skipped once the source has them right.
SEAT_X = 3.95
for o in meshes:
    if o.name.startswith("57_Workchair_back"):
        xs = [(o.matrix_world @ v.co).x for v in o.data.vertices]
        cx = (min(xs) + max(xs)) / 2
        if cx > SEAT_X:
            o.data.transform(Matrix.Translation((2 * (SEAT_X - cx), 0, 0)))
for o in [o for o in bpy.data.objects if o.type == "EMPTY"]:
    bpy.data.objects.remove(o, do_unlink=True)


def move_verts(prefix, pick, move):
    """World-space vertex edit on the objects whose name starts with `prefix`."""
    for o in meshes:
        if not o.name.startswith(prefix):
            continue
        mw, inv = o.matrix_world, o.matrix_world.inverted()
        for v in o.data.vertices:
            w = mw @ v.co
            if pick(w):
                v.co = inv @ move(w)


# The front sign's fascia and the ceiling soffit shared a front face (y -7.85, z 6.76 to 6.82), which flickers in the
# engine as stripes along the top of the sign. The soffit's front edge goes back behind the fascia (whose back is at
# y -7.53), and the fascia rises to just under the parapet (6.89) so no gap shows above it.
move_verts("03_Ceiling_soffit", lambda w: w.y < -7.5, lambda w: Vector((w.x, -7.5, w.z)))
move_verts("05_Front_fascia_logo_header", lambda w: w.z > 6.8, lambda w: Vector((w.x, w.y, 6.885)))
# The front corner piers stopped at 6.85, leaving a sliver of black fascia above them: they meet the parapet too
move_verts("06_Front_", lambda w: w.z > 6.8, lambda w: Vector((w.x, w.y, 6.885)))


def box_mesh(name, corners):
    """A plain box through 8 bounding-box corners (Blender's bound_box order)."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(c) for c in corners], [], [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (4, 0, 3, 7)])
    me.update()
    for p in me.polygons:
        p.use_smooth = False
    return me


for o in meshes:
    if o.name.startswith(BOXED) and not o.name.startswith(KEEP_DETAIL):
        mats = list(o.data.materials)
        old = o.data
        o.data = box_mesh(o.name, [Vector(c) for c in o.bound_box])
        for m in mats[:1]:
            o.data.materials.append(m)
        bpy.data.meshes.remove(old)
    for prefix, ratio in SIMPLIFY.items():
        if o.name.startswith(prefix):
            d = o.modifiers.new("simplify", "DECIMATE")
            d.ratio = ratio
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=d.name)

# ----------------------------------------------------------------- sort the materials into four groups
groups = {}  # material name -> "solid" | "glow" | "glass" | "sign"
for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    b = principled(m)
    if any(n.type == "TEX_IMAGE" for n in m.node_tree.nodes):
        groups[m.name] = "sign"
    elif b.inputs["Alpha"].default_value < 1:
        groups[m.name] = "glass"
    elif b.inputs["Emission Strength"].default_value > 0:
        groups[m.name] = "glow"
    else:
        groups[m.name] = "solid"

CELL = 4  # pixels per colour; UVs land in the middle of a cell, so filtering never bleeds
palettes = {g: [n for n, k in groups.items() if k == g] for g in ("solid", "glow")}
SIZE = 32  # 8 x 8 cells


def cell_uv(i):
    per = SIZE // CELL
    cx, cy = i % per, i // per
    return ((cx + 0.5) * CELL / SIZE, (cy + 0.5) * CELL / SIZE)


def palette_image(name, colours, non_color=False):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=False)
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    px = [0.0] * (SIZE * SIZE * 4)
    for i, col in enumerate(colours):
        u, v = cell_uv(i)
        x0, y0 = int(u * SIZE) - CELL // 2, int(v * SIZE) - CELL // 2
        for y in range(y0, y0 + CELL):
            for x in range(x0, x0 + CELL):
                k = (y * SIZE + x) * 4
                px[k:k + 4] = [*col, 1.0]
    img.pixels = px
    img.pack()
    return img


def base(m):
    return [to_srgb(c) for c in principled(m).inputs["Base Color"].default_value[:3]]


solid_cols = [base(bpy.data.materials[n]) for n in palettes["solid"]]
# metallicRoughness: G = roughness, B = metallic (raw values)
mr_cols = [(0.0, principled(bpy.data.materials[n]).inputs["Roughness"].default_value,
            principled(bpy.data.materials[n]).inputs["Metallic"].default_value) for n in palettes["solid"]]
glow_cols = []
for n in palettes["glow"]:
    b = principled(bpy.data.materials[n])
    e = b.inputs["Emission Color"].default_value
    s = b.inputs["Emission Strength"].default_value
    glow_cols.append([to_srgb(min(1.0, c * s)) for c in e[:3]])


def palette_material(name, img, mr=None, glow=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = principled(m)
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.interpolation = "Closest"
    nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
    if glow:
        nt.links.new(tex.outputs["Color"], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = 1.0
        b.inputs["Roughness"].default_value = 0.4
        b.inputs["Metallic"].default_value = 0.0
    if mr is not None:
        t2 = nt.nodes.new("ShaderNodeTexImage")
        t2.image = mr
        t2.interpolation = "Closest"
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(t2.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], b.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], b.inputs["Metallic"])
    return m


mat_solid = palette_material("studio_solid", palette_image("studio_solid", solid_cols), mr=palette_image("studio_solid_mr", mr_cols, non_color=True))
mat_glow = palette_material("studio_glow", palette_image("studio_glow", glow_cols), glow=True)
mat_glass = next(bpy.data.materials[n] for n, k in groups.items() if k == "glass")
mat_sign = next(bpy.data.materials[n] for n, k in groups.items() if k == "sign")
for m in (mat_glass, mat_sign):
    m.surface_render_method = "BLENDED"
NEW = {"solid": mat_solid, "glow": mat_glow, "glass": mat_glass, "sign": mat_sign}

# ----------------------------------------------------------------- re-point every face at its palette cell
for o in meshes:
    me = o.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    uv = me.uv_layers[0]
    uv.name = "UVMap"
    old = [s.material for s in o.material_slots]
    per_poly = []
    for p in me.polygons:
        m = old[p.material_index] if p.material_index < len(old) else None
        g = groups.get(m.name, "solid") if m else "solid"
        if g in ("solid", "glow"):
            u, v = cell_uv(palettes[g].index(m.name))
            for li in p.loop_indices:
                uv.data[li].uv = (u, v)
        elif g == "sign":
            # virvi_sign.png holds two signs: navy (top half) for inside, white (bottom half) for the dark fascia outside
            outside = (o.matrix_world @ p.center).y < 0
            for li in p.loop_indices:
                u, v = uv.data[li].uv
                uv.data[li].uv = (u, v * 0.5 if outside else 0.5 + v * 0.5)
        per_poly.append(g)
    me.materials.clear()
    order = ["solid", "glow", "glass", "sign"]
    for g in order:
        me.materials.append(NEW[g])
    for p, g in zip(me.polygons, per_poly):
        p.material_index = order.index(g)

# The sign: the real Virvi branding (tools/studio_sign.py paints tools/studio/virvi_sign.png) instead of the pack's
# picture. One image lights it too, at full strength: the navy stays dark on the stone, the cyan dots glow.
SIGN = os.path.join(ROOT, "tools", "studio", "virvi_sign.png")
sign_img = bpy.data.images.load(SIGN)
sign_img.pack()
_nt = mat_sign.node_tree
for n in [n for n in _nt.nodes if n.type not in ("BSDF_PRINCIPLED", "OUTPUT_MATERIAL")]:
    _nt.nodes.remove(n)
_b = principled(mat_sign)
_tex = _nt.nodes.new("ShaderNodeTexImage")
_tex.image = sign_img
_nt.links.new(_tex.outputs["Color"], _b.inputs["Base Color"])
_nt.links.new(_tex.outputs["Alpha"], _b.inputs["Alpha"])
_nt.links.new(_tex.outputs["Color"], _b.inputs["Emission Color"])
_b.inputs["Emission Strength"].default_value = 1.0
_b.inputs["Roughness"].default_value = 0.6
mat_glass.name = "studio_glass"  # renamed only now: the remap above looks them up by their source names
mat_sign.name = "studio_sign"

# ----------------------------------------------------------------- one mesh: lower it, keep it above ground
bpy.ops.object.select_all(action="DESELECT")
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.join()
studio = bpy.context.view_layer.objects.active
studio.name = "virvi_studio"
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for v in studio.data.vertices:
    v.co.z = max(0.0, v.co.z - FLOOR)
# the floor slab collapsed to z 0; lift its top 1 cm so it shows over the ground
for p in studio.data.polygons:
    if all(studio.data.vertices[i].co.z == 0.0 for i in p.vertices) and p.normal.z > 0.9 and p.area > 100:
        for i in p.vertices:
            studio.data.vertices[i].co.z = 0.01
# (no vertex merging here: the pack's flat faces carry their own normals, which a merge would smooth into gradients)

# ----------------------------------------------------------------- colliders
colliders = []
for name, x, y, sx, sy, h, *bottom in COLLIDERS:
    z0 = bottom[0] if bottom else 0.0
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((sx, sy, h)), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector((x, y, z0 + h / 2)), verts=bm.verts)
    me = bpy.data.meshes.new(f"{name}_collider")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(f"{name}_collider", me)
    scene.collection.objects.link(ob)
    colliders.append(ob)

# ----------------------------------------------------------------- face the spawn, inset from the edges
turn = Matrix.Rotation(math.pi, 4, "Z") @ Matrix.Diagonal((INSET, INSET, 1, 1))
for o in [studio] + colliders:
    o.data.transform(turn)
    o.data.update()

bpy.ops.object.select_all(action="DESELECT")
for o in [studio] + colliders:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_yup=True, export_image_format="AUTO",
                          export_animations=False, export_materials="EXPORT")
print("wrote", OUT, "triangles", sum(len(p.vertices) - 2 for p in studio.data.polygons))

if PREVIEW:
    os.makedirs(PREVIEW, exist_ok=True)
    for c in colliders:
        c.hide_render = True
    for e in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try:
            scene.render.engine = e
            break
        except TypeError:
            continue
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.55, 0.62, 0.8, 1)
    bg.inputs["Strength"].default_value = 0.8
    scene.world = world
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 1200, 800
    scene.view_settings.view_transform = "Standard"
    # Blender coordinates here: scene x = 8 - bx, scene z = 8 - by (the export flips into glTF/DCL axes)
    for name, loc, target, lens in (("outside", (0, 17, 4), (0, 0, 3), 28), ("inside", (0, 6.5, 1.7), (0, -4, 1.2), 18)):
        cam.location = loc
        cam.data.lens = lens
        cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(PREVIEW, f"studio_{name}.png")
        bpy.ops.render.render(write_still=True)
