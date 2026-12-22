"""
Trenchtown villas: the cabal's houses. They must shout 'crook' from 60 m up: heated forecourts with no snow on them, gold, marble,
pools that steam in the frost, the owner in gold twice life size, three sports cars, guards, searchlights.
  mansion_a  the palace of a man who has seen one picture of Versailles
  mansion_b  black glass and white boxes, helipad, infinity pool on the roof, wine cellar, no books
  mansion_c  pink marble and five golden onions; it used to be a children's hospital fund
kind 'house', style 'mansion': two chimneys each (both open).
    node tools/art.mjs city_villas [name ...]
"""
from city import *

reset()
MARBLE = 0xf4ecdf
PAVE = 0xb98f7a


def forecourt(t, w, d, x, y, c=PAVE, edge=0xf0e6d6):
    """Heated paving: a big clean shape in the snow."""
    b = t.b
    flatq(t.plain, w + 1.0, d + 1.0, x, y, 0.09, L(edge))
    flatq(t.plain, w, d, x, y, 0.12, L(c))
    if not t.lod:
        dark = scale_c(c, 0.82)
        for i in range(1, 6):
            flatq(t.plain, 0.12, d, x - w / 2 + w * i / 6, y, 0.135, dark)
        for i in range(1, 5):
            flatq(t.plain, w, 0.12, x, y - d / 2 + d * i / 5, 0.135, dark)


def gates(t, y, gap=5.0, half=14.0, c=0xf0e6d6, wall=1.7, pal='gold'):
    """Front wall with gold-topped piers and lamps."""
    b = t.b
    for sg in (-1, 1):
        L_ = half - gap / 2
        t.solid(L_, 0.45, wall, sg * (gap / 2 + L_ / 2), y, 0, c=c, snow=True)
        for k in ((0, 1) if t.lod else (0, 1, 2)):
            x = sg * (gap / 2 + L_ * k / (1 if t.lod else 2))
            t.solid(0.9, 0.9, wall + 0.8, x, y, 0, c=c)
            if not t.lod:
                t.solid(1.1, 1.1, 0.2, x, y, wall + 0.8, c=GOLD)
                b.ball(0.36, x, y, wall + 1.3, m='glow3', c=scale_c(0xffd890, 0.7), sub=1)
            b.pool(3.4, x, y - 0.4, c=0xffc070, k=0.42)


def spot(t, x, y, h, z0=0.3, c=0xffc060, k=0.5, w=3.0):
    """Uplight on the current wall frame."""
    t.uplight(w, h, x, z0, c, k, spread=1.3)


