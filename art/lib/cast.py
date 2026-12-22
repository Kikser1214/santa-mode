"""
Cast kit: how the puppets of Santa Mode are made (elves, the Humbug, Baba Mrazica, the visitors).

A puppet is a set of separate closed PIECES (head, hat, torso, sleeve, hand, shoe, prop ...) that overlap at the
joints like a stop-motion figure. Each piece is sculpted high (primitives fused with `fuse`, painted in "Col",
given a sculpt material with real bump), then turned into a light model; all pieces are laid apart, unwrapped
into ONE atlas and baked (colour, normal, roughness) with kit.bake_textures. After the bake the pieces go back
to their places, get their skin weights and are joined into one skinned mesh per ROLE (a file can hold several
characters that share skeleton and atlas: the six elves).

Tints: the vertex colour of a piece multiplies the baked texture. `tint=0xRRGGBB` is a fixed colour (paint the
sculpt near white), `tint='skin'` etc. writes a KEY colour that the game swaps per seed (src/assets/cast/puppet.ts).

    from cast import *
    P = Puppet('cast_elves', BONES, size=1024)
    P.piece('head', head_hi, 1000, weight=w_head, tint='skin', share=1.6)
    P.piece('sleeve', sleeve_hi, 220, weight=w_sleeve, mirror=True, tint={'crafter': 0x2f7653})
    P.glow('lens', ob, 'head', 0x3df2ff, 1.0, roles=['crafter'])
    P.look(['crafter'])                           # quick render of the clay, no bake
    P.build({'elf_crafter': 'crafter', ...})      # bakes, skins, makes ONE mesh of all pieces, its _lod, and <node>_glow
    P.export()

Game numbers are (x, y up, z front); G() turns them into Blender (x, -z, y).
"""
import json
import math
import os
import random
import time

import kit
import hero as H
from kit import *
from mathutils.bvhtree import BVHTree

KEYS = {'skin': (1, 0, 1), 'hair': (0, 1, 1), 'hat': (1, 1, 0), 'accent': (0, 1, 0), 'extra': (1, 0, 0)}


def G(x, y, z):
    """Game coordinates (y up, front +z) -> Blender."""
    return (x, -z, y)


def GV(x, y, z):
    return Vector((x, -z, y))


# ------------------------------------------------------------------ sculpt materials

def _nodes(m):
    nt = m.node_tree
    return nt, next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')


def _math(nt, op, a=None, b=None, va=0.0, vb=0.0):
    n = nt.nodes.new('ShaderNodeMath')
    n.operation = op
    for i, (s, v) in enumerate(((a, va), (b, vb))):
        if s is not None:
            nt.links.new(s, n.inputs[i])
        else:
            n.inputs[i].default_value = v
    return n.outputs[0]


def sculpt_mat(name, kind='felt', rough=0.9, metal=0.0, strength=1.0, scale=1.0, axis=(0.0, 0.0), sheen=0.0):
    """
    Material for the HIGH model: vertex paint for colour, a procedural bump that ends up in the normal map.
    kind: felt, knit (ribs round the vertical axis through `axis` = (x, y) in Blender), weave, leather, skin,
          fur, wood, smooth. scale > 1 = finer.
    """
    m = mat(name, 0xffffff, rough, metal, sheen=sheen)
    nt, p = _nodes(m)
    if kind == 'smooth':
        return m
    tc = nt.nodes.new('ShaderNodeTexCoord')
    co = tc.outputs['Object']
    h = None
    dist = 0.001

    def noise_tex(sc, detail=3, vec=None):
        n = nt.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = sc
        n.inputs['Detail'].default_value = detail
        nt.links.new(vec or co, n.inputs['Vector'])
        return n.outputs['Fac']

    if kind in ('knit', 'weave'):
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        nt.links.new(co, sep.inputs[0])
        x = _math(nt, 'SUBTRACT', sep.outputs['X'], None, vb=axis[0])
        y = _math(nt, 'SUBTRACT', sep.outputs['Y'], None, vb=axis[1])
        ang = _math(nt, 'ARCTAN2', y, x)
        if kind == 'knit':
            ribs, rows = 46 * scale, 520 * scale
            zz = _math(nt, 'SINE', _math(nt, 'MULTIPLY', sep.outputs['Z'], None, vb=rows))
            a = _math(nt, 'ADD', _math(nt, 'MULTIPLY', ang, None, vb=ribs), _math(nt, 'MULTIPLY', zz, None, vb=0.9))
            rib = _math(nt, 'SINE', a)
            h = _math(nt, 'ADD', _math(nt, 'MULTIPLY', rib, None, vb=0.7), _math(nt, 'MULTIPLY', zz, None, vb=0.3))
            dist = 0.0016
        else:
            f1, f2 = 150 * scale, 900 * scale
            a = _math(nt, 'SINE', _math(nt, 'MULTIPLY', ang, None, vb=f1))
            b = _math(nt, 'SINE', _math(nt, 'MULTIPLY', sep.outputs['Z'], None, vb=f2))
            h = _math(nt, 'MULTIPLY', a, b)
            dist = 0.0006
        h = _math(nt, 'ADD', h, _math(nt, 'MULTIPLY', noise_tex(260 * scale), None, vb=0.5))
    elif kind == 'felt':
        h = _math(nt, 'ADD', noise_tex(520 * scale, 2), _math(nt, 'MULTIPLY', noise_tex(60 * scale, 2), None, vb=0.7))
        dist = 0.0007
    elif kind == 'skin':
        h = noise_tex(300 * scale, 2)
        dist = 0.0003
    elif kind == 'fur':
        h = _math(nt, 'ADD', noise_tex(150 * scale, 4), _math(nt, 'MULTIPLY', noise_tex(520 * scale, 2), None, vb=0.5))
        dist = 0.004
    elif kind == 'leather':
        v = nt.nodes.new('ShaderNodeTexVoronoi')
        v.feature = 'DISTANCE_TO_EDGE'
        v.inputs['Scale'].default_value = 130 * scale
        nt.links.new(co, v.inputs['Vector'])
        edge = _math(nt, 'MINIMUM', _math(nt, 'MULTIPLY', v.outputs['Distance'], None, vb=6), None, vb=1.0)
        h = _math(nt, 'ADD', edge, _math(nt, 'MULTIPLY', noise_tex(40 * scale, 3), None, vb=1.2))
        dist = 0.0009
    elif kind == 'wood':
        mp = nt.nodes.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (60 * scale, 60 * scale, 4 * scale)
        nt.links.new(co, mp.inputs['Vector'])
        h = noise_tex(3, 4, mp.outputs['Vector'])
        dist = 0.0012
    b = nt.nodes.new('ShaderNodeBump')
    b.inputs['Strength'].default_value = min(1.0, strength)
    b.inputs['Distance'].default_value = dist * max(1.0, strength)
    nt.links.new(h, b.inputs['Height'])
    nt.links.new(b.outputs['Normal'], p.inputs['Normal'])
    if kind in ('leather', 'skin', 'wood'):
        rr = nt.nodes.new('ShaderNodeMapRange')
        rr.inputs['To Min'].default_value = rough * 0.75
        rr.inputs['To Max'].default_value = min(1, rough * 1.25)
        nt.links.new(noise_tex(30, 3), rr.inputs['Value'])
        nt.links.new(rr.outputs['Result'], p.inputs['Roughness'])
    return m


