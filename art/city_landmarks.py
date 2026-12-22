"""
Trenchtown landmarks: six places you can steer by from a kilometre away. Each has its own silhouette and its own colour of light.
  landmark_temple      the stock exchange as a temple: a chart in glowing candles on the roof, screens front and back
  landmark_harbour     basin frozen solid, the good ship LIQUIDITY frozen in it, containers, a lighthouse that turns
  landmark_fair        funfair: a ferris wheel called THE MARKET CYCLE (it goes round), carousel, rink, stalls
  landmark_station     Trenchtown Central: glass barrel roof lit from inside, clock tower, the train that left without you
  landmark_comingsoon  the building site: a tower crane, two floors of concrete and a very large billboard
  landmark_church      church with a lit tower and coloured glass; the graveyard is for coins
kind 'landmark', no chimneys. The game places every one of them once. The searchlight of the Night stands on the landmark with the biggest
lot, `height` + 1 over its origin: that is the station, on the ridge of its hall.
    node tools/art.mjs city_landmarks [name ...]
"""
from city import *

reset()
STONE = 0xd9d2c4


def temple(b):
    t = Kit(b)
    b.footprint(30, 22)
    # steps, hall, colonnade
    for i in range(3):
        t.solid(36 - i * 2, 29 - i * 2, 0.7, 0, -1.4, i * 0.7, c=scale_hex(STONE, 0.86 + 0.07 * i), snow=(i == 0))
    t.solid(28, 20, 11.4, 0, 1.0, 2.1, c=STONE, top=0xf0e9da, bottom=0xb8ae9c)
    n = 4 if t.lod else 8
    for i in range(n):
        x = -13.2 + 26.4 * i / (n - 1)
        column(t, x, -11.6, 2.1, 10.2, 0.85, c=0xefe8da)
    t.solid(30, 5.4, 1.5, 0, -10.4, 12.3, c=0xefe8da)
    b.gable(6.0, 30, 13.8, 5.0, over=0.5, over_end=0.4, m='plain', c=0x4f8f86, wall=('plain', 0xefe8da), x=0, y=-10.2, axis='y', lip=False)
    with b.wall(0, -13.1, 0, 'f'):
        t.solid(28.5, 0.3, 1.5, 0, 0.0, 12.3, c=0x22305c)
        t.neon('TRUST ME, BRO. EST. LAST WEEK', 1.2, 0, 13.05, -0.22, c=0xffc233, k=0.95)
        for x in (-11.3, -7.5, -3.75, 0, 3.75, 7.5, 11.3):
            t.uplight(2.6, 9, x, 2.2, 0xffb04e, 0.55, y=2.9)
    # doors behind the columns
    t.panes('f', 0, -9.0, 24, 2.1, 9, 7, 2.2, 6.2, [[0xffc068, 0xffc068, 0xffd9a0, 0xffd9a0, 0xffd9a0, 0xffc068, 0xffc068]], sill=0.2)
    for face, x in (('l', -14), ('r', 14)):
        t.panes(face, x, 1.0, 19, 2.6, 4.6, 6, 1.7, 3.2, litgrid(41 if x < 0 else 42, 2, 6, 0.5), sill=0.5)
        with b.wall(x, 1.0, 0, face):
            t.uplight(18, 9, 0, 2.3, 0x35e07a if x > 0 else 0xff4d5a, 0.4, spread=1.05)
    # flat roof with the only honest chart in town
    t.solid(29, 21, 0.8, 0, 1.0, 13.5, c=0xefe8da, snow=True)
    t.cap(28, 20, 0, 1.0, 14.0)
    seq = [(0.10, 0.22), (0.22, 0.17), (0.17, 0.38), (0.38, 0.62), (0.62, 0.55), (0.55, 1.0), (1.0, 0.02)]
    for i, (o, c) in enumerate(seq):
        x = -11.4 + i * 3.8
        lo, hi = sorted((o, c))
        col = 0x2fe07a if c >= o else 0xff3d4a
        z0, z1 = 14.6 + lo * 13, 14.6 + hi * 13
        with b.at(0, 0, 0):
            cl = scale_c(col, 0.62)
            dim = scale_c(col, 0.34)
            r = 1.15
            y = 6.4
            for sgn, face in ((-1, 'f'), (1, 'b')):
                with b.wall(x, y + sgn * r, 0, face):
                    t.glow.wallq(2 * r, z1 - z0, 0, (z0 + z1) / 2, 0, cl)
            for sgn, face in ((-1, 'l'), (1, 'r')):
                with b.wall(x + sgn * r, y, 0, face):
                    t.glow.wallq(2 * r, z1 - z0, 0, (z0 + z1) / 2, 0, dim)
            flatq(t.glow, 2 * r, 2 * r, x, y, z1, cl)
            t.solid(0.35, 0.35, 2.0, x, y, z1, c=0xe8edf6)
            if z0 > 15.2:
                t.solid(0.35, 0.35, min(1.6, z0 - 14.3), x, y, z0 - min(1.6, z0 - 14.3), c=0xe8edf6)
            b.pool(3.6, x, y, 14.75, c=col, k=0.5)
    # the ticker round the roof edge
    t.band(29, 21, 13.9, 0.55, 0x35e07a, 0.5, 0, 1.0, off=0.05)
    # the screen on the back wall
    with b.wall(0, 11.0, 0, 'b'):
        t.glow.wallq(20, 8.4, 0, 7.6, -0.15, scale_c(0x0e3a4a, 0.5))
        t.neon('MARKET CLOSED', 1.7, 0, 9.6, -0.25, c=0xff4d5a, k=0.8)
        t.neon('(it was open once, for me)', 0.95, 0, 6.6, -0.25, c=0x9fe8ff, k=0.7)
    # the bull. it is resting.
    with b.at(14.2, -17.6, 0, -60):
        t.solid(4.2, 2.6, 1.1, 0, 0, 0, c=0x8a8f9e, snow=True)
        g = 0xe0a838
        b.ball(1.0, 0.3, 0, 1.9, c=g, scale=(1.65, 0.85, 0.8), sub=2, snow=False)
        b.ball(0.62, -1.7, 0, 1.75, c=g, scale=(1.1, 0.8, 0.8), sub=1, snow=False)
        for sg in (-1, 1):
            t.solid(0.16, 0.9, 0.16, -1.75, sg * 0.75, 2.15, c=0xf4f0e6, snow=False)
            t.solid(1.2, 0.4, 0.35, -0.9, sg * 0.75, 1.1, c=0xc28f2c, snow=False)
        b.pool(3.6, 0, 0, 0.1, c=0xffc233, k=0.55)
    for x in (-16.5, 16.5):
        b.tree(x, -13.6, 5.2, 1.9, pal='gold', star=True)
        b.pool(3.6, x, -13.8, c=0xffc070, k=0.5)
    for x in (-10, -3.4, 3.4, 10):
        b.person(x, -17.4 + abs(x) * 0.1, rz=20 * x, coat=0x3a4266, hat=0x2a3350)
    with b.wall(0, -15.9, 0, 'f'):
        b.beam(20, 26, 5, 0, 0, c=0xffc880, k=0.4)
    t.done()


