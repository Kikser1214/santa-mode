"""
Trenchtown cottages: four suburban houses with their gardens.
  cottage_a  brick classic: picket fence, snowman, buried car, the tree in the yard
  cottage_b  the house that is drowning in lights: inflatable Santa, reindeer on the roof
  cottage_c  cream bungalow with a garage, a hot tub and a trampoline full of snow
  cottage_d  grandma's stone cottage: steep roof, dormers, hedges, dog house, wood pile
Nodes: <name> and <name>_lod.   node tools/art.mjs city_cottages [name ...]
"""
from city import *

reset()


def core(b, W, D, H, rise, wall, roof_c, trim, door_c, pal, sg=1, pd=1.4, pw=3.0, porch_rise=1.5, chim=('brick', 0x9a4a3a), attic_win=True, shutters=None, big_kid=True, eave_lights=True, rake_lights=True):
    """Body, gable roof along X, porch with its own gable, windows, chimney, strings of bulbs. Returns useful numbers."""
    yc = (pd + 0.7 - 0.5) / 2          # so the solid house is centred on the origin
    fy, by = yc - D / 2, yc + D / 2    # front and back wall
    b.box(W + 0.3, D + 0.3, 0.5, 0, yc, 0, m='stone', c=0x8d93a0, bevel=0.05, uv=1.5, detail=True)
    b.box(W, D, H - 0.3, 0, yc, 0.3, m=wall[0], c=wall[1], bevel=0.07, dens=2.8)
    roof = b.gable(W, D, H, rise, over=0.5, over_end=0.45, c=roof_c, wall=wall, y=yc, axis='x')
    dx = sg * W * 0.17
    # porch: deck, posts, little gable
    b.box(pw, pd + 0.1, 0.42, dx, fy - pd / 2, 0, m='plank', c=0x8a6a4e, bevel=0.03, uv=1.2, snow=False)
    b.box(1.5, 0.7, 0.22, dx, fy - pd - 0.35, 0, m='stone', c=0x9aa0ac, bevel=0.03, snow=False, detail=True)
    for s in (-1, 1):
        b.box(0.22, 0.22, H - 0.42, dx + s * (pw / 2 - 0.16), fy - pd + 0.14, 0.42, c=trim, bevel=0.03, snow=False, detail=True)
    pr = b.gable(pd + 0.5, pw, H, porch_rise, over=0.3, over_end=0.25, c=roof_c, wall=(wall[0], wall[1]), x=dx, y=fy - pd / 2 + 0.2, axis='y', lip=False)
    with b.wall(dx, fy, 0, 'f'):
        b.door(1.15, 2.2, 0, 0.42, c=door_c, trim=trim, pal=pal)
    with b.wall(dx, fy - pd - 0.05, 0, 'f'):
        b.window(0.7, 0.6, 0, H + porch_rise * 0.42, trim=trim, sill=False, spill=False, bars=(1, 0), depth=0.06)
    # windows
    big = -sg
    bx = (dx - sg * pw / 2 + big * W / 2) / 2
    with b.wall(0, fy, 0, 'f'):
        b.window(2.0, 1.5, bx, 1.85, trim=trim, shutters=shutters, bars=(2, 1), kid=big_kid)
        sx = (dx + sg * pw / 2 + sg * W / 2) / 2
        if abs(sg * W / 2 - (dx + sg * pw / 2)) > 1.7:
            b.window(0.95, 1.4, sx, 1.9, trim=trim, lit='tv')
    with b.wall(0, by, 0, 'b'):
        for i, x in enumerate((-W * 0.3, 0, W * 0.3)):
            b.window(1.15, 1.35, x, 1.9, trim=trim, lit=(i != 1))
    for s, face in ((-1, 'l'), (1, 'r')):
        with b.wall(s * W / 2, yc, 0, face):
            b.window(1.25, 1.4, 0.3 * s, 1.9, trim=trim, shutters=shutters)
            if attic_win:
                b.window(0.9, 0.9, 0, H + rise * 0.36, trim=trim, spill=False, sill=False)
    # chimney: far end from the door, just behind the ridge
    cx, cy = -sg * (W / 2 - 1.45), yc + D * 0.16
    b.chimney(cx, cy, H - 0.2, roof['ridge'] + 1.5, 1.4, 1.4, m=chim[0], c=chim[1])
    # bulbs
    ez, ey, ex = roof['eave_z'] + 0.02, roof['eave'] + 0.08, roof['end']
    if eave_lights:
        b.lights((-ex, yc - ey, ez), (dx - pw / 2 - 0.4, yc - ey, ez), pal)
        b.lights((dx + pw / 2 + 0.4, yc - ey, ez), (ex, yc - ey, ez), pal)
        b.lights((-ex, yc + ey, ez), (ex, yc + ey, ez), pal, out=(0, 1, 0.5))
    if rake_lights:
        for s in (-1, 1):
            b.lights((s * (ex + 0.06), yc - ey, ez), (s * (ex + 0.06), yc, roof['ridge'] + 0.05), pal, out=(s, 0, 0.3))
            b.lights((s * (ex + 0.06), yc + ey, ez), (s * (ex + 0.06), yc, roof['ridge'] + 0.05), pal, out=(s, 0, 0.3))
    pz = fy - pd - 0.5
    b.lights((dx - pw / 2 - 0.3, pz, pr['eave_z']), (dx, pz, pr['ridge']), pal, out=(0, -1, 0.3))
    b.lights((dx + pw / 2 + 0.3, pz, pr['eave_z']), (dx, pz, pr['ridge']), pal, out=(0, -1, 0.3))
    if sg > 0:
        b.icicles((-ex + 0.3, yc - ey + 0.05, ez - 0.12), (dx - pw / 2 - 0.6, yc - ey + 0.05, ez - 0.12), 7)
    else:
        b.icicles((dx + pw / 2 + 0.6, yc - ey + 0.05, ez - 0.12), (ex - 0.3, yc - ey + 0.05, ez - 0.12), 7)
    # snow heaped against the walls
    b.drift(-W / 2 - 0.2, yc + 0.5, 0.9, 2.2, 0.55)
    b.drift(W / 2 + 0.2, yc - 0.8, 0.9, 2.0, 0.5)
    b.drift(-sg * 1.5, by + 0.3, 2.6, 0.9, 0.5)
    b.footprint(W + 0.95, D + pd + 0.7 + 0.55)
    return dict(yc=yc, fy=fy, by=by, dx=dx, roof=roof, big=big, bx=bx, pd=pd, pw=pw)


