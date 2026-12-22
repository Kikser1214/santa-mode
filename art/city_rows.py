"""
Trenchtown's honest streets: people who bought the top and still put up lights.
  townhouse_a  mustard, gambrel roof with bare red flanks, washing on the line
  townhouse_b  teal, slate mansard with two lit dormers
  townhouse_c  cream, stepped Dutch gable, red tiles on the side where the sun was
  townhouse_d  rose brick, flat roof with a life on it: snowman, fairy lights, deck chair, water tank
  trailer_a    pink single-wide, awning, flamingos in hats
  trailer_b    silver caravan with a porch, tyres on the roof so it stays, pickup under snow
  shop_bar     THE DIP: a beer glass on the roof as big as a car
  shop_pawn    PAWN & PRAY: three golden balls
  shop_bagels  BAGS & BAGELS: the bagel
  shop_rugs    HONEST RUGS (they stay where they are) and the delivery truck
kind 'house', one chimney each. Roofs differ in shape and colour because the player only ever sees roofs.
    node tools/art.mjs city_rows [name ...]
"""
from city import *

reset()
CREAM = 0xf7ecd6


def panel(t, p0, p1, y0, y1, c, th=0.22, snow=False):
    """A roof slope: the plank between two (x, z) points, y0..y1 long."""
    (x0, z0), (x1, z1) = p0, p1
    d = math.hypot(x1 - x0, z1 - z0)
    nx, nz = -(z1 - z0) / d * th, (x1 - x0) / d * th
    if nz < 0:
        nx, nz = -nx, -nz
    v = [(x0, y0, z0), (x1, y0, z1), (x1 + nx, y0, z1 + nz), (x0 + nx, y0, z0 + nz), (x0, y1, z0), (x1, y1, z1), (x1 + nx, y1, z1 + nz), (x0 + nx, y1, z0 + nz)]
    f = [(0, 1, 2, 3), (5, 4, 7, 6), (3, 2, 6, 7), (0, 3, 7, 4), (1, 5, 6, 2)]
    t.b.mesh(v, f, c=c, fix=True, snow=snow, angle=20)
    if t.lod and snow:
        o = 0.12
        t.b.mesh([(x0 + nx, y0, z0 + nz + o), (x1 + nx, y0, z1 + nz + o), (x1 + nx, y1, z1 + nz + o), (x0 + nx, y1, z0 + nz + o)], [(0, 1, 2, 3)] if x1 > x0 else [(3, 2, 1, 0)], m='snow', c=SNOW, snow=False)


def profile(t, pts, y0, y1, c, top=None):
    """A wall with the outline of the roof behind it: pts = (x, z) anticlockwise seen from the front, from y0 to y1."""
    n = len(pts)
    v = [(x, y0, z) for x, z in pts] + [(x, y1, z) for x, z in pts]
    t.b.mesh(v, [tuple(range(n)), tuple(reversed(range(n, 2 * n)))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)], c=c, fix=True, snow=False, top=top, angle=20)