def harbour(b):
    t = Kit(b)
    b.footprint(24, 10)
    ICE, DEEP = L(0x6fb4dc), L(0x2c6ea8)
    # the basin: a clear sheet of blue ice with cracks, quay on three sides
    t.solid(40, 28, 0.35, 0, 0, 0, c=0x8a93a8, snow=False)
    x0, x1, y0, y1 = -18.4, 18.4, -8.0, 12.4
    t.plain.quad([(x0, y0, 0.4), (x1, y0, 0.4), (x1, y1, 0.4), (x0, y1, 0.4)], [DEEP, ICE, DEEP, ICE])
    r = random.Random(4)
    if not t.lod:
        for i in range(16):
            x, y, a, l = r.uniform(-17, 17), r.uniform(-7, 11.5), r.uniform(0, 3.14), r.uniform(1.5, 4.0)
            dx, dy = math.cos(a) * l / 2, math.sin(a) * l / 2
            nx, ny = -math.sin(a) * 0.07, math.cos(a) * 0.07
            q = [(x - dx - nx, y - dy - ny), (x + dx - nx, y + dy - ny), (x + dx + nx, y + dy + ny), (x - dx + nx, y - dy + ny)]
            q = [(min(x1, max(x0, px)), min(y1, max(y0, py)), 0.43) for px, py in q]
            t.plain.quad(q, L(0xdff2ff))
    # the good ship LIQUIDITY: nose up, stern down, going nowhere
    def hull(z0, z1, k0, k1, col, top=None):
        pts = [(-12.5, 3.4), (-11.5, 4.0), (5.0, 4.2), (9.5, 3.0), (13.6, 0.0), (9.5, -3.0), (5.0, -4.2), (-11.5, -4.0), (-12.5, -3.4)]
        lift = lambda x: (x + 12.5) * 0.10
        vs = [(x * k0, y * k0, z0) for x, y in pts] + [(x * k1, y * k1, z1 + lift(x)) for x, y in pts]
        n = len(pts)
        fs = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        fs = [tuple(reversed(f)) for f in fs]
        fs.append(tuple(reversed(range(n, 2 * n))))
        b.mesh(vs, fs, c=col, fix=True, snow=top is not None, angle=30)
    with b.at(0, 2.2, 0, 4):
        hull(0.3, 2.0, 0.94, 0.97, 0xc23a34)
        hull(2.0, 5.0, 0.97, 1.0, 0x2f4a8a, top=True)
        # bridge at the stern
        t.solid(4.2, 6.4, 3.0, -8.8, 0, 5.2, c=0xf2f0ea, snow=True)
        t.solid(3.4, 7.4, 2.4, -8.6, 0, 8.2, c=0xf2f0ea, snow=True)
        t.panes('r', -6.9, 0, 7.0, 8.2, 2.4, 4, 1.4, 1.1, [[0xffd9a0] * 4], sill=0.8)
        t.panes('r', -6.7, 0, 6.0, 5.2, 3.0, 3, 1.1, 1.1, [[0xffc068, None, 0xffc068]], sill=1.0)
        t.panes('f', -8.8, -3.2, 4.0, 5.2, 3.0, 2, 1.1, 1.1, [[0xffc068, None]], sill=1.0)
        t.panes('b', -8.8, 3.2, 4.0, 5.2, 3.0, 2, 1.1, 1.1, [[None, 0xffc068]], sill=1.0)
        b.cyl(1.1, 3.4, -10.2, 0, 10.6, c=0xd2232f, seg=10, snow=False)
        b.cyl(1.14, 0.8, -10.2, 0, 12.6, c=0xf4f6fa, seg=10, snow=False)
        b.vent(-10.2, 0, 14.0, size=1.8, rate=1.2)
        # cargo: one container. the rest is promised.
        t.solid(5.6, 2.3, 2.4, -1.6, 1.2, 5.6, c=0xf2b441, snow=True)
        t.solid(0.3, 0.3, 9.0, 4.6, 0, 5.8, c=0xb4bfd4)
        t.string((-8.6, 0, 10.8), (4.6, 0, 14.6), 'multi', spacing=0.95, size=0.26, sag=0.8)
        t.string((4.6, 0, 14.6), (13.2, 0, 7.9), 'multi', spacing=0.95, size=0.26, sag=0.5)
        with b.at(1.0, -4.14, 0, 0):
            t.neon('LIQUIDITY', 1.6, 0, 4.35, -0.12, c=0xffffff, k=0.75)
        with b.at(1.0, 4.14, 0, 180):
            t.neon('LIQUIDITY', 1.6, 0, 4.35, -0.12, c=0xffffff, k=0.75)
    # quay: containers, a gantry crane, the lighthouse
    cols = (0xd2433a, 0x35a06a, 0x3f7fd0, 0xf2843a, 0x8a5ac0, 0xe8c040)
    k = 0
    for x in (-15.2, -9.0):
        for lv in range(3 if x < -12 else 2):
            for dy in (0,) if t.lod and lv == 0 else (0, 2.6):
                t.solid(5.8, 2.4, 2.4, x + (0.4 if lv % 2 else 0), -12.8 + dy, 0.35 + lv * 2.42, c=cols[k % 6], snow=True)
                k += 1
    with b.wall(-12.0, -14.05, 0, 'f'):
        t.neon('EXIT LIQUIDITY', 0.95, 0, 1.6, -0.08, c=0xffe08a, k=0.7)
    for sx in (2.0, 8.0):
        for sy in (-13.4, -6.8):
            t.solid(0.6, 0.6, 12.0, sx, sy, 0.3, c=0xf2a02a)
    t.solid(7.2, 0.8, 0.9, 5.0, -13.4, 12.2, c=0xf2a02a, snow=True)
    t.solid(7.2, 0.8, 0.9, 5.0, -6.8, 12.2, c=0xf2a02a, snow=True)
    t.solid(1.3, 22.0, 1.1, 5.0, -4.6, 13.0, c=0xf2a02a, snow=True)
    t.solid(2.0, 2.4, 1.8, 5.0, -8.6, 11.2, c=0x3a4a72)
    t.beacon((5.0, 6.2, 14.4), size=0.4)
    t.beacon((5.0, -15.4, 14.4), size=0.4)
    lx, ly = 16.2, -11.4
    b.cyl(3.0, 1.4, lx, ly, 0.2, c=0x7a8398, seg=12, snow=True)
    H = 17.0
    for i in range(5):
        r0, r1 = 2.1 - i * 0.16, 2.1 - (i + 1) * 0.16
        b.cyl(r0, H / 5, lx, ly, 1.4 + i * H / 5, c=0xd2232f if i % 2 == 0 else 0xf4f6fa, r2=r1, seg=7 if t.lod else 14, snow=False)
    b.cyl(2.1, 0.4, lx, ly, 1.4 + H, c=0x2a3350, seg=12, snow=True)
    b.cyl(1.0, 2.0, lx, ly, 1.8 + H, m='glow3', c=scale_c(0xffe6a0, 0.8), seg=8)
    b.cyl(1.5, 1.4, lx, ly, 3.8 + H, c=0xd2232f, r2=0.1, seg=10, snow=True)
    b.pool(5.0, lx, ly, 0.45, c=0xffe0a0, k=0.4)

    def lamp(m):
        z = 2.8 + H
        for sg in (-1, 1):
            c0, c1 = scale_c(0xffe6a8, 0.5), scale_c(0xffe6a8, 0.16)
            for up in (0, 1):
                e = lambda s, w0, h: (lx + sg * s, ly + (0 if up else w0), z + (w0 if up else 0) + h)
                for (s0, w0, k0), (s1, w1, k1) in (((1.2, 0.5, c0), (14, 1.9, c1)), ((14, 1.9, c1), (46, 5.0, (0, 0, 0)))):
                    m.spill.quad([e(s0, -w0, 0), e(s1, -w1, -s1 * 0.06), e(s1, w1, -s1 * 0.06), e(s0, w0, 0)], [k0, k1, k1, k0], two=True)
    b.spinner('beam', lamp, 'y', 0.55, (lx, ly, 2.8 + H))
    b.pool(11, 0, 2, 0.5, c=0x8fd0ff, k=0.35, sx=1.5)
    for x in (-18.8, -6, 11.6, 18.8):
        t.solid(0.25, 0.25, 5.0, x, 13.2, 0.3, c=0x3a4266)
        t.beacon((x, 13.2, 5.6), c=0xffb860, size=0.4)
        b.pool(4.4, x, 13.0, 0.4, c=0xffa850, k=0.5)
    t.done()


