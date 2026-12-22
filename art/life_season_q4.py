"""
The year's decorations, October to December. Nodes: oct_*, nov_*, dec_* (PLAN in src/assets/life/seasons.ts).

    node tools/art.mjs life_season_q4            build all three months and export
    node tools/art.mjs life_season_q4 oct        build one month, preview only
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as _kit
from life_seasonlib import *

reset()
ONLY = wanted()
MONTHS = {}
NAVY, STEEL, SLATE = 0x2a3a66, 0xb4bccb, 0x8a93a8


def month(name, makers):
    if ONLY is None or name in ONLY:
        MONTHS[name] = [f() for f in makers]


def ring(R, r, cols=(RED, WHITE), n=8, seg=18, tube=7):
    """Striped inflatable ring, flat on the ground plane, centre at the origin."""
    ob = P(torus(R, r, seg=seg, ring=tube), cols[0])
    apply(ob)
    lay = _kit._col(ob.data).data
    for p in ob.data.polygons:
        k = int((math.atan2(p.center.y, p.center.x) / math.tau + 1) * n + 0.01) % len(cols)
        for li in p.loop_indices:
            lay[li].color = (*lin(cols[k]), 1)
    return ob


# ================================================================== OCTOBER: the scariest thing is the chart
def bones(at, scale=1.0):
    """A skeleton sitting on something 0.8 high, hands on the thing in its lap."""
    p = [S(0.36, (0, -0.05, 2.62), BONE, (0.95, 1.0, 1.05), sub=2), B(0.40, 0.36, 0.2, (0, -0.16, 2.30), BONE, bv=0.06)]
    for sx in (-1, 1):
        p.append(S(0.105, (sx * 0.14, -0.35, 2.64), BLACK, sub=1))
    p.append(S(0.05, (0, -0.40, 2.48), BLACK, (1, 1, 1.3), sub=1))
    p += [B(0.05, 0.03, 0.09, (-0.12 + 0.08 * i, -0.35, 2.31), BLACK, bv=0) for i in range(4)]
    p.append(T([(0, 0.1, 0.85), (0, 0.18, 1.5), (0, 0.05, 2.25)], 0.07, BONE, seg=6, steps=6))
    for i in range(4):
        r = 0.36 - 0.03 * abs(i - 1)
        p.append(P(torus(r, 0.045, (0, -0.08 + 0.02 * i, 1.38 + i * 0.2), (0.15, 0, 0), seg=10, ring=4), BONE))
    p.append(S(0.3, (0, 0.02, 0.92), BONE, (1.2, 0.7, 0.55), sub=1))
    for sx in (-1, 1):
        p.append(T([(sx * 0.42, 0, 2.02), (sx * 0.68, -0.15, 1.5), (sx * 0.42, -0.72, 1.35)], 0.055, BONE, seg=5, steps=6))
        p.append(S(0.11, (sx * 0.42, -0.74, 1.35), BONE, sub=1))
        p.append(T([(sx * 0.2, 0, 0.9), (sx * 0.32, -0.85, 0.95), (sx * 0.32, -0.9, 0.12)], 0.065, BONE, seg=5, steps=7))
        p.append(B(0.2, 0.42, 0.12, (sx * 0.32, -1.02, 0.08), BONE, bv=0.04))
    return p


def web(r, n=7):
    """A corner of cobweb in the XZ plane."""
    p = [string((0, 0, 0), (math.cos(a) * r, 0, -math.sin(a) * r), 0.014, WHITE) for a in [i / (n - 1) * math.pi / 2 for i in range(n)]]
    for k in (0.4, 0.7, 0.95):
        q = [(math.cos(i / (n - 1) * math.pi / 2) * r * k, 0, -math.sin(i / (n - 1) * math.pi / 2) * r * k) for i in range(n)]
        p += [string(a, b, 0.012, WHITE) for a, b in zip(q, q[1:])]
    return join(p)


def oct_bones():
    """He held. He is still holding. Somebody should tell him."""
    s = [B(2.9, 0.75, 0.12, (0, 0.35, 0.82), WOOD, bv=0.03), B(2.9, 0.1, 0.5, (0, 0.72, 1.45), WOOD, bv=0.03)]
    for sx in (-1, 1):
        s += [B(0.14, 0.7, 0.8, (sx * 1.25, 0.35, 0.4), IRON, bv=0.03), B(0.12, 0.12, 1.7, (sx * 1.25, 0.72, 0.85), IRON, bv=0.02)]
    s.append(J(bones(None), (-0.2, 0.25, 0.0)))
    # the bags
    def sack(r, c, t):
        return join([L([(0, 0), (r * 0.9, 0.05 * r), (r, r * 0.7), (r * 0.72, r * 1.35), (r * 0.26, r * 1.62), (r * 0.42, r * 1.95), (0, r * 1.8)], c, 10, sp=9), P(torus(r * 0.28, r * 0.07, (0, 0, r * 1.62), seg=8, ring=4), GOLD), TX(t, r * 0.9, YEL, (0, -r * 0.92, r * 0.72))])
    s.append(moved(sack(0.5, 0xa9773f, '$'), (-0.2, -0.35, 1.0)))
    s.append(moved(sack(0.72, 0x96683a, '$'), (-1.75, -0.5, 0), (0, 0, 0.3)))
    s.append(moved(sack(0.6, 0xa9773f, '$'), (0.95, 0.3, 0.88), (0, 0.05, -0.2)))
    s.append(moved(web(0.85), (-1.2, 0.62, 2.0), (0, math.pi / 2, 0)))
    s.append(moved(web(0.7), (0.9, 0.62, 1.95)))
    s.append(moved(sign([('STILL', 0.42), ('HOLDING', 0.42)], 0.4, CREAM, PURPLE, edge=PURPLE, post_h=1.0, tilt=0.07), (1.75, -1.0, 0), (0, 0, -0.18)))
    s.append(moved(santa_hat(0.34, 0.75, 0.3), (-0.2, 0.22, 2.85), (0.05, -0.2, 0)))
    at = (0.95, 0.25, 2.2)
    crow = []
    pk, g = pumpkin(0.48, ORANGE, 3, 1, 7)
    s.append(moved(pk, (-1.05, -1.75, 0), (0, 0, 0.2)))
    return group('oct_bones', s, glows=[moved(g, (-1.05, -1.75, 0), (0, 0, 0.2))], snow_kw=dict(tris=130, thick=0.08, slope=0.85), scale=0.93)


def oct_pumpkins():
    """A family portrait. They all see the same thing."""
    s, gl = [], []
    for i, (x, y, z, r_, face, a, c) in enumerate(((-0.55, 0.55, 0, 1.45, 3, 0.05, ORANGE), (1.35, 0.1, 0, 0.95, 1, -0.2, 0xf0651a), (0.35, -1.45, 0, 0.7, 2, 0.05, 0xffa02a), (-1.6, -1.1, 0, 0.6, 1, 0.3, 0xf0651a), (1.7, -1.35, 0, 0.42, 3, -0.3, ORANGE))):
        b, g = pumpkin(r_, c, face, i, 8)
        s.append(moved(b, (x, y, z), (0, 0, a)))
        if g:
            gl.append(moved(g, (x, y, z), (0, 0, a)))
    # a witch's hat for the biggest
    hat = [L([(1.25, 0), (1.3, 0.07), (0.62, 0.16), (0.42, 0.8), (0.22, 1.3), (0, 1.32), (0, 0.1)], 0x4a3478, 14), P(torus(0.6, 0.09, (0, 0, 0.24), seg=14, ring=5), LIME), T([(0, 0, 1.2), (0.15, 0, 1.6), (0.55, 0, 1.75)], lambda u: 0.22 - 0.19 * u, 0x4a3478, seg=8, steps=5)]
    at = (-0.55, 0.55, 1.98)
    mv = [Mover('hat', [moved(join(hat), at, (0.08, 0.10, 0))], at, 'peek', ax='y', amp=0.06, amp2=0.22, speed=0.9, sh=1)]
    return group('oct_pumpkins', s, glows=gl, movers=mv, snow_kw=dict(tris=110, thick=0.07, slope=0.9))


def oct_graves():
    """Rest in peace, plans."""
    s = [L([(0, 0.09), (2.6, 0.07), (3.5, -0.03), (0, -0.05)], 0x5a4a3e, 18)]
    warp(s[0], lambda co: Vector((co.x, co.y * 0.62, co.z)))
    def stone(w, h, lines, c=SLATE):
        pts = [(-w / 2, 0), (w / 2, 0), (w / 2, h * 0.68)] + [(math.cos(a) * w / 2, h * 0.68 + math.sin(a) * h * 0.32) for a in [math.pi * k / 7 for k in range(1, 7)]] + [(-w / 2, h * 0.68)]
        p = [P(slab(pts, 0.34, bevel=0.05, seg=1), c), B(w + 0.3, 0.6, 0.16, (0, 0, 0.08), 0x707a92, bv=0.04)]
        z = h * 0.80
        for t, sz in lines:
            p.append(TX(t, sz, 0x2c3248, (0, -0.19, z)))
            z -= sz * 1.18
        return join(p)
    s.append(moved(stone(1.75, 2.1, [('R.I.P.', 0.28), ('SUMMER', 0.34), ('BODY', 0.34), ('MAY - MAY', 0.2)]), (-2.25, 0.4, 0), (0, -0.05, 0.12)))
    s.append(moved(stone(1.95, 2.7, [('R.I.P.', 0.3), ('SAVINGS', 0.38), ('BOUGHT', 0.24), ('THE TOP', 0.24)], 0x98a2b8), (0.0, 0.75, 0), (0.05, 0, 0)))
    s.append(moved(stone(1.7, 1.95, [('R.I.P.', 0.26), ('NEW YEAR', 0.29), ('NEW ME', 0.29), ('3 DAYS', 0.2)]), (2.25, 0.35, 0), (0, 0.07, -0.12)))
    s.append(moved(L([(0, 0), (0.8, 0), (0.55, 0.28), (0, 0.4)], 0x6d5a4a, 9), (0.05, -0.95, 0)))
    at = (0.05, -0.95, 0.25)
    arm = [T([(0, 0, -0.3), (0, 0, 0.75)], 0.1, 0x9ac08a, seg=6, steps=2), S(0.19, (0, 0, 0.85), 0x9ac08a, (1, 0.7, 1), sub=1), banded(0.14, 0.24, (RED, WHITE), 2, 7, loc=(0, 0, 0.35))]
    arm.append(T([(0.02, -0.12, 0.55), (0.02, -0.12, 1.5), (0.2, -0.12, 1.75), (0.42, -0.12, 1.6)], 0.06, WHITE, seg=5, steps=10))
    lay = _kit._col(arm[-1].data).data
    for p in arm[-1].data.polygons:
        if int(p.center.z * 7) % 2:
            for li in p.loop_indices:
                lay[li].color = (*lin(RED), 1)
    mv = [Mover('arm', [moved(join(arm), at)], at, 'sway', ax='y', amp=0.28, speed=2.0, sh=1)]
    c1 = [moved(candle(0.14, h, CREAM, True, i), (x, y, 0.05)) for i, (x, y, h) in enumerate(((-1.3, -0.7, 0.55), (1.35, -0.75, 0.7), (1.65, -0.85, 0.4)))]
    gl = [moved(flame(0.3, 0x9aff6a), (x, y, h + 0.15)) for x, y, h in ((-1.3, -0.7, 0.55), (1.35, -0.75, 0.7), (1.65, -0.85, 0.4))]
    return group('oct_graves', s + c1, glows=gl, movers=mv)


# ================================================================== NOVEMBER: the turkey has a plan, the calendar does not
def nov_turkey():
    """He heard what happens to turkeys. He has made some changes."""
    BR, BD = 0x8a4c26, 0x5e3218
    s = []
    cols = (0xd8602a, 0xf2b441, 0xa8301e)
    for ring_, (R, n, c) in enumerate(((2.05, 11, 0), (1.55, 9, 1), (1.05, 7, 2))):
        for i in range(n):
            a = math.pi * (0.04 + 0.92 * i / (n - 1))
            f = S(0.34, (0, 0, 0), cols[c], (0.72, 0.14, 1.75), sub=2)
            cu = lin(CREAM)
            shade(f, lambda co, no, q: cu if co.z > 0.36 else q)
            s.append(moved(f, (math.cos(a) * (R - 0.45), 0.85 - 0.1 * ring_, 1.45 + math.sin(a) * (R - 0.45)), (0, math.pi / 2 - a, 0)))
    s.append(S(1.0, (0, 0.1, 1.3), BR, (1.0, 1.05, 1.0), sub=3))
    for sx in (-1, 1):
        s.append(S(0.62, (sx * 0.92, 0.2, 1.3), BD, (0.3, 1.0, 0.75), sub=2, rot=(0.25, 0, 0)))
        s.append(C(0.07, 0.5, (sx * 0.38, 0.1, 0.25), ORANGE, seg=6, bv=0))
        s += [B(0.09, 0.4, 0.07, (sx * 0.38 + k * 0.13, -0.08, 0.04), ORANGE, (0, 0, -k * 0.5), bv=0) for k in (-1, 0, 1)]
    at = (0, -0.62, 1.75)
    h = [T([(0, -0.5, 1.6), (0, -0.85, 2.15), (0, -0.85, 2.7)], lambda u: 0.34 - 0.1 * u, 0xc8604a, seg=9, steps=8), S(0.36, (0, -0.92, 2.85), 0xc8604a, sub=2)]
    h.append(P(cyl(0.13, 0.36, (0, -1.38, 2.78), (math.pi / 2, 0, 0), r2=0.01, seg=6, bevel=0), YEL))
    for sx in (-1, 1):
        h += [S(0.13, (sx * 0.16, -1.2, 2.97), WHITE, sub=1), S(0.06, (sx * 0.15, -1.32, 2.96), BLACK, sub=1)]
        # antlers: branches and tape
        h.append(T([(sx * 0.14, -0.88, 3.15), (sx * 0.45, -0.88, 3.65), (sx * 0.5, -0.88, 4.2)], 0.06, 0xb88a56, seg=5, steps=5))
        h.append(T([(sx * 0.42, -0.88, 3.58), (sx * 0.82, -0.88, 3.85)], 0.05, 0xb88a56, seg=5, steps=2))
        h.append(T([(sx * 0.48, -0.88, 3.9), (sx * 0.2, -0.88, 4.2)], 0.045, 0xb88a56, seg=5, steps=2))
    h.append(P(torus(0.37, 0.03, (0, -0.95, 2.82), (0.12, 0, 0), seg=12, ring=4), WHITE))
    h.append(S(0.17, (0, -1.50, 2.80), RED, sub=2))           # and the nose, on a string
    mv = [Mover('head', h, at, 'peek', ax='z', amp=0.16, amp2=0.5, speed=1.1, sh=1)]
    s.append(moved(sign([('I AM A', 0.3), ('REINDEER', 0.42)], 0.4, CREAM, RED, edge=DKWOOD, post_h=0.75, tilt=-0.08), (1.65, -1.35, 0), (0, 0, -0.18)))
    return group('nov_turkey', s, movers=mv, snow_kw=None, scale=0.91)


def nov_board():
    """How long is left? The board has stopped being specific."""
    s = [B(4.4, 0.4, 2.7, (0, 0.6, 2.75), 0x22305c, bv=0.12), B(4.6, 0.3, 2.9, (0, 0.68, 2.75), GOLD, bv=0.12)]
    for sx in (-1, 1):
        s.append(banded(0.17, 1.5, (RED, WHITE), 5, 8, loc=(sx * 1.6, 0.65, 0)))
    s.append(TX('DAYS TO CHRISTMAS', 0.34, WHITE, (0, 0.38, 3.68)))
    s.append(B(3.9, 0.08, 1.25, (0, 0.40, 2.72), 0x141b34, bv=0.03))
    gl = [TX('NOT', 0.58, 0xff4a30, (0, 0.34, 3.0), glow='glow3'), TX('ENOUGH', 0.58, 0xff4a30, (0, 0.34, 2.42), glow='glow3')]
    s.append(TX('PLEASE PANIC IN AN ORDERLY LINE', 0.17, YEL, (0, 0.38, 1.72)))
    pts = arc((-2.25, 0.45, 4.2), (2.25, 0.45, 4.2), 10) + [(-2.25, 0.45, 1.6 + 0.65 * i) for i in range(4)] + [(2.25, 0.45, 1.6 + 0.65 * i) for i in range(4)]
    gl.append(bulbs(pts, 0.09, (0xffd27a,)))
    # the clock on top wants to leave
    at = (0, 0.6, 4.25)
    ck = [P(cyl(0.62, 0.34, (0, 0.6, 4.95), (math.pi / 2, 0, 0), seg=16, bevel=0.05), RED), P(cyl(0.52, 0.05, (0, 0.41, 4.95), (math.pi / 2, 0, 0), seg=16, bevel=0), CREAM), B(0.07, 0.04, 0.42, (0, 0.36, 5.12), BLACK, bv=0), B(0.07, 0.04, 0.32, (-0.11, 0.36, 5.05), BLACK, (0, -0.7, 0), bv=0)]
    for sx in (-1, 1):
        ck += [S(0.27, (sx * 0.42, 0.6, 5.55), GOLD, (1, 0.8, 0.75), sub=1, rot=(0, sx * 0.6, 0)), T([(sx * 0.3, 0.6, 4.5), (sx * 0.5, 0.6, 4.25)], 0.06, GOLD, seg=5, steps=2)]
    mv = [Mover('clock', ck, at, 'shake', ax='y', amp=0.13, speed=34, sh=1)]
    s.append(moved(crate(0.9, 0.9, 0.7), (-1.3, -0.9, 0), (0, 0, 0.25)))
    s.append(TX('?', 0.4, RED, (-1.28, -1.42, 0.35), (math.pi / 2, 0, 0.25)))
    return group('nov_board', s, glows=gl, movers=mv, snow_kw=dict(tris=130, thick=0.1, slope=0.85))


def nov_table():
    """Thanks. For what, the cards do not say."""
    s = [B(6.0, 1.9, 0.14, (0, 0.3, 1.25), WHITE, bv=0.04), B(6.05, 0.08, 0.65, (0, -0.66, 0.98), 0xd8622a, bv=0.02)]
    s += [slab_ for slab_ in [P(slab([(-0.4, 0), (0.4, 0), (0, -0.45)], 0.05, (-2.5 + i * 1.0, -0.72, 1.0), bevel=0), (YEL, CRIMSON)[i % 2]) for i in range(6)]]
    for sx in (-1, 1):
        for y in (-0.3, 0.95):
            s.append(B(0.16, 0.16, 1.2, (sx * 2.7, y, 0.6), WOOD, bv=0.03))
    # the main course is missing. there is a note
    s.append(C(0.85, 0.09, (0, 0.2, 1.36), STEEL, seg=16))
    s += [S(0.2, (math.cos(a) * 0.68, 0.2 + math.sin(a) * 0.62, 1.47), LIME, (1.1, 1.1, 0.4), sub=1) for a in [i / 7 * math.tau for i in range(7)]]
    s.append(moved(J([B(0.85, 0.05, 0.6, (0, 0, 0.3), PAPER, bv=0), TX('GONE', 0.21, RED, (0, -0.02, 0.41)), TX('NORTH', 0.17, NAVY, (0, -0.02, 0.17))]), (0, 0.15, 1.42), (-0.2, 0, 0.05)))
    for i, (x, c) in enumerate(((-2.2, 0xd98a3a), (2.2, 0x7a2f4a))):
        s.append(L([(0, 0), (0.55, 0), (0.62, 0.16), (0.45, 0.24), (0, 0.26)], c, 14, loc=(x, 0.25, 1.33)))
        s.append(P(torus(0.55, 0.08, (x, 0.25, 1.50), seg=14, ring=5), 0xe8bf80))
    gl = []
    mv = []
    for i, x in enumerate((-1.25, 1.25)):
        s.append(moved(candle(0.12, 0.8, CRIMSON, True, i), (x, 0.4, 1.32)))
        mv.append(Mover('f%d' % i, [moved(flame(0.34), (x, 0.4, 2.2))], (x, 0.4, 2.2), 'flick', shade=False, amp=0.25, speed=9))
    pk, _ = pumpkin(0.4, ORANGE, 0, 2, 7)
    s.append(moved(pk, (-0.0, 0.95, 1.33)))
    for i in range(4):
        s.append(moved(chair(0.85, 0.75, 1.75, WOOD, (CRIMSON, 0xd8622a)[i % 2]), (-2.25 + i * 1.5, 1.7, 0)))
    s.append(moved(chair(0.85, 0.75, 1.75, WOOD, CRIMSON), (1.6, -1.6, 0.4), (math.pi / 2, 0, 0.5)))
    return group('nov_table', s, glows=gl, movers=mv, scale=0.93)


# ================================================================== DECEMBER: more. no, more than that
WARMS = (0xffd27a, 0xffb84a)
PARTY = (0xff3a2a, 0xffc02a, 0x38d060, 0x3a8cff, 0xff5ab4)


def dec_gifts():
    """The mountain of presents. It is mostly boxes, and it blinks."""
    rng = random.Random(12)
    s, gl = [], []
    plan = [(-1.35, 0.5, 0, 1.5, CRIMSON, GOLD), (0.35, 0.7, 0, 1.8, 0x157a48, WHITE), (1.75, 0.2, 0, 1.15, PURPLE, YEL), (-0.55, -1.05, 0, 1.0, SKY, WHITE), (0.75, -1.15, 0, 0.85, HOT, GOLD), (-1.75, -1.0, 0, 0.7, YEL, RED),
            (-0.5, 0.7, 1.6, 1.25, WHITE, RED), (0.95, 0.65, 1.72, 0.9, YEL, CRIMSON), (0.0, 0.7, 2.75, 0.85, HOT, WHITE)]
    for x, y, z, w, c, rb in plan:
        s.append(moved(gift(w, w, w * 0.92, c, rb), (x, y, z), (0, 0, rng.uniform(-0.25, 0.25))))
    pts = []
    for (a, b, n) in (((-2.0, -0.35, 1.45), (0.0, -0.05, 2.7), 9), ((0.0, 0.05, 3.1), (1.6, -0.35, 1.2), 9), ((-1.9, -1.5, 0.15), (2.0, -1.75, 0.15), 14)):
        pts += arc(a, b, n, 0.25)
    gl.append(bulbs(pts, 0.095, PARTY))
    at = (0.0, 0.7, 3.62)
    st = []
    for i in range(10):
        a = math.pi / 2 + i / 10 * math.tau
        r_ = 0.62 if i % 2 == 0 else 0.27
        st.append((math.cos(a) * r_, math.sin(a) * r_))
    mv = [Mover('star', [G(moved(slab(st, 0.16, bevel=0), (0, 0.7, 4.25)), 0xffd86a, 'glow3')], (0, 0.7, 4.25), 'spin', ax='z', speed=1.1, shade=False)]
    s.append(moved(join([board(1.5, 0.42, CREAM, RED), TX('FRAGILE-ISH', 0.2, RED, (0, -0.05, 0))]), (-0.55, -1.62, 0.55), (0, 0.08, 0)))
    return group('dec_gifts', s, glows=gl, movers=mv, snow_kw=dict(tris=170, thick=0.09, slope=0.85))


def dec_neon():
    """HO. HO. HO. Terms apply."""
    s = [B(5.0, 0.18, 1.75, (0, 0.6, 3.0), 0x2b2348, bv=0.06), B(5.0, 0.18, 0.5, (0, 0.6, 1.72), CRIMSON, bv=0.05), TX('NO REFUNDS', 0.34, WHITE, (0, 0.49, 1.72))]
    for sx in (-1, 1):
        s.append(banded(0.18, 4.2, (RED, WHITE), 11, 9, loc=(sx * 2.45, 0.6, 0)))
        s.append(S(0.28, (sx * 2.45, 0.6, 4.3), GOLD, sub=2))
    gl = [TX('HO', 0.95, 0xff4a6a, (-1.55, 0.48, 3.0), glow='glow3'), TX('HO', 0.95, 0x5dff8a, (0, 0.48, 3.0), glow='glow3')]
    pts = arc((-2.45, 0.45, 4.05), (2.45, 0.45, 4.05), 17, 0.0) + arc((-2.4, 0.45, 2.02), (2.4, 0.45, 2.02), 17, 0.0)
    gl.append(bulbs(pts, 0.085, WARMS))
    at = (1.55, 0.6, 3.85)
    mv = [Mover('ho', [moved(TX('HO', 0.95, 0xffd86a, (0, 0, 0), glow='glow3'), (1.55, 0.44, 3.0), (0, 0.0, 0))], at, 'sway', ax='y', amp=0.22, speed=1.9, shade=False)]
    s.append(moved(gift(0.9, 0.9, 0.8, GOLD, CRIMSON), (-1.5, -0.3, 0), (0, 0, 0.3)))
    s.append(moved(gift(0.7, 0.7, 0.7, SKY, WHITE), (1.5, -0.2, 0), (0, 0, -0.2)))
    return group('dec_neon', s, glows=gl, movers=mv, snow_kw=dict(tris=150, thick=0.12, slope=0.8))


def wire(points, r=0.035, col=0xffcf7a, seg=4, steps=None):
    return G(tube(points, r, seg=seg, steps=steps or max(2, len(points) * 2)), col, 'glow3')


def dec_deer():
    """Reindeer made of light. They work for exposure."""
    s, gl, mv = [], [], []
    def deer(x, y, k, col, head_down=False):
        q = []
        W = lambda pts, r=0.045: q.append(G(tube(pts, r, seg=4, steps=max(2, len(pts) * 2)), col, 'glow3'))
        for sy in (-0.24, 0.24):
            W([(-0.85, sy, 1.35), (-0.3, sy, 1.42), (0.45, sy, 1.40), (0.8, sy, 1.62)])
            W([(-0.85, sy, 1.35), (-0.75, sy, 0.95), (-0.1, sy, 0.86), (0.55, sy, 0.95), (0.8, sy, 1.62)])
            W([(-0.78, sy, 1.0), (-0.95, sy, 0.55), (-0.85, sy, 0.0)])
            W([(0.55, sy, 1.0), (0.62, sy, 0.5), (0.58, sy, 0.0)])
        for xx, z0, z1 in ((-0.8, 1.0, 1.36), (-0.3, 0.88, 1.42), (0.2, 0.88, 1.41), (0.6, 1.0, 1.5)):
            W([(xx, -0.24, z0), (xx, 0.24, z0), (xx, 0.24, z1), (xx, -0.24, z1), (xx, -0.24, z0)], 0.035)
        W([(-0.86, 0, 1.36), (-1.1, 0, 1.5)])
        hx, hz = (1.45, 0.75) if head_down else (1.25, 2.35)
        W([(0.8, -0.14, 1.55), (hx - 0.15, -0.1, hz)])
        W([(0.8, 0.14, 1.55), (hx - 0.15, 0.1, hz)])
        W([(hx - 0.2, 0, hz + 0.16), (hx + 0.2, 0, hz + 0.12), (hx + 0.48, 0, hz - 0.08), (hx + 0.2, 0, hz - 0.18), (hx - 0.2, 0, hz - 0.12), (hx - 0.2, 0, hz + 0.16)])
        for sy in (-1, 1):
            W([(hx - 0.1, sy * 0.08, hz + 0.15), (hx - 0.25, sy * 0.35, hz + 0.65), (hx - 0.05, sy * 0.45, hz + 1.05)], 0.035)
            W([(hx - 0.22, sy * 0.3, hz + 0.55), (hx + 0.12, sy * 0.36, hz + 0.72)], 0.03)
        q.append(G(ball(0.12, (hx + 0.5, 0, hz - 0.06), sub=1), 0xff2a1a, 'bulb'))
        o = join(q)
        return moved(o, (x, y, 0.06), (0, 0, 0), k)
    gl.append(deer(-1.3, 0.7, 1.45, 0xffcf7a))
    gl.append(deer(0.9, -0.95, 1.15, 0xbfe4ff, True))
    s.append(moved(sign([('PAID IN', 0.28), ('EXPOSURE', 0.34)], 0.3, CREAM, RED, edge=RED, post_h=0.55, tilt=0.05), (-2.0, -1.6, 0), (0, 0, 0.15)))
    for x, y in ((-2.6, 0.9), (2.7, 0.9), (2.5, -1.8)):
        s.append(L([(0, 0), (0.55, 0.05), (0.45, 0.25), (0, 0.4)], WHITE, 9, loc=(x, y, 0)))
    return group('dec_deer', s, glows=gl, snow_kw=None)


def dec_tree():
    """A tree with more bulbs than tree."""
    rng = random.Random(5)
    s, pts = [C(0.3, 0.8, (0, 0, 0.4), DKWOOD, seg=8)], []
    tiers = ((0.6, 1.85, 1.7), (1.65, 1.5, 1.5), (2.65, 1.12, 1.35), (3.55, 0.75, 1.3))
    for i, (z, r_, h) in enumerate(tiers):
        c = lathe([(0, 0.18), (r_ * 0.75, 0.10), (r_, 0), (r_ * 0.55, h * 0.45), (0, h)], 14)
        warp(c, lambda co, r_=r_: Vector((co.x, co.y, co.z - 0.10 * (1 + math.cos(math.atan2(co.y, co.x) * 7)) * (math.hypot(co.x, co.y) / r_) ** 3)))
        s.append(moved(smooth(P(c, 0x1c7f4a, top=0x3aa866, bottom=0x125a38), 180), (0, 0, z), (0, 0, i * 0.4)))
        n = 11 - 2 * i
        for k in range(n):
            a = k / n * math.tau + i
            pts.append((math.cos(a) * r_ * 0.99, math.sin(a) * r_ * 0.99, z + 0.02))
            if k % 2 == 0:
                pts.append((math.cos(a + 0.3) * r_ * 0.64, math.sin(a + 0.3) * r_ * 0.64, z + h * 0.42))
    gl = [bulbs(pts, 0.11, PARTY)]
    st = []
    for i in range(10):
        a = math.pi / 2 + i / 10 * math.tau
        r_ = 0.55 if i % 2 == 0 else 0.23
        st.append((math.cos(a) * r_, math.sin(a) * r_))
    mv = [Mover('star', [G(moved(slab(st, 0.14, bevel=0), (0, 0, 5.2)), 0xffe08a, 'glow3')], (0, 0, 5.2), 'spin', ax='z', speed=0.9, shade=False)]
    for i, (x, y, w, c, rb) in enumerate(((-1.5, -1.0, 0.8, CRIMSON, GOLD), (1.4, -1.2, 0.95, BLUE, WHITE), (0.2, -1.75, 0.6, YEL, RED))):
        s.append(moved(gift(w, w, w * 0.9, c, rb), (x, y, 0), (0, 0, 0.3 * i - 0.2)))
    return group('dec_tree', s, glows=gl, movers=mv, snow_kw=dict(tris=260, thick=0.13, slope=0.62))


month('oct', (oct_bones, oct_pumpkins, oct_graves))
month('nov', (nov_turkey, nov_board, nov_table))
month('dec', (dec_gifts, dec_neon, dec_deer, dec_tree))

finish('life_season_q4', MONTHS, only='_'.join(ONLY) if ONLY else None)