def front(t, W, D, seed, door, dx, floors=3, fh=3.1, z0=1.1, pal='multi', trim=CREAM, sills=True, shut=None, n=3):
    """Street side (and a plain back) of a row house: stoop, door, windows with trim, flower boxes under snow."""
    b = t.b
    r = random.Random(seed)
    cell = (W - 0.8) / n
    col = 0 if dx < 0 else n - 1
    with b.wall(0, -D / 2, 0, 'f'):
        x = -W / 2 + 0.4 + (col + 0.5) * cell
        for i in range(1 if t.lod else 3):
            t.solid(1.9, 0.45 * (3 - i), z0 * (i + 1) / 3 if not t.lod else z0 * 0.7, x, -0.225 * (3 - i), 0, c=0xb9c0cf, snow=(i == 0))
        b.door(1.15, 2.2, x, z0, c=door, pal=pal, ground=0.0)
        for f in range(floors):
            for i in range(n):
                if f == 0 and i == col:
                    continue
                xx, zz = -W / 2 + 0.4 + (i + 0.5) * cell, z0 + 1.35 + f * fh
                lit = r.random() < 0.78
                c = L(r.choice(WARM) if r.random() < 0.85 else r.choice(TV)) if lit else (0, 0, 0)
                if t.lod:
                    if lit:
                        t.win.wallq(1.2, 1.7, xx, zz, -0.12, c)
                    continue
                b.plate(1.42, 1.9, 0.1, xx, zz, c=trim, snow=False)
                t.win.wallq(1.1, 1.58, xx, zz, -0.13, [c, c, scale_c(c, 0.72), scale_c(c, 0.72)])
                b.quad(0.08, 1.58, xx, zz, y=-0.17, c=trim, snow=False)
                b.quad(1.1, 0.08, xx, zz + 0.15, y=-0.17, c=trim, snow=False)
                if shut is not None:
                    for sg in (-1, 1):
                        b.quad(0.36, 1.8, xx + sg * 0.92, zz, y=-0.06, c=shut, snow=False)
                elif sills and f:
                    t.solid(1.6, 0.34, 0.3, xx, -0.2, zz - 1.2, c=0x3a8f58, snow=True)
                if f == 0:
                    b.beam(1.4, 3.6, 3.6, xx, 0, c=0xffb050, k=0.5)
    g = litgrid(seed + 5, floors, 2, 0.5, 0.1)
    t.panes('b', 0, D / 2, W - 1.4, z0, fh, 2, 1.2, 1.5, g, sill=0.6)
    return x


def townhouse_a(b):
    t = Kit(b)
    W, D, ez = 7.4, 11.4, 9.4
    b.footprint(W, D)
    WALL, RED = 0xe8b04a, 0xb8473a
    t.solid(W, D, ez, c=WALL, top=0xf4c668, bottom=0xb98434)
    prof = [(-3.95, 9.2), (-2.7, 12.4), (0, 13.9), (2.7, 12.4), (3.95, 9.2)]
    profile(t, [(-3.6, 9.4), (3.6, 9.4), (2.55, 12.3), (0, 13.75), (-2.55, 12.3)], -D / 2, D / 2, WALL)
    for i, (p, q) in enumerate(zip(prof, prof[1:])):
        panel(t, p, q, -D / 2 - 0.4, D / 2 + 0.4, RED, snow=i in (1, 2))
    front(t, W, D, 21, 0x2f7f93, -1, trim=CREAM, floors=3, fh=2.75)
    with b.wall(0, -D / 2, 0, 'f'):
        b.window(1.5, 1.7, 0, 11.2, c=0xffb84a, trim=CREAM, sill=False, spill=False)
        if not t.lod:
            t.string((-3.95, -0.45, 9.25), (-2.7, -0.45, 12.45), 'multi', spacing=0.55, size=0.2, out=(0, -1, 0))
            t.string((-2.7, -0.45, 12.45), (0, -0.45, 13.95), 'multi', spacing=0.55, size=0.2, out=(0, -1, 0))
            t.string((0, -0.45, 13.95), (2.7, -0.45, 12.45), 'multi', spacing=0.55, size=0.2, out=(0, -1, 0))
            t.string((2.7, -0.45, 12.45), (3.95, -0.45, 9.25), 'multi', spacing=0.55, size=0.2, out=(0, -1, 0))
        else:
            t.string((-3.95, -0.5, 9.3), (3.95, -0.5, 9.3), 'multi', spacing=0.6, size=0.2, out=(0, -1, 0))
    b.chimney(1.6, 2.6, 12.0, 15.0, 1.35, 1.35, m='plain', c=0xa84a3c, crown=CREAM)
    aerial(t, -1.2, -2.6, 13.2, 2.6, rz=20)
    t.done()


