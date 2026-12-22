"""
Second building artist's helpers on top of bld.py (lounge, backroom, vault, lab).

    from bld2 import *        gives everything in bld.py and kit.py too

What is different from bld.finish():  close(...)
  * light SPILLS: windows, lamps and neon tint the walls, roofs and snow around them (baked into paint);
  * moving parts may ride on other moving parts:  ride(child, parent);
  * glowing pieces inside a mixed part keep their colour (occlusion skips them).
And ship(...) exports with rounded numbers: same picture, half the file.
"""
from bld import *
import bld as _bld

# paint
PLAIN_WHITE, FOAM = 0xf4f1ea, 0xfff6e4
CONFETTI = (0xff5fa2, 0xffd23a, 0x5ad1ff, 0xb6ff3a, 0xffffff, 0xff8a2a)

_rides = []


def start():
    _rides.clear()
    return begin()


def ride(child, parent):
    """A moving part that sits on another moving part (a wheel on a door, bubbles in a mug)."""
    _rides.append((child, parent))
    return child


# ------------------------------------------------------------------ light spill

def _is_glow_mat(m):
    return m is not None and m.name[2:] in GLOW


def _glow_points(obs, cell=1.3):
    out = []
    for o in obs:
        me = o.data
        if not any(_is_glow_mat(m) for m in me.materials):
            continue
        bpy.context.view_layer.update()
        mw = o.matrix_world
        col = me.color_attributes['Col'].data
        pane = len(me.polygons) == 1
        cells = {}
        for p in me.polygons:
            m = me.materials[p.material_index]
            if not _is_glow_mat(m):
                continue
            c = mw @ p.center
            a = p.area
            q = col[p.loop_start].color
            e = cells.setdefault(tuple(int(math.floor(v / cell)) for v in c), [0.0, Vector(), Vector(), 0.0])
            e[0] += a
            e[1] += c * a
            e[2] += Vector(q[:3]) * a
            e[3] = GLOW[m.name[2:]]
        n = (mw.to_3x3() @ me.polygons[0].normal).normalized() if pane else None
        for a, c, q, k in cells.values():
            if a > 1e-6:
                out.append((c / a, q / a, min(6.0, a * k * (1.0 if pane else 0.5)), n))
    return out


def spill(obs, pts, gain=0.5, reach=5.5):
    """Tint paint near light sources, as if they lit it."""
    if not pts or not gain:
        return
    P0 = np.array([tuple(p[0]) for p in pts], np.float32)
    C0 = np.array([tuple(p[1]) for p in pts], np.float32)
    S0 = np.array([p[2] for p in pts], np.float32)
    N0 = np.array([tuple(p[3]) if p[3] is not None else (0, 0, 0) for p in pts], np.float32)
    W0 = np.array([1.0 if p[3] is not None else 0.0 for p in pts], np.float32)
    for o in obs:
        if o is None:
            continue
        me = o.data
        n = len(me.loops)
        if not n:
            continue
        mw = np.array(o.matrix_world, np.float32)
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
        vi = np.empty(n, np.int32)
        me.loops.foreach_get('vertex_index', vi)
        no = np.empty(n * 3, np.float32)
        me.corner_normals.foreach_get('vector', no)
        no = no.reshape(-1, 3)
        p = co[vi]
        E = np.zeros((n, 3), np.float32)
        for i in range(len(P0)):
            d = P0[i] - p
            r2 = (d * d).sum(1)
            near = r2 < reach * reach
            if not near.any():
                continue
            r = np.sqrt(r2[near]) + 1e-4
            u = d[near] / r[:, None]
            f = np.clip(((u * no[near]).sum(1) + 0.3) / 1.3, 0, 1)
            if W0[i]:
                f *= np.clip(-(u @ N0[i]) + 0.25, 0, 1)
            k = S0[i] * f / (r2[near] + 0.55) * (1 - r / reach) ** 2
            E[near] += k[:, None] * C0[i]
        a = me.color_attributes['Col']
        c = np.empty(n * 4, np.float32)
        a.data.foreach_get('color', c)
        c = c.reshape(n, 4)
        glow = _glow_loops(me)
        E *= gain
        E = E / (1 + 0.7 * E.max(1, keepdims=True))
        new = c[:, :3] * (1 + E * 2.2) + E * 0.05
        top = new.max(1, keepdims=True)
        new = np.where(top > 1, new / np.maximum(top, 1e-6), new)
        c[:, :3] = np.where(glow[:, None], c[:, :3], new)
        a.data.foreach_set('color', c.ravel())


