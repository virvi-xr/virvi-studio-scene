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
ANIM = ARGS[ARGS.index("--anim") + 1] if "--anim" in ARGS else None  # contact-sheet frames of every body clip
ANIM_CLIPS = ARGS[ARGS.index("--clips") + 1].split(",") if "--clips" in ARGS else None
NO_EXPORT = "--no-export" in ARGS
ANIM_HEAD = "--anim-head" in ARGS  # frame the contact sheet on the head (to check the ears)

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
    # the tail bones follow TAIL_PATH: tail.2 starts where its half of the tail mesh does
    ("tail.1", "hips", (0, 0.07, 0.17), (0.0688, 0.1775, 0.15)),
    ("tail.2", "tail.1", (0.0688, 0.1775, 0.15), (0.17, 0.15, 0.1)),
]

# The tail's centre line (a cubic Bezier): out of the back, up, round to Virvi's left and down to the orb
TAIL_PATH = ((0, 0.05, 0.17), (0.01, 0.19, 0.2), (0.12, 0.22, 0.09), (0.17, 0.15, 0.1))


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


def finish(ob, smooth=True):
    """Replace ob's data with its evaluated mesh (modifiers applied), shaded smooth."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(old)
    for p in me.polygons:
        p.use_smooth = smooth


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def blob(name, parts, mat, tris, voxel=0.005, smooth_iter=6, fix=None):
    """One soft surface from overlapping primitives: joined, voxel-remeshed (so they fuse with no seams), smoothed, then
    decimated to about `tris` triangles. parts: (builder, location, scale, rotation). fix(verts) runs before decimating."""
    obs = [shape(f"{name}_p{i}", b, mat, loc, sc, rot) for i, (b, loc, sc, rot) in enumerate(parts)]
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    r = ob.modifiers.new("remesh", "REMESH")
    r.mode = "VOXEL"
    r.voxel_size = voxel
    s = ob.modifiers.new("smooth", "SMOOTH")
    s.factor = 0.6
    s.iterations = smooth_iter
    finish(ob)
    if fix:
        fix(ob.data.vertices)
    d = ob.modifiers.new("decimate", "DECIMATE")
    d.ratio = min(1.0, tris / max(1, tri_count(ob)))
    finish(ob)
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    return ob


def tube(name, pts, radii, mat, seg=10, fluff=0.1, phase=0.0):
    """A tube through pts (each ring perpendicular to the path) with the given radius per point, ends capped. `fluff`
    ripples the radius around each ring like clumps of fur."""
    bm = bmesh.new()
    rings = []
    up = Vector((0, 0, 1))
    for j, p in enumerate(pts):
        p = Vector(p)
        t = (Vector(pts[min(j + 1, len(pts) - 1)]) - Vector(pts[max(j - 1, 0)])).normalized()
        side = t.cross(up)
        if side.length < 1e-4:
            side = t.cross(Vector((1, 0, 0)))
        side.normalize()
        n = side.cross(t).normalized()
        ring = []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            r = radii[j] * (1 + fluff * math.sin(4 * a + 2.1 * j + phase))
            ring.append(bm.verts.new(p + (side * math.cos(a) + n * math.sin(a)) * r))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    for ring, p in ((rings[0], pts[0]), (rings[-1], pts[-1])):
        c = bm.verts.new(Vector(p))
        for i in range(seg):
            bm.faces.new((c, ring[(i + 1) % seg], ring[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob


def bezier(p0, p1, p2, p3, n):
    out = []
    for i in range(n + 1):
        t = i / n
        out.append(tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d for a, b, c, d in zip(p0, p1, p2, p3)))
    return out


def ear_leaf(seg=10, rings=7, buried=0.35):
    """A big cupped leaf of an ear, z 0 (where it meets the head) to 1 (the tip), flattened front to back. It starts
    `buried` below 0 so its base stays inside the head however the ear turns."""
    def build(bm):
        prev = None
        for j in range(rings + 1):
            t = j / rings
            z = -buried + (1 + buried) * t
            w = max(0.0, (1 - t)) ** 0.8 * (1 + 0.7 * t)  # wide base, a bulge, a pointed tip
            ring = []
            for i in range(seg):
                a = 2 * math.pi * i / seg
                x, y = math.cos(a) * w, math.sin(a) * w * 0.35
                if y < 0:
                    y *= 0.4  # the front is shallower: a cup
                ring.append(bm.verts.new((x * (1 - 0.15 * t), y + 0.25 * t * t, z)))
            if prev:
                for i in range(seg):
                    bm.faces.new((prev[i], prev[(i + 1) % seg], ring[(i + 1) % seg], ring[i]))
            else:
                bm.faces.new(list(reversed(ring)))
            prev = ring
        tip = bm.verts.new((0, 0.25, 1.0))
        for i in range(seg):
            bm.faces.new((prev[i], prev[(i + 1) % seg], tip))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return build


def cone(seg=8):
    return lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=1.0, radius2=0.0, depth=1.0)


def keep_face_round(verts):
    """Where the face patches sit, hold the fused head on (just inside) its ellipsoid so the painted face never sinks."""
    for v in verts:
        d = v.co - HEAD_C
        n = Vector((d.x / HEAD_R.x, d.y / HEAD_R.y, d.z / HEAD_R.z))
        r = n.length
        if r < 1e-6:
            continue
        az = math.degrees(math.atan2(n.x, -n.y))
        el = math.degrees(math.asin(max(-1, min(1, n.z / r))))
        if abs(az) < 58 and -42 < el < 32 and r > 0.985:
            k = 0.985 / r
            v.co = HEAD_C + Vector((d.x * k, d.y * k, d.z * k))


def build_meshes(arm_ob):
    fur = material("virvi_fur", (0.95, 0.95, 0.98, 1), roughness=0.9)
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

    # head: one fused surface: the round head, swept cheek ruffs, a crest of fur on top, a soft nape
    parts = [(sphere(24, 16), tuple(HEAD_C), tuple(HEAD_R), (0, 0, 0))]
    for sx in (1, -1):
        for dz, ang, length, r, dy in ((-0.015, 78, 0.11, 0.055, 0.0), (-0.06, 100, 0.12, 0.058, 0.01), (-0.1, 124, 0.095, 0.048, 0.0),
                                       (0.035, 58, 0.075, 0.042, 0.015), (-0.04, 90, 0.1, 0.05, 0.05)):
            # a cone pointing out and down from the side of the head; its base sits inside the head
            parts.append((cone(8), (sx * (0.13 + length * 0.35 * math.sin(math.radians(ang))), dy, HEAD_C.z + dz - length * 0.35 * math.cos(math.radians(ang)) * 0.5),
                          (r, r * 0.8, length), (0, sx * ang, 0)))
    for dx, ang, h in ((0, -12, 0.07), (0.035, 20, 0.055), (-0.035, -38, 0.05)):
        parts.append((cone(8), (dx, -0.02, HEAD_C.z + 0.14), (0.03, 0.026, h), (-25, ang, 0)))
    parts.append((sphere(12, 8), (0, 0.06, HEAD_C.z - 0.08), (0.13, 0.08, 0.07), (0, 0, 0)))
    add(blob("head_mesh", parts, fur, 720, voxel=0.0045, smooth_iter=5, fix=keep_face_round), "head")

    # ears: big cupped leaves rooted in the head (their bases buried, so a wiggle never opens a gap), each with a
    # glowing inner and a tuft of white fur at the root that moves with the ear
    for side, sx in (("L", 1), ("R", -1)):
        base = (sx * 0.095, 0.01, 0.585)
        tilt = (6, sx * 24, 0)
        add(shape(f"ear_{side}", ear_leaf(10, 7), ear, base, (0.11, 0.05, 0.22), tilt), f"ear.{side}")
        add(shape(f"ear_in_{side}", ear_leaf(8, 5, buried=0.0), ear_in, (base[0] + sx * 0.003, base[1] - 0.012, base[2] + 0.02), (0.075, 0.02, 0.17), tilt), f"ear.{side}")
        add(blob(f"ear_fluff_{side}", [
            (cone(6), (base[0] + sx * 0.012, base[1] - 0.02, base[2] + 0.03), (0.03, 0.02, 0.07), (-10, sx * 8, 0)),
            (cone(6), (base[0] - sx * 0.02, base[1] - 0.018, base[2] + 0.02), (0.026, 0.02, 0.06), (-10, -sx * 18, 0)),
            (sphere(8, 6), (base[0], base[1] - 0.005, base[2]), (0.05, 0.03, 0.03), (0, 0, 0)),
        ], fur, 70, voxel=0.004, smooth_iter=3), f"ear.{side}")

    # body: the jacket fused with its hood roll and puffy shoulders (no collar ring), the black shirt and V in front
    hood = lambda bm: (torus(0.058, 0.024, 16, 6)(bm), bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < -0.02], context="VERTS"))
    add(blob("jacket", [
        (capsule(14, 8, half=0.45, taper=0.22), (0, 0, 0.245), (0.078, 0.064, 0.066), (0, 0, 0)),
        (hood, (0, 0.012, 0.325), (1, 1, 1), (0, 0, 0)),
        (sphere(10, 6), (0.072, 0, 0.3), (0.038, 0.036, 0.032), (0, 0, 0)),
        (sphere(10, 6), (-0.072, 0, 0.3), (0.038, 0.036, 0.032), (0, 0, 0)),
    ], sleeve, 340, voxel=0.005, smooth_iter=4), "chest")
    add(shape("shirt", sphere(12, 8), jacket, (0, -0.044, 0.255), (0.048, 0.03, 0.06)), "chest")
    for sx in (1, -1):
        add(shape(f"edge_{sx}", sphere(6, 4), glow, (sx * 0.049, -0.06, 0.25), (0.004, 0.004, 0.055)), "chest")
    add(shape("logo", flat([(-0.03, -0.0745, 0.292), (0.03, -0.0745, 0.292), (0, -0.0745, 0.245)]), glow, smooth=False), "chest")
    add(shape("pack", sphere(10, 6), jacket, (0, 0.085, 0.255), (0.07, 0.04, 0.065)), "chest")
    add(shape("pack_stripe", sphere(6, 4), glow, (0, 0.122, 0.255), (0.045, 0.006, 0.012)), "chest")
    add(shape("shorts", capsule(12, 6, half=0.2), sleeve, (0, 0, 0.155), (0.085, 0.068, 0.04)), "hips")

    # arms: puffy sleeves, black cuffs with a glowing ring, mitten paws with a thumb
    for side, sx in (("L", 1), ("R", -1)):
        add(shape(f"sleeve_{side}", capsule(10, 6, half=0.6, taper=0.2), sleeve, (sx * 0.108, -0.005, 0.262), (0.03, 0.03, 0.031), (0, sx * 14, 0)), f"upper_arm.{side}")
        add(shape(f"cuff_{side}", torus(0.024, 0.011, 10, 4), jacket, (sx * 0.12, -0.005, 0.218), (1, 1, 1), (0, sx * 12, 0)), f"forearm.{side}")
        add(shape(f"cuff_glow_{side}", torus(0.027, 0.003, 10, 3), glow, (sx * 0.12, -0.005, 0.211), (1, 1, 1), (0, sx * 12, 0)), f"forearm.{side}")
        add(blob(f"paw_{side}", [
            (sphere(10, 6), (sx * 0.124, -0.008, 0.188), (0.028, 0.025, 0.031), (0, 0, 0)),
            (sphere(8, 5), (sx * 0.112, -0.03, 0.195), (0.011, 0.011, 0.014), (0, 0, 0)),
        ], fur, 90, voxel=0.0035, smooth_iter=2), f"hand.{side}")
        add(shape(f"pad_{side}", sphere(6, 4), glow, (sx * 0.126, -0.032, 0.182), (0.012, 0.004, 0.011)), f"hand.{side}")

    # legs and chunky sneakers: a toe cap and heel fused onto the shoe, a white band, a glowing sole
    for side, sx in (("L", 1), ("R", -1)):
        add(shape(f"leg_{side}", capsule(8, 4, half=0.8), fur, (sx * 0.05, 0, 0.1), (0.031, 0.031, 0.03)), f"thigh.{side}")
        add(blob(f"shoe_{side}", [
            (sphere(12, 6), (sx * 0.055, -0.012, 0.042), (0.048, 0.07, 0.036), (0, 0, 0)),
            (sphere(10, 6), (sx * 0.055, -0.06, 0.032), (0.044, 0.04, 0.03), (0, 0, 0)),
            (sphere(8, 5), (sx * 0.055, 0.04, 0.036), (0.04, 0.03, 0.032), (0, 0, 0)),
        ], jacket, 150, voxel=0.004, smooth_iter=3), f"foot.{side}")
        add(shape(f"shoe_band_{side}", sphere(10, 5), sleeve, (sx * 0.055, -0.006, 0.068), (0.042, 0.058, 0.018)), f"foot.{side}")
        add(shape(f"sole_{side}", sphere(12, 4), glow, (sx * 0.055, -0.016, 0.01), (0.054, 0.088, 0.01)), f"foot.{side}")

    # tail: one big fluffy sweep (up and round to Virvi's left), split at the tail.2 joint, carrying a big orb
    path = bezier(TAIL_PATH[0], TAIL_PATH[1], TAIL_PATH[2], TAIL_PATH[3], 12)
    radius = [0.026 + 0.04 * math.sin(math.pi * min(1.0, 0.15 + i / 12 * 0.95)) ** 0.7 for i in range(13)]
    add(tube("tail_1", path[:7], radius[:7], fur, seg=11, fluff=0.16), "tail.1")
    add(tube("tail_2", path[6:], radius[6:], fur, seg=11, fluff=0.16, phase=12.6), "tail.2")
    add(shape("tail_joint", sphere(10, 6), fur, path[6], (radius[6] * 1.02,) * 3), "tail.1")
    tip = Vector(path[-1])
    orb_c = (tip.x + 0.06, tip.y - 0.01, 0.092)
    add(shape("tail_orb", sphere(14, 9), orb, orb_c, (0.09, 0.09, 0.09)), "tail.2")
    add(shape("tail_core", sphere(8, 6), core, orb_c, (0.032, 0.032, 0.032)), "tail.2")

    quads = []
    for i, name in enumerate(FACES):
        ob = face_patch(f"face_{name}", faces_m, i)
        to_bone(arm_ob, ob, "head")
        quads.append(ob)
        objs.append(ob)
    return objs, quads


# --------------------------------------------------------------------------- animation
# A pose is {bone: {"rot": (x, y, z), "loc": (x, y, z)}}, written in the armature's own axes whichever way the bone
# points, and applied in the parent's frame. Degrees about X (Virvi's left), Y (Virvi's back), Z (up):
#   spine, chest, neck, head: +x leans forward, +y tips the top towards Virvi's left, +z turns towards Virvi's left
#   a hanging limb: -x lifts it forward, +x swings it back; -y raises a left limb out sideways, +y a right one
#   ears: +y tips the left ear out (the right ear in), -x lays them back
#   tail (points back): +x lifts it, +z swings it towards Virvi's left
# loc is metres in the same axes. Every clip is sampled once per frame from a function of the frame number.
from mathutils import Euler, Quaternion

TAU = 2 * math.pi


def smooth(t):
    t = min(1.0, max(0.0, t))
    return t * t * t * (t * (t * 6 - 15) + 10)


def mix(*poses, k=1.0):
    """Adds poses together (the last one scaled by k when given)."""
    out = {}
    for i, p in enumerate(poses):
        w = k if (i == len(poses) - 1 and k != 1.0) else 1.0
        for bone, spec in p.items():
            o = out.setdefault(bone, {"rot": [0.0, 0.0, 0.0], "loc": [0.0, 0.0, 0.0]})
            for key in ("rot", "loc"):
                if key in spec:
                    for j in range(3):
                        o[key][j] += spec[key][j] * w
    return out


def lerp(a, b, t):
    return mix(mix(a, k=1.0 - t) if a else {}, mix(b, k=t) if b else {})


def keyed(keys, ease=smooth):
    """A function of the frame that eases between (frame, pose) keys."""
    def fn(f):
        if f <= keys[0][0]:
            return keys[0][1]
        for (f0, p0), (f1, p1) in zip(keys, keys[1:]):
            if f <= f1:
                return lerp(p0, p1, ease((f - f0) / (f1 - f0)))
        return keys[-1][1]
    return fn


def R(x=0.0, y=0.0, z=0.0):
    return {"rot": (x, y, z)}


def L(x=0.0, y=0.0, z=0.0):
    return {"loc": (x, y, z)}


def both(bone, x=0.0, y=0.0, z=0.0, mirror=True):
    """The same rotation on .L and .R, mirrored across the body (y and z flip on the right)."""
    s = -1 if mirror else 1
    return {f"{bone}.L": R(x, y, z), f"{bone}.R": R(x, s * y, s * z)}


# Arms resting a little in front, elbows soft: everything that isn't a pose of its own starts from here
STANCE = mix(both("upper_arm", -6, 10, 0), both("forearm", -14, 0, 0), both("hand", -8, 0, 0))


def push_track(ob, track_name, act):
    """The glTF exporter's ACTIONS mode reads NLA tracks; tracks sharing a name merge into one animation."""
    ob.animation_data_create()
    tr = ob.animation_data.nla_tracks.new()
    tr.name = track_name
    tr.strips.new(track_name, int(act.frame_range[0]), act)