def townhouse_b(b):
    t = Kit(b)
    W, D, ez = 7.6, 11.6, 9.6
    b.footprint(W, D)
    WALL, SLATE = 0x3f9a98, 0x4a4f86
    t.solid(W, D, ez, c=WALL, top=0x58b8b2, bottom=0x2c6f74)
    t.solid(W + 0.7, D + 0.7, 0.4, 0, 0, ez, c=CREAM, snow=True)
    # mansard: steep slate on four sides, snow only on the flat top
    a, c_, h = (W / 2 + 0.2, D / 2 + 0.2), (W / 2 - 1.0, D / 2 - 1.0), 3.0
    z0, z1 = ez + 0.4, ez + 0.4 + h
    v = [(-a[0], -a[1], z0), (a[0], -a[1], z0), (a[0], a[1], z0), (-a[0], a[1], z0), (-c_[0], -c_[1], z1), (c_[0], -c_[1], z1), (c_[0], c_[1], z1), (-c_[0], c_[1], z1)]
    b.mesh(v, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], c=SLATE, fix=True, snow=False, top=0x6a70ae, bottom=0x3a3f70, angle=20)
    t.solid(2 * c_[0] + 0.3, 2 * c_[1] + 0.3, 0.3, 0, 0, z1, c=0x7a3f8a, snow=True)
    t.cap(2 * c_[0], 2 * c_[1], 0, 0, z1 + 0.1)
    for face, fx, fy, wd in (('f', 0, -a[1], W), ('b', 0, a[1], W)):
        with b.wall(fx, fy, 0, face):
            for x in (-1.75, 1.75):
                t.solid(1.7, 1.5, 2.1, x, 0.75, z0 + 0.2, c=CREAM)
                t.solid(2.1, 1.9, 0.25, x, 0.7, z0 + 2.3, c=SLATE, snow=True)
                w = L(0xffc068 if x * (1 if face == 'f' else -1) < 0 else 0xffd9a0)
                t.win.wallq(1.1, 1.45, x, z0 + 1.2, -0.05 if not t.lod else -0.15, w)
    for sg, face in ((-1, 'l'), (1, 'r')):
        with b.wall(sg * a[0], 0, 0, face):
            t.solid(1.7, 1.5, 2.1, 0, 0.75, z0 + 0.2, c=CREAM, detail=True)
            if not t.lod:
                t.win.wallq(1.1, 1.45, 0, z0 + 1.2, -0.05, L(0xffb04e))
    front(t, W, D, 33, 0xf2b441, 1, trim=CREAM, floors=3, fh=2.8, pal='gold')
    t.string((-W / 2 - 0.3, -D / 2 - 0.4, ez + 0.15), (W / 2 + 0.3, -D / 2 - 0.4, ez + 0.15), 'gold', spacing=0.5, size=0.2, out=(0, -1, 0))
    b.chimney(-1.4, 1.8, z1, z1 + 2.2, 1.35, 1.35, m='plain', c=0x2c6f74, crown=CREAM)
    dish(t, 1.5, -3.6, z1 + 0.3, 0.75, rz=30)
    t.done()


def townhouse_c(b):
    t = Kit(b)
    W, D, ez = 7.4, 11.6, 9.0
    b.footprint(W, D)
    WALL, TILE = 0xf2e4c6, 0xc8583a
    t.solid(W, D, ez, c=WALL, top=0xfff2d8, bottom=0xc4b08c)
    # stepped gable, front and back
    steps = [(3.9, 9.0), (3.9, 10.2), (2.9, 10.2), (2.9, 11.6), (1.9, 11.6), (1.9, 13.0), (0.9, 13.0), (0.9, 14.3)]
    pts = steps + [(-x, z) for x, z in reversed(steps)]
    for y in (-D / 2, D / 2 - 0.4):
        for (w2, za, zb) in ((3.9, 9.0, 10.2), (2.9, 10.2, 11.6), (1.9, 11.6, 13.0), (0.9, 13.0, 14.3)):
            t.solid(2 * w2, 0.4, zb - za, 0, y + 0.2, za, c=WALL, snow=True)
            if not t.lod:
                t.solid(2 * w2 + 0.2, 0.55, 0.14, 0, y + 0.2, zb - 0.14, c=0xffffff, snow=True)
    panel(t, (0, 13.0), (4.0, 8.8), -D / 2 + 0.4, D / 2 - 0.4, TILE, snow=True)
    panel(t, (-4.0, 8.8), (0, 13.0), -D / 2 + 0.4, D / 2 - 0.4, TILE, snow=False)
    if not t.lod:
        # what the sun left on the warm side
        for y0, y1, k0, k1 in ((-5.2, -2.2, 0.0, 0.3), (-1.0, 4.4, 0.0, 0.2), (1.0, 5.2, 0.62, 0.95)):
            p = lambda k: (-4.0 + 4.0 * k, 8.8 + 4.2 * k)
            panel(t, p(k0), p(k1), y0, y1, SNOW, th=0.34)
    x = front(t, W, D, 47, 0x2f8f5a, 1, trim=0xffffff, floors=3, fh=2.65, shut=0x2f7f6a)
    with b.wall(0, -D / 2, 0, 'f'):
        b.window(1.3, 1.6, 0, 10.7, c=0xffa83e, trim=0xffffff, sill=False, spill=False)
        t.solid(0.24, 1.5, 0.24, 0, -0.5, 12.6, c=0x7a5236, detail=True)
        b.star(0, -0.5, 12.0, 0.75)
    t.string((-3.8, -D / 2 - 0.12, 8.7), (3.8, -D / 2 - 0.12, 8.7), 'warm', spacing=0.5, size=0.2, out=(0, -1, 0))
    b.chimney(-1.7, 1.4, 10.0, 14.8, 1.4, 1.4, m='plain', c=0xc8583a, crown=0xffffff)
    t.done()


