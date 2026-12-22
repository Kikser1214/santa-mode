"""
Hero kit: the extra tools the hero models (Santa, sleigh, reindeer, payloads) need on top of kit.py.

  * P(x, y, z)            game coordinates (Y up, front +Z) -> Blender (Z up, front -Y)
  * numpy sculpting       vco / sculpt / vpaint / fbm: displace and paint dense meshes fast
  * hmat                  materials for the HIGH models: paint + procedural bump, mottle, roughness
  * surface / strands / blobs / fleece    clay, hair locks, fur tufts
  * low_of                a light model from the high one (fuse, relax, decimate)
  * unwrap_parts + bake_parts + atlas_material   several low parts, one texture atlas, each part
                          baked only from its own high parts (so a sleeve never prints on the coat)
  * weights / chain / skin   smooth skinning
"""
import kit
from kit import *

_catmull = kit._catmull


def P(x, y, z):
    """Game space (x, y up, z front) -> Blender space."""
    return (x, -z, y)


def PV(p):
    return Vector((p[0], -p[2], p[1]))


def args():
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


# ------------------------------------------------------------------ numpy access

def vco(ob):
    n = len(ob.data.vertices)
    a = np.empty(n * 3, np.float32)
    ob.data.vertices.foreach_get('co', a)
    return a.reshape(n, 3).astype(np.float64)


def set_vco(ob, a):
    ob.data.vertices.foreach_set('co', np.asarray(a, np.float32).ravel())
    ob.data.update()
    return ob


def vno(ob):
    n = len(ob.data.vertices)
    a = np.empty(n * 3, np.float32)
    ob.data.vertices.foreach_get('normal', a)
    return a.reshape(n, 3).astype(np.float64)


def game(co):
    """Columns of a Blender coordinate array as game x, y (up), z (front)."""
    return co[:, 0], co[:, 2], -co[:, 1]


def _hash(ix, iy, iz, seed):
    h = (ix * 374761393 + iy * 668265263 + iz * 1440662683 + seed * 362437) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffffff) / float(0xffffff)


def vnoise(p, seed=0):
    """Value noise 0..1 for an (n, 3) array."""
    p = np.asarray(p, np.float64)
    i = np.floor(p).astype(np.int64)
    f = p - i
    u = f * f * (3 - 2 * f)
    x, y, z = i[:, 0], i[:, 1], i[:, 2]

    def c(dx, dy, dz):
        return _hash(x + dx, y + dy, z + dz, seed)
    x0 = c(0, 0, 0) * (1 - u[:, 0]) + c(1, 0, 0) * u[:, 0]
    x1 = c(0, 1, 0) * (1 - u[:, 0]) + c(1, 1, 0) * u[:, 0]
    x2 = c(0, 0, 1) * (1 - u[:, 0]) + c(1, 0, 1) * u[:, 0]
    x3 = c(0, 1, 1) * (1 - u[:, 0]) + c(1, 1, 1) * u[:, 0]
    y0 = x0 * (1 - u[:, 1]) + x1 * u[:, 1]
    y1 = x2 * (1 - u[:, 1]) + x3 * u[:, 1]
    return y0 * (1 - u[:, 2]) + y1 * u[:, 2]


def fbm(p, freq=1.0, octaves=3, seed=0):
    """Fractal noise, about -1..1."""
    p = np.asarray(p, np.float64) * freq
    a, s, n = 0.5, 0.0, 0.0
    for o in range(octaves):
        s = s + a * (vnoise(p + o * 17.31, seed + o) * 2 - 1)
        n += a
        a *= 0.5
        p = p * 2.03
    return s / n


def sstep(a, b, x):
    t = np.clip((np.asarray(x, np.float64) - a) / ((b - a) or 1e-9), 0, 1)
    return t * t * (3 - 2 * t)


def gauss(x, c, w):
    return np.exp(-((np.asarray(x, np.float64) - c) / w) ** 2)


def sculpt(ob, fn):
    """fn(co, normal) -> (n,) distances along the normal, or (n, 3) offsets. Arrays in Blender space."""
    co, no = vco(ob), vno(ob)
    d = np.asarray(fn(co, no))
    set_vco(ob, co + (no * d[:, None] if d.ndim == 1 else d))
    return ob


