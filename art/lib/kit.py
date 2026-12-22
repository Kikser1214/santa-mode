"""
Santa Mode model kit: helpers for building game models in Blender from a script.

    node tools/art.mjs <script name without .py> [args]      e.g.  node tools/art.mjs pine

Rules of the house (docs/ART.md has the long version):
  * 1 unit = 1 metre. Blender is Z up; the game is Y up and models face +Z there, so in Blender the
    FRONT of a model looks toward -Y. The exporter converts.
  * Shared tileable surfaces are materials called T_<tile> (T_brick, T_plank, ...). The game swaps
    them for its shared materials, so they cost nothing extra. Vertex colour is the tint.
  * Colour lives in the colour attribute "Col" (linear). Baked occlusion is multiplied into it.
"""
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'models')
SHOTS = os.path.join(ROOT, 'shots', 'art')
TILES = ('brick', 'plank', 'shingle', 'plaster', 'stone', 'knit', 'felt', 'leather', 'metal', 'bark', 'ice', 'plain', 'snow')


# ------------------------------------------------------------------ scene

def reset():
    """Empty scene, Cycles on the GPU."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            for d in prefs.devices:
                d.use = d.type == kind
            sc.cycles.device = 'GPU'
            break
        except Exception:
            pass
    sc.cycles.samples = 32
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w')
    sc.world = w
    _mats.clear()
    return sc


def link(ob):
    if ob.name not in bpy.context.scene.collection.objects:
        bpy.context.scene.collection.objects.link(ob)
    return ob


def activate(ob, others=()):
    bpy.ops.object.select_all(action='DESELECT')
    for o in (ob, *others):
        o.select_set(True)
    bpy.context.view_layer.objects.active = ob
    return ob


def obj(mesh, name='part', loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    ob = link(bpy.data.objects.new(name, mesh))
    ob.location = loc
    ob.rotation_euler = rot
    ob.scale = scale if hasattr(scale, '__len__') else (scale,) * 3
    return ob


def deg(*a):
    return tuple(math.radians(x) for x in a) if len(a) > 1 else math.radians(a[0])


# ------------------------------------------------------------------ colour and materials

def lin(hexcol):
    """0xRRGGBB (sRGB) -> linear RGB tuple."""
    out = []
    for s in (16, 8, 0):
        c = ((hexcol >> s) & 255) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def mixc(a, b, k):
    return tuple(x + (y - x) * k for x, y in zip(lin(a) if isinstance(a, int) else a, lin(b) if isinstance(b, int) else b))


_mats = {}


def mat(name, color=0xffffff, rough=0.7, metal=0.0, emit=0.0, alpha=1.0, coat=0.0, sheen=0.0, sheen_color=0xffffff, vcol=True, emit_color=None, transmission=0.0):
    """
    A glTF-safe Principled material. With vcol the colour attribute "Col" drives the base colour
    (and `color` is only the default used by paint()). emit > 0 makes it glow in the game
    (above 1 blooms). T_* materials ignore everything but the name once they are in the game.
    """
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    c = lin(color)
    p.inputs['Base Color'].default_value = (*c, 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    p.inputs['Alpha'].default_value = alpha
    p.inputs['Coat Weight'].default_value = coat
    p.inputs['Coat Roughness'].default_value = 0.08
    p.inputs['Transmission Weight'].default_value = transmission
    if sheen:
        p.inputs['Sheen Weight'].default_value = sheen
        p.inputs['Sheen Tint'].default_value = (*lin(sheen_color), 1)
        p.inputs['Sheen Roughness'].default_value = 0.5
    if emit:
        p.inputs['Emission Color'].default_value = (*(lin(emit_color) if emit_color is not None else c), 1)
        p.inputs['Emission Strength'].default_value = emit
    if vcol and not emit:
        a = nt.nodes.new('ShaderNodeVertexColor')
        a.layer_name = 'Col'
        nt.links.new(a.outputs['Color'], p.inputs['Base Color'])
    if alpha < 1:
        m.surface_render_method = 'BLENDED'
    m['color'] = color
    _mats[name] = m
    return m


_TILE_LOOK = {
    'brick': (0x8a4636, 0.85, 0), 'plank': (0x8a5a38, 0.75, 0), 'shingle': (0x49546b, 0.8, 0), 'plaster': (0xe6d9c4, 0.9, 0),
    'stone': (0x8d93a0, 0.85, 0), 'knit': (0xb5152a, 1, 0), 'felt': (0xb5152a, 0.95, 0), 'leather': (0x2a1a12, 0.45, 0),
    'metal': (0x9aa3b2, 0.35, 0.9), 'bark': (0x4a3426, 0.95, 0), 'ice': (0x9fd4f2, 0.12, 0), 'plain': (0xffffff, 0.65, 0), 'snow': (0xe9f1fb, 0.9, 0),
}


def tile(name, color=None):
    """Shared tileable surface, tinted per part through paint()."""
    base, r, m = _TILE_LOOK[name]
    return mat('T_' + name, base, r, m)


def paint(ob, material, color=None, jitter=0.0, seed=0, top=None, bottom=None):
    """Assign one material and fill "Col". jitter varies brightness per loose part/face; top/bottom blend by height."""
    me = ob.data
    me.materials.clear()
    me.materials.append(material)
    for p in me.polygons:
        p.material_index = 0
    c = lin(color if color is not None else material.get('color', 0xffffff)) if not isinstance(color, tuple) else color
    fill(ob, c)
    if top is not None or bottom is not None:
        zs = [v.co.z for v in me.vertices]
        z0, z1 = min(zs), max(zs)
        t = lin(top) if isinstance(top, int) else (top or c)
        b = lin(bottom) if isinstance(bottom, int) else (bottom or c)
        shade(ob, lambda co, no, col: tuple(b[i] + (t[i] - b[i]) * ((co.z - z0) / max(1e-6, z1 - z0)) for i in range(3)))
    if jitter:
        rng = random.Random(seed)
        lay = me.color_attributes['Col'].data
        for p in me.polygons:
            k = 1 + (rng.random() * 2 - 1) * jitter
            for li in p.loop_indices:
                q = lay[li].color
                lay[li].color = (q[0] * k, q[1] * k, q[2] * k, 1)
    return ob


def _col(me):
    a = me.color_attributes.get('Col')
    if a is None or a.domain != 'CORNER':
        if a is not None:
            me.color_attributes.remove(a)
        a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    me.color_attributes.active_color = a
    me.color_attributes.render_color_index = me.color_attributes.active_color_index
    return a


def fill(ob, rgb):
    a = _col(ob.data)
    n = len(a.data)
    arr = np.ones((n, 4), np.float32)
    arr[:, :3] = rgb
    a.data.foreach_set('color', arr.ravel())
    return ob


def shade(ob, fn):
    """fn(co, normal, rgb) -> rgb, per corner, in object space. For gradients, dirt, frost, painted stripes."""
    me = ob.data
    a = _col(me)
    for p in me.polygons:
        for li in p.loop_indices:
            v = me.vertices[me.loops[li].vertex_index]
            c = a.data[li].color
            r = fn(v.co, v.normal, (c[0], c[1], c[2]))
            a.data[li].color = (max(0, r[0]), max(0, r[1]), max(0, r[2]), 1)
    return ob


# ------------------------------------------------------------------ shapes (all return objects)

def _bm(fn, name):
    bm = bmesh.new()
    fn(bm)
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    return me


def box(w, d, h, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.03, seg=2, name='box'):
    """w along X, d along Y, h along Z. loc is the CENTRE."""
    def f(bm):
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, w * 0.49, d * 0.49, h * 0.49), segments=seg, profile=0.5, affect='EDGES')
    return smooth(obj(_bm(f, name), name, loc, rot))


def cyl(r, h, loc=(0, 0, 0), rot=(0, 0, 0), r2=None, seg=24, bevel=0.02, name='cyl'):
    """Centre at loc, axis Z. r2 = top radius."""
    def f(bm):
        bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else max(1e-4, r2), depth=h)
        if bevel:
            rim = [e for e in bm.edges if len(e.link_faces) == 2 and any(len(q.verts) > 4 for q in e.link_faces)]
            bmesh.ops.bevel(bm, geom=rim, offset=min(bevel, h * 0.45, r * 0.45), segments=2, profile=0.5, affect='EDGES')
    return smooth(obj(_bm(f, name), name, loc, rot))


def ball(r, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), sub=3, name='ball'):
    """Icosphere (even triangles: good for sculpting and remeshing)."""
    def f(bm):
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
        bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return smooth(obj(_bm(f, name), name, loc, rot), 180)


def uvball(r, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), u=24, v=16, name='uvball'):
    def f(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r)
        bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return smooth(obj(_bm(f, name), name, loc, rot), 180)


def torus(R, r, loc=(0, 0, 0), rot=(0, 0, 0), seg=32, ring=10, name='torus'):
    """Lies flat (axis Z)."""
    vs, fs = [], []
    for i in range(seg):
        a = i / seg * math.tau
        for j in range(ring):
            b = j / ring * math.tau
            vs.append(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)))
    for i in range(seg):
        for j in range(ring):
            fs.append((i * ring + j, ((i + 1) % seg) * ring + j, ((i + 1) % seg) * ring + (j + 1) % ring, i * ring + (j + 1) % ring))
    return raw(vs, fs, name, loc, rot, 180)


def raw(verts, faces, name='raw', loc=(0, 0, 0), rot=(0, 0, 0), angle=40):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.validate()
    me.update()
    ob = obj(me, name, loc, rot)
    fix_normals(ob)
    return smooth(ob, angle)


def lathe(profile, seg=32, loc=(0, 0, 0), rot=(0, 0, 0), name='lathe', angle=40, smooth_profile=0):
    """Spin [(radius, z), ...] (bottom to top) round Z. smooth_profile > 0 resamples it as a curve with that many points."""
    pts = [Vector((r, z)) for r, z in profile]
    if smooth_profile:
        pts = _catmull([Vector((p.x, p.y, 0)) for p in pts], smooth_profile)
        pts = [Vector((max(0, p.x), p.y)) for p in pts]
    vs, fs = [], []
    n = len(pts)
    for i in range(seg):
        a = i / seg * math.tau
        for p in pts:
            vs.append((p.x * math.cos(a), p.x * math.sin(a), p.y))
    for i in range(seg):
        for j in range(n - 1):
            a, b = i * n + j, ((i + 1) % seg) * n + j
            fs.append((a, b, b + 1, a + 1))
    ob = raw(vs, fs, name, loc, rot, angle)
    weld(ob)
    cap(ob)
    return ob


def _catmull(pts, n):
    out = []
    m = len(pts) - 1
    for i in range(n):
        t = i / (n - 1) * m
        k = min(int(t), m - 1)
        f = t - k
        p0, p1, p2, p3 = pts[max(0, k - 1)], pts[k], pts[k + 1], pts[min(m, k + 2)]
        out.append(0.5 * ((2 * p1) + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3))
    return out


def tube(points, radius, seg=12, steps=24, loc=(0, 0, 0), name='tube', caps=True, closed=False):
    """Sweep a circle along a smooth curve. radius: number, or fn(u 0..1) -> r or (rx, ry)."""
    pts = _catmull([Vector(p) for p in points], steps) if not closed else [Vector(p) for p in points]
    vs, fs = [], []
    n = len(pts)
    up = Vector((0, 0, 1))
    side = None
    for i, p in enumerate(pts):
        t = ((pts[(i + 1) % n] if closed else pts[min(n - 1, i + 1)]) - (pts[i - 1] if closed else pts[max(0, i - 1)])).normalized()
        if side is None:
            side = t.cross(up if abs(t.z) < 0.95 else Vector((0, 1, 0))).normalized()
        else:
            side = (side - t * side.dot(t)).normalized()
        b = t.cross(side)
        r = radius(i / max(1, n - 1)) if callable(radius) else radius
        rx, ry = r if isinstance(r, (tuple, list)) else (r, r)
        for j in range(seg):
            a = j / seg * math.tau
            vs.append(p + side * math.cos(a) * rx + b * math.sin(a) * ry)
    for i in range(n if closed else n - 1):
        for j in range(seg):
            a, b = i * seg + j, ((i + 1) % n) * seg + j
            fs.append((a, b, ((i + 1) % n) * seg + (j + 1) % seg, i * seg + (j + 1) % seg))
    if caps and not closed:
        fs.append(tuple(range(seg)))
        fs.append(tuple((n - 1) * seg + j for j in range(seg)))
    return raw(vs, fs, name, loc, angle=60)


def slab(outline, depth, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.02, seg=2, name='slab'):
    """Extrude a 2D outline [(x, z), ...] by depth along Y (centred), bevelled. Faces the front."""
    def f(bm):
        vs = [bm.verts.new((x, -depth / 2, z)) for x, z in outline]
        face = bm.faces.new(vs)
        r = bmesh.ops.extrude_face_region(bm, geom=[face])
        bmesh.ops.translate(bm, vec=(0, depth, 0), verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, profile=0.5, affect='EDGES')
    return smooth(obj(_bm(f, name), name, loc, rot))


def text(s, size=1, depth=0.1, loc=(0, 0, 0), rot=(math.pi / 2, 0, 0), bevel=0.01, font=None, name='text', res=3):
    """Bevelled 3D lettering, centred, standing up and facing the front."""
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = s
    cu.size = size
    cu.extrude = depth / 2
    cu.bevel_depth = bevel
    cu.bevel_resolution = 1
    cu.resolution_u = res
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    if font:
        cu.font = bpy.data.fonts.load(font)
    ob = link(bpy.data.objects.new(name, cu))
    ob.location, ob.rotation_euler = loc, rot
    return smooth(bake_mods(ob), 35)


# ------------------------------------------------------------------ editing

def smooth(ob, angle=40):
    me = ob.data
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if angle < 180:
        me.set_sharp_from_angle(angle=math.radians(angle))
    me.update()
    return ob


def fix_normals(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def weld(ob, dist=1e-4):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=dist)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def cap(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    edges = [e for e in bm.edges if e.is_boundary]
    if edges:
        bmesh.ops.holes_fill(bm, edges=edges, sides=0)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def bake_mods(ob):
    """Replace the object's data with the evaluated mesh (applies modifiers, converts curves)."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    if ob.type == 'MESH':
        ob.modifiers.clear()
        ob.data = me
        return ob
    new = obj(me, ob.name)
    new.matrix_world = ob.matrix_world.copy()
    bpy.data.objects.remove(ob)
    return new


