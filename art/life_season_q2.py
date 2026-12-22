"""
The year's decorations, April to June. Nodes: apr_*, may_*, jun_* (PLAN in src/assets/life/seasons.ts).

    node tools/art.mjs life_season_q2            build all three months and export
    node tools/art.mjs life_season_q2 apr        build one month, preview only (shots/art/life_season_q2_apr.png)
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as _kit
from life_seasonlib import *

reset()
ONLY = wanted()
MONTHS = {}
SAND, NAVY, STEEL = 0xf0d49a, 0x2a3a66, 0xb4bccb


def month(name, makers):
    if ONLY is None or name in ONLY:
        MONTHS[name] = [f() for f in makers]


def paper(w=0.5, h=0.7, seed=0, col=PAPER):
    """A sheet of paper with three lines of bad news, lying face up at the origin."""
    p = [B(w, h, 0.03, (0, 0, 0), col, bv=0)]
    p += [B(w * 0.7, 0.05, 0.02, (0, h * (0.25 - 0.2 * i), 0.018), (RED if i == 2 else GREY), bv=0) for i in range(3)]
    return join(p)


# ================================================================== APRIL: the other jolly fat man wants his share
def apr_taxes():
    """A tower of file boxes nobody dares to open, and the receipt for all of it."""
    s = []
    rng = random.Random(4)
    stack = [(1.9, 1.5, 1.05, 'TAXES'), (1.7, 1.4, 0.95, 'MORE TAX'), (1.6, 1.3, 0.9, 'OOPS'), (1.35, 1.1, 0.8, 'BURN')]
    z = 0
    for i, (w, d, h, t) in enumerate(stack[:3]):
        s.append(moved(carton(w, d, h, (CARD, 0xb98850, CARD)[i], PALEWOOD, t), (-0.5 + 0.10 * i, 0.3, z), (0, 0.02 * i, rng.uniform(-0.2, 0.2))))
        z += h
    at = (-0.25, 0.3, z)
    top = [moved(carton(1.35, 1.1, 0.8, 0xb98850, PALEWOOD, 'BURN'), at, (0, 0, 0.1))]
    for i in range(4):
        top.append(moved(paper(), (at[0] - 0.3 + i * 0.2, at[1] - 0.1 + 0.1 * (i % 2), z + 0.86), (1.1 + 0.2 * i, 0, 0.3 * i - 0.4)))
    # the receipt: off the top, down the front, across the snow
    pts = [(0.95, -0.2, 0.55), (0.98, -0.75, 0.62), (0.98, -1.05, 0.30), (0.9, -1.6, 0.06), (0.4, -2.2, 0.05), (-0.8, -2.35, 0.05), (-1.7, -1.7, 0.05), (-2.3, -1.9, 0.12)]
    q = _kit._catmull([Vector(p) for p in pts], 26)
    vs, fs = [], []
    for i, p in enumerate(q):
        t = (q[min(25, i + 1)] - q[max(0, i - 1)])
        side = Vector((-t.y, t.x, 0))
        side = (side.normalized() if side.length > 0.05 else Vector((1, 0, 0))) * 0.33
        if i < 9:
            side = Vector((0.33, 0, 0))
        vs += [tuple(p - side), tuple(p + side)]
        if i:
            fs.append((2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i))
    rec = mod(raw(vs, fs, 'rec', angle=180), 'SOLIDIFY', thickness=0.03, offset=0)
    P(rec, WHITE)
    lay = _kit._col(rec.data).data
    for p in rec.data.polygons:
        k = min(range(26), key=lambda i: (q[i] - p.center).length)
        if k % 2:
            for li in p.loop_indices:
                lay[li].color = (*lin(0xc9d0de), 1)
    s.append(rec)
    s.append(P(cyl(0.34, 0.7, (0.95, -0.1, 0.4), (0, math.pi / 2, 0), seg=12, bevel=0.02), WHITE))
    s.append(B(0.95, 0.9, 0.2, (0.95, 0.0, 0.1), IRON, bv=0.05))
    s.append(moved(sign(['DUE', ('YESTERDAY', 0.3)], 0.5, YEL, RED, edge=RED, post_h=1.1, tilt=-0.06), (1.7, 0.9, 0), (0, 0, -0.15)))
    for i in range(5):
        a = rng.uniform(0, math.tau)
        s.append(moved(paper(), (math.cos(a) * 1.9, -1.0 + math.sin(a) * 0.9, 0.05), (0.05, 0.04, a)))
    mv = [Mover('top', top, at, 'sway', ax='y', amp=0.07, speed=1.3, sh=1)]
    return group('apr_taxes', s, movers=mv, scale=0.97)


def apr_shrine():
    """The calculator is great. The calculator is angry."""
    s = [C(2.1, 0.3, (0, 0.3, 0.15), 0x8a93a8, seg=10), C(1.6, 0.3, (0, 0.4, 0.45), 0xa2abc0, seg=10)]
    body = [B(1.9, 0.5, 3.0, (0, 0, 1.5), NAVY, bv=0.14), B(1.6, 0.1, 0.72, (0, -0.24, 2.45), 0x16261f, bv=0.03)]
    for r in range(4):
        for c in range(4):
            col = ORANGE if c == 3 else RED if (r, c) == (0, 0) else CREAM
            body.append(B(0.32, 0.16, 0.30, (-0.60 + c * 0.40, -0.28, 1.72 - r * 0.42), col, bv=0.05))
    body.append(TX('$', 0.3, WHITE, (0.60, -0.36, 1.72)))
    body.append(TX('-', 0.4, WHITE, (0.60, -0.36, 1.30)))
    body.append(TX('-', 0.4, WHITE, (0.60, -0.36, 0.88)))
    body.append(TX('-', 0.4, WHITE, (0.60, -0.36, 0.46)))
    s.append(J(body, (0, 0.55, 0.6), (-0.10, 0, 0)))
    gl = [J([TX('YOU OWE', 0.27, 0x5dff8a, (0, 0, 0), glow='glow3')], (0, -0.02, 3.08), (math.pi * 0 - 0.10, 0, 0))]
    mv = []
    for i, (x, y, h) in enumerate(((-1.5, -0.7, 1.0), (1.5, -0.7, 0.8), (-1.75, 0.2, 1.4), (1.75, 0.2, 1.5), (-0.95, -1.15, 0.6), (0.95, -1.15, 0.7))):
        s.append(moved(candle(0.17, h, CREAM if i % 2 else 0xffd9c0, True, i), (x, y, 0.28)))
        if i < 4:
            mv.append(Mover('f%d' % i, [moved(flame(0.36), (x, y, 0.28 + h + 0.1))], (x, y, 0.28 + h + 0.1), 'flick', shade=False, amp=0.25, speed=9))
        else:
            gl.append(moved(flame(0.32), (x, y, 0.28 + h + 0.1)))
    # what the faithful brought: last year's shoebox, a cookie, a knee cushion
    s.append(moved(carton(0.9, 0.55, 0.4, ORANGE, CREAM), (-0.35, -1.55, 0.0), (0, 0, 0.3)))
    s.append(moved(paper(), (-0.35, -1.55, 0.45), (0.5, 0, 0.2)))
    s.append(C(0.34, 0.1, (0.5, -1.65, 0.1), 0xc98a4a, seg=10))
    s += [S(0.06, (0.5 + 0.16 * math.cos(a), -1.65 + 0.16 * math.sin(a), 0.16), DKCHOC, sub=1) for a in (0.3, 2.2, 4.1)]
    s.append(S(0.6, (0, -2.4, 0.08), CRIMSON, (1.2, 0.8, 0.3), sub=2))
    return group('apr_shrine', s, glows=gl, movers=mv, snow_kw=dict(tris=140, thick=0.09, slope=0.85))


def apr_shred():
    """Recycling. That is what we call it."""
    s = [B(2.6, 1.7, 2.3, (0, 0.4, 1.35), STEEL, bv=0.12), B(2.8, 1.9, 0.4, (0, 0.4, 2.65), 0x5b6480, bv=0.1), B(2.0, 0.4, 0.1, (0, 0.4, 2.86), BLACK, bv=0.02)]
    s += [B(2.1, 0.1, 0.75, (0, -0.46, 0.75), BLACK, bv=0.03)]
    s.append(moved(board(2.3, 0.62, GREEN, WHITE), (0, -0.5, 2.05)))
    s.append(TX('RECYCLING', 0.36, WHITE, (0, -0.55, 2.05)))
    s.append(moved(board(1.9, 0.36, YEL), (0.1, -0.52, 1.45), (0, 0.05, 0)))
    s.append(TX('NOT EVIDENCE', 0.22, BLACK, (0.1, -0.57, 1.45), (math.pi / 2, 0.05, 0)))
    for sx in (-1, 1):
        s.append(C(0.2, 0.2, (sx * 1.0, 0.4, 0.1), BLACK, seg=8))
    rng = random.Random(3)
    for i in range(46):      # spaghetti
        a = rng.uniform(math.pi, math.tau)
        d = rng.uniform(0.1, 1.3)
        s.append(B(0.05, rng.uniform(0.5, 0.9), 0.03, (math.cos(a) * d * 1.3, -0.9 + math.sin(a) * d, 0.10 + 0.45 * (1 - d / 1.3) * rng.random()), rng.choice((PAPER, WHITE, 0xdfe5f0, 0xffd9d9)),
                   (rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5), rng.uniform(0, 3.1)), bv=0))
    for i in range(3):
        s.append(moved(carton(1.0, 0.9, 0.75, CARD, PALEWOOD, ('2023', '2024', 'ALL')[i]), (-2.3 + 0.1 * (i % 2), 0.4, 0.75 * i), (0, 0, 0.15 * (i - 1))))
    at = (0, 0.4, 2.95)
    mv = [Mover('doc', [moved(J([B(1.5, 0.05, 1.3, (0, 0, 0.5), PAPER, bv=0), TX('AUDIT', 0.36, RED, (0, -0.03, 0.75)), B(1.0, 0.02, 0.06, (0, -0.035, 0.45), GREY, bv=0), B(1.0, 0.02, 0.06, (0, -0.035, 0.3), GREY, bv=0)]), at)], at, 'shake', ax='y', amp=0.05, speed=30, sh=1)]
    gl = [G(ball(0.12, (1.0, -0.6, 2.62), sub=1), 0xff3a2a, 'bulb')]
    return group('apr_shred', s, glows=gl, movers=mv, snow_kw=dict(tris=140, thick=0.1, slope=0.85))


# ================================================================== MAY: summer bodies are made in winter, and he had other plans
def cookie(r, t=0.2, seed=0):
    """Standing in the XZ plane: a weight plate you can regret."""
    rng = random.Random(seed)
    p = [P(cyl(r, t, (0, 0, 0), (math.pi / 2, 0, 0), seg=16, bevel=0.06), 0xd09a55)]
    for i in range(9):
        a, d = rng.uniform(0, math.tau), rng.uniform(0.1, 0.8) * r
        for sy in (-1, 1):
            p.append(S(r * 0.11, (math.cos(a) * d, sy * t * 0.5, math.sin(a) * d), DKCHOC, (1, 0.6, 1), sub=1))
    return join(p)


def may_gym():
    s = []
    for sx in (-1, 1):
        s.append(banded(0.13, 3.9, (HOT, WHITE), 8, 8, loc=(sx * 2.45, 0.8, 0)))
    s.append(moved(board(4.9, 1.25, 0x22305c, YEL), (0, 0.72, 3.55)))
    s.append(TX('SUMMER BODY', 0.56, WHITE, (0, 0.66, 3.82)))
    s.append(B(3.9, 0.06, 0.32, (0, 0.66, 3.28), 0x101a38, bv=0.02))
    gl = [G(box(0.16, 0.06, 0.22, (-1.80, 0.60, 3.28), bevel=0), 0x5dff8a, 'glow3'), TX('LOADING  3%', 0.24, 0xffe08a, (0.1, 0.62, 3.28), glow='glow3')]
    # bench, rack, and the bar with the wrong plates
    s.append(B(0.75, 2.3, 0.18, (0, -0.7, 0.75), CRIMSON, bv=0.07))
    for y in (-1.6, 0.2):
        s.append(B(0.6, 0.12, 0.7, (0, y, 0.35), IRON, bv=0.03))
    for sx in (-1, 1):
        s.append(post(1.7, 0.07, IRON, (sx * 0.75, 0.15, 0)))
        s.append(B(0.2, 0.3, 0.1, (sx * 0.75, 0.02, 1.62), IRON, bv=0.02))
    at = (0, 0.02, 1.75)
    bar = [P(cyl(0.05, 4.2, at, (0, math.pi / 2, 0), seg=8, bevel=0), STEEL)]
    for sx in (-1, 1):
        for i, r in enumerate((0.78, 0.6)):
            bar.append(moved(cookie(r, 0.2, i + sx), (sx * (1.45 + 0.3 * i), 0.02, 1.75), (0, 0, math.pi / 2)))
    mv = [Mover('bar', bar, at, 'sway', ax='y', amp=0.035, speed=2.2, sh=1)]
    # protein
    s.append(L([(0, 0), (0.42, 0), (0.48, 1.05), (0.40, 1.15), (0, 1.15)], WHITE, 12, loc=(1.8, -1.6, 0)))
    s.append(C(0.42, 0.2, (1.8, -1.6, 1.24), HOT, seg=12))
    s.append(TX('MILK', 0.3, BLUE, (1.8, -2.08, 0.6)))
    return group('may_gym', s, glows=gl, movers=mv, snow_kw=dict(tris=160, thick=0.09, slope=0.85))


def may_mill():
    """The treadmill has found its true calling."""
    s = [B(1.5, 3.4, 0.32, (0, -0.2, 0.22), 0x3a4260, bv=0.1), B(1.15, 3.1, 0.06, (0, -0.25, 0.40), BLACK, bv=0.01)]
    for sx in (-1, 1):
        s.append(T([(sx * 0.7, 1.2, 0.3), (sx * 0.72, 1.5, 1.4), (sx * 0.72, 1.35, 2.3)], 0.075, STEEL, seg=6, steps=6))
        s.append(T([(sx * 0.72, 1.35, 2.0), (sx * 0.72, 0.6, 2.05), (sx * 0.72, 0.1, 1.95)], 0.06, STEEL, seg=6, steps=4))
    s.append(B(1.7, 0.25, 0.85, (0, 1.3, 2.55), 0x3a4260, (-0.25, 0, 0), bv=0.08))
    gl = [TX('0.0 KM', 0.34, 0xff6a4a, (0, 1.11, 2.58), (math.pi / 2 - 0.25, 0, 0), glow='glow3')]
    # laundry: long johns, socks, a towel
    lj = [B(0.75, 0.14, 0.9, (0, 0, -0.42), CRIMSON, bv=0.06)]
    for sx in (-1, 1):
        lj.append(B(0.32, 0.13, 1.0, (sx * 0.21, 0, -1.2), CRIMSON, bv=0.06))
        lj.append(B(0.34, 0.15, 0.12, (sx * 0.21, 0, -1.7), WHITE, bv=0.03))
    lj.append(B(0.78, 0.16, 0.12, (0, 0, -0.05), WHITE, bv=0.03))
    lj += [S(0.05, (0, -0.1, -0.25 - 0.2 * i), WHITE, sub=1) for i in range(3)]
    at = (0.12, 0.08, 1.98)
    s.append(P(cyl(0.05, 1.6, (0, 0.1, 1.95), (0, math.pi / 2, 0), seg=6, bevel=0), STEEL))
    mv = [Mover('johns', [moved(join(lj), at)], at, 'sway', ax='x', amp=0.12, speed=1.5, sh=1)]
    tw = sheet(0.9, 1.3, 4, 3, wave=0.05, thick=0.06)
    stripes(P(tw, SKY), (SKY, WHITE), 0.25, axis=2)
    s.append(moved(tw, (0.82, 0.65, 2.1), (0, 0, math.pi / 2)))
    for i in range(3):
        sock = [B(0.2, 0.12, 0.5, (0, 0, -0.25), (LIME, HOT, YEL)[i], bv=0.05), B(0.34, 0.12, 0.18, (0.08, 0, -0.52), (LIME, HOT, YEL)[i], bv=0.06)]
        s.append(J(sock, (-0.86 + 0.02 * i, 1.0 - i * 0.32, 2.02), (0, 0, math.pi / 2)))
    # his plate on the console, his slippers on the belt
    s.append(C(0.35, 0.06, (0, -1.0, 0.46), WHITE, seg=12))
    s += [moved(cookie(0.18, 0.08, i), (-0.1 + 0.2 * i, -1.0 + 0.1 * i, 0.54 + 0.05 * i), (math.pi / 2, 0, i)) for i in range(2)]
    s.append(moved(sign(['TOMORROW'], 0.36, CREAM, RED, edge=RED, post_h=1.0, tilt=0.07), (1.7, -1.0, 0), (0, 0, -0.2), 0.9))
    return group('may_mill', s, glows=gl, movers=mv)


def may_scale():
    """Bathroom scales, honest model."""
    s = [B(3.6, 2.8, 0.5, (0, 0.2, 0.3), WHITE, bv=0.2, seg=2), B(3.1, 1.5, 0.08, (0, -0.2, 0.58), SKY, bv=0.03)]
    for i in range(6):
        s.append(B(2.9, 0.07, 0.05, (0, -0.8 + 0.24 * i, 0.63), WHITE, bv=0))
    s.append(moved(L([(0, 0), (1.15, 0), (1.25, 0.12), (1.15, 0.3), (0, 0.3)], STEEL, 20), (0, 1.25, 1.6), (math.pi / 2, 0, 0)))
    s.append(moved(L([(0, 0), (1.05, 0), (0, 0.02)], CREAM, 20), (0, 0.94, 1.6), (math.pi / 2, 0, 0)))
    s.append(B(0.5, 0.4, 0.9, (0, 1.3, 0.8), STEEL, bv=0.05))
    for i in range(9):
        a = math.radians(210 - i * 30)
        s.append(B(0.05, 0.03, 0.2, (math.cos(a) * 0.88, 0.91, 1.6 + math.sin(a) * 0.88), RED if i > 6 else BLACK, (0, -(a - math.pi / 2), 0), bv=0))
    s.append(TX('ONE AT', 0.2, RED, (0, 0.92, 1.28)))
    s.append(TX('A TIME', 0.2, RED, (0, 0.92, 1.06)))
    at = (0, 0.88, 1.6)
    mv = [Mover('hand', [moved(B(0.07, 0.04, 0.85, (0, 0, 0.34), RED, bv=0.01), at, (0, 1.75, 0)), P(cyl(0.09, 0.08, at, (math.pi / 2, 0, 0), seg=8, bevel=0), BLACK)], at, 'shake', ax='y', amp=0.12, speed=17)]
    for sx in (-1, 1):       # somebody left in a hurry
        s.append(moved(join([B(0.45, 0.95, 0.16, (0, 0, 0.08), BLACK, bv=0.06), C(0.24, 0.7, (0, 0.2, 0.42), BLACK, seg=8), P(torus(0.24, 0.08, (0, 0.2, 0.78), seg=9, ring=5), WHITE)]), (sx * 0.5, -0.3, 0.64), (0, 0, sx * 0.15)))
    return group('may_scale', s, movers=mv)


# ================================================================== JUNE: the beach season, all four degrees of it
def umbrella(r=1.9, h=3.0, cols=(HOT, WHITE), tilt=0.25):
    ob = lathe([(0, h), (r * 0.55, h - r * 0.14), (r, h - r * 0.42), (r * 0.97, h - r * 0.44), (0, h - 0.12)], 16, angle=180)
    P(ob, cols[0])
    lay = _kit._col(ob.data).data
    cs = [lin(c) for c in cols]
    for p in ob.data.polygons:
        k = int((math.atan2(p.center.y, p.center.x) / math.tau + 1) * 8 + 0.01) % 2
        for li in p.loop_indices:
            lay[li].color = (*cs[k], 1)
    return moved(join([ob, post(h, 0.06, WHITE), S(0.12, (0, 0, h + 0.05), YEL, sub=1)]), (0, 0, 0), (0, tilt, 0))


def sand(r, seed=0, sy=0.8):
    ob = L([(0, 0.10), (r * 0.6, 0.09), (r, 0.0), (r * 0.9, -0.05), (0, -0.05)], SAND, 18)
    return warp(ob, lambda co: Vector((co.x * (1 + 0.10 * math.sin(math.atan2(co.y, co.x) * 3 + seed)), co.y * sy * (1 + 0.08 * math.cos(math.atan2(co.y, co.x) * 2 + seed)), co.z)))


def shades(w, at, rot=(0, 0, 0)):
    p = [B(w * 0.42, 0.08, w * 0.30, (sx * w * 0.25, 0, 0), BLACK, bv=0.04) for sx in (-1, 1)]
    return J(p + [B(w * 0.3, 0.06, 0.05, (0, 0, w * 0.06), BLACK, bv=0)], at, rot)


def jun_beach():
    """He came for the sun. It is working."""
    s = [sand(2.85, 1)]
    s.append(moved(umbrella(1.75, 3.3, (HOT, WHITE), 0.22), (-1.35, 0.9, 0)))
    t = [B(1.5, 2.6, 0.07, (0, 0, 0), SKY, bv=0.01)] + [B(1.52, 0.28, 0.08, (0, -0.9 + 0.6 * i, 0.002), WHITE, bv=0) for i in range(4)]
    s.append(J(t, (0.55, -0.35, 0.13), (0, 0, 0.25)))
    ps, hc, hr = snowman(0.85, WHITE, 0.75)
    ps.append(shades(hr * 1.9, (hc[0], -hr * 0.98, hc[2] + hr * 0.3)))
    st = L([(hr * 0.2, hr * 0.75), (hr * 1.7, hr * 0.55), (hr * 1.75, hr * 0.62), (hr * 0.75, hr * 0.85), (hr * 0.65, hr * 1.35), (0, hr * 1.4)], 0xf0cf6a, 12)
    ps.append(moved(st, hc, (0, 0.15, 0)))
    s.append(J(ps, (0.55, -0.1, 0.15), (0, 0, 0.1)))
    s.append(L([(0, 0.02), (1.35, 0.02), (1.25, 0.06), (0, 0.07)], 0x9fd4f2, 14, loc=(0.65, -0.35, 0.12)))
    # a drink, a paper umbrella and no regrets
    s.append(L([(0, 0), (0.2, 0), (0.06, 0.06), (0.06, 0.3), (0.3, 0.75), (0, 0.7)], ORANGE, 8, loc=(1.95, -0.6, 0.1)))
    s.append(moved(umbrella(0.3, 0.5, (LIME, YEL), 0.4), (1.98, -0.6, 0.75)))
    s.append(moved(sign(['BEACH', ('FEELS LIKE -19', 0.2)], 0.5, YEL, BLUE, edge=BLUE, post_h=1.3, tilt=-0.06), (-1.6, -1.35, 0), (0, 0, 0.2)))
    at = (2.0, 0.9, 0.55)
    bb = ball(0.5, at, sub=2)
    P(bb, WHITE)
    lay = _kit._col(bb.data).data
    apply(bb)
    for p in bb.data.polygons:
        k = int((math.atan2(p.center.y - at[1], p.center.x - at[0]) / math.tau + 1) * 6) % 3
        for li in p.loop_indices:
            lay[li].color = (*lin((RED, WHITE, SKY)[k]), 1)
    mv = [Mover('ball', [bb], at, 'hop', amp=0.5, speed=2.6, sh=1)]
    return group('jun_beach', s, movers=mv, scale=0.96)


def jun_guard():
    """On duty. There is nothing to swim in, which has kept the numbers excellent."""
    s = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            s.append(post(2.3, 0.1, WHITE, (sx * 1.15, sy * 0.95 + 0.4, 0), lean=(-sx * 0.12, -sy * 0.12)))
    s += [B(2.4, 2.1, 0.16, (0, 0.4, 2.3), PALEWOOD, bv=0.03), B(2.1, 0.12, 0.7, (0, 1.35, 2.75), RED, bv=0.04)]
    for sx in (-1, 1):
        s.append(B(0.12, 1.9, 0.6, (sx * 1.1, 0.45, 2.7), RED, bv=0.04))
        s.append(post(2.0, 0.07, WHITE, (sx * 1.05, 1.3, 2.3)))
        s.append(post(1.9, 0.07, WHITE, (sx * 1.05, -0.5, 2.3)))
    roof = sheet(2.8, 2.5, 8, 1, thick=0.06)
    stripes(P(roof, RED), (RED, WHITE), 0.35, axis=0, offset=1.4)
    s.append(moved(roof, (0, 1.6, 4.35), (-math.pi / 2 + 0.05, 0, 0)))
    s.append(moved(ladder(2.4, 0.8, WHITE), (0, -0.75, 0), (-0.16, 0, 0)))
    s.append(moved(board(2.35, 0.95, WHITE, RED), (0, -0.70, 2.82)))
    s.append(TX('NO SWIMMING', 0.29, RED, (0, -0.75, 3.03)))
    s.append(TX('IT IS ICE', 0.29, BLUE, (0, -0.75, 2.62)))
    ring = torus(0.52, 0.17, (0, 0, 0), (math.pi / 2, 0, 0), seg=16, ring=7)
    P(ring, WHITE)
    apply(ring)
    lay = _kit._col(ring.data).data
    for p in ring.data.polygons:
        if int((math.atan2(p.center.z, p.center.x) / math.tau + 1) * 8 + 0.5) % 2:
            for li in p.loop_indices:
                lay[li].color = (*lin(RED), 1)
    s.append(moved(ring, (1.75, -0.6, 0.65), (0.25, 0, -0.3)))
    s.append(moved(chair(0.75, 0.5, 1.1, WHITE, YEL), (0, 0.6, 2.35)))
    # the flag says red, the thermometer says why
    s.append(post(1.9, 0.045, WHITE, (1.25, 1.35, 4.1)))
    fl = sheet(1.1, 0.7, 5, 1, wave=0.08, thick=0.04)
    at = (1.25, 1.35, 5.95)
    mv = [Mover('flag', [moved(P(fl, RED), (1.83, 1.35, 5.95))], at, 'wave', ax='z', amp=0.4, speed=3.2)]
    return group('jun_guard', s, movers=mv)


def jun_towels():
    """Every lounger taken since five in the morning. By whom? Nobody has ever seen them."""
    s = [sand(3.4, 2.2, 0.66)]
    for i in range(3):
        x = -2.3 + i * 2.3
        L_ = [B(1.35, 2.2, 0.12, (0, -0.35, 0.55), WHITE, bv=0.04), moved(B(1.35, 1.25, 0.12, (0, 0.6, 0), WHITE, bv=0.04), (0, 0.72, 0.55), (0.75, 0, 0))]
        for sx in (-1, 1):
            for y in (-1.2, 0.7):
                L_.append(B(0.1, 0.1, 0.55, (sx * 0.55, y, 0.27), WHITE, bv=0.02))
        c1, c2 = ((SKY, WHITE), (HOT, YEL), (LIME, WHITE))[i]
        L_ += [B(1.1, 0.36, 0.06, (0, -1.25 + 0.36 * k, 0.64), (c1, c2)[k % 2], bv=0) for k in range(5)]
        tw = sheet(1.1, 1.2, 3, 5, thick=0.06)
        stripes(P(tw, c1), (c1, c2), 0.3, axis=2)
        L_.append(moved(tw, (0, 1.47, 1.42), (0.75 - math.pi / 2, 0, 0)))
        s.append(J(L_, (x, 0.1, 0.05), (0, 0, 0.05 * (i - 1))))
        s.append(moved(board(1.15, 0.36, RED, WHITE), (x, -1.45, 0.75), (-0.2, 0, 0)))
        s.append(TX('RESERVED', 0.2, WHITE, (x, -1.5, 0.75), (math.pi / 2 - 0.2, 0, 0)))
    s.append(moved(umbrella(1.5, 3.2, (YEL, ORANGE), 0.0), (-1.15, 1.2, 0)))
    s.append(moved(umbrella(1.5, 3.2, (SKY, WHITE), 0.0), (1.15, 1.2, 0)))
    s.append(moved(sign(['SINCE 5 AM'], 0.42, CREAM, NAVY, edge=NAVY, post_h=0.8, tilt=0.05), (2.2, -1.95, 0), (0, 0, -0.1), 0.8))
    return group('jun_towels', s)


month('apr', (apr_taxes, apr_shrine, apr_shred))
month('may', (may_gym, may_mill, may_scale))
month('jun', (jun_beach, jun_guard, jun_towels))

finish('life_season_q2', MONTHS, only='_'.join(ONLY) if ONLY else None)