def bake(arm_ob, name, frames, fn, base=STANCE):
    """Samples fn(frame) for frames 0..frames (the last equals the first for a loop) into an action named name."""
    rest = {b.name: b.matrix_local.to_quaternion() for b in arm_ob.data.bones}
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm_ob.animation_data_create()
    arm_ob.animation_data.action = act
    prev = {}
    for pb in arm_ob.pose.bones:
        pb.rotation_mode = "QUATERNION"
    for f in range(frames + 1):
        pose = mix(base, fn(f)) if base else fn(f)
        for pb in arm_ob.pose.bones:
            spec = pose.get(pb.name, {})
            r0 = rest[pb.name]
            rot = spec.get("rot", (0, 0, 0))
            qw = Euler(tuple(math.radians(a) for a in rot), "XYZ").to_quaternion()
            q = r0.inverted() @ qw @ r0
            if pb.name in prev and q.dot(prev[pb.name]) < 0:
                q.negate()
            prev[pb.name] = q.copy()
            pb.rotation_quaternion = q
            pb.location = r0.inverted() @ Vector(spec.get("loc", (0, 0, 0)))
            pb.keyframe_insert("rotation_quaternion", frame=f + 1)
            pb.keyframe_insert("location", frame=f + 1)
    for fc in act.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"
    arm_ob.animation_data.action = None
    push_track(arm_ob, name, act)
    CLIPS[name] = (act, frames)
    return act


