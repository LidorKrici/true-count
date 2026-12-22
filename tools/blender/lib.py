# Shared pieces for the Blender render scripts: GPU setup, the scanned CC0
# materials (felt, leather, wood) and the procedural clay chip.
#   import sys; sys.path.insert(0, <this folder>); import lib
import math

import bpy


def setup(samples=256, transparent=True, size=(1024, 1024)):
    """Empty scene, Cycles on the GPU (OptiX, else CUDA), linear 'Standard' view."""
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
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.film_transparent = transparent
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    world = bpy.data.worlds.new('room')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.02, 0.022, 0.03, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.5
    scene.world = world
    return scene


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('wrote', path)


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def area_light(name, loc, size, power, color=(1, 1, 1), rot=(0, 0, 0)):
    light = bpy.data.lights.new(name, 'AREA')
    light.size = size
    light.energy = power
    light.color = color
    ob = bpy.data.objects.new(name, light)
    ob.location = loc
    ob.rotation_euler = rot
    return link(ob)


def emission(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes['Principled BSDF'])
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*color, 1)
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    return m


# ---------- Scanned materials ----------


def scanned(name, tex, color, normal, rough, tile, *, tint=None, gain=1.0, rough_gain=1.0, normal_strength=1.0, sheen=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']

    def image(file, non_color=False):
        node = nt.nodes.new('ShaderNodeTexImage')
        node.image = bpy.data.images.load(tex + file, check_existing=True)
        if non_color:
            node.image.colorspace_settings.name = 'Non-Color'
        nt.links.new(uv, node.inputs['Vector'])
        return node

    coord = nt.nodes.new('ShaderNodeTexCoord')
    mapping = nt.nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (1 / tile,) * 3
    nt.links.new(coord.outputs['Object'], mapping.inputs['Vector'])
    uv = mapping.outputs['Vector']

    base = image(color).outputs['Color']
    if tint is not None:
        bw = nt.nodes.new('ShaderNodeRGBToBW')
        nt.links.new(base, bw.inputs['Color'])
        mul = nt.nodes.new('ShaderNodeMix')
        mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
        mul.inputs['Factor'].default_value = 1
        mul.inputs[6].default_value = (*tint, 1)
        nt.links.new(bw.outputs['Val'], mul.inputs[7])
        base = mul.outputs[2]
    if gain != 1.0:
        g = nt.nodes.new('ShaderNodeMix')
        g.data_type, g.blend_type = 'RGBA', 'MULTIPLY'
        g.inputs['Factor'].default_value = 1
        g.inputs[7].default_value = (gain, gain, gain, 1)
        nt.links.new(base, g.inputs[6])
        base = g.outputs[2]
    nt.links.new(base, bsdf.inputs['Base Color'])
    rm = nt.nodes.new('ShaderNodeMath')
    rm.operation = 'MULTIPLY'
    rm.inputs[1].default_value = rough_gain
    nt.links.new(image(rough, True).outputs['Color'], rm.inputs[0])
    nt.links.new(rm.outputs[0], bsdf.inputs['Roughness'])
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.inputs['Strength'].default_value = normal_strength
    nt.links.new(image(normal, True).outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Sheen Weight'].default_value = sheen
    bsdf.inputs['Coat Weight'].default_value = coat
    return m


def felt(tex, tile=0.9, tint=(0.004, 0.085, 0.045), sheen=0.35):
    return scanned('felt', tex, 'fabric034/Fabric034_2K-JPG_Color.jpg', 'fabric034/Fabric034_2K-JPG_NormalGL.jpg', 'fabric034/Fabric034_2K-JPG_Roughness.jpg', tile,
                   tint=tint, rough_gain=1.2, normal_strength=0.8, sheen=sheen)


def leather(tex, tile=0.55):
    return scanned('leather', tex, 'brown_leather_albedo_2k.jpg', 'brown_leather_nor_gl_2k.jpg', 'brown_leather_rough_2k.jpg', tile,
                   gain=0.4, normal_strength=1.0, coat=0.04)


def wood(tex, tile=1.4, gain=0.55):
    return scanned('wood', tex, 'dark_wood_diff_2k.jpg', 'dark_wood_nor_gl_2k.jpg', 'dark_wood_rough_2k.jpg', tile,
                   gain=gain, rough_gain=0.7, normal_strength=0.5, coat=0.3)


# ---------- The clay chip ----------

WHITE = (0.9, 0.88, 0.82)
GOLD = (0.86, 0.62, 0.2)
# Linear RGB: clay colour and edge-insert colour by denomination.
CHIP_COLORS = {
    '2.5': ((0.62, 0.16, 0.28), WHITE),
    '5': ((0.36, 0.012, 0.014), WHITE),
    '25': ((0.012, 0.16, 0.055), WHITE),
    '100': ((0.012, 0.012, 0.014), WHITE),
    '500': ((0.11, 0.022, 0.24), GOLD),
}
CHIP_DEPTH = 0.34  # thickness for a chip of radius 1


def chip_material(base, spot, name='clay'):
    """Clay with six edge inserts, a printed ring of dashes and a smooth centre inlay.
    Works in the chip's object space: radius 1, axis along local Z."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    bsdf = N['Principled BSDF']

    def mnode(op, a, b=None):
        n = N.new('ShaderNodeMath')
        n.operation = op
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                L.new(v, n.inputs[i])
        return n.outputs[0]

    def band(x, lo, hi, soft=0.004):
        a = mnode('MINIMUM', mnode('MAXIMUM', mnode('DIVIDE', mnode('SUBTRACT', x, lo), soft), 0), 1)
        b = mnode('MINIMUM', mnode('MAXIMUM', mnode('DIVIDE', mnode('SUBTRACT', hi, x), soft), 0), 1)
        return mnode('MULTIPLY', a, b)

    def mix(fac, a, b):
        n = N.new('ShaderNodeMix')
        n.data_type = 'RGBA'
        L.new(fac, n.inputs['Factor'])
        for sock, v in ((6, a), (7, b)):
            if isinstance(v, tuple):
                n.inputs[sock].default_value = (*v, 1)
            else:
                L.new(v, n.inputs[sock])
        return n.outputs[2]

    coord = N.new('ShaderNodeTexCoord')
    xyz = N.new('ShaderNodeSeparateXYZ')
    L.new(coord.outputs['Object'], xyz.inputs[0])
    X, Y = xyz.outputs['X'], xyz.outputs['Y']
    r = mnode('SQRT', mnode('ADD', mnode('MULTIPLY', X, X), mnode('MULTIPLY', Y, Y)))
    turn = mnode('DIVIDE', mnode('ADD', mnode('ARCTAN2', Y, X), math.pi), 2 * math.pi)
    seg6 = mnode('FRACT', mnode('MULTIPLY', turn, 6))
    inserts = mnode('MULTIPLY', band(seg6, 0.0, 1 / 3, 0.01), band(r, 0.74, 1.2, 0.01))
    ring = band(r, 0.665, 0.68)
    seg24 = mnode('FRACT', mnode('MULTIPLY', turn, 24))
    dashes = mnode('MULTIPLY', band(seg24, 0.2, 0.62, 0.02), band(r, 0.7, 0.722))
    inlay = band(r, -1, 0.62, 0.006)

    col = mix(inserts, tuple(base), tuple(spot))
    col = mix(mnode('MAXIMUM', ring, dashes), col, tuple(spot))
    col = mix(inlay, col, tuple(c * 0.78 for c in base))

    noise = N.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 90
    noise.inputs['Detail'].default_value = 6
    L.new(coord.outputs['Object'], noise.inputs['Vector'])
    speck = N.new('ShaderNodeMix')
    speck.data_type, speck.blend_type = 'RGBA', 'OVERLAY'
    speck.inputs['Factor'].default_value = 0.12
    L.new(col, speck.inputs[6])
    L.new(noise.outputs['Fac'], speck.inputs[7])
    L.new(speck.outputs[2], bsdf.inputs['Base Color'])
    bump = N.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.08
    L.new(noise.outputs['Fac'], bump.inputs['Height'])
    L.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    L.new(mnode('ADD', 0.62, mnode('MULTIPLY', inlay, -0.3)), bsdf.inputs['Roughness'])
    bsdf.inputs['Specular IOR Level'].default_value = 0.45
    return m


_chip_mesh = None


def chip(value, loc, radius, rot=(0, 0, 0)):
    """A chip object of the given denomination; all chips share one mesh."""
    global _chip_mesh
    if _chip_mesh is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=1, depth=CHIP_DEPTH)
        tmp = bpy.context.active_object
        bev = tmp.modifiers.new('bevel', 'BEVEL')
        bev.width = 0.05
        bev.segments = 5
        bpy.ops.object.modifier_apply(modifier='bevel')
        bpy.ops.object.shade_smooth()
        _chip_mesh = tmp.data
        _chip_mesh.materials.append(None)
        bpy.data.objects.remove(tmp)
        for v, (base, spot) in CHIP_COLORS.items():
            chip_material(base, spot, f'chip-{v}')
    ob = link(bpy.data.objects.new(f'chip-{value}', _chip_mesh))
    ob.location = loc
    ob.rotation_euler = rot
    ob.scale = (radius, radius, radius)
    # The material sits on the object, so chips of every value share one mesh.
    ob.material_slots[0].link = 'OBJECT'
    ob.material_slots[0].material = bpy.data.materials[f'chip-{value}']
    return ob


def card(image_path, loc, width, rot=(0, 0, 0), back=None):
    """A playing card: a thin rounded plate with the face image on top."""
    h = width * 1.4
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.scale = (width, h, 1)
    m = bpy.data.materials.new('card')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(image_path, check_existing=True)
    tex.extension = 'CLIP'
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
    bsdf.inputs['Roughness'].default_value = 0.35
    bsdf.inputs['Coat Weight'].default_value = 0.15
    ob.data.materials.append(m)
    return ob
