"""Virvi, the Design Studio mascot, after the owner's character sheet
(vlm-v2 docs/superpowers/specs/assets/virvi-character-sheet.png).

First paint the faces:   python3 tools/virvi_faces.py
Then build and export:   "/Applications/Blender 4.4.app/Contents/MacOS/Blender" -b -P tools/virvi.py [-- --preview DIR]
Writes models/virvi.glb and models/virvi-tablet.glb, following the character contract (bones, 10 body actions,
12 face patches + 12 face_* actions, the 4x3 face atlas models/virvi-faces.png). With --preview DIR it also renders
front, three-quarter, side and back views of the rest pose into DIR.
"""
import math
import os
import sys
import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(ROOT, "models")
ATLAS = os.path.join(MODELS, "virvi-faces.png")
FACES = ["happy", "excited", "curious", "wink", "laughing", "surprised",
         "determined", "thinking", "silly", "proud", "sad", "sleepy"]
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = ARGS[ARGS.index("--preview") + 1] if "--preview" in ARGS else None

if not os.path.exists(ATLAS):
    raise SystemExit("models/virvi-faces.png is missing: run python3 tools/virvi_faces.py first")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24


def clear_objects():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


# --------------------------------------------------------------------------- materials
def material(name, color, emission=0.0, roughness=0.8, metallic=0.0, alpha=1.0, emit_color=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = color
    b.inputs["Roughness"].default_value = roughness
    b.inputs["Metallic"].default_value = metallic
    if emission:
        b.inputs["Emission Color"].default_value = emit_color or color
        b.inputs["Emission Strength"].default_value = emission
    if alpha < 1.0:
        b.inputs["Alpha"].default_value = alpha
        try:
            m.blend_method = "BLEND"
        except Exception:
            pass
    return m


def face_material():
    m = bpy.data.materials.new("virvi_faces")
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(ATLAS)
    tex.image.pack()
    tex.interpolation = "Linear"
    nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], b.inputs["Alpha"])
    b.inputs["Roughness"].default_value = 0.6
    try:
        m.blend_method = "BLEND"
    except Exception:
        pass
    return m


# --------------------------------------------------------------------------- armature
# (name, parent, head, tail) in Blender coordinates: Z up, the character faces -Y (glTF +Z). About 0.76 m tall.
BONES = [
    ("root", None, (0, 0, 0), (0, 0, 0.05)),
    ("hips", "root", (0, 0, 0.15), (0, 0, 0.21)),
    ("spine", "hips", (0, 0, 0.21), (0, 0, 0.27)),
    ("chest", "spine", (0, 0, 0.27), (0, 0, 0.32)),
    ("neck", "chest", (0, 0, 0.32), (0, 0, 0.35)),
    ("head", "neck", (0, 0, 0.35), (0, 0, 0.62)),
    ("ear.L", "head", (0.09, 0.01, 0.6), (0.13, 0.02, 0.74)),
    ("ear.R", "head", (-0.09, 0.01, 0.6), (-0.13, 0.02, 0.74)),
    ("upper_arm.L", "chest", (0.1, 0, 0.3), (0.135, 0, 0.245)),
    ("forearm.L", "upper_arm.L", (0.135, 0, 0.245), (0.15, 0, 0.2)),
    ("hand.L", "forearm.L", (0.15, 0, 0.2), (0.155, 0, 0.17)),
    ("upper_arm.R", "chest", (-0.1, 0, 0.3), (-0.135, 0, 0.245)),
    ("forearm.R", "upper_arm.R", (-0.135, 0, 0.245), (-0.15, 0, 0.2)),
    ("hand.R", "forearm.R", (-0.15, 0, 0.2), (-0.155, 0, 0.17)),
    ("thigh.L", "hips", (0.05, 0, 0.15), (0.05, 0, 0.1)),
    ("shin.L", "thigh.L", (0.05, 0, 0.1), (0.05, 0, 0.05)),
    ("foot.L", "shin.L", (0.05, 0, 0.05), (0.05, -0.06, 0.02)),
    ("thigh.R", "hips", (-0.05, 0, 0.15), (-0.05, 0, 0.1)),
    ("shin.R", "thigh.R", (-0.05, 0, 0.1), (-0.05, 0, 0.05)),
    ("foot.R", "shin.R", (-0.05, 0, 0.05), (-0.05, -0.06, 0.02)),
    ("tail.1", "hips", (0, 0.07, 0.17), (0.05, 0.15, 0.19)),
    ("tail.2", "tail.1", (0.05, 0.15, 0.19), (0.11, 0.19, 0.13)),
]


