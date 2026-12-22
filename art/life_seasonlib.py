"""
Helpers for the year's decorations (art/life_season_*.py). Not a model: running it on its own does nothing.

A decoration GROUP is one node: a body (T_plain and friends, vertex paint, baked occlusion), its snow
(T_snow), its lights (T_glow*/T_bulb), and a few child nodes that move. A child carries custom
properties (anim, amp, speed, ...) that src/assets/life/seasons.ts reads from userData.
"""
import math
import os
import random
import sys

import kit as _kit
from kit import *

# ------------------------------------------------------------------ paint box (sRGB, daylight colour of the paint)
RED, DKRED, CRIMSON = 0xd8232f, 0xa01826, 0xc0182c
GREEN, DKGREEN, LIME = 0x1f9a52, 0x17683e, 0x8fd14a
GOLD, YEL, ORANGE = 0xf2b441, 0xffd43a, 0xf47c1c
PINK, HOT, PURPLE = 0xff7fb4, 0xee3a86, 0x8748d0
BLUE, SKY, TEAL = 0x2f6fe0, 0x5cbcf5, 0x1cb8aa
WHITE, CREAM, GREY = 0xf4f1ea, 0xf3e2bd, 0x9aa3b2
WOOD, DKWOOD, PALEWOOD = 0xa56a3c, 0x70462a, 0xd0a36a
IRON, BLACK, CHOC, DKCHOC = 0x4a5166, 0x2c2e3a, 0x7a4424, 0x55301c
BONE, CARD, PAPER = 0xefe7d2, 0xc99a62, 0xf7f3e6
WARM, FLAME, EMBER = 0xffc46a, 0xffa030, 0xff5a1e

_GLOW = {'glow1': 1.5, 'glow3': 3.0, 'glow8': 8.0, 'bulb': 6.0}


