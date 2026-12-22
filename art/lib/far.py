"""
Helpers for everything that surrounds the town and moves through it (art/far_*.py, train_*.py, place_*.py).

Game space here means (x, z) with the runway at -z; Blender y = -z. `lean_export` writes small files: positions are
snapped to a grid (meshopt loves round numbers) and normals can be left out (the game computes them).
"""
from kit import *
import kit as _kit


def lean_export(name, obs, grid=1 / 256, normals=True, uvs=True):
    os.makedirs(OUT, exist_ok=True)
    obs = [o for o in obs if o is not None]
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
        me = o.data
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        me.vertices.foreach_set('co', np.round(co / grid) * grid)
        for uv in me.uv_layers:
            a = np.empty(len(uv.data) * 2, np.float32)
            uv.data.foreach_get('uv', a)
            uv.data.foreach_set('uv', np.round(a * 512) / 512)
        me.update()
        a = _kit._col(me)
        c = np.empty(len(a.data) * 4, np.float32)
        a.data.foreach_get('color', c)
        a.data.foreach_set('color', np.round(np.clip(c, 0, 1) * 255) / 255)
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_normals=normals, export_texcoords=uvs,
        export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
        export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression',
        export_animations=False, export_skins=False, export_extras=True, export_cameras=False, export_lights=False,
    )
    print(f'MODEL {name}: {sum(tri_count(o) for o in obs)} tris, {len(obs)} meshes, {sum(max(1, len(o.data.materials)) for o in obs)} draws, {os.path.getsize(path) / 1024:.0f} KB')
    for o in obs:
        print(f'NOTE   {o.name}: {tri_count(o)} tris, {len(o.data.vertices)} verts, {[m.name for m in o.data.materials]}')


# ------------------------------------------------------------------ numpy noise (value noise with smooth interpolation, any shape)

def _hash(ix, iy, seed):
    n = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + seed * 974711) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffffff) / 0xffffff


def vnoise(x, y, seed=0):
    x0, y0 = np.floor(x), np.floor(y)
    fx, fy = x - x0, y - y0
    fx, fy = fx ** 3 * (fx * (fx * 6 - 15) + 10), fy ** 3 * (fy * (fy * 6 - 15) + 10)
    a, b = _hash(x0, y0, seed), _hash(x0 + 1, y0, seed)
    c, d = _hash(x0, y0 + 1, seed), _hash(x0 + 1, y0 + 1, seed)
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy


def fbm(x, y, seed=0, octaves=4, gain=0.5):
    out, amp, tot = 0, 1, 0
    for i in range(octaves):
        c, s = math.cos(i * 1.1), math.sin(i * 1.1)
        out = out + amp * vnoise((x * c - y * s) * 2 ** i, (x * s + y * c) * 2 ** i, seed + i * 17)
        tot += amp
        amp *= gain
    return out / tot


def ridged(x, y, seed=0, octaves=4, gain=0.5):
    out, amp, tot, w = 0, 1, 0, 1
    for i in range(octaves):
        c, s = math.cos(i * 1.3), math.sin(i * 1.3)
        n = 1 - np.abs(vnoise((x * c - y * s) * 2 ** i, (x * s + y * c) * 2 ** i, seed + i * 31) * 2 - 1)
        n = n * n * w
        w = np.clip(n * 1.6, 0, 1)
        out = out + amp * n
        tot += amp
        amp *= gain
    return out / tot


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ props: painted parts -> one object per node

FONT = next((f for f in ('C:/Windows/Fonts/ariblk.ttf', 'C:/Windows/Fonts/arialbd.ttf') if os.path.exists(f)), None)
GLOWS = {'glow1': 1.5, 'glow3': 3.0, 'glow8': 8.0, 'bulb': 6.0, 'window': 2.0}