def mod(ob, kind, keep=False, **kw):
    """Add a modifier by type name and apply it. mod(ob, 'SUBSURF', levels=2)."""
    m = ob.modifiers.new(kind, kind)
    for k, v in kw.items():
        setattr(m, k, v)
    return ob if keep else bake_mods(ob)


def subsurf(ob, levels=2):
    return smooth(mod(ob, 'SUBSURF', levels=levels, render_levels=levels), 180)


def bevel(ob, width=0.02, seg=2, angle=30):
    return smooth(mod(ob, 'BEVEL', width=width, segments=seg, limit_method='ANGLE', angle_limit=math.radians(angle)))


def remesh(ob, voxel=0.03, relax=4, factor=0.6):
    """Fuse everything in the object into one skin, clay style. Loses paint: paint afterwards."""
    ob = mod(ob, 'REMESH', mode='VOXEL', voxel_size=voxel, use_smooth_shade=True)
    if relax:
        ob = mod(ob, 'SMOOTH', iterations=relax, factor=factor)
    return smooth(ob, 180)


def decimate(ob, tris=None, ratio=None):
    """Reduce to about `tris` triangles."""
    n = tri_count(ob)
    r = ratio if ratio is not None else min(1, tris / max(1, n))
    if r >= 1:
        return ob
    return mod(ob, 'DECIMATE', ratio=r, use_collapse_triangulate=True)