def glowmat(kind='glow3'):
    """T_glow1 / T_glow3 / T_glow8 / T_bulb: in Blender it glows with the vertex colour, like in the game."""
    name = 'T_' + kind
    if name in _kit._mats:
        return _kit._mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    a = nt.nodes.new('ShaderNodeVertexColor')
    a.layer_name = 'Col'
    nt.links.new(a.outputs['Color'], p.inputs['Base Color'])
    nt.links.new(a.outputs['Color'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = _GLOW[kind]
    m['color'] = 0xffffff
    _kit._mats[name] = m
    return m


def P(ob, col, **kw):
    return paint(ob, tile('plain'), col, **kw)


def G(ob, col, kind='glow3'):
    return paint(ob, glowmat(kind), col)


# ------------------------------------------------------------------ painted shapes
def B(w, d, h, loc=(0, 0, 0), col=WHITE, rot=(0, 0, 0), bv=0.06, seg=1, **kw):
    return P(box(w, d, h, loc, rot, bevel=bv, seg=seg), col, **kw)


def C(r, h, loc=(0, 0, 0), col=WHITE, r2=None, seg=10, rot=(0, 0, 0), bv=0.03, **kw):
    return P(cyl(r, h, loc, rot, r2=r2, seg=seg, bevel=bv), col, **kw)


def S(r, loc=(0, 0, 0), col=WHITE, scale=(1, 1, 1), sub=2, rot=(0, 0, 0), **kw):
    return P(ball(r, loc, scale, rot, sub=sub), col, **kw)


def T(points, r, col=WHITE, seg=6, steps=12, **kw):
    return P(tube(points, r, seg=seg, steps=steps), col, **kw)


def L(profile, col=WHITE, seg=12, loc=(0, 0, 0), rot=(0, 0, 0), sp=0, **kw):
    return P(lathe(profile, seg, loc, rot, smooth_profile=sp), col, **kw)


def TX(s, size, col=WHITE, loc=(0, 0, 0), rot=(math.pi / 2, 0, 0), depth=0.04, glow=None):
    """Flat lettering that floats `depth` in front of whatever it is painted on. Faces the front (-Y). Front faces only: cheap."""
    ob = text(s, size, 0, (0, 0, 0), (0, 0, 0), bevel=0, res=2)
    limited(ob, 7)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.normal_update()
    for f in bm.faces:
        if f.normal.z < 0:
            f.normal_flip()
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.transform(Matrix.Translation((0, 0, depth)))
    ob.rotation_euler = rot
    ob.location = loc
    apply(ob)
    return G(ob, col, glow) if glow else P(ob, col)


def limited(ob, angle=4):
    """Dissolve the flat fans that text and booleans leave behind."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(angle), verts=bm.verts, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])     # every face: a dissolved quad may be concave
    bm.to_mesh(ob.data)
    bm.free()
    return smooth(ob, 35)


def sheet(w, h, nx=6, nz=2, wave=0.0, thick=0.03, sag=0.0, seed=0):
    """A cloth: stands in the XZ plane, top edge at z = 0, hangs down to -h, centred in X. Two-sided."""
    vs, fs = [], []
    for j in range(nz + 1):
        v = j / nz
        for i in range(nx + 1):
            u = i / nx
            y = wave * math.sin(u * math.tau * 1.5 + seed) * (0.3 + 0.7 * v)
            z = -h * v - sag * math.sin(u * math.pi) * (1 - 0.3 * v)
            vs.append(((u - 0.5) * w, y, z))
    for j in range(nz):
        for i in range(nx):
            a = j * (nx + 1) + i
            fs.append((a, a + 1, a + nx + 2, a + nx + 1))
    ob = raw(vs, fs, 'sheet', angle=180)
    return smooth(mod(ob, 'SOLIDIFY', thickness=thick, offset=0), 50)


def stripes(ob, cols, width=0.2, axis=2, skew=0.0, offset=0.0):
    """Paint whole faces in bands along an axis (object space); skew tilts them (candy cane). Needs faces that follow the bands."""
    cs = [lin(c) for c in cols]
    me = ob.data
    lay = _kit._col(me).data
    for p in me.polygons:
        co = p.center
        k = co[axis] + offset + skew * math.atan2(co.y, co.x) / math.tau
        c = cs[int(math.floor(k / width + 1e-4)) % len(cs)]
        for li in p.loop_indices:
            lay[li].color = (*c, 1)
    return ob


def banded(r, h, cols=(RED, WHITE), n=8, seg=8, r2=None, loc=(0, 0, 0)):
    """A pole, cone or pillar in n painted bands (candy stripes): bottom at loc."""
    r2 = r if r2 is None else r2
    prof = [(0, 0)] + [(r + (r2 - r) * i / n, h * i / n) for i in range(n + 1)] + [(0, h)]
    ob = P(lathe(prof, seg), cols[0])
    stripes(ob, cols, h / n)
    return moved(smooth(ob, 180), loc)


def spots(ob, col, n=10, r=0.12, seed=0):
    """Polka dots: paint the corners near n random points on the surface."""
    rng = random.Random(seed)
    vs = ob.data.vertices
    pts = [vs[rng.randrange(len(vs))].co.copy() for _ in range(n)]
    c2 = lin(col)
    return shade(ob, lambda co, no, c: c2 if any((co - p).length < r for p in pts) else c)


def moved(ob, loc=(0, 0, 0), rot=(0, 0, 0), scale=1):
    """Place a finished piece (applies it, so it can be moved again)."""
    apply(ob)
    ob.rotation_euler = rot
    ob.location = loc
    ob.scale = scale if hasattr(scale, '__len__') else (scale,) * 3
    return apply(ob)


def J(parts, loc=(0, 0, 0), rot=(0, 0, 0), scale=1):
    """Join and place."""
    return moved(join(list(parts)), loc, rot, scale)


# ------------------------------------------------------------------ props that turn up all year
def gift(w, d, h, col, rib=GOLD, bow=True, lid=None):
    ps = [B(w, d, h, (0, 0, h / 2), col, bv=0.07)]
    t = 0.16 * min(w, d)
    ps.append(B(t, d + 0.03, h + 0.03, (0, 0, h / 2), rib, bv=0))
    ps.append(B(w + 0.03, t, h + 0.03, (0, 0, h / 2), rib, bv=0))
    if lid:
        ps.append(B(w + 0.08, d + 0.08, h * 0.22, (0, 0, h * 0.9), lid, bv=0.05))
    if bow:
        k = 0.2 * min(w, d) + 0.05
        for sx in (-1, 1):
            ps.append(S(k, (sx * k * 0.9, 0, h + k * 0.5), rib, (1, 0.55, 0.6), sub=1, rot=(0, sx * 0.5, 0)))
    return join(ps)


def bottle(h=0.9, col=0x2f9a5a, cap=GOLD, seg=6):
    r = h * 0.17
    ob = L([(0, 0), (r, 0), (r, h * 0.55), (r * 0.4, h * 0.74), (r * 0.36, h), (0, h)], col, seg)
    c2, c3 = lin(CREAM), lin(cap)
    shade(ob, lambda co, no, c: c3 if co.z > h * 0.9 else c2 if h * 0.2 < co.z < h * 0.45 and abs(no.z) < 0.5 else c)
    return ob


def party_hat(r=0.3, h=0.7, cols=(HOT, YEL), pom=WHITE, seg=8):
    ob = banded(r, h, cols, 5, seg, r2=0.03)
    return join([ob, S(r * 0.3, (0, 0, h), pom, sub=1), P(torus(r, r * 0.14, seg=seg, ring=4), pom)])


def santa_hat(r=0.35, h=0.8, bend=0.35):
    """Floppy red hat with a white band and bobble, tip falling to +X."""
    pts = [(0, 0, 0), (bend * 0.1, 0, h * 0.45), (bend * 0.6, 0, h * 0.82), (bend * 1.5, 0, h * 0.78), (bend * 1.9, 0, h * 0.5)]
    cone = T(pts, lambda u: r * (1 - u) ** 0.8 + 0.03, RED, seg=9, steps=9)
    band = P(torus(r * 0.98, r * 0.24, seg=10, ring=6), WHITE)
    return join([cone, band, S(r * 0.34, (bend * 1.9, 0, h * 0.46), WHITE, sub=1)])


def post(h, r=0.09, col=WOOD, loc=(0, 0, 0), seg=7, lean=(0, 0)):
    return C(r, h, (loc[0] + lean[0] * h / 2, loc[1] + lean[1] * h / 2, loc[2] + h / 2), col, r2=r * 0.85, seg=seg, rot=(-lean[1], lean[0], 0))


def board(w, h, col=CREAM, edge=None, thick=0.09, loc=(0, 0, 0), rot=(0, 0, 0)):
    """A sign face in the XZ plane, centred at loc, front at -Y."""
    ps = [B(w, thick, h, (0, 0, 0), col, bv=0.04)]
    if edge is not None:
        ps.append(B(w + 0.12, thick * 0.7, h + 0.12, (0, 0.02, 0), edge, bv=0.05))
    return J(ps, loc, rot)


def sign(lines, size=0.5, col=CREAM, ink=RED, edge=None, post_h=1.6, post_col=WOOD, tilt=0.0, pad=0.22, width=None, glow=None, two=False):
    """Board with lettering on one or two posts, bottom of the post at z = 0. lines: str or list of str / (str, size, colour)."""
    lines = [lines] if isinstance(lines, str) else lines
    rows = []
    for ln in lines:
        s, sz, c = (ln, size, ink) if isinstance(ln, str) else (ln[0], ln[1] if len(ln) > 1 else size, ln[2] if len(ln) > 2 else ink)
        rows.append((s, sz, c))
    hh = sum(sz * 1.0 for _, sz, _ in rows) + pad * 1.4
    letters = []
    z = hh / 2 - pad * 0.7
    wmax = 0
    for s, sz, c in rows:
        t = TX(s, sz, c, (0, -0.05, z - sz * 0.5), glow=glow)
        wmax = max(wmax, t.dimensions.x)
        letters.append(t)
        z -= sz
    w = width or wmax + pad * 2
    body = [board(w, hh, col, edge)]
    top = post_h + hh / 2
    parts = [J(body + [x for x in letters if not glow], (0, 0, top), (0, tilt, 0))]
    glows = [J([x for x in letters], (0, 0, top), (0, tilt, 0))] if glow else []
    if two:
        for sx in (-1, 1):
            parts.append(post(top + hh * 0.3, 0.09, post_col, (sx * (w / 2 - 0.15), 0.08, 0)))
    else:
        parts.append(post(top, 0.1, post_col, (0, 0.08, 0)))
    return (join(parts), glows[0]) if glow else join(parts)


def balloon(r=0.5, col=RED, heart=False, sub=2):
    """Centre of the bag at the origin, knot below."""
    if heart:
        ob = ball(r, sub=sub)

        def f(co):
            x, y, z = co / r
            z2 = z + abs(x) * 0.55 - 0.12
            k = 0.35 + 0.65 * ramp(z, -1.0, 0.25)
            return Vector((x * k * 1.15, y * 0.6, z2 * 1.05)) * r
        warp(ob, f)
        smooth(ob, 180)
        P(ob, col)
        knot = C(r * 0.09, r * 0.14, (0, 0, -r * 1.1), col, r2=r * 0.02, seg=5, bv=0)
    else:
        ob = S(r, (0, 0, 0), col, (1, 1, 1.18), sub=sub)
        knot = C(r * 0.1, r * 0.16, (0, 0, -r * 1.22), col, r2=r * 0.03, seg=5, bv=0)
    hi = lin(WHITE)
    shade(ob, lambda co, no, c: mixc(c, hi, 0.45) if (co.x < -r * 0.2 and co.z > r * 0.35 and co.y < 0) else c)
    return join([ob, knot])


def string(a, b, r=0.018, col=WHITE):
    return C(r, (Vector(b) - Vector(a)).length, tuple((Vector(a) + Vector(b)) / 2), col, seg=4, bv=0,
             rot=(Vector(b) - Vector(a)).to_track_quat('Z', 'Y').to_euler())


def flame(h=0.4, col=FLAME, kind='glow8'):
    """Teardrop, base at the origin."""
    ob = lathe([(0, 0), (h * 0.26, h * 0.22), (h * 0.2, h * 0.5), (0.0, h)], 7, smooth_profile=7)
    return G(ob, col, kind)


def candle(r=0.3, h=1.6, col=CREAM, drip=True, seed=0):
    rng = random.Random(seed)
    ps = [C(r, h, (0, 0, h / 2), col, seg=12, bv=0.05)]
    if drip:
        for i in range(5):
            a = rng.uniform(0, math.tau)
            L_ = rng.uniform(0.15, 0.45) * h
            ps.append(S(r * 0.2, (math.cos(a) * r * 0.96, math.sin(a) * r * 0.96, h - L_ / 2), col, (1, 1, L_ / (r * 0.4)), sub=1))
    ps.append(C(0.03, 0.14, (0, 0, h + 0.05), BLACK, seg=4, bv=0))
    return join(ps)


def crate(w=1.0, d=1.0, h=0.8, col=WOOD, slat=DKWOOD):
    ps = [B(w, d, h, (0, 0, h / 2), col, bv=0.04)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            ps.append(B(0.12, 0.12, h + 0.04, (sx * (w / 2 - 0.03), sy * (d / 2 - 0.03), h / 2), slat, bv=0.02))
    return join(ps)


def carton(w, d, h, col=CARD, tape=PALEWOOD, mark=None):
    """Shipping box with a tape stripe; mark = text on the front."""
    ps = [B(w, d, h, (0, 0, h / 2), col, bv=0.05), B(w * 0.22, d + 0.02, h + 0.02, (0, 0, h / 2), tape, bv=0.01)]
    if mark:
        ps.append(TX(mark, min(h * 0.4, w * 0.9 / max(1, len(mark)) * 1.4), RED, (0, -d / 2 - 0.02, h / 2), depth=0.04))
    return join(ps)


def barrel(r=0.5, h=1.1, col=WOOD, hoop=IRON):
    ob = L([(0, 0), (r * 0.85, 0), (r, h * 0.5), (r * 0.85, h), (0, h)], col, 10, sp=9)
    hs = [P(torus(r * 0.93, 0.035, (0, 0, h * k), seg=10, ring=4), hoop) for k in (0.2, 0.8)]
    return join([ob] + hs)


def snowman(r=0.9, col=WHITE, melt=0.0):
    """Three balls, coal buttons, carrot. melt 0..1 slumps him. Returns (parts, head_centre, head_radius)."""
    ps = []
    z = 0
    rr = r
    sx = 1 + melt * 0.5
    for i, k in enumerate((1.0, 0.72, 0.52)):
        rr = r * k
        hgt = rr * (1.7 - melt * 0.8)
        ps.append(S(rr, (melt * 0.12 * i, 0, z + hgt / 2), col, (sx, sx, hgt / (2 * rr)), sub=2))
        z += hgt * 0.82
    hc = (melt * 0.24, 0, z - rr * (1.7 - melt * 0.8) * 0.82 + rr * (1.7 - melt * 0.8) / 2)
    hr = rr
    ps.append(P(cyl(hr * 0.16, hr * 0.9, (hc[0], -hr * 1.2, hc[2]), (math.pi / 2, 0, 0), r2=0.01, seg=6, bevel=0), ORANGE))
    for sx_ in (-1, 1):
        ps.append(S(hr * 0.13, (hc[0] + sx_ * hr * 0.36, -hr * 0.86, hc[2] + hr * 0.3), BLACK, sub=1))
    for i in range(3):
        ps.append(S(r * 0.08, (melt * 0.1, -r * 0.72 * sx * (0.98 - 0.05 * i), r * (1.75 + i * 0.28) * (1 - melt * 0.35)), BLACK, sub=1))
    return ps, hc, hr


def pumpkin(r=0.8, col=ORANGE, face=1, seed=0, lobes=8, glow='bulb'):
    """Returns (body, glow face). Sits on z = 0."""
    ob = lathe([(0, 0), (r * 0.7, 0.02 * r), (r, r * 0.55), (r * 0.9, r * 1.1), (r * 0.3, r * 1.4), (0, r * 1.36)], lobes * 3, smooth_profile=8)

    def f(co):
        a = math.atan2(co.y, co.x)
        k = 1 + 0.07 * math.cos(a * lobes)
        return Vector((co.x * k, co.y * k, co.z))
    warp(ob, f)
    smooth(ob, 180)
    P(ob, col, top=mixc(col, YEL, 0.25), bottom=mixc(col, DKRED, 0.35))
    stem = T([(0, 0, r * 1.32), (0.03 * r, 0, r * 1.55), (0.16 * r, 0.05 * r, r * 1.7)], lambda u: r * (0.13 - 0.05 * u), DKGREEN, seg=6, steps=5)
    gl = []
    if face:
        e = r * 0.2
        y = -r * 0.99
        if face == 3:   # dollar eyes
            for sx in (-1, 1):
                gl.append(TX('$', r * 0.5, 0xffb02a, (sx * r * 0.36, y - 0.02, r * 0.86), glow=glow, depth=0.05))
        else:
            for sx in (-1, 1):
                tri = slab([(-e, -e * 0.7), (e, -e * 0.7), (0 if face == 1 else sx * e * 0.8, e)], 0.05, bevel=0)
                gl.append(G(moved(tri, (sx * r * 0.36, y, r * 0.86), (0, 0, 0)), 0xffb02a, glow))
        teeth = [(-r * 0.5, r * 0.5), (-r * 0.3, r * 0.36), (-r * 0.2, r * 0.44), (-r * 0.05, r * 0.3), (r * 0.1, r * 0.42), (r * 0.25, r * 0.34), (r * 0.5, r * 0.5),
                 (r * 0.3, r * 0.22), (0, r * 0.14), (-r * 0.3, r * 0.22)]
        gl.append(G(moved(slab(teeth, 0.05, bevel=0), (0, y + 0.03, 0)), 0xffb02a, glow))
        g = join(gl)

        def wrap(co):   # bend the flat face onto the shell
            a = co.x / r
            rad = r * (0.985 + 0.02) * (1.0 - 0.18 * ((co.z - r * 0.6) / r) ** 2)
            return Vector((math.sin(a) * rad, -math.cos(a) * rad + (co.y - y), co.z))
        warp(g, wrap)
        return join([ob, stem]), g
    return join([ob, stem]), None


def bulbs(points, r=0.09, cols=(0xff3a2a, 0xffc02a, 0x38d060, 0x3a8cff), kind='bulb', sub=1):
    return join([G(ball(r, p, sub=sub), cols[i % len(cols)], kind) for i, p in enumerate(points)])


def arc(a, b, n, sag=0.0):
    """n points from a to b, hanging by sag in the middle."""
    a, b = Vector(a), Vector(b)
    return [tuple(a.lerp(b, i / (n - 1)) - Vector((0, 0, sag * math.sin(i / (n - 1) * math.pi)))) for i in range(n)]


def heart_outline(w, n=22):
    pts = []
    for i in range(n):
        t = i / n * math.tau
        x = 16 * math.sin(t) ** 3
        z = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((x / 32 * w, z / 32 * w))
    return pts


def heart(w, depth=0.2, col=RED, bv=0.06):
    """A flat heart standing in the XZ plane, centred."""
    return P(slab(heart_outline(w), depth, bevel=bv, seg=1), col)


def egg(h, cols=(SKY, WHITE, HOT), bands=7, seg=10, zig=True, loc=(0, 0, 0), rot=(0, 0, 0), part=(0.0, 1.0), crack=0.0):
    """
    A painted egg standing on its fat end. Bands of paint; zig makes every other band a zigzag.
    part = (from, to) of its height for a broken shell, crack = depth of the jagged rim.
    """
    n = bands * 2
    i0, i1 = round(part[0] * n), round(part[1] * n)
    rad = lambda u: h * 0.36 * math.sin(math.pi * u) ** 0.8 * (1.0 - 0.28 * u)
    prof = [(rad(i / n), h * i / n) for i in range(i0, i1 + 1)]
    prof[0] = (max(prof[0][0], 0.0), prof[0][1])
    if i0 > 0:
        prof.insert(0, (0, h * i0 / n + 0.02))
    if i1 < n:
        prof.append((0, h * i1 / n - 0.02))
    ob = P(lathe(prof, seg), cols[0])
    cs = [lin(c) for c in cols]
    me = ob.data
    lay = _kit._col(me).data
    dark = lin(BLACK)
    for p in me.polygons:
        k = min(n - 1, int(p.center.z / h * n))
        b = k // 2
        if zig and b % 2 == 1:
            a = int((math.atan2(p.center.y, p.center.x) / math.tau + 1) * seg + 0.5)
            b = b + ((a + k) % 2)
        c = cs[b % len(cs)]
        if any(me.vertices[v].co.xy.length < 1e-4 for v in p.vertices) and ((i0 > 0 and p.center.z < h * (i0 + 0.5) / n) or (i1 < n and p.center.z > h * (i1 - 0.5) / n)):
            c = dark            # the inside
        for li in p.loop_indices:
            lay[li].color = (*c, 1)
    if crack:
        for zc in ([h * i0 / n] if i0 > 0 else []) + ([h * i1 / n] if i1 < n else []):
            for v in me.vertices:
                if abs(v.co.z - zc) < 1e-3 and v.co.xy.length > 1e-3:
                    a = round(math.atan2(v.co.y, v.co.x) / math.tau * seg)
                    v.co.z += crack * (1 if a % 2 else -1)
    return moved(smooth(ob, 180), loc, rot)


def tulip(h=0.8, col=RED, lean=0.0, seg=5):
    st = T([(0, 0, 0), (lean * 0.4, 0, h * 0.5), (lean, 0, h)], 0.035, GREEN, seg=4, steps=4)
    cup = L([(0.0, 0), (0.12, 0.03), (0.16, 0.16), (0.11, 0.3), (0.0, 0.26)], col, seg)
    leaf = S(0.2, (lean * 0.2 + 0.1, 0, h * 0.3), LIME, (0.9, 0.25, 1.6), sub=1, rot=(0, 0.5, 0))
    return join([st, moved(cup, (lean, 0, h - 0.05)), leaf])


def flower_ball(r, col, n=14, seed=0, cols=None):
    """A mound of blooms: little balls on a dome."""
    rng = random.Random(seed)
    ps = [S(r, (0, 0, 0), GREEN, (1, 1, 0.7), sub=1)]
    for i in range(n):
        a = rng.uniform(0, math.tau)
        e = rng.uniform(0.15, 1.3)
        c = rng.choice(cols) if cols else col
        ps.append(S(r * 0.3, (math.cos(a) * math.sin(e) * r, math.sin(a) * math.sin(e) * r, math.cos(e) * r * 0.7), c, sub=1))
    return join(ps)


def arrow(L=1.6, col=PALEWOOD, tip=GREY, feather=RED):
    """Points along +Z (tip up at z = L), tail at the origin."""
    return join([C(0.035, L, (0, 0, L / 2), col, seg=5, bv=0), C(0.09, 0.22, (0, 0, L + 0.08), tip, r2=0.005, seg=5, bv=0),
                 B(0.26, 0.03, 0.34, (0, 0, 0.2), feather, bv=0), B(0.03, 0.26, 0.34, (0, 0, 0.2), feather, bv=0)])


def chair(w=0.8, seat=0.75, back=1.6, col=WOOD, cushion=RED):
    ps = [B(w, w, 0.1, (0, 0, seat), col, bv=0.03), B(w * 0.86, w * 0.86, 0.12, (0, 0, seat + 0.1), cushion, bv=0.05)]
    for sx in (-1, 1):
        ps.append(B(0.09, 0.09, seat, (sx * (w / 2 - 0.06), -(w / 2 - 0.06), seat / 2), col, bv=0.02))
        ps.append(B(0.09, 0.09, back, (sx * (w / 2 - 0.06), w / 2 - 0.06, back / 2), col, bv=0.02))
    ps.append(B(w, 0.08, 0.5, (0, w / 2 - 0.06, back - 0.3), col, bv=0.03))
    return join(ps)


def ladder(h=3.0, w=0.7, col=PALEWOOD, rungs=6):
    ps = [B(0.1, 0.08, h, (sx * w / 2, 0, h / 2), col, bv=0.02) for sx in (-1, 1)]
    ps += [B(w, 0.06, 0.07, (0, 0, h * (i + 0.7) / (rungs + 0.4)), col, bv=0.02) for i in range(rungs)]
    return join(ps)


def pinwheel(r=0.5, cols=(HOT, YEL, SKY, LIME)):
    """The wheel only (spins about Y through the origin, faces the front)."""
    ps = []
    for i in range(4):
        a = i * math.pi / 2
        blade = raw([(0, 0, 0), (r, 0, 0), (r * 0.55, 0, r * 0.55)], [(0, 1, 2)], angle=180)
        blade = mod(blade, 'SOLIDIFY', thickness=0.03, offset=0)
        ps.append(moved(P(blade, cols[i % len(cols)]), (0, 0, 0), (0, a, 0)))
    ps.append(S(r * 0.14, (0, -0.04, 0), WHITE, sub=1))
    return join(ps)


def bucket(r=0.3, h=0.5, col=GREY):
    return L([(0, 0), (r * 0.8, 0), (r, h), (r * 0.88, h), (r * 0.72, 0.06), (0, 0.06)], col, 8)


def basket(r=0.7, h=0.6, col=0xb98044):
    ob = L([(0, 0), (r * 0.75, 0), (r, h * 0.6), (r * 1.02, h), (r * 0.9, h), (r * 0.68, 0.1), (0, 0.1)], col, 10)
    stripes(ob, (col, 0x9a6634), 0.2, axis=2)
    hd = P(torus(r * 0.95, 0.06, (0, 0, h), (math.pi / 2, 0, 0), seg=12, ring=4), 0x9a6634)
    return join([ob, hd])


def cone_marker(h=0.9, col=ORANGE):
    return join([banded(h * 0.3, h, (col, WHITE, col, col), 4, 8, r2=0.05), B(h * 0.75, h * 0.75, 0.06, (0, 0, 0.03), col, bv=0.02)])


# ------------------------------------------------------------------ finishing a group
AO_TINT = (0.36, 0.40, 0.62)
AO_LEVELS = 63


def _snapshot(ob):
    me = ob.data
    n = len(me.loops)
    col = np.empty(n * 4, np.float32)
    _kit._col(me).data.foreach_get('color', col)
    return col.reshape(n, 4).copy()


def _to_srgb8(c):
    c = np.clip(c, 0, 1)
    return np.round(np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055) * 255).astype(np.int64)


def _from_srgb8(q):
    c = q / 255.0
    return np.where(c <= 0.04045, c / 12.92, np.power((c + 0.055) / 1.055, 2.4))


def ao_curve(k):
    """What kit.ao() does to a colour for occlusion k (1 = open sky): the game repeats this (seasons.ts)."""
    t = np.array(AO_TINT)
    return (t + (1 - t) * k) * (0.35 + 0.65 * k)


def encode(ob, base, occ=None):
    """
    Paint as two small numbers per vertex instead of four 16-bit ones (which the exporter cannot
    compress and which were half of the file): UV = (r + 256 g, b + 256 * occlusion level), paint in
    8-bit sRGB, occlusion 0..63. Corners of one vertex with the same paint share one occlusion value,
    so vertices stay shared. "Col" keeps the finished colour for Blender's own renders.
    """
    me = ob.data
    n = len(me.loops)
    vi = np.empty(n, np.int64)
    me.loops.foreach_get('vertex_index', vi)
    q = _to_srgb8(base[:, :3])
    k = np.ones(n) if occ is None else occ
    key = ((vi * 256 + q[:, 0]) * 256 + q[:, 1]) * 256 + q[:, 2]
    _, inv = np.unique(key, return_inverse=True)
    sums = np.zeros(inv.max() + 1)
    np.add.at(sums, inv, k)
    lvl = np.round(np.clip(sums / np.bincount(inv), 0, 1)[inv] * AO_LEVELS)
    col = np.ones((n, 4), np.float32)
    col[:, :3] = _from_srgb8(q) * ao_curve((lvl / AO_LEVELS)[:, None])
    _kit._col(me).data.foreach_set('color', col.ravel())
    for uv in list(me.uv_layers):
        me.uv_layers.remove(uv)
    lay = me.uv_layers.new(name='UVMap')
    uv = np.empty((n, 2), np.float32)
    uv[:, 0] = q[:, 0] + 256 * q[:, 1]
    uv[:, 1] = 1 - (q[:, 2] + 256 * lvl)      # the exporter flips V
    lay.data.foreach_set('uv', uv.ravel())
    return ob


def occlusion(obs, **kw):
    """Bake occlusion for these objects together; returns k per corner for each (1 = open)."""
    bases = [_snapshot(o) for o in obs]
    for o in obs:
        fill(o, (1, 1, 1))
    ao(obs, tint=AO_TINT, **kw)
    out = []
    for o, b in zip(obs, bases):
        f = np.clip(_snapshot(o)[:, 0].astype(np.float64), 0.126, 1.0)
        # red channel: f = (0.36 + 0.64 k) (0.35 + 0.65 k)
        a_, b_, c_ = 0.64 * 0.65, 0.36 * 0.65 + 0.64 * 0.35, 0.36 * 0.35
        out.append((-b_ + np.sqrt(b_ * b_ - 4 * a_ * (c_ - f))) / (2 * a_))
    return bases, out


def pivot(ob, p):
    """Move the object's origin to p (world), keeping the mesh where it is."""
    apply(ob)
    ob.data.transform(Matrix.Translation(-Vector(p)))
    ob.location = p
    return ob


class Mover:
    """A child node that the game animates. parts: painted objects (plain and/or glow). pivot: its origin."""

    def __init__(self, name, parts, at, anim, shade=True, **props):
        self.name, self.parts, self.at, self.anim, self.shade, self.props = name, parts if isinstance(parts, (list, tuple)) else [parts], at, anim, shade, props


_done = []


def group(name, solid, glows=(), movers=(), snow_kw=None, ao_kw=None, edge=1.5, scale=1.0):
    """
    Finish one decoration. solid: painted parts (they become the body). glows: light parts.
    snow_kw: None = no snow (summer), or arguments for kit.snow(). scale: blow the whole thing up
    (the camera is 30 m away and Santa is 3.8 m tall). Returns the node.
    """
    if scale != 1.0:
        for o in list(solid) + list(glows) + [q for m in movers for q in m.parts]:
            if o is not None:
                apply(o)
                o.scale = (scale,) * 3
                apply(o)
        for m in movers:
            m.at = tuple(c * scale for c in m.at)
    body = join([o for o in solid if o is not None], name)
    densify(body, edge)
    cap = None
    if snow_kw is not None:
        kw = dict(thick=0.13, voxel=0.085, slope=0.5, relax=5, tris=200, lump=0.02, clear=1.0, seed=len(_done))
        kw.update(snow_kw)
        cap = snow([body], **kw)
    kids = []
    for m in movers:
        plain = [o for o in m.parts if not o.data.materials[0].name.startswith(('T_glow', 'T_bulb'))]
        lights = [o for o in m.parts if o not in plain]
        pl = join(plain, 'mv') if plain else None
        if pl:
            densify(pl, edge)
        kids.append((m, pl, lights))
    lit = [body] + [pl for m, pl, _ in kids if pl and m.shade]
    kw = dict(distance=1.3, samples=24, strength=0.8)
    kw.update(ao_kw or {})
    if cap:
        cap.hide_render = True      # the snow must not darken what shows at its ragged edge
    bases, occ = occlusion(lit, **kw)
    for o, b, k in zip(lit, bases, occ):
        encode(o, b, k)
    if cap:
        cap.hide_render = False
        bases, occ = occlusion([cap], distance=0.6, samples=16, strength=0.6)
        encode(cap, bases[0], occ[0])
    flat = [o for o in glows if o is not None] + [o for m, pl, li in kids for o in li] + [pl for m, pl, _ in kids if pl and not m.shade]
    for o in flat:
        encode(o, _snapshot(o))
    main = join([body, cap] + [o for o in glows if o is not None], name)
    for m, pl, lights in kids:
        k = join(([pl] if pl else []) + lights, f'{name}_{m.name}')
        pivot(k, m.at)
        k.parent = main
        k['anim'] = m.anim
        for a, b in m.props.items():
            k[a] = b
    _done.append(main)
    for o in [main] + list(main.children):
        o.hide_render = True
    return main


CELL = 8.0


def pack(month, groups):
    """
    One mesh per month keeps the file small (every mesh costs over a kilobyte of bookkeeping). The groups
    stand on a grid of cells around the origin, each moving child in a cell of its own with its pivot at
    the cell centre; `meta` says what is where and seasons.ts cuts the grid apart again.
    (Around the origin, because the exporter keeps about 11 bits of every position: 150 m away that is 12 cm.)
    """
    import json
    n = sum(1 + len(g.children) for g in groups)
    cols = max(1, math.ceil(math.sqrt(n)))
    rows = math.ceil(n / cols)
    meta = {'cell': CELL, 'cols': cols, 'rows': rows, 'groups': []}
    objs = []
    c = 0

    def place(o, c):
        bpy.context.view_layer.update()
        for v in o.data.vertices:
            w = o.matrix_world @ v.co
            if max(abs(w.x), abs(w.y)) > CELL / 2 - 0.1:
                print(f'NOTE !!! {o.name} sticks {max(abs(w.x), abs(w.y)):.2f} m out of its cell')
                break
        o.location = ((c % cols - (cols - 1) / 2) * CELL, (c // cols - (rows - 1) / 2) * CELL, 0)
        objs.append(o)

    for g in groups:
        kids = list(g.children)
        gm = {'n': g.name, 'c': c, 'm': []}
        meta['groups'].append(gm)
        for k in kids:
            k.parent = None
        g.location = (0, 0, 0)
        place(g, c)
        c += 1
        for k in kids:
            at = k.location.copy()
            m = {'c': c, 'at': [round(at.x, 3), round(at.z, 3), round(-at.y, 3)]}   # the game's axes: y up, front +z
            for key in k.keys():
                if not key.startswith('_'):
                    v = k[key]
                    m[key] = round(v, 4) if isinstance(v, float) else v
            gm['m'].append(m)
            k.location = (0, 0, 0)
            place(k, c)
            c += 1
    one = join(objs, month)
    one['meta'] = json.dumps(meta, separators=(',', ':'))
    return one


def export_lean(name, obs):
    """Like kit.export, but without normals (the game works them out) and without anything a prop does not need."""
    os.makedirs(_kit.OUT, exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.hide_render = False
        o.select_set(True)
    path = os.path.join(_kit.OUT, name + '.glb')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
        export_vertex_color='NONE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=False,
        export_normals=False, export_texcoords=True, export_materials='EXPORT',
        export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression',
        export_animations=False, export_skins=False, export_extras=True, export_cameras=False, export_lights=False,
    )
    print(f'MODEL {name}: {sum(tri_count(o) for o in obs)} tris, {len(obs)} meshes, '
          f'{sum(max(1, len(o.data.materials)) for o in obs)} primitives, {os.path.getsize(path) / 1024:.0f} KB')
    return path


def finish(file, months, only=None, res=400, view=(-18, 30)):
    """
    months: {'jan': [groups], ...}. A sheet with a close-up of every group
    (shots/art/<file>[_<month>].png), then export (unless only a part was built).
    """
    groups = [g for m in months.values() for g in m]
    for m, gs in months.items():
        for o in gs:
            t = sum(tri_count(k) for k in [o] + list(o.children))
            bpy.context.view_layer.update()
            pts = [k.matrix_world @ v.co for k in [o] + list(o.children) for v in k.data.vertices]
            rad = max(math.hypot(q.x, q.y) for q in pts)
            print(f'NOTE {o.name}: {t} tris, {len(o.data.materials)} materials, {len(o.children)} movers, radius {rad:.2f}, height {max(q.z for q in pts):.2f}')
        print(f'NOTE {m}: {sum(tri_count(k) for o in gs for k in [o] + list(o.children))} tris in {len(gs)} groups')
    tiles = []
    for o in groups:
        for k in [o] + list(o.children):
            k.hide_render = False
        preview('_' + o.name, [o], views=(view,), res=res, samples=32)
        f = os.path.join(_kit.SHOTS, '_' + o.name + '.png')
        im = bpy.data.images.load(f)
        px = np.empty(res * res * 4, np.float32)
        im.pixels.foreach_get(px)
        tiles.append(px.reshape(res, res, 4))
        bpy.data.images.remove(im)
        os.remove(f)
        for k in [o] + list(o.children):
            k.hide_render = True
    if tiles:
        cols = min(len(tiles), 4)
        rows = math.ceil(len(tiles) / cols)
        sheet_ = np.zeros((rows * res, cols * res, 4), np.float32)
        for i, t in enumerate(tiles):
            r, c = rows - 1 - i // cols, i % cols
            sheet_[r * res:(r + 1) * res, c * res:(c + 1) * res] = t
        im = bpy.data.images.new('sheet', cols * res, rows * res)
        im.pixels.foreach_set(sheet_.ravel())
        im.filepath_raw = os.path.join(_kit.SHOTS, file + (('_' + only) if only else '') + '.png')
        im.file_format = 'PNG'
        im.save()
        print('PREVIEW shots/art/' + os.path.basename(im.filepath_raw))
    if not only:
        export_lean(file, [pack(m, gs) for m, gs in months.items()])
    else:
        print('NOTE partial build: nothing exported')


def wanted():
    """Month names given on the command line (after --), or None for everything."""
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    return a or None
