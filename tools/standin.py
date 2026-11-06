"""Stand-in Virvi: a placeholder character until the real one is modelled.

Run headless:  "/Applications/Blender 4.4.app/Contents/MacOS/Blender" -b -P tools/standin.py
Writes models/virvi.glb, models/virvi-faces.png and models/virvi-tablet.glb, following the
character contract (bones, 10 body actions, 12 face quads + 12 face_* actions, 4x3 face atlas).
"""
import math
import os
import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(ROOT, "models")
ATLAS = os.path.join(MODELS, "virvi-faces.png")
os.makedirs(MODELS, exist_ok=True)

FACES = ["happy", "excited", "curious", "wink", "laughing", "surprised",
         "determined", "thinking", "silly", "proud", "sad", "sleepy"]
INK = (0.10, 0.07, 0.16, 1.0)
PINK = (0.95, 0.35, 0.5, 1.0)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24


def clear_objects():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


# --------------------------------------------------------------------------- face atlas
def mesh_obj(name, verts, faces, color):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new(name, me)
    ob.color = color
    scene.collection.objects.link(ob)
    return ob


def disc(cx, cy, rx, ry, color=INK, n=20):
    verts = [(cx, cy, 0)] + [(cx + rx * math.cos(2 * math.pi * i / n), cy + ry * math.sin(2 * math.pi * i / n), 0) for i in range(n)]
    faces = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
    return mesh_obj("disc", verts, faces, color)


def stroke(points, w=0.045, color=INK):
    verts, faces = [], []
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        dx, dy = x1 - x0, y1 - y0
        ln = math.hypot(dx, dy) or 1
        nx, ny = -dy / ln * w / 2, dx / ln * w / 2
        i = len(verts)
        verts += [(x0 + nx, y0 + ny, 0), (x1 + nx, y1 + ny, 0), (x1 - nx, y1 - ny, 0), (x0 - nx, y0 - ny, 0)]
        faces.append((i, i + 1, i + 2, i + 3))
    return mesh_obj("stroke", verts, faces, color)


def curve(cx, cy, hw, d, w=0.045, n=14):
    """A smile for d > 0 (ends up), a frown for d < 0."""
    pts = [(cx + hw * (2 * i / n - 1), cy - d * (1 - (2 * i / n - 1) ** 2)) for i in range(n + 1)]
    return stroke(pts, w)


def draw_face(name, cx, cy):
    ex, ey = 0.19, cy + 0.08
    my = cy - 0.14
    eyes_open = lambda s=0.065: (disc(cx - ex, ey, s, s), disc(cx + ex, ey, s, s))
    eyes_happy = lambda: (curve(cx - ex, ey - 0.03, 0.07, -0.06), curve(cx + ex, ey - 0.03, 0.07, -0.06))
    eyes_flat = lambda: (stroke([(cx - ex - 0.07, ey), (cx - ex + 0.07, ey)]), stroke([(cx + ex - 0.07, ey), (cx + ex + 0.07, ey)]))
    if name == "happy":
        eyes_open(); curve(cx, my, 0.14, 0.07)
    elif name == "excited":
        eyes_open(0.085); disc(cx, my - 0.02, 0.09, 0.07)
    elif name == "curious":
        disc(cx - ex, ey, 0.05, 0.05); disc(cx + ex, ey, 0.085, 0.085)
        stroke([(cx + ex - 0.08, ey + 0.14), (cx + ex + 0.08, ey + 0.19)]); disc(cx + 0.04, my, 0.04, 0.05)
    elif name == "wink":
        disc(cx - ex, ey, 0.065, 0.065); stroke([(cx + ex - 0.07, ey), (cx + ex + 0.07, ey)]); curve(cx, my, 0.14, 0.07)
    elif name == "laughing":
        eyes_happy(); disc(cx, my - 0.02, 0.12, 0.08)
    elif name == "surprised":
        eyes_open(0.09); disc(cx, my - 0.03, 0.05, 0.07)
    elif name == "determined":
        eyes_open(0.055)
        stroke([(cx - ex - 0.09, ey + 0.17), (cx - ex + 0.08, ey + 0.1)]); stroke([(cx + ex + 0.09, ey + 0.17), (cx + ex - 0.08, ey + 0.1)])
        stroke([(cx - 0.1, my), (cx + 0.1, my)])
    elif name == "thinking":
        eyes_open(0.055); stroke([(cx + ex - 0.08, ey + 0.14), (cx + ex + 0.08, ey + 0.16)])
        stroke([(cx + 0.02, my), (cx + 0.14, my + 0.03)])
    elif name == "silly":
        disc(cx - ex, ey, 0.04, 0.04); disc(cx + ex, ey + 0.02, 0.09, 0.09)
        curve(cx, my, 0.14, 0.06); disc(cx + 0.05, my - 0.1, 0.05, 0.07, PINK)
    elif name == "proud":
        curve(cx - ex, ey - 0.02, 0.07, -0.06); curve(cx + ex, ey - 0.02, 0.07, -0.06); curve(cx, my, 0.13, 0.05)
    elif name == "sad":
        eyes_open(); curve(cx, my - 0.04, 0.11, -0.07)
    elif name == "sleepy":
        eyes_flat(); disc(cx, my - 0.01, 0.04, 0.045)