def cut(ob, other, op='DIFFERENCE'):
    """Boolean with `other`, which is removed."""
    ob = mod(ob, 'BOOLEAN', object=other, operation=op, solver='EXACT')
    bpy.data.objects.remove(other)
    return ob


def warp(ob, fn):
    """Move every vertex: fn(co Vector) -> Vector or None."""
    for v in ob.data.vertices:
        r = fn(v.co.copy())
        if r is not None:
            v.co = r
    ob.data.update()
    return ob


def rough_up(ob, amp=0.02, freq=2.0, seed=0, octaves=3):
    """Push vertices along their normals with noise: hand-made, lumpy, weathered."""
    off = Vector((seed * 13.1, seed * 7.7, seed * 3.3))
    no = [v.normal.copy() for v in ob.data.vertices]
    for v, n in zip(ob.data.vertices, no):
        v.co += n * noise.fractal(v.co * freq + off, 0.6, 2.0, octaves) * amp
    ob.data.update()
    return ob


def bend(ob, angle, axis='X', origin=(0, 0, 0)):
    e = link(bpy.data.objects.new('o', None))
    e.location = origin
    bpy.context.view_layer.update()
    ob = mod(ob, 'SIMPLE_DEFORM', deform_method='BEND', deform_axis=axis, angle=angle, origin=e)
    bpy.data.objects.remove(e)
    return ob


