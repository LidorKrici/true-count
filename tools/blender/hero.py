# The welcome page's hero shot: a blackjack (ace and king) and stacks of clay
# chips on the felt under a single lamp, the padded rail soft in the
# foreground and the casino floor melted into bokeh behind. Real-world units.
#
#   blender -b -P tools/blender/hero.py -- <texture dir> <card png dir> <out.png> <variant>
#   variant: right | left (subject side, landscape 2400x1350) or tall (1080x1620)
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bpy  # noqa: E402
import lib  # noqa: E402

TEX, CARDS, OUT, VARIANT = sys.argv[sys.argv.index('--') + 1 :][:4]
tall = VARIANT == 'tall'
scene = lib.setup(samples=192, transparent=False, size=(1080, 1620) if tall else (2400, 1350))
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.004, 0.005, 0.007, 1)
rng = random.Random(11)

# ---------- Felt ----------
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0.45, 0))
felt = bpy.context.active_object
felt.scale = (9, 9, 1)
felt.data.materials.append(lib.felt(TEX, tile=0.11, tint=(0.002, 0.075, 0.032), sheen=0.08))

# ---------- The padded rail, curving across the foreground ----------
cu = bpy.data.curves.new('rail', 'CURVE')
cu.dimensions = '3D'
cu.bevel_depth = 0.05
cu.bevel_resolution = 12
sp = cu.splines.new('POLY')
pts = []
for i in range(121):
    a = math.radians(200 + 140 * i / 120)
    pts.append((1.5 * math.cos(a), 1.12 + 1.5 * math.sin(a) - 0.02, 0.035))
sp.points.add(len(pts) - 1)
for p, xyz in zip(sp.points, pts):
    p.co = (*xyz, 1)
rail = lib.link(bpy.data.objects.new('rail', cu))
rail.scale.z = 0.7
rail.data.materials.append(lib.leather(TEX, tile=0.06))

# ---------- Cards: a blackjack, and the dealer's ten a little further off ----------
CW = 0.063
lib.card(f'{CARDS}/AS.png', (-0.012, 0.03, 0.0006), CW, (0, 0, math.radians(-8)))
lib.card(f'{CARDS}/KH.png', (0.03, 0.045, 0.0011), CW, (0, 0, math.radians(7)))
lib.card(f'{CARDS}/10D.png', (-0.07, 0.29, 0.0006), CW, (0, 0, math.radians(-3)))
lib.card(f'{CARDS}/6C.png', (-0.02, 0.3, 0.0011), CW, (0, 0, math.radians(4)))

# ---------- Chips ----------
R = 0.0195
T = lib.CHIP_DEPTH * R


def stack(value, x, y, n, wobble=0.0012):
    for k in range(n):
        lib.chip(value, (x + rng.uniform(-wobble, wobble), y + rng.uniform(-wobble, wobble), T * (k + 0.5) * 1.01), R, (0, 0, rng.uniform(0, 6.28)))


stack('25', 0.115, 0.02, 9)
stack('100', 0.16, 0.065, 6)
stack('500', 0.118, 0.085, 3)
stack('5', 0.075, -0.045, 4)
stack('25', 0.2, -0.01, 12)
# The bet in the circle, and a couple of chips left lying about.
lib.chip('5', (-0.09, -0.04, T / 2), R, (0, 0, 1.0))
lib.chip('100', (0.215, 0.12, T / 2), R, (0, 0, 2.1))

# ---------- Light ----------
# One shaded lamp hangs over the table; the felt falls away into the dark around it.
spot = bpy.data.lights.new('lamp', 'SPOT')
spot.energy = 260
spot.color = (1.0, 0.85, 0.66)
spot.spot_size = math.radians(44)
spot.spot_blend = 0.75
spot.shadow_soft_size = 0.18
lamp = lib.link(bpy.data.objects.new('lamp', spot))
lamp.location = (0.08, 0.08, 1.3)
lib.area_light('rim', (0.5, 1.4, 0.6), 1.0, 4, (0.75, 0.85, 1.0), rot=(math.radians(-70), math.radians(20), 0))

# ---------- The room behind, far out of focus ----------
bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=1)
ball = bpy.context.active_object.data
ball.materials.append(None)
bpy.data.objects.remove(bpy.context.active_object)
glow = {}
PALETTE = [((1.0, 0.62, 0.28), 34), ((1.0, 0.5, 0.18), 16), ((1.0, 0.78, 0.5), 10), ((0.95, 0.22, 0.14), 5), ((0.15, 0.7, 0.5), 3)]
for i in range(70):
    color = rng.choices([c for c, _ in PALETTE], [w for _, w in PALETTE])[0]
    depth = rng.uniform(2.6, 14)
    ob = lib.link(bpy.data.objects.new('l', ball))
    ob.location = (rng.uniform(-depth, depth) * 0.8, depth, 0.2 + rng.uniform(0.05, 1.0) * depth / 4)
    s = rng.uniform(0.015, 0.035)
    ob.scale = (s, s, s)
    strength = round(rng.uniform(8, 40), 0)
    key = (color, strength)
    if key not in glow:
        glow[key] = lib.emission('glow', color, strength)
    ob.material_slots[0].link = 'OBJECT'
    ob.material_slots[0].material = glow[key]

# ---------- Camera ----------
cam_data = bpy.data.cameras.new('cam')
cam_data.lens = 32 if tall else 28
cam_data.sensor_width = 36
cam_data.dof.use_dof = True
cam_data.dof.aperture_fstop = 2.2
cam_data.dof.aperture_blades = 0
cam = lib.link(bpy.data.objects.new('cam', cam_data))
target = (0.04, 2.0, -0.2)  # where the camera looks: 8 degrees down
focus = (0.03, 0.05, 0.0)  # what is sharp: the blackjack
cam.location = (0.0, -0.36, 0.13) if not tall else (0.04, -0.4, 0.15)
d = [t - c for t, c in zip(target, cam.location)]
cam.rotation_euler = (math.atan2(math.hypot(d[0], d[1]), -d[2]), 0, math.atan2(d[1], d[0]) - math.pi / 2)
cam_data.dof.focus_distance = math.dist(cam.location, focus)
# Lens shift puts the subject to one side and leaves the other dark for the headline.
cam_data.shift_x = {'right': -0.13, 'left': 0.13}.get(VARIANT, 0.0)
cam_data.shift_y = -0.03 if tall else -0.05
scene.camera = cam

lib.render(OUT)