def build_armature():
    arm = bpy.data.armatures.new("Armature")
    ob = bpy.data.objects.new("Armature", arm)
    scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    for name, parent, head, tail in BONES:
        eb = arm.edit_bones.new(name)
        eb.head, eb.tail = head, tail
        eb.roll = 0
        if parent:
            eb.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in ob.pose.bones:
        pb.rotation_mode = "XYZ"
    return ob


def to_bone(arm_ob, ob, bone_name):
    """Parent ob (whose mesh is in world coordinates) to a bone without moving it."""
    bpy.context.view_layer.update()
    bone = arm_ob.data.bones[bone_name]
    pb = arm_ob.pose.bones[bone_name]
    ob.parent = arm_ob
    ob.parent_type = "BONE"
    ob.parent_bone = bone_name
    ob.matrix_parent_inverse = (arm_ob.matrix_world @ pb.matrix @ Matrix.Translation((0, bone.length, 0))).inverted()


def part(name, bm_builder, mat, location=(0, 0, 0), scale=(1, 1, 1)):
    bm = bmesh.new()
    bm_builder(bm)
    bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(location), verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob


def sphere(seg=12, rings=8):
    return lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)


def capsule(seg=12, rings=8, half=0.5):
    def build(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
        for v in bm.verts:
            v.co.z += half if v.co.z > 0 else -half
    return build


def cylinder(seg=8):
    return lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=1.0, radius2=1.0, depth=1.0)


def cone(seg=8):
    return lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=1.0, radius2=0.0, depth=1.0)


def box():
    return lambda bm: bmesh.ops.create_cube(bm, size=1.0)


def shape(name, builder, mat, location=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), smooth=True):
    bm = bmesh.new()
    builder(bm)
    bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    if any(rot):
        r = Matrix.Rotation(math.radians(rot[2]), 4, "Z") @ Matrix.Rotation(math.radians(rot[1]), 4, "Y") @ Matrix.Rotation(math.radians(rot[0]), 4, "X")
        bmesh.ops.transform(bm, matrix=r, verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(location), verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = smooth
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob


def sphere(seg=20, rings=12):
    return lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)


def capsule(seg=18, rings=10, half=0.5, taper=0.0):
    def build(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
        for v in bm.verts:
            v.co.z += half if v.co.z > 0 else -half
            k = 1.0 + taper * (-v.co.z / (1 + half))  # taper > 0: wider at the bottom
            v.co.x *= k
            v.co.y *= k
    return build


def ear_cone(seg=14):
    """A leaf-like ear: a cone from z 0 to 1, flattened, with its tip curling slightly outward and back."""
    def build(bm):
        bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=1.0, radius2=0.0, depth=1.0)
        for v in bm.verts:
            v.co.z += 0.5
            t = v.co.z
            v.co.x *= 1.0 - 0.15 * t
            v.co.y += 0.25 * t * t
    return build


def torus(major, minor, seg=24, ring=8):
    def build(bm):
        verts = []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            row = []
            for j in range(ring):
                b = 2 * math.pi * j / ring
                r = major + minor * math.cos(b)
                row.append(bm.verts.new((r * math.cos(a), r * math.sin(a), minor * math.sin(b))))
            verts.append(row)
        for i in range(seg):
            for j in range(ring):
                a, b = verts[i][j], verts[(i + 1) % seg][j]
                c, d = verts[(i + 1) % seg][(j + 1) % ring], verts[i][(j + 1) % ring]
                bm.faces.new((a, b, c, d))
    return build


