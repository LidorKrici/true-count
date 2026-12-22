# Renders the playing surface of the practice table, seen straight down, so the
# app can lay it on its tilted 3D stage. One stage unit (the units Table.tsx
# positions everything in) is 0.01 Blender units; stage y grows downwards.
#
#   blender -b -P tools/blender/table.py -- <texture dir> <output dir>
#
# Writes felt.png (felt and rail, the floor layer) and rail.png (the rail alone,
# with alpha, raised above the felt on the stage).
#
# Textures (all CC0): ambientCG Fabric034 (felt fibres), Poly Haven
# brown_leather (armrest) and dark_wood (chip rail).
import math
import sys

import bpy
import bmesh
from mathutils import Vector

TEX, OUT = sys.argv[sys.argv.index('--') + 1 :][:2]
S = 0.01

# The rail follows the same ellipse as Table.tsx: centre (320, 300), inner radii 432 x 362.
CX, CY, RX, RY = 320, 300, 432, 362
TOP = -620  # the image covers the .felt box: stage x -420..1060, y -620..740
FRAME = (-420, -620, 1060, 740)
PX_PER_UNIT = 1.5


def P(x, y, z=0.0):
    return Vector((x * S, -y * S, z * S))


def u_path(rx, ry, side_top=TOP, n=160):
    """Points along the U: down the left side, round the bottom, up the right side."""
    pts = [(CX - rx, side_top)]
    for i in range(n + 1):
        a = math.pi - math.pi * i / n
        pts.append((CX + rx * math.cos(a), CY + ry * math.sin(a)))
    pts.append((CX + rx, side_top))
    return pts


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------- Render settings ----------
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
for kind in ('OPTIX', 'CUDA'):
    try:
        prefs.compute_device_type = kind
        prefs.get_devices()
        gpus = [d for d in prefs.devices if d.type == kind]
        if gpus:
            for d in prefs.devices:
                d.use = d.type == kind
            scene.cycles.device = 'GPU'
            print('render device:', kind, [d.name for d in gpus])
            break
    except TypeError:
        continue
scene.cycles.samples = 384
scene.cycles.use_denoising = True
scene.render.film_transparent = True
x0, y0, x1, y1 = FRAME
scene.render.resolution_x = round((x1 - x0) * PX_PER_UNIT)
scene.render.resolution_y = round((y1 - y0) * PX_PER_UNIT)
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'
scene.view_settings.look = 'None'

world = bpy.data.worlds.new('room')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.02, 0.022, 0.03, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
scene.world = world

# ---------- Materials ----------


def image(nt, name, non_color=False):
    node = nt.nodes.new('ShaderNodeTexImage')
    node.image = bpy.data.images.load(TEX + name)
    if non_color:
        node.image.colorspace_settings.name = 'Non-Color'
    return node


def tiled(nt, tile):
    coord = nt.nodes.new('ShaderNodeTexCoord')
    mapping = nt.nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (1 / tile, 1 / tile, 1 / tile)
    nt.links.new(coord.outputs['Object'], mapping.inputs['Vector'])
    return mapping.outputs['Vector']