def townhouse_d(b):
    t = Kit(b)
    W, D, ez = 7.6, 11.8, 11.0
    b.footprint(W, D)
    WALL = 0xd97a72
    t.solid(W, D, ez, c=WALL, m='brick', uv=1.6, top=0xe88f84, bottom=0xa8554e)
    t.parapet(W, D, ez, 0.8, 0.35, c=0xf7ecd6)
    if not t.lod:
        t.solid(W - 0.7, D - 0.7, 0.06, 0, 0, ez, c=0xb0764a, snow=False)       # swept boards
        t.solid(3.4, 4.0, 0.12, 1.5, 3.4, ez, c=0xeef4fc, snow=True)
    else:
        b.flat(W, D, 0, 0, z=ez + 0.6, c=0xa87e66, snow=False)
    front(t, W, D, 58, 0x5a3f9a, -1, trim=CREAM, floors=3, fh=3.05)
    # life on the roof
    with b.at(0, 0, ez):
        b.snowman(-2.0, -3.6, rz=-20, s=1.05, scarf=0x35a06a)
        with b.at(2.3, -3.9, 0, 30):
            t.solid(0.8, 1.7, 0.35, 0, 0, 0.1, c=0x3f7fd0, detail=True)
            b.box(0.8, 0.12, 1.0, 0, 0.8, 0.3, c=0x3f7fd0, bevel=0, rot=(math.radians(-25), 0, 0), snow=False, detail=True)
    washing(t, (-3.0, -0.6), (3.0, -0.6), ez, 1.9, seed=6)
    tank(t, 1.7, 3.7, ez + 0.1, r=1.15, h=1.9, leg=1.1)
    b.chimney(-1.9, 2.8, ez, ez + 2.9, 1.4, 1.4, m='brick', c=0xa8554e, crown=CREAM)
    for x in (-3.5, 3.5):
        t.solid(0.12, 0.12, 2.8, x, -5.6, ez + 0.6, c=0x6a4a36, detail=True)
        t.solid(0.12, 0.12, 2.8, x, 1.0, ez + 0.6, c=0x6a4a36, detail=True)
        t.string((x, -5.6, ez + 3.3), (x, 1.0, ez + 3.3), 'multi', spacing=0.6, size=0.22, sag=0.5)
    t.string((-3.5, -5.6, ez + 3.3), (3.5, -5.6, ez + 3.3), 'multi', spacing=0.6, size=0.22, sag=0.5)
    b.pool(4.4, 0, -2.6, ez + 0.16, c=0xffb060, k=0.65, sy=0.9)
    t.done()


