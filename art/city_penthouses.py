"""
Trenchtown penthouses: where the crooks live who sold in time. Each stands alone between the towers, about 20 m tall.
  penthouse_a  'EXIT LTD': white marble slabs shoved out of line, gold edges, an infinity pool and the owner in gold
  penthouse_b  round tower in teal and copper: a lawn on the roof (heated), palms in December, a glass dome, neon rings
kind 'house', style 'penthouse': one chimney each, gifts (or coal) go down it.
    node tools/art.mjs city_penthouses [name ...]
"""
from city import *

reset()
MARBLE = 0xf1eee8


def penthouse_a(b):
    t = Kit(b)
    r = random.Random(5)
    b.footprint(12.6, 12.8)
    # lobby: all glass, two gold columns, a carpet nobody honest has stepped on
    t.solid(9.6, 9.6, 3.9, 0, 0.6, 0, c=0xd8dbe4)
    t.panes('f', 0, -4.2, 8.6, 0.25, 3.4, 4, 1.9, 3.1, [[0xffd9a0] * 4], sill=0.1)
    for sx in (-1, 1):
        b.cyl(0.42, 3.9, sx * 5.2, -5.2, 0, c=GOLD, seg=10, snow=False)
        b.tree(sx * 3.4, -5.9, 2.2, 0.7, pal='gold')
    t.plain.quad([(-1.2, -9.0, 0.08), (1.2, -9.0, 0.08), (1.2, -4.3, 0.08), (-1.2, -4.3, 0.08)], L(0xc2182b))
    with b.wall(0, -4.2, 0, 'f'):
        b.beam(8, 12, 6, 0, 0, c=0xffc880, k=0.55)
    guard(t, -2.0, -5.4)
    guard(t, 2.0, -5.4)
    # three storeys, each shoved another way
    shove = ((0.35, -0.2), (-0.5, 0.25), (0.25, 0.1))
    for i, (ox, oy) in enumerate(shove):
        z = 3.9 + i * 3.45
        t.solid(12.0, 12.2, 0.55, ox, oy, z, c=MARBLE, snow=True)
        t.solid(10.8, 11.0, 2.9, ox, oy, z + 0.55, c=0x3a4a72)
        for k, (face, fx, fy, wd) in enumerate(faces(10.8, 11.0, ox, oy)):
            g = litgrid(40 + i * 5 + k, 1, 5, 0.55, 0.12, cols=(0xffd9a0, 0xffc068, 0xffe6c0))
            if i == 2 and face == 'f':
                g = [[None] * 5]                                     # dark, so the name reads
            t.panes(face, fx, fy, wd, z + 0.55, 2.9, 5, 1.95, 2.45, g, sill=0.22)
        t.band(12.0, 12.2, z + 0.28, 0.24, 0xffc233, 0.42, ox, oy, off=0.03)
    zd = 3.9 + 3 * 3.45
    t.solid(12.4, 12.6, 0.6, 0, 0, zd, c=MARBLE, snow=False)
    zd += 0.6                                                        # 14.85: the terrace, heated: no snow on the marble
    # pool to the very edge
    water(t, 5.2, 7.4, 3.0, -1.9, zd)
    # the pavilion and the chimney through its roof
    t.solid(6.6, 4.8, 2.5, -2.2, 3.4, zd, c=0x3a4a72)
    for face, fx, fy, wd in faces(6.6, 4.8, -2.2, 3.4):
        if face in 'fr':
            n = 3 if face == 'f' else 2
            t.panes(face, fx, fy, wd, zd, 2.5, n, wd / n - 0.25, 2.2, [[0xffc068] * n], sill=0.1)
    t.solid(7.8, 6.0, 0.35, -2.2, 3.2, zd + 2.5, c=GOLD, snow=True)
    b.chimney(-3.4, 4.2, zd + 2.6, zd + 4.55, 1.45, 1.45, m='plain', c=MARBLE, crown=GOLD)
    statue(t, -3.6, -3.4, zd + 0.7, 0.8, rz=-20)
    t.solid(1.9, 1.9, 0.7, -3.6, -3.4, zd, c=0x5a2f7a)
    b.pool(3.0, -3.6, -3.4, zd + 0.04, c=0xffc233, k=0.55)
    palm(t, 5.2, 4.2, zd, 3.2)
    if not t.lod:
        for y in (-3.6, -1.6):
            t.solid(0.75, 1.7, 0.3, -0.75, y, zd, c=0xf4f6fa)       # loungers, minus nine degrees
        for face, fx, fy, wd in faces(12.3, 12.5):
            with b.wall(fx, fy, 0, face):
                t.string((-wd / 2 + 0.3, 0.02, zd + 0.2), (wd / 2 - 0.3, 0.02, zd + 0.2), 'gold', spacing=1.2, size=0.16, out=(0, -1, 0))
    with b.wall(0, -6.35, 0, 'f'):
        t.neon('EXIT LTD', 1.25, 0, zd - 1.55, 0.02, c=0xffc233, k=0.9)
    t.done()