def M(name):
    if name in GLOWS:
        key = 'T_' + name
        if key not in _kit._mats:
            m = mat(key, 0xffffff, emit=GLOWS[name])
            nt = m.node_tree
            a = nt.nodes.new('ShaderNodeVertexColor')
            a.layer_name = 'Col'
            nt.links.new(a.outputs['Color'], next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Emission Color'])
        return _kit._mats[key]
    if name == 'gold':
        return mat('T_gold', 0xf2b441, 0.24, 1.0)
    return tile(name)


def P(ob, m, color=0xffffff, **kw):
    apply(ob)
    if m == 'window':
        for uv in list(ob.data.uv_layers):
            ob.data.uv_layers.remove(uv)
    return paint(ob, M(m), color, **kw)


def B(w, d, h, x, y, z, color, m='plain', bevel=0.05, rot=(0, 0, 0), seg=1, **kw):
    """Box, z = centre."""
    return P(box(w, d, h, (x, y, z), rot, bevel, seg), m, color, **kw)


def Cx(r, L, x, y, z, color, m='plain', seg=14, bevel=0.03, r2=None):
    """Cylinder along X."""
    return P(cyl(r, L, (x, y, z), (0, math.pi / 2, 0), r2, seg, bevel), m, color)


def Cy(r, L, x, y, z, color, m='plain', seg=16, bevel=0.03, r2=None):
    """Cylinder along Y, r at the front end."""
    return P(cyl(r, L, (x, y, z), (-math.pi / 2, 0, 0), r2, seg, bevel), m, color)


def Cz(r, h, x, y, z, color, m='plain', seg=12, bevel=0.02, r2=None):
    """Standing cylinder, z = bottom."""
    return P(cyl(r, h, (x, y, z + h / 2), (0, 0, 0), r2, seg, bevel), m, color)


def O(r, x, y, z, color, m='plain', scale=(1, 1, 1), sub=2, rot=(0, 0, 0)):
    return P(ball(r, (x, y, z), scale, rot, sub), m, color)


def stick(a, b, r, color, m='plain', seg=5, r2=None):
    a, b = Vector(a), Vector(b)
    d = b - a
    ob = cyl(r, d.length, (0, 0, 0), r2=r2, seg=seg, bevel=0)
    ob.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    ob.location = (a + b) / 2
    return P(ob, m, color)


def pane(w, h, x, y, z, yaw=0, color=0xffc46b, m='window'):
    """A lit pane (one quad, UV 0..1) facing the front, turned by yaw degrees."""
    ob = raw([(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)], [(0, 1, 2, 3)], 'pane')
    if ob.data.polygons[0].normal.y > 0:
        ob.data.flip_normals()
    ob.location = (x, y, z)
    ob.rotation_euler = (0, 0, math.radians(yaw))
    apply(ob)
    paint(ob, M(m), color)
    if m == 'window':
        lay = ob.data.uv_layers.new(name='UVMap')
        for p in ob.data.polygons:
            vs = [ob.data.loops[l].vertex_index for l in p.loop_indices]
            for l, v in zip(p.loop_indices, vs):
                lay.data[l].uv = ((0, 1), (1, 1), (1, 0), (0, 0))[v]
    return ob


def words(s, size, x, y, z, color, yaw=0, m='plain', depth=0.04):
    ob = text(s, size, depth, (0, 0, 0), bevel=0.0, font=FONT, res=1)
    apply(ob)
    ob.location = (x, y, z)
    ob.rotation_euler = (0, 0, math.radians(yaw))
    return P(ob, m, color)


def cap_snow(obs, thick=0.12, tris=260, voxel=0.09, seed=0, **kw):
    return snow(obs, thick=thick, voxel=voxel, tris=tris, seed=seed, clear=kw.pop('clear', 0.5), lump=kw.pop('lump', 0.03), **kw)


def node(name, parts, gap=16, bake=True, **extras):
    """Register a finished node: its parts, joined, with occlusion baked at ship()."""
    parts = [p for p in parts if p is not None]
    glow = [p for p in parts if p.data.materials[0].name[2:] in GLOWS]
    rest = [p for p in parts if p not in glow]
    _nodes.append((name, join(rest, name) if rest else None, glow, extras, bake))


_nodes = []


def ship(file, distance=1.3, strength=0.8, views=((-32, 20), (150, 24)), res=720, spread=9, dist=0.75, per_row=4, grid=1 / 256):
    args = sys.argv[sys.argv.index('--') + 1:]
    offs = [Vector(((i % 12) * 26, (i // 12) * 26, 0)) for i in range(len(_nodes))]
    for (n, body, glow, ex, bake), o in zip(_nodes, offs):
        for p in [body, *glow]:
            if p is not None:
                p.data.transform(Matrix.Translation(o))
    todo = [b for _, b, _, _, bake in _nodes if b is not None and bake]
    if todo:
        ao(todo, distance=distance, strength=strength)
    outs = []
    for (n, body, glow, ex, bake), o in zip(_nodes, offs):
        ob = join([body, *glow], n)
        ob.data.transform(Matrix.Translation(-o))
        ob.data.update()
        for k, v in ex.items():
            ob[k] = [float(q) for q in v] if isinstance(v, (list, tuple)) else v
        outs.append(ob)
    lean_export(file, outs, grid)
    if 'nosheet' not in args:
        only = next((a[5:].split(',') for a in args if a.startswith('only=')), None)
        show = [o for o in outs if only is None or o.name in only]
        for o in outs:
            o.hide_render = o not in show
        x = y = row = 0.0
        for i, o in enumerate(show):
            if i and i % per_row == 0:
                x, y, row = 0.0, y - row - 1.2, 0.0
            w = max(o.dimensions.x, 0.5)
            o.location = (x + w / 2, y, 0)
            x += w + 1.0
            row = max(row, o.dimensions.y)
        preview(file, show, views=views, res=res, samples=24, dist=dist)
    return outs