def trailer_a(b):
    t = Kit(b)
    b.footprint(12.6, 4.6)
    PINK = 0xf29ab0
    t.solid(12.2, 4.0, 0.7, 0, 0, 0, c=0x6a7288)
    t.solid(12.6, 4.4, 2.7, 0, 0, 0.7, c=PINK, top=0xffb4c4, bottom=0xc8708a)
    t.solid(12.64, 4.44, 0.5, 0, 0, 1.3, c=0xfff2e0)
    b.gable(12.6, 4.4, 3.4, 0.8, over=0.35, over_end=0.3, m='plain', c=0x4a9aa8, wall=('plain', PINK), lip=False)
    r = random.Random(3)
    with b.wall(0, -2.2, 0, 'f'):
        b.door(1.0, 2.0, 1.2, 0.95, c=0x2f8f93, ground=0)
        t.solid(2.0, 1.3, 0.8, 1.2, -0.65, 0, c=0x9a6a44, snow=True)
        for x, c in ((-4.4, 0xffc068), (-1.6, 0xffb04e), (4.4, 0x9fd0ff)):
            b.window(1.6, 1.1, x, 2.3, c=c, trim=0xfff2e0, sill=False)
        # striped awning
        for i in range(2 if t.lod else 6):
            w = 5.2 / (2 if t.lod else 6)
            x = -5.6 + i * w
            t.plain.quad([(x, -2.4, 2.7), (x + w, -2.4, 2.7), (x + w, 0, 3.35), (x, 0, 3.35)], L(0x2f8f93 if i % 2 else 0xfff2e0), two=True)
        for x in (-5.5, -0.5):
            t.solid(0.1, 0.1, 2.7, x, -2.3, 0, c=0xe6eaf2, detail=True)
        # flamingos. in December.
        if not t.lod:
            for i, x in enumerate((3.4, 4.6, 5.6)):
                y = -3.2 - 0.5 * (i % 2)
                t.solid(0.06, 0.06, 0.9, x, y, 0, c=0x8a5a44)
                b.ball(0.32, x, y, 1.05, c=0xff5a94, scale=(1.4, 0.7, 0.8), sub=1, snow=False)
                b.box(0.12, 0.12, 0.75, x + 0.4, y, 1.1, c=0xff5a94, bevel=0, snow=False)
                b.cyl(0.18, 0.4, x + 0.4, y, 1.8, c=0xd2232f, r2=0.02, seg=6, snow=False)
    t.panes('b', 0, 2.2, 10, 0.8, 2.6, 4, 1.4, 1.0, litgrid(8, 1, 4, 0.5), sill=1.0)
    t.string((-6.6, -2.6, 3.35), (6.6, -2.6, 3.35), 'multi', spacing=0.5, size=0.2, out=(0, -1, 0))
    b.stovepipe(3.4, 0.6, 3.6, 5.6, 0.5)
    dish(t, -4.4, 0.2, 4.0, 0.7, rz=25)
    washing(t, (-5.8, 4.4), (1.0, 4.4), 0, 1.8, seed=11)
    b.snowman(-5.2, -4.6, rz=15, s=0.85)
    b.fence([(-7.0, -5.8), (0.0, -5.8)], h=0.8, c=0xfff2e0, m='plain')
    b.pool(3.6, -3, -3.2, c=0xffb860, k=0.5)
    t.done()