def fair(b):
    t = Kit(b)
    b.footprint(12, 5)
    R, AX = 13.0, 16.0
    wy = 6.0
    # trampled snow and paths
    flatq(t.plain, 38, 32, 0, 0, 0.08, L(0xc9d3e6))
    # supports of the wheel
    for sy in (-1.7, 1.7):
        for sg in (-1, 1):
            b.mesh([(sg * 6.4 - 0.4, wy + sy * 1.5, 0), (sg * 6.4 + 0.4, wy + sy * 1.5, 0), (sg * 0.2 + 0.3, wy + sy, AX), (sg * 0.2 - 0.3, wy + sy, AX),
                    (sg * 6.4 - 0.4, wy + sy * 1.5 + 0.5, 0), (sg * 6.4 + 0.4, wy + sy * 1.5 + 0.5, 0), (sg * 0.2 + 0.3, wy + sy + 0.4, AX), (sg * 0.2 - 0.3, wy + sy + 0.4, AX)],
                   [(0, 1, 2, 3), (5, 4, 7, 6), (1, 5, 6, 2), (4, 0, 3, 7)], c=0xf4f6fa, fix=True, snow=False)
            if not t.lod:
                t.string((sg * 6.4, wy + sy * 1.5 - 0.3, 0.8), (sg * 0.3, wy + sy - 0.3, AX - 0.6), 'gold', spacing=1.3, size=0.24, out=(0, sy, 0))
    t.solid(9, 5.4, 1.0, 0, wy, 0, c=0xd2433a, snow=True)

    def wheel(m):
        q = m.b
        n = 12
        for sy in (-1.15, 1.15):
            pts = [(math.cos(i / 24 * math.tau) * R, wy + sy, AX + math.sin(i / 24 * math.tau) * R) for i in range(25)]
            for a, c in zip(pts, pts[1:]):
                o = lambda p, k: (p[0] * k, p[1], AX + (p[2] - AX) * k)
                m.plain.quad([o(a, 0.975), o(c, 0.975), o(c, 1.02), o(a, 1.02)], L(0xf4f6fa), two=True)
        for i in range(n):
            a = i / n * math.tau
            ca, sa = math.cos(a), math.sin(a)
            col = (0xff3d81, 0x3df2ff, 0xffc233, 0x35e07a)[i % 4]
            for sy in (-1.15, 1.15):
                nx, nz = -sa * 0.14, ca * 0.14
                m.glow.quad([(ca * 0.8 - nx, wy + sy, AX + sa * 0.8 - nz), (ca * R - nx, wy + sy, AX + sa * R - nz), (ca * R + nx, wy + sy, AX + sa * R + nz), (ca * 0.8 + nx, wy + sy, AX + sa * 0.8 + nz)], scale_c(col, 0.34), two=True)
            # round cabins: they look right at any angle
            q.ball(1.35, ca * R, wy, AX + sa * R, c=(0xd2232f, 0x3f7fd0, 0xf2b441, 0x35a06a)[i % 4], sub=1, snow=False)
            q.cyl(1.42, 0.55, ca * R, wy, AX + sa * R - 0.28, m='glow3', c=scale_c(0xffd9a0, 0.6), seg=7)
            for k in range(3):
                b2 = a + (k + 0.5) / 3 * math.tau / n
                for sy in (-1.3, 1.3):
                    q.bulb((math.cos(b2) * (R + 0.1), wy + sy, AX + math.sin(b2) * (R + 0.1)), (0xffe08a, 0xff6a9a, 0x7af0ff)[k], 0.3)
        q.cyl(0.9, 3.2, 0, wy + 1.6, AX, c=0xffc233, seg=10, rot=(math.pi / 2, 0, 0), snow=False)
    b.spinner('wheel', wheel, 'z', 0.16, (0, wy, AX))
    # what the wheel is called
    with b.wall(0, wy - 3.1, 0, 'f'):
        t.solid(13.0, 0.4, 2.6, 0, 0, 1.4, c=0x2a2360, snow=True)
        t.neon('THE MARKET CYCLE', 1.15, 0, 3.0, -0.3, c=0xffc233, k=0.85)
        t.neon('you are here: down', 0.7, 0, 1.95, -0.3, c=0xff6a9a, k=0.8)
    # carousel
    cx, cy = -12.6, -7.4
    b.cyl(4.6, 0.6, cx, cy, 0, c=0x8a5ac0, seg=14, snow=False)
    b.cyl(0.8, 5, cx, cy, 0.6, c=GOLD, seg=8, snow=False)

    def tent(x, y, z, r, h, c1, c2, seg=16):
        s = seg // 2 if t.lod else seg
        for i in range(s):
            a0, a1 = i / s * math.tau, (i + 1) / s * math.tau
            p = lambda a, rr, zz: (x + math.cos(a) * rr, y + math.sin(a) * rr, zz)
            c = L(c1 if i % 2 else c2)
            t.plain.quad([p(a0, r, z), p(a1, r, z), (x, y, z + h)], c)
            t.plain.quad([p(a0, r, z - 0.6), p(a1, r, z - 0.6), p(a1, r, z), p(a0, r, z)], scale_c(c, 0.85))
        if not t.lod:
            for i in range(s):
                a = i / s * math.tau
                b.bulb((x + math.cos(a) * (r + 0.1), y + math.sin(a) * (r + 0.1), z - 0.2), 0xffd890, 0.28)
        b.pool(r * 1.5, x, y, 0.12, c=0xffb860, k=0.55)

    def horses(m):
        q = m.b
        for i in range(8):
            a = i / 8 * math.tau
            with q.at(cx + math.cos(a) * 3.3, cy + math.sin(a) * 3.3, 1.3 + 0.5 * (i % 2), math.degrees(a)):
                c = (0xf4f6fa, 0xb07a4a, 0x35d07a, 0xff7ab0)[i % 4]
                q.box(0.55, 1.5, 0.7, 0, 0, 0.4, c=c, bevel=0, snow=False)
                q.box(0.4, 0.5, 0.9, 0, 0.8, 0.8, c=c, bevel=0, snow=False)
                q.box(0.1, 0.1, 3.4, 0, 0, 0, c=0xffc233, bevel=0, snow=False)
    b.spinner('carousel', horses, 'y', 0.5, (cx, cy, 0))
    tent(cx, cy, 5.4, 5.0, 2.6, 0xd2232f, 0xfff2e0)
    t.solid(0.12, 0.12, 1.6, cx, cy, 7.8, c=GOLD)
    # ice rink with people who can skate about as well as they trade
    rx, ry = 11.0, -7.0
    disc(t.plain, 6.8, rx, ry, 0.2, L(0xbfe8fb), 10 if t.lod else 22, sx=1.0, sy=0.78, rim=L(0x7cc4ea))
    n = 10 if t.lod else 20
    for i in range(n):
        a0, a1 = i / n * math.tau, (i + 1) / n * math.tau
        p = lambda a, k, z: (rx + math.cos(a) * 6.8 * k, ry + math.sin(a) * 5.3 * k, z)
        c = L(0xd2433a if i % 2 else 0xfff2e0)
        t.plain.quad([p(a0, 1.04, 0), p(a1, 1.04, 0), p(a1, 1.04, 0.9), p(a0, 1.04, 0.9)], c)
        t.plain.quad([p(a1, 1.0, 0), p(a0, 1.0, 0), p(a0, 1.0, 0.9), p(a1, 1.0, 0.9)], c)
        if not t.lod and i % 2 == 0:
            t.string(tuple(p(a0, 1.05, 3.6)), tuple(p(a0 + 2 * math.tau / n, 1.05, 3.6)), 'ice' if 'ice' in PAL else 'warm', spacing=1.1, size=0.22, sag=0.5)
            t.solid(0.12, 0.12, 3.7, *p(a0, 1.05, 0)[:2], 0, c=0x8a93a8)
    b.pool(7.4, rx, ry, 0.25, c=0x9fe4ff, k=0.5, sy=0.8)
    r = random.Random(3)
    for i in range(4):
        b.person(rx + r.uniform(-4.5, 4.5), ry + r.uniform(-2.8, 2.8), rz=r.uniform(0, 360), coat=r.choice((0xd2232f, 0x35a06a, 0xf2b441, 0x3f7fd0)), z=0.2)
    # stalls
    for i, (x, y, rz, c1, s) in enumerate(((-16.4, 4.0, 60, 0x35a06a, 'COPIUM'), (-14.2, 11.2, 25, 0xf2843a, 'HOT TIPS'), (14.2, 11.2, -25, 0x3f7fd0, 'BAGS'), (16.4, 3.4, -60, 0xff5aa8, 'FREE MONEY'))):
        with b.at(x, y, 0, rz):
            t.solid(4.8, 2.6, 1.1, 0, 0, 0, c=0x9a6a44)
            t.solid(4.8, 0.3, 2.9, 0, 1.2, 0, c=0x7a5236)
            if not t.lod:
                t.glow.wallq(4.2, 1.5, 0, 1.95, 1.0, scale_c(0xffc068, 0.35))
            for k in range(2 if t.lod else 6):
                w_ = 5.4 / (2 if t.lod else 6)
                xx = -2.7 + k * w_
                c = L(c1 if k % 2 else 0xfff2e0)
                t.plain.quad([(xx, -1.8, 2.6), (xx + w_, -1.8, 2.6), (xx + w_, 1.5, 3.6), (xx, 1.5, 3.6)], c)
            with b.wall(0, -1.8, 0, 'f'):
                t.neon(s, 0.8, 0, 2.95, -0.1, c=0xffe08a, k=0.8)
            b.pool(4.0, 0, -2.4, 0.14, c=0xffb860, k=0.65)
            b.vent(1.2, 0.6, 3.6, size=1.0, rate=0.8, warm=0.3)
    # entrance arch
    for sg in (-1, 1):
        t.solid(1.0, 1.0, 5.6, sg * 4.4, -15.2, 0, c=0xd2232f, snow=True)
        t.string((sg * 4.4, -15.8, 0.5), (sg * 4.4, -15.8, 5.4), 'gold', spacing=0.95, size=0.28, out=(0, -1, 0))
    with b.wall(0, -15.2, 0, 'f'):
        t.solid(11.0, 0.7, 2.0, 0, 0, 5.4, c=0x2a2360, snow=True)
        t.neon('RUGPULL FAIR', 1.45, 0, 6.35, -0.45, c=0xff3d81, k=0.9)
        b.beam(8, 11, 4, 0, 0, c=0xff8ab0, k=0.45)
    for x, y in ((-5.5, -11.5), (6.2, -14.2), (-18, -14.5), (18, -14.4)):
        b.tree(x, y, 4.2, 1.5, pal='multi', star=True)
    for i in range(4):
        b.person(r.uniform(-5, 5), r.uniform(-13, -1), rz=r.uniform(0, 360), coat=r.choice((0xd2232f, 0x35a06a, 0xf2b441, 0x3f7fd0, 0xff7ab0)))
    t.done()