def vpaint(ob, rgb, rough=None):
    """
    Paint by vertex. rgb: hex, linear tuple, (n, 3) array or fn(co, normal) -> (n, 3) linear.
    rough: optional (n,) array or fn -> roughness, for materials made with hmat(vrough=True).
    """
    me = ob.data
    n = len(me.vertices)
    li = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', li)
    co = no = None
    if callable(rgb) or callable(rough):
        co, no = vco(ob), vno(ob)
    if callable(rgb):
        rgb = rgb(co, no)
    elif isinstance(rgb, int):
        rgb = np.tile(np.array(lin(rgb)), (n, 1))
    elif not isinstance(rgb, np.ndarray):
        rgb = np.tile(np.array(rgb, np.float64), (n, 1))
    a = kit._col(me)
    arr = np.ones((len(li), 4), np.float32)
    arr[:, :3] = np.clip(rgb, 0, None)[li]
    a.data.foreach_set('color', arr.ravel())
    if rough is not None:
        if callable(rough):
            rough = rough(co, no)
        r = me.color_attributes.get('Rgh') or me.color_attributes.new('Rgh', 'FLOAT_COLOR', 'CORNER')
        arr = np.ones((len(li), 4), np.float32)
        arr[:, :3] = np.clip(np.asarray(rough, np.float64), 0.02, 1)[li][:, None]
        r.data.foreach_set('color', arr.ravel())
        kit._col(me)
    return ob


def cmix(a, b, k):
    """Blend linear colours: a, b hex or arrays; k (n,) array -> (n, 3)."""
    a = np.array(lin(a)) if isinstance(a, int) else np.asarray(a)
    b = np.array(lin(b)) if isinstance(b, int) else np.asarray(b)
    k = np.asarray(k)[:, None]
    return a * (1 - k) + b * k


# ------------------------------------------------------------------ materials for the high models

_hm = {}


