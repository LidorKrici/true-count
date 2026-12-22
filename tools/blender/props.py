# The dealer's chip rack seen from straight above: lacquered wood with eight
# channels of clay chips lying on edge. Matches ChipRack in Table.tsx
# (250 x 48 stage units).
#   blender -b -P tools/blender/props.py -- <texture dir> <output dir>
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bpy  # noqa: E402
import lib  # noqa: E402

TEX, OUT = sys.argv[sys.argv.index('--') + 1 :][:2]
U = 0.01  # one stage unit
PX = 4  # pixels per stage unit
W, D = 250, 48
COLUMNS = ['5', '5', '25', '25', '25', '100', '100', '500']

scene = lib.setup(samples=256, transparent=True, size=(W * PX, D * PX))
rng = random.Random(3)
wood = lib.wood(TEX, tile=0.5, gain=0.16)


def box(name, cx, cy, w, d, h, z0=0.0, mat=wood):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(cx * U, -cy * U, (z0 + h / 2) * U))
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (w * U, d * U, h * U)
    bev = ob.modifiers.new('bevel', 'BEVEL')
    bev.width = 0.6 * U
    bev.segments = 3
    ob.data.materials.append(mat)
    return ob


# Coordinates: x 0..W from the left, y 0..D from the far edge.
box('base', W / 2, D / 2, W, D, 3)
wall = 2.2
col_w = (W - wall * 2) / len(COLUMNS)
for i in range(len(COLUMNS) + 1):
    box(f'div{i}', wall + i * col_w, D / 2, wall, D, 8)
box('far', W / 2, 1.2, W, 2.4, 9)
box('near', W / 2, D - 1.2, W, 2.4, 9)

# Chips stand on edge across each channel, sunk to just over half their height.
radius = col_w / 2 - wall / 2 - 0.4
thick = lib.CHIP_DEPTH * radius
for i, value in enumerate(COLUMNS):
    cx = wall + col_w * (i + 0.5)
    n = int((D - 6) // (thick * 1.04))
    count = n - rng.randint(0, 3)
    for k in range(count):
        cy = 3.2 + thick * 1.04 * (k + 0.5)
        lib.chip(value, (cx * U, -cy * U, (radius * 0.62) * U), radius * U, (math.radians(90), rng.uniform(0, 6.28), 0))

lib.area_light('lamp', (W * 0.5 * U, 0.4, 2.6), 3.2, 80, (1.0, 0.92, 0.8))
lib.area_light('fill', (W * 0.5 * U, -1.2, 2.0), 4, 30, (0.85, 0.9, 1.0), rot=(math.radians(-30), 0, 0))

cam_data = bpy.data.cameras.new('cam')
cam_data.type = 'ORTHO'
cam_data.ortho_scale = W * U
cam = lib.link(bpy.data.objects.new('cam', cam_data))
cam.location = (W / 2 * U, -D / 2 * U, 3)
scene.camera = cam

lib.render(f'{OUT}/rack.png')