def station(b):
    t = Kit(b)
    b.footprint(38, 13)
    BR = 0xc06a4a
    # head house
    t.solid(38, 9, 7.0, 0, -2.0, 0, c=BR, top=0xd98a62, bottom=0x9a4f3a)
    t.solid(39, 10, 0.5, 0, -2.0, 7.0, c=0xf1e8d8, snow=True)
    t.solid(12, 10.4, 10.0, 0, -2.2, 0, c=BR, top=0xd98a62, bottom=0x9a4f3a)
    b.gable(10.6, 12, 10.0, 4.0, over=0.5, over_end=0.4, m='plain', c=0x3f8f86, wall=('plain', 0xd98a62), x=0, y=-2.2, axis='y', lip=False)
    for sg in (-1, 1):
        t.panes('f', sg * 12.4, -6.5, 12.4, 0.4, 6.0, 4, 1.9, 4.0, [[0xffd088, 0xffc068, 0xffd088, 0xffc068]], sill=1.0, frame=0xf1e8d8)
    with b.wall(0, -7.4, 0, 'f'):
        t.glow.wallq(8.0, 4.4, 0, 2.5, -0.1, scale_c(0xffd088, 0.42))
        for x in (-2.0, 2.0):
            t.solid(0.4, 0.3, 4.6, x, -0.15, 0.2, c=0xf1e8d8)
        t.solid(11.0, 0.4, 1.7, 0, -0.2, 5.6, c=0x23305c, snow=False)
        t.neon('TRENCHTOWN CENTRAL', 0.92, 0, 6.45, -0.5, c=0xfff2e0, k=0.8)
        disc_y = -0.55
        n = 10 if t.lod else 18
        for i in range(n):          # the station clock, eleven minutes late
            a0, a1 = i / n * math.tau, (i + 1) / n * math.tau
            t.glow.quad([(0, disc_y, 9.6), (math.cos(a0) * 1.5, disc_y, 9.6 + math.sin(a0) * 1.5), (math.cos(a1) * 1.5, disc_y, 9.6 + math.sin(a1) * 1.5)], scale_c(0xfff2d0, 0.7))
        t.plain.wallq(0.18, 1.2, 0, 10.1, disc_y - 0.06, L(0x23242c))
        t.plain.wallq(0.9, 0.18, 0.4, 9.6, disc_y - 0.06, L(0x23242c))
        b.beam(14, 18, 5, 0, 0, c=0xffc880, k=0.5)
    # clock tower
    tx = -16.0
    t.solid(5.0, 5.0, 19.0, tx, -2.0, 0, c=BR, top=0xe0946c, bottom=0x9a4f3a)
    t.solid(5.8, 5.8, 0.6, tx, -2.0, 19.0, c=0xf1e8d8, snow=True)
    t.solid(4.2, 4.2, 3.0, tx, -2.0, 19.6, c=0xf1e8d8)
    b.hip(4.6, 4.6, 22.6, 5.4, over=0.5, m='plain', c=0x3f8f86, x=tx, y=-2.0)
    for face, fx, fy, wd in faces(5.0, 5.0, tx, -2.0):
        with b.wall(fx, fy, 0, face):
            n = 8 if t.lod else 14
            for i in range(n):
                a0, a1 = i / n * math.tau, (i + 1) / n * math.tau
                t.glow.quad([(0, -0.12, 16.3), (math.cos(a0) * 1.9, -0.12, 16.3 + math.sin(a0) * 1.9), (math.cos(a1) * 1.9, -0.12, 16.3 + math.sin(a1) * 1.9)], scale_c(0xffe6b0, 0.7))
            t.plain.wallq(0.22, 1.5, 0, 16.9, -0.18, L(0x23242c))
            t.plain.wallq(1.0, 0.22, 0.4, 16.3, -0.18, L(0x23242c))
            t.win.wallq(1.6, 2.2, 0, 21.0, 0.32, L(0xffb04e), uv=far_uv(1, 1) if t.lod else None)
            t.uplight(3.6, 10, 0, 4, 0xffb04e, 0.35, y=-0.1)
    # the shed: a barrel of glass, lit from inside, over two platforms
    sy0, n, R, L0 = 9.6, (5 if t.lod else 9), 7.2, 38.0
    bays = 1 if t.lod else 8
    lit = random.Random(8)
    p = lambda a, x, k=1.0: (x, sy0 - math.cos(a) * R * k, 1.6 + math.sin(a) * R * 0.92 * k)
    for j in range(bays):
        xa, xb = -L0 / 2 + L0 * j / bays, -L0 / 2 + L0 * (j + 1) / bays
        for i in range(n):
            a0, a1 = i / n * math.pi, (i + 1) / n * math.pi
            m = 0 if t.lod else 0.13
            c = scale_c((0xffd9a0, 0xffe6c0, 0xffc878)[lit.randrange(3)], lit.uniform(0.55, 0.85))
            if not t.lod and lit.random() < 0.14:
                c = (0.0, 0.0, 0.0)
            # snow sits on the crown
            da = 0.02
            t.win.quad([p(a0 + da, xa + m), p(a0 + da, xb - m), p(a1 - da, xb - m), p(a1 - da, xa + m)][::-1], c, uv=far_uv(12, 2) if t.lod else None)
    for j in range(bays + 1):
        x = -L0 / 2 + L0 * j / bays
        for i in range(n):
            a0, a1 = i / n * math.pi, (i + 1) / n * math.pi
            for x0, x1 in ((x - 0.2, x + 0.2),):
                t.plain.quad([p(a0, x0, 1.02), p(a0, x1, 1.02), p(a1, x1, 1.02), p(a1, x0, 1.02)][::-1], L(0x3f8f86))
    t.plain.quad([(-19, sy0 - 1.7, 8.42), (19, sy0 - 1.7, 8.42), (19, sy0 + 1.7, 8.42), (-19, sy0 + 1.7, 8.42)], L(0xeef4fc))
    for s in (-1, 1):
        t.solid(38, 0.5, 1.7, 0, sy0 + s * R, 0, c=0x9a4f3a)
        # tracks out of both ends
        flatq(t.plain, 3.6, 13.0, s * 20.8, sy0, 0.1, L(0x59627a))
    for y in (sy0 - 3.2, sy0 + 3.2):
        for s in (-1, 1):
            flatq(t.plain, 3.6, 0.2, s * 20.8, y - 0.7, 0.16, L(0xaab4c8))
            flatq(t.plain, 3.6, 0.2, s * 20.8, y + 0.7, 0.16, L(0xaab4c8))
    # nose of the MOON EXPRESS, still boarding insiders
    with b.at(20.6, sy0 - 3.2, 0):
        t.solid(3.8, 2.8, 2.9, 0, 0, 0.5, c=0xd2232f, snow=True)
        t.solid(0.5, 2.0, 1.0, 1.75, 0, 2.0, c=0x2a3a5c)
        b.bulb((2.0, -0.8, 1.1), 0xfff2d0, 0.4)
        b.bulb((2.0, 0.8, 1.1), 0xfff2d0, 0.4)
        b.vent(0.6, 0, 3.6, size=1.8, rate=1.6)
    # forecourt
    b.tree(9.6, -11.4, 6.6, 2.3, pal='multi', star=True)
    b.pool(4.4, 9.6, -11.4, c=0xffb860, k=0.6)
    for i, x in enumerate((-13, -8.6, 15.4)):
        b.car(x, -11.2, rz=90, c=0xf2c230)
    b.pool(6, -11, -11.4, c=0xffb860, k=0.5, sy=0.6)
    for x, y in ((-3, -10.0), (0.6, -11.2), (3.6, -9.4)):
        b.person(x, y, rz=x * 40, coat=(0x35a06a if x < 0 else 0x3f7fd0))
    for sg in (-1, 1):
        t.string((sg * 6.4, -7.1, 7.2), (sg * 18.6, -7.1, 7.2), 'gold', spacing=1.1, size=0.24, out=(0, -1, 0))
    t.done()