def hmat(name, rough=0.8, metal=0.0, bump=0.0, scale=150.0, detail=2.0, stretch=(1, 1, 1), kind='noise',
         mottle=0.0, mottle_scale=6.0, rough_var=0.0, vrough=False, emit=0.0, emit_color=0xffffff):
    """
    Material for a HIGH model (it only exists to be baked). Colour comes from paint ("Col").
    bump: depth in metres of a procedural grain (kind noise | voronoi), scale = features per metre,
    stretch scales the pattern's space (0.1 along an axis draws streaks along it: hair).
    mottle: blotchy brightness change. rough_var: blotchy roughness. vrough: roughness from "Rgh" paint.
    """
    if name in _hm:
        return _hm[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    L = nt.links.new
    p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    col = nt.nodes.new('ShaderNodeVertexColor')
    col.layer_name = 'Col'
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = stretch
    L(tc.outputs['Object'], mp.inputs['Vector'])
    base = col.outputs['Color']
    if mottle or rough_var:
        nz = nt.nodes.new('ShaderNodeTexNoise')
        nz.inputs['Scale'].default_value = mottle_scale
        nz.inputs['Detail'].default_value = 3
        L(tc.outputs['Object'], nz.inputs['Vector'])
        if mottle:
            mr = nt.nodes.new('ShaderNodeMapRange')
            mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value = 0.25, 0.75
            mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = 1 - mottle, 1 + mottle
            L(nz.outputs[0], mr.inputs['Value'])
            hs = nt.nodes.new('ShaderNodeHueSaturation')
            L(base, hs.inputs['Color'])
            L(mr.outputs[0], hs.inputs['Value'])
            base = hs.outputs['Color']
        if rough_var and not vrough:
            mr = nt.nodes.new('ShaderNodeMapRange')
            mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value = 0.25, 0.75
            mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = rough - rough_var, rough + rough_var
            L(nz.outputs[0], mr.inputs['Value'])
            L(mr.outputs[0], p.inputs['Roughness'])
    if vrough:
        ra = nt.nodes.new('ShaderNodeVertexColor')
        ra.layer_name = 'Rgh'
        L(ra.outputs['Color'], p.inputs['Roughness'])
    if not emit:
        L(base, p.inputs['Base Color'])
    else:
        p.inputs['Emission Color'].default_value = (*lin(emit_color), 1)
        p.inputs['Emission Strength'].default_value = emit
        L(base, p.inputs['Base Color'])
    if bump:
        tx = nt.nodes.new('ShaderNodeTexVoronoi' if kind == 'voronoi' else 'ShaderNodeTexNoise')
        tx.inputs['Scale'].default_value = scale
        if kind != 'voronoi':
            tx.inputs['Detail'].default_value = detail
        L(mp.outputs['Vector'], tx.inputs['Vector'])
        bn = nt.nodes.new('ShaderNodeBump')
        bn.inputs['Strength'].default_value = 1.0
        bn.inputs['Distance'].default_value = bump
        L(tx.outputs[0], bn.inputs['Height'])
        L(bn.outputs['Normal'], p.inputs['Normal'])
    m['color'] = 0xffffff
    _hm[name] = m
    return m


def dress(ob, material, rgb=None, rough=None):
    """Give a high part its material and paint."""
    ob.data.materials.clear()
    ob.data.materials.append(material)
    n = len(ob.data.polygons)
    ob.data.polygons.foreach_set('material_index', np.zeros(n, np.int32))
    if rgb is not None:
        vpaint(ob, rgb, rough)
    elif ob.data.color_attributes.get('Col') is None:
        fill(ob, (1, 1, 1))
    return ob


# ------------------------------------------------------------------ shapes

def curve1(table, n=240):
    """[(x, value), ...] -> smooth fn(x array) -> value (Catmull-Rom through the points)."""
    pts = _catmull([Vector((a, b, 0)) for a, b in table], n)
    xs = np.array([q.x for q in pts])
    ys = np.array([q.y for q in pts])
    o = np.argsort(xs)
    xs, ys = xs[o], ys[o]
    return lambda x: np.interp(x, xs, ys)


def loop_smooth(pts, n):
    """Closed Catmull-Rom through pts, n samples."""
    pts = [Vector(p) for p in pts]
    m = len(pts)
    out = []
    for i in range(n):
        t = i / n * m
        k = int(t) % m
        f = t - int(t)
        p0, p1, p2, p3 = pts[(k - 1) % m], pts[k], pts[(k + 1) % m], pts[(k + 2) % m]
        out.append(0.5 * ((2 * p1) + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3))
    return out


def mesh_from(vs, fs, name='mesh', angle=180):
    me = bpy.data.meshes.new(name)
    vs = np.asarray(vs, np.float32).reshape(-1, 3)
    fs = np.asarray(fs, np.int32)
    k = fs.shape[1]
    me.vertices.add(len(vs))
    me.vertices.foreach_set('co', vs.ravel())
    me.loops.add(fs.size)
    me.loops.foreach_set('vertex_index', fs.ravel())
    me.polygons.add(len(fs))
    me.polygons.foreach_set('loop_start', np.arange(0, fs.size, k, dtype=np.int32))
    me.update(calc_edges=True)
    me.validate()
    ob = obj(me, name)
    return smooth(ob, angle)


def surface(pts, name='surf', closed=True, caps=True, flip=False):
    """A skin through a grid of points (rows, cols, 3): rows run bottom to top, columns go round."""
    pts = np.asarray(pts, np.float64)
    R, C, _ = pts.shape
    idx = np.arange(R * C).reshape(R, C)
    nxt = np.roll(idx, -1, 1)
    a, b, c, d = idx[:-1], nxt[:-1], nxt[1:], idx[1:]
    if not closed:
        a, b, c, d = a[:, :-1], b[:, :-1], c[:, :-1], d[:, :-1]
    fs = np.stack([a, b, c, d] if not flip else [d, c, b, a], -1).reshape(-1, 4)
    ob = mesh_from(pts.reshape(-1, 3), fs, name)
    if caps:
        cap(ob)
    fix_normals(ob)
    return ob


def _strand_arrays(points, radius, seg, steps, ridges, ridge, flat, up, twist):
    pts = _catmull([Vector(p) for p in points], steps)
    n = len(pts)
    upv = Vector(up).normalized() if up is not None else Vector((0, 0, 1))
    vs = []
    side = None
    for i, p in enumerate(pts):
        t = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
        if side is None:
            side = t.cross(upv)
            if side.length < 1e-4:
                side = t.cross(Vector((1, 0, 0)))
            side.normalize()
        else:
            side = (side - t * side.dot(t)).normalized()
        b = t.cross(side)
        u = i / (n - 1)
        r = radius(u) if callable(radius) else radius
        tw = twist * u
        for j in range(seg):
            a = j / seg * math.tau
            k = 1 + ridge * math.cos(ridges * (a + tw)) if ridges else 1
            vs.append(p + side * (math.cos(a) * r * k) + b * (math.sin(a) * r * k * flat))
    fs = []
    for i in range(n - 1):
        for j in range(seg):
            fs.append((i * seg + j, (i + 1) * seg + j, (i + 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg))
    return vs, fs, n


def strands(specs, name='locks', seg=12, steps=18, ridges=0, ridge=0.12):
    """
    Hair locks / ropes in one object. Each spec: dict(points=[...], radius=fn(u) or number,
    flat=1.0 (squash across `up`), up=(x, y, z), twist=0.0, ridges=..., ridge=...).
    Ends are closed with a point.
    """
    V, F = [], []
    for s in specs:
        vs, fs, n = _strand_arrays(s['points'], s.get('radius', 0.02), s.get('seg', seg), s.get('steps', steps),
                                   s.get('ridges', ridges), s.get('ridge', ridge), s.get('flat', 1.0), s.get('up'), s.get('twist', 0.0))
        sg = s.get('seg', seg)
        o = len(V)
        V.extend(vs)
        F.extend((a + o, b + o, c + o, d + o) for a, b, c, d in fs)
        pts = _catmull([Vector(p) for p in s['points']], s.get('steps', steps))
        for end, ring in ((pts[0], 0), (pts[-1], n - 1)):
            ci = len(V)
            V.append(end)
            for j in range(sg):
                a, b = o + ring * sg + j, o + ring * sg + (j + 1) % sg
                F.append((ci, b, a, a) if ring == 0 else (ci, a, b, b))
    # the cap triangles were written as degenerate quads: rebuild them as real triangles
    me = bpy.data.meshes.new(name)
    faces = [tuple(dict.fromkeys(f)) for f in F]
    me.from_pydata([tuple(v) for v in V], [], faces)
    me.validate()
    me.update()
    ob = obj(me, name)
    fix_normals(ob)
    return smooth(ob, 180)


_ico = {}


def _ico_arrays(sub):
    if sub not in _ico:
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        vs = np.array([v.co[:] for v in bm.verts], np.float64)
        fs = np.array([[v.index for v in f.verts] for f in bm.faces], np.int32)
        bm.free()
        _ico[sub] = (vs, fs)
    return _ico[sub]


def blobs(centres, radii, axes=None, stretch=1.0, sub=2, name='blobs', squash=1.0):
    """Many ellipsoids in one object: radius r across, r * stretch along `axes` (default up), r * squash on the third axis."""
    tv, tf = _ico_arrays(sub)
    c = np.asarray(centres, np.float64).reshape(-1, 3)
    n = len(c)
    r = np.broadcast_to(np.asarray(radii, np.float64), (n,))
    st = np.broadcast_to(np.asarray(stretch, np.float64), (n,))
    if axes is None:
        z = np.tile(np.array([0.0, 0, 1]), (n, 1))
    else:
        z = np.asarray(axes, np.float64).reshape(-1, 3)
        z = z / (np.linalg.norm(z, axis=1, keepdims=True) + 1e-12)
    ref = np.where(np.abs(z[:, 2:3]) < 0.9, np.array([[0.0, 0, 1]]), np.array([[1.0, 0, 0]]))
    x = np.cross(ref, z)
    x /= np.linalg.norm(x, axis=1, keepdims=True) + 1e-12
    y = np.cross(z, x)
    v = (c[:, None, :]
         + x[:, None, :] * (tv[None, :, 0:1] * r[:, None, None])
         + y[:, None, :] * (tv[None, :, 1:2] * r[:, None, None] * squash)
         + z[:, None, :] * (tv[None, :, 2:3] * (r * st)[:, None, None]))
    f = tf[None, :, :] + (np.arange(n) * len(tv))[:, None, None]
    return mesh_from(v.reshape(-1, 3), f.reshape(-1, 3), name)


def scatter(ob, count, seed=0):
    """Random points on a mesh, even by area -> (points (n, 3), normals (n, 3)) in object space."""
    me = ob.data
    me.calc_loop_triangles()
    nt = len(me.loop_triangles)
    tri = np.empty(nt * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', tri)
    tri = tri.reshape(nt, 3)
    co = vco(ob)
    a, b, c = co[tri[:, 0]], co[tri[:, 1]], co[tri[:, 2]]
    cr = np.cross(b - a, c - a)
    area = np.linalg.norm(cr, axis=1)
    rng = np.random.default_rng(seed)
    pick = rng.choice(nt, count, p=area / area.sum())
    u, v = rng.random(count), rng.random(count)
    flip = u + v > 1
    u[flip], v[flip] = 1 - u[flip], 1 - v[flip]
    pts = a[pick] + (b[pick] - a[pick]) * u[:, None] + (c[pick] - a[pick]) * v[:, None]
    nor = cr[pick] / (area[pick][:, None] + 1e-12)
    return pts, nor


def fleece(base, count, tuft=0.02, seed=0, droop=(0, 0, -0.3), voxel=0.005, relax=2, stretch=1.3, lift=0.3, jitter=0.5):
    """
    Shearling / fur trim: tufts sprout all over `base` (which is used up), lean with `droop`, and
    everything fuses into one lumpy fleece. tuft = tuft radius in metres.
    """
    apply(base)
    pts, nor = scatter(base, count, seed)
    rng = np.random.default_rng(seed + 1)
    ax = nor + np.array(droop) + rng.normal(0, jitter, (count, 3)) * 0.5
    r = tuft * rng.uniform(0.6, 1.5, count) ** 1.3
    tf = blobs(pts + nor * (r[:, None] * lift), r, ax, stretch=stretch * rng.uniform(0.8, 1.3, count), sub=2)
    ob = join([base, tf], base.name)
    if voxel:
        ob = remesh(ob, voxel, relax, 0.5)
    return ob


def low_of(obs, voxel, tris, relax=2, name='low', inflate=0.0, soft=(), soft_voxel=0.018, soft_relax=12, soft_inflate=0.002):
    """The light version of some high parts: fused into one skin at `voxel`, relaxed, cut down to `tris`.
    Parts in `soft` (fur) go in as a soft, rounded envelope: their tufts live in the normal map, not in jagged triangles."""
    hard = [copy(x) for x in (obs if isinstance(obs, (list, tuple)) else [obs])]
    if soft:
        env = remesh(join([copy(x) for x in soft], 'env'), soft_voxel, soft_relax, 0.7)
        sculpt(env, lambda co, no: np.full(len(co), soft_inflate))
        hard.append(env)
    o = join(hard, name)
    o.data.materials.clear()
    o = remesh(o, voxel, relax, 0.5)
    if inflate:
        sculpt(o, lambda co, no: np.full(len(co), inflate))
    o = decimate(o, tris)
    o.name = o.data.name = name
    fill(o, (1, 1, 1))
    o = smooth(o, 180)
    print('NOTE low %s: %d tris' % (name, tri_count(o)), flush=True)
    return o


def lune(centre, r, a0, a1, half=1.0, nu=10, nv=8, thick=0.004, name='lid'):
    """
    An eyelid: a strip of a sphere hinged on the X axis through `centre` (Blender space). Angles in
    degrees from straight ahead (-Y) toward up: a0 = lower edge, a1 = far edge. half = how far it
    reaches across (0..1 of the radius).
    """
    rows = []
    for j in range(nv + 1):
        a = math.radians(a0 + (a1 - a0) * j / nv)
        row = []
        for i in range(nu + 1):
            x = (i / nu * 2 - 1) * r * half
            rr = math.sqrt(max(1e-8, r * r - x * x))
            row.append((centre[0] + x, centre[1] - math.cos(a) * rr, centre[2] + math.sin(a) * rr))
        rows.append(row)
    ob = surface(np.array(rows), name, closed=False, caps=False)
    out = ((vco(ob) - np.array(centre)) * vno(ob)).sum()
    if out < 0:
        ob.data.flip_normals()
    if thick:
        ob = fix_normals(mod(ob, 'SOLIDIFY', thickness=thick, offset=-1))
    return smooth(ob, 180)


# ------------------------------------------------------------------ atlas baking

def uv_charts(ob, margin=0.004, rounds=10, least=14):
    """
    Unwrap a decimated, lumpy mesh into a few big charts (smart project shreds such a mesh into
    hundreds of scraps and wastes most of the texture). Faces are grouped by which of the six
    axes their neighbourhood faces, the borders become seams, then a real unwrap and a tight pack.
    """
    me = ob.data
    me.calc_loop_triangles()
    nf = len(me.polygons)
    nrm = np.empty(nf * 3, np.float32)
    me.polygons.foreach_get('normal', nrm)
    nrm = nrm.reshape(-1, 3)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
    pairs = np.array([(e.link_faces[0].index, e.link_faces[1].index) for e in bm.edges if len(e.link_faces) == 2], np.int64).reshape(-1, 2)
    fa, fb = pairs[:, 0], pairs[:, 1]
    n = nrm.copy()
    for _ in range(rounds):
        acc = n.copy()
        np.add.at(acc, fa, n[fb])
        np.add.at(acc, fb, n[fa])
        n = acc / np.maximum(np.linalg.norm(acc, axis=1, keepdims=True), 1e-9)
    axes = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)], np.float32)
    lab = np.argmax(n @ axes.T, axis=1)
    for _ in range(6):                                           # majority vote: no ragged borders
        cnt = np.zeros((nf, 6), np.float32)
        np.add.at(cnt, (fa, lab[fb]), 1)
        np.add.at(cnt, (fb, lab[fa]), 1)
        cnt[np.arange(nf), lab] += 0.5
        lab = np.argmax(cnt, axis=1)
    # scraps join their biggest neighbour
    nb = [[] for _ in range(nf)]
    for x, y in pairs:
        nb[x].append(y)
        nb[y].append(x)
    for _ in range(3):
        comp = np.full(nf, -1, np.int64)
        groups = []
        for f0 in range(nf):
            if comp[f0] >= 0:
                continue
            c = len(groups)
            comp[f0] = c
            stack, mem = [f0], [f0]
            while stack:
                f = stack.pop()
                for g in nb[f]:
                    if comp[g] < 0 and lab[g] == lab[f0]:
                        comp[g] = c
                        stack.append(g)
                        mem.append(g)
            groups.append(mem)
        changed = False
        for mem in groups:
            if len(mem) >= least:
                continue
            votes = {}
            for f in mem:
                for g in nb[f]:
                    if comp[g] != comp[f]:
                        votes[lab[g]] = votes.get(lab[g], 0) + 1
            if votes:
                best = max(votes, key=votes.get)
                for f in mem:
                    lab[f] = best
                changed = True
        if not changed:
            break
    for e in bm.edges:
        lf = e.link_faces
        e.seam = bool(len(lf) != 2 or lab[lf[0].index] != lab[lf[1].index])
    bm.to_mesh(me)
    bm.free()
    for u in list(me.uv_layers):
        me.uv_layers.remove(u)
    me.uv_layers.new(name='UVMap')
    activate(ob)
    ts = bpy.context.scene.tool_settings
    sync = ts.use_uv_select_sync
    ts.use_uv_select_sync = True
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0.001)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    try:
        bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=margin)
    except TypeError:
        bpy.ops.uv.pack_islands(margin=margin)
    bpy.ops.object.mode_set(mode='OBJECT')
    ts.use_uv_select_sync = sync
    return ob


