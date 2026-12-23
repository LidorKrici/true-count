"""
Builds the table in Blender: the padded leather rail with piping and stitches
on its wooden skirt, the chip rack with real chips, the dealer shoe and the
discard tray. Bakes ambient occlusion on the GPU (into colour maps, vertex
colours, and a map of the cloth) and exports public/models/table.glb and
public/models/cloth-ao.webp.

    blender -b --factory-startup --python tools/blender/models.py -- [--tex <scans>] [--preview]

Then compress the geometry (the app decodes it with MeshoptDecoder):

    npx @gltf-transform/cli meshopt public/models/table.glb public/models/table.glb

--tex is only needed the first time, to make the downscaled copies of the
Poly Haven scans (brown_leather, dark_wood) in assets/blender/tex.

Coordinates below are written the way three.js sees them (x right, y up,
z towards the player) and converted with b(); the glTF exporter turns
Blender's Z-up back into Y-up, so the app gets exactly these numbers.
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_GLB = os.path.join(ROOT, "public", "models", "table.glb")
OUT_BLEND = os.path.join(ROOT, "assets", "blender", "table.blend")
OUT_PNG = os.path.join(ROOT, "tools", "shots-out", "blender-table.png")
ARGS = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []


def b(x, y, z):
    """three.js (x, y-up, z-front) -> Blender (x, y-back, z-up)."""
    return Vector((x, -z, y))


# Stage units (640 x 660, what the game positions things in) -> world units.
def wx(x):
    return (x - 320) * 0.01


def wz(y):
    return (y - 330) * 0.01


def arg(name, default=None):
    return ARGS[ARGS.index(name) + 1] if name in ARGS else default


# Scanned CC0 materials (Poly Haven brown_leather, dark_wood). Downscaled copies
# are kept in assets/blender/tex, so the originals are only needed once.
TEX_SRC = arg("--tex")
TEX_DIR = os.path.join(ROOT, "assets", "blender", "tex")


# ---------- Scene ----------

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            if any(d.type == kind for d in prefs.devices):
                for d in prefs.devices:
                    d.use = d.type == kind
                scene.cycles.device = "GPU"
                print("cycles device:", kind, [d.name for d in prefs.devices if d.use])
                break
        except TypeError:
            continue
except Exception as e:  # noqa: BLE001
    print("GPU setup failed, baking on CPU:", e)

world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.05, 0.055, 1)
world.light_settings.distance = 0.35


def link(obj, parent=None):
    scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def empty(name, at):
    e = bpy.data.objects.new(name, None)
    e.location = at
    return link(e)


def apply_mods(obj):
    """Bake the modifier stack into the mesh (without operators, which need a UI context)."""
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(deps), preserve_all_data_layers=True, depsgraph=deps)
    old = obj.data
    obj.modifiers.clear()
    obj.data = mesh
    name = old.name
    bpy.data.meshes.remove(old)
    mesh.name = name


def prism(name, profile, width, x0=0.0):
    """Extrude a side profile [(z, y), ...] (three.js axes) across x."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    left = [bm.verts.new(b(x0 - width / 2, y, z)) for z, y in profile]
    right = [bm.verts.new(b(x0 + width / 2, y, z)) for z, y in profile]
    n = len(profile)
    bm.faces.new(left)
    bm.faces.new(list(reversed(right)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([left[i], left[j], right[j], right[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return bpy.data.objects.new(name, mesh)


def box(name, size, at):
    """Axis-aligned box, size and centre in three.js axes."""
    sx, sy, sz = size
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((sx, sz, sy)), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    o.location = b(*at)
    return o


def cylinder(name, r, depth, at, axis="x", verts=48):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r, depth=depth)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    o.location = b(*at)
    if axis == "x":
        o.rotation_euler = (0, math.pi / 2, 0)
    elif axis == "z":  # three.js z, Blender y
        o.rotation_euler = (math.pi / 2, 0, 0)
    return o


def cut(target, cutter):
    before = len(target.data.polygons)
    link(cutter, target.parent)
    m = target.modifiers.new("cut", "BOOLEAN")
    m.operation = "DIFFERENCE"
    m.solver = "EXACT"
    m.object = cutter
    apply_mods(target)
    print("cut", cutter.name, before, "->", len(target.data.polygons), "manifold?", cutter.data.validate())
    bpy.data.objects.remove(cutter, do_unlink=True)


def finish(obj, bevel=0.012, segments=3):
    if bevel:
        m = obj.modifiers.new("bevel", "BEVEL")
        m.width = bevel
        m.segments = segments
        m.limit_method = "ANGLE"
        m.angle_limit = math.radians(35)
        apply_mods(obj)
    # Smooth across the bevel rounds, crisp where real corners meet, so big
    # flat n-gons (the well floor) keep a clean face normal.
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = not (e.is_manifold and e.calc_face_angle(0) > math.radians(40))
    bm.to_mesh(obj.data)
    bm.free()


# ---------- Materials ----------


def material(name, color, rough, metal=0.0, coat=0.0, coat_rough=0.05, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    p.inputs["Coat Weight"].default_value = coat
    p.inputs["Coat Roughness"].default_value = coat_rough
    if alpha < 1:
        p.inputs["Alpha"].default_value = alpha
        m.surface_render_method = "BLENDED"
    m["base"] = color
    return m


ACRYLIC = material("Acrylic", (0.011, 0.012, 0.015), 0.2, coat=1.0, coat_rough=0.04)
SMOKE = material("Smoke", (0.02, 0.024, 0.03), 0.06, coat=1.0, coat_rough=0.02, alpha=0.42)
BRASS = material("Brass", (0.80, 0.60, 0.30), 0.28, metal=1.0)
RUBBER = material("Rubber", (0.02, 0.02, 0.02), 0.85)


# ---------- Dealer shoe ----------
# Footprint ~0.98 x 1.4, the back high and the top sloping down to the mouth at +z.

SLOPE = 0.225  # tan of the 0.22 rad the waiting card leans at
BACK_Z, BACK_Y = -0.68, 0.60


def top_y(z):
    return BACK_Y - SLOPE * (z - BACK_Z)


shoe = empty("Shoe", b(wx(562), 0, wz(92)))
shoe.rotation_euler = (0, 0, 0.32)

profile = [(BACK_Z, 0.0), (BACK_Z, BACK_Y), (0.46, top_y(0.46))]
for i in range(1, 10):
    t = i / 9 * math.pi / 2
    profile.append((0.46 + 0.24 * math.sin(t), 0.13 + (top_y(0.46) - 0.13) * math.cos(t)))
profile.append((0.70, 0.0))
body = link(prism("ShoeBody", profile, 0.98), shoe)

# The well the cards lie in, open at the front so the top card slides out.
FLOOR = 0.06
well = [(-0.6, top_y(-0.6) - FLOOR), (0.9, top_y(0.9) - FLOOR), (0.9, 1.2), (-0.6, 1.2)]
cut(body, prism("well", well, 0.84))
# A thumb scoop in the nose.
scoop = cylinder("scoop", 0.2, 1.0, (0, 0.62, 0.76), axis="y")
cut(body, scoop)
finish(body, bevel=0.014)
body.data.materials.append(ACRYLIC)

# A brass roller across the mouth and a brass plate on the cloth in front of it.
roller = link(cylinder("ShoeRoller", 0.026, 0.84, (0, top_y(0.62) - FLOOR + 0.004, 0.6), axis="x"), shoe)
roller.data.materials.append(BRASS)
for p in roller.data.polygons:
    p.use_smooth = True
plate = link(box("ShoePlate", (0.78, 0.022, 0.15), (0, 0.011, 0.82)), shoe)
finish(plate, bevel=0.008, segments=2)
plate.data.materials.append(BRASS)
# Brass caps on the two front corners of the walls.
for side in (-1, 1):
    cap = link(box(f"ShoeCap{'LR'[side > 0]}", (0.07, 0.05, 0.16), (side * 0.455, 0, 0)), shoe)
    z = 0.38
    cap.location = b(side * 0.455, top_y(z) + 0.004, z)
    cap.rotation_euler = (-math.atan(SLOPE), 0, 0)
    finish(cap, bevel=0.01, segments=2)
    cap.data.materials.append(BRASS)
feet = link(box("ShoeFoot", (0.94, 0.012, 1.34), (0, 0.006, 0.01)), shoe)
feet.data.materials.append(RUBBER)

# ---------- Discard tray ----------

tray = empty("Tray", b(wx(78), 0, wz(92)))
tray.rotation_euler = (0, 0, -0.18)
base = link(box("TrayBase", (1.04, 0.04, 1.42), (0, 0.02, 0)), tray)
finish(base, bevel=0.01)
base.data.materials.append(ACRYLIC)
WALL_H = 0.7
back = link(box("TrayBack", (1.04, WALL_H, 0.035), (0, 0.04 + WALL_H / 2, -0.71 + 0.0175)), tray)
side = link(box("TraySide", (0.035, WALL_H, 1.42 - 0.035), (-0.52 + 0.0175, 0.04 + WALL_H / 2, 0.0175)), tray)
for w in (back, side):
    finish(w, bevel=0.008, segments=2)
    w.data.materials.append(SMOKE)
# Brass edge along the top of both walls.
edge_y = 0.04 + WALL_H
e1 = link(cylinder("TrayEdgeBack", 0.012, 1.04, (0, edge_y, -0.71 + 0.0175), axis="x", verts=16), tray)
e2 = link(cylinder("TrayEdgeSide", 0.012, 1.42, (-0.52 + 0.0175, edge_y, 0), axis="z", verts=16), tray)
for e in (e1, e2):
    e.data.materials.append(BRASS)
    for p in e.data.polygons:
        p.use_smooth = True

# ---------- Tiled scanned materials ----------


def tex(name, src, size, gain=1.0, non_color=False):
    """A downscaled copy of a scan, cached in assets/blender/tex."""
    os.makedirs(TEX_DIR, exist_ok=True)
    out = os.path.join(TEX_DIR, name + ".jpg")
    if not os.path.exists(out):
        if not TEX_SRC:
            raise SystemExit(f"missing {out}: run once with -- --tex <folder with the Poly Haven scans>")
        img = bpy.data.images.load(os.path.join(TEX_SRC, src))
        img.scale(size, size)
        if gain != 1.0:
            px = np.empty(size * size * 4, dtype=np.float32)
            img.pixels.foreach_get(px)
            px = px.reshape(-1, 4)
            px[:, :3] *= gain
            img.pixels.foreach_set(px.ravel())
        img.filepath_raw = out
        img.file_format = "JPEG"
        img.save()
        bpy.data.images.remove(img)
    img = bpy.data.images.load(out, check_existing=True)
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    return img


def tiled(name, color, normal, rough, coat=0.0, normal_strength=1.0, sheen=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]

    def node(img):
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = img
        return n

    nt.links.new(node(color).outputs["Color"], p.inputs["Base Color"])
    nt.links.new(node(rough).outputs["Color"], p.inputs["Roughness"])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = normal_strength
    nt.links.new(node(normal).outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], p.inputs["Normal"])
    p.inputs["Coat Weight"].default_value = coat
    p.inputs["Coat Roughness"].default_value = 0.2
    p.inputs["Sheen Weight"].default_value = sheen
    return m


LEATHER = tiled(
    "Leather",
    tex("leather_color", "brown_leather_albedo_2k.jpg", 1024, gain=1.0),
    tex("leather_normal", "brown_leather_nor_gl_2k.jpg", 512, non_color=True),
    tex("leather_rough", "brown_leather_rough_2k.jpg", 256, gain=0.9, non_color=True),
    coat=0.3,
)
WOOD = tiled(
    "Wood",
    tex("wood_color", "dark_wood_diff_2k.jpg", 1024, gain=0.9),
    tex("wood_normal", "dark_wood_nor_gl_2k.jpg", 1024, non_color=True),
    tex("wood_rough", "dark_wood_rough_2k.jpg", 256, gain=0.55, non_color=True),
    coat=0.7,
    normal_strength=0.6,
)
THREAD = material("Thread", (0.62, 0.52, 0.36), 0.7)


# ---------- Sweeps along the U of the table ----------

RAIL_RX, RAIL_RZ, RAIL_CZ = 4.32, 3.62, wz(300)
RA, RB = RAIL_RX + 0.27, RAIL_RZ + 0.27  # the rail's centre line
FAR = -8.0  # the camera never sees past about -5


def rail_path(step=0.25, n_arc=180, far=FAR):
    """(x, z, outward nx, outward nz) along the rail's centre line, three.js axes."""
    pts = []
    z = far
    while z < RAIL_CZ - 1e-6:
        pts.append((-RA, z, -1.0, 0.0))
        z += step
    for i in range(n_arc + 1):
        t = i / n_arc
        x = -RA * math.cos(math.pi * t)
        zz = RAIL_CZ + RB * math.sin(math.pi * t)
        nx, nz = x / RA**2, (zz - RAIL_CZ) / RB**2
        n = math.hypot(nx, nz)
        pts.append((x, zz, nx / n, nz / n))
    z = RAIL_CZ - step
    while z >= far - 1e-6:
        pts.append((RA, z, 1.0, 0.0))
        z -= step
    return pts


def lengths(pts):
    out = [0.0]
    for p, q in zip(pts, pts[1:]):
        out.append(out[-1] + math.hypot(q[0] - p[0], q[1] - p[1]))
    return out


def smooth(pts, sub=4):
    """Catmull-Rom through 2D control points."""
    out = []
    n = len(pts)
    for i in range(n - 1):
        p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, n - 1)]
        for k in range(sub):
            t = k / sub
            out.append(
                tuple(
                    0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t**3)
                    for d in (0, 1)
                )
            )
    out.append(pts[-1])
    return out


def sweep(name, profile, path, tile=0.6, closed=False):
    """Sweep a cross-section [(s outward, t up)] along the path; UVs in tile units."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    along = lengths([(p[0], p[1]) for p in path])
    ring = list(profile) + ([profile[0]] if closed else [])
    across = lengths(ring)
    rows = [[bm.verts.new(b(x + nx * s, t, z + nz * s)) for s, t in profile] for x, z, nx, nz in path]
    m = len(profile)
    cs = sum(s for s, _ in profile) / m
    ct = sum(t for _, t in profile) / m
    votes = 0
    for i in range(len(path) - 1):
        for j in range(len(ring) - 1):
            j2 = (j + 1) % m
            f = bm.faces.new([rows[i][j], rows[i + 1][j], rows[i + 1][j2], rows[i][j2]])
            for loop, (ii, jj) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                loop[uv].uv = (along[ii] / tile, across[jj] / tile)
            x, z, nx, nz = path[i]
            centre = b(x + nx * cs, ct, z + nz * cs)
            f.normal_update()
            votes += 1 if f.normal.dot(f.calc_center_median() - centre) > 0 else -1
    if votes < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces, flip_multires=False)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(me)
    bm.free()
    return bpy.data.objects.new(name, me)


def circle(cs, ct, r, n=10):
    return [(cs + r * math.cos(2 * math.pi * k / n), ct + r * math.sin(2 * math.pi * k / n)) for k in range(n)]


def surface_t(profile, s):
    """Height of the upper side of a cross-section at offset s."""
    best = 0.0
    for (s0, t0), (s1, t1) in zip(profile, profile[1:]):
        if min(s0, s1) <= s <= max(s0, s1) and min(t0, t1) > 0.12 and s1 != s0:
            best = max(best, t0 + (t1 - t0) * (s - s0) / (s1 - s0))
    return best


# ---------- Rail: padded leather armrest on a wooden skirt ----------

table = empty("Table", b(0, 0, 0))
PATH = rail_path()

ARMREST = smooth(
    [(-0.29, 0.0), (-0.305, 0.07), (-0.272, 0.15), (-0.19, 0.225), (-0.07, 0.266), (0.06, 0.274), (0.18, 0.247), (0.265, 0.182), (0.30, 0.10), (0.306, 0.035), (0.29, 0.0)],
    sub=3,
)
leather = link(sweep("RailLeather", ARMREST, PATH, tile=0.7), table)
leather.data.materials.append(LEATHER)

SKIRT = smooth([(0.27, 0.03), (0.33, 0.026), (0.372, 0.004), (0.398, -0.035), (0.404, -0.09), (0.404, -0.58), (0.392, -0.65), (0.35, -0.71), (0.30, -0.72)], sub=3)
skirt = link(sweep("RailSkirt", SKIRT, PATH, tile=1.2), table)
skirt.data.materials.append(WOOD)

bead = link(sweep("RailBead", circle(-0.302, 0.014, 0.016, 10), PATH, closed=True), table)
bead.data.materials.append(BRASS)

# Piping where the top of the armrest turns down towards the cloth, and on the outside.
PIPES = (-0.215, 0.235)
for k, s in enumerate(PIPES):
    t = surface_t(ARMREST, s)
    pipe = link(sweep(f"RailPiping{k}", circle(s, t - 0.003, 0.0125, 10), PATH, tile=0.7, closed=True), table)
    pipe.data.materials.append(LEATHER)

# A row of saddle stitches beside each piping, only where the camera can see.
STITCH_LEN, STITCH_GAP = 0.024, 0.046
for k, s in enumerate((-0.16, 0.18)):
    t = surface_t(ARMREST, s) + 0.0015
    me = bpy.data.meshes.new(f"RailStitch{k}")
    bm = bmesh.new()
    vis = [p for p in rail_path(step=0.05, n_arc=900) if p[1] > -5.0]
    acc = 0.0
    for p, q in zip(vis, vis[1:]):
        seg = math.hypot(q[0] - p[0], q[1] - p[1])
        acc += seg
        if acc < STITCH_GAP:
            continue
        acc = 0.0
        tx, tz = (q[0] - p[0]) / seg, (q[1] - p[1]) / seg
        cx, cz = p[0] + p[2] * s, p[1] + p[3] * s
        hl, hw, h = STITCH_LEN / 2, 0.0035, 0.003
        corners = []
        for dy in (0.0, h):
            for a, w in ((-hl, -hw), (hl, -hw), (hl, hw), (-hl, hw)):
                corners.append(bm.verts.new(b(cx + tx * a + p[2] * w, t + dy, cz + tz * a + p[3] * w)))
        lo, hi = corners[:4], corners[4:]
        bm.faces.new(hi)
        for i in range(4):
            bm.faces.new([lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    st = link(bpy.data.objects.new(f"RailStitch{k}", me), table)
    st.data.materials.append(THREAD)


# ---------- Chip rack: lacquered wood, eight channels of real chips ----------


def cube_uv(obj, tile):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        ax = max(range(3), key=lambda k: abs(f.normal[k]))
        a, c = [k for k in range(3) if k != ax]
        for loop in f.loops:
            loop[uv].uv = (loop.vert.co[a] / tile, loop.vert.co[c] / tile)
    bm.to_mesh(obj.data)
    bm.free()


def hexrgb(h):
    return tuple(int(h[i : i + 2], 16) / 255 for i in (1, 3, 5))


CHIP_EDGE = {5: "#9c2a22", 25: "#1f6b45", 100: "#25272c", 500: "#5a2d82"}
CHIP_INSERT = {500: "#e8c46a"}


def chip_materials(v):
    """Edge: clay with six inserts, like chipSideTexture(); face: the rendered chip top."""
    name = f"ChipEdge{v}"
    if name in bpy.data.materials:
        return bpy.data.materials[name], bpy.data.materials[f"ChipFace{v}"]
    W, H = 256, 16
    px = np.zeros((H, W, 4), dtype=np.float32)
    px[:, :, :3] = hexrgb(CHIP_EDGE[v])
    for k in range(6):
        a0, a1 = int((10 + 60 * k) / 360 * W), int((30 + 60 * k) / 360 * W)
        px[:, a0:a1, :3] = hexrgb(CHIP_INSERT.get(v, "#efe9dd"))
    px[:2, :, :3] *= 0.8
    px[-2:, :, :3] *= 0.8
    px[:, :, 3] = 1
    img = bpy.data.images.new(name, W, H)
    img.pixels.foreach_set(px.ravel())
    img.pack()
    edge = material(name, (1, 1, 1), 0.5)
    face = material(f"ChipFace{v}", (1, 1, 1), 0.45)
    for m, im in ((edge, img), (face, bpy.data.images.load(os.path.join(ROOT, "public", "tex", "chips", f"chip-{v}.webp"), check_existing=True))):
        n = m.node_tree.nodes.new("ShaderNodeTexImage")
        n.image = im
        m.node_tree.links.new(n.outputs["Color"], m.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
    return edge, face


rack = empty("Rack", b(wx(320), 0, wz(36)))
rack_body = link(box("RackBody", (2.6, 0.14, 0.56), (0, 0.07, 0)), rack)
CHANNEL_X = [-1.12 + i * 0.32 for i in range(8)]
for x in CHANNEL_X:
    cut(rack_body, cylinder("channel", 0.152, 0.5, (x, 0.17, 0), axis="z", verts=48))
finish(rack_body, bevel=0.01, segments=2)
cube_uv(rack_body, 1.2)
rack_body.data.materials.append(WOOD)

rng = __import__("random").Random(7)
R, TH, SEGS = 0.145, 0.0245, 24
for i, v in enumerate([500, 100, 100, 25, 25, 25, 5, 5]):
    edge, face = chip_materials(v)
    me = bpy.data.meshes.new(f"RackChips{i}")
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    n = 18
    for k in range(n):
        zc = (k - (n - 1) / 2) * (TH + 0.0008)
        spin = rng.random() * 2 * math.pi
        tilt = rng.uniform(-0.04, 0.04)

        def at(a, dz):
            px, py = R * math.cos(a + spin), R * math.sin(a + spin)
            return b(CHANNEL_X[i] + px, 0.17 + py * math.cos(tilt) - dz * math.sin(tilt), zc + py * math.sin(tilt) + dz * math.cos(tilt))

        angles = [2 * math.pi * s / SEGS for s in range(SEGS)]
        front = [bm.verts.new(at(a, TH / 2)) for a in angles]
        back = [bm.verts.new(at(a, -TH / 2)) for a in angles]
        for s in range(SEGS):
            s2 = (s + 1) % SEGS
            f = bm.faces.new([back[s], back[s2], front[s2], front[s]])
            f.material_index = 0
            f.smooth = True
            for loop, (u, vv) in zip(f.loops, ((s, 0), (s + 1, 0), (s + 1, 1), (s, 1))):
                loop[uv].uv = (u / SEGS, vv)
        for ring, flip in ((front, False), (back, True)):
            f = bm.faces.new(list(reversed(ring)) if flip else ring)
            f.material_index = 1
            for loop in f.loops:
                a = angles[ring.index(loop.vert)]
                loop[uv].uv = (0.5 + 0.5 * math.cos(a), 0.5 + 0.5 * math.sin(a))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for e in bm.edges:
        e.smooth = not (e.is_manifold and e.calc_face_angle(0) > math.radians(50))
    bm.to_mesh(me)
    bm.free()
    chips = link(bpy.data.objects.new(f"RackChips{i}", me), rack)
    chips.data.materials.append(edge)
    chips.data.materials.append(face)


# ---------- Bake ----------

# The cloth, only for baking: its occlusion map goes to the app as cloth-ao.webp.
AO_X0, AO_X1, AO_Z0, AO_Z1 = -4.4, 4.4, -5.0, 3.4
cloth = bpy.data.objects.new("ClothBake", bpy.data.meshes.new("ClothBake"))
cbm = bmesh.new()
cuv = cbm.loops.layers.uv.new("UVMap")
cf = cbm.faces.new([cbm.verts.new(b(x, 0, z)) for x, z in ((AO_X0, AO_Z1), (AO_X1, AO_Z1), (AO_X1, AO_Z0), (AO_X0, AO_Z0))])
for loop in cf.loops:
    x, z = loop.vert.co.x, -loop.vert.co.y
    loop[cuv].uv = ((x - AO_X0) / (AO_X1 - AO_X0), (AO_Z1 - z) / (AO_Z1 - AO_Z0))
cbm.normal_update()
if cf.normal.z < 0:
    cf.normal_flip()
cbm.to_mesh(cloth.data)
cbm.free()
link(cloth)
world.light_settings.distance = 0.45


def select_only(obj):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)


def bake_ao(obj, size):
    select_only(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")

    src = obj.data.materials[0]
    mat = src.copy()
    mat.name = obj.name + "Mat"
    obj.data.materials[0] = mat
    img = bpy.data.images.new(obj.name + "AO", size, size, alpha=False)
    nodes = mat.node_tree.nodes
    tex_node = nodes.new("ShaderNodeTexImage")
    tex_node.image = img
    nodes.active = tex_node

    scene.cycles.samples = 256
    scene.render.bake.margin = 6
    scene.render.bake.target = "IMAGE_TEXTURES"
    bpy.ops.object.bake(type="AO")

    # Colour x occlusion, written back as the base colour map.
    px = np.empty(size * size * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    ao = np.clip(px[:, 0], 0, 1) ** 1.15
    base_col = np.array(src["base"], dtype=np.float32)
    px[:, :3] = ao[:, None] * base_col[None, :]
    px[:, 3] = 1
    img.pixels.foreach_set(px.ravel())
    img.name = obj.name + "Color"
    img.pack()
    mat.node_tree.links.new(tex_node.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])


def bake_vertex_ao(obj, power=1.0, floor=0.32):
    """Occlusion into a colour attribute; three.js multiplies it into the material."""
    select_only(obj)
    me = obj.data
    ca = me.color_attributes.new("AO", "FLOAT_COLOR", "POINT")
    me.color_attributes.active_color = ca
    me.color_attributes.render_color_index = me.color_attributes.active_color_index
    scene.cycles.samples = 128
    scene.render.bake.target = "VERTEX_COLORS"
    bpy.ops.object.bake(type="AO")
    px = np.empty(len(ca.data) * 4, dtype=np.float32)
    ca.data.foreach_get("color", px)
    px = px.reshape(-1, 4)
    ao = floor + (1 - floor) * np.clip(px[:, 0], 0, 1) ** power
    px[:, :3] = ao[:, None]
    px[:, 3] = 1
    ca.data.foreach_set("color", px.ravel())


bake_ao(body, 1024)
bake_ao(base, 512)
for obj in [leather, skirt] + [o for o in rack.children if o.name.startswith("RackChips")] + [rack_body]:
    bake_vertex_ao(obj)

select_only(cloth)
ao_img = bpy.data.images.new("ClothAO", 1024, 1024, alpha=False)
ao_img.colorspace_settings.name = "Non-Color"
cmat = bpy.data.materials.new("ClothBake")
cmat.use_nodes = True
cnode = cmat.node_tree.nodes.new("ShaderNodeTexImage")
cnode.image = ao_img
cmat.node_tree.nodes.active = cnode
cloth.data.materials.append(cmat)
scene.cycles.samples = 384
scene.render.bake.target = "IMAGE_TEXTURES"
scene.render.bake.margin = 4
bpy.ops.object.bake(type="AO")
OUT_AO = os.path.join(ROOT, "public", "models", "cloth-ao.webp")
ao_img.filepath_raw = OUT_AO
ao_img.file_format = "WEBP"
ao_img.save()
print("wrote", OUT_AO, os.path.getsize(OUT_AO), "bytes")

# ---------- Export ----------

os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
os.makedirs(os.path.dirname(OUT_BLEND), exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
for root in (shoe, tray, table, rack):
    root.select_set(True)
    for c in root.children_recursive:
        c.select_set(True)
gltf = dict(
    filepath=OUT_GLB,
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_yup=True,
    export_image_format="WEBP",
    export_image_quality=86,
    export_cameras=False,
    export_lights=False,
)
try:
    bpy.ops.export_scene.gltf(**gltf, export_vertex_color="ACTIVE")
except TypeError:
    bpy.ops.export_scene.gltf(**gltf)
print("wrote", OUT_GLB, os.path.getsize(OUT_GLB), "bytes")

ao_img.pack()
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND, compress=True)
print("wrote", OUT_BLEND)

# ---------- Preview render, from where the app's camera sits ----------

if "--preview" in ARGS:
    felt = bpy.data.materials.new("FeltPreview")
    felt.use_nodes = True
    nt = felt.node_tree
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
    mix.inputs["Factor"].default_value = 1
    mix.inputs[6].default_value = (0.02, 0.13, 0.07, 1)
    an =nt.nodes.new("ShaderNodeTexImage")
    an.image = ao_img
    nt.links.new(an.outputs["Color"], mix.inputs[7])
    nt.links.new(mix.outputs[2], nt.nodes["Principled BSDF"].inputs["Base Color"])
    nt.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.95
    cloth.data.materials[0] = felt
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
    link(cam)
    elev = math.radians(50)
    cam.location = b(0, 10.5 * math.sin(elev), 0.2 + 10.5 * math.cos(elev))
    cam.rotation_euler = (math.pi / 2 - elev, 0, 0)
    cam.data.sensor_fit = "VERTICAL"
    cam.data.angle = math.radians(30)
    scene.camera = cam
    lamp = bpy.data.objects.new("Lamp", bpy.data.lights.new("Lamp", "SPOT"))
    lamp.data.energy = 2200
    lamp.data.spot_size = 1.4
    lamp.data.shadow_soft_size = 0.6
    lamp.data.color = (1.0, 0.89, 0.75)
    link(lamp)
    lamp.location = b(0.5, 7.6, 1.0)
    scene.render.resolution_x = 1400
    scene.render.resolution_y = 900
    scene.cycles.samples = 128
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = OUT_PNG
    bpy.ops.render.render(write_still=True)
    print("wrote", OUT_PNG)