def mansion_a(b):
    t = Kit(b)
    b.footprint(19.4, 13.4)
    GOLDROOF = 0xe8b23c
    # body: a tall middle, two wings
    t.solid(9.4, 11.6, 8.6, 0, 0.6, 0, c=MARBLE, top=0xfff8ea, bottom=0xdccdb4)
    for sg in (-1, 1):
        t.solid(5.4, 9.6, 6.2, sg * 6.9, 1.0, 0, c=MARBLE, top=0xfff8ea, bottom=0xdccdb4)
        t.solid(5.9, 10.1, 0.5, sg * 6.9, 1.0, 6.2, c=GOLD)
        t.solid(5.0, 9.2, 0.35, sg * 6.9, 1.0, 6.7, c=0x9c3b4a)                # carpet on the roof. outside.
        dome(t, 1.5, sg * 6.9, -1.2, 7.0, GOLDROOF)
        b.chimney(sg * 6.9, 3.6, 6.7, 10.2, 1.5, 1.5, m='plain', c=MARBLE, crown=GOLD)
    t.solid(9.9, 12.1, 0.55, 0, 0.6, 8.6, c=GOLD)
    b.cyl(3.3, 1.3, 0, 1.0, 9.1, c=MARBLE, seg=14, snow=False)
    dome(t, 3.2, 0, 1.0, 10.3, GOLDROOF, seg=16)
    # portico
    for x in (-3.6, -1.25, 1.25, 3.6):
        column(t, x, -6.1, 0.5, 6.6, 0.42)
    t.solid(9.2, 2.2, 0.5, 0, -6.1, 0, c=0xe6d8c0)
    b.gable(2.4, 9.2, 7.1, 1.9, over=0.35, over_end=0.2, m='plain', c=GOLDROOF, wall=('plain', MARBLE), x=0, y=-6.0, axis='y', lip=False)
    # windows
    warm = (0xffc068, 0xffd088, 0xffb04e)
    for face, fx, fy, wd, n, nf, seed in (('f', -6.9, -3.8, 5.4, 2, 2, 1), ('f', 6.9, -3.8, 5.4, 2, 2, 2), ('l', -9.6, 1.0, 9.6, 4, 2, 3), ('r', 9.6, 1.0, 9.6, 4, 2, 4), ('b', 0, 6.4, 9.4, 4, 2, 5), ('f', 0, -5.2, 9.0, 4, 2, 6)):
        t.panes(face, fx, fy, wd, 0.5, 2.9 if abs(fx) > 5 else 3.7, n, 1.25, 2.0, litgrid(900 + seed, nf, n, 0.62, cols=warm), sill=0.6, frame=GOLD)
    with b.wall(0, -5.2, 0, 'f'):
        t.solid(1.9, 0.2, 3.2, 0, -0.12, 0.5, c=GOLD)
        t.plain.wallq(1.5, 2.9, 0, 1.95, -0.26, L(0x7a1f3a))
        for x in (-2.4, 2.4):
            spot(t, x, 0, 6.5)
    for sg in (-1, 1):
        with b.wall(sg * 6.9, -3.8, 0, 'f'):
            spot(t, 0, 0, 5.5, w=3.6)
    # the forecourt: a ring road round the fountain, the owner on top of it
    forecourt(t, 21, 11.4, 0, -12.6)
    t.plain.quad([(-1.0, -9.8, 0.15), (1.0, -9.8, 0.15), (1.0, -7.2, 0.15), (-1.0, -7.2, 0.15)], L(0xc2182b))
    water(t, 6.0, 6.0, 0, -13.0, 0.1, round_=True)
    t.solid(1.7, 1.7, 1.7, 0, -13.0, 0.1, c=MARBLE)
    statue(t, 0, -13.0, 1.8, 1.25, pose='rocket')
    b.pool(3.6, 0, -13.0, 1.0, c=0xffc233, k=0.6)
    sportscar(t, -7.6, -10.4, rz=-60, c=0xe0242f)
    sportscar(t, -7.4, -14.2, rz=-60, c=0xf2c230)
    sportscar(t, 7.6, -10.9, rz=62, c=0x7a3fd0)
    guard(t, -2.4, -7.6)
    guard(t, 2.4, -7.6)
    guard(t, 3.6, -18.0, rz=10)
    gates(t, -19.0, half=13.4)
    searchlight(t, -12.0, -17.2, 0.1, (0.22, 0.12))
    searchlight(t, 12.0, -17.2, 0.1, (-0.2, 0.16))
    # behind: the pool nobody swims in
    water(t, 13.0, 4.4, 0, 11.0, 0.1)
    for sg in (-1, 1):
        palm(t, sg * 9.0, 10.4, 0.1, 4.6)
        b.hedge((sg * 12.8, -16.5), (sg * 12.8, 12.5), 1.5, 1.0, pal=None)
        for y in (-6.4, 0.8, 7.6):
            b.cyl(0.9, 2.7, sg * 11.0, y, 0, c=0x3a8f58, r2=0.12, seg=7, snow=False, detail=(y < 7))
    # along the cornices
    for x0, x1, y, z in ((-9.8, -4.2, -4.1, 6.6), (4.2, 9.8, -4.1, 6.6), (-9.8, -4.95, 6.1, 6.6), (4.95, 9.8, 6.1, 6.6)):
        t.string((x0, y, z), (x1, y, z), 'gold', spacing=0.95, size=0.2, out=(0, -1 if y < 0 else 1, 0))
    for sg in (-1, 1):
        t.string((sg * 9.95, -4.0, 6.6), (sg * 9.95, 6.0, 6.6), 'gold', spacing=0.95, size=0.2, out=(sg, 0, 0))
    t.done()