def unwrap_parts(lows, margin=0.004, angle=66):
    """
    Give several low parts one shared texture atlas. A part with ob['texel'] = 2 gets twice the
    resolution. Returns the parts again (new objects, same names and order).
    """
    names, ks, props = [], [], []
    for i, o in enumerate(lows):
        apply(o)
        k = float(o.get('texel', 1.0))
        m = bpy.data.materials.new(f'_part{i:03d}')
        o.data.materials.clear()
        o.data.materials.append(m)
        o.data.polygons.foreach_set('material_index', np.zeros(len(o.data.polygons), np.int32))
        if k != 1:
            o.data.transform(Matrix.Scale(k, 4))
        names.append(o.name)
        ks.append(k)
        props.append({q: o[q] for q in o.keys() if not q.startswith('_')})
    j = join(lows, '_atlas')
    uv_charts(j, margin)
    activate(j)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='MATERIAL')
    bpy.ops.object.mode_set(mode='OBJECT')
    by = {}
    for o in bpy.context.scene.objects:
        if o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name.startswith('_part'):
            by[o.data.materials[0].name] = o
    out = []
    for i, n in enumerate(names):
        o = by[f'_part{i:03d}']
        o.name = o.data.name = n
        if ks[i] != 1:
            o.data.transform(Matrix.Scale(1 / ks[i], 4))
        for q, v in props[i].items():
            o[q] = v
        smooth(o, 180)
        out.append(o)
    return out


