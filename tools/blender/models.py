"""
Builds the table props (dealer shoe, discard tray) in Blender, bakes ambient
occlusion into their colour maps on the GPU and exports public/models/props.glb.

    blender -b --factory-startup --python tools/blender/models.py [-- --preview]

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
OUT_GLB = os.path.join(ROOT, "public", "models", "props.glb")
OUT_BLEND = os.path.join(ROOT, "assets", "blender", "props.blend")
OUT_PNG = os.path.join(ROOT, "tools", "shots-out", "blender-props.png")
ARGS = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []


def b(x, y, z):
    """three.js (x, y-up, z-front) -> Blender (x, y-back, z-up)."""
    return Vector((x, -z, y))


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


shoe = empty("Shoe", b(1.1, 0, 0))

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

tray = empty("Tray", b(-1.1, 0, 0))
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

# ---------- Bake ambient occlusion into the colour maps ----------

ground = bpy.data.objects.new("Ground", bpy.data.meshes.new("Ground"))
gbm = bmesh.new()
bmesh.ops.create_grid(gbm, x_segments=1, y_segments=1, size=6)
gbm.to_mesh(ground.data)
gbm.free()
link(ground)


def bake_ao(obj, size):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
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
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = img
    nodes.active = tex

    scene.cycles.samples = 256
    scene.render.bake.margin = 6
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
    img.file_format = "PNG"
    mat.node_tree.links.new(tex.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])
    obj.select_set(False)


bake_ao(body, 1024)
bake_ao(base, 512)

# ---------- Export ----------

os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
os.makedirs(os.path.dirname(OUT_BLEND), exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
for root in (shoe, tray):
    root.select_set(True)
    for c in root.children_recursive:
        c.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_yup=True,
    export_image_format="WEBP",
    export_image_quality=88,
    export_cameras=False,
    export_lights=False,
)
print("wrote", OUT_GLB, os.path.getsize(OUT_GLB), "bytes")

for img in bpy.data.images:
    if img.name.endswith("Color"):
        img.pack()
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND, compress=True)
print("wrote", OUT_BLEND)

# ---------- Preview render ----------

if "--preview" in ARGS:
    felt = material("Felt", (0.03, 0.16, 0.09), 0.95)
    ground.data.materials.append(felt)
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
    link(cam)
    cam.location = b(0, 3.0, 3.6)
    cam.rotation_euler = (math.radians(50), 0, 0)
    cam.data.lens = 40
    scene.camera = cam
    lamp = bpy.data.objects.new("Lamp", bpy.data.lights.new("Lamp", "AREA"))
    lamp.data.energy = 900
    lamp.data.size = 2.5
    lamp.data.color = (1.0, 0.9, 0.78)
    link(lamp)
    lamp.location = b(0.5, 5, 1)
    scene.render.resolution_x = 1400
    scene.render.resolution_y = 800
    scene.cycles.samples = 96
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = OUT_PNG
    bpy.ops.render.render(write_still=True)
    print("wrote", OUT_PNG)