# ------------------------------------------------------------------ sculpting helpers

def fuse(obs, voxel=0.004, relax=2, name='hi', factor=0.5):
    """Join and remesh into one clay skin."""
    obs = obs if isinstance(obs, (list, tuple)) else [obs]
    ob = join(list(obs), name)
    return remesh(ob, voxel, relax, factor)


def bvh(ob):
    apply(ob)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    return tree


def onto(tree, origin, direction, lift=0.0, dist=10.0):
    """Ray from origin along direction: the hit point (lifted along the normal) and the normal."""
    hit = tree.ray_cast(Vector(origin), Vector(direction).normalized(), dist)
    if hit[0] is None:
        return Vector(origin), Vector((0, -1, 0))
    return hit[0] + hit[1] * lift, hit[1]


def mix3(a, b, k):
    k = min(1.0, max(0.0, k))
    return (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k)


def colour(ob, material, fn=None, base=(1, 1, 1)):
    """Give the sculpt its material and paint it: fn(co, normal) -> rgb (linear) or None for `base`."""
    base = lin(base) if isinstance(base, int) else base
    paint(ob, material, base)
    if fn:
        me = ob.data
        a = me.color_attributes['Col']
        n = len(me.loops)
        vi = np.zeros(n, np.int32)
        me.loops.foreach_get('vertex_index', vi)
        per = np.ones((len(me.vertices), 3), np.float32)
        for v in me.vertices:
            r = fn(v.co, v.normal)
            per[v.index] = base if r is None else r
        arr = np.ones((n, 4), np.float32)
        arr[:, :3] = per[vi]
        a.data.foreach_set('color', arr.ravel())
    return ob


def folds(ob, amp=0.004, freq=18.0, stretch=(1, 1, 0.25), seed=0, where=None):
    """Soft cloth wrinkles: ridged noise, stretched so the folds run along one direction. where(co) -> 0..1."""
    off = Vector((seed * 3.7, seed * 1.3, seed * 9.1))
    s = Vector(stretch)
    no = [v.normal.copy() for v in ob.data.vertices]
    for v, n in zip(ob.data.vertices, no):
        q = Vector((v.co.x * s.x, v.co.y * s.y, v.co.z * s.z)) * freq + off
        k = 1 - abs(noise.noise(q)) * 2
        k = k * k * (1 if k > 0 else -1)
        w = where(v.co) if where else 1.0
        if w > 0:
            v.co += n * (k * amp * w)
    ob.data.update()
    return ob