def penthouse_b(b):
    t = Kit(b)
    b.footprint(12.8, 12.8)
    R, seg = 5.9, (8 if t.lod else 20)
    TEAL, COPPER = 0x2f8f93, 0xd98a5a
    r = random.Random(9)
    b.cyl(R - 0.6, 3.6, 0, 0, 0, c=0xe8dcc8, seg=20, snow=False)
    b.cyl(R, 11.0, 0, 0, 3.6, c=TEAL, seg=20, snow=False)
    n = 8 if t.lod else 14
    for i in range(4):
        z = 3.6 + i * 2.75
        b.cyl(R + 0.55, 0.42, 0, 0, z, c=COPPER, seg=20, snow=True)
        disc(t.glow, R + 0.6, 0, 0, z + 0.43, scale_c(0xff3d81, 0.45), seg, r0=R + 0.42) if i in (1, 3) else None
        for j in range(n):
            a = 360 * (j + 0.5) / n
            lit = r.random() < 0.5
            with b.at(0, 0, 0, a):
                with b.at(0, -(R * math.cos(math.pi / 20) + 0.02), 0, 0):
                    c = L(r.choice((0xffc068, 0xffd9a0, 0xff9ac0, 0xffb04e))) if lit else (0, 0, 0)
                    if not t.lod or lit:
                        t.win.wallq(1.9 if not t.lod else 3.2, 1.7, 0, z + 1.5, -0.06 if not t.lod else -0.2, c, uv=far_uv(2, 2) if t.lod else None)
    # doors and awning
    with b.wall(0, -(R - 0.6), 0, 'f'):
        t.glow.wallq(3.2, 2.7, 0, 1.4, -0.1, scale_c(0xffc880, 0.4))
        b.beam(3.4, 8, 6, 0, 0, c=0xff9ac0, k=0.55)
        t.solid(4.6, 2.0, 0.3, 0, -0.9, 2.95, c=COPPER, snow=True)
        t.neon('NGMI? NOT ME.', 0.8, 0, 3.7, -1.35, c=0xff3d81, k=0.9)
    guard(t, 2.6, -6.2)
    sportscar(t, -4.3, -7.6, rz=75, c=0xf2b441)
    # the roof: real grass, underfloor heating, everybody else's money
    zd = 14.6
    b.cyl(R + 0.7, 0.5, 0, 0, zd - 0.1, c=COPPER, seg=20, snow=False)
    zd += 0.42
    disc(t.plain, R + 0.1, 0, 0, zd, L(0x4fa84a), 10 if t.lod else 20)
    disc(t.plain, 1.9, -1.3, -2.8, zd + 0.02, L(0xe8dcc8), 6 if t.lod else 12)
    water(t, 2.9, 2.9, -1.3, -2.8, zd, c=0xff7ac0, round_=True)
    # glass dome with the bar in it
    if t.lod:
        b.ball(2.3, 2.1, 1.3, zd, m='glow3', c=scale_c(0xffd9a0, 0.22))
    else:
        b.ball(2.3, 2.1, 1.3, zd, c=0xe9d6b8, sub=2, snow=False)
        for k in range(3):
            for j in range(10):
                a0, a1 = j / 10 * math.tau, (j + 1) / 10 * math.tau
                e0, e1 = k * 0.5, (k + 1) * 0.5
                a0, a1, e0, e1 = a0 + 0.07, a1 - 0.07, e0 + 0.05, e1 - 0.05
                p = lambda a, e: (2.1 + math.cos(a) * math.cos(e) * 2.4, 1.3 + math.sin(a) * math.cos(e) * 2.4, zd + math.sin(e) * 2.42)
                c = scale_c((0xffd9a0, 0xffc068, 0xffe6c0)[(j + k) % 3], 0.95 - 0.12 * k)
                t.win.quad([p(a0, e0), p(a1, e0), p(a1, e1), p(a0, e1)], c)
        b.reg(torus(2.42, 0.13, (2.1, 1.3, zd + 0.06), seg=14, ring=4), 'plain', COPPER, snow=False)
    b.pool(4.0, 2.1, 1.3, zd + 0.05, c=0xffd090, k=0.45)
    b.chimney(-2.6, 2.6, zd - 0.2, zd + 3.7, 1.45, 1.45, m='plain', c=0xe8dcc8, crown=COPPER)
    palm(t, 1.6, -3.9, zd, 3.4)
    palm(t, -4.6, -0.4, zd, 2.9)
    palm(t, 4.6, -1.6, zd, 2.7)
    if not t.lod:
        for j in range(20):
            a0, a1 = j / 20 * math.tau, (j + 1) / 20 * math.tau
            t.string((math.cos(a0) * (R + 0.5), math.sin(a0) * (R + 0.5), zd + 0.35), (math.cos(a1) * (R + 0.5), math.sin(a1) * (R + 0.5), zd + 0.35), 'neon', spacing=1.0, size=0.2)
    t.done()


F = dict(snow_tris=260, thick=0.28, voxel=0.16, ao_dist=2.5, ao_strength=0.65)
make('city_penthouses', {
    'penthouse_a': dict(fn=penthouse_a, seed=81, style='penthouse', mats=()),
    'penthouse_b': dict(fn=penthouse_b, seed=82, style='penthouse', mats=()),
}, finish=F, gap=20)