CLIPS = {}


def body_actions(arm_ob):
    s, c = math.sin, math.cos

    def tail(a, amp=14, lift=0.0, lag=0.9):
        """A sway that travels down the tail."""
        return {"tail.1": R(lift, 0, amp * s(a)), "tail.2": R(lift * 0.6, 0, amp * 1.5 * s(a - lag))}

    def ears(a, amp=3.0, back=0.0):
        return {"ear.L": R(-back, amp * s(a), 0), "ear.R": R(-back, -amp * s(a + 0.4), 0)}

    def flick(f, at, side="L", width=4, amp=16):
        """A quick ear twitch centred on frame `at`."""
        d = abs(f - at)
        k = max(0.0, 1 - d / width)
        k = k * k * (3 - 2 * k)
        return {f"ear.{side}": R(0, (amp if side == "L" else -amp) * k, 0)}

    # idle (3 s): breathing, a slow weight shift, a look around, an ear twitch, the tail swaying
    N = 72
    def idle(f):
        a = TAU * f / N
        return mix(
            {"hips": L(0.006 * s(a), 0, 0.002 * s(2 * a)) | R(0, 2 * s(a), 0)},
            {"spine": R(0, -2.5 * s(a), 0), "chest": R(1.6 * s(2 * a), 0, 1.5 * s(a))},
            {"head": R(-1.5 * s(2 * a + 0.6), 4 * s(a + 0.8), 7 * s(a + 1.4))},
            both("upper_arm", 1.5 * s(2 * a), 0, 0), both("forearm", -2 * s(2 * a + 0.5), 0, 0),
            tail(a, 16), ears(2 * a, 2.5), flick(f, 50, "L"), flick(f, 56, "R", amp=10),
        )
    idle_n = N

    def gait(name, N, leg, knee, lean, bob, arm, elbow, head_comp, ear_back, twist):
        def fn(f):
            a = TAU * f / N
            out = {
                "root": L(0, 0, bob * (0.5 + 0.5 * c(2 * a)) - bob * 0.4),
                "hips": R(0, 0, twist * s(a)),
                "spine": R(lean, 0, 0), "chest": R(1.5 * c(2 * a), 0, -twist * 1.4 * s(a)),
                "head": R(-head_comp - 2 * c(2 * a), 0, twist * 0.5 * s(a)),
                "thigh.L": R(-leg * s(a), 0, 0), "thigh.R": R(leg * s(a), 0, 0),
                # the knee folds while the leg swings through (thigh moving forward)
                "shin.L": R(knee * max(0.0, c(a)) ** 1.5 + 4, 0, 0), "shin.R": R(knee * max(0.0, -c(a)) ** 1.5 + 4, 0, 0),
                "upper_arm.L": R(arm * s(a), 0, 0), "upper_arm.R": R(-arm * s(a), 0, 0),
                "forearm.L": R(-elbow - 0.3 * elbow * max(0.0, -s(a)), 0, 0), "forearm.R": R(-elbow - 0.3 * elbow * max(0.0, s(a)), 0, 0),
            }
            for side in ("L", "R"):
                t, k = out[f"thigh.{side}"]["rot"][0], out[f"shin.{side}"]["rot"][0]
                out[f"foot.{side}"] = R(-0.7 * (t + k), 0, 0)  # keep the sole roughly flat
            return mix(out, tail(a - 0.5, 16, lift=6 * c(2 * a)), ears(2 * a - 1.0, 3, ear_back))
        bake(arm_ob, name, N, fn, base=None)

    gait("walk", 24, 26, 42, 4, 0.012, 22, 18, 3, 4, 7)
    gait("run", 16, 48, 85, 16, 0.035, 55, 75, 13, 22, 10)

    # wave (2 s, once): a hop of anticipation, the right arm up and waving, the left foot kicking up behind
    up = mix({"upper_arm.R": R(-15, 85, 0), "forearm.R": R(-10, 58, 0), "hand.R": R(0, 10, 0), "spine": R(0, 6, 0), "head": R(-6, -8, -6),
              "upper_arm.L": R(-10, -18, 0), "thigh.L": R(6, 0, 0), "shin.L": R(55, 0, 0), "foot.L": R(-20, 0, 0)},
             ears(0, 0), {"ear.L": R(-5, 6, 0), "ear.R": R(-5, -6, 0)})
    wave_keys = keyed([
        (0, {}),
        (5, {"hips": L(0, 0, -0.012), "upper_arm.R": R(10, 15, 0), "forearm.R": R(-20, 0, 0), "spine": R(5, 0, 0)}),
        (11, up),
        (36, up),
        (46, {}),
    ])
    def wave(f):
        k = smooth((f - 10) / 3) * (1 - smooth((f - 34) / 4))
        a = TAU * (f - 11) / 8
        return mix(wave_keys(f), {"forearm.R": R(0, 28 * s(a) * k, 0), "hand.R": R(0, 25 * s(a - 0.6) * k, 0),
                                  "hips": L(0, 0, 0.006 * abs(s(a)) * k)}, tail(TAU * f / 12, 20 * k + 6))
    bake(arm_ob, "wave", 48, wave)

    # point (3 s loop): presenting the design, which stands 60 degrees to Virvi's right (virvi.ts turns it that way):
    # the right arm out towards it, the head back towards the visitor, a little bounce
    N = 72
    def point(f):
        a = TAU * f / N
        return mix(
            {"upper_arm.R": R(-25, 86, 34), "forearm.R": R(-5, 10, 0), "hand.R": R(-8, 0, 0),
             "upper_arm.L": R(-10, -25, 0), "forearm.L": R(-60, 0, 0), "hand.L": R(-10, 0, 0),
             "spine": R(3, 4, -4), "chest": R(2, 3, -4), "head": R(-6, -6, 10),
             "thigh.R": R(-10, 0, 0), "shin.R": R(8, 0, 0), "foot.R": R(2, 0, 0),
             "hips": L(0, 0, 0.004 * s(2 * a))},
            {"upper_arm.R": R(3 * s(2 * a), 0, 0), "head": R(0, 3 * s(a), 0), "chest": R(1.5 * s(2 * a + 1), 0, 0)},
            tail(a, 22), ears(2 * a, 3), flick(f, 30, "R"),
        )
    bake(arm_ob, "point", N, point)

    # jump (1.5 s, once): crouch, stretch, tuck at the top, land soft, back up
    crouch = mix({"hips": L(0, 0, -0.035), "spine": R(14, 0, 0), "head": R(-10, 0, 0)},
                 both("thigh", -50, 0, 0), both("shin", 85, 0, 0), both("foot", -35, 0, 0),
                 both("upper_arm", 35, 6, 0), both("forearm", -10, 0, 0), {"ear.L": R(-12, 8, 0), "ear.R": R(-12, -8, 0)},
                 {"tail.1": R(-15, 0, 0)})
    stretch = mix({"root": L(0, 0, 0.14), "spine": R(-6, 0, 0), "head": R(-12, 0, 0)},
                  both("upper_arm", -15, -95, 0), both("forearm", 0, -40, 0), both("foot", 25, 0, 0), {"tail.1": R(-25, 0, 0), "tail.2": R(-10, 0, 0)},
                  {"ear.L": R(-15, 0, 0), "ear.R": R(-15, 0, 0)})
    tuck = mix({"root": L(0, 0, 0.24), "spine": R(-4, 0, 0), "head": R(-8, 0, 0)},
               both("upper_arm", -10, -100, 0), both("forearm", 0, -45, 0), both("thigh", -60, 0, 0), both("shin", 95, 0, 0),
               both("foot", -20, 0, 0), {"tail.1": R(25, 0, 0), "tail.2": R(30, 0, 0)}, {"ear.L": R(8, 10, 0), "ear.R": R(8, -10, 0)})
    fall = mix({"root": L(0, 0, 0.1)}, both("upper_arm", -20, -60, 0), both("forearm", 0, -25, 0), both("thigh", -15, 0, 0), both("shin", 20, 0, 0),
               {"tail.1": R(30, 0, 0)}, {"ear.L": R(10, 6, 0), "ear.R": R(10, -6, 0)})
    land = mix(crouch, both("upper_arm", -70, -15, 0))
    jump = keyed([(0, {}), (6, crouch), (10, stretch), (15, tuck), (19, tuck), (24, fall), (27, land), (33, {"hips": L(0, 0, 0.004)}), (36, {})])
    bake(arm_ob, "jump", 36, jump)

    # sit (3 s loop): on the floor, legs out in front, hands on the floor beside, feet swinging
    SIT = mix({"root": L(0, 0, -0.105), "spine": R(-6, 0, 0), "head": R(4, 0, 0)},
              both("thigh", -85, 6, 0), both("shin", 8, 0, 0), both("foot", -10, 0, 0),
              both("upper_arm", 20, -22, 0), both("forearm", -10, 0, 0), {"tail.1": R(-25, 0, 40), "tail.2": R(-15, 0, 30)})
    N = 72
    def sit(f):
        a = TAU * f / N
        return mix(SIT, {"shin.L": R(10 * max(0.0, s(2 * a)), 0, 0), "shin.R": R(10 * max(0.0, -s(2 * a)), 0, 0),
                         "chest": R(1.5 * s(2 * a), 0, 0), "head": R(0, 6 * s(a), 5 * s(a + 1))},
                   {"tail.2": R(0, 0, 10 * s(a))}, ears(2 * a, 2.5), flick(f, 40, "L"))
    bake(arm_ob, "sit", N, sit, base=None)

    # float (3 s loop): hovering, legs tucked, arms open, a slow drift and turn
    N = 72
    def float_(f):
        a = TAU * f / N
        return mix({"root": L(0, 0, 0.2 + 0.04 * s(a)) | R(4 * s(a + 1), 0, 6 * s(a)),
                    "spine": R(-4, 0, 0), "head": R(-6 + 3 * s(a + 0.5), 5 * s(a), 0)},
                   both("upper_arm", -15 + 6 * s(a + 0.8), -40, 0), both("forearm", -25, 0, 0), both("hand", -10 * s(a + 1.2), 0, 0),
                   both("thigh", -45, 8, 0), both("shin", 75, 0, 0), both("foot", -25 + 8 * s(a + 1.5), 0, 0),
                   {"tail.1": R(-30 + 6 * s(a), 0, 12 * s(a)), "tail.2": R(-25, 0, 18 * s(a - 0.8))}, ears(a, 5))
    bake(arm_ob, "float", N, float_, base=None)

    # use_tech (2 s loop): working at the floating screen, the right paw tapping, a glance up now and then
    N = 48
    def tech(f):
        a = TAU * f / N
        tap = max(0.0, s(TAU * f / 8)) ** 2
        glance = smooth((f - 30) / 4) * (1 - smooth((f - 40) / 4))
        return mix({"upper_arm.R": R(-62, 6, -12), "forearm.R": R(-30 + 16 * tap, 0, 0), "hand.R": R(-15 + 12 * tap, 0, 0),
                    "upper_arm.L": R(-62, -6, 12), "forearm.L": R(-30 + 16 * max(0.0, -s(TAU * f / 8)) ** 2, 0, 0), "hand.L": R(-15, 0, 0),
                    "spine": R(6, 0, 0), "chest": R(1.2 * s(2 * a), 0, 0),
                    "head": R(12 - 18 * glance, 3 * s(a), 6 * glance), "neck": R(3 * (1 - glance), 0, 0)},
                   tail(a, 14), ears(2 * a, 2), flick(f, 35, "L", amp=12))
    bake(arm_ob, "use_tech", N, tech, base=None)

    # sleep (4 s loop): sat down and dozing, head nodding forward then slowly up, ears soft, tail curled round
    N = 96
    def sleep(f):
        a = TAU * f / N
        nod = 0.5 - 0.5 * c(a)
        return mix(SIT, {"spine": R(4 + 2 * nod, 0, 0), "chest": R(2 + 2 * nod, 0, 0), "head": R(6 + 9 * nod, 12, 0),
                         "upper_arm.L": R(-30, 12, 0), "upper_arm.R": R(-30, -12, 0), "forearm.L": R(-30, 0, 0), "forearm.R": R(-30, 0, 0),
                         "ear.L": R(8, 22, 0), "ear.R": R(8, -22, 0), "tail.1": R(0, 0, 25), "tail.2": R(0, 0, 25 + 4 * s(a))},
                   both("thigh", 4, 0, 0))
    bake(arm_ob, "sleep", N, sleep, base=None)

    # think (4 s loop): paw on chin, head tilted and looking up, the other arm folded, tail swishing slowly
    N = 96
    def think(f):
        a = TAU * f / N
        side = s(a)
        return mix({"upper_arm.R": R(-100, -10, 42), "forearm.R": R(-80, 0, 0), "hand.R": R(-15 + 8 * max(0.0, s(4 * a)), 0, 0),
                    "upper_arm.L": R(-25, 14, -15), "forearm.L": R(-80, 0, -30),
                    "spine": R(-2, 0, 0), "head": R(-10, 10 * side, 8 * side),
                    "hips": R(0, 2 * side, 0) | L(0.004 * side, 0, 0)},
                   {"tail.1": R(10, 0, 22 * s(a)), "tail.2": R(5, 0, 30 * s(a - 1))}, flick(f, 24, "L", amp=20), flick(f, 72, "R", amp=20))
    bake(arm_ob, "think", N, think, base=None)

    # sad (3 s loop): slumped, ears drooping, head low, a sigh, the tail dragging, one foot scuffing
    N = 72
    def sad(f):
        a = TAU * f / N
        sigh = 0.5 - 0.5 * c(a)
        scuff = max(0.0, s(a + 2)) ** 2
        return mix({"hips": L(0, 0, -0.006), "spine": R(4 + 2 * sigh, 0, 0), "chest": R(3 - 3 * sigh, 0, 0), "head": R(10 - 4 * sigh, 6, 0),
                    "ear.L": R(15, 45, 0), "ear.R": R(15, -45, 0)},
                   both("upper_arm", -12, 20, 0), both("forearm", -18, 0, 0),
                   {"thigh.R": R(-6 * scuff, 0, 4 * scuff), "foot.R": R(10 * scuff, 0, 0)},
                   {"tail.1": R(-30, 0, 4 * s(a)), "tail.2": R(-20, 0, 6 * s(a - 1))})
    bake(arm_ob, "sad", N, sad, base=None)
    # idle last: the exporter takes the model's default pose from the last track
    bake(arm_ob, "idle", idle_n, idle)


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