def apply(ob):
    """Bake location, rotation and scale into the mesh."""
    ob.data = ob.data.copy() if ob.data.users > 1 else ob.data
    bpy.context.view_layer.update()
    m = ob.matrix_world.copy()
    ob.data.transform(m)
    if m.determinant() < 0:
        ob.data.flip_normals()
    ob.parent = None
    ob.matrix_world = Matrix.Identity(4)
    return ob


def copy(ob, loc=None, rot=None, scale=None):
    c = link(ob.copy())
    c.data = ob.data.copy()
    if loc is not None:
        c.location = loc
    if rot is not None:
        c.rotation_euler = rot
    if scale is not None:
        c.scale = scale if hasattr(scale, '__len__') else (scale,) * 3
    return c


def mirror(ob, axis=0):
    """A mirrored copy across a world axis (0 = X)."""
    c = apply(copy(ob))
    s = [1, 1, 1]
    s[axis] = -1
    c.data.transform(Matrix.Diagonal((*s, 1)))
    c.data.flip_normals()
    return c


def join(obs, name=None):
    """Merge into one object (materials and paint are kept)."""
    obs = [apply(o) for o in obs if o is not None]
    if not obs:
        return None
    for o in obs:
        if o.data.color_attributes.get('Col') is None:
            fill(o, (1, 1, 1))
        for uv in list(o.data.uv_layers)[1:]:
            o.data.uv_layers.remove(uv)
        if o.data.uv_layers:
            o.data.uv_layers[0].name = 'UVMap'
    activate(obs[0], obs[1:])
    if len(obs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    if name:
        ob.name = ob.data.name = name
    return ob


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def densify(ob, edge=1.0):
    """Split long edges so occlusion baked into vertices has somewhere to live."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for _ in range(6):
        long = [e for e in bm.edges if e.calc_length() > edge]
        if not long:
            break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(ob.data)
    bm.free()
    return ob


# ------------------------------------------------------------------ uv

def uv_box(ob, metres=2.0):
    """World-scale box projection: one tile every `metres`. V runs up walls, so bricks and planks lie right."""
    me = ob.data
    lay = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    mw = ob.matrix_world
    nm = mw.to_3x3()
    for p in me.polygons:
        n = (nm @ p.normal).normalized()
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            c = mw @ me.vertices[me.loops[li].vertex_index].co
            if ax == 2:
                u, v = c.x, c.y
            elif ax == 0:
                u, v = c.y, c.z
            else:
                u, v = c.x, c.z
            lay.data[li].uv = (u / metres, v / metres)
    return ob


def uv_slope(ob, metres=2.0):
    """Like uv_box, but V follows the slope: for roofs, so shingle rows run along the eaves."""
    me = ob.data
    lay = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    mw = ob.matrix_world
    nm = mw.to_3x3()
    for p in me.polygons:
        n = (nm @ p.normal).normalized()
        side = Vector((0, 0, 1)).cross(n)
        side = side.normalized() if side.length > 1e-3 else Vector((1, 0, 0))
        up = n.cross(side)
        for li in p.loop_indices:
            c = mw @ me.vertices[me.loops[li].vertex_index].co
            lay.data[li].uv = (c.dot(side) / metres, c.dot(up) / metres)
    return ob


def uv_unwrap(ob, margin=0.01, angle=66):
    """Unique unwrap for texture baking."""
    activate(ob)
    for u in list(ob.data.uv_layers):
        ob.data.uv_layers.remove(u)
    ob.data.uv_layers.new(name='UVMap')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin)
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


# ------------------------------------------------------------------ snow

def snow(obs, thick=0.18, voxel=0.09, slope=0.55, relax=6, tris=1500, color=0xe9f1fb, lump=0.03, seed=0, clear=1.2, name='snow'):
    """
    Lay a soft blanket of snow on everything in `obs` that faces up and is open to the sky.
    Returns ONE object (T_snow). thick = depth in metres, slope = how steep still holds snow
    (normal z), clear = metres of free sky needed above, voxel = detail of the blanket.
    """
    obs = obs if isinstance(obs, (list, tuple)) else [obs]
    src = join([copy(o) for o in obs], 'snowsrc')
    densify(src, max(voxel * 5, thick * 3))
    bm = bmesh.new()
    bm.from_mesh(src.data)
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromBMesh(bm)
    keep = []
    for f in bm.faces:
        if f.normal.z < slope or f.calc_area() < 1e-5:
            continue
        hit = tree.ray_cast(f.calc_center_median() + Vector((0, 0, 0.02)), Vector((0, 0, 1)), clear)
        if hit[0] is None:
            keep.append(f)
    if not keep:
        bm.free()
        bpy.data.objects.remove(src)
        return None
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in set(keep)], context='FACES')
    top = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    bmesh.ops.translate(bm, vec=(0, 0, thick), verts=[v for v in top['geom'] if isinstance(v, bmesh.types.BMVert)])
    for v in bm.verts:
        pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(src.data)
    bm.free()
    src.data.materials.clear()
    ob = mod(src, 'REMESH', mode='VOXEL', voxel_size=voxel, use_smooth_shade=True)
    ob = mod(ob, 'SMOOTH', iterations=relax, factor=0.6)
    if lump:
        rough_up(ob, lump, 1.6, seed)
    if tris:
        ob = decimate(ob, tris)
    ob.name = ob.data.name = name
    paint(ob, tile('snow'), color)
    return smooth(ob, 180)


def icicles(a, b, n, length=(0.12, 0.45), r=0.035, seed=0):
    """A row of icicles hanging between two points."""
    rng = random.Random(seed)
    a, b = Vector(a), Vector(b)
    parts = []
    for i in range(n):
        p = a.lerp(b, (i + rng.random() * 0.8) / n)
        L = rng.uniform(*length)
        k = r * (0.6 + L / length[1] * 0.6)
        parts.append(lathe([(0.0, -L), (k * 0.35, -L * 0.6), (k, 0), (0.0, 0.02)], 6, tuple(p)))
    return paint(join(parts, 'icicles'), tile('ice'))


# ------------------------------------------------------------------ occlusion and texture baking

def ao(obs, distance=1.2, samples=32, strength=0.85, tint=(0.36, 0.40, 0.62), edge=None, floor=True):
    """
    Bake ambient occlusion into the paint of every object. Shadows drift toward `tint` (cold night
    blue) instead of black. edge = densify first (metres). floor adds ground for contact shadows.
    """
    sc = bpy.context.scene
    obs = [o for o in obs if o is not None and o.type == 'MESH']
    for o in obs:
        if edge:
            densify(o, edge)
        _col(o.data)
        if o.data.color_attributes.get('AO'):
            o.data.color_attributes.remove(o.data.color_attributes['AO'])
        a = o.data.color_attributes.new('AO', 'FLOAT_COLOR', 'CORNER')
        o.data.color_attributes.active_color = a
    ground = box(200, 200, 0.02, (0, 0, -0.011), bevel=0) if floor else None
    sc.world.light_settings.distance = distance
    old = sc.cycles.samples
    sc.cycles.samples = samples
    sc.render.bake.target = 'VERTEX_COLORS'
    blank = bpy.data.materials.new('aoblank')
    held = [(o, [m for m in o.data.materials]) for o in obs]
    for o in obs:
        if not o.data.materials:
            o.data.materials.append(blank)
    activate(obs[0], obs[1:])
    bpy.ops.object.bake(type='AO')
    sc.cycles.samples = old
    t = np.array(tint, np.float32)
    for o, ms in held:
        me = o.data
        n = len(me.loops)
        occ = np.empty(n * 4, np.float32)
        me.color_attributes['AO'].data.foreach_get('color', occ)
        k = np.clip(occ.reshape(n, 4)[:, :1], 0, 1)
        k = 1 - (1 - k) * strength
        col = np.empty(n * 4, np.float32)
        c = me.color_attributes['Col']
        c.data.foreach_get('color', col)
        col = col.reshape(n, 4)
        col[:, :3] *= t + (1 - t) * k
        col[:, :3] *= 0.35 + 0.65 * k
        c.data.foreach_set('color', col.ravel())
        me.color_attributes.remove(me.color_attributes['AO'])
        _col(me)
        if not ms:
            me.materials.clear()
    if ground:
        bpy.data.objects.remove(ground)
    return obs


def bake_textures(low, high, name, size=1024, maps=('color', 'normal', 'orm'), cage=0.03, samples=16, margin=12, occlusion=0.35, coat=0.0, sheen=0.0):
    """
    The high-to-low bake: detail of `high` (object or list; knit, folds, strands, pores, stitches)
    lands in textures on `low` (one unwrapped object, call uv_unwrap first). Replaces low's
    materials with one glTF material. maps: color, normal, orm (occlusion, roughness, metal), emit.
    """
    sc = bpy.context.scene
    highs = high if isinstance(high, (list, tuple)) else [high]
    m = bpy.data.materials.new('M_' + name)
    m.use_nodes = True
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    old = sc.cycles.samples
    b = sc.render.bake
    b.target = 'IMAGE_TEXTURES'
    b.use_selected_to_active = True
    b.cage_extrusion = cage
    b.max_ray_distance = cage * 2.5
    b.margin = margin
    low.data.materials.clear()
    low.data.materials.append(m)
    for q in low.data.polygons:
        q.material_index = 0
    img_node = nt.nodes.new('ShaderNodeTexImage')
    nt.nodes.active = img_node

    def go(tag, kind, colorspace='Non-Color', n=samples, **kw):
        im = bpy.data.images.new(f'{name}_{tag}', size, size, alpha=False, float_buffer=False)
        im.colorspace_settings.name = colorspace
        img_node.image = im
        sc.cycles.samples = n
        activate(low, highs)
        bpy.context.view_layer.objects.active = low
        bpy.ops.object.bake(type=kind, **kw)
        return im

    def swap_metal(on):
        """Diffuse bakes come out black on metal, so metal is parked at 0 while colour bakes."""
        for h in highs:
            for ms in h.data.materials:
                if not ms or not ms.use_nodes:
                    continue
                q = next((x for x in ms.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'), None)
                if q is None or q.inputs['Metallic'].is_linked:
                    continue
                if on:
                    ms['_metal'] = q.inputs['Metallic'].default_value
                    q.inputs['Metallic'].default_value = 0
                elif '_metal' in ms:
                    q.inputs['Metallic'].default_value = ms['_metal']

    def add(im, out='Color'):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = im
        return t

    if 'color' in maps:
        b.use_pass_direct = b.use_pass_indirect = False
        b.use_pass_color = True
        swap_metal(True)
        im = go('color', 'DIFFUSE', 'sRGB', 4, pass_filter={'COLOR'})
        swap_metal(False)
        if occlusion:
            sc.world.light_settings.distance = 0.25
            occ = go('occ', 'AO')
            a = np.empty(size * size * 4, np.float32)
            o = np.empty(size * size * 4, np.float32)
            im.pixels.foreach_get(a)
            occ.pixels.foreach_get(o)
            a = a.reshape(-1, 4)
            a[:, :3] *= 1 - (1 - o.reshape(-1, 4)[:, :1]) * occlusion
            im.pixels.foreach_set(a.ravel())
        nt.links.new(add(im).outputs['Color'], p.inputs['Base Color'])
    if 'normal' in maps:
        im = go('normal', 'NORMAL')
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(add(im).outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])
    if 'orm' in maps:
        r = go('rough', 'ROUGHNESS')
        px = np.empty(size * size * 4, np.float32)
        r.pixels.foreach_get(px)
        rough = px.reshape(-1, 4)[:, 0].copy()
        # metalness: emit it from the high materials
        saved = []
        for h in highs:
            for ms in h.data.materials:
                q = next((x for x in ms.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'), None) if ms else None
                if q is None:
                    continue
                v = q.inputs['Metallic'].default_value
                saved.append((ms, q, tuple(q.inputs['Emission Color'].default_value), q.inputs['Emission Strength'].default_value))
                for l in list(ms.node_tree.links):
                    if l.to_socket == q.inputs['Emission Color']:
                        ms.node_tree.links.remove(l)
                q.inputs['Emission Color'].default_value = (v, v, v, 1)
                q.inputs['Emission Strength'].default_value = 1
        mt = go('metal', 'EMIT', n=1)
        for ms, q, c, s in saved:
            q.inputs['Emission Color'].default_value = c
            q.inputs['Emission Strength'].default_value = s
        mt.pixels.foreach_get(px)
        out = np.ones((size * size, 4), np.float32)
        out[:, 1] = rough
        out[:, 2] = px.reshape(-1, 4)[:, 0]
        r.pixels.foreach_set(out.ravel())
        r.name = f'{name}_orm'
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(add(r).outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], p.inputs['Roughness'])
        nt.links.new(sep.outputs['Blue'], p.inputs['Metallic'])
    if 'emit' in maps:
        im = go('emit', 'EMIT', 'sRGB', 1)
        nt.links.new(add(im).outputs['Color'], p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = 1
    p.inputs['Coat Weight'].default_value = coat
    if sheen:
        p.inputs['Sheen Weight'].default_value = sheen
        p.inputs['Sheen Roughness'].default_value = 0.5
    nt.nodes.remove(img_node)
    b.use_selected_to_active = False
    sc.cycles.samples = old
    fill(low, (1, 1, 1))
    return low


# ------------------------------------------------------------------ rigging

def armature(bones, name='rig'):
    """
    bones: [(name, parent or None, (x, y, z)), ...] in Blender space. Every bone stands straight up,
    so in the game each one rests with NO rotation: the pose code can write plain euler angles.
    """
    arm = bpy.data.armatures.new(name)
    ob = link(bpy.data.objects.new(name, arm))
    activate(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    for n, parent, p in bones:
        b = arm.edit_bones.new(n)
        b.head = p
        b.tail = (p[0], p[1], p[2] + 0.08)
        b.roll = 0
        if parent:
            b.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def bind(ob, rig, weights):
    """
    weights: a bone name (rigid), or fn(co) -> {bone: weight} in model space. Weights are normalised.
    Use a function with smooth falloffs at elbows, knees, neck and waist: soft joints, no cracks.
    """
    apply(ob)
    ob.vertex_groups.clear()
    groups = {}
    for v in ob.data.vertices:
        w = {weights: 1.0} if isinstance(weights, str) else weights(v.co)
        tot = sum(w.values()) or 1
        for n, k in w.items():
            if k <= 1e-4:
                continue
            if n not in groups:
                groups[n] = ob.vertex_groups.new(name=n)
            groups[n].add([v.index], k / tot, 'REPLACE')
    ob.parent = rig
    m = ob.modifiers.new('rig', 'ARMATURE')
    m.object = rig
    return ob


def ramp(x, a, b):
    """0 below a, 1 above b, smooth between. For weights and gradients."""
    t = min(1, max(0, (x - a) / ((b - a) or 1e-9)))
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ out

def export(name, obs, texture=1024):
    """Write public/models/<name>.glb. Object names become node names in the game."""
    os.makedirs(OUT, exist_ok=True)
    obs = [o for o in obs if o is not None]
    bpy.ops.object.select_all(action='DESELECT')
    kids = set()
    for o in obs:
        kids.add(o)
        kids.update(o.children_recursive)
    for o in kids:
        o.select_set(True)
        if o.type == 'MESH':
            _col(o.data)
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
        export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
        export_image_format='WEBP', export_image_quality=88,
        export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression',
        export_animations=False, export_skins=True, export_extras=True, export_cameras=False, export_lights=False,
    )
    meshes = [o for o in kids if o.type == 'MESH']
    print(f'MODEL {name}: {sum(tri_count(o) for o in meshes)} tris, {len(meshes)} meshes, '
          f'{sum(max(1, len(o.data.materials)) for o in meshes)} draws, {os.path.getsize(path) / 1024:.0f} KB')
    return path


def preview(name, obs=None, views=((-28, 14), (62, 14), (180, 12), (-20, 50)), res=640, samples=48, night=True, dist=1.0, focus=None):
    """Render a sheet of angles to shots/art/<name>.png. (azimuth, elevation) in degrees, 0 = front."""
    os.makedirs(SHOTS, exist_ok=True)
    sc = bpy.context.scene
    bpy.context.view_layer.update()
    ms = [o for o in (obs or sc.objects) if o.type == 'MESH']
    for o in list(ms):
        ms.extend(k for k in o.children_recursive if k.type == 'MESH')
    lo = Vector((1e9,) * 3)
    hi = -lo
    for o in ms:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    mid = Vector(focus) if focus else (lo + hi) / 2
    rad = max((hi - lo).length / 2, 0.05)
    made = []
    g = box(400, 400, 0.02, (0, 0, min(0, lo.z) - 0.012), bevel=0)
    paint(g, mat('_ground', 0x8fa6cf, 0.95, vcol=False))
    made.append(g)

    def light(kind, energy, color, rot, size=0.05):
        l = bpy.data.lights.new('l', kind)
        l.energy, l.color = energy, lin(color)
        l.angle = size
        o = link(bpy.data.objects.new('l', l))
        o.rotation_euler = deg(*rot)
        made.append(o)
    if night:
        light('SUN', 2.6, 0xb6ccff, (48, 0, -32), 0.06)
        light('SUN', 1.6, 0xffa458, (64, 0, 118), 0.3)
    else:
        light('SUN', 4, 0xfff0dc, (45, 0, -30), 0.05)
    sc.world.use_nodes = True
    bg = next((n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if bg is None:
        bg = sc.world.node_tree.nodes.new('ShaderNodeBackground')
        out = next((n for n in sc.world.node_tree.nodes if n.type == 'OUTPUT_WORLD'), None) or sc.world.node_tree.nodes.new('ShaderNodeOutputWorld')
        sc.world.node_tree.links.new(bg.outputs[0], out.inputs[0])
    bg.inputs[0].default_value = (*lin(0x2a3d78 if night else 0xa8c4ee), 1)
    bg.inputs[1].default_value = 0.8
    cd = bpy.data.cameras.new('cam')
    cd.lens = 60
    cam = link(bpy.data.objects.new('cam', cd))
    made.append(cam)
    sc.camera = cam
    sc.render.resolution_x = sc.render.resolution_y = res
    keep = sc.cycles.samples
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    shots = []
    for i, (az, el) in enumerate(views):
        a, e = math.radians(az), math.radians(el)
        d = rad / math.tan(cd.angle / 2) * 1.08 * dist
        p = mid + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * d
        cam.location = p
        cam.rotation_euler = (mid - p).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(SHOTS, f'_{name}_{i}.png')
        bpy.ops.render.render(write_still=True)
        shots.append(sc.render.filepath)
    cols = min(len(shots), 2 if len(shots) in (2, 4) else 3)
    rows = math.ceil(len(shots) / cols)
    sheet = np.zeros((rows * res, cols * res, 4), np.float32)
    for i, f in enumerate(shots):
        im = bpy.data.images.load(f)
        px = np.empty(res * res * 4, np.float32)
        im.pixels.foreach_get(px)
        r, c = rows - 1 - i // cols, i % cols
        sheet[r * res:(r + 1) * res, c * res:(c + 1) * res] = px.reshape(res, res, 4)
        bpy.data.images.remove(im)
        os.remove(f)
    im = bpy.data.images.new('sheet', cols * res, rows * res)
    im.pixels.foreach_set(sheet.ravel())
    im.filepath_raw = os.path.join(SHOTS, name + '.png')
    im.file_format = 'PNG'
    im.save()
    for o in made:
        bpy.data.objects.remove(o)
    sc.cycles.samples = keep
    print(f'PREVIEW shots/art/{name}.png')