def mansion_b(b):
    t = Kit(b)
    b.footprint(19.0, 14.0)
    WHITE, BLACK = 0xf4f6fa, 0x3a4266
    # three boxes, one of them hanging over the cars
    t.solid(12.6, 12.6, 3.9, 3.0, 0.4, 0, c=BLACK)
    t.solid(19.0, 9.6, 0.55, 0, 1.6, 3.9, c=WHITE)
    t.solid(18.0, 8.8, 3.3, 0, 1.6, 4.45, c=BLACK)
    t.solid(19.0, 9.6, 0.55, 0, 1.6, 7.75, c=WHITE)
    t.solid(0.5, 9.0, 3.4, -9.2, 1.6, 4.4, c=WHITE)
    t.solid(0.5, 9.0, 3.4, 9.2, 1.6, 4.4, c=WHITE)
    for sx, sy in ((-8.6, -2.6), (-8.6, 5.6), (-5.0, -2.6)):
        t.solid(0.4, 0.4, 3.9, sx, sy, 0, c=GOLD)
    warm = (0xffd9a0, 0xffc068, 0xffe6c0)
    t.panes('f', 0, -2.8, 18.0, 4.45, 3.3, 7, 2.35, 2.8, litgrid(931, 1, 7, 0.7, 0.1, cols=warm), sill=0.25)
    t.panes('b', 0, 6.0, 18.0, 4.45, 3.3, 7, 2.35, 2.8, litgrid(932, 1, 7, 0.5, 0.1, cols=warm), sill=0.25)
    t.panes('f', 3.0, -5.9, 12.6, 0.0, 3.9, 5, 2.3, 3.0, litgrid(933, 1, 5, 0.7, cols=warm), sill=0.35)
    t.panes('r', 9.3, 0.4, 12.6, 0.0, 3.9, 5, 2.3, 3.0, litgrid(934, 1, 5, 0.6, cols=warm), sill=0.35)
    # lower terrace over the front of the ground floor: loungers round a second pool
    t.solid(13.0, 4.2, 0.4, 3.0, -4.6, 3.9, c=WHITE)
    t.band(19.0, 9.6, 4.18, 0.2, 0x3df2ff, 0.5, 0, 1.6, off=0.04)
    t.band(19.0, 9.6, 8.03, 0.2, 0x3df2ff, 0.5, 0, 1.6, off=0.04)
    # roof: infinity pool one side, helipad the other, two chimneys in gold
    zd = 8.3
    water(t, 5.6, 8.0, 5.9, 1.6, zd)
    helipad(t, -4.2, 1.2, zd, 3.0, c=0x414a72)
    b.chimney(0.9, 4.8, zd, zd + 3.5, 1.5, 1.5, m='plain', c=GOLD, crown=WHITE)
    b.chimney(-8.0, 5.0, zd, zd + 3.0, 1.45, 1.45, m='plain', c=GOLD, crown=WHITE)
    palm(t, 1.4, -2.0, zd, 3.0)
    # the owner, twenty feet of him, holding a coin nobody can sell
    forecourt(t, 25.0, 11.0, 0, -12.4, c=0x55608c, edge=0xeef2fa)
    t.solid(3.0, 3.0, 1.2, 8.4, -12.6, 0.1, c=0x23284a)
    t.band(3.0, 3.0, 0.8, 0.3, 0xffc233, 0.6, 8.4, -12.6, off=0.03)
    statue(t, 8.4, -12.6, 1.3, 1.6, rz=-15, pose='coin')
    b.pool(5.2, 8.4, -12.6, 0.16, c=0xffc233, k=0.6)
    for x, c in ((-9.6, 0x35d07a), (-6.2, 0xff7a1a), (-2.8, 0xf4f6fa)):
        sportscar(t, x, -11.6, rz=18, c=c)
        b.pool(2.6, x, -11.6, 0.15, c=0x3df2ff, k=0.32)
    # a wall of slate with the family motto
    t.solid(11.0, 0.5, 2.6, -5.2, -18.2, 0, c=0x2c3350, snow=True)
    with b.wall(-5.2, -18.45, 0, 'f'):
        t.neon('NOT SELLING', 1.35, 0, 1.4, -0.06, c=0x3df2ff, k=0.9)
    t.solid(10.0, 0.5, 2.6, 7.6, -18.2, 0, c=0x2c3350, snow=True)
    with b.wall(7.6, -18.45, 0, 'f'):
        t.neon('(SOLD)', 1.35, 0, 1.4, -0.06, c=0xff3d81, k=0.9)
    guard(t, 1.2, -17.0)
    guard(t, -11.0, -16.4, rz=30)
    guard(t, 4.4, -7.4)
    searchlight(t, 12.6, -8.0, 0.1, (-0.24, 0.1), c=0x9fe8ff)
    searchlight(t, -12.6, 8.4, 0.1, (0.2, -0.12), c=0x9fe8ff)
    # garden: ice sculpture of a chart going up, square hedges, fire bowls that are lit for nobody
    for i, h in enumerate((0.9, 1.5, 1.2, 2.2, 3.1)):
        t.solid(0.8, 0.8, h, 8.4 + i * 1.05, 10.4, 0, c=0xa8e4f8, snow=False, detail=(i % 2 == 1))
    b.pool(4.4, 10.4, 10.4, c=0x5fe0ff, k=0.55)
    for x in (-10, -6.4, -2.8, 0.8, 4.4):
        t.solid(2.2, 2.2, 1.5, x, 10.6, 0, c=0x3a8f58, snow=True)
    for x, y in ((-12.4, -7.2), (12.4, 3.0)):
        b.cyl(0.4, 0.9, x, y, 0, c=0x2c3350, r2=0.85, seg=8, snow=False)
        b.ball(0.55, x, y, 1.15, m='glow3', c=scale_c(0xff8a2a, 0.8), scale=(1, 1, 1.4), sub=1)
        b.pool(4.0, x, y, c=0xff9a3a, k=0.6)
    t.done()