def trailer_b(b):
    t = Kit(b)
    b.footprint(11.4, 4.8)
    SIL = 0xc4d0e0
    # a caravan: a loaf on wheels
    half = [(-5.4, 0.8), (5.4, 0.8), (5.7, 2.0), (5.3, 3.3), (4.4, 3.8), (-4.4, 3.8), (-5.3, 3.3), (-5.7, 2.0)]
    ob = slab(half, 4.2, bevel=0 if t.lod else 0.35, seg=1)
    b.reg(ob, 'plain', SIL, top=0xe4ecf6, bottom=0x8a9ab4)
    if t.lod:
        b.flat(10.0, 4.2, 0, 0, z=3.95, m='snow', c=SNOW, snow=False)
    t.solid(10.6, 4.26, 0.34, 0, 0, 1.5, c=0xe0672f)
    for x in (-1.0, 1.0):
        for y in (-2.1, 2.1):
            b.cyl(0.55, 0.3, x, y - 0.15 if y > 0 else y + 0.15, 0.55, c=0x2a2d38, seg=9, rot=(math.pi / 2, 0, 0), snow=False, detail=True)
    with b.wall(0, -2.1, 0, 'f'):
        b.door(0.95, 1.9, 2.4, 1.0, c=0xe0672f, ground=0, wreath=True)
        for x, c in ((-3.8, 0xffc068), (-1.2, 0xffd9a0), (4.4, 0x9fd0ff)):
            b.window(1.5, 0.9, x, 2.6, c=c, trim=0xe6ecf6, sill=False)
        # porch of pallets
        t.solid(4.2, 2.2, 0.9, 2.2, -1.2, 0, c=0x9a6a44, snow=True)
        t.solid(4.6, 2.5, 0.16, 2.2, -1.2, 3.5, c=0x7fae5a, snow=True)
        for x in (0.2, 4.2):
            t.solid(0.12, 0.12, 2.6, x, -2.2, 0.9, c=0x7a5236)
    t.panes('b', 0, 2.1, 8, 1.0, 2.4, 3, 1.4, 0.9, litgrid(18, 1, 3, 0.6), sill=1.1)
    # tyres: load bearing
    if not t.lod:
        for x, y in ((-3.6, 0.7), (-1.9, -0.8), (0.4, 0.9)):
            b.reg(torus(0.5, 0.2, (x, y, 4.05), seg=10, ring=5), 'plain', 0x3a3f4e, snow=True)
    b.stovepipe(3.2, 0.7, 3.6, 5.5, 0.5)
    aerial(t, -4.4, 0.4, 3.8, 2.8, rz=-25)
    t.string((-5.5, -2.35, 3.55), (5.5, -2.35, 3.55), 'multi', spacing=0.5, size=0.2, out=(0, -1, 0), sag=0.25)
    b.car(-3.6, -5.0, rz=78, c=0x3f7fd0, kind='pickup')
    with b.at(3.6, -5.2):
        b.cyl(0.6, 0.9, 0, 0, 0, c=0x8a4a34, seg=8, snow=False)
        b.ball(0.5, 0, 0, 1.05, m='glow3', c=scale_c(0xff8a2a, 0.8), scale=(1, 1, 1.4), sub=1)
        b.pool(4.0, 0, 0, c=0xff9a3a, k=0.75)
        b.person(1.4, 0.3, rz=-80, coat=0x35a06a)
        b.person(-1.3, 0.6, rz=70, coat=0xd2843a)
    b.vent(3.6, -5.2, 1.6, size=1.2, rate=1.0, warm=0.7)
    t.done()


def shop(t, wall, trim, name, ncol, awn, seed, W=10.6, D=10.6, ez=7.0, sub=None):
    """Corner shop: lit window front, striped awning, neon name, flat above, room on the roof for the thing."""
    b = t.b
    b.footprint(W, D)
    t.solid(W, D, ez, c=wall, top=scale_hex(wall, 1.12), bottom=scale_hex(wall, 0.75))
    t.parapet(W, D, ez, 0.7, 0.35, c=trim)
    if not t.lod:
        t.solid(W - 0.7, D - 0.7, 0.05, 0, 0, ez, c=0x8a93a8, snow=True)
    for face, fx, fy, wd in faces(W, D):
        if face == 'b':
            t.panes(face, fx, fy, wd, 0.6, 3.3, 3, 1.4, 1.5, litgrid(seed, 2, 3, 0.4), sill=0.7)
            continue
        if face != 'l':
            with b.wall(fx, fy, 0, face):
                n = 2 if t.lod else 4
                for i in range(n):
                    w = (wd - 1.4) / n
                    x = -wd / 2 + 0.7 + (i + 0.5) * w
                    c = L((0xffc878, 0xffd9a0, 0xffb860, 0xffe0b0)[i % 4])
                    t.win.wallq(w - 0.2, 2.2, x, 1.7, -0.08, c)
                k = 2 if t.lod else 10
                for i in range(k):
                    w = (wd - 0.6) / k
                    x = -wd / 2 + 0.3 + i * w
                    t.plain.quad([(x, -1.7, 2.75), (x + w, -1.7, 2.75), (x + w, 0, 3.6), (x, 0, 3.6)], L(awn if i % 2 else 0xfff2e0), two=True)
                b.beam(wd - 1, wd + 2, 5, 0, 0, c=0xffc070, k=0.6)
        t.panes(face, fx, fy, wd, 3.6, 3.2, 4, 1.2, 1.5, litgrid(seed + ord(face), 1, 4, 0.7), sill=1.0, frame=trim)
    t.string((-W / 2, -D / 2 - 0.1, ez + 0.6), (W / 2, -D / 2 - 0.1, ez + 0.6), 'multi', spacing=0.55, size=0.22, out=(0, -1, 0))
    t.string((W / 2 + 0.1, -D / 2, ez + 0.6), (W / 2 + 0.1, D / 2, ez + 0.6), 'multi', spacing=0.55, size=0.22, out=(1, 0, 0))
    with b.wall(0, -D / 2, 0, 'f'):
        for x in (-W * 0.36, W * 0.36):
            t.solid(0.2, 0.2, 1.2, x, 0.6, ez + 0.4, c=IRON, detail=True)
        t.solid(W * 0.86, 0.25, 1.7, 0, 0.5, ez + 1.1, c=0x23284a, snow=True)
        t.neon(name, 1.12, 0, ez + 1.95, 0.34, c=ncol, k=0.9)
    b.chimney(W / 2 - 1.8, D / 2 - 1.8, ez, ez + 3.0, 1.45, 1.45, m='plain', c=scale_hex(wall, 0.8), crown=trim)