def _glow_loops(me):
    np_ = len(me.polygons)
    mi = np.zeros(np_, np.int32)
    me.polygons.foreach_get('material_index', mi)
    lt = np.empty(np_, np.int32)
    me.polygons.foreach_get('loop_total', lt)
    table = np.array([_is_glow_mat(m) for m in me.materials] or [False])
    return np.repeat(table[np.clip(mi, 0, len(table) - 1)], lt)


# ------------------------------------------------------------------ assembling

def close(name, door=(0, -8, 0), size=None, snow_tris=1200, snow_thick=0.32, snow_voxel=0.17, snow_slope=0.3, ao_dist=2.0, ao_strength=0.72, extra_snow=(), seed=0, snow_clear=1.0, lump=0.05, gain=0.5):
    """bld.finish() with spilling light and parts that ride on parts."""
    b = cur
    blanket = None
    if b.catch and snow_tris:
        blanket = snow(b.catch, thick=snow_thick, voxel=snow_voxel, slope=snow_slope, relax=6, tris=snow_tris, lump=lump, seed=seed, clear=snow_clear)
    for o in b.temp:
        bpy.data.objects.remove(o)
    parts = [o for o in b.parts if o is not None]
    glow = [o for o in parts if is_glow(o)]
    solid = [o for o in parts if not is_glow(o)]
    pts = _glow_points(glow + b.moving)
    if 'heavy' in sys.argv:     # what eats the triangles
        big = {}
        for o in [*parts, blanket, *extra_snow, *b.moving]:
            if o is not None:
                k = o.name.split('.')[0] + '/' + (o.data.materials[0].name[2:] if o.data.materials else '')
                big[k] = big.get(k, 0) + tri_count(o)
        print('NOTE heavy', sorted(big.items(), key=lambda q: -q[1])[:34])
    body = join(solid, 'body')
    keep = []
    for m in b.moving:
        g = _glow_loops(m.data)
        if g.any() and not g.all():
            c = np.empty(len(m.data.loops) * 4, np.float32)
            m.data.color_attributes['Col'].data.foreach_get('color', c)
            keep.append((m, g, c.reshape(-1, 4)))
    bake([body, blanket], distance=ao_dist, strength=ao_strength)
    if b.moving:                # they move: only a hint of the shade they stood in
        bake(b.moving, distance=0.6, strength=0.45)
    for m, g, c in keep:
        now = np.empty(c.size, np.float32)
        m.data.color_attributes['Col'].data.foreach_get('color', now)
        now = now.reshape(-1, 4)
        now[g] = c[g]
        m.data.color_attributes['Col'].data.foreach_set('color', now.ravel())
    spill([body, blanket, *extra_snow, *[m for m in b.moving if not is_glow(m)]], pts, gain)
    root = join([o for o in [body, blanket, *extra_snow, *glow] if o is not None], name)
    weld(root, 1e-5)
    lo = Vector((1e9,) * 3)
    hi = -lo
    bpy.context.view_layer.update()
    for o in [root, *b.moving]:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    root['door'] = [float(v) for v in door]
    root['size'] = [float(v) for v in (size or (hi.x - lo.x, hi.y - lo.y, hi.z))]
    if b.pools:
        root['pools'] = [float(v) for v in b.pools]
    if b.smoke:
        root['smoke'] = [float(v) for v in b.smoke]
    over = {id(c): p for c, p in _rides}
    world = [(m, m.matrix_world.copy()) for m in b.moving]
    for m, mw in world:
        m.parent = over.get(id(m), root)
        m.matrix_parent_inverse = Matrix.Identity(4)
    bpy.context.view_layer.update()
    for m, mw in world:
        m.location = mw.translation - (m.parent.matrix_world.translation if m.parent is root else dict((id(a), w) for a, w in world)[id(m.parent)].translation)
    tris = tri_count(root) + sum(tri_count(m) for m in b.moving)
    draws = sum(max(1, len(m.data.materials)) for m in b.moving)
    names = ' '.join(m.name[2:] for m in root.data.materials)
    by = {}
    for p in root.data.polygons:
        k = root.data.materials[p.material_index].name[2:]
        by[k] = by.get(k, 0) + len(p.vertices) - 2
    print(f'NOTE {name}: {tris} tris, {len(root.data.materials)} static draws ({by}), {len(b.moving)} moving parts = {draws} draws, box {hi.x - lo.x:.1f} x {hi.y - lo.y:.1f} x {hi.z:.1f}')
    if max(abs(lo.x), abs(hi.x), abs(lo.y), abs(hi.y)) > 8.01:
        print(f'NOTE {name}: OUTSIDE THE 16 m PLOT x {lo.x:.2f}..{hi.x:.2f} y {lo.y:.2f}..{hi.y:.2f}')
    return root