def path(b, x, y0, y1, w=1.3, c=0x8f96a6):
    """Shovelled path with banks either side."""
    b.ground(w, abs(y1 - y0), x, (y0 + y1) / 2, c=c)
    n = max(2, int(abs(y1 - y0) / 1.6))
    for i in range(n):
        yy = y0 + (y1 - y0) * (i + 0.5) / n
        for s in (-1, 1):
            b.drift(x + s * (w / 2 + 0.3), yy, 0.4, 0.9, 0.3)


def mailbox(b, x, y, c=0xc2182b, rz=0):
    with b.at(x, y, 0, rz):
        b.box(0.12, 0.12, 1.05, 0, 0, 0, m='plank', c=0x7a5a3e, bevel=0, snow=False, detail=True)
        b.box(0.34, 0.56, 0.3, 0, 0, 1.0, c=c, bevel=0.07, detail=True)


def gate_lamps(b, x, y, gap=1.8, c=0x9aa0ac):
    for s in (-1, 1):
        b.box(0.5, 0.5, 1.25, x + s * gap / 2, y, 0, m='stone', c=c, bevel=0.05, uv=1.0, detail=True)
        b.box(0.26, 0.26, 0.32 if not b.lod else 1.6, x + s * gap / 2, y, 1.42 if not b.lod else 0, m='glow3', c=0xffc070, bevel=0)
        b.pool(3.2, x + s * gap / 2, y, c=0xffa850, k=0.5)