# Where the scene floats the screen while Virvi works (virvi.ts places virvi-tablet.glb here, converted to glTF axes)
HOLO_AT = (0.0, -0.2, 0.265)


def holo_panel():
    """The floating screen of the use_tech pose: a translucent glowing pane tilted towards Virvi, a frame and three bars."""
    pane_m = material("holo", (0.2, 0.75, 1.0, 1), emission=1.6, roughness=0.1, alpha=0.38)
    line_m = material("holo_line", (0.5, 0.95, 1.0, 1), emission=3.5, roughness=0.2)
    parts = [shape("holo_pane", box(), pane_m, (0, 0, 0), (0.22, 0.003, 0.14), smooth=False)]
    for k, (z, w) in enumerate(((0.035, 0.15), (0.0, 0.11), (-0.035, 0.13))):
        parts.append(shape(f"holo_bar{k}", box(), line_m, (-0.08 + w / 2, 0.003, z), (w, 0.002, 0.012), smooth=False))
    for k, (loc, sc) in enumerate((((0, 0, 0.072), (0.224, 0.004, 0.004)), ((0, 0, -0.072), (0.224, 0.004, 0.004)),
                                   ((0.112, 0, 0), (0.004, 0.004, 0.148)), ((-0.112, 0, 0), (0.004, 0.004, 0.148)))):
        parts.append(shape(f"holo_edge{k}", box(), line_m, loc, sc, smooth=False))
    for o in parts:
        o.select_set(False)
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = "tablet"
    # tilt the top away so the pane faces up towards Virvi's eyes (Virvi faces -Y)
    ob.data.transform(Matrix.Rotation(math.radians(55), 4, "X"))
    return ob