def comingsoon(b):
    t = Kit(b)
    b.footprint(18, 14)
    CON, YEL = 0xb4b6c0, 0xf2a82a
    # hole, slab, two floors and then the money moved to an island
    flatq(t.plain, 34, 30, 0, 0, 0.08, L(0x8f7a68))
    t.solid(20, 16, 0.6, 1, 2, 0, c=0x9a9ca8, snow=False)
    for lv in range(2):
        z = 0.6 + lv * 4.0
        for x in (-8, -2.7, 2.7, 8) if not t.lod else (-8, 0, 8):
            for y in (-4.6, 8.6) if t.lod else (-4.6, 2, 8.6):
                t.solid(0.8, 0.8, 3.5, 1 + x, y, z, c=CON)
        t.solid(18.6 - lv * 5, 15.4, 0.5, 1 - lv * 2.5, 2, z + 3.5, c=0xc4c6d0, snow=True)
    if not t.lod:
        for x in (-8, -2.7, 2.7):
            for y in (-4.6, 2, 8.6):
                for k in (-0.2, 0.2):
                    t.solid(0.1, 0.1, 1.7, 1 + x + k, y + k, 8.6, c=0xb0653a)
    t.string((-8.0, -5.7, 4.0), (10.2, -5.7, 4.0), 'warm', spacing=1.6, size=0.28, out=(0, -1, 0), sag=0.4)
    t.string((-8.0, -5.7, 8.0), (5.4, -5.7, 8.0), 'warm', spacing=1.6, size=0.28, out=(0, -1, 0), sag=0.4)
    b.pool(7.5, -1, 1, 4.7, c=0xffa850, k=0.55)
    b.pool(8, 1, -6, 0.14, c=0xffb860, k=0.45)
    # billboard, by far the most finished part of the project
    with b.wall(0, -13.4, 0, 'f'):
        billboard(t, [('COMING SOON', 2.7, 0xffffff, 1.4), ('since forever', 1.15, 0xffc233, -1.5)], 20, 6.6, 0, 7.6, bg=0x1f55c8, bk=0.42, border=0xffc233, legs=4.0, two=True)
        b.beam(20, 24, 5, 0, 0, c=0x8fb8ff, k=0.5)
    # crane
    mx, my, H = -11.6, 6.6, 33.0
    t.solid(4.0, 4.0, 1.2, mx, my, 0, c=CON, snow=True)
    if t.lod:
        t.solid(1.2, 1.2, H, mx, my, 1.0, c=YEL)
    else:
        for sx in (-1, 1):
            for sy in (-1, 1):
                t.solid(0.28, 0.28, H, mx + sx * 0.8, my + sy * 0.8, 1.0, c=YEL)
        k = 14
        for i in range(k):
            z0, z1 = 1.2 + H * i / k, 1.2 + H * (i + 1) / k
            s = 1 if i % 2 else -1
            for face, fx, fy, wd in faces(1.7, 1.7, mx, my):
                with b.wall(fx, fy, 0, face):
                    t.plain.quad([(-0.8 * s, 0, z0), (-0.8 * s, 0, z0 + 0.3), (0.8 * s, 0, z1), (0.8 * s, 0, z1 - 0.3)], L(YEL), two=True)

    def jib(m):
        z = 1.4 + H
        with m.b.at(mx, my, z):
            m.solid(1.9, 1.9, 1.9, 0, 0, 0, c=0xf4f6fa)
            m.plain.quad([(-0.7, -0.97, 0.7), (0.7, -0.97, 0.7), (0.7, -0.97, 1.6), (-0.7, -0.97, 1.6)], L(0x2a3a5c))
            m.solid(0.5, 0.5, 5.6, 0, 0, 1.9, c=YEL)
            for y, zz in ((-0.6, 2.0), (0.6, 2.0), (0, 3.2)):
                m.solid(24.0, 0.2, 0.2, 12.4, y, zz, c=YEL)
            for i in range(12):
                x = 1 + i * 2
                for y in (-0.6, 0.6):
                    m.plain.quad([(x, y, 2.1), (x + 0.25, y, 2.1), (x + 1.1, 0, 3.3), (x + 0.85, 0, 3.3)], L(YEL), two=True)
                    m.plain.quad([(x + 0.85, 0, 3.3), (x + 1.1, 0, 3.3), (x + 2.0, y, 2.1), (x + 1.75, y, 2.1)], L(YEL), two=True)
            m.solid(8.0, 1.0, 0.3, -4.4, 0, 2.0, c=YEL)
            m.solid(2.4, 1.6, 2.2, -7.2, 0, 0.6, c=CON)
            for x1, z1 in ((23, 3.3), (-8, 2.2)):
                m.plain.quad([(0, 0.05, 7.4), (0, -0.05, 7.3), (x1, -0.05, z1), (x1, 0.05, z1 + 0.12)], L(0xb4bfd4), two=True)
            m.b.lights((1.5, 0, 3.5), (24, 0, 3.5), 'multi', spacing=1.25, size=0.34, out=(0, 0, 1))
            m.b.bulb((24.6, 0, 3.4), 0xff3030, 0.6)
            m.b.bulb((0, 0, 7.8), 0xff3030, 0.6)
            # on the hook: the roadmap. it is a sheet of plywood with a star on it.
            m.solid(0.08, 0.08, 9.0, 17, 0, -7.0, c=0xb4bfd4)
            with m.b.at(17, 0, -11.0):
                hang_tree(m, 4.2, 1.6)
    b.spinner('jib', jib, 'y', 0.07, (mx, my, 0))
    # machines and cabins
    with b.at(11.6, -8.4, 0, 35):
        for sy in (-1, 1):
            t.solid(3.6, 0.7, 0.9, 0, sy * 1.1, 0.05, c=0x3a3f4e, snow=False)
        t.solid(3.0, 2.4, 1.3, 0.2, 0, 1.0, c=YEL, snow=True)
        t.solid(1.2, 1.1, 1.4, -0.6, -0.6, 2.3, c=0x3a4a72, snow=True)
        for a, z, l, x in ((38, 2.0, 4.6, -1.2), (-52, 4.6, 3.8, -4.6)):
            b.box(l, 0.45, 0.5, x - l * 0.36 * math.cos(math.radians(a)), 0.5, z + (l * 0.3 * math.sin(math.radians(a)) if a > 0 else -l * 0.32), c=YEL, bevel=0, rot=(0, math.radians(a), 0), snow=False)
    for i, (c, z) in enumerate(((0x3f7fd0, 0.1), (0xf4f6fa, 2.7))):
        t.solid(6.0, 2.5, 2.5, -12.0, -7.6, z, c=c, snow=(i == 1))
        t.panes('f', -12.0, -8.85, 5.4, z, 2.5, 3, 1.2, 1.0, [[0xffd088, None, 0xffc068] if i else [None, 0xd9f0ff, None]], sill=0.9)
    for i in range(3):
        t.solid(1.2, 1.2, 2.3, 6.4 + i * 1.5, 12.8, 0, c=0x35a0a0, snow=True)       # the only plumbing delivered so far
    for i, (x, y) in enumerate(((13.4, 3.0), (13.4, 5.4), (14.0, 8.0))):
        b.cyl(0.9, 0.5 + 0.5 * i, x, y, 0, c=0xb07a4a, seg=8, snow=True)
    # hoarding
    for x0, y0, x1, y1 in ((-16.6, 14.6, 16.6, 14.6), (-16.6, -14.4, -16.6, 14.6), (16.6, -14.4, 16.6, 14.6), (-16.6, -14.4, -6, -14.4), (8, -14.4, 16.6, -14.4)):
        w_, d_ = max(0.25, x1 - x0), max(0.25, y1 - y0)
        t.solid(w_, d_, 1.9, (x0 + x1) / 2, (y0 + y1) / 2, 0, c=0x2f8f93, snow=True)
        if not t.lod:
            nn = int(max(w_, d_) / 6)
            for i in range(nn + 1):
                b.bulb((x0 + (x1 - x0) * i / max(1, nn), y0 + (y1 - y0) * i / max(1, nn), 2.4), 0xffa030, 0.34)
    b.person(3, -10.6, rz=0, coat=0xf2843a, hat=0xf2c230)
    b.person(4.4, -10.2, rz=-60, coat=0xf2843a, hat=0xf2c230)
    b.person(5.4, -11.2, rz=-120, coat=0xf2843a, hat=0xf2c230)
    t.done()


