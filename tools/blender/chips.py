# Renders casino clay chips seen from straight above, one PNG per denomination,
# with alpha. The app prints the value over the centre inlay.
#
#   blender -b -P tools/blender/chips.py -- <output dir>
import math
import sys

import bpy

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 320

# Linear RGB. Base clay, then the colour of the edge inserts.
CHIPS = {
    '2.5': ((0.62, 0.16, 0.28), (0.9, 0.88, 0.82)),
    '5': ((0.36, 0.012, 0.014), (0.9, 0.88, 0.82)),
    '25': ((0.012, 0.16, 0.055), (0.9, 0.88, 0.82)),
    '100': ((0.012, 0.012, 0.014), (0.9, 0.88, 0.82)),
    '500': ((0.11, 0.022, 0.24), (0.86, 0.62, 0.2)),
}

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
for kind in ('OPTIX', 'CUDA'):
    try:
        prefs.compute_device_type = kind
        prefs.get_devices()
        if any(d.type == kind for d in prefs.devices):
            for d in prefs.devices:
                d.use = d.type == kind
            scene.cycles.device = 'GPU'
            break
    except TypeError:
        continue
scene.cycles.samples = 256
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x = SIZE
scene.render.resolution_y = SIZE
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'

world = bpy.data.worlds.new('room')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.05, 0.05, 0.055, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
scene.world = world

# ---------- The chip: a bevelled disc, radius 1 ----------
bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=1, depth=0.34, location=(0, 0, 0))
chip = bpy.context.active_object
bev = chip.modifiers.new('bevel', 'BEVEL')
bev.width = 0.05
bev.segments = 6
bpy.ops.object.shade_smooth()

m = bpy.data.materials.new('clay')
m.use_nodes = True
nt = m.node_tree
N, L = nt.nodes, nt.links
bsdf = N['Principled BSDF']


def node(kind, **inputs):
    n = N.new(kind)
    for k, v in inputs.items():
        setattr(n, k, v)
    return n


def math_node(op, a, b=None, clamp=False):
    n = node('ShaderNodeMath', operation=op, use_clamp=clamp)
    for i, v in enumerate((a, b)):
        if v is None:
            continue
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        else:
            L.new(v, n.inputs[i])
    return n.outputs[0]


def mix(fac, a, b):
    n = node('ShaderNodeMix', data_type='RGBA', blend_type='MIX')
    L.new(fac, n.inputs['Factor'])
    for sock, v in ((6, a), (7, b)):
        if isinstance(v, tuple):
            n.inputs[sock].default_value = (*v, 1)
        else:
            L.new(v, n.inputs[sock])
    return n.outputs[2]


def band(x, lo, hi, soft=0.004):
    """1 where lo < x < hi, with soft edges."""
    a = math_node('MINIMUM', math_node('MAXIMUM', math_node('DIVIDE', math_node('SUBTRACT', x, lo), soft), 0), 1)
    b = math_node('MINIMUM', math_node('MAXIMUM', math_node('DIVIDE', math_node('SUBTRACT', hi, x), soft), 0), 1)
    return math_node('MULTIPLY', a, b)


coord = node('ShaderNodeTexCoord')
xyz = node('ShaderNodeSeparateXYZ')
L.new(coord.outputs['Object'], xyz.inputs[0])
X, Y = xyz.outputs['X'], xyz.outputs['Y']
r = math_node('SQRT', math_node('ADD', math_node('MULTIPLY', X, X), math_node('MULTIPLY', Y, Y)))
ang = math_node('ARCTAN2', Y, X)  # -pi..pi
turn = math_node('DIVIDE', math_node('ADD', ang, math.pi), 2 * math.pi)  # 0..1

# Six edge inserts, each a block 1/18 of a turn wide, across the outer rim (and down the side).
seg6 = math_node('FRACT', math_node('MULTIPLY', turn, 6))
inserts = math_node('MULTIPLY', band(seg6, 0.0, 1 / 3, 0.01), band(r, 0.74, 1.2, 0.01))
# A thin printed ring and a dashed ring of 24 ticks around the inlay.
ring = band(r, 0.665, 0.68, 0.004)
seg24 = math_node('FRACT', math_node('MULTIPLY', turn, 24))
dashes = math_node('MULTIPLY', band(seg24, 0.2, 0.62, 0.02), band(r, 0.7, 0.722, 0.004))
# The inlay: a slightly glossier, smooth disc in the middle.
inlay = band(r, -1, 0.62, 0.006)

base_rgb = node('ShaderNodeRGB')
spot_rgb = node('ShaderNodeRGB')
inlay_mul = node('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY')
inlay_mul.inputs['Factor'].default_value = 1
L.new(base_rgb.outputs[0], inlay_mul.inputs[6])
inlay_mul.inputs[7].default_value = (0.78, 0.78, 0.78, 1)

col = mix(inserts, base_rgb.outputs[0], spot_rgb.outputs[0])
col = mix(math_node('MAXIMUM', ring, dashes), col, spot_rgb.outputs[0])
col = mix(inlay, col, inlay_mul.outputs[2])

# Clay: fine speckle in colour and a soft, grainy bump.
noise = node('ShaderNodeTexNoise')
noise.inputs['Scale'].default_value = 90
noise.inputs['Detail'].default_value = 6
L.new(coord.outputs['Object'], noise.inputs['Vector'])
speck = node('ShaderNodeMix', data_type='RGBA', blend_type='OVERLAY')
speck.inputs['Factor'].default_value = 0.12
L.new(col, speck.inputs[6])
L.new(noise.outputs['Fac'], speck.inputs[7])
L.new(speck.outputs[2], bsdf.inputs['Base Color'])

bump = node('ShaderNodeBump')
bump.inputs['Strength'].default_value = 0.08
L.new(noise.outputs['Fac'], bump.inputs['Height'])
L.new(bump.outputs['Normal'], bsdf.inputs['Normal'])

rough = math_node('ADD', 0.62, math_node('MULTIPLY', inlay, -0.3))
L.new(rough, bsdf.inputs['Roughness'])
bsdf.inputs['Specular IOR Level'].default_value = 0.45
chip.data.materials.append(m)

# ---------- Light and camera ----------
light = bpy.data.lights.new('key', 'AREA')
light.size = 3
light.energy = 260
key = bpy.data.objects.new('key', light)
key.location = (-1.6, 2.2, 3.2)
key.rotation_euler = (math.radians(-35), math.radians(-25), 0)
scene.collection.objects.link(key)

rim = bpy.data.lights.new('rim', 'AREA')
rim.size = 4
rim.energy = 70
rim_o = bpy.data.objects.new('rim', rim)
rim_o.location = (1.8, -2.0, 2.5)
rim_o.rotation_euler = (math.radians(38), math.radians(30), 0)
scene.collection.objects.link(rim_o)

cam_data = bpy.data.cameras.new('cam')
cam_data.type = 'ORTHO'
cam_data.ortho_scale = 2.06
cam = bpy.data.objects.new('cam', cam_data)
cam.location = (0, 0, 5)
scene.collection.objects.link(cam)
scene.camera = cam

for value, (base, spot) in CHIPS.items():
    base_rgb.outputs[0].default_value = (*base, 1)
    spot_rgb.outputs[0].default_value = (*spot, 1)
    scene.render.filepath = f'{OUT}/chip-{value}.png'
    bpy.ops.render.render(write_still=True)
    print('wrote', scene.render.filepath)
