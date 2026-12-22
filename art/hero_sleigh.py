"""
The sleigh: an old lacquered, tuned thing. The player looks at its BACK all night, so the tail is
where the money went: flared tail board with a gold star and crest, fairy lights along the rim,
red tail lights, twin brass exhausts, a novelty plate, stickers, fuzzy dice, and a sack so full
the gifts are spilling out of it.

    node tools/art.mjs hero_sleigh           full build -> public/models/hero_sleigh.glb
    node tools/art.mjs hero_sleigh draft     512 px atlas
    node tools/art.mjs hero_sleigh shape     no bake: flat colour, only the previews (fast look)

Nodes: rig (bones root, lanternL, lanternR, sack, sackTop, dice), hull (M_sleigh: baked lacquer
with clear coat: shell, floor, bench and seat), gold (T_gold), lamps (T_glow3), bulbs (T_bulb),
cloth (T_felt: sack, dice, teddy), toys (T_plain: gifts, cane, dots).
Positions are in GAME space (x = left, y up, z front) and go through P(). Front of the sleigh is +Z.
"""
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

from kit import *
from hero import *
from hero import _catmull

A = args()
DRAFT = 'draft' in A
SHAPE = 'shape' in A
SIZE = 512 if DRAFT else 1024
reset()
rng = random.Random(2412)

HW, FLOOR, SEAT_Z, SACK_Z = 0.64, 0.42, -0.1, -0.86
YB = 0.37
BONES = [
    ('root', None, (0, 0, 0)), ('lanternL', 'root', (0.76, 1.52, 1.34)), ('lanternR', 'root', (-0.76, 1.52, 1.34)),
    ('sack', 'root', (0, 0.75, SACK_Z)), ('sackTop', 'sack', (0, 1.45, SACK_Z - 0.03)), ('dice', 'root', (-0.44, 1.6, -1.5)),
]
RED, RED_LO, RED_IN = 0xb01022, 0x6e0a18, 0x5e0914
GOLD = 0xf2b441

LAC = hmat('lacquer', rough=0.34, bump=0.0, mottle=0.05, mottle_scale=3)
ENAMEL = hmat('enamel', rough=0.4)
WOODM = hmat('wood', rough=0.6, bump=0.0012, scale=40, detail=3, stretch=(1, 0.06, 1), mottle=0.15, mottle_scale=5)
VINYL = hmat('vinyl', rough=0.42, bump=0.0005, scale=300, detail=2, mottle=0.06, mottle_scale=8)
GOLDM = hmat('goldleaf', rough=0.3, metal=1.0)


def gtube(points, radius, **kw):
    return tube([P(*p) for p in points], radius, **kw)


# ------------------------------------------------------------------ the shape of the tub
E = 0.4                                                       # corner roundness of the plan outline
z_back = curve1([(0.3, -1.12), (0.37, -1.14), (0.62, -1.2), (1.0, -1.28), (1.38, -1.42), (1.6, -1.5), (1.72, -1.515), (1.82, -1.47)])
z_front = curve1([(0.3, 0.86), (0.37, 0.92), (0.46, 1.04), (0.66, 1.29), (0.95, 1.43), (1.17, 1.41), (1.27, 1.3), (1.34, 1.2)])
top_side = curve1([(-1.3, 1.66), (-1.1, 1.52), (-0.8, 1.2), (-0.35, 0.96), (0.15, 0.88), (0.6, 0.92), (0.95, 1.05), (1.1, 1.18), (1.3, 1.26)])


def spread(u):
    """Column 0..1 -> outline angle; more columns on the flat tail and sides than a plain angle gives."""
    a = u * math.tau
    return a - 0.42 * np.sin(4 * a) / 4


def rim_y(a):
    a = np.asarray(a, np.float64)
    sa, ca = np.sin(a), np.cos(a)
    sx = np.sign(sa) * np.abs(sa) ** E
    sz = np.sign(ca) * np.abs(ca) ** E
    return top_side(1.3 * sz) + 0.11 * np.exp(-(HW * sx / 0.3) ** 2) * sstep(-0.85, -0.985, sz)


def hull(a, v, off=0.0, inner=False):
    """Game-space points of the tub. a: outline angle (0 = front centre, pi = tail centre), v: 0 bottom .. 1 rim."""
    a = np.asarray(a, np.float64)
    v = np.asarray(v, np.float64)
    sa, ca = np.sin(a), np.cos(a)
    sx = np.sign(sa) * np.abs(sa) ** E
    sz = np.sign(ca) * np.abs(ca) ** E
    ytop = rim_y(a)
    y0 = FLOOR if inner else YB
    y = y0 + (ytop - y0) * v
    zb, zf = z_back(y), z_front(y)
    zc, L = (zf + zb) / 2, (zf - zb) / 2
    inset = -0.045 if inner else 0.0
    bulge = 0.05 * np.sin(np.pi * np.clip((y - YB) / 0.8, 0, 1)) * np.abs(sx) ** 2
    x = (HW + off + inset + bulge) * sx
    z = zc + (L + off + inset) * sz
    return np.stack([x, y, z], -1)