def church(b):
    t = Kit(b)
    b.footprint(13, 26)
    W, ROOF = 0xf0e6d2, 0x3a7f8c
    t.solid(11, 21, 8.0, 0, 3.0, 0, c=W, top=0xfff6e4, bottom=0xc9bda6)
    b.gable(21.4, 11, 8.0, 6.6, over=0.6, over_end=0.3, m='plain', c=ROOF, wall=('plain', W), x=0, y=3.0, axis='y', lip=False)
    for sg in (-1, 1):
        t.solid(3.4, 6.0, 6.0, sg * 6.8, 7.4, 0, c=W, bottom=0xc9bda6)
        t.solid(3.9, 6.5, 0.4, sg * 6.8, 7.4, 6.0, c=ROOF, snow=True)
    # tower and spire
    ty = -8.6
    t.solid(6.4, 6.4, 19.0, 0, ty, 0, c=W, top=0xfff6e4, bottom=0xc9bda6)
    t.solid(7.2, 7.2, 0.6, 0, ty, 19.0, c=0xffffff, snow=True)
    for sx in (-1, 1):
        for sy in (-1, 1):
            t.solid(1.1, 1.1, 5.0, sx * 2.5, ty + sy * 2.5, 19.6, c=W)
    b.cyl(2.0, 5.0, 0, ty, 19.6, m='glow3', c=scale_c(0xffb84e, 0.6), seg=8)
    b.pool(3.6, 0, ty, 19.75, c=0xffb04e, k=0.7)
    b.ball(1.0, 0, ty, 22.0, c=0xc28f2c, scale=(1, 1, 1.15), sub=1, snow=False)
    t.solid(6.6, 6.6, 0.5, 0, ty, 24.6, c=0xffffff)
    b.cyl(4.4, 12.5, 0, ty, 25.1, c=ROOF, r2=0.12, seg=4 if t.lod else 8, snow=False, top=0x6fc4c8, bottom=0x2f6a78, rot=(0, 0, math.pi / (4 if t.lod else 8)))
    t.gold(0.25, 0.25, 2.4, 0, ty, 37.2)
    t.gold(1.4, 0.25, 0.25, 0, ty, 38.6)
    for face, fx, fy, wd in faces(6.4, 6.4, 0, ty):
        with b.wall(fx, fy, 0, face):
            t.uplight(5.6, 14, 0, 5.0 if face != 'f' else 9.5, 0xffc070, 0.55, spread=1.02)
            n = 8 if t.lod else 14
            for i in range(n):
                a0, a1 = i / n * math.tau, (i + 1) / n * math.tau
                t.glow.quad([(0, -0.2, 16.0), (math.cos(a0) * 1.7, -0.2, 16.0 + math.sin(a0) * 1.7), (math.cos(a1) * 1.7, -0.2, 16.0 + math.sin(a1) * 1.7)], scale_c(0xfff2d0, 0.65))
            t.plain.wallq(0.2, 1.3, 0, 16.5, -0.26, L(0x23242c))
            t.plain.wallq(0.9, 0.2, -0.35, 16.0, -0.26, L(0x23242c))
        t.string((fx + (-3.6 if face in 'fb' else 0), fy + (0 if face in 'fb' else -3.6), 19.3), (fx + (3.6 if face in 'fb' else 0), fy + (0 if face in 'fb' else 3.6), 19.3), 'gold', spacing=0.9, size=0.24,
                 out={'f': (0, -1, 0), 'b': (0, 1, 0), 'l': (-1, 0, 0), 'r': (1, 0, 0)}[face])
    # door, rose window, coloured glass
    with b.wall(0, ty - 3.2, 0, 'f'):
        t.solid(3.4, 0.7, 4.6, 0, -0.2, 0, c=0xffffff)
        t.glow.wallq(2.2, 3.6, 0, 1.9, -0.6, scale_c(0xffc068, 0.5))
        cols = (0xff3d5a, 0xffc233, 0x35d07a, 0x3f9fff, 0xb05aff, 0xff7ab0)
        n = 6 if t.lod else 12
        for i in range(n):
            a0, a1 = i / n * math.tau + 0.04, (i + 1) / n * math.tau - 0.04
            t.win.quad([(math.cos(a0) * 0.3, -0.12, 8.0 + math.sin(a0) * 0.3), (math.cos(a0) * 1.6, -0.12, 8.0 + math.sin(a0) * 1.6), (math.cos(a1) * 1.6, -0.12, 8.0 + math.sin(a1) * 1.6), (math.cos(a1) * 0.3, -0.12, 8.0 + math.sin(a1) * 0.3)], L(cols[i % 6]))
        b.beam(3.4, 8, 6, 0, 0, c=0xffc070, k=0.6)
    glass = (0xff5a6a, 0xffc233, 0x3fd08a, 0x4fa8ff, 0xb878ff)
    for face, sg in (('l', -1), ('r', 1)):
        with b.wall(sg * 5.5, 3.0, 0, face):
            for i in range(5):
                x = -8.0 + i * 4.0
                c = L(glass[i])
                t.win.wallq(1.5, 3.8, x, 4.1, -0.1, c)
                t.win.quad([(x - 0.75, -0.1, 6.0), (x + 0.75, -0.1, 6.0), (x, -0.1, 7.1)], c)
                if not t.lod:
                    t.spill.quad([(x - 0.8, -0.5, 0.1), (x - 1.6, -5.5, 0.1), (x + 1.6, -5.5, 0.1), (x + 0.8, -0.5, 0.1)], [scale_c(glass[i], 0.5), (0, 0, 0), (0, 0, 0), scale_c(glass[i], 0.5)])
    # the graveyard: gone, not forgotten, still in the portfolio
    r = random.Random(12)
    for i in range(5):
        for j in range(4):
            x, y = 9.6 + (j % 2) * 2.7 if j < 2 else -9.6 - (j % 2) * 2.7, -9.0 + i * 2.9
            if abs(x) < 11 and y > 2.5:
                continue
            h = r.uniform(0.9, 1.6)
            t.solid(1.1, 0.3, h, x, y, 0, c=r.choice((0x8a93a8, 0xa4acbe, 0x767f96)), snow=True, detail=(i % 2 == 1), rz=r.uniform(-8, 8))
            if r.random() < 0.45 and not t.lod:
                b.bulb((x + 0.4, y - 0.5, 0.25), 0xff5030, 0.22)
                b.pool(1.2, x + 0.3, y - 0.6, 0.08, c=0xff6a3a, k=0.5)
    with b.at(-9.8, -13.6, 0, 12):
        t.solid(5.0, 0.35, 2.4, 0, 0, 0.9, c=0x2a3350, snow=True)
        with b.wall(0, -0.18, 0, 'f'):
            t.neon('CONFESS', 0.95, 0, 2.55, -0.06, c=0xffe0a0, k=0.8)
            t.neon('non-custodial', 0.6, 0, 1.55, -0.06, c=0x9fe8ff, k=0.7)
        b.pool(3.0, 0, -1.4, c=0xffd090, k=0.45)
    b.tree(9.8, -13.2, 6.4, 2.2, pal='multi', star=True)
    b.pool(4.2, 9.8, -13.2, c=0xffb860, k=0.55)
    b.fence([(-13.4, -16.0), (-2.2, -16.0)], h=1.1, c=0x3a4266, m='plain')
    b.fence([(2.2, -16.0), (13.4, -16.0)], h=1.1, c=0x3a4266, m='plain')
    b.hedge((-13.4, -15.4), (-13.4, 13.6), 1.2, 0.8)
    b.hedge((13.4, -15.4), (13.4, 13.6), 1.2, 0.8)
    t.done()


O = lambda fn, seed, deck, **k: dict(fn=fn, seed=seed, mats=(), kind='landmark', style=fn.__name__, deck=deck, **k)
make('city_landmarks', {
    'landmark_temple': O(temple, 101, 14.4),
    'landmark_harbour': O(harbour, 102, 11.0),
    'landmark_fair': O(fair, 103, 16.0),
    'landmark_station': O(station, 104, 14.0),
    'landmark_comingsoon': O(comingsoon, 105, 9.0),
    'landmark_church': O(church, 106, 14.6),
}, finish=dict(snow_tris=500, thick=0.3, voxel=0.22, ao_dist=3.0, ao_strength=0.6), gap=52, views=((-28, 30), (150, 36)), res=900)