def cottage_a(b):
    W, D, H = 8.6, 6.6, 3.1
    k = core(b, W, D, H, 3.0, ('brick', 0xb25a44), 0x4a5a7c, 0xf3ead8, 0x1e6a4a, 'multi', sg=1, shutters=0x2f6a5a)
    fy = k['fy']
    gy = -9.6                                             # the garden's front edge
    path(b, k['dx'], fy - k['pd'] - 0.7, gy + 0.2)
    b.fence([(-8.0, gy), (k['dx'] - 0.9, gy)], pal='multi')
    b.fence([(k['dx'] + 0.9, gy), (4.9, gy)], pal='multi')
    b.fence([(-8.0, gy), (-8.0, 2.0)])
    gate_lamps(b, k['dx'], gy)
    mailbox(b, k['dx'] + 1.7, gy - 0.5)
    b.tree(-5.4, -6.6, 4.6, 1.7, pal='multi', star=True)
    b.pool(4.0, -5.4, -6.6, c=0xffc070, k=0.35)
    b.snowman(-1.4, -7.0, rz=10)
    # driveway with somebody's car under the snow
    b.ground(3.3, 9.5, 6.9, -5.2)
    b.car(6.9, -3.6, rz=180, c=0x2f5fb0, kind='sedan')
    for yy in (-8.5, -5.5, -2.5):
        b.drift(5.1, yy, 0.45, 1.4, 0.38)
        b.drift(8.7, yy, 0.45, 1.4, 0.38)
    # wood pile and a bin at the back
    b.box(2.4, 0.8, 0.9, -2.6, k['by'] + 0.55, 0, m='bark', c=0x8a6a4e, bevel=0.05, uv=0.8)
    b.cyl(0.36, 0.95, 2.9, k['by'] + 0.6, 0, c=0x4a6a5a, seg=8, detail=True)


def griswold(b, k, W, H):
    """Every edge a string of bulbs, a net over the roof, reindeer on the ridge."""
    roof = k['roof']
    yc, ey, ez = k['yc'], roof['eave'], roof['eave_z']
    s = roof['slope']
    # nets on both slopes
    for side in (-1, 1):
        rows = 4
        for i in range(1, rows):
            t = i / rows
            y = yc + side * ey * (1 - t)
            z = ez + (ey * t) * s + 0.3
            b.lights((-W / 2 + 0.2, y, z), (W / 2 - 0.2, y, z), 'multi', spacing=1.15, out=(0, side * 0.5, 1))
    b.lights((-W / 2 - 0.3, yc, roof['ridge'] + 0.28), (W / 2 + 0.3, yc, roof['ridge'] + 0.28), 'gold', spacing=0.5)
    # reindeer and a sleigh, lit from inside
    for i, x in enumerate((-0.2, 1.5, 3.1)):
        reindeer(b, x, yc - 0.1, roof['ridge'] + 0.25, 0.9, nose=i == 2)
    with b.at(-2.2, yc - 0.1, roof['ridge'] + 0.3):
        b.box(1.5, 0.7, 0.5, 0, 0, 0.15, m='glow1', c=scale_c(0xff3344, 0.6), bevel=0)
        b.box(0.3, 0.7, 0.9, -0.6, 0, 0.15, m='glow1', c=scale_c(0xff3344, 0.6), bevel=0)
        b.box(1.9, 0.08, 0.1, 0.1, -0.3, 0, m='glow1', c=scale_c(0xffe9a8, 0.7), bevel=0)
        b.box(1.9, 0.08, 0.1, 0.1, 0.3, 0, m='glow1', c=scale_c(0xffe9a8, 0.7), bevel=0)
    b.star(W / 2 - 0.4, k['fy'] - k['pd'] - 0.6, H + 3.6, 0.7)