def spot(face, u, y):
    """(a, v) of a place given in metres: face 'T' = tail board (u = game x), 'L' / 'R' = a flank (u = game z)."""
    if face == 'T':
        k = min(1.0, abs(u) / HW) ** (1 / E)
        a = math.pi - math.copysign(math.asin(k), u)
    else:
        zb, zf = float(z_back(y)), float(z_front(y))
        sz = max(-1.0, min(1.0, (u - (zf + zb) / 2) / ((zf - zb) / 2)))
        a = (1 if face == 'L' else -1) * math.acos(math.copysign(abs(sz) ** (1 / E), sz))
    return a, (y - YB) / (float(rim_y(a)) - YB)


def at(face, u, y, off=0.0):
    a, v = spot(face, u, y)
    return hull1(a, v, off)


def hull1(a, v, off=0.0):
    p = hull(a, v, off)
    return (float(p[0]), float(p[1]), float(p[2]))


def frame(face, u, y, off=0.0):
    """Blender-space spot on the tub: (location, euler) so a flat thing lies on it, its top toward the rim."""
    e = 2e-3
    p = Vector(P(*at(face, u, y, off)))
    up = (Vector(P(*at(face, u, y + e, off))) - p).normalized()
    du = (Vector(P(*at(face, u + e, y, off))) - p).normalized()
    n = du.cross(up).normalized()
    c = Vector(P(0, y, 0.1))
    if n.dot(p - c) < 0:
        n = -n
    x = up.cross(n).normalized()
    up = n.cross(x).normalized()
    m = Matrix((x, up, n)).transposed()
    return p, m.to_euler()


def shell(cols, rows, name, split=False):
    us = np.arange(cols) / cols
    a = spread(us)
    vs = np.linspace(0, 1, rows)
    AA, VV = np.meshgrid(a, vs)
    out = hull(AA, VV)
    # belly pan: the outline pulled in under the floor
    base = out[0]
    cx = np.array([0, YB - 0.05, float(base[:, 2].mean())])
    pan = [cx + (base - cx) * k + np.array([0, dy, 0]) for k, dy in ((0.02, 0.0), (0.55, 0.0), (0.93, 0.012))]
    outer = surface(np.array([[P(*q) for q in row] for row in list(out)]), name + '_out', closed=True, caps=False)
    under = surface(np.array([[P(*q) for q in row] for row in pan + [out[0]]]), name + '_pan', closed=True, caps=False)
    inn = hull(AA, VV, inner=True)
    fl = inn[0]
    fc = np.array([0, FLOOR, float(fl[:, 2].mean())])
    floor = [fc + (fl - fc) * k for k in (0.02, 0.6)]
    inner = surface(np.array([[P(*q) for q in row] for row in floor + list(inn)]), name + '_in', closed=True, caps=False, flip=True)
    if split:
        return [fix_normals(o) for o in (outer, under, inner)]
    return fix_normals(join([outer, under, inner], name))


def hull_paint(co, no):
    g = np.stack(game(co), -1)
    y = g[:, 1]
    inside = (no * (co - np.array(P(0, 1.0, 0.0)))).sum(1) < 0
    c = cmix(RED_LO, RED, sstep(0.3, 1.05, y))
    c = cmix(c, RED_IN, inside.astype(float) * 0.85)
    floor = inside & (y < FLOOR + 0.004)
    plank = 0.5 + 0.5 * np.sign(np.sin(g[:, 0] * math.pi / 0.125))
    wood = cmix(0x4a2a18, 0x5e3a22, plank) * (0.8 + 0.25 * fbm(co * np.array([1, 0.15, 1]), 9, 3, 4))[:, None]
    c = np.where(floor[:, None], wood, c)
    # road grime under the belly, a breath of snow dust low on the flanks
    c = cmix(c, 0x2a1a1c, 0.5 * sstep(0.42, 0.3, y) * (~inside))
    return c


# ------------------------------------------------------------------ decals: only on the high model, baked in
def strip(face, u0, u1, y0, y1, off=0.004, nu=12, ny=4, name='strip'):
    """A flat patch lying on the tub, given in metres."""
    rows = [[P(*at(face, u, y, off)) for u in np.linspace(u0, u1, nu)] for y in np.linspace(y0, y1, ny)]
    return surface(np.array(rows), name, closed=False, caps=False)


def line_on(face, pts, r, off=0.003, steps=60, name='line', closed=False):
    """A thin raised line through (u, y) points on a face of the tub."""
    q = loop_smooth([Vector((a, b, 0)) for a, b in pts], steps) if closed else _catmull([Vector((a, b, 0)) for a, b in pts], steps)
    return tube([P(*at(face, k.x, k.y, off)) for k in q], r, seg=6, steps=steps, name=name, closed=closed)


def label(s, face, u, y, size, color, off=0.006, depth=0.004):
    p, e = frame(face, u, y, off)
    t = text(s, size=size, depth=depth, loc=p, rot=e, bevel=0.0006, res=2)
    return dress(t, ENAMEL, color)


def sticker(face, u, y, w, h, color, lines, ink=0x1a1410, off=0.003, round_=False):
    """A paper sticker w x h metres centred on (u, y), with lines of text [(text, size, dy), ...]."""
    out = []
    if round_:
        cen = Vector(P(*at(face, u, y, off)))
        vs = [cen] + [Vector(P(*at(face, u + w / 2 * math.cos(t), y + h / 2 * math.sin(t), off))) for t in np.linspace(0, math.tau, 28, endpoint=False)]
        fs = [(0, 1 + i, 1 + (i + 1) % 28) for i in range(28)]
        out.append(dress(raw(vs, fs, 'sticker', angle=180), ENAMEL, color))
    else:
        out.append(dress(strip(face, u - w / 2, u + w / 2, y - h / 2, y + h / 2, off, 10, 4, 'sticker'), ENAMEL, color))
    for txt, size, dy in lines:
        out.append(label(txt, face, u, y + dy, size, ink, off + 0.0025))
    return out