def flat(points):
    """A flat polygon from a list of (x, y, z) points, as given (no scaling needed)."""
    def build(bm):
        bm.faces.new([bm.verts.new(p) for p in points])
    return build


HEAD_C = Vector((0, 0, 0.485))
HEAD_R = Vector((0.18, 0.15, 0.142))


def face_patch(name, mat, cell, n=5):
    """A patch of the head's ellipsoid, just outside it, carrying one atlas cell: the face swaps by scaling these."""
    row, col = divmod(cell, 4)
    u0, v0 = col / 4, 1 - (row + 1) / 3
    me = bpy.data.meshes.new(name)
    verts, faces, uvs = [], [], []
    for j in range(n + 1):
        el = math.radians(-34 + 60 * j / n)
        for i in range(n + 1):
            az = math.radians(-48 + 96 * i / n)
            p = Vector((HEAD_R.x * math.cos(el) * math.sin(az), -HEAD_R.y * math.cos(el) * math.cos(az), HEAD_R.z * math.sin(el)))
            verts.append(tuple(HEAD_C + p * 1.012))
            uvs.append((u0 + (i / n) / 4, v0 + (j / n) / 3))
    for j in range(n):
        for i in range(n):
            a = j * (n + 1) + i
            faces.append((a, a + 1, a + n + 2, a + n + 1))
    me.from_pydata(verts, [], faces)
    uv = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        for li, vi in zip(poly.loop_indices, poly.vertices):
            uv.data[li].uv = uvs[vi]
        poly.use_smooth = True
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob


def build_meshes(arm_ob):
    fur = material("virvi_fur", (0.95, 0.95, 0.98, 1), roughness=0.9)
    fur_shade = material("virvi_fur_shade", (0.86, 0.86, 0.93, 1), roughness=0.95)
    ear = material("virvi_ear", (0.09, 0.05, 0.32, 1), emission=0.35, emit_color=(0.32, 0.14, 0.9, 1), roughness=0.2)
    ear_in = material("virvi_ear_inner", (0.2, 0.55, 1.0, 1), emission=1.3, emit_color=(0.25, 0.6, 1.0, 1), roughness=0.15)
    jacket = material("virvi_jacket", (0.025, 0.025, 0.04, 1), roughness=0.35)
    sleeve = material("virvi_sleeve", (0.9, 0.91, 0.96, 1), roughness=0.5)
    glow = material("virvi_glow", (0.1, 0.8, 1.0, 1), emission=2.2, roughness=0.3)
    orb = material("virvi_orb", (0.35, 0.25, 0.95, 1), emission=0.8, emit_color=(0.4, 0.35, 1.0, 1), roughness=0.08, alpha=0.88)
    core = material("virvi_orb_core", (0.4, 0.8, 1.0, 1), emission=2.5, roughness=0.2)
    faces_m = face_material()
    objs = []

    def add(ob, bone):
        to_bone(arm_ob, ob, bone)
        objs.append(ob)
        return ob

    # head: a big round head with fluffy cheeks and a tuft on top
    add(shape("head_mesh", sphere(22, 14), fur, tuple(HEAD_C), tuple(HEAD_R)), "head")
    for side, sx in (("L", 1), ("R", -1)):
        for k, (dz, ang, sc) in enumerate(((-0.045, 82, 0.062), (-0.08, 100, 0.052), (-0.01, 65, 0.045))):
            add(shape(f"cheek_{side}{k}", lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=5, radius1=1.0, radius2=0.0, depth=1.0),
                      fur, (sx * 0.165, -0.01, HEAD_C.z + dz), (sc * 0.6, sc * 0.6, sc * 1.5), (0, sx * ang, 0)), "head")
    for k, (dx, ang) in enumerate(((0, 0), (0.035, 25), (-0.035, -25))):
        add(shape(f"tuft{k}", lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=5, radius1=1.0, radius2=0.0, depth=1.0),
                  fur, (dx, -0.02, HEAD_C.z + 0.155), (0.028, 0.022, 0.06), (-15, ang, 0)), "head")

    # ears: violet with a glowing inner, white fluff at the base
    for side, sx in (("L", 1), ("R", -1)):
        base = (sx * 0.1, 0.005, 0.57)
        add(shape(f"ear_{side}", ear_cone(10), ear, base, (0.112, 0.04, 0.215), (8, sx * 26, 0)), f"ear.{side}")
        add(shape(f"ear_in_{side}", ear_cone(10), ear_in, (base[0], base[1] - 0.016, base[2] + 0.015), (0.082, 0.012, 0.175), (8, sx * 26, 0)), f"ear.{side}")
        add(shape(f"ear_fluff_{side}", sphere(8, 6), fur, (base[0], base[1] - 0.008, base[2] + 0.012), (0.062, 0.042, 0.045)), "head")

    # body: black tech jacket with a white collar, the glowing V logo, a cyan trim and a small backpack
    add(shape("jacket", capsule(14, 8, half=0.45, taper=0.22), sleeve, (0, 0, 0.245), (0.078, 0.064, 0.066)), "chest")
    add(shape("shirt", sphere(12, 8), jacket, (0, -0.042, 0.255), (0.05, 0.03, 0.062)), "chest")
    for sx in (1, -1):
        add(shape(f"edge_{sx}", sphere(6, 4), glow, (sx * 0.05, -0.058, 0.25), (0.004, 0.004, 0.055)), "chest")
    add(shape("collar", torus(0.062, 0.022, 16, 6), sleeve, (0, -0.004, 0.33)), "chest")
    add(shape("logo", flat([(-0.03, -0.0725, 0.292), (0.03, -0.0725, 0.292), (0, -0.0725, 0.245)]), glow, smooth=False), "chest")
    add(shape("pack", sphere(10, 6), jacket, (0, 0.085, 0.255), (0.07, 0.04, 0.065)), "chest")
    add(shape("pack_stripe", sphere(6, 4), glow, (0, 0.122, 0.255), (0.045, 0.006, 0.012)), "chest")
    add(shape("shorts", capsule(12, 6, half=0.2), sleeve, (0, 0, 0.155), (0.085, 0.068, 0.04)), "hips")

    # arms: white sleeves, black cuffs, white paws with glowing pads
    for side, sx in (("L", 1), ("R", -1)):
        add(shape(f"sleeve_{side}", capsule(10, 6, half=0.6, taper=0.15), sleeve, (sx * 0.108, -0.005, 0.262), (0.028, 0.028, 0.03), (0, sx * 14, 0)), f"upper_arm.{side}")
        add(shape(f"cuff_{side}", torus(0.024, 0.01, 10, 4), jacket, (sx * 0.12, -0.005, 0.218), (1, 1, 1), (0, sx * 12, 0)), f"forearm.{side}")
        add(shape(f"cuff_glow_{side}", torus(0.026, 0.003, 10, 3), glow, (sx * 0.12, -0.005, 0.212), (1, 1, 1), (0, sx * 12, 0)), f"forearm.{side}")
        add(shape(f"paw_{side}", sphere(10, 6), fur, (sx * 0.124, -0.008, 0.19), (0.027, 0.026, 0.029)), f"hand.{side}")
        add(shape(f"pad_{side}", sphere(6, 4), glow, (sx * 0.124, -0.033, 0.186), (0.013, 0.004, 0.012)), f"hand.{side}")

    # legs and sneakers: black with a white band and a glowing sole
    for side, sx in (("L", 1), ("R", -1)):
        add(shape(f"leg_{side}", capsule(8, 4, half=0.8), fur, (sx * 0.05, 0, 0.1), (0.03, 0.03, 0.03)), f"thigh.{side}")
        add(shape(f"shoe_{side}", sphere(12, 6), jacket, (sx * 0.055, -0.016, 0.04), (0.05, 0.08, 0.038)), f"foot.{side}")
        add(shape(f"shoe_band_{side}", sphere(10, 5), sleeve, (sx * 0.055, -0.01, 0.066), (0.04, 0.056, 0.02)), f"foot.{side}")
        add(shape(f"sole_{side}", sphere(12, 4), glow, (sx * 0.055, -0.016, 0.01), (0.053, 0.083, 0.01)), f"foot.{side}")

    # tail: a fluffy curl ending in the glowing orb
    for k, (p, s, bone) in enumerate((((0.015, 0.085, 0.175), 0.035, "tail.1"), ((0.045, 0.13, 0.185), 0.04, "tail.1"),
                                     ((0.085, 0.17, 0.17), 0.04, "tail.2"))):
        add(shape(f"tail_{k}", sphere(10, 6), fur_shade if k == 2 else fur, p, (s, s, s)), bone)
    add(shape("tail_orb", sphere(16, 10), orb, (0.12, 0.2, 0.095), (0.078, 0.078, 0.078)), "tail.2")
    add(shape("tail_core", sphere(8, 6), core, (0.12, 0.2, 0.095), (0.03, 0.03, 0.03)), "tail.2")

    quads = []
    for i, name in enumerate(FACES):
        ob = face_patch(f"face_{name}", faces_m, i)
        to_bone(arm_ob, ob, "head")
        quads.append(ob)
        objs.append(ob)
    return objs, quads