def build_atlas():
    clear_objects()
    for i, name in enumerate(FACES):
        row, col = divmod(i, 4)
        cx, cy = col - 1.5, 1 - row
        draw_face(name, cx, cy + 0.12)
        txt = bpy.data.curves.new("t_" + name, "FONT")
        txt.body = name
        txt.size = 0.15
        txt.align_x = "CENTER"
        to = bpy.data.objects.new("t_" + name, txt)
        to.location = (cx, cy - 0.4, 0)
        to.color = INK
        scene.collection.objects.link(to)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 4
    cam.location = (0, 0, 5)
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 512, 384
    scene.render.resolution_percentage = 100
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.display.shading.light = "FLAT"
    scene.display.shading.color_type = "OBJECT"
    scene.display.render_aa = "8"
    scene.view_settings.view_transform = "Standard"
    scene.render.filepath = ATLAS
    bpy.ops.render.render(write_still=True)
    clear_objects()


# --------------------------------------------------------------------------- materials
def material(name, color, emission=0.0, roughness=0.8):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = color
    b.inputs["Roughness"].default_value = roughness
    if emission:
        b.inputs["Emission Color"].default_value = color
        b.inputs["Emission Strength"].default_value = emission
    return m


def face_material():
    m = bpy.data.materials.new("virvi_faces")
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(ATLAS)
    tex.image.pack()
    tex.interpolation = "Closest"
    nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], b.inputs["Alpha"])
    b.inputs["Roughness"].default_value = 1.0
    try:
        m.blend_method = "BLEND"
    except Exception:
        pass
    return m