def build_hull():
    hi = shell(360, 90, 'hull_hi')
    dress(hi, LAC, hull_paint)
    low = shell(76, 11, 'hull', split=True)
    highs = [hi]
    # gold pinstripes: two under the rim all the way round, a belt line low on the flanks
    for vv, r in ((0.93, 0.006), (0.905, 0.003), (0.16, 0.005)):
        ring = tube([P(*hull1(spread(i / 200), vv, 0.002)) for i in range(200)], r, seg=6, closed=True, name='pin')
        highs.append(dress(ring, GOLDM, GOLD))
    # hot-rod scallops in gold leaf, licking back from the nose along both flanks
    for s in (1, -1):
        for k, (v0, ln, w) in enumerate(((0.74, 1.25, 0.05), (0.56, 1.0, 0.045), (0.38, 0.75, 0.04))):
            pts = []
            for i in range(26):
                u = i / 25
                pts.append(P(*hull1(s * (0.2 + ln * u), v0 + 0.07 * math.sin(u * 5.2 + k) * (1 - u) - 0.05 * u, 0.002)))
            spec = dict(points=pts, radius=lambda u, w=w: w * (math.sin(math.pi * min(1, u * 1.6 + 0.12)) ** 0.7) * (1 - u) ** 0.6 + 0.002,
                        flat=0.07, up=tuple(Vector(P(s, 0, 0))), seg=10, steps=50)
            highs.append(dress(strands([spec], 'scallop'), GOLDM, GOLD))
    # carved scrolls on the rear flanks
    for face in ('L', 'R'):
        for (zc, yc, R, turns, d) in ((-0.55, 0.78, 0.2, 1.4, 1), (-0.98, 1.05, 0.14, 1.25, -1), (0.2, 0.62, 0.12, 1.2, -1)):
            pts = []
            for i in range(40):
                k = i / 39
                t = d * k * turns * math.tau + 0.6
                rr = R * (1 - 0.86 * k ** 0.85)
                pts.append((zc + rr * math.cos(t), yc + rr * math.sin(t)))
            highs.append(dress(line_on(face, pts, 0.008, 0.002, 90, 'scroll'), GOLDM, GOLD))
    # the tail board: a gold frame round the panel where the star sits
    fr = [(-0.42, 0.78), (0, 0.76), (0.42, 0.78), (0.49, 0.87), (0.5, 1.18), (0.49, 1.47), (0.42, 1.55), (0, 1.58), (-0.42, 1.55), (-0.49, 1.47), (-0.5, 1.18), (-0.49, 0.87)]
    highs.append(dress(line_on('T', fr, 0.008, 0.002, 140, 'frame', closed=True), GOLDM, GOLD))
    # novelty plate, with its screws
    highs += sticker('T', 0, 0.62, 0.42, 0.125, 0xf1ead8, [('HO HO 1', 0.082, -0.014), ('NORTH POLE', 0.018, 0.046)], ink=0x1c2440, off=0.006)
    for sx_ in (-1, 1):
        p, e = frame('T', sx_ * 0.185, 0.62, 0.009)
        highs.append(dress(cyl(0.007, 0.004, p, e, seg=10, bevel=0), GOLDM, GOLD))
    # stickers: he has been driving this thing for a while
    highs += sticker('T', 0.36, 0.56, 0.2, 0.085, 0xf7f3e6, [('MY OTHER RIDE', 0.019, 0.017), ('IS A CHIMNEY', 0.019, -0.017)], ink=0xb01022)
    highs += sticker('T', -0.37, 0.6, 0.15, 0.15, 0xf6c21c, [('ELF', 0.04, 0.032), ('ON', 0.028, -0.006), ('BOARD', 0.028, -0.04)], round_=True)
    highs += sticker('T', -0.3, 0.47, 0.17, 0.06, 0x1f5a41, [('9 RP', 0.04, 0)], ink=0xf2e6c0)
    highs += sticker('T', 0.4, 1.36, 0.13, 0.13, 0x2a5fb0, [('I BRAKE', 0.02, 0.028), ('FOR', 0.02, 0.0), ('COOKIES', 0.02, -0.03)], ink=0xffffff, round_=True)
    highs += sticker('L', -0.75, 0.62, 0.3, 0.085, 0x16181e, [('NAUGHTY LIST', 0.03, 0.016), ('ENFORCEMENT', 0.024, -0.02)], ink=0xf2b441)
    highs += sticker('R', -0.75, 0.62, 0.3, 0.085, 0x16181e, [('NAUGHTY LIST', 0.03, 0.016), ('ENFORCEMENT', 0.024, -0.02)], ink=0xf2b441)
    highs += sticker('L', 0.55, 0.68, 0.2, 0.2, 0xf7f3e6, [('24', 0.11, 0)], ink=0x16181e, round_=True)
    highs += sticker('R', 0.55, 0.68, 0.2, 0.2, 0xf7f3e6, [('24', 0.11, 0)], ink=0x16181e, round_=True)
    # scratches and scuffs: pale hairlines, mostly low and at the back
    sc = []
    for i in range(46):
        a0 = rng.uniform(0, math.tau)
        v0 = rng.uniform(0.04, 0.8) ** 1.5
        ln = rng.uniform(0.03, 0.14)
        dr = rng.uniform(-0.5, 0.5)
        av = [(a0 + ln * k * math.cos(dr) + 0.01 * rng.uniform(-1, 1), v0 + ln * k * math.sin(dr) * 0.6) for k in (0, 0.35, 0.7, 1)]
        q = _catmull([Vector((a, b, 0)) for a, b in av], 8)
        sc.append(tube([P(*hull1(k.x, k.y, 0.0006)) for k in q], 0.0011, seg=5, steps=8, name='scratch'))
    highs.append(dress(join(sc, 'scratches'), ENAMEL, 0xe8b9a8))
    return low, highs