def mansion_c(b):
    t = Kit(b)
    b.footprint(18.8, 14.0)
    PINK, ROSE, TOP = 0xf0a6b4, 0xd9788e, 0xffe3da
    t.solid(17.6, 11.0, 6.0, 0, 1.0, 0, c=PINK, top=0xffc2c6, bottom=ROSE)
    t.solid(18.4, 11.8, 0.5, 0, 1.0, 6.0, c=TOP)
    t.solid(9.0, 8.0, 3.0, 0, 1.2, 6.5, c=PINK, top=0xffc2c6)
    t.solid(9.7, 8.7, 0.45, 0, 1.2, 9.5, c=TOP)
    # four towers and the big one
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * 8.0, 1.0 + sy * 4.9
            b.cyl(1.55, 8.3, x, y, 0, c=TOP, seg=12, snow=False, bottom=PINK, top=TOP)
            b.cyl(1.85, 0.45, x, y, 8.3, c=GOLD, seg=12, snow=False)
            dome(t, 1.55, x, y, 8.7, 0xf0b63a, onion=True, seg=10)
            if not t.lod:
                for a in (0, 90, 180, 270):
                    with b.at(x, y, 0, a):
                        t.win.wallq(0.8, 1.5, 0, 6.6, -1.56, L(0xffc068))
    b.cyl(2.7, 0.9, 0, 1.2, 9.9, c=TOP, seg=14, snow=False)
    dome(t, 2.6, 0, 1.2, 10.7, 0xf0b63a, onion=True, seg=14, h=3.5)
    for sg in (-1, 1):
        b.chimney(sg * 3.6, 4.2, 9.5, 11.7, 1.4, 1.4, m='plain', c=TOP, crown=GOLD)
        t.solid(3.2, 7.4, 0.14, sg * 6.4 * 0.98, 1.0, 6.5, c=0x7b3f9a)          # purple felt on the terraces
    warm = (0xffc068, 0xffd088, 0xff9ac0, 0xffb04e)
    for face, fx, fy, wd, n, z, h, seed in (('f', 0, -4.5, 13.0, 5, 0.3, 5.6, 1), ('b', 0, 6.5, 13.0, 5, 0.3, 5.6, 2), ('l', -8.8, 1.0, 6.6, 3, 0.3, 5.6, 3), ('r', 8.8, 1.0, 6.6, 3, 0.3, 5.6, 4)):
        t.panes(face, fx, fy, wd, z, h, n, 1.25, 3.4, litgrid(950 + seed, 1, n, 0.75, cols=warm), sill=0.9, frame=GOLD)
    t.panes('f', 0, -2.8, 8.4, 6.6, 3.0, 4, 1.1, 1.7, litgrid(960, 1, 4, 0.8, cols=warm), sill=0.6, frame=GOLD)
    with b.wall(0, -4.5, 0, 'f'):
        t.solid(3.0, 0.8, 4.6, 0, -0.3, 0, c=GOLD)
        t.plain.wallq(2.0, 3.6, 0, 1.9, -0.75, L(0x5a2f7a))
        for x in (-5.4, 5.4):
            spot(t, x, 0, 5.6, c=0xff7ac0, w=3.4)
    # the garden: a heart-shaped pool (his idea of romance) and topiary clipped into candles
    forecourt(t, 23.0, 11.6, 0, -11.9, c=0x8a5a9c, edge=0xffe3da)
    hx, hy, hs = 0.0, -12.2, 0.245
    pts = []
    n = 12 if t.lod else 26
    for i in range(n):
        a = i / n * math.tau
        pts.append((hx + hs * 16 * math.sin(a) ** 3, hy + hs * (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a))))
    cc, rim = L(0xff7ac0), L(0xc83f92)
    for i in range(n):
        p, q = pts[i], pts[(i + 1) % n]
        big = lambda v, k: (hx + (v[0] - hx) * k, hy + (v[1] - hy) * k)
        P, Q = big(p, 1.16), big(q, 1.16)
        t.plain.quad([(hx, hy, 0.5), (q[0], q[1], 0.5), (p[0], p[1], 0.5)], [cc, rim, rim])
        t.plain.quad([(p[0], p[1], 0.55), (q[0], q[1], 0.55), (Q[0], Q[1], 0.55), (P[0], P[1], 0.55)], L(TOP))
        t.plain.quad([(P[0], P[1], 0.55), (Q[0], Q[1], 0.55), (Q[0], Q[1], 0.1), (P[0], P[1], 0.1)], L(TOP))
    b.pool(3.4, hx, hy, 0.62, c=0xff6ab8, k=0.7)
    b.pool(6.5, hx, hy, 0.16, c=0xff6ab8, k=0.5)
    b.vent(hx, hy, 0.7, size=3.4, rate=1.6, warm=0.0)
    for sg in (-1, 1):
        for i, (y, h, up) in enumerate(((-7.6, 2.6, sg > 0), (-10.6, 3.6, True), (-13.6, 2.2, sg < 0), (-16.6, 3.0, sg > 0))):
            x = sg * 10.2
            t.solid(1.2, 1.2, h, x, y, 0.5, c=0x3fae62 if up else 0xc8383f, snow=True)
            t.solid(0.2, 0.2, h + 1.6, x, y, 0, c=0x7a5a44, detail=True)
    sportscar(t, -7.0, -8.6, rz=40, c=0xff5aa8)
    sportscar(t, 7.0, -8.6, rz=-40, c=0x3fc0e8)
    sportscar(t, 6.6, -15.4, rz=-130, c=0xf0b63a)
    guard(t, -2.6, -6.2)
    guard(t, 2.6, -6.2)
    t.solid(2.4, 2.4, 1.4, -6.6, -15.0, 0.1, c=TOP)
    statue(t, -6.6, -15.0, 1.5, 1.35, rz=20, pose='moon')
    b.pool(4.4, -6.6, -15.0, 0.17, c=0xffc233, k=0.6)
    gates(t, -19.0, half=13.0, c=0xffd9d2)
    searchlight(t, 11.8, 8.6, 0.0, (-0.2, -0.16), c=0xffb0e0)
    searchlight(t, -11.8, 8.6, 0.0, (0.24, -0.1), c=0xffb0e0)
    palm(t, -9.8, -1.8, 0, 5.0)
    palm(t, 9.8, -1.8, 0, 5.4)
    b.hedge((-11.5, 11.4), (11.5, 11.4), 1.5, 1.0)
    for sg in (-1, 1):
        t.string((-9.2, 1.0 + sg * 5.95, 6.45), (9.2, 1.0 + sg * 5.95, 6.45), 'gold', spacing=0.95, size=0.2, out=(0, sg, 0))
        t.string((sg * 9.25, -4.9, 6.45), (sg * 9.25, 6.9, 6.45), 'gold', spacing=0.95, size=0.2, out=(sg, 0, 0))
    t.done()


V = lambda fn, seed: dict(fn=fn, seed=seed, style='mansion', mats=())
make('city_villas', {'mansion_a': V(mansion_a, 91), 'mansion_b': V(mansion_b, 92), 'mansion_c': V(mansion_c, 93)},
     finish=dict(snow_tris=420, thick=0.25, voxel=0.16, ao_dist=2.5, ao_strength=0.65), gap=34, views=((-25, 34), (150, 40)), res=900)