def ship(name, roots):
    """
    export() with leaner vertex data. The stock exporter leaves colours uncompressed (8 bytes a corner) and
    keeps normals at 12 bits. Here: colours rounded (finer in the dark) and compressed, normals at 6 bits, positions at 11,
    empty UVs dropped. Same picture, about half the file.
    """
    import io_scene_gltf2.blender.exp.primitive_attributes as pa
    import io_scene_gltf2.io.exp.meshopt as mo
    from io_scene_gltf2.io.com import constants as gc
    was = pa.__dict__['__gather_attribute']
    bits = mo.EXP_FILTER_BITS

    def gather(prim, attribute, settings):
        d = prim['attributes'][attribute]
        if attribute.startswith('COLOR_'):
            v = (np.clip(np.asarray(d['data'], np.float32), 0, 1) * 65535 + 0.5).astype(np.int32).reshape(len(d['data']), -1)
            coarse = np.where(v > 16384, 1024, np.where(v > 4096, 512, 256))
            v = np.minimum(65535, (v + coarse // 2) // coarse * coarse).astype(np.uint16)
            if v.shape[1] == 4:
                v[:, 3] = 65535
            return {attribute: pa.array_to_accessor(attribute, v, settings, component_type=gc.ComponentType.UnsignedShort, data_type=d['data_type'], normalized=True)}
        if attribute.startswith('TEXCOORD'):
            if float(np.ptp(np.asarray(d['data']), axis=0).max()) < 1e-6:
                return {}
            d['data'] = (np.round(d['data'] * 256) / 256 + 0.0).astype(np.float32)
        mo.EXP_FILTER_BITS = 6 if attribute == 'NORMAL' else 11
        try:
            return was(prim, attribute, settings)
        finally:
            mo.EXP_FILTER_BITS = bits
    pa.__dict__['__gather_attribute'] = gather
    try:
        return export(name, roots)
    finally:
        pa.__dict__['__gather_attribute'] = was


def tour(name, build, levels=(1, 2, 3), res=760, views=((20, 38),)):
    """
    The end of every building script. Arguments after the script name: level numbers build only those and
    skip the export (a quick look); `nosheet` skips the picture.
    """
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    only = [int(a) for a in args if a.isdigit()]
    roots = []
    for L in only or levels:
        start()
        roots.append(build(L))
    if 'nosheet' not in args:
        home = row(roots, 17)
        for r in roots:
            preview(f'bld_{name}_{r.name[-1]}', [r], views=views, res=res, samples=24)
        home()
    if not only:
        ship('bld_' + name, roots)
    return roots


# ------------------------------------------------------------------ one mesh from many small shapes

def bulbs(items, r=0.15, mat_name='bulb', seg=4, squash=1.25):
    """[(x, y, z, colour)] as one mesh of cheap round-ish lamps (8 triangles each: they bloom, nobody sees corners)."""
    vs, fs, cs = [], [], []
    ring = ((0.98, 0.0),)
    for x, y, z, c in items:
        n = len(vs)
        vs.append((x, y, z + r))
        for rr, zz in ring:
            for i in range(seg):
                a = i / seg * math.tau
                vs.append((x + r * rr * math.cos(a), y + r * rr * math.sin(a), z + r * zz * squash))
        vs.append((x, y, z - r * squash))
        for i in range(seg):
            j = (i + 1) % seg
            fs += [(n, n + 1 + i, n + 1 + j), (n + 1 + i, n + 1 + seg, n + 1 + j)]
            cs += [c] * 2
    ob = raw(vs, fs, 'bulbs', angle=180)
    paint(ob, M(mat_name), 0xffffff)
    lay = ob.data.color_attributes['Col'].data
    for p, c in zip(ob.data.polygons, cs):
        for li in p.loop_indices:
            lay[li].color = (*lin(c), 1)
    return ob


def garland(a, b, n, colors=XMAS, sag=0.5, r=0.15, cable=0x3a3442, wire=True):
    """A string of fat bulbs, an eighth of the triangles of bld.lights()."""
    a, b = Vector(a), Vector(b)
    pt = lambda k: a.lerp(b, k) + Vector((0, 0, -4 * k * (1 - k) * sag))
    if wire:
        add(P(tube([pt(i / 5) for i in range(6)], 0.03, seg=3, steps=5, caps=False), 'plain', cable))
    return add(bulbs([(*(pt((i + 0.5) / n) - Vector((0, 0, r * 0.8))), colors[i % len(colors)]) for i in range(n)], r))


def neon(points, r=0.05, color=GREEN, mat_name='glow3', steps=None, seg=4, closed=False):
    """A neon tube through the points."""
    return P(tube(points, r, seg=seg, steps=steps or max(4, len(points) * 2), caps=False, closed=closed), mat_name, color)


def lines(segs, r=0.05, color=GREEN, mat_name='glow3'):
    """Straight glowing sticks [(a, b), ...] as one object."""
    return P(join([rod(a, b, r, 4) for a, b in segs]), mat_name, color)


# ------------------------------------------------------------------ building pieces

def block(w, d, h, x, y, z=0.0, m='plaster', color=0xffffff, wob=0.05, seed=0, edge=2.1, taper=0.0, bevel=0.16, flare=0.0, catch=False, uv=2.0, lean=(0, 0), bottom=None, seg=1):
    """A wall block with soft corners, cut finely enough for light to spill over it."""
    ob = box(w, d, h, (0, 0, h / 2), bevel=bevel, seg=seg, name='block')
    densify(ob, edge)

    def f(co):
        k = co.z / h
        s = 1 + taper * k + flare * (1 - k) ** 3
        co.x = co.x * s + lean[0] * k
        co.y = co.y * s + lean[1] * k
        return co
    warp(ob, f)
    if wob:
        wobble(ob, wob, 0.3, seed)
    ob.location = (x, y, z)
    apply(ob)
    kw = {'bottom': bottom, 'top': color} if bottom is not None else {}
    return add(P(ob, m, color, uv, **kw), catch)


def roof(w, d, rise, x, y, z, axis='x', color=0x2aa6a0, sag=0.1, over=0.7, seed=0, e=1.3, snow_frac=0.36, trim=TRIM, gable_mat='plaster', gable_color=0xffffff, ends=(True, True), th=0.28, style='gable', nu=6):
    """The roof half of bld.hall(): sagging sheet, trim, gable ends, snow. Walls are yours."""
    span, length = (d, w) if axis == 'x' else (w, d)
    prof = gambrel(span, rise, over) if style == 'gambrel' else shed(span, rise, over) if style == 'shed' else gable(span, rise, over, e)
    L = length + over * 1.4
    add(P(sweep(prof, L, axis, sag, th, nu=nu, x=x, y=y, z=z, hump=0.1, seed=seed), 'shingle', color, 2.0))
    if snow_frac:
        snowcap(prof, L, axis, sag, snow_frac, x, y, z, seed)
    if style != 'shed':
        for i, sgn in enumerate((-1, 1)):
            if ends[i]:
                add(P(gable_end(prof, span, sgn * (length / 2 - 0.16), axis, 0.3, z, x, y), gable_mat, gable_color, 2.0))
    if trim is not None:
        add(P(barge(prof, L, axis, sag, x, y, z, w=0.3), 'plain', trim))
    return z + rise * (1 - sag)


def timber(w, h, x, y, z, yaw=0.0, posts=4, rails=(0.0, 1.0), braces=(), color=0xd9925a, t=0.2, depth=0.1):
    """Half-timbering on a wall face: x, y, z = bottom centre of the face. braces = bays that get a diagonal (+/-)."""
    out = []
    xs = [-w / 2 + t / 2 + (w - t) * i / (posts - 1) for i in range(posts)]
    for px in xs:
        out.append(bx(t, depth, h, px, -depth / 2, 0, bevel=0))
    for k in rails:
        out.append(bx(w, depth * 1.2, t, 0, -depth / 2, k * (h - t), bevel=0))
    for b in braces:
        i = abs(b) - 1
        a, c = xs[i], xs[i + 1]
        lo, hi = (a, c) if b > 0 else (c, a)
        L = math.hypot(hi - lo, h - t)
        o = bx(L, depth * 0.8, t * 0.85, 0, -depth / 2, -t * 0.42, bevel=0)
        o.rotation_euler.y = -math.atan2(h - t, hi - lo)
        o.location += Vector(((lo + hi) / 2, 0, h / 2))
        out.append(apply(o))
    ob = join(out, 'timber')
    place([ob], x, y, z, yaw)
    return add(P(ob, 'plain', color))


def fringe(a, b, n, seed=0, length=(0.25, 0.9)):
    """Icicles under an eave, in the snow's own material (no extra draw)."""
    rng = random.Random(seed)
    a, b = Vector(a), Vector(b)
    vs, fs = [], []
    for i in range(n):
        p = a.lerp(b, (i + rng.random() * 0.8) / n)
        L = rng.uniform(*length) * (0.6 + 0.6 * rng.random())
        r = 0.05 + 0.08 * L
        k = len(vs)
        for j in range(4):
            q = j / 4 * math.tau + 0.4
            vs.append((p.x + r * math.cos(q), p.y + r * math.sin(q), p.z + 0.04))
        vs.append((p.x, p.y, p.z - L))
        fs += [(k + j, k + (j + 1) % 4, k + 4) for j in range(4)]
    return add(paint(raw(vs, fs, 'fringe', angle=180), M('snow'), 0xd4ecff))


def fused(balls_, voxel=0.2, tris=400, relax=4, rough=0.0, seed=0):
    """Melt spheres [(x, y, z, r) or (x, y, z, r, (sx, sy, sz))] into one soft lump."""
    obs = [ball(b[3], b[:3], b[4] if len(b) > 4 else (1, 1, 1), sub=2) for b in balls_]
    ob = remesh(join(obs, 'lump'), voxel, relax)
    if rough:
        rough_up(ob, rough, 1.5, seed)
    return smooth(decimate(ob, tris), 180)


# ------------------------------------------------------------------ props with a life

def heater(x, y, z=0.0, h=2.3, k=0.3):
    """Patio heater: a hot orange lamp under a steel hat."""
    add(P(cy(0.34, 0.5, x, y, z, r2=0.24, seg=7), 'plain', 0xe8edf5))
    add(P(cy(0.06, h, x, y, z, seg=4), 'plain', 0xe8edf5))
    add(P(cy(0.17, 0.42, x, y, z + h - 0.2, r2=0.24, seg=8), 'glow3', 0xff7a2a))
    add(P(cyl(0.6, 0.24, (x, y, z + h + 0.38), r2=0.1, seg=9, bevel=0), 'plain', 0xff9a5a))
    add(P(cy(0.64, 0.05, x, y, z + h + 0.24, seg=9), 'glow3', 0xff5a1a))
    if k:
        pool(x, y, 2.6, 0xff7a2a, k)


def snowman_out(x, y, z=0.0, yaw=0.0, s=1.0):
    """He has had enough. Lies on his back, arms out, bottle in hand, traffic cone for a hat."""
    with group() as g:
        body = fused([(0, 0, 0.62, 0.72), (0, -1.05, 0.46, 0.52), (0, 0.35, 0.5, 0.55)], 0.13, 260)
        add(paint(body, M('snow'), 0xf2f7ff))
        add(P(cyl(0.11, 0.6, (0, -1.12, 1.15), (0.25, 0, 0), r2=0.02, seg=6, bevel=0), 'plain', 0xff8a2a))
        for sx in (-1, 1):   # crossed-out eyes
            for a in (0.8, -0.8):
                e = bx(0.24, 0.07, 0.06, 0, 0, 0, bevel=0)
                e.rotation_euler.z = a
                e.location += Vector((sx * 0.22, -1.32, 0.86))
                add(P(e, 'plain', DARK))
        for k in range(3):
            add(P(ball(0.09, (0, -0.35 + k * 0.32, 1.3 - abs(k - 1) * 0.06), sub=1), 'plain', DARK))
        add(P(rod((-0.6, 0.05, 0.6), (-1.5, -0.35, 0.12), 0.06, 4), 'plain', 0x8a5a38))
        add(P(rod((0.6, 0.05, 0.6), (1.45, -0.5, 0.2), 0.06, 4), 'plain', 0x8a5a38))
        add(P(cyl(0.13, 0.5, (1.6, -0.6, 0.16), (1.57, 0, 0.6), seg=7, bevel=0), 'plain', 0x2fbf6a))
        # scarf and the cone
        add(P(torus(0.46, 0.13, (0, -0.68, 0.5), (math.pi / 2, 0, 0), 10, 5), 'plain', 0xff3d81))
        add(P(cyl(0.42, 0.95, (0.1, -1.95, 0.42), (math.pi / 2 + 0.12, 0, 0.12), r2=0.1, seg=9, bevel=0), 'plain', 0xff6a1f))
        add(P(cyl(0.33, 0.2, (0.1, -1.9, 0.42), (math.pi / 2 + 0.12, 0, 0.12), r2=0.27, seg=9, bevel=0), 'plain', PLAIN_WHITE))
    g.place(x, y, z, yaw, s)


def pint(x, y, z, s=1.0):
    """A small pint, for tables."""
    add(P(cy(0.15 * s, 0.32 * s, x, y, z, r2=0.18 * s, seg=6), 'glow3', 0xc07410))
    add(P(ball(0.2 * s, (x, y, z + 0.36 * s), (1, 1, 0.6), sub=1), 'plain', FOAM))


def legs_up(x, y, z, s=1.0, yaw=0.0, name='legs', stripe=(0xff3d81, 0xf4f1ea)):
    """Two stockinged legs sticking out of something they fell into, still kicking."""
    out = []
    for k, sx in enumerate((-1, 1)):
        lean = sx * 0.2
        top = Vector((lean * 1.25 * 1.4, -0.1 * sx, 1.25))
        foot = Vector((sx * 0.13, 0, -0.3))
        for i in range(6):
            a, b = foot.lerp(top, i / 6), foot.lerp(top, (i + 1) / 6)
            out.append(P(rod(a, b, 0.15 - 0.008 * i, 7), 'plain', stripe[i % 2]))
        out.append(P(ball(0.2, (top.x, top.y - 0.16, top.z + 0.08), (0.85, 1.75, 0.8), sub=1), 'plain', 0x35b070))
        out.append(P(ball(0.1, (top.x, top.y - 0.56, top.z + 0.2), sub=1), 'plain', 0xffc83d))
    place(out, x, y, z, yaw, s)
    m = moving(out, (x, y, z), 'swing', axis=(0.35, 1, 0), amp=0.22, speed=7.0)
    m.name = name
    return m


def elf(x, y, z, yaw=0.0, s=1.0, coat=0x35b070, hat_c=0xd6243c, pose='up'):
    """A cheap town elf seen from afar (about 330 triangles). Returns its parts, placed and unregistered."""
    skin_, out = 0xffd4b0, []
    out.append(P(lathe([(0.34, 0.32), (0.36, 0.5), (0.24, 0.95), (0.13, 1.1)], 8, angle=180), 'plain', coat))
    out.append(P(cy(0.33, 0.1, 0, 0, 0.58, seg=8), 'plain', 0x5a3a2a))
    for sx in (-1, 1):
        out.append(P(cy(0.1, 0.35, sx * 0.14, 0, 0.02, seg=5), 'plain', 0xf4f1ea))
        out.append(P(ball(0.13, (sx * 0.15, -0.1, 0.07), (0.9, 1.7, 0.7), sub=1), 'plain', 0x8a4a2a))
        if pose == 'up':
            out.append(P(rod((sx * 0.2, 0, 0.92), (sx * 0.52, -0.06, 1.5), 0.085, 5), 'plain', coat))
            out.append(P(ball(0.12, (sx * 0.55, -0.07, 1.56), sub=1), 'plain', skin_))
        else:
            out.append(P(rod((sx * 0.2, 0, 0.92), (sx * 0.3, -0.42, 0.72), 0.085, 5), 'plain', coat))
            out.append(P(ball(0.12, (sx * 0.28, -0.48, 0.74), sub=1), 'plain', skin_))
        out.append(P(cyl(0.08, 0.3, (sx * 0.38, 0, 1.36), (0, sx * 1.35, 0), r2=0.01, seg=4, bevel=0), 'plain', skin_))
        out.append(P(ball(0.05, (sx * 0.11, -0.27, 1.4), sub=1), 'plain', DARK))
    out.append(P(uvball(0.31, (0, 0, 1.33), u=8, v=5), 'plain', skin_))
    out.append(P(ball(0.08, (0, -0.32, 1.32), sub=1), 'plain', 0xff8a7a))
    h = lathe([(0.35, 1.46), (0.33, 1.56), (0.2, 1.8), (0.08, 2.1), (0.001, 2.2)], 8, angle=180)
    warp(h, lambda c: Vector((c.x + max(0, c.z - 1.6) ** 2 * 0.7, c.y, c.z)))
    out.append(P(h, 'plain', hat_c))
    out.append(P(torus(0.33, 0.08, (0, 0, 1.5), (0, 0, 0), 7, 3), 'plain', FOAM))
    out.append(P(ball(0.1, (0.26, 0, 2.2), sub=1), 'plain', FOAM))
    place(out, x, y, z, yaw, s)
    return out


def fan(r, x, y, z, yaw=None, speed=9.0, box_c=0xc2ccd8, blade=0xf4f1ea, name='fan', h=0.7, phase=0.0, rim=None):
    """
    An air conditioner with a spinning fan. yaw None: a roof unit, fan facing the sky. yaw given: a wall unit
    hanging on a wall that faces that way.
    """
    out = [P(bx(r * 2.5, r * 2.5, h, 0, 0, 0, bevel=0.08), 'plain', box_c)]
    out.append(P(cy(r * 1.06, 0.05, 0, 0, h - 0.02, seg=12), 'plain', 0x3a3f52))
    out.append(P(torus(r * 1.08, 0.09, (0, 0, h + 0.04), seg=12, ring=4), 'plain', rim or box_c))
    for k in range(3):
        out.append(P(bx(r * 2.54, r * 2.54, 0.06, 0, 0, 0.12 + k * 0.16, bevel=0), 'plain', 0x3a3f52))
    bl = []
    for k in range(4):
        b = bx(r * 0.9, r * 0.42, 0.05, r * 0.5, 0, 0, bevel=0)
        b.rotation_euler = (0.5, 0, 0)
        apply(b)
        b.rotation_euler = (0, 0, k * math.pi / 2)
        bl.append(apply(b))
    bl.append(cy(r * 0.2, 0.14, 0, 0, -0.05, seg=6))
    bl = P(join(bl, 'blades'), 'plain', blade)
    bl.location.z = h + 0.09
    apply(bl)
    if yaw is not None:
        R = Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X')
        for o in out + [bl]:
            apply(o)
            o.data.transform(R)
        ax = R @ Vector((0, 0, 1))
        hub = Vector((x, y, z)) + ax * (h + 0.09)
    else:
        ax = Vector((0, 0, 1))
        hub = Vector((x, y, z + h + 0.09))
    for o in out + [bl]:
        apply(o)
        o.data.transform(Matrix.Translation((x, y, z)))
    add(out)
    m = moving(bl, tuple(hub), 'spin', axis=tuple(ax), speed=speed, phase=phase)
    m.name = name
    return m



def heap(pts, seed=0):
    """Low, wide drifts [(x, y, rx, ry, h, yaw)]: lay them against walls, never alone in a field."""
    out = []
    for i, (x, y, rx, ry, h, yaw) in enumerate(pts):
        h *= 0.7
        ob = lathe([(1.15, -0.05), (0.85, h * 0.16), (0.5, h * 0.66), (0.22, h * 0.94), (0.001, h)], 9, angle=180)
        ob.scale = (rx, ry, 1)
        apply(ob)
        rough_up(ob, min(0.08, h * 0.12), 0.7, seed + i, 1)
        turn(ob, yaw, (x, y, 0))
        out.append(paint(ob, M('snow'), 0xe9f1fb))
    return out