def build_bench():
    """The bench box (lacquer) and the tufted seat: deep green vinyl, three pillows, gold buttons."""
    inner = HW * 2 - 0.1
    boxh = box(inner, 0.6, 0.24, P(0, 0.54, SEAT_Z - 0.01), bevel=0.012, seg=2, name='benchbox')
    dress(boxh, LAC, RED_IN)

    def pillow(co, no):
        g = np.stack(game(co), -1)
        up = np.clip(no[:, 2], 0, 1)
        return 0.02 * np.cos(g[:, 0] * 7.6) * up - 0.012 * np.exp(-((np.abs(np.cos(g[:, 0] * 3.8)) - 0) / 0.12) ** 2) * up * 0 + 0.004 * fbm(co, 7, 2, 2)

    seat = box(inner - 0.03, 0.6, 0.17, P(0, 0.69, SEAT_Z), bevel=0.06, seg=4, name='seat')
    seat = sculpt(mod(seat, 'SUBSURF', levels=3), pillow)

    def backp(co, no):
        g = np.stack(game(co), -1)
        f = np.clip(-no[:, 1], 0, 1)
        dimple = sum(np.exp(-(((g[:, 0] - bx) / 0.05) ** 2 + ((g[:, 1] - by) / 0.05) ** 2)) for bx in (-0.4, 0, 0.4) for by in (0.92, 1.2))
        return (0.02 * np.cos(g[:, 0] * 7.6) * np.cos((g[:, 1] - 1.06) * 4) - 0.022 * dimple) * f + 0.004 * fbm(co, 7, 2, 5)

    back = box(inner - 0.03, 0.15, 0.62, P(0, 1.06, SEAT_Z - 0.34), rot=(0.14, 0, 0), bevel=0.06, seg=4, name='seatback')
    back = sculpt(mod(apply(back), 'SUBSURF', levels=3), backp)
    green = lambda co, no: cmix(0x12382a, 0x25614a, sstep(-0.5, 0.8, no[:, 2] - no[:, 1] * 0.5 + 0.5 * fbm(co, 5, 2, 9)))
    dress(seat, VINYL, green)
    dress(back, VINYL, green)
    btn = []
    for bx in (-0.4, 0, 0.4):
        for by in (0.92, 1.2):
            btn.append(ball(0.02, P(bx, by, SEAT_Z - 0.262 - (by - 1.06) * 0.14), scale=(1, 0.5, 1), sub=2))
    btn = dress(join(btn, 'buttons'), GOLDM, GOLD)
    highs = [boxh, seat, back, btn]
    low = low_of([boxh, seat, back], 0.012, 460, 1, 'bench')
    return low, highs