def reindeer(b, x, y, z, s=1.0, nose=False, rz=0):
    """Light-up lawn reindeer, facing +X."""
    g = scale_c(0xffe2a8, 0.55)
    with b.at(x, y, z, rz):
        if b.lod:
            b.box(1.0 * s, 0.3 * s, 1.1 * s, 0, 0, 0, m='glow1', c=g)
            return
        b.box(0.95 * s, 0.34 * s, 0.4 * s, 0, 0, 0.6 * s, m='glow1', c=g, bevel=0)
        for sx in (-0.34, 0.34):
            b.box(0.1 * s, 0.3 * s, 0.62 * s, sx * s, 0, 0, m='glow1', c=g, bevel=0)
        b.box(0.2 * s, 0.22 * s, 0.5 * s, 0.42 * s, 0, 0.9 * s, m='glow1', c=g, bevel=0, rot=(0, math.radians(25), 0))
        b.box(0.4 * s, 0.24 * s, 0.24 * s, 0.62 * s, 0, 1.28 * s, m='glow1', c=g, bevel=0)
        for sy in (-1, 1):
            b.box(0.06 * s, 0.06 * s, 0.42 * s, 0.52 * s, sy * 0.1 * s, 1.5 * s, m='glow1', c=g, bevel=0, rot=(math.radians(sy * -25), 0, 0))
        b.bulb((0.84 * s, 0, 1.4 * s), 0xff2a2a if nose else 0xffffff, 0.12)


def santa_inflatable(b, x, y, rz=0, s=1.0):
    """Three metres of tired vinyl, lit from the inside."""
    red, white, skin = scale_c(0xff3a3a, 0.55), scale_c(0xffffff, 0.6), scale_c(0xffc8a0, 0.6)
    with b.at(x, y, 0, rz):
        if b.lod:
            b.cyl(0.8 * s, 2.9 * s, 0, 0, 0, m='glow1', c=red, r2=0.3 * s, seg=6)
            return
        b.ball(0.95 * s, 0, 0, 1.0 * s, m='glow1', c=red, scale=(1, 0.9, 1.05), sub=2)
        b.box(1.75 * s, 0.3 * s, 0.24 * s, 0, -0.62 * s, 0.9 * s, m='glow1', c=scale_c(0x333333, 1), bevel=0)
        b.ball(0.48 * s, 0, -0.05 * s, 2.25 * s, m='glow1', c=skin, sub=1)
        b.ball(0.46 * s, 0, -0.26 * s, 2.0 * s, m='glow1', c=white, scale=(1, 0.7, 0.8), sub=1)
        b.cyl(0.5 * s, 0.9 * s, 0.05 * s, 0, 2.5 * s, m='glow1', c=red, r2=0.08 * s, seg=8, rot=(0, math.radians(18), 0))
        b.ball(0.16 * s, 0.34 * s, 0, 3.32 * s, m='glow1', c=white, sub=1)
        for sg in (-1, 1):
            b.ball(0.3 * s, sg * 0.95 * s, -0.1 * s, 1.35 * s, m='glow1', c=red, scale=(1.3, 0.8, 0.8), sub=1)
            b.ball(0.34 * s, sg * 0.4 * s, -0.2 * s, 0.2 * s, m='glow1', c=scale_c(0x333333, 1), scale=(1, 1.3, 0.7), sub=1)
        b.pool(4.5 * s, 0, -0.5, c=0xff5a4a, k=0.5)


def candy_canes(b, x, y0, y1, n=4):
    for i in range(n):
        y = y0 + (y1 - y0) * i / (n - 1)
        for s in (-1, 1):
            with b.at(x + s * 1.1, y, 0):
                b.cyl(0.08, 1.0, 0, 0, 0, m='glow1', c=scale_c(0xff3a3a if i % 2 else 0xffffff, 0.7), seg=5, detail=True)
                b.box(0.3, 0.14, 0.14, -s * 0.12, 0, 0.95, m='glow1', c=scale_c(0xffffff if i % 2 else 0xff3a3a, 0.7), bevel=0, detail=True)