def truck(t, x, y, rz=0.0, c=0x8a5ac0, cab=0xf4f6fa, name='', nc=0xffc233):
    """Parked delivery truck, box body with a name on both sides, roof deep in snow. 6.6 m long, nose to -Y."""
    b = t.b
    with b.at(x, y, 0, rz):
        t.solid(2.4, 4.6, 2.5, 0, 0.9, 0.7, c=c, snow=True)
        t.solid(2.2, 1.7, 1.7, 0, -2.4, 0.6, c=cab, snow=True)
        if t.lod:
            b.flat(2.4, 4.6, 0, 0.9, z=3.35, m='snow', c=SNOW, snow=False)
            return
        t.solid(2.0, 0.1, 0.7, 0, -3.27, 1.45, c=0x2a3a5c)
        t.solid(2.24, 0.8, 0.6, 0, -2.5, 1.5, c=0x2a3a5c)
        for yy in (-2.2, 2.0):
            t.solid(2.44, 0.8, 0.8, 0, yy, 0.05, c=0x23242c)
        for sg, face in ((-1, 'l'), (1, 'r')):
            with b.wall(sg * 1.2, 0.9, 0, face):
                t.neon(name, 0.72, 0, 2.2, -0.05, c=nc, k=0.6)
        for sg in (-1, 1):
            b.bulb((sg * 0.8, -3.32, 0.95), 0xfff2d0, 0.18)


def shop_bar(b):
    t = Kit(b)
    shop(t, 0x7a4fa8, 0xf2d9a0, 'THE DIP', 0xff3d81, 0xd2232f, 61)
    # the glass
    x, y, z = -1.6, 1.2, 7.1
    b.cyl(1.7, 0.3, x, y, z, c=0xe6ecf6, seg=12, snow=False)
    b.cyl(1.5, 3.0, x, y, z + 0.3, m='glow3', c=scale_c(0xffa82a, 0.5), r2=1.75, seg=7 if t.lod else 12)
    b.cyl(1.85, 0.8, x, y, z + 3.3, c=0xffffff, seg=7 if t.lod else 12, snow=True)
    if not t.lod:
        ob = torus(0.95, 0.2, (x + 1.95, y, z + 1.9), (math.pi / 2, 0, 0), seg=10, ring=5)
        b.reg(ob, 'plain', 0xe6ecf6, snow=False)
        for a, h in ((0.4, 4.1), (2.4, 4.2), (4.2, 4.1)):
            b.ball(0.7, x + math.cos(a) * 0.9, y + math.sin(a) * 0.9, z + h, c=0xffffff, sub=1, snow=False)
    b.pool(3.8, x, y, 7.2, c=0xffb040, k=0.7)
    t.done()