# --------------------------------------------------------------------------- animation
def W(x=0.0, y=0.0, z=0.0):
    """World-axis (x, y, z) -> bone-local (x, z, -y): every bone is rolled 0 and points up."""
    return (x, z, -y)


def deg(t):
    return tuple(math.radians(a) for a in t)


def pose_key(arm_ob, frame, pose):
    for pb in arm_ob.pose.bones:
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)
    for bone, spec in pose.items():
        pb = arm_ob.pose.bones[bone]
        if "rot" in spec:
            pb.rotation_euler = deg(W(*spec["rot"]))
        if "loc" in spec:
            pb.location = W(*spec["loc"])
    for pb in arm_ob.pose.bones:
        pb.keyframe_insert("rotation_euler", frame=frame)
        pb.keyframe_insert("location", frame=frame)


def make_action(arm_ob, name, keys):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm_ob.animation_data_create()
    arm_ob.animation_data.action = act
    for frame, pose in keys:
        pose_key(arm_ob, frame, pose)
    arm_ob.animation_data.action = None
    push_track(arm_ob, name, act)


def push_track(ob, track_name, act):
    """The glTF exporter's ACTIONS mode reads NLA tracks; tracks sharing a name merge into one animation."""
    ob.animation_data_create()
    tr = ob.animation_data.nla_tracks.new()
    tr.name = track_name
    tr.strips.new(track_name, int(act.frame_range[0]), act)