# ------------------------------------------------------------------ gold: real geometry, it has to catch the light
def build_gold():
    g = []
    # the rolled rim, all the way round
    rim = [P(*hull1(spread(i / 84), 1.0, -0.022)) for i in range(84)]
    g.append(tube(rim, 0.031, seg=6, closed=True, name='rim'))
    # runners: one long curl each, with a scroll at the nose and a kick at the tail
    RUN = [(-1.5, 0.4), (-1.63, 0.33), (-1.66, 0.2), (-1.56, 0.075), (-1.25, 0.035), (-0.4, 0.035), (0.5, 0.035), (1.0, 0.05), (1.36, 0.2),
           (1.57, 0.5), (1.58, 0.82), (1.42, 1.02), (1.22, 1.0), (1.14, 0.86), (1.22, 0.76), (1.32, 0.8)]
    RX = 0.62
    for s in (-1, 1):
        g.append(gtube([(s * RX, y, z) for z, y in RUN], lambda u: (0.026, 0.042) if u < 0.82 else (0.026 * (1 - (u - 0.82) / 0.18 * 0.5), 0.042 * (1 - (u - 0.82) / 0.18 * 0.5)),
                       seg=6, steps=44, name='runner'))
        for z in (-0.95, -0.1, 0.72):
            g.append(gtube([(s * RX, 0.05, z - 0.13), (s * RX, 0.21, z + 0.05), (s * (HW - 0.03), 0.39, z)], 0.022, seg=5, steps=6, name='strut'))
            g.append(gtube([(s * RX, 0.05, z + 0.13), (s * RX, 0.21, z - 0.05), (s * (HW - 0.03), 0.39, z)], 0.018, seg=5, steps=6, name='strut'))
        g.append(uvball(0.05, P(s * RX, 0.415, -1.49), u=8, v=6))
    for z in (-0.95, 0.72):
        g.append(gtube([(-RX, 0.2, z), (RX, 0.2, z)], 0.018, seg=5, steps=2, name='tie'))
    # the star on the tail board, in a ring
    p, e = frame('T', 0, 1.2, 0.012)
    star = [(math.cos(i / 10 * math.tau + math.pi / 2) * (0.1 if i % 2 else 0.235), math.sin(i / 10 * math.tau + math.pi / 2) * (0.1 if i % 2 else 0.235)) for i in range(10)]
    st = slab(star, 0.035, bevel=0.012, seg=1, name='star')
    st.rotation_euler = (-math.pi / 2, 0, 0)                 # slab faces the front; lay it in XY like text
    apply(st)
    st.location, st.rotation_euler = p, e
    g.append(apply(st))
    ringo = torus(0.315, 0.014, p, e, seg=28, ring=5)
    g.append(ringo)
    # crest finials on the tail corners and the peak
    top = hull1(math.pi, 1.0)
    g.append(uvball(0.058, P(0, top[1] + 0.065, top[2] + 0.01), scale=(1, 1, 1.2), u=8, v=6))
    for s in (-1, 1):
        c = hull1(math.pi + s * 0.62, 1.0)
        g.append(uvball(0.06, P(c[0], c[1] + 0.05, c[2]), u=8, v=6))
        g.append(lathe([(0.0, 0.0), (0.03, 0.01), (0.012, 0.05), (0.022, 0.08), (0.0, 0.13)], seg=6, loc=P(c[0], c[1] + 0.09, c[2])))
    # rear bumper bar under the plate, on two brackets
    by = 0.44
    bz = float(z_back(by)) - 0.1
    g.append(gtube([(-0.5, by, bz + 0.07), (-0.42, by, bz), (0, by, bz - 0.015), (0.42, by, bz), (0.5, by, bz + 0.07)], 0.026, seg=6, steps=14, name='bumper'))
    for s in (-1, 1):
        g.append(gtube([(s * 0.3, by, bz), (s * 0.3, by + 0.01, bz + 0.12)], 0.014, seg=5, steps=2, name='bracket'))
    # twin exhausts each side, tucked under the flanks, flared tips
    for s in (-1, 1):
        for k, (dx, dy) in enumerate(((0.0, 0.0), (0.085, 0.035))):
            x, y = s * (0.36 + dx), 0.3 + dy
            g.append(gtube([(x, y + 0.03, -0.6), (x, y + 0.01, -1.1), (x, y, -1.47)], 0.03, seg=7, steps=8, caps=False, name='pipe'))
            tip = lathe([(0.03, 0.0), (0.034, 0.05), (0.046, 0.11), (0.044, 0.115), (0.036, 0.1), (0.0, 0.03)], seg=8, loc=P(x, y, -1.46), rot=(math.pi / 2, 0, 0))
            g.append(tip)
    # tail light bezels
    for s in (-1, 1):
        p, e = frame('T', s * 0.575, 1.22, 0.0)
        g.append(lathe([(0.09, 0.0), (0.098, 0.012), (0.085, 0.032), (0.072, 0.034)], seg=10, loc=p, rot=e))
    # lantern hooks
    for s in (-1, 1):
        g.append(gtube([(s * (HW + 0.0), 1.0, 1.3), (s * 0.7, 1.3, 1.37), (s * 0.74, 1.56, 1.4), (s * 0.76, 1.62, 1.36), (s * 0.76, 1.54, 1.34)], 0.017, seg=6, steps=14, name='hook'))
    # the bench rail
    g.append(gtube([(-HW + 0.08, 1.385, SEAT_Z - 0.39), (HW - 0.08, 1.385, SEAT_Z - 0.39)], 0.028, seg=6, steps=2, name='rail'))
    gold = join(g, 'gold')
    paint(gold, mat('T_gold'), GOLD)
    weights(gold, 'root')
    return gold


def build_lantern(s):
    """One brass lantern hanging from its hook: (gold part, glass)."""
    hx, z = s * 0.76, 1.34
    g = [
        torus(0.024, 0.006, P(hx, 1.5, z), rot=(0, math.pi / 2, 0), seg=8, ring=4),
        lathe([(0.0, 0.075), (0.012, 0.075), (0.03, 0.065), (0.07, 0.03), (0.085, 0.006), (0.012, 0.0)][::-1], seg=10, loc=P(hx, 1.39, z)),
        lathe([(0.02, 0.0), (0.078, 0.004), (0.082, 0.022), (0.06, 0.034)], seg=10, loc=P(hx, 1.178, z)),
        gtube([(hx, 1.46, z), (hx, 1.485, z)], 0.008, seg=5, steps=2),
    ]
    for i in range(4):
        a = i / 4 * math.tau + math.pi / 4
        g.append(gtube([(hx + math.cos(a) * 0.071, 1.21, z + math.sin(a) * 0.071), (hx + math.cos(a) * 0.071, 1.392, z + math.sin(a) * 0.071)], 0.006, seg=4, steps=2))
    gold = join(g, 'lantern')
    paint(gold, mat('T_gold'), GOLD)
    weights(gold, 'lanternL' if s > 0 else 'lanternR')
    glass = lathe([(0.0, 0.0), (0.058, 0.0), (0.066, 0.06), (0.066, 0.12), (0.058, 0.18), (0.0, 0.18)], seg=10, loc=P(hx, 1.21, z))
    paint(glass, mat('T_glow3'), 0xffc46b)
    weights(glass, 'lanternL' if s > 0 else 'lanternR')
    return gold, glass