def build_tablet():
    clear_objects()
    ob = holo_panel()
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    export(os.path.join(MODELS, "virvi-tablet.glb"), export_animations=False)


def render_setup(size=700):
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
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Standard"
    return cam


def aim(cam, d, dist=2.0, target=(0, 0.03, 0.38)):
    t = Vector(target)
    cam.location = t + Vector(d).normalized() * dist
    cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()


def render_previews(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    cam = render_setup()
    for name, d in (("front", (0, -1, 0.12)), ("three_quarter", (0.75, -0.75, 0.18)), ("side", (1, 0, 0.1)), ("back", (0, 1, 0.12))):
        aim(cam, d)
        scene.render.filepath = os.path.join(out_dir, f"virvi_{name}.png")
        bpy.ops.render.render(write_still=True)


# The face each clip is seen with in the scene (studio/moods.ts), for the contact sheet
CLIP_FACE = {"idle": "happy", "walk": "happy", "run": "excited", "wave": "happy", "point": "proud", "jump": "laughing", "sit": "happy",
             "float": "happy", "use_tech": "determined", "sleep": "sleepy", "think": "thinking", "sad": "sad"}


def render_anim(arm_ob, quads, out_dir, per_clip=4, view=(-0.35, -0.94, 0.12), clips=None):
    """Renders per_clip evenly spaced frames of each body clip into out_dir/<clip>_<i>.png."""
    os.makedirs(out_dir, exist_ok=True)
    cam = render_setup(320)
    if ANIM_HEAD:
        aim(cam, (-0.5, -0.8, 0.35), dist=1.1, target=(0, 0.02, 0.56))
    else:
        aim(cam, view, dist=2.2, target=(0, 0.0, 0.42))
    holo = holo_panel()
    holo.location = HOLO_AT
    for name, (act, frames) in CLIPS.items():
        if clips and name not in clips:
            continue
        arm_ob.animation_data.action = act
        holo.hide_render = name != "use_tech"
        for q in quads:
            v = 1.0 if q.name == f"face_{CLIP_FACE.get(name, 'happy')}" else 0.0
            q.scale = (v, v, v)
        for i in range(per_clip):
            scene.frame_set(1 + round(i * frames / per_clip))
            scene.render.filepath = os.path.join(out_dir, f"{name}_{i}.png")
            bpy.ops.render.render(write_still=True)
    arm_ob.animation_data.action = None


def main():
    arm_ob = build_armature()
    objs, quads = build_meshes(arm_ob)
    body_actions(arm_ob)
    face_actions(quads)
    bpy.ops.object.select_all(action="DESELECT")
    for o in [arm_ob] + objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = arm_ob
    if not NO_EXPORT:
        export(os.path.join(MODELS, "virvi.glb"), export_animations=True, export_animation_mode="ACTIONS", export_merge_animation="NLA_TRACK", export_force_sampling=True)
    if PREVIEW or ANIM:
        for o in bpy.data.objects:
            if o.animation_data:
                for tr in o.animation_data.nla_tracks:
                    tr.mute = True
        for pb in arm_ob.pose.bones:
            pb.rotation_quaternion = (1, 0, 0, 0)
            pb.location = (0, 0, 0)
        for q in quads:
            s = 1.0 if q.name == "face_happy" else 0.0
            q.scale = (s, s, s)
        scene.frame_set(1)
    if PREVIEW:
        render_previews(PREVIEW)
    if ANIM:
        render_anim(arm_ob, quads, ANIM, clips=ANIM_CLIPS)
    if NO_EXPORT:
        return
    build_tablet()


main()
