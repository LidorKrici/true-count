# The casino floor behind the table, far out of focus: warm chandeliers, the
# glow of machines and a few coloured signs, all melted into bokeh.
#   blender -b -P tools/blender/room.py -- <output.png> [width height]
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bpy  # noqa: E402
import lib  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1 :]
OUT = args[0]
W, H = (int(args[1]), int(args[2])) if len(args) > 2 else (1920, 1080)
scene = lib.setup(samples=192, transparent=False, size=(W, H))
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.004, 0.005, 0.007, 1)
rng = random.Random(7)

PALETTE = [
    ((1.0, 0.72, 0.38), 34),  # tungsten chandeliers
    ((1.0, 0.78, 0.5), 22),
    ((1.0, 0.6, 0.25), 14),  # amber
    ((0.95, 0.25, 0.18), 5),  # red signs
    ((0.2, 0.75, 0.55), 4),  # green machine glow
    ((0.35, 0.5, 1.0), 2),  # a little cold blue
]
weights = [w for _, w in PALETTE]
mats = {}


def light_mat(color, strength):
    key = (color, round(strength, 1))
    if key not in mats:
        mats[key] = lib.emission('glow', color, strength)
    return mats[key]


bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=1)
ball = bpy.context.active_object.data
ball.materials.append(None)
bpy.data.objects.remove(bpy.context.active_object)

# Rows of lights receding into the room: chandeliers high up, machines low.
for i in range(120):
    color, _ = rng.choices(PALETTE, weights)[0]
    depth = rng.uniform(3, 60)
    spread = depth * 0.95
    x = rng.uniform(-spread, spread)
    high = rng.random() < 0.45
    z = rng.uniform(2.2, 4.5) if high else rng.uniform(-0.6, 1.4)
    ob = lib.link(bpy.data.objects.new('l', ball))
    ob.location = (x, depth, z)
    s = rng.uniform(0.03, 0.09) * (1.6 if high else 1)
    ob.scale = (s, s, s)
    ob.material_slots[0].link = 'OBJECT'
    ob.material_slots[0].material = light_mat(color, (rng.uniform(2.5, 9) if high else rng.uniform(1.2, 6)) * min(1, depth / 12))

# A faint warm haze so the dark is not dead black.
haze = bpy.data.materials.new('haze')
haze.use_nodes = True
nt = haze.node_tree
nt.nodes.remove(nt.nodes['Principled BSDF'])
vol = nt.nodes.new('ShaderNodeVolumeScatter')
vol.inputs['Density'].default_value = 0.0015
nt.links.new(vol.outputs[0], nt.nodes['Material Output'].inputs['Volume'])
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 25, 1.5))
box = bpy.context.active_object
box.scale = (90, 60, 14)
box.data.materials.append(haze)

cam_data = bpy.data.cameras.new('cam')
cam_data.lens = 50
cam_data.dof.use_dof = True
cam_data.dof.focus_distance = 1.2
cam_data.dof.aperture_fstop = 1.4
cam_data.dof.aperture_blades = 0
cam = lib.link(bpy.data.objects.new('cam', cam_data))
cam.location = (0, 0, 1.3)
cam.rotation_euler = (math.radians(92), 0, 0)
scene.camera = cam

lib.render(OUT)
