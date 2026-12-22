# The app icon: an ace of spades with a black-and-gold chip leaning on it, lit
# by the table lamp on dark felt. The subject stays inside the middle 70% so the
# same image works as a maskable icon.
#   blender -b -P tools/blender/icon.py -- <texture dir> <card png dir> <out.png> [lens mm]
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bpy  # noqa: E402
import lib  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1 :]
TEX, CARDS, OUT = ARGS[:3]
# Optional 4th argument: lens in mm. 85 frames the subject tight (legacy icon); ~56 leaves the
# margin an Android adaptive icon crops away (only the middle 66% is guaranteed visible).
LENS = float(ARGS[3]) if len(ARGS) > 3 else 85
scene = lib.setup(samples=256, transparent=False, size=(1024, 1024))
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.003, 0.004, 0.006, 1)

bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0))
bpy.context.active_object.scale = (2, 2, 1)
bpy.context.active_object.data.materials.append(lib.felt(TEX, tile=0.08, tint=(0.002, 0.06, 0.03), sheen=0.1))

# Black chip with gold inserts, the house's high-roller colours.
lib.CHIP_COLORS['icon'] = ((0.006, 0.006, 0.007), (0.72, 0.42, 0.07))
CW = 0.063
lib.card(f'{CARDS}/AS.png', (-0.012, 0.012, 0.0005), CW, (0, 0, math.radians(-14)))
R = 0.0215
T = lib.CHIP_DEPTH * R
for k in range(3):
    lib.chip('icon', (0.024 - k * 0.0008, -0.022 + k * 0.0006, T * (k + 0.5) * 1.01), R, (0, 0, 0.4 + k * 1.3))

spot = bpy.data.lights.new('lamp', 'SPOT')
spot.energy = 22
spot.color = (1.0, 0.88, 0.7)
spot.spot_size = math.radians(30)
spot.spot_blend = 0.9
spot.shadow_soft_size = 0.06
lamp = lib.link(bpy.data.objects.new('lamp', spot))
lamp.location = (-0.05, 0.08, 0.45)
lamp.rotation_euler = (math.radians(-12), math.radians(-6), 0)

cam_data = bpy.data.cameras.new('cam')
cam_data.lens = LENS
cam = lib.link(bpy.data.objects.new('cam', cam_data))
cam.location = (0.0, -0.2, 0.26)
target = (0.004, -0.004, 0.0)
d = [t - c for t, c in zip(target, cam.location)]
cam.rotation_euler = (math.atan2(math.hypot(d[0], d[1]), -d[2]), 0, math.atan2(d[1], d[0]) - math.pi / 2)
scene.camera = cam

lib.render(OUT)