def body_actions(arm_ob):
    s = math.sin
    # idle: breathing and a slow tail sway (48 frames)
    idle = []
    for f, ph in ((1, 0), (13, 90), (25, 180), (37, 270), (49, 360)):
        a = math.radians(ph)
        idle.append((f, {"chest": {"rot": (2 * s(a), 0, 0)}, "head": {"rot": (-2 * s(a), 0, 3 * s(a))},
                         "tail.1": {"rot": (0, 0, 12 * s(a))}, "tail.2": {"rot": (0, 0, 18 * s(a))},
                         "ear.L": {"rot": (0, -4 * s(a), 0)}, "ear.R": {"rot": (0, 4 * s(a), 0)}}))
    make_action(arm_ob, "idle", idle)

    def gait(name, frames, leg, lean, bob, arms):
        n = frames
        keys = []
        for i in range(5):
            f = 1 + i * n // 4
            a = 2 * math.pi * i / 4
            keys.append((f, {
                "thigh.L": {"rot": (leg * s(a), 0, 0)}, "thigh.R": {"rot": (-leg * s(a), 0, 0)},
                "shin.L": {"rot": (max(0, -leg * s(a + 1.2)) * 1.1, 0, 0)}, "shin.R": {"rot": (max(0, leg * s(a + 1.2)) * 1.1, 0, 0)},
                "upper_arm.L": {"rot": (-arms * s(a), 0, 0)}, "upper_arm.R": {"rot": (arms * s(a), 0, 0)},
                "spine": {"rot": (lean, 0, 0)}, "root": {"loc": (0, 0, bob * abs(s(a)))},
                "tail.1": {"rot": (0, 0, 15 * s(a))}, "tail.2": {"rot": (0, 0, -20 * s(a))}}))
        make_action(arm_ob, name, keys)

    gait("walk", 24, 30, 3, 0.01, 25)
    gait("run", 16, 55, 14, 0.035, 60)

    make_action(arm_ob, "wave", [
        (1, {}),
        (8, {"upper_arm.R": {"rot": (0, 150, 0)}, "forearm.R": {"rot": (0, 0, 0)}}),
        (14, {"upper_arm.R": {"rot": (0, 150, 0)}, "forearm.R": {"rot": (0, 25, 0)}, "head": {"rot": (0, 0, 8)}}),
        (20, {"upper_arm.R": {"rot": (0, 150, 0)}, "forearm.R": {"rot": (0, -25, 0)}}),
        (26, {"upper_arm.R": {"rot": (0, 150, 0)}, "forearm.R": {"rot": (0, 25, 0)}}),
        (32, {"upper_arm.R": {"rot": (0, 150, 0)}, "forearm.R": {"rot": (0, -25, 0)}}),
        (40, {}),
    ])
    point = {"upper_arm.R": {"rot": (-90, 0, 0)}, "chest": {"rot": (0, 0, 15)}, "head": {"rot": (0, 0, 20)}}
    make_action(arm_ob, "point", [(1, {}), (10, point), (30, point), (40, {})])
    make_action(arm_ob, "jump", [
        (1, {}),
        (6, {"hips": {"loc": (0, 0, -0.06)}, "thigh.L": {"rot": (-40, 0, 0)}, "thigh.R": {"rot": (-40, 0, 0)}, "shin.L": {"rot": (60, 0, 0)}, "shin.R": {"rot": (60, 0, 0)}}),
        (12, {"root": {"loc": (0, 0, 0.28)}, "upper_arm.L": {"rot": (0, -140, 0)}, "upper_arm.R": {"rot": (0, 140, 0)}}),
        (18, {"root": {"loc": (0, 0, 0.28)}, "upper_arm.L": {"rot": (0, -140, 0)}, "upper_arm.R": {"rot": (0, 140, 0)}}),
        (24, {"hips": {"loc": (0, 0, -0.05)}, "thigh.L": {"rot": (-35, 0, 0)}, "thigh.R": {"rot": (-35, 0, 0)}, "shin.L": {"rot": (50, 0, 0)}, "shin.R": {"rot": (50, 0, 0)}}),
        (30, {}),
    ])
    sit = {"hips": {"loc": (0, 0, -0.10)}, "thigh.L": {"rot": (-90, 0, 0)}, "thigh.R": {"rot": (-90, 0, 0)},
           "shin.L": {"rot": (90, 0, 0)}, "shin.R": {"rot": (90, 0, 0)}, "upper_arm.L": {"rot": (-25, 0, 0)}, "upper_arm.R": {"rot": (-25, 0, 0)}}
    sit2 = dict(sit, chest={"rot": (2, 0, 0)}, tail_dummy=None)
    sit2.pop("tail_dummy")
    make_action(arm_ob, "sit", [(1, sit), (25, sit2), (49, sit)])
    float_keys = []
    for i, f in enumerate((1, 13, 25, 37, 49)):
        a = 2 * math.pi * i / 4
        float_keys.append((f, {"root": {"loc": (0, 0, 0.10 + 0.04 * s(a))}, "upper_arm.L": {"rot": (0, -35, 0)}, "upper_arm.R": {"rot": (0, 35, 0)},
                               "thigh.L": {"rot": (-10, 0, 0)}, "thigh.R": {"rot": (-10, 0, 0)}, "tail.1": {"rot": (0, 0, 18 * s(a))}, "tail.2": {"rot": (0, 0, 24 * s(a))}}))
    make_action(arm_ob, "float", float_keys)
    tech = lambda t: {"upper_arm.L": {"rot": (-60, 0, 0)}, "upper_arm.R": {"rot": (-60, 0, 0)}, "forearm.L": {"rot": (-40, 0, 0)},
                      "forearm.R": {"rot": (-40 - t, 0, 0)}, "head": {"rot": (25, 0, 0)}, "chest": {"rot": (5, 0, 0)}}
    make_action(arm_ob, "use_tech", [(1, {}), (10, tech(0)), (16, tech(15)), (22, tech(0)), (28, tech(15)), (34, tech(0)), (44, {})])
    zz = lambda b: {"head": {"rot": (25, 25, 0)}, "chest": {"rot": (6 + b, 0, 0)}, "upper_arm.L": {"rot": (0, -10, 0)}, "upper_arm.R": {"rot": (0, 10, 0)}}
    make_action(arm_ob, "sleep", [(1, zz(0)), (25, zz(-3)), (49, zz(0))])