def shop_pawn(b):
    t = Kit(b)
    shop(t, 0x3f8a5a, 0xf2e4c6, 'PAWN & PRAY', 0x35e07a, 0xf2b441, 67)
    z = 7.1
    t.solid(0.35, 0.35, 5.4, -1.6, 1.2, z, c=GOLD)
    t.solid(4.6, 0.35, 0.35, -1.6, 1.2, z + 3.6, c=GOLD)
    for x, h in ((-3.6, 2.2), (0.4, 2.2), (-1.6, 5.6)):
        b.ball(1.15, -0.0 + x, 1.2, z + h, c=0xf2b83a, sub=1 if t.lod else 2, snow=not t.lod)
    b.pool(4.4, -1.6, 1.2, 7.2, c=0xffc233, k=0.8)
    t.done()


def shop_bagels(b):
    t = Kit(b)
    shop(t, 0xe88a4a, 0xfff2e0, 'BAGS & BAGELS', 0xffc233, 0x3f7fd0, 73)
    x, y, z = -1.4, 1.4, 9.6
    t.solid(2.4, 0.8, 0.9, x, y, 7.1, c=IRON)
    b.reg(torus(1.65, 0.8, (x, y, z), (math.pi / 2 - 0.35, 0, 0), seg=8 if t.lod else 18, ring=5 if t.lod else 8), 'plain', 0xc98440, snow=not t.lod, top=0xe8a85a)
    if not t.lod:
        r = random.Random(5)
        for i in range(16):
            a = i / 16 * math.tau
            b.bulb((x + math.cos(a) * 1.65, y - 0.95 + math.sin(a) * 0.3, z + math.sin(a) * 1.6), 0xfff2d0, 0.2, k=0.7)
    b.pool(4.0, x, y, 7.2, c=0xffb860, k=0.8)
    b.vent(x + 1.0, 4.0, 7.6, size=1.4, rate=1.2, warm=0.3)
    t.done()


def shop_rugs(b):
    t = Kit(b)
    shop(t, 0xc84a5a, 0xf2d9a0, 'HONEST RUGS', 0x3df2ff, 0x8a5ac0, 79)
    # the stock, on the roof, nailed down
    for x, y, rz, c, c2 in ((-2.2, -0.8, 8, 0x8a2f8f, 0xffc233), (-2.0, 3.0, -10, 0x2f6fb0, 0xff8a5a)):
        with b.at(x, y, 7.42, rz):
            for w, d, col, dz in ((5.0, 3.0, c, 0.0), (4.2, 2.3, c2, 0.02), (3.7, 1.8, c, 0.04), (1.6, 0.9, c2, 0.06)):
                if t.lod and dz > 0.03:
                    continue
                flatq(t.plain, w, d, 0, 0, dz * (3 if t.lod else 1) + (0.15 if t.lod else 0), L(col))
    if not t.lod:
        for i, c in enumerate((0x2f8f6a, 0xe0672f, 0x3f5fb8)):
            b.cyl(0.42, 3.4, 2.4 + i * 0.86, -1.0, 7.5, c=c, seg=8, rot=(math.pi / 2, 0, 0), snow=True)
    b.pool(5.0, -1.8, 1.0, 7.5, c=0xffc090, k=0.75)
    truck(t, 7.3, -1.4, rz=4, c=0xe0672f, name='PULLED DAILY', nc=0xfff2e0)
    t.done()


F = dict(snow_tris=420, thick=0.24, voxel=0.15, ao_dist=1.8, ao_strength=0.7)
H = lambda fn, seed, style, mats=(): dict(fn=fn, seed=seed, style=style, mats=mats)
make('city_rows', {
    'townhouse_a': H(townhouse_a, 111, 'townhouse'),
    'townhouse_b': H(townhouse_b, 112, 'townhouse'),
    'townhouse_c': H(townhouse_c, 113, 'townhouse'),
    'townhouse_d': H(townhouse_d, 114, 'townhouse', ('brick',)),
    'trailer_a': H(trailer_a, 115, 'trailer'),
    'trailer_b': H(trailer_b, 116, 'trailer'),
    'shop_bar': H(shop_bar, 117, 'bar'),
    'shop_pawn': H(shop_pawn, 118, 'pawn'),
    'shop_bagels': H(shop_bagels, 119, 'bagels'),
    'shop_rugs': H(shop_rugs, 120, 'rugs'),
}, finish=F, gap=17, views=((-28, 32), (150, 40)), res=760)