def build_lamps():
    out = []
    for s in (-1, 1):
        p, e = frame('T', s * 0.575, 1.22, 0.012)
        lens = lathe([(0.0, 0.085), (0.036, 0.075), (0.064, 0.048), (0.076, 0.0)][::-1], seg=10, loc=p, rot=e)
        paint(lens, mat('T_glow3'), 0xff2414)
        weights(lens, 'root')
        out.append(lens)
        for k, (dx, dy) in enumerate(((0.0, 0.0), (0.085, 0.035))):
            x, y = s * (0.36 + dx), 0.3 + dy
            ember = cyl(0.03, 0.004, P(x, y, -1.5), rot=(math.pi / 2, 0, 0), seg=8, bevel=0)
            paint(ember, mat('T_glow3'), 0xff7a1e)
            weights(ember, 'root')
            out.append(ember)
    return out


def build_bulbs():
    """Fairy lights along the tail rim and down both rear flanks."""
    cols = (0xff3b30, 0xffc233, 0x39d98a, 0x3aa0ff, 0xff5fb3)
    bs = []
    n = 23
    for i in range(n):
        a = math.pi + (i - (n - 1) / 2) * 0.118
        p = hull1(a, 1.0, 0.012)
        b = uvball(0.03, P(p[0], p[1] + 0.05 + 0.01 * math.sin(i * 1.7), p[2]), scale=(1, 1, 1.25), u=6, v=4)
        paint(b, mat('T_bulb'), cols[i % len(cols)])
        bs.append(b)
    bulbs = join(bs, 'bulbs')
    weights(bulbs, 'root')
    return bulbs


# ------------------------------------------------------------------ the sack and what is in it
def build_sack():
    """A velvet sack so full it has given up: lumps of gifts pushing through the cloth, the mouth wide open."""
    prof = [(0.05, 0.46), (0.4, 0.5), (0.55, 0.68), (0.6, 0.95), (0.57, 1.22), (0.47, 1.46), (0.37, 1.6), (0.36, 1.68), (0.43, 1.75), (0.4, 1.77), (0.3, 1.66)]
    sk = lathe(prof, seg=40, smooth_profile=44, angle=180)

    def shape(co, no):
        y = co[:, 2]
        out = co.copy()
        out[:, 1] *= 0.7 + 0.18 * sstep(1.2, 1.6, y)                 # shallower front to back
        return out - co

    sculpt(sk, shape)
    sk.location = P(0, 0, SACK_Z)
    apply(sk)

    def lumps(co, no):
        g = np.stack(game(co), -1)
        y = g[:, 1]
        body = sstep(0.5, 0.75, y) * sstep(1.62, 1.4, y)
        boxes = 0.05 * np.clip(fbm(co, 3.2, 2, 3), -0.3, 1) + 0.03 * np.abs(np.sin(co[:, 0] * 9 + 2 * fbm(co, 2, 2, 5))) * 0.6
        folds = 0.014 * np.sin(np.arctan2(g[:, 0], g[:, 2] - SACK_Z) * 13 + 3 * fbm(co, 2, 2, 8)) * sstep(1.3, 1.6, y)
        lean = np.zeros_like(co)
        lean[:, 1] = 0.08 * sstep(1.0, 1.7, y)                       # leans back on the tail board
        return no * (boxes * body + folds)[:, None] + lean

    sculpt(sk, lumps)
    co = vco(sk)
    gy = co[:, 2]
    lim = z_back(np.clip(gy, 0.4, 1.7)) + 0.1                      # never through the tail board or the flanks
    co[:, 1] = np.minimum(co[:, 1], -lim)
    wall = HW - 0.09 + 0.25 * sstep(1.45, 1.75, gy)
    co[:, 0] = np.clip(co[:, 0], -wall, wall)
    set_vco(sk, co)
    sk = decimate(sk, 950)
    smooth(sk, 180)

    def velvet(co, no):
        g = np.stack(game(co), -1)
        k = sstep(-0.6, 0.7, no[:, 2] + 0.6 * fbm(co, 4, 2, 6))
        c = cmix(0x154a35, 0x2c7a58, k)
        inside = ((g[:, 1] > 1.6) & (np.hypot(g[:, 0], g[:, 2] - SACK_Z + 0.08) < 0.34)).astype(float)
        return cmix(c, 0x0c241a, inside)

    paint(sk, mat('T_felt'), 0x1f5a41)
    vpaint(sk, velvet)
    weights(sk, lambda co: {'sack': 1 - ramp(co.z, 0.8, 1.55), 'sackTop': ramp(co.z, 0.8, 1.55)})
    # the drawstring: gold rope round the neck, a tassel hanging down the side
    cord = [(math.sin(i / 14 * math.tau) * 0.385, 1.6 + 0.012 * math.sin(i / 14 * math.tau * 3), SACK_Z - 0.075 + math.cos(i / 14 * math.tau) * 0.3) for i in range(14)]
    rope = [tube([P(*q) for q in cord], 0.022, seg=5, closed=True, name='cord'),
            gtube([(0.38, 1.6, SACK_Z - 0.04), (0.5, 1.45, SACK_Z + 0.03), (0.53, 1.27, SACK_Z + 0.05)], 0.015, seg=5, steps=6),
            uvball(0.036, P(0.53, 1.23, SACK_Z + 0.05), scale=(1, 1, 1.4), u=6, v=5)]
    rope = join(rope, 'rope')
    paint(rope, mat('T_gold'), GOLD)
    weights(rope, 'sackTop')
    return sk, rope