def cottage_b(b):
    W, D, H = 9.0, 6.4, 3.0
    k = core(b, W, D, H, 2.9, ('plank', 0xe2ae45), 0x8a3440, 0xfff4e0, 0xc2182b, 'multi', sg=-1, shutters=0xc2182b, chim=('brick', 0xa8503e))
    griswold(b, k, W, H)
    fy = k['fy']
    gy = -9.6
    path(b, k['dx'], fy - k['pd'] - 0.7, gy + 0.2)
    candy_canes(b, k['dx'], fy - k['pd'] - 1.6, gy + 0.9)
    santa_inflatable(b, 3.9, -6.2, rz=-10, s=1.05)
    for i, (x, y) in enumerate(((-4.6, -5.6), (-6.3, -7.4))):
        reindeer(b, x, y, 0, 1.25, nose=i == 0, rz=-70)
        b.pool(2.4, x, y, c=0xffe2a8, k=0.35)
    b.hedge((-8.2, gy), (k['dx'] - 1.3, gy), 0.9, 0.8, pal='multi')
    b.hedge((k['dx'] + 1.3, gy), (8.2, gy), 0.9, 0.8, pal='multi')
    b.tree(7.2, -2.5, 5.2, 1.9, pal='candy', star=True)
    b.pool(4.2, 7.2, -2.5, c=0xff7a6a, k=0.35)
    b.tree(-7.4, 0.5, 3.6, 1.4, pal='icy')
    # a wall of light round the big window and the door
    with b.wall(0, fy, 0, 'f'):
        x0, x1 = k['bx'] - 1.4, k['bx'] + 1.4
        for a, c in (((x0, -0.2, 0.9), (x1, -0.2, 0.9)), ((x0, -0.2, 2.85), (x1, -0.2, 2.85)), ((x0, -0.2, 0.9), (x0, -0.2, 2.85)), ((x1, -0.2, 0.9), (x1, -0.2, 2.85))):
            b.lights(a, c, 'gold', spacing=0.45, out=(0, -1, 0))
    b.box(2.2, 0.9, 1.0, 5.6, k['by'] + 0.7, 0, c=0x5a7a9a, bevel=0.08)   # generator shed: the meter is spinning


def garage(b, x, y, w, d, h, wall, roof_c, trim, door=0xdfe6ee, rz=0):
    with b.at(x, y, 0, rz):
        b.box(w, d, h, 0, 0, 0, m=wall[0], c=wall[1], bevel=0.07, dens=2.8)
        b.box(w + 0.5, d + 0.5, 0.22, 0, 0, h, c=trim, bevel=0.05)
        with b.wall(0, -d / 2, 0, 'f'):
            b.plate(w - 1.0, h - 0.7, 0.06, 0, (h - 0.7) / 2 + 0.05, c=door, snow=False)
            for i in range(1, 4):
                b.quad(w - 1.0, 0.05, 0, (h - 0.7) * i / 4 + 0.05, y=-0.075, c=scale_c(door, 0.7), snow=False, detail=True)
            b.box(0.2, 0.2, 0.24, 0, -0.12, h - 0.42, m='glow3', c=0xffc070, bevel=0, detail=True)
            b.wash(4, 3, 0, h - 0.9, c=0xffa850, k=0.4)
            b.beam(w - 0.6, w + 2.5, 5.0, 0, 0.0, c=0xffa850, k=0.4)


def hot_tub(b, x, y, z=0.0, r=1.15):
    b.cyl(r, 0.85, x, y, z, m='plank', c=0x8a5a3a, seg=12, uv=1.0)
    g = lin(0x49e6ff)
    with b.at(x, y, z + 0.8):
        n = 12
        v = [(0, 0, 0)] + [(math.cos(i / n * math.tau) * (r - 0.16), math.sin(i / n * math.tau) * (r - 0.16), 0) for i in range(n)]
        b.mesh(v, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], 'glow1', cols=[scale_c(g, 0.9)] + [scale_c(g, 0.45)] * n, angle=180)
    b.pool(3.6, x, y, z + 0.06, c=0x3fd8ff, k=0.55)
    if not b.lod:
        ob = torus(r - 0.04, 0.14, (x, y, z + 0.88), seg=12, ring=4)
        b._bake(ob)
        b.extras.append(ob)