def face_actions(quads):
    # The exporter reads the rest pose from the NLA evaluation, where the last track wins,
    # so face_happy goes last: the exported rest state is happy = 1, the other 11 = 0.
    for name in [f for f in FACES if f != "happy"] + ["happy"]:
        for q in quads:
            act = bpy.data.actions.new(f"fx_{name}_{q.name}")
            act.use_fake_user = True
            q.animation_data_create()
            q.animation_data.action = act
            s = 1.0 if q.name == f"face_{name}" else 0.0
            for frame in (1, 12):
                q.scale = (s, s, s)
                q.keyframe_insert("scale", frame=frame)
            q.animation_data.action = None
            push_track(q, f"face_{name}", act)
    for q in quads:
        s = 1.0 if q.name == "face_happy" else 0.0
        q.scale = (s, s, s)


# --------------------------------------------------------------------------- export
def export(path, **kw):
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_image_format="AUTO", **kw)


def build_tablet():
    clear_objects()
    ob = part("tablet", box(), material("tablet", (0.08, 0.09, 0.12, 1), roughness=0.4), (0, 0, 0.1), (0.14, 0.01, 0.2))
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    export(os.path.join(MODELS, "virvi-tablet.glb"), export_animations=False)


def render_previews(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    for e in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try:
            scene.render.engine = e
            break
        except TypeError:
            continue
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.12, 0.13, 0.22, 1)
    bg.inputs["Strength"].default_value = 0.6
    scene.world = world
    try:
        scene.eevee.use_bloom = True
    except Exception:
        pass
    for name, loc, energy in (("key", (1.2, -1.6, 1.8), 60), ("fill", (-1.6, -1.0, 1.0), 25), ("rim", (0.0, 1.8, 1.6), 35)):
        light = bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA"))
        light.data.energy = energy
        light.data.size = 1.0
        light.location = loc
        light.rotation_euler = (Vector((0, 0, 0.4)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(light)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = 70
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_x = scene.render.resolution_y = 700
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Standard"
    target = Vector((0, 0.03, 0.38))
    for name, d in (("front", (0, -1, 0.12)), ("three_quarter", (0.75, -0.75, 0.18)), ("side", (1, 0, 0.1)), ("back", (0, 1, 0.12))):
        cam.location = target + Vector(d).normalized() * 2.0
        cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(out_dir, f"virvi_{name}.png")
        bpy.ops.render.render(write_still=True)


def main():
    arm_ob = build_armature()
    objs, quads = build_meshes(arm_ob)
    body_actions(arm_ob)
    face_actions(quads)
    bpy.ops.object.select_all(action="DESELECT")
    for o in [arm_ob] + objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = arm_ob
    export(os.path.join(MODELS, "virvi.glb"), export_animations=True, export_animation_mode="ACTIONS", export_merge_animation="NLA_TRACK", export_force_sampling=True)
    if PREVIEW:
        for o in bpy.data.objects:
            if o.animation_data:
                for tr in o.animation_data.nla_tracks:
                    tr.mute = True
        for pb in arm_ob.pose.bones:
            pb.rotation_euler = (0, 0, 0)
            pb.location = (0, 0, 0)
        for q in quads:
            s = 1.0 if q.name == "face_happy" else 0.0
            q.scale = (s, s, s)
        scene.frame_set(1)
        render_previews(PREVIEW)
    build_tablet()


main()