def gift(x, y, z, w, h, d, rot, wrap, ribbon):
    """(paper parts, gold parts): a wrapped box with a ribbon both ways and a fat bow."""
    r = rng.random()
    e = (rot[0], rot[1], rot[2])
    b = box(w, d, h, bevel=min(w, h, d) * 0.045, seg=1, name='gift')
    paint(b, mat('T_plain'), wrap)
    shade = lambda co, no, col: tuple(c * (0.82 + 0.18 * max(0, no.z)) for c in col)
    rb = [box(w * 1.03, d * 0.2, h * 1.03, bevel=0, name='rib'), box(w * 0.2, d * 1.03, h * 1.03, bevel=0, name='rib')]
    bow = []
    for s in (-1, 1):
        lp = torus(w * 0.13, w * 0.05, (s * w * 0.13, 0, h * 0.5 + w * 0.085), rot=(math.pi / 2, 0, s * 0.5), seg=8, ring=4)
        lp.scale = (1.25, 1, 0.8)
        bow.append(apply(lp))
    bow.append(uvball(w * 0.07, (0, 0, h * 0.5 + w * 0.06), u=6, v=4))
    rib = join(rb + bow, 'ribbon')
    gold = ribbon == 'gold'
    paint(rib, mat('T_gold') if gold else mat('T_plain'), GOLD if gold else ribbon)
    for o in (b, rib):
        o.rotation_euler = e
        o.location = P(x, y, z)
        apply(o)
    return b, rib


def build_cargo():
    """Gifts heaped in the mouth of the sack and tumbling over the tail board, a teddy, a candy cane."""
    plain, gold, felt = [], [], []
    Z = SACK_Z
    spots = [
        # x, y, z, w, h, d, wrap, ribbon
        (-0.17, 1.78, Z - 0.02, 0.34, 0.26, 0.3, 0xd81e3a, 'gold'),
        (0.2, 1.76, Z - 0.14, 0.28, 0.24, 0.26, 0xf4f1ea, 0xd81e3a),
        (0.1, 1.8, Z + 0.1, 0.24, 0.2, 0.24, 0x2f6fe0, 'gold'),
        (-0.06, 1.97, Z - 0.2, 0.26, 0.22, 0.24, 0xf2b441, 0xd81e3a),
        (0.05, 2.03, Z - 0.02, 0.22, 0.18, 0.2, 0x35c06a, 'gold'),
        (-0.33, 1.72, Z - 0.26, 0.2, 0.3, 0.18, 0xff4f9a, 0xf4f1ea),
        (0.36, 1.8, Z - 0.34, 0.19, 0.16, 0.2, 0x8a3fe0, 'gold'),
        # one that has slid over the rim and hangs out of the back
        (0.14, 1.83, Z - 0.56, 0.26, 0.2, 0.24, 0xd81e3a, 0xf4f1ea),
    ]
    for (x, y, z, w, h, d, wrap, ribbon) in spots:
        rot = (rng.uniform(-0.45, 0.45), rng.uniform(-0.45, 0.45), rng.uniform(0, 3))
        b, r = gift(x, y, z, w, h, d, rot, wrap, ribbon)
        plain.append(b)
        (gold if ribbon == 'gold' else plain).append(r)
    # candy cane
    cane = [(-0.33, 1.5, Z + 0.1), (-0.37, 1.84, Z + 0.12), (-0.385, 2.02, Z + 0.12), (-0.32, 2.11, Z + 0.11), (-0.23, 2.07, Z + 0.1), (-0.215, 1.98, Z + 0.1)]
    cn = gtube(cane, 0.028, seg=6, steps=30, name='cane')
    paint(cn, mat('T_plain'), 0xf6f3ee)
    vpaint(cn, lambda co, no: cmix(0xf6f3ee, 0xd81e3a, (np.sin((co[:, 2] + co[:, 0] * 0.5) * 70) > 0.1).astype(float)))
    plain.append(cn)
    # a teddy who has seen the manifest
    tx, ty, tz = 0.34, 1.86, Z + 0.02
    bear = [uvball(0.105, P(tx, ty, tz), scale=(1, 0.95, 0.95), u=10, v=7), uvball(0.04, P(tx - 0.075, ty + 0.085, tz), u=6, v=4), uvball(0.04, P(tx + 0.075, ty + 0.085, tz), u=6, v=4),
            uvball(0.05, P(tx, ty - 0.02, tz - 0.085), scale=(1, 0.8, 0.8), u=6, v=4), uvball(0.09, P(tx, ty - 0.15, tz + 0.03), scale=(1.1, 1, 1), u=8, v=5)]
    bear = join(bear, 'bear')
    paint(bear, mat('T_felt'), 0x9a6238)
    felt.append(bear)
    eyes = [uvball(0.014, P(tx + s * 0.04, ty + 0.025, tz - 0.092), u=5, v=3) for s in (-1, 1)] + [uvball(0.016, P(tx, ty - 0.012, tz - 0.128), u=5, v=3)]
    eyes = join(eyes, 'beareyes')
    paint(eyes, mat('T_plain'), 0x23242c)
    plain.append(eyes)
    out = []
    for obs, n in ((plain, 'cargo_plain'), (gold, 'cargo_gold'), (felt, 'cargo_felt')):
        o = join(obs, n)
        weights(o, 'sackTop')
        out.append(o)
    return out