def trampoline(b, x, y, r=1.7):
    if b.lod:
        b.cyl(r, 0.12, x, y, 0.75, c=0x34508a, seg=8)
        return
    ob = torus(r, 0.11, (x, y, 0.8), seg=14, ring=4)
    b.reg(ob, 'plain', 0x3a6ad0, snow=False)
    b.cyl(r - 0.05, 0.05, x, y, 0.74, c=0x2a3350, seg=14)
    for i in range(4):
        a = i / 4 * math.tau + 0.4
        b.box(0.08, 0.08, 0.8, x + math.cos(a) * r, y + math.sin(a) * r, 0, c=0x9aa3b2, bevel=0, snow=False)


def cottage_c(b):
    W, D, H = 8.2, 6.8, 3.0
    wall = ('plaster', 0xeadfc8)
    k = core(b, W, D, H, 2.6, wall, 0x3d6468, 0xfdf6e8, 0x2f5fb0, 'warm', sg=1, shutters=0x3d6468, chim=('stone', 0xa9a39c))
    fy = k['fy']
    gx = -W / 2 - 2.0
    garage(b, gx, k['yc'] - 0.9, 4.2, 5.6, 2.7, ('plank', 0x5f8f96), 0x3d6468, 0xfdf6e8)
    b.lights((gx - 2.35, k['yc'] - 3.98, 2.86), (gx + 2.35, k['yc'] - 3.98, 2.86), 'warm')
    b.ground(3.6, 6.2, gx, fy - 4.4)
    b.car(gx + 0.2, fy - 4.6, rz=8, c=0xf2b441, kind='suv', L=4.6)
    for yy in (-9.0, -6.3):
        b.drift(gx - 2.1, yy, 0.45, 1.4, 0.4)
        b.drift(gx + 2.1, yy, 0.45, 1.4, 0.4)
    gy = -9.6
    path(b, k['dx'], fy - k['pd'] - 0.7, gy + 0.2)
    b.fence([(gx + 2.4, gy), (k['dx'] - 0.9, gy)], c=0x8a6a4e, h=0.9)
    b.fence([(k['dx'] + 0.9, gy), (8.4, gy), (8.4, 4.5)], c=0x8a6a4e, h=0.9, pal='warm')
    mailbox(b, k['dx'] - 1.6, gy - 0.5, c=0x2f5fb0)
    b.snowman(3.0, -6.6, rz=-15, s=1.15, hat=0x7a2f8a, scarf=0xf2b441)
    b.snowman(4.5, -7.3, rz=-25, s=0.7, hat=0xd2232f, scarf=0x35a07a)
    # back garden: hot tub steaming under the stars, a trampoline nobody cleared
    hot_tub(b, 6.4, k['by'] + 1.3)
    trampoline(b, 6.2, -2.4)
    b.tree(-0.5, k['by'] + 3.6, 5.0, 1.8, pal=None)
    b.tree(2.6, k['by'] + 4.6, 3.6, 1.4, pal='warm')
    b.footprint(W + 0.95, D + 1.4 + 0.7 + 0.55)


def doghouse(b, x, y, rz=0, c=0xc2182b):
    with b.at(x, y, 0, rz):
        b.box(1.1, 1.3, 0.75, 0, 0, 0, m='plank', c=c, bevel=0.04, uv=1.0)
        b.gable(1.3, 1.1, 0.75, 0.55, over=0.14, over_end=0.14, c=0x4a5a7c, wall=('plank', c), axis='y', lip=False)
        with b.wall(0, -0.65, 0, 'f'):
            b.quad(0.5, 0.55, 0, 0.3, y=-0.01, c=0x2a2430, snow=False)
            b.bulb((-0.1, -0.03, 0.36), 0xffe9a8, 0.05)
            b.bulb((0.1, -0.03, 0.36), 0xffe9a8, 0.05)
        b.drift(0, -1.2, 0.7, 0.5, 0.2)