# --------------------------------------------------------------------------- armature
# (name, parent, head, tail) in Blender coordinates: Z up, the character faces -Y (glTF +Z).
BONES = [
    ("root", None, (0, 0, 0), (0, 0, 0.05)),
    ("hips", "root", (0, 0, 0.22), (0, 0, 0.30)),
    ("spine", "hips", (0, 0, 0.30), (0, 0, 0.38)),
    ("chest", "spine", (0, 0, 0.38), (0, 0, 0.46)),
    ("neck", "chest", (0, 0, 0.46), (0, 0, 0.50)),
    ("head", "neck", (0, 0, 0.50), (0, 0, 0.66)),
    ("ear.L", "head", (0.05, 0, 0.62), (0.07, 0, 0.76)),
    ("ear.R", "head", (-0.05, 0, 0.62), (-0.07, 0, 0.76)),
    ("upper_arm.L", "chest", (0.11, 0, 0.44), (0.14, 0, 0.37)),
    ("forearm.L", "upper_arm.L", (0.14, 0, 0.37), (0.15, 0, 0.30)),
    ("hand.L", "forearm.L", (0.15, 0, 0.30), (0.15, 0, 0.26)),
    ("upper_arm.R", "chest", (-0.11, 0, 0.44), (-0.14, 0, 0.37)),
    ("forearm.R", "upper_arm.R", (-0.14, 0, 0.37), (-0.15, 0, 0.30)),
    ("hand.R", "forearm.R", (-0.15, 0, 0.30), (-0.15, 0, 0.26)),
    ("thigh.L", "hips", (0.05, 0, 0.24), (0.05, 0, 0.14)),
    ("shin.L", "thigh.L", (0.05, 0, 0.14), (0.05, 0, 0.06)),
    ("foot.L", "shin.L", (0.05, 0, 0.06), (0.05, -0.06, 0.02)),
    ("thigh.R", "hips", (-0.05, 0, 0.24), (-0.05, 0, 0.14)),
    ("shin.R", "thigh.R", (-0.05, 0, 0.14), (-0.05, 0, 0.06)),
    ("foot.R", "shin.R", (-0.05, 0, 0.06), (-0.05, -0.06, 0.02)),
    ("tail.1", "hips", (0, 0.06, 0.26), (0, 0.15, 0.28)),
    ("tail.2", "tail.1", (0, 0.15, 0.28), (0, 0.22, 0.34)),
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


def build_meshes(arm_ob):
    body_m = material("virvi_body", (0.62, 0.50, 0.95, 1), roughness=0.7)
    ear_m = material("virvi_ear", (0.95, 0.60, 0.80, 1))
    limb_m = material("virvi_limb", (0.50, 0.40, 0.85, 1))
    orb_m = material("virvi_orb", (0.3, 0.95, 1.0, 1), emission=4.0, roughness=0.3)
    face_m = face_material()
    objs = []

    def add(ob, bone):
        to_bone(arm_ob, ob, bone)
        objs.append(ob)
        return ob

    add(part("body", capsule(half=0.045), body_m, (0, 0, 0.34), (0.125, 0.10, 0.125)), "chest")
    add(part("head_mesh", sphere(16, 10), body_m, (0, 0, 0.575), (0.095, 0.09, 0.09)), "head")
    for side, sx in (("L", 1), ("R", -1)):
        add(part(f"ear_{side}", cone(8), ear_m, (sx * 0.06, 0, 0.69), (0.025, 0.012, 0.14)), f"ear.{side}")
        add(part(f"arm_{side}", cylinder(), limb_m, (sx * 0.145, 0, 0.34), (0.022, 0.022, 0.16)), f"upper_arm.{side}")
        add(part(f"leg_{side}", cylinder(), limb_m, (sx * 0.05, 0, 0.14), (0.03, 0.03, 0.24)), f"thigh.{side}")
        add(part(f"foot_{side}", box(), limb_m, (sx * 0.05, -0.02, 0.02), (0.05, 0.10, 0.04)), f"foot.{side}")
    add(part("tail_orb", sphere(8, 6), orb_m, (0, 0.23, 0.35), (0.04, 0.04, 0.04)), "tail.2")
    add(part("tail_stem", cone(6), body_m, (0, 0.14, 0.28), (0.02, 0.02, 0.10)), "tail.1")
    quads = []
    for i, name in enumerate(FACES):
        row, col = divmod(i, 4)
        u0, u1, v1, v0 = col / 4, (col + 1) / 4, 1 - row / 3, 1 - (row + 1) / 3
        w = 0.07
        y = -0.092
        zc = 0.575
        me = bpy.data.meshes.new(f"face_{name}")
        me.from_pydata([(-w, y, zc - w), (w, y, zc - w), (w, y, zc + w), (-w, y, zc + w)], [], [(0, 1, 2, 3)])
        uv = me.uv_layers.new(name="UVMap")
        for li, (u, v) in zip(range(4), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
            uv.data[li].uv = (u, v)
        me.materials.append(face_m)
        ob = bpy.data.objects.new(f"face_{name}", me)
        scene.collection.objects.link(ob)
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


def main():
    build_atlas()
    arm_ob = build_armature()
    objs, quads = build_meshes(arm_ob)
    body_actions(arm_ob)
    face_actions(quads)
    bpy.ops.object.select_all(action="DESELECT")
    for o in [arm_ob] + objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = arm_ob
    export(os.path.join(MODELS, "virvi.glb"), export_animations=True, export_animation_mode="ACTIONS", export_merge_animation="NLA_TRACK", export_force_sampling=True)
    build_tablet()


main()