def build_dice():
    """Fuzzy dice on a cord, hung off the tail where the driver behind can enjoy them."""
    hx, hy, hz = -0.44, 1.6, -1.5
    felt, plain = [], []
    cord = gtube([(hx, hy + 0.06, hz + 0.06), (hx, hy, hz - 0.03), (hx, hy - 0.16, hz - 0.05)], 0.006, seg=4, steps=6)
    paint(cord, mat('T_plain'), 0xf4f1ea)
    plain.append(cord)
    for k, (dx, dy, c) in enumerate(((-0.055, -0.25, 0xf4f1ea), (0.06, -0.33, 0xe2334a))):
        d = box(0.11, 0.11, 0.11, P(hx + dx, hy + dy, hz - 0.06), rot=(0.3 + k, 0.4, 0.5 * k), bevel=0.02, seg=2)
        apply(d)
        paint(d, mat('T_felt'), c)
        felt.append(d)
        cc = Vector(P(hx + dx, hy + dy, hz - 0.06))
        R = Matrix.Rotation(0.5 * k, 3, 'Z') @ Matrix.Rotation(0.4, 3, 'Y') @ Matrix.Rotation(0.3 + k, 3, 'X')
        for ax, dots in ((Vector((0, -1, 0)), ((0, 0), (0.028, 0.028), (-0.028, -0.028))), (Vector((1, 0, 0)), ((0.025, 0.025), (-0.025, -0.025))),
                         (Vector((0, 0, 1)), ((0, 0),)), (Vector((-1, 0, 0)), ((0.028, 0.028), (-0.028, -0.028), (0.028, -0.028), (-0.028, 0.028)))):
            u = ax.orthogonal().normalized()
            w = ax.cross(u)
            for a, b in dots:
                q = cc + R @ (ax * 0.056 + u * a + w * b)
                plain.append(paint(uvball(0.011, q, u=5, v=3), mat('T_plain'), 0x23242c if c != 0x23242c else 0xffffff))
        plain.append(paint(gtube([(hx, hy - 0.15, hz - 0.05), (hx + dx, hy + dy + 0.05, hz - 0.06)], 0.005, seg=4, steps=3), mat('T_plain'), 0xf4f1ea))
    f = join(felt, 'dice_felt')
    p = join(plain, 'dice_plain')
    weights(f, 'dice')
    weights(p, 'dice')
    return f, p


# ------------------------------------------------------------------ build
hull_low, hull_hi = build_hull()
bench_low, bench_hi = build_bench()
gold = build_gold()
lanterns = [build_lantern(1), build_lantern(-1)]
lamps = build_lamps()
bulbs = build_bulbs()
sack, rope = build_sack()
cargo_plain, cargo_gold, cargo_felt = build_cargo()
dice_felt, dice_plain = build_dice()

if SHAPE:
    hull_low = join(hull_low, 'hull_low')
    for o in hull_hi[1:] + bench_hi:
        o.hide_render = False
    shown = [hull_hi[0]] + hull_hi[1:] + bench_hi + [gold, bulbs, sack, rope, cargo_plain, cargo_gold, cargo_felt, dice_felt, dice_plain] + lamps + [o for pair in lanterns for o in pair]
    hull_low.hide_render = bench_low.hide_render = True
    preview('hero_sleigh', shown, views=((180, 20), (150, 14), (35, 16), (180, 55)), res=720, samples=40)
    preview('hero_sleigh_tail', shown, views=((180, 8), (205, 20)), res=900, samples=40, focus=P(0, 1.1, -1.3), dist=0.45)
    sys.exit(0)

for o, n, k in zip(hull_low, ('shell', 'pan', 'inside'), (1.5, 0.35, 0.5)):
    o.name = o.data.name = n
    o['texel'] = k
bench_low['texel'] = 0.6
lows = unwrap_parts(hull_low + [bench_low])
parts = [(o, hull_hi, 0.02) for o in lows[:3]] + [(lows[3], bench_hi, 0.03)]
baked = bake_parts(parts, SIZE, samples=6 if DRAFT else 12)
lac = atlas_material('sleigh', baked, SIZE, coat=1.0, occlusion=0.45, dump=os.path.join(SHOTS, 'hero_sleigh_atlas.png'))
for o in hull_hi + bench_hi:
    bpy.data.objects.remove(o)

rig = rig_from(BONES)
hullm = weld(join(lows, 'hull'), 0.0005)
smooth(hullm, 60)
wear(hullm, lac)
weights(hullm, 'root')
goldm = join([gold, rope, cargo_gold] + [p[0] for p in lanterns], 'gold')
lampm = join(lamps + [p[1] for p in lanterns], 'lamps')
cloth = join([sack, cargo_felt, dice_felt], 'cloth')
toys = join([cargo_plain, dice_plain], 'toys')
ao([goldm, cloth, toys], distance=0.5, strength=0.6)
for o in (hullm, goldm, lampm, bulbs, cloth, toys):
    skin(o, rig)
preview('hero_sleigh', [hullm, goldm, lampm, bulbs, cloth, toys], views=((180, 20), (150, 14), (35, 16), (180, 55)), res=720, samples=40)
preview('hero_sleigh_tail', [hullm, goldm, lampm, bulbs, cloth, toys], views=((180, 8), (205, 20)), res=900, samples=40, focus=P(0, 1.1, -1.3), dist=0.45)
export_hero('hero_sleigh', [rig])
