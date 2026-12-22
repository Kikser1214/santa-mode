"""
The year's decorations, July to September. Nodes: jul_*, aug_*, sep_* (PLAN in src/assets/life/seasons.ts).

    node tools/art.mjs life_season_q3            build all three months and export
    node tools/art.mjs life_season_q3 jul        build one month, preview only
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


# ================================================================== JULY: Christmas in July, without Christmas
def jul_flamingo():
    """Four metres of flamingo in a paddling pool. The pool is ice. Nobody told the flamingo."""
    s = [moved(ring(2.35, 0.36, (SKY, WHITE), 16, 24, 7), (0, 0.1, 0.34)), moved(ring(2.35, 0.24, (HOT, YEL), 16, 24, 6), (0, 0.1, 0.80)),
         C(2.3, 0.1, (0, 0.1, 0.5), 0xaadcf4, seg=20, bv=0)]
    for a, r_ in ((0.4, 1.7), (2.2, 1.5), (3.9, 1.9), (5.3, 1.6)):
        s.append(B(0.7, 0.5, 0.18, (math.cos(a) * r_, 0.1 + math.sin(a) * r_, 0.58), 0xe8f6ff, (0.1, 0.05, a), bv=0.05))
    at = (0, 0.1, 0.6)
    PK, PD = 0xff6fae, 0xee3a86
    f = [P(torus(0.98, 0.42, (0, 0.1, 0.95), seg=18, ring=9), PK)]
    for sx in (-1, 1):
        f.append(S(0.75, (sx * 1.15, 0.35, 1.15), PD, (0.35, 1.1, 0.62), sub=2, rot=(0.25, 0, sx * -0.15)))
    f.append(S(0.55, (0, 1.35, 1.35), PD, (0.7, 1.0, 0.8), sub=2, rot=(0.6, 0, 0)))
    f.append(T([(0, -0.85, 1.0), (0, -1.25, 1.75), (0, -0.85, 2.5), (0, -0.45, 3.1), (0, -0.75, 3.65), (0, -1.15, 3.6)], lambda u: 0.36 - 0.13 * u, PK, seg=9, steps=16))
    f.append(S(0.40, (0, -1.15, 3.62), PK, (0.92, 1.1, 0.95), sub=2))
    f.append(T([(0, -1.45, 3.62), (0, -1.85, 3.5), (0, -1.98, 3.15)], lambda u: 0.22 - 0.16 * u, CREAM, seg=7, steps=5))
    f.append(S(0.13, (0, -1.98, 3.13), BLACK, (1, 1, 1.4), sub=1))
    for sx in (-1, 1):
        f.append(S(0.12, (sx * 0.33, -1.32, 3.78), WHITE, sub=1))
        f.append(S(0.075, (sx * 0.40, -1.38, 3.78), BLACK, sub=1))
        f.append(B(0.05, 0.3, 0.07, (sx * 0.36, -1.32, 3.90), PD, (0.12, 0, 0), bv=0))
    f.append(moved(santa_hat(0.34, 0.8, 0.35), (0, -1.02, 3.92), (0.25, 0.15, 0)))
    mv = [Mover('bird', f, at, 'sway', ax='y', amp=0.07, speed=1.6, sh=1)]
    return group('jul_flamingo', s, movers=mv)


def jul_grill():
    """A clear conscience and a full plate. The sign was a legal requirement."""
    s = []
    for i in range(3):
        a = i / 3 * math.tau + 0.5
        s.append(T([(math.cos(a) * 0.95, 0.2 + math.sin(a) * 0.95, 0), (math.cos(a) * 0.45, 0.2 + math.sin(a) * 0.45, 1.2)], 0.06, IRON, seg=5, steps=2))
    s.append(moved(L([(0, 0), (0.6, 0.12), (1.0, 0.45), (1.1, 0.75), (1.0, 0.75), (0, 0.62)], CRIMSON, 16), (0, 0.2, 1.0)))
    s.append(C(1.02, 0.04, (0, 0.2, 1.72), IRON, seg=16, bv=0))
    s += [B(1.9 * math.sin(math.acos(y / 1.0)), 0.05, 0.05, (0, 0.2 + y, 1.77), STEEL, bv=0) for y in (-0.7, -0.35, 0, 0.35, 0.7)]
    for i, (x, y) in enumerate(((-0.45, -0.2), (-0.1, 0.0), (0.3, -0.15), (0.1, 0.55), (-0.4, 0.45))):
        s.append(T([(x - 0.24, y + 0.2, 1.87), (x, y + 0.17, 1.90), (x + 0.24, y + 0.2, 1.87)], 0.085, (0xb5522c, 0xc8683a)[i % 2], seg=6, steps=4))
    lid = L([(1.1, 0), (0.95, 0.42), (0.5, 0.72), (0, 0.8), (0, 0.72), (0.9, 0.0)], CRIMSON, 16)
    s.append(moved(join([lid, C(0.1, 0.16, (0, 0, 0.86), BLACK, seg=6)]), (0, 1.25, 2.05), (-1.15, 0, 0)))
    gl = [G(ball(0.7, (0, 0.2, 1.62), (1, 1, 0.13), sub=1), EMBER, 'glow3')]
    s.append(moved(sign([('100% NOT', 0.36), ('REINDEER', 0.46)], 0.4, CREAM, RED, edge=RED, post_h=0.9, tilt=0.06), (1.75, -0.9, 0), (0, 0, -0.15), 0.95))
    s.append(moved(carton(1.0, 0.8, 0.7, WHITE, WHITE, 'COAL'), (-1.75, 0.2, 0), (0, 0, 0.3)))
    s.append(moved(bottle(0.8, RED, YEL), (-1.6, 0.1, 0.7)))
    s.append(moved(bottle(0.8, YEL, RED), (-1.95, 0.35, 0.7)))
    at = (1.25, 0.2, 1.75)
    tongs = [B(0.09, 0.09, 1.0, (0, 0, -0.55), STEEL, bv=0.02), B(0.12, 0.12, 0.35, (0, 0, -0.12), WOOD, bv=0.03), B(0.34, 0.05, 0.3, (0, 0, -1.1), STEEL, bv=0.02)]
    mv = [Mover('tongs', [moved(join(tongs), at)], at, 'sway', ax='x', amp=0.3, speed=2.2)]
    for i in range(3):
        mv.append(Mover('st%d' % i, [G(ball(0.2 + 0.05 * i, (0.25 * (i - 1), 0.25, 2.2), sub=1), 0xdfe6f2, 'glow1')], (0.25 * (i - 1), 0.25, 2.2), 'steam', shade=False, rise=1.7, period=2.6, phase=i * 0.9, lo=0.3))
    return group('jul_grill', s, glows=gl, movers=mv, scale=0.93)


def jul_ice():
    """An ice cream stand at the north pole. The business plan won a prize."""
    s = [B(3.3, 1.7, 1.25, (0, 0.5, 0.63), WHITE, bv=0.07)]
    for i in range(6):
        s.append(B(0.27, 0.06, 1.1, (-1.4 + i * 0.56, -0.37, 0.65), (SKY, PINK)[i % 2], bv=0.01))
    s.append(B(3.6, 2.0, 0.12, (0, 0.45, 1.32), PALEWOOD, bv=0.04))
    for sx in (-1, 1):
        for y in (-0.35, 1.25):
            s.append(post(1.9, 0.07, WHITE, (sx * 1.6, y, 1.3)))
    aw = sheet(3.8, 2.2, 12, 1, thick=0.06)
    stripes(P(aw, PINK), (PINK, WHITE), 0.32, axis=0, offset=1.9)
    s.append(moved(aw, (0, 1.45, 3.55), (-math.pi / 2 + 0.28, 0, 0)))
    s.append(moved(board(2.3, 0.44, CREAM, HOT), (0, -0.72, 2.72)))
    s.append(TX('ICE. CREAM.', 0.3, HOT, (0, -0.77, 2.72)))
    for i, c in enumerate((0xff9ec2, 0xfff3d0, 0x9ae0c0, 0x8a5a38)):
        s.append(C(0.3, 0.2, (-1.05 + i * 0.7, 0.2, 1.45), STEEL, seg=10))
        s.append(S(0.27, (-1.05 + i * 0.7, 0.2, 1.56), c, sub=1))
    s.append(moved(sign([('CUSTOMERS TODAY', 0.2), ('0', 0.55)], 0.3, YEL, NAVY, edge=NAVY, post_h=0.55, tilt=0.05), (2.35, -1.25, 0), (0, 0, -0.2)))
    cone = [L([(0.03, 0), (0.55, 1.35), (0.45, 1.35), (0, 1.2)], 0xdc9a4c, 10)]
    for z, r_, c in ((1.45, 0.62, 0xff9ec2), (2.05, 0.52, 0xfff3d0), (2.55, 0.40, 0x9ae0c0)):
        cone.append(S(r_, (0, 0, z), c, (1, 1, 0.9), sub=2))
    cone.append(S(0.13, (0, 0, 3.0), RED, sub=1))
    at = (-2.75, -0.5, 0.05)
    mv = [Mover('cone', [moved(join(cone), at)], at, 'sway', ax='y', amp=0.06, speed=1.4, sh=1)]
    return group('jul_ice', s, movers=mv)


# ================================================================== AUGUST: the sale. prices have never been this
def tag(w, h, col, lines, hole=True):
    pts = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h * 0.28), (w * 0.22, h / 2), (-w * 0.22, h / 2), (-w / 2, h * 0.28)]
    p = [P(slab(pts, 0.12, bevel=0.03, seg=1), col)]
    if hole:
        p.append(P(torus(0.13, 0.045, (0, -0.06, h * 0.38), (math.pi / 2, 0, 0), seg=10, ring=5), GOLD))
    for t, sz, c, x, z in lines:
        p.append(TX(t, sz, c, (x, -0.075, z)))
    return p


def aug_sale():
    """Everything must go up."""
    s = [banded(0.14, 4.3, (YEL, RED), 9, 8, loc=(-1.55, 0.6, 0)), P(cyl(0.09, 3.2, (0.0, 0.6, 4.15), (0, math.pi / 2, 0), seg=8, bevel=0), RED), S(0.2, (-1.55, 0.6, 4.35), YEL, sub=1)]
    at = (0.45, 0.55, 4.1)
    t = tag(2.3, 2.9, RED, [('WAS', 0.3, WHITE, -0.55, 0.42), ('$5', 0.5, WHITE, 0.42, 0.42), ('NOW', 0.42, YEL, 0, -0.25), ('$10', 0.95, YEL, 0, -0.92)])
    t.append(B(0.95, 0.05, 0.09, (0.42, -0.1, 0.42), BLACK, (0, -0.25, 0), bv=0))
    mv = [Mover('tag', [moved(join(t), (0.45, 0.55, 2.6)), string((0.45, 0.5, 3.7), (0.45, 0.6, 4.15), 0.03, GOLD)], at, 'sway', ax='y', amp=0.12, speed=1.5, sh=1)]
    # the bargain bin
    s.append(B(2.6, 1.3, 0.85, (0.5, -1.2, 0.43), YEL, bv=0.05))
    s.append(moved(board(2.3, 0.5, RED), (0.5, -1.9, 0.48)))
    s.append(TX('2 FOR THE PRICE OF 3', 0.19, WHITE, (0.5, -1.95, 0.48)))
    rng = random.Random(8)
    for i in range(8):
        w = rng.uniform(0.4, 0.62)
        s.append(moved(gift(w, w, w * 0.9, rng.choice((SKY, HOT, LIME, PURPLE, WHITE, TEAL)), rng.choice((GOLD, WHITE, RED)), bow=i % 2 == 0), (-0.45 + 0.63 * (i % 4), -1.45 + 0.5 * (i // 4), 0.75 + rng.uniform(0, 0.15)), (rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3), rng.uniform(0, 1.5))))
    return group('aug_sale', s, movers=mv)


def aug_tube():
    """The tube man. He has seen the prices and cannot stop screaming."""
    s = [C(0.62, 0.55, (0, 0.2, 0.28), BLACK, seg=12), P(torus(0.62, 0.09, (0, 0.2, 0.52), seg=14, ring=5), YEL)]
    s.append(moved(sign([('EVERYTHING', 0.32), ('MUST GO UP', 0.32)], 0.4, WHITE, RED, edge=RED, post_h=0.75, tilt=-0.05), (1.45, -1.2, 0), (0, 0, -0.12)))
    s.append(moved(gift(0.9, 0.9, 0.8, HOT, WHITE), (-1.4, -0.6, 0), (0, 0, 0.3)))
    s.append(moved(gift(0.65, 0.65, 0.6, SKY, YEL), (-1.35, -0.6, 0.95), (0, 0, 0.7)))
    at = (0, 0.2, 0.55)
    q = [(0, 0.2, 0.5), (0.12, 0.2, 1.4), (-0.12, 0.2, 2.5), (0.05, 0.15, 3.4), (0.35, 0.1, 4.2), (0.65, 0.05, 4.75)]
    b = [T(q, 0.42, RED, seg=10, steps=16)]
    for i, p in enumerate(((0.12, 0.2, 1.45), (-0.10, 0.2, 2.35))):
        b.append(P(torus(0.42, 0.07, p, seg=12, ring=5), WHITE))
    for sx in (-1, 1):
        b.append(T([(sx * 0.3, 0.15, 3.0), (sx * 1.0, 0.1, 3.5 + 0.2 * sx), (sx * 1.35, 0.1, 4.2), (sx * 1.8, 0.1, 4.35 + 0.35 * sx)], lambda u: 0.2 - 0.05 * u, RED, seg=7, steps=9))
        for k in range(3):
            b.append(T([(sx * 1.8, 0.1, 4.35 + 0.35 * sx), (sx * (2.0 + 0.1 * k), 0.1, 4.6 + 0.35 * sx - 0.15 * k)], 0.05, YEL, seg=4, steps=2))
        b.append(S(0.15, (0.30 + sx * 0.18, -0.30, 4.25), WHITE, sub=1))
        b.append(S(0.08, (0.30 + sx * 0.20, -0.42, 4.27), BLACK, sub=1))
    b.append(S(0.24, (0.20, -0.25, 3.82), BLACK, (1, 0.5, 1.2), sub=2))
    b.append(S(0.42, (0.16, -0.12, 3.50), WHITE, (0.95, 0.75, 0.75), sub=2))
    for i in range(6):
        b.append(T([(0.65, 0.05, 4.7), (0.8 + 0.12 * i, 0.05 + 0.1 * (i % 3 - 1), 5.25 - 0.09 * i)], 0.045, YEL, seg=4, steps=2))
    mv = [Mover('man', b, at, 'sway', ax='y', amp=0.26, speed=4.2, amp2=0.14, speed2=6.7, sh=1)]
    return group('aug_tube', s, movers=mv)


def aug_till():
    """The checkout. One till open, six fees."""
    s = [B(3.2, 1.3, 1.25, (0, 0.5, 0.63), NAVY, bv=0.08), B(3.4, 1.5, 0.12, (0, 0.5, 1.3), CREAM, bv=0.04)]
    s += [B(1.2, 0.9, 0.7, (-0.7, 0.5, 1.7), STEEL, bv=0.1), B(1.2, 0.5, 0.65, (-0.7, 0.8, 2.3), STEEL, (0.25, 0, 0), bv=0.08), B(1.35, 0.55, 0.28, (-0.7, 0.0, 1.5), SLATE, bv=0.04)]
    gl = [TX('+100%', 0.33, 0x5dff8a, (-0.7, 0.50, 2.36), (math.pi / 2 + 0.0, 0, 0), glow='glow3')]
    for r in range(2):
        for c in range(4):
            s.append(B(0.18, 0.12, 0.16, (-1.08 + 0.25 * c, 0.02, 1.62 + 0.24 * r), (RED if c == 3 else WHITE), bv=0.03))
    lines = ['GIFT  5', 'BAG FEE  5', 'FEE FEE  5', 'SMILE  3', 'TIP?']
    rec = [B(1.05, 0.05, 2.2, (0, 0, -1.1), WHITE, bv=0)]
    rec += [TX(l, 0.19, RED if i in (2, 4) else NAVY, (0, -0.01, -0.35 - 0.38 * i), depth=0.03) for i, l in enumerate(lines)]
    at = (0.75, -0.32, 2.45)
    s.append(B(0.09, 0.09, 1.2, (1.35, -0.25, 1.95), IRON, bv=0))
    s.append(B(1.4, 0.09, 0.09, (0.75, -0.25, 2.5), IRON, bv=0))
    mv = [Mover('rec', [moved(join(rec), at)], at, 'sway', ax='x', amp=0.09, speed=1.8, sh=1)]
    for sx in (-1, 1):
        s.append(post(1.1, 0.06, GOLD, (sx * 1.7, -1.7, 0)))
        s.append(S(0.11, (sx * 1.7, -1.7, 1.15), GOLD, sub=1))
        s.append(C(0.25, 0.06, (sx * 1.7, -1.7, 0.03), GOLD, seg=10, bv=0))
    s.append(T(arc((-1.7, -1.7, 1.0), (1.7, -1.7, 1.0), 9, 0.4), 0.06, CRIMSON, seg=6, steps=10))
    return group('aug_till', s, glows=gl, movers=mv)


# ================================================================== SEPTEMBER: back to school. median age: 340
def desk(col=SKY):
    return join([B(1.0, 0.65, 0.09, (0, 0, 0.72), PALEWOOD, bv=0.03), B(0.8, 0.45, 0.1, (0, 0.75, 0.42), col, bv=0.03), B(0.8, 0.09, 0.4, (0, 0.98, 0.75), col, bv=0.03)]
                + [B(0.07, 0.07, 0.7, (sx * 0.42, y, 0.35), IRON, bv=0) for sx in (-1, 1) for y in (-0.22, 0.25)] + [B(0.07, 0.07, 0.42, (sx * 0.32, 0.85, 0.2), IRON, bv=0) for sx in (-1, 1)])


def sep_class():
    """Economics, first lesson."""
    s = [B(4.3, 0.16, 2.3, (0, 1.1, 2.35), 0x24523f, bv=0.02), B(4.5, 0.12, 0.14, (0, 1.05, 3.52), WOOD, bv=0.03), B(4.5, 0.3, 0.12, (0, 0.98, 1.17), WOOD, bv=0.03)]
    for sx in (-1, 1):
        s.append(B(0.14, 0.14, 3.5, (sx * 2.2, 1.12, 1.75), WOOD, bv=0.03))
    s += [TX('2 GIFTS + 2 GIFTS', 0.36, WHITE, (0, 0.98, 3.05)), TX('= 3 GIFTS', 0.5, YEL, (0, 0.98, 2.4)), TX('(FEES)', 0.32, 0xffa0b8, (0.9, 0.98, 1.72))]
    s += [B(0.3, 0.12, 0.1, (-1.3 + i * 0.4, 0.9, 1.28), c, bv=0.02) for i, c in enumerate((WHITE, YEL, PINK))]
    s.append(moved(desk(SKY), (-0.85, -1.15, 0)))
    s.append(moved(desk(HOT), (0.95, -1.05, 0), (0, 0, -0.1)))
    s.append(J([S(0.2, (0, 0, 0.17), RED, (1, 1, 0.9), sub=2), B(0.03, 0.03, 0.14, (0, 0, 0.4), DKWOOD, bv=0), S(0.08, (0.08, 0, 0.42), LIME, (1.3, 0.5, 0.4), sub=1)], (-0.9, -1.2, 0.76)))
    s.append(J([B(0.55, 0.42, 0.1, (0, 0, 0.05), PURPLE, bv=0.02), B(0.5, 0.38, 0.1, (0.02, 0, 0.15), LIME, bv=0.02)], (1.0, -1.1, 0.76), (0, 0, 0.3)))
    # the corner, for whoever asked about wages
    s.append(moved(join([C(0.32, 0.08, (0, 0, 0.75), WOOD, seg=10)] + [post(0.75, 0.05, WOOD, (math.cos(a) * 0.22, math.sin(a) * 0.22, 0)) for a in (0.3, 2.4, 4.5)]), (2.3, -0.1, 0)))
    at = (2.3, -0.1, 0.8)
    dun = [moved(banded(0.34, 1.1, (WHITE, CREAM), 4, 10, r2=0.02), at), TX('D', 0.42, RED, (2.3, -0.36, 1.12))]
    mv = [Mover('hat', dun, at, 'sway', ax='y', amp=0.12, speed=2.0, sh=1)]
    return group('sep_class', s, movers=mv)


def sep_books():
    """Books, a pencil, an apple with something living in it. The syllabus is one page: GIFTS."""
    s = []
    z = 0
    for i, (w, d, h, c, t, a) in enumerate(((3.0, 2.1, 0.62, CRIMSON, 'GIFTS 101', 0.05), (2.8, 2.0, 0.55, BLUE, 'KNOTS', -0.12), (2.4, 1.8, 0.5, 0x1f9a52, 'NOT ASKING', 0.12))):
        bk = [B(w, d, 0.09, (0, 0, 0.045), c, bv=0.02), B(w, d, 0.09, (0, 0, h - 0.045), c, bv=0.02), B(w - 0.14, d - 0.2, h - 0.12, (0, 0.04, h / 2), PAPER, bv=0), B(w, 0.12, h, (0, -d / 2 + 0.02, h / 2), c, bv=0.04),
              TX(t, h * 0.62, YEL, (0, -d / 2 - 0.05, h / 2))]
        s.append(J(bk, (-0.3 + 0.1 * i, 0.4, z), (0, 0, a)))
        z += h
    ap = L([(0, 0.12), (0.35, 0), (0.72, 0.32), (0.76, 0.75), (0.5, 1.12), (0.15, 1.10), (0, 0.98)], RED, 14, sp=10)
    s.append(moved(join([ap, T([(0, 0, 1.0), (0.05, 0, 1.3), (0.15, 0, 1.45)], 0.05, DKWOOD, seg=5, steps=3), S(0.26, (0.35, 0, 1.36), LIME, (1.3, 0.55, 0.25), sub=1, rot=(0, -0.4, 0)), C(0.17, 0.06, (0.3, -0.62, 0.7), DKCHOC, seg=8, rot=(math.pi / 2, 0, 0.42), bv=0)]), (-0.35, 0.4, z)))
    at = (-0.02, -0.2, z + 0.70)
    worm = [T([(-0.05, 0.05, z + 0.7), (0.05, -0.22, z + 0.72), (0.08, -0.36, z + 0.98)], 0.11, LIME, seg=7, steps=6), S(0.16, (0.08, -0.38, z + 1.08), LIME, sub=1)]
    worm += [S(0.055, (0.08 + sx * 0.08, -0.51, z + 1.13), BLACK, sub=1) for sx in (-1, 1)]
    worm.append(moved(party_hat(0.12, 0.3, (HOT, YEL)), (0.08, -0.36, z + 1.2)))
    mv = [Mover('worm', worm, at, 'sway', ax='y', amp=0.3, speed=2.4)]
    # the pencil, in the snow like a javelin
    pen = [C(0.2, 2.6, (0, 0, 1.75), YEL, seg=6, bv=0), C(0.2, 0.2, (0, 0, 3.15), STEEL, seg=8, bv=0), C(0.19, 0.28, (0, 0, 3.38), PINK, seg=8), C(0.02, 0.45, (0, 0, 0.25), 0xf0cf9a, r2=0.2, seg=6, bv=0)]
    s.append(J(pen, (2.0, 0.5, 0.0), (0.12, 0.28, 0)))
    s.append(moved(sign([('BACK TO', 0.3), ('SCHOOL', 0.42), ('AGES 340+', 0.2)], 0.4, CREAM, BLUE, edge=BLUE, post_h=0.6, tilt=-0.05), (1.95, -1.7, 0), (0, 0, -0.15), 0.85))
    return group('sep_books', s, movers=mv, scale=0.87)


def sep_bus():
    """The school bus. It has runners, a stop sign and no seat belts."""
    Y = 0xffbe1e
    s = [B(5.0, 1.9, 1.9, (0.1, 0.3, 1.65), Y, bv=0.16, seg=2), B(1.2, 1.75, 1.0, (-2.75, 0.3, 1.2), Y, bv=0.16, seg=2), B(5.1, 1.96, 0.12, (0.05, 0.3, 1.15), BLACK, bv=0), B(5.1, 1.96, 0.08, (0.05, 0.3, 0.92), BLACK, bv=0)]
    s.append(B(4.7, 1.7, 0.12, (0.1, 0.3, 2.63), WHITE, bv=0.05))
    for i in range(5):
        s.append(B(0.66, 0.06, 0.62, (-1.55 + i * 0.86, -0.67, 2.05), 0x8fd0f0, bv=0.02))
        if i in (0, 2, 3):      # tired faces with hats
            x = -1.55 + i * 0.86
            s.append(S(0.2, (x, -0.70, 1.97), 0xf2bf96, (1, 0.7, 1), sub=1))
            s.append(C(0.17, 0.3, (x, -0.70, 2.27), (GREEN, RED, GREEN, HOT)[i], r2=0.01, seg=7, bv=0))
            s += [S(0.035, (x + sx * 0.08, -0.84, 1.99), BLACK, sub=1) for sx in (-1, 1)]
    s.append(TX('SCHOOL SLED', 0.36, BLACK, (0.35, -0.68, 1.42)))
    for y in (-0.55, 1.15):
        s.append(T([(2.5, y, 0.12), (-2.6, y, 0.12), (-3.3, y, 0.25), (-3.6, y, 0.7)], 0.09, CRIMSON, seg=6, steps=10))
        s += [B(0.1, 0.1, 0.65, (x, y, 0.42), IRON, bv=0) for x in (-2.4, -0.7, 0.9, 2.2)]
    s.append(S(0.12, (-3.35, 0.3, 1.35), RED, sub=1))
    at = (-1.95, -0.68, 1.55)
    stop = C(0.42, 0.07, (0, -0.4, 0), RED, seg=8, rot=(math.pi / 2, 0, 0), bv=0.01)
    mv = [Mover('stop', [moved(join([stop, TX('STOP', 0.24, WHITE, (0, -0.42, 0)), B(0.06, 0.4, 0.06, (0, -0.2, 0), IRON, bv=0)]), at)], at, 'sway', ax='z', amp=0.35, speed=1.6)]
    gl = [G(ball(0.12, (x, -0.7, 2.52), sub=1), 0xff3a2a, 'bulb') for x in (-2.2, 2.35)] + [G(ball(0.14, (-3.36, 0.3 + y, 1.1), (0.4, 1, 1), sub=1), 0xfff0b0, 'glow3') for y in (-0.6, 0.6)]
    return group('sep_bus', s, glows=gl, movers=mv)


month('jul', (jul_flamingo, jul_grill, jul_ice))
month('aug', (aug_sale, aug_tube, aug_till))
month('sep', (sep_class, sep_books, sep_bus))

finish('life_season_q3', MONTHS, only='_'.join(ONLY) if ONLY else None)