def material(name, color, normal, rough, tile, *, tint=None, gain=1.0, rough_gain=1.0, normal_strength=1.0, sheen=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    uv = tiled(nt, tile)
    col = image(nt, color)
    nt.links.new(uv, col.inputs['Vector'])
    base = col.outputs['Color']
    if tint is not None:
        # Keep the texture's light and dark, but in the colour we want (felt is dyed).
        bw = nt.nodes.new('ShaderNodeRGBToBW')
        nt.links.new(base, bw.inputs['Color'])
        mul = nt.nodes.new('ShaderNodeMix')
        mul.data_type = 'RGBA'
        mul.blend_type = 'MULTIPLY'
        mul.inputs['Factor'].default_value = 1
        mul.inputs[6].default_value = (*tint, 1)
        nt.links.new(bw.outputs['Val'], mul.inputs[7])
        base = mul.outputs[2]
    if gain != 1.0:
        g = nt.nodes.new('ShaderNodeMix')
        g.data_type = 'RGBA'
        g.blend_type = 'MULTIPLY'
        g.inputs['Factor'].default_value = 1
        g.inputs[7].default_value = (gain, gain, gain, 1)
        nt.links.new(base, g.inputs[6])
        base = g.outputs[2]
    nt.links.new(base, bsdf.inputs['Base Color'])
    r = image(nt, rough, non_color=True)
    nt.links.new(uv, r.inputs['Vector'])
    rm = nt.nodes.new('ShaderNodeMath')
    rm.operation = 'MULTIPLY'
    rm.inputs[1].default_value = rough_gain
    nt.links.new(r.outputs['Color'], rm.inputs[0])
    nt.links.new(rm.outputs[0], bsdf.inputs['Roughness'])
    n = image(nt, normal, non_color=True)
    nt.links.new(uv, n.inputs['Vector'])
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.inputs['Strength'].default_value = normal_strength
    nt.links.new(n.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Sheen Weight'].default_value = sheen
    bsdf.inputs['Coat Weight'].default_value = coat
    return m


felt = material(
    'felt', 'fabric034/Fabric034_2K-JPG_Color.jpg', 'fabric034/Fabric034_2K-JPG_NormalGL.jpg', 'fabric034/Fabric034_2K-JPG_Roughness.jpg', 0.9,
    tint=(0.004, 0.085, 0.045), gain=1.0, rough_gain=1.2, normal_strength=0.8, sheen=0.35,
)
leather = material(
    'leather', 'brown_leather_albedo_2k.jpg', 'brown_leather_nor_gl_2k.jpg', 'brown_leather_rough_2k.jpg', 0.55,
    gain=0.4, rough_gain=1.0, normal_strength=1.0, coat=0.04,
)
wood = material(
    'wood', 'dark_wood_diff_2k.jpg', 'dark_wood_nor_gl_2k.jpg', 'dark_wood_rough_2k.jpg', 1.4,
    gain=0.55, rough_gain=0.7, normal_strength=0.5, coat=0.3,
)

# ---------- Felt: the inside of the U, tucked a little under the rail ----------
mesh = bpy.data.meshes.new('felt')
bm = bmesh.new()
verts = [bm.verts.new(P(x, y)) for x, y in u_path(RX + 12, RY + 12)]
bm.faces.new(verts)
bm.to_mesh(mesh)
bm.free()
felt_obj = bpy.data.objects.new('felt', mesh)
felt_obj.data.materials.append(felt)
scene.collection.objects.link(felt_obj)


# ---------- Rail: a padded leather armrest and a lacquered wood chip rail ----------
def tube(name, rx, ry, radius, z, squash, mat):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius * S
    cu.bevel_resolution = 10
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY')
    pts = u_path(rx, ry, TOP - 40)
    sp.points.add(len(pts) - 1)
    for p, (x, y) in zip(sp.points, pts):
        p.co = (*P(x, y), 1)
    ob = bpy.data.objects.new(name, cu)
    ob.location.z = z * S
    ob.scale.z = squash
    ob.data.materials.append(mat)
    scene.collection.objects.link(ob)
    return ob


tube('armrest', RX + 24, RY + 24, 25, 2, 0.62, leather)
tube('chip-rail', RX + 2, RY + 2, 8, 0, 0.45, wood)

# ---------- Light: one wide lamp over the table, a dim fill from the dealer's side ----------
def area(name, x, y, z, size, power, color):
    light = bpy.data.lights.new(name, 'AREA')
    light.size = size * S
    light.energy = power
    light.color = color
    ob = bpy.data.objects.new(name, light)
    ob.location = P(x, y, z)
    scene.collection.objects.link(ob)


area('lamp', 320, 300, 650, 280, 1200, (1.0, 0.9, 0.76))
area('fill', 320, -250, 900, 900, 180, (0.8, 0.88, 1.0))

# ---------- Camera: straight down, orthographic, framing FRAME ----------
cam_data = bpy.data.cameras.new('cam')
cam_data.type = 'ORTHO'
cam_data.ortho_scale = max(x1 - x0, y1 - y0) * S
cam = bpy.data.objects.new('cam', cam_data)
cam.location = P((x0 + x1) / 2, (y0 + y1) / 2, 2000)
scene.collection.objects.link(cam)
scene.camera = cam

scene.render.filepath = OUT + '/felt.png'
bpy.ops.render.render(write_still=True)
print('wrote', scene.render.filepath)

# The rail alone: the app lifts it above the felt so the table has real depth.
felt_obj.hide_render = True
scene.render.filepath = OUT + '/rail.png'
bpy.ops.render.render(write_still=True)
print('wrote', scene.render.filepath)