def dormer(b, x, y, z, w, roof_c, wall, trim, face='f'):
    with b.wall(x, y, z, face):
        b.box(w, 1.5, 1.2, 0, 0.6, 0, m=wall[0], c=wall[1], bevel=0.04)
        b.gable(1.9, w, 1.2, 0.7, over=0.18, over_end=0.2, c=roof_c, wall=wall, y=0.75, axis='y', lip=False)
        with b.wall(0, -0.15, 0, 'f'):
            b.window(w - 0.5, 0.85, 0, 0.6, trim=trim, sill=False, spill=False, bars=(1, 0), depth=0.05)


def cottage_d(b):
    W, D, H = 8.0, 6.2, 2.9
    wall = ('stone', 0xb3a99c)
    k = core(b, W, D, H, 3.9, wall, 0x41604e, 0xf1e8d8, 0x7a2f8a, 'candy', sg=-1, shutters=0x7a2f8a, chim=('stone', 0x8d8780), porch_rise=1.2, big_kid=False)
    roof = k['roof']
    yc = k['yc']
    for x in (-2.2, 1.6):
        dormer(b, x, yc - D / 2 + 1.5, H + 3.9 * 0.3, 1.5, 0x41604e, wall, 0xf1e8d8)
    fy = k['fy']
    gy = -9.4
    path(b, k['dx'], fy - k['pd'] - 0.7, gy + 0.6, c=0x9a8f86)
    b.hedge((-7.6, gy), (k['dx'] - 1.0, gy), 1.2, 0.9)
    b.hedge((k['dx'] + 1.0, gy), (7.6, gy), 1.2, 0.9)
    b.hedge((-7.6, gy), (-7.6, 3.0), 1.2, 0.9)
    b.hedge((7.6, gy), (7.6, 3.0), 1.2, 0.9)
    b.lights((-7.5, gy - 0.5, 0.9), (k['dx'] - 1.1, gy - 0.5, 0.9), 'candy', spacing=0.85, sag=0.1)
    b.lights((k['dx'] + 1.1, gy - 0.5, 0.9), (7.5, gy - 0.5, 0.9), 'candy', spacing=0.85, sag=0.1)
    doghouse(b, 4.9, -5.6, rz=20)
    b.tree(-5.2, -5.9, 3.2, 1.3, pal='candy')
    b.tree(5.6, k['by'] + 2.6, 5.6, 2.0)
    # wood pile under a little roof, bird table, bench
    b.box(3.0, 0.9, 1.1, -1.2, k['by'] + 0.6, 0, m='bark', c=0x8a6a4e, bevel=0.05, uv=0.7)
    b.box(3.3, 1.2, 0.1, -1.2, k['by'] + 0.6, 1.2, m='plank', c=0x6a4a36, bevel=0)
    b.box(0.1, 0.1, 1.4, -5.0, -2.2, 0, m='plank', c=0x7a5a3e, bevel=0, snow=False, detail=True)
    b.box(0.7, 0.7, 0.08, -5.0, -2.2, 1.4, m='plank', c=0x7a5a3e, bevel=0, detail=True)
    b.box(1.7, 0.5, 0.12, 2.2, fy - 0.5, 0.45, m='plank', c=0x7a5a3e, bevel=0.02, detail=True)
    b.snowman(1.0, -6.9, rz=20, s=0.9, hat=0x41604e, scarf=0x7a2f8a)


RECIPES = {
    'cottage_a': (cottage_a, 11, ('brick', 'stone')),
    'cottage_b': (cottage_b, 12, ('plank', 'stone')),
    'cottage_c': (cottage_c, 13, ('plaster', 'stone')),
    'cottage_d': (cottage_d, 14, ('stone',)),
}

only = [a for a in sys.argv[sys.argv.index('--') + 1:]] if '--' in sys.argv else []
names = [n for n in RECIPES if not only or n in only]
out, metas = [], []
for n in names:
    fn, seed, mats = RECIPES[n]
    a, f, meta, _, _ = build_pair(n, fn, seed, kind='house', style='cottage', finish=dict(snow_tris=800), mats=mats)
    out += [a, f]
    metas.append(meta)
    f.location.x = 22
    preview(n, [a, f], views=((-25, 28), (150, 30)), res=720, samples=24)
    f.location.x = 0
if not only:
    export('city_cottages', out)
    write_data('city_cottages', metas)