def _read(im):
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(-1, 4)


def _swap_metal(highs, on):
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


def bake_parts(parts, size=1024, samples=10, want=('color', 'ao', 'normal', 'rough', 'metal'), ao_dist=0.18, note=''):
    """
    parts: [(low, [high, ...], cage metres[, world]), ...]; the lows share an atlas (unwrap_parts).
    Every low is baked from its own highs only. Occlusion sees the highs of all parts and nothing else (a low
    model lying a hair above its neighbour's fur used to print dark blotches); give `world`, a list of
    highs, when parts exclude each other (four different antlers on one head). low['ao'] scales its occlusion. Returns {'color': (N, 4), 'ao', 'normal', 'rough',
    'metal', 'emit', 'mask': (N,) bool}: raw arrays, to hand to atlas_material().
    """
    sc = bpy.context.scene
    b = sc.render.bake
    N = size * size
    out = {k: np.zeros((N, 4), np.float32) for k in want}
    hit = np.zeros(N, bool)
    old = sc.cycles.samples
    b.target = 'IMAGE_TEXTURES'
    b.use_clear = True
    b.margin = 0
    tmp = bpy.data.materials.new('_bake')
    tmp.use_nodes = True
    nt = tmp.node_tree
    pb = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    pb.inputs['Emission Color'].default_value = (1, 1, 1, 1)
    pb.inputs['Emission Strength'].default_value = 1
    node = nt.nodes.new('ShaderNodeTexImage')
    nt.nodes.active = node
    srgb = bpy.data.images.new('_bake_srgb', size, size, alpha=True)
    srgb.colorspace_settings.name = 'sRGB'
    linr = bpy.data.images.new('_bake_lin', size, size, alpha=True)
    linr.colorspace_settings.name = 'Non-Color'
    sc.world.light_settings.distance = ao_dist
    every = [h for q in parts for h in q[1] if h is not None]
    shown = {o: o.hide_render for o in bpy.context.scene.objects}
    for part in parts:
        low, highs, cage = part[:3]
        highs = [h for h in highs if h is not None]
        world = set(part[3] if len(part) > 3 else every) | set(highs) | {low}
        for o in bpy.context.scene.objects:
            if o.type == 'MESH':
                o.hide_render = o not in world
        held = list(low.data.materials)
        low.data.materials.clear()
        low.data.materials.append(tmp)
        low.data.polygons.foreach_set('material_index', np.zeros(len(low.data.polygons), np.int32))

        def go(kind, im, n, s2a=True, **kw):
            node.image = im
            sc.cycles.samples = n
            b.use_selected_to_active = s2a
            b.cage_extrusion = cage
            b.max_ray_distance = cage * 2.5
            activate(low, highs if s2a else ())
            bpy.context.view_layer.objects.active = low
            bpy.ops.object.bake(type=kind, **kw)
            return _read(im)

        mask = go('EMIT', linr, 1, s2a=False)[:, 0] > 0.5
        if 'color' in want:
            b.use_pass_direct = b.use_pass_indirect = False
            b.use_pass_color = True
            _swap_metal(highs, True)
            px = go('DIFFUSE', srgb, 2, pass_filter={'COLOR'})
            _swap_metal(highs, False)
            ok = mask & (px[:, 3] > 0.5)
            out['color'][ok] = px[ok]
            hit |= ok
        if 'ao' in want:
            px = go('AO', linr, samples)
            ok = mask & (px[:, 3] > 0.5)
            out['ao'][ok] = 1 - (1 - np.clip(px[ok], 0, 1)) * float(low.get('ao', 1.0))
        if 'normal' in want:
            px = go('NORMAL', linr, 1)
            ok = mask & (px[:, 3] > 0.5)
            out['normal'][ok] = px[ok]
            if 'color' not in want:
                hit |= ok
        if 'rough' in want:
            px = go('ROUGHNESS', linr, 1)
            ok = mask & (px[:, 3] > 0.5)
            out['rough'][ok] = px[ok]
        if 'metal' in want or 'emit' in want:
            saved = []
            for h in highs:
                for ms in h.data.materials:
                    q = next((x for x in ms.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'), None) if ms else None
                    if q is None or any(s[1] is q for s in saved):
                        continue
                    saved.append((ms, q, tuple(q.inputs['Emission Color'].default_value), q.inputs['Emission Strength'].default_value))
            if 'emit' in want:
                px = go('EMIT', srgb, 1)
                ok = mask & (px[:, 3] > 0.5)
                out['emit'][ok] = px[ok]
            if 'metal' in want:
                for ms, q, c, s in saved:
                    v = q.inputs['Metallic'].default_value
                    q.inputs['Emission Color'].default_value = (v, v, v, 1)
                    q.inputs['Emission Strength'].default_value = 1
                px = go('EMIT', linr, 1)
                for ms, q, c, s in saved:
                    q.inputs['Emission Color'].default_value = c
                    q.inputs['Emission Strength'].default_value = s
                ok = mask & (px[:, 3] > 0.5)
                out['metal'][ok] = px[ok]
        low.data.materials.clear()
        for m in held:
            low.data.materials.append(m)
        print(f'NOTE baked {note}{low.name}: {int(mask.sum())} texels', flush=True)
    out['mask'] = hit
    for o, v in shown.items():
        o.hide_render = v
    sc.cycles.samples = old
    b.use_selected_to_active = False
    bpy.data.images.remove(srgb)
    bpy.data.images.remove(linr)
    bpy.data.materials.remove(tmp)
    return out


def _dilate(img, filled, n):
    """Grow filled texels outward n times (the bake margin, done here so parts never bleed into each other)."""
    size = int(round(math.sqrt(len(filled))))
    img = img.reshape(size, size, -1).copy()
    f = filled.reshape(size, size).copy()
    for _ in range(n):
        if f.all():
            break
        acc = np.zeros_like(img)
        cnt = np.zeros((size, size), np.float32)
        src = img * f[..., None]
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dx == 0 and dy == 0:
                    continue
                acc += np.roll(src, (dy, dx), (0, 1))
                cnt += np.roll(f, (dy, dx), (0, 1))
        new = (~f) & (cnt > 0)
        img[new] = acc[new] / cnt[new][:, None]
        f |= new
    return img.reshape(-1, img.shape[-1]), f.reshape(-1)


def atlas_material(name, baked, size, occlusion=0.5, occ_tint=(0.62, 0.56, 0.68), margin=10, coat=0.0, sheen=0.0, emit=0.0,
                   normal_from=None, orm_from=None, grade=None, dump=None):
    """
    Turn bake_parts() arrays into one glTF material. occlusion darkens crevices toward occ_tint.
    normal_from / orm_from: another material made here, to share its images (a second colourway).
    grade: optional fn(rgb (N, 3) in sRGB 0..1) -> rgb, the last touch on the colour.
    """
    m = bpy.data.materials.new('M_' + name)
    m.use_nodes = True
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    hit = baked['mask']

    def image(tag, arr, cs):
        im = bpy.data.images.new(f'{name}_{tag}', size, size, alpha=False)
        im.colorspace_settings.name = cs
        a = np.ones((size * size, 4), np.float32)
        a[:, :arr.shape[1]] = arr
        im.pixels.foreach_set(a.ravel())
        im.pack()
        return im

    def tex(im):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = im
        return t

    col = baked['color'][:, :3].copy()
    if 'ao' in baked and occlusion:
        k = 1 - (1 - np.clip(baked['ao'][:, :1], 0, 1)) * occlusion
        t = np.array(occ_tint, np.float32)
        col *= (t + (1 - t) * k) * (0.6 + 0.4 * k)
    if grade:
        col = grade(col)
    col, _ = _dilate(col, hit, margin)
    im_c = image('color', np.clip(col, 0, 1), 'sRGB')
    if dump:
        im_c.save(filepath=dump)
        print('TEX ' + dump, flush=True)
    nt.links.new(tex(im_c).outputs['Color'], p.inputs['Base Color'])
    if normal_from is not None:
        src = normal_from.node_tree
        im_n = next(n.image for n in src.nodes if n.type == 'TEX_IMAGE' and n.image.name.endswith('_normal'))
    else:
        nor = baked['normal'][:, :3].copy()
        nor[~hit] = (0.5, 0.5, 1.0)
        nor, _ = _dilate(nor, hit, margin)
        im_n = image('normal', nor, 'Non-Color')
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(tex(im_n).outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])
    if orm_from is not None:
        im_o = next(n.image for n in orm_from.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image.name.endswith('_orm'))
    else:
        orm = np.ones((size * size, 3), np.float32)
        orm[:, 1] = baked['rough'][:, 0]
        orm[:, 2] = baked['metal'][:, 0] if 'metal' in baked else 0
        orm[~hit] = (1, 0.8, 0)
        orm, _ = _dilate(orm, hit, margin)
        im_o = image('orm', orm, 'Non-Color')
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(tex(im_o).outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], p.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], p.inputs['Metallic'])
    if emit and 'emit' in baked:
        em, _ = _dilate(baked['emit'][:, :3].copy(), hit, margin)
        nt.links.new(tex(image('emit', em, 'sRGB')).outputs['Color'], p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = emit
    p.inputs['Coat Weight'].default_value = coat
    if coat:
        p.inputs['Coat Roughness'].default_value = 0.06
    if sheen:
        p.inputs['Sheen Weight'].default_value = sheen
        p.inputs['Sheen Roughness'].default_value = 0.5
    return m


def wear(ob, material):
    """Put a finished (baked) material on a low part."""
    ob.data.materials.clear()
    ob.data.materials.append(material)
    ob.data.polygons.foreach_set('material_index', np.zeros(len(ob.data.polygons), np.int32))
    fill(ob, (1, 1, 1))
    return ob


# ------------------------------------------------------------------ skinning

def weights(ob, fn):
    """fn(co Vector) -> {bone: weight}, or a bone name. Only writes vertex groups (see skin)."""
    apply(ob)
    ob.vertex_groups.clear()
    groups = {}
    for v in ob.data.vertices:
        w = {fn: 1.0} if isinstance(fn, str) else fn(v.co)
        tot = sum(max(0.0, k) for k in w.values()) or 1
        for n, k in w.items():
            if k <= 1e-3:
                continue
            if n not in groups:
                groups[n] = ob.vertex_groups.new(name=n)
            groups[n].add([v.index], k / tot, 'REPLACE')
    return ob


def skin(ob, rig):
    ob.parent = rig
    m = ob.modifiers.new('rig', 'ARMATURE')
    m.object = rig
    return ob


def chain(co, parent, joints, blend):
    """
    Weights down a limb. joints: [(bone, position Vector), ...] from the root of the limb out;
    blend: half width of the soft zone at each joint. Above the first joint the weight goes to `parent`.
    """
    ks = []
    for i, (n, p) in enumerate(joints):
        prev = joints[i - 1][1] if i > 0 else None
        nxt = joints[i + 1][1] if i + 1 < len(joints) else None
        if nxt is not None and prev is not None:
            ax = ((p - prev).normalized() + (nxt - p).normalized()).normalized()
        elif nxt is not None:
            ax = (nxt - p).normalized()
        else:
            ax = (p - prev).normalized()
        bl = blend[i] if hasattr(blend, '__len__') else blend
        ks.append(ramp((co - p).dot(ax), -bl, bl))
    w = {parent: 1 - ks[0]}
    acc = 1.0
    for i, (n, _) in enumerate(joints):
        acc *= ks[i]
        nx = ks[i + 1] if i + 1 < len(ks) else 0.0
        w[n] = w.get(n, 0) + acc * (1 - nx)
    return w


def rig_from(bones, name='rig'):
    """bones: [(name, parent, (game x, y, z)), ...] in GAME space."""
    return armature([(n, par, P(*p)) for n, par, p in bones], name)


def export_hero(name, obs):
    """kit.export() plus tangents: baked normal maps on these low, lumpy models need the same tangent frame they were baked in."""
    os.makedirs(kit.OUT, exist_ok=True)
    obs = [o for o in obs if o is not None]
    bpy.ops.object.select_all(action='DESELECT')
    kids = set()
    for o in obs:
        kids.add(o)
        kids.update(o.children_recursive)
    for o in kids:
        o.hide_set(False)
        o.select_set(True)
        if o.type == 'MESH':
            kit._col(o.data)
    path = os.path.join(kit.OUT, name + '.glb')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
        export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
        export_image_format='WEBP', export_image_quality=90, export_tangents=True,
        export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression',
        export_animations=False, export_skins=True, export_extras=True, export_cameras=False, export_lights=False,
    )
    meshes = [o for o in kids if o.type == 'MESH']
    print(f'MODEL {name}: {sum(tri_count(o) for o in meshes)} tris, {len(meshes)} meshes, '
          f'{sum(max(1, len(o.data.materials)) for o in meshes)} draws, {os.path.getsize(path) / 1024:.0f} KB', flush=True)
    return path