def sector(ob, a0, a1, zmin=-1e9, zmax=1e9):
    """Keep only faces whose centre lies between angles a0..a1 (degrees, 0 = front, + toward the model's left) and zmin..zmax."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    kill = []
    for f in bm.faces:
        c = f.calc_center_median()
        a = math.degrees(math.atan2(c.x, -c.y))
        if not (a0 <= a <= a1) or not (zmin <= c.z <= zmax):
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def panel(profile, a0, a1, thick=0.012, seg=48, zmin=-1e9, zmax=1e9, scale=(1, 1, 1), smooth_profile=0, grow=0.0):
    """A piece of a lathe surface (apron, lapel, coat front) given thickness. Profile [(r, z)], angles as in sector()."""
    prof = [(r + grow, z) for r, z in profile]
    ob = lathe(prof, seg, smooth_profile=smooth_profile)
    ob.scale = scale
    apply(ob)
    sector(ob, a0, a1, zmin, zmax)
    ob = mod(ob, 'SOLIDIFY', thickness=thick, offset=1.0)
    return smooth(ob, 180)


def prof_at(profile, z):
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        if min(z0, z1) <= z <= max(z0, z1):
            k = (z - z0) / ((z1 - z0) or 1e-9)
            return r0 + (r1 - r0) * k
    return profile[-1][0]


def stitches(points, r=0.0022, gap=0.011, color=0xe8dcc0, material=None):
    """A dashed seam along a polyline of surface points: little raised capsules (detail for the bake)."""
    out = []
    pts = [Vector(p) for p in points]
    for a, b in zip(pts, pts[1:]):
        L = (b - a).length
        n = max(1, int(L / gap))
        for i in range(n):
            p0 = a.lerp(b, (i + 0.15) / n)
            p1 = a.lerp(b, (i + 0.7) / n)
            out.append(tube([p0, p1], r, seg=5, steps=2))
    ob = join(out, 'stitch')
    return colour(ob, material or sculpt_mat('_stitch', 'smooth', 0.8), None, color)



def sculpt(parts, voxel=0.004, relax=2, name='hi', factor=0.5):
    """
    Fuse painted parts into one clay skin and keep their paint: every part carries its own sculpt material and
    "Col" (use paint() / colour() on the parts first); after the remesh each vertex takes the colour and the
    material of the nearest part. Thin things (under two voxels) vanish: bake those as `details` instead.
    """
    parts = [p for p in (parts if isinstance(parts, (list, tuple)) else [parts]) if p is not None]
    src = join(list(parts), name + '_src')
    me = src.data
    nl = len(me.loops)
    col = np.ones(nl * 4, np.float32)
    me.color_attributes['Col'].data.foreach_get('color', col)
    col = col.reshape(-1, 4)[:, :3]
    fcol = np.zeros((len(me.polygons), 3), np.float32)
    fmat = np.zeros(len(me.polygons), np.int32)
    for p in me.polygons:
        fcol[p.index] = col[p.loop_start:p.loop_start + p.loop_total].mean(axis=0)
        fmat[p.index] = p.material_index
    mats = [m for m in me.materials]
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    tree = BVHTree.FromBMesh(bm)
    hi = remesh(copy(src), voxel, relax, factor)
    hi.name = hi.data.name = name
    hm = hi.data
    near = np.zeros(len(hm.vertices), np.int32)
    for v in hm.vertices:
        r = tree.find_nearest(v.co)
        near[v.index] = r[2] if r[2] is not None else 0
    bm.free()
    hm.materials.clear()
    for m in mats:
        hm.materials.append(m)
    n = len(hm.loops)
    vi = np.zeros(n, np.int32)
    hm.loops.foreach_get('vertex_index', vi)
    arr = np.ones((n, 4), np.float32)
    arr[:, :3] = fcol[near[vi]]
    _colattr(hm).data.foreach_set('color', arr.ravel())
    first = np.zeros(len(hm.polygons), np.int32)
    hm.polygons.foreach_get('loop_start', first)
    hm.polygons.foreach_set('material_index', fmat[near[vi[first]]])
    hm.update()
    bpy.data.objects.remove(src)
    return hi


def tone(ob, fn):
    """Repaint a sculpt by position: fn(co, normal, rgb) -> rgb or None (per vertex, so it is quick on dense clay)."""
    me = ob.data
    n = len(me.loops)
    vi = np.zeros(n, np.int32)
    me.loops.foreach_get('vertex_index', vi)
    a = _colattr(me)
    arr = np.ones(n * 4, np.float32)
    a.data.foreach_get('color', arr)
    arr = arr.reshape(-1, 4)
    per = np.zeros((len(me.vertices), 3), np.float32)
    per[vi] = arr[:, :3]
    for v in me.vertices:
        r = fn(v.co, v.normal, per[v.index])
        if r is not None:
            per[v.index] = r
    arr[:, :3] = per[vi]
    a.data.foreach_set('color', arr.ravel())
    return ob


# ------------------------------------------------------------------ building in game coordinates

def rot3(r):
    """three.js XYZ euler (game axes) -> 3x3 matrix in Blender axes."""
    return (Matrix.Rotation(r[0], 4, 'X') @ Matrix.Rotation(r[1], 4, 'Z') @ Matrix.Rotation(-r[2], 4, 'Y'))


def put(ob, at=(0, 0, 0), rot=(0, 0, 0)):
    """Turn (game euler) and move (game position) a piece that was made round the origin."""
    apply(ob)
    ob.data.transform(Matrix.Translation(GV(*at)) @ rot3(rot))
    return ob


def B(at, r, s=(1, 1, 1), rot=(0, 0, 0), sub=3):
    """Ellipsoid: at and s in game axes."""
    return put(ball(r, scale=(s[0], s[2], s[1]), sub=sub), at, rot)


def T(pts, r, seg=10, steps=16):
    """Tube through game points."""
    return tube([G(*p) for p in pts], r, seg=seg, steps=steps)


def BX(w, h, d, at, rot=(0, 0, 0), bevel=0.006, seg=2):
    """Rounded box: w = x, h = up, d = depth."""
    return put(box(w, d, h, bevel=bevel, seg=seg), at, rot)


def C(r, h, at, rot=(0, 0, 0), r2=None, seg=20, bevel=0.004):
    """Cylinder standing up (game Y)."""
    return put(cyl(r, h, r2=r2, seg=seg, bevel=bevel), at, rot)


def R(big, small, at, rot=(0, 0, 0), s=(1, 1, 1), seg=36, ring=10):
    """Ring lying flat round the game Y axis."""
    o = torus(big, small, seg=seg, ring=ring)
    o.scale = (s[0], s[2], s[1])
    return put(o, at, rot)


def L(profile, at=(0, 0, 0), s=(1, 1, 1), seg=48, n=28):
    """Smooth lathe [(r, y)] scaled in game axes."""
    o = lathe(profile, seg, smooth_profile=n)
    o.scale = (s[0], s[2], s[1])
    return put(o, at)


def pt(ob, material, col=0xffffff):
    """Material and flat paint."""
    return paint(ob, material, col)


def front(tree, x, y, lift=0.0, frm=1.0):
    """Point on the front of a sculpt at game (x, y), and the matrix that lays a flat thing (facing the front) onto it."""
    hit = tree.ray_cast(Vector((x, -frm, y)), Vector((0, frm, 0)))
    if hit[0] is None:
        hit = tree.find_nearest(Vector((x, -frm * 0.4, y)))
    p, n = hit[0], hit[1]
    z = Vector((0, 0, 1))
    side = z.cross(-n).normalized() * -1
    up = side.cross(-n) * -1
    if up.z < 0:
        up = -up
    m = Matrix((side, -n, up)).transposed()
    if m.determinant() < 0:
        side = -side
        m = Matrix((side, -n, up)).transposed()
    return p + n * lift, m.to_4x4()


def stick(ob, tree, x, y, lift=0.0, spin=0.0, frm=1.0):
    """Lay a thing made round the origin (facing -Y) onto the front of a sculpt."""
    p, m = front(tree, x, y, lift, frm)
    apply(ob)
    ob.data.transform(Matrix.Translation(p) @ m @ Matrix.Rotation(spin, 4, 'Y'))
    return ob


def lay(ob, tree, x, y, lift=0.0, frm=1.0):
    """Like stick(), but the thing bends with the surface: lettering on a belly or a sack."""
    apply(ob)
    for v in ob.data.vertices:
        p, m = front(tree, x + (v.co.x if frm > 0 else -v.co.x), y + v.co.z, 0, frm)
        v.co = p + (m.to_3x3() @ Vector((0, v.co.y, 0))) - (m.to_3x3() @ Vector((0, lift, 0)))
    ob.data.update()
    return ob


def soft(ob, tris, voxel=0.011, relax=5):
    """The light model for fur: a smooth sausage. The tufts live in the baked maps, not in crumpled triangles."""
    o = remesh(copy(ob), voxel, relax)
    return decimate(o, ratio=min(1.0, tris / max(1, tri_count(o))))


def tone_np(ob, fn):
    """Fast repaint: fn(co (n,3) Blender, normal (n,3), rgb (n,3)) -> rgb (n,3), all numpy."""
    me = ob.data
    n = len(me.loops)
    vi = np.zeros(n, np.int32)
    me.loops.foreach_get('vertex_index', vi)
    a = _colattr(me)
    arr = np.ones(n * 4, np.float32)
    a.data.foreach_get('color', arr)
    arr = arr.reshape(-1, 4)
    per = np.zeros((len(me.vertices), 3), np.float32)
    per[vi] = arr[:, :3]
    out = np.asarray(fn(H.vco(ob), H.vno(ob), per), np.float32)
    arr[:, :3] = np.clip(out, 0, 1)[vi]
    a.data.foreach_set('color', arr.ravel())
    return ob


def blend(rgb, col, k):
    """rgb (n,3) toward a hex or tuple by k (n,)."""
    c = np.array(lin(col) if isinstance(col, int) else col, np.float64)
    k = np.broadcast_to(np.clip(np.asarray(k, np.float64), 0, 1), (len(rgb),))[:, None]
    return rgb * (1 - k) + c * k


def spot(co, at, r, soft=0.5):
    """1 inside a ball round the game point `at`, fading to 0 at r."""
    d = np.linalg.norm(co - np.array(G(*at)), axis=1) / r
    return 1 - H.sstep(1 - soft, 1.0, d)


# ------------------------------------------------------------------ the puppet

def skin(ob, by_vertex):
    """Vertex groups only: by_vertex(co) -> bone name or {bone: weight}. At most four bones a vertex."""
    ob.vertex_groups.clear()
    groups = {}
    for v in ob.data.vertices:
        w = by_vertex(v.co)
        w = {w: 1.0} if isinstance(w, str) else {n: k for n, k in w.items() if k > 1e-3}
        top = sorted(w.items(), key=lambda q: -q[1])[:4]
        tot = sum(k for _, k in top) or 1
        for n, k in top:
            if n not in groups:
                groups[n] = ob.vertex_groups.new(name=n)
            groups[n].add([v.index], k / tot, 'REPLACE')
    return ob


def wear(ob, rig):
    ob.parent = rig
    m = ob.modifiers.new('rig', 'ARMATURE')
    m.object = rig
    return ob


def fill4(ob, rgb, alpha=1.0):
    a = _colattr(ob.data)
    arr = np.ones((len(a.data), 4), np.float32)
    arr[:, :3] = rgb
    arr[:, 3] = alpha
    a.data.foreach_set('color', arr.ravel())
    return ob


def charts(ob, margin=0.004, rounds=10, least=14, shape='CONCAVE'):
    """hero.uv_charts for many small pieces: the same charts, but a packer that finishes this week."""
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
    t = time.time()
    bpy.ops.uv.pack_islands(rotate=True, margin_method='ADD', margin=margin, shape_method=shape)
    print(f'NOTE packed in {time.time() - t:.0f} s')
    bpy.ops.object.mode_set(mode='OBJECT')
    ts.use_uv_select_sync = sync
    return ob


def carry_coords(ob):
    """Keep where every vertex was made in an attribute, and let its material read that instead of object coordinates."""
    me = ob.data
    a = me.attributes.get('made') or me.attributes.new('made', 'FLOAT_VECTOR', 'POINT')
    a.data.foreach_set('vector', H.vco(ob).astype(np.float32).ravel())
    for m in me.materials:
        if m is None or not m.use_nodes or m.get('_made'):
            continue
        m['_made'] = 1
        nt = m.node_tree
        at = None
        for l in list(nt.links):
            if l.from_node.type == 'TEX_COORD' and l.from_socket.name == 'Object':
                if at is None:
                    at = nt.nodes.new('ShaderNodeAttribute')
                    at.attribute_name = 'made'
                to = l.to_socket
                nt.links.new(at.outputs['Vector'], to)


class Puppet:
    """
    See the top of the file. Options per seed: a piece with opt=k (1..15) is written with vertex alpha k / 16;
    the game keeps or drops those triangles per character (src/assets/cast/puppet.ts). Everything else has alpha 1.
    """

    def __init__(self, name, bones, size=1024, spacing=1.6, palette=None):
        self.name = name
        self.bones = bones
        self.size = size
        self.spacing = spacing
        self.palette = palette or {'skin': 0xf2c8a2, 'hair': 0x6b3a1c, 'hat': 0x2f7653, 'accent': 0xc2182b, 'extra': 0x3a6a9a}
        self.pieces = []
        self.glows = []
        self.out = []
        self.rig = None
        self.hidden = set()      # names of pieces that previews leave out (closed eyelids, a shouting mouth)

    def piece(self, name, hi, tris, weight, share=1.0, tint=None, roles=None, mirror=False, lod=0.25, low=None, details=(), opt=0, fit=None):
        """
        hi: the sculpt (one painted object). details: more objects baked onto it (buttons, lettering, stitches).
        tris: budget of the light model (or pass `low`, your own light model, for hard props).
        weight: bone name, or fn(co, S) -> {bone: w}; S is 'L', or 'R' on the mirrored copy (co is then already mirrored back).
        tint: None (texture as baked), 0xRRGGBB, a key from KEYS, or {role: either}. roles: None = every role.
        mirror: add a copy mirrored across X (sleeves, hands, shoes). lod: share of triangles kept in the far model (0 = dropped).
        opt: 1..15 for a piece only some seeds wear. fit: {role: fn(co) -> co} reshapes the light model for one role.
        """
        hi.name = hi.data.name = name + '_hi'
        self.pieces.append(dict(name=name, hi=[hi, *[d for d in details if d is not None]], low=low, tris=tris, weight=weight, share=share, tint=tint,
                                roles=None if roles is None else set([roles] if isinstance(roles, str) else roles), mirror=mirror, lod=lod, opt=opt, fit=fit or {}))

    def glow(self, name, ob, bone, color=0xffffff, k=1.0, roles=None, material='T_glow3', mirror=False):
        """An unbaked, glowing part, rigid on one bone. All glowing parts of one role share one material."""
        c = lin(color)
        paint(ob, mat(material), tuple(q * k for q in c))
        apply(ob)
        rs = None if roles is None else set([roles] if isinstance(roles, str) else roles)
        self.glows.append(dict(name=name, ob=ob, bone=bone, roles=rs))
        if mirror:
            self.glows.append(dict(name=name + 'R', ob=kit.mirror(ob), bone=bone.replace('L', 'R') if bone.endswith('L') else bone, roles=rs))
        return ob

    def _keep(self, role, opts=None):
        return [p for p in self.pieces if (p['roles'] is None or role in p['roles']) and
                (opts is None or (p['name'] not in self.hidden and (not p['opt'] or p['opt'] in opts)))]

    def _tint(self, p, role, real):
        t = p['tint']
        if isinstance(t, dict):
            t = t.get(role, t.get('*'))
        if t is None:
            return (1, 1, 1)
        if isinstance(t, str):
            return lin(self.palette[t]) if real else KEYS[t]
        return lin(t)

    # -- a quick look at the clay, before any baking
    def look(self, roles, tag='', gap=0.75, opts=(), views=((-24, 12), (150, 14)), res=900, **kw):
        obs = []
        for i, role in enumerate(roles):
            x = (i - (len(roles) - 1) / 2) * gap
            todo = [(p, h) for p in self._keep(role, opts) for h in p['hi']]
            for p, h in todo:
                for m in ((False, True) if p['mirror'] else (False,)):
                    o = copy(h)
                    apply(o)
                    if role in p['fit']:
                        warp(o, p['fit'][role])
                    if m:
                        q = kit.mirror(o)
                        bpy.data.objects.remove(o)
                        o = q
                    t = np.array(self._tint(p, role, True), np.float32)
                    a = _colattr(o.data)
                    arr = np.ones(len(a.data) * 4, np.float32)
                    a.data.foreach_get('color', arr)
                    arr = arr.reshape(-1, 4)
                    arr[:, :3] *= t
                    a.data.foreach_set('color', arr.ravel())
                    o.location.x = x
                    obs.append(o)
            for g in self.glows:
                if g['roles'] is None or role in g['roles']:
                    o = copy(g['ob'])
                    o.location.x = x
                    obs.append(o)
        hidden = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o not in obs]
        for o in hidden:
            o.hide_render = True
        preview(self.name + tag, obs, views=views, res=res, **kw)
        for o in obs:
            bpy.data.objects.remove(o)
        for o in hidden:
            o.hide_render = False

    def log(self, t0, what):
        """Progress that can be read while Blender is still busy."""
        line = f'{self.name}: {what} after {time.time() - t0:.0f} s'
        print('NOTE ' + line)
        with open(os.path.join(SHOTS, '_' + self.name + '.log'), 'a') as f:
            f.write(time.strftime('%H:%M:%S ') + line + '\n')

    def highs(self):
        return [h for p in self.pieces for h in p['hi']]

    # -- bake
    def bake(self, cage=0.008, samples=16, occlusion=0.45, margin=0.0016, sheen=0.0):
        P = self.pieces
        t0 = time.time()
        for p in P:
            if p['low'] is None:
                p['low'] = decimate(copy(p['hi'][0]), p['tris'])
            lo = p['low']
            lo.name = lo.data.name = p['name'] + '_lo'
            smooth(lo, 180)
        self.log(t0, 'light models')
        cols = max(1, math.ceil(math.sqrt(len(P))))
        offs = []
        for i, p in enumerate(P):
            off = Vector(((i % cols) * self.spacing, 6.0, (i // cols) * self.spacing))
            offs.append(off)
            apply(p['low'])
            p['low'].data.transform(Matrix.Translation(off))
            for h in p['hi']:
                apply(h)
                carry_coords(h)
                h.data.transform(Matrix.Translation(off))
            a = p['low'].data.attributes.new('pid', 'INT', 'POINT')
            a.data.foreach_set('value', [i] * len(p['low'].data.vertices))
        bpy.context.view_layer.update()
        low = join([p['low'] for p in P], self.name + '_all')
        smooth(low, 180)
        me = low.data
        pid = np.zeros(len(me.vertices), np.int32)
        me.attributes['pid'].data.foreach_get('value', pid)
        share = np.array([p['share'] for p in P], np.float64)
        off = np.array([tuple(o) for o in offs], np.float64)
        pos = H.vco(low)
        # pieces with a bigger share are unwrapped as if they were bigger
        H.set_vco(low, (pos - off[pid]) * share[pid][:, None] + off[pid])
        charts(low, margin=margin)
        H.set_vco(low, pos)
        me = low.data
        uv = np.zeros(len(me.loops) * 2, np.float32)
        me.uv_layers[0].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        me.calc_loop_triangles()
        tri = np.zeros(len(me.loop_triangles) * 3, np.int32)
        me.loop_triangles.foreach_get('loops', tri)
        q = uv[tri.reshape(-1, 3)]
        d1, d2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
        print(f'NOTE atlas used {50 * np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum():.0f} %, {len(pid)} vertices')
        # two islands on the same pixels show up as flecks of somebody else's trousers
        n = 1024
        own = np.full((n, n), -1, np.int32)
        clash = {}
        lv = np.zeros(len(me.loop_triangles) * 3, np.int32)
        me.loop_triangles.foreach_get('vertices', lv)
        tp = pid[lv.reshape(-1, 3)[:, 0]]
        for k, t in enumerate(q * n):
            x0, y0 = np.floor(t.min(0)).astype(int)
            x1, y1 = np.ceil(t.max(0)).astype(int)
            x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, n), min(y1, n)
            if x1 <= x0 or y1 <= y0:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
            e = [(t[(i + 1) % 3, 0] - t[i, 0]) * (gy - t[i, 1]) - (t[(i + 1) % 3, 1] - t[i, 1]) * (gx - t[i, 0]) for i in range(3)]
            a = np.minimum(np.minimum(e[0], e[1]), e[2]) > 0.02
            b = np.maximum(np.maximum(e[0], e[1]), e[2]) < -0.02
            m = a | b
            s_ = own[y0:y1, x0:x1]
            hit = m & (s_ >= 0)
            if hit.any():
                key = (P[tp[k]]['name'], P[tp[s_[hit][0]]]['name'])
                clash[key] = clash.get(key, 0) + int(hit.sum())
            s_[m] = k
        print(f"NOTE overlapping texels {sum(clash.values())}: {sorted(clash.items(), key=lambda c: -c[1])[:8]}")
        # one big object: Blender casts a ray per texel and per source object, and we have a hundred of those
        self.log(t0, 'ready to bake')
        big = join(self.highs(), self.name + '_hi')
        for p in P:
            p['hi'] = []
        bake_textures(low, big, self.name, size=self.size, cage=cage, samples=samples, occlusion=occlusion, sheen=sheen)
        self._heal()
        self.log(t0, 'baked')
        bpy.data.objects.remove(big)
        me = low.data
        pid = np.zeros(len(me.vertices), np.int32)
        me.attributes['pid'].data.foreach_get('value', pid)
        H.set_vco(low, H.vco(low) - off[pid])
        self.material = me.materials[0]
        for i, p in enumerate(P):
            o = copy(low)
            bm = bmesh.new()
            bm.from_mesh(o.data)
            lay = bm.verts.layers.int['pid']
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if v[lay] != i], context='VERTS')
            bm.to_mesh(o.data)
            bm.free()
            o.data.attributes.remove(o.data.attributes['pid'])
            o.name = p['name'] + '_ready'
            p['low'] = o
        bpy.data.objects.remove(low)

    def _heal(self, steps=26):
        """Where a ray slipped under a patch the bake is black: grow the neighbours' colour into it."""
        im = bpy.data.images[self.name + '_color']
        w, h = im.size
        px = np.zeros(w * h * 4, np.float32)
        im.pixels.foreach_get(px)
        px = px.reshape(h, w, 4)
        rgb = px[..., :3]
        ok = rgb.max(2) > 0.05
        for _ in range(steps):
            n, tot = np.zeros((h, w), np.float32), np.zeros_like(rgb)
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
                k = np.roll(ok, (dy, dx), (0, 1))
                n += k
                tot += np.roll(rgb, (dy, dx), (0, 1)) * k[..., None]
            new = ~ok & (n > 0)
            rgb[new] = tot[new] / n[new][:, None]
            ok |= new
        im.pixels.foreach_set(px.ravel())
        im.update()

    # -- one character out of the baked pieces
    def _role_mesh(self, node, role, far=False, real=False, opts=None):
        parts = []
        for p in self._keep(role, opts):
            if far and p['lod'] <= 0:
                continue
            o = copy(p['low'])
            if far:
                o = decimate(o, ratio=p['lod'])
            if role in p['fit']:
                warp(o, p['fit'][role])
            f = p['weight']
            fill4(o, self._tint(p, role, real), p['opt'] / 16 if p['opt'] else 1.0)
            if p['mirror']:
                m = kit.mirror(o)
                skin(m, (lambda S: lambda co: f if isinstance(f, str) else f(Vector((-co.x, co.y, co.z)), S))('R'))
                parts.append(m)
            skin(o, (lambda co: f) if isinstance(f, str) else (lambda co: f(co, 'L')))
            parts.append(o)
        ob = join(parts, node)
        smooth(ob, 180)
        return ob

    def _all_mesh(self, node, roles, far, table):
        parts = []
        for p in self.pieces:
            if far and p['lod'] <= 0:
                continue
            who = [r for r in roles if p['roles'] is None or r in p['roles']]
            groups = [([r for r in who if r not in p['fit']], None)] + [([r], p['fit'][r]) for r in who if r in p['fit']]
            for rs, fit in groups:
                if not rs:
                    continue
                o = copy(p['low'])
                if far:
                    o = decimate(o, ratio=p['lod'])
                if fit:
                    warp(o, fit)
                tint = {}
                for r in rs:
                    t = p['tint']
                    if isinstance(t, dict):
                        t = t.get(r, t.get('*'))
                    if t is not None:
                        tint[r] = t
                row = dict(n=p['name'], r=rs, t=tint, o=p['opt'])
                f = p['weight']
                me = o.data
                uv0 = me.uv_layers[0]
                uv0.name = 'UVMap'
                xy = np.zeros(len(me.loops) * 2, np.float32)
                uv0.data.foreach_get('uv', xy)
                uv0.data.foreach_set('uv', np.round(xy * 4096) / 4096)      # round numbers pack better
                idl = me.uv_layers.new(name='Piece')
                ids = np.zeros(len(me.loops) * 2, np.float32)
                ids[0::2] = len(table)
                ids[1::2] = 1                                                # glTF turns v upside down
                idl.data.foreach_set('uv', ids)
                me.uv_layers.active_index = 0
                for c in list(me.color_attributes):
                    me.color_attributes.remove(c)
                n = tri_count(o)
                if p['mirror']:
                    m = kit.mirror(o)
                    skin(m, (lambda S: lambda co: f if isinstance(f, str) else f(Vector((-co.x, co.y, co.z)), S))('R'))
                    parts.append(m)
                    n *= 2
                skin(o, (lambda co: f) if isinstance(f, str) else (lambda co: f(co, 'L')))
                parts.append(o)
                table.append((row, n))
        # kit.join would strip the second UV
        activate(parts[0], parts[1:])
        bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
        ob.name = ob.data.name = node
        smooth(ob, 180)
        return ob

    def _glow_mesh(self, node, role):
        gl = [g for g in self.glows if g['roles'] is None or role in g['roles']]
        if not gl:
            return None
        parts = [skin(copy(g['ob']), (lambda b: lambda co: b)(g['bone'])) for g in gl]
        return join(parts, node)

    def build(self, nodes, lod=True, show=None, opts=(), views=((-24, 12), (150, 14)), gap=0.75, res=900, **bake):
        """nodes: {mesh name: role}. Makes <name>, <name>_lod and (if the role has glowing parts) <name>_glow, and a preview sheet."""
        self.bake(**bake)
        # the vertex tint is only for the game: show it in the preview through a multiply node
        nt = self.material.node_tree
        bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        link0 = next(l for l in nt.links if l.to_socket == bs.inputs['Base Color'])
        src = link0.from_socket
        vc = nt.nodes.new('ShaderNodeVertexColor')
        vc.layer_name = 'Col'
        mx = nt.nodes.new('ShaderNodeVectorMath')
        mx.operation = 'MULTIPLY'
        nt.links.new(src, mx.inputs[0])
        nt.links.new(vc.outputs['Color'], mx.inputs[1])
        nt.links.new(mx.outputs[0], bs.inputs['Base Color'])
        obs = []
        for far in (False, True) if lod else (False,):
            for i, (node, role) in enumerate(nodes.items()):
                o = self._role_mesh('show', role, far, True, opts)
                o.location = ((i - (len(nodes) - 1) / 2) * gap, 1.6 if far else 0, 0)
                obs.append(o)
                g = self._glow_mesh('show_g', role)
                if g:
                    g.location = o.location
                    obs.append(g)
        near = [o for o in obs if o.location.y < 1]
        for o in bpy.context.scene.objects:
            if o.type == 'MESH' and o not in near:
                o.hide_render = True
        preview(self.name, near, views=views, res=res)
        if lod:
            for o in obs:
                o.hide_render = o in near
            preview(self.name + '_far', [o for o in obs if o not in near], views=((-24, 12),), res=res)
        for o in obs:
            bpy.data.objects.remove(o)
        nt.links.new(src, bs.inputs['Base Color'])
        nt.nodes.remove(vc)
        nt.nodes.remove(mx)
        # the real thing: every piece once, whoever wears it; the game picks by the table (src/assets/cast/puppet.ts)
        self.material.use_backface_culling = True
        for q in ('Coat Weight', 'Sheen Weight'):
            if q in bs.inputs and not bs.inputs[q].is_linked:
                bs.inputs[q].default_value = 0
        base = self.name.replace('cast_', '')
        self.rig = armature(self.bones, base + '_rig')
        roles = list(nodes.values())
        for far in (False, True) if lod else (False,):
            table = []
            ob = self._all_mesh(base + ('_lod' if far else ''), roles, far, table)
            count = {r: 0 for r in roles}
            for row, n in table:
                for r in row['r']:
                    if not row['o'] or row['o'] == 1:
                        count[r] += n
            print(f"NOTE {'far' if far else 'near'}: " + ', '.join(f'{r} {n}' for r, n in count.items()) + f' (file {tri_count(ob)})')
            ob['pieces'] = json.dumps([row for row, _ in table], separators=(',', ':'))
            self.out.append(wear(ob, self.rig))
        for node, role in nodes.items():
            glow = self._glow_mesh(node + '_glow', role)
            if glow:
                self.out.append(wear(glow, self.rig))
                print(f'NOTE {node}_glow: {tri_count(glow)}')
        for p in self.pieces:
            bpy.data.objects.remove(p['low'])
        for g in self.glows:
            bpy.data.objects.remove(g['ob'])
        return self.out

    def export(self, orm=0.5, quality=84):
        """Like kit.export, with a smaller roughness map."""
        for im in bpy.data.images:
            if im.name == self.name + '_orm' and orm < 1:
                im.scale(int(im.size[0] * orm), int(im.size[1] * orm))
        bpy.ops.object.select_all(action='DESELECT')
        kids = [self.rig, *self.rig.children_recursive]
        for o in kids:
            o.hide_set(False)
            o.select_set(True)
            if o.type == 'MESH' and o.name.endswith('_glow'):
                _colattr(o.data)
        path = os.path.join(kit.OUT, self.name + '.glb')
        bpy.ops.export_scene.gltf(
            filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
            export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
            export_image_format='WEBP', export_image_quality=quality,
            export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression',
            export_animations=False, export_skins=True, export_extras=True, export_cameras=False, export_lights=False,
        )
        ms = [o for o in kids if o.type == 'MESH']
        print(f'MODEL {self.name}: {sum(tri_count(o) for o in ms)} tris, {len(ms)} meshes, {os.path.getsize(path) / 1024:.0f} KB')
        return path

    def save_atlas(self, tag='color'):
        """Write the baked atlas next to the previews, to look at how the space is used."""
        for im in bpy.data.images:
            if im.name == f'{self.name}_{tag}':
                im.save(filepath=os.path.join(SHOTS, f'{self.name}_{tag}.png'))


def _colattr(me):
    a = me.color_attributes.get('Col')
    if a is None or a.domain != 'CORNER':
        if a is not None:
            me.color_attributes.remove(a)
        a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    me.color_attributes.active_color = a
    me.color_attributes.render_color_index = me.color_attributes.active_color_index
    return a
