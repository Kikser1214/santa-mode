"""
Trenchtown towers: the skyline. Eight prefabs, each as <name> and <name>_lod.
  tower_exchange      glass exchange tower, its facade a giant candle chart (pump on the front, down only on the side)
  tower_apartment     brick block: fire escapes, water tower, laundry on the roof, a pawn shop downstairs
  tower_office        office slab, three floors still working; helipad with a glowing H
  tower_construction  half built: bare slabs under festoon lights, a tower crane with a Christmas tree on the hook
  tower_deco          art-deco stepped spire: gold fins, uplit setbacks, a glowing crown
  tower_casino        casino hotel: marquee drowning in bulbs, chase lights, a giant golden candle on the roof
  tower_garden        terraced flats with a garden on every step, greenhouse, roof pool (not a flat roof: no turrets)
  tower_media         every wall a billboard, one more on the roof between the water tanks
kind 'tower', flat roofs: `height` is the roof deck (on the snow), the quarter points of the footprint are clear.
All light is in window / glow3 / bulb / spill, so the game can dim and light every tower per instance.
    node tools/art.mjs city_towers [name ...]     (with names: previews only, nothing exported)
"""
from city import *

reset()

# ------------------------------------------------------------------ 1. the exchange

def tower_exchange(b):
    t = Kit(b)
    r = random.Random(11)
    W, D, PZ, FH, NF = 20.0, 18.0, 7.0, 3.6, 15
    top = PZ + NF * FH + 1.0            # 62
    b.footprint(24, 22)
    t.solid(24, 22, PZ, m='stone', c=0x8f9ab4, snow=True, uv=3.0)
    t.solid(W, D, top - PZ, 0, 0, PZ, m='metal', c=0x46669e, snow=True, uv=4.0, bottom=0x3a5486, top=0x5578b4)
    t.parapet(W, D, top, 1.0, 0.5, c=0x5a78b0)
    t.cap(24, 22, 0, 0, PZ - 0.35)
    # ticker running round the podium
    t.solid(24.3, 22.3, 1.5, 0, 0, PZ - 2.0, c=0x2c3350)
    for face, fx, fy, wd in faces(24.3, 22.3):
        with b.wall(fx, fy, 0, face):
            if t.lod:
                t.glow.wallq(wd - 1, 0.7, 0, PZ - 1.25, -0.12, scale_c(avgc((GREEN, RED, GREEN)), 0.3))
                continue
            n = int(wd / 1.0)
            for i in range(n):
                u = r.random()
                if u < 0.28:
                    continue
                t.glow.wallq(r.choice((0.45, 0.75, 0.75)), 0.7, -wd / 2 + (i + 0.5) * wd / n, PZ - 1.25, -0.06, scale_c(GREEN if u < 0.68 else RED, 0.5))
    # glass: dark behind the charts, two floors at the top still trading, a few lost souls elsewhere
    for k, (face, fx, fy, wd) in enumerate(faces(W, D)):
        n = 7 if face in 'fb' else 6
        g = litgrid(100 + k, NF, n, 0.0, cols=OFFICE, rows={NF - 1: 0.9, NF - 2: 0.7, 0: 0.35})
        t.panes(face, fx, fy, wd, PZ + 0.3, FH, n, wd / n - 0.32, 2.9, g, sill=0.35, glass=True)
    # the charts: number go up, then the last candle; and round the corner, down only
    pump = [(0.06, 0.16, 0.03, 0.2), (0.16, 0.13, 0.1, 0.19), (0.13, 0.3, 0.11, 0.34), (0.3, 0.44, 0.27, 0.5), (0.44, 0.39, 0.34, 0.47),
            (0.39, 0.66, 0.37, 0.7), (0.66, 0.9, 0.62, 0.97), (0.9, 0.2, 0.12, 0.94)]
    dump = [(0.9, 0.74, 0.7, 0.95), (0.74, 0.6, 0.55, 0.78), (0.6, 0.66, 0.57, 0.7), (0.66, 0.42, 0.38, 0.69), (0.42, 0.3, 0.26, 0.45),
            (0.3, 0.34, 0.27, 0.38), (0.34, 0.1, 0.05, 0.36)]
    hope = [(0.1, 0.18, 0.07, 0.22), (0.18, 0.3, 0.15, 0.33), (0.3, 0.26, 0.22, 0.34), (0.26, 0.42, 0.24, 0.46), (0.42, 0.55, 0.39, 0.6),
            (0.55, 0.5, 0.46, 0.6), (0.5, 0.7, 0.48, 0.75), (0.7, 0.88, 0.66, 0.94)]
    crab = [(0.4, 0.5, 0.34, 0.56), (0.5, 0.42, 0.36, 0.55), (0.42, 0.52, 0.38, 0.58), (0.52, 0.44, 0.4, 0.57), (0.44, 0.5, 0.38, 0.55),
            (0.5, 0.4, 0.35, 0.54), (0.4, 0.48, 0.3, 0.52)]
    for face, fx, fy, wd, data in (('f', 0, -D / 2, W, pump), ('r', W / 2, 0, D, dump), ('b', 0, D / 2, W, hope), ('l', -W / 2, 0, D, crab)):
        candles(t, face, fx, fy, wd - 1.5, PZ + 4.5, top - 9.0, data, 1.7)
        with b.wall(fx, fy, 0, face):
            for sx in (-1, 1):
                t.glow.wallq(0.3, top - PZ, sx * (wd / 2 - 0.15), (top + PZ) / 2, -0.1, scale_c(0x3df2ff, 0.3))
    t.band(W, D, top + 0.5, 0.45, 0x3df2ff, 0.45)
    # lobby
    t.panes('f', 0, -11, 14, 0.3, 4.2, 5, 2.5, 3.6, [[0xffd9a0] * 5], sill=0.2)
    t.solid(10, 2.8, 0.4, 0, -12.4, 4.3, c=0x2c3350, snow=True)
    with b.wall(0, -11, 0, 'f'):
        b.beam(12, 18, 9, 0, 0.0, c=0xffc880, k=0.5)
    # roof: plant room, mast, the name
    t.solid(6, 5, 3.4, 0, 0, top, c=0x5a78b0, snow=True)
    b.cyl(0.26, 14.5, 0, 0, top + 3.4, c=0xa9b6cf, r2=0.07, seg=6, snow=False)
    t.beacon((0, 0, top + 18.1))
    t.beacon((0.3, 0, top + 10.5), size=0.32)
    roof_sign(t, 'REKT CAPITAL', 2.7, -D / 2 + 0.9, top + 0.4, 0x3df2ff, 19.4, 0.75)
    for sx in (-1, 1):
        for sy in (-1, 1):
            t.beacon((sx * (W / 2 - 0.3), sy * (D / 2 - 0.3), top + 1.5), size=0.3)
    b.pool(8, 0, -6.5, top + 0.5, c=0x3df2ff, k=0.25, sx=1.2, sy=0.4)
    t.done()


# ------------------------------------------------------------------ 2. the apartment block

def tower_apartment(b):
    t = Kit(b)
    r = random.Random(21)
    W, D, cy, G, FH, NF = 18.0, 12.9, 0.55, 3.8, 3.0, 11
    top = G + NF * FH                  # 36.8
    fy, by = cy - D / 2, cy + D / 2
    b.footprint(18, 14)
    t.solid(W, D, top, 0, cy, 0, m='brick', c=0xb8634b, snow=True, uv=3.0, bottom=0xa85842, top=0xc26e55)
    if not t.lod:
        t.solid(W + 0.3, D + 0.3, G - 0.3, 0, cy, 0, c=0xcdc1ad)
        t.solid(W + 0.5, D + 0.5, 0.45, 0, cy, top - 0.45, c=0xd8ccb8, snow=True)
    t.parapet(W, D, top, 0.9, 0.45, m='brick', c=0xb8634b, y=cy, uv=3.0)
    frame = 0xe9dfcc
    grids = {}
    for k, (face, fx, fyy, wd) in enumerate(faces(W, D, 0, cy)):
        n = 6 if face in 'fb' else 3
        g = grids[face] = litgrid(200 + k, NF, n, 0.2, 0.09)
        t.panes(face, fx, fyy, wd, G, FH, n, 1.4, 1.7, g, sill=0.85, frame=frame)
    # bulbs under some lit windows
    if not t.lod:
        with b.wall(0, fy, 0, 'f'):
            for i, row in enumerate(grids['f']):
                for j, c in enumerate(row):
                    if c is not None and j not in (1, 4) and r.random() < 0.45:
                        x, z = -W / 2 + (j + 0.5) * 3.0, G + i * FH + 0.72
                        b.lights((x - 0.75, -0.24, z), (x + 0.75, -0.24, z), r.choice(('multi', 'candy', 'icy')), spacing=0.38, size=0.15, out=(0, -1, 0))
    # fire escapes over two bays: platforms, a rail, zigzag stairs (near only)
    if not t.lod:
        with b.wall(0, fy, 0, 'f'):
            for x in (-4.5, 4.5):
                for i in range(NF):
                    z = G + i * FH + 0.5
                    t.solid(3.3, 1.05, 0.1, x, -0.56, z, c=IRON, snow=(i == NF - 1))
                    t.solid(3.3, 0.07, 0.07, x, -1.05, z + 0.95, c=IRON)
                    if i < NF - 1:
                        s = 1 if i % 2 == 0 else -1
                        t.solid(math.hypot(2.2, FH), 0.5, 0.1, x, -0.62, z + FH / 2, c=IRON, rot=(0, -s * math.atan2(FH, 2.2), 0))
                t.solid(0.5, 0.07, 3.0, x - 1.2, -1.0, G - 2.4, c=IRON)
    # the shop downstairs and the front door
    t.panes('f', -4.6, fy - 0.15, 7.8, 0.4, 3.0, 3, 2.3, 2.3, [[0xffc070, 0xffd088, 0xffb860]], sill=0.2, frame=frame)
    with b.wall(-4.6, fy - 0.15, 0, 'f'):
        t.neon('WE BUY BAGS', 1.1, 0, 3.55, -0.2, c=0xff3d81, k=0.9)
        b.beam(7.5, 11, 7, 0, 0.0, c=0xff9a70, k=0.45)
    with b.wall(4.6, fy - 0.15, 0, 'f'):
        b.door(1.3, 2.3, 0, 0.1, c=0x2f7d5b, trim=frame)
    # roof
    zr = top
    t.solid(3.0, 3.4, 2.7, 0, cy - 0.3, zr, m='brick', c=0xa85842, snow=True, uv=3.0)
    with b.wall(0, cy - 2.0, zr, 'f'):
        if not t.lod:
            b.quad(1.0, 2.0, 0, 1.35, y=-0.03, c=0x4a6a9c, snow=False)
            b.box(0.3, 0.2, 0.3, 0.9, -0.12, 2.1, m='glow3', c=0xffc070, bevel=0)
    b.pool(3.2, 0, cy - 3.6, zr + 0.5, c=0xffb060, k=0.4)
    # water tower
    wx, wy, wz = 0.0, by - 2.7, zr + 3.2
    for sx in (-1, 1):
        for sy in (-1, 1):
            t.solid(0.24, 0.24, 3.3, wx + sx * 1.25, wy + sy * 1.25, zr, c=IRON, detail=True)
    b.cyl(1.9, 3.3, wx, wy, wz, m='plank', c=0xa27050, seg=10, uv=1.5, snow=False)
    b.cyl(2.2, 1.4, wx, wy, wz + 3.3, c=0x6f7b92, r2=0.08, seg=10, snow=True)
    if not t.lod:
        for dz in (0.5, 2.7):
            b.cyl(1.95, 0.14, wx, wy, wz + dz, c=IRON, seg=10, snow=False)
        b.cyl(2.05, 0.14, wx, wy, wz - 0.14, c=0x7a5a44, seg=10, snow=False)
    # laundry frozen stiff along the left edge
    lx = -W / 2 + 1.2
    if not t.lod:
        for y in (cy - 4.6, cy + 4.6):
            t.solid(0.12, 0.12, 2.3, lx, y, zr, c=0x8a93a8)
        t.solid(0.04, 9.2, 0.04, lx, cy, zr + 2.2, c=0xd8dde8)
        y = cy - 4.2
        for w_, h_, c in ((1.5, 1.6, 0xd2232f), (0.8, 1.2, 0xf2b441), (1.0, 0.9, 0x5a8fd6), (1.6, 1.7, 0x35a06a), (0.7, 1.0, 0xff7ab0), (1.3, 1.5, 0xd2232f)):
            t.plain.quad([(lx, y, zr + 2.2 - h_), (lx + 0.12, y + w_, zr + 2.2 - h_), (lx, y + w_, zr + 2.2), (lx, y, zr + 2.2)], L(c), two=True)
            y += w_ + 0.25
        # aerials and a dish on the right
        for i, y in enumerate((cy + 1.5, cy + 3.4, cy + 4.6)):
            x = W / 2 - 1.1 - (i % 2) * 0.5
            b.cyl(0.05, 3.2 + i * 0.5, x, y, zr, c=0xa9b6cf, seg=4, snow=False)
            t.solid(1.3, 0.05, 0.05, x, y, zr + 2.6 + i * 0.5, c=0xa9b6cf)
            t.solid(0.9, 0.05, 0.05, x, y, zr + 2.1 + i * 0.5, c=0xa9b6cf)
        b.cyl(0.75, 0.16, W / 2 - 1.3, cy - 1.2, zr + 1.3, c=0xdfe4ee, seg=8, snow=False, rot=(math.radians(55), 0, math.radians(30)))
        t.solid(0.1, 0.1, 1.3, W / 2 - 1.3, cy - 1.0, zr, c=0x8a93a8)
    with b.at(0, 0, zr + 0.3):
        b.tree(W / 2 - 1.7, fy + 1.6, h=2.8, r=1.0, pal=None if t.lod else 'multi', star=True)
    with b.wall(0, fy, 0, 'f'):
        t.string((-W / 2, -0.12, top + 0.75), (W / 2, -0.12, top + 0.75), 'multi', spacing=0.95, size=0.22, out=(0, -1, 0), sag=0.2)
    with b.wall(W / 2, cy, 0, 'r'):
        t.string((-D / 2, -0.12, top + 0.75), (D / 2, -0.12, top + 0.75), 'multi', spacing=0.95, size=0.22, out=(0, -1, 0), sag=0.2)
    t.done()


# ------------------------------------------------------------------ 3. the office

def tower_office(b):
    t = Kit(b)
    W, D, G, FH, NF = 26.0, 14.0, 4.6, 3.6, 12
    top = G + NF * FH                  # 47.8
    b.footprint(W, D)
    t.solid(W, D, top, m='plaster', c=0xaeb9cf, snow=True, uv=4.0, bottom=0x98a5bd, top=0xbac4d8)
    t.parapet(W, D, top, 0.8, 0.45, c=0xbac4d8)
    for sx in (-1, 1):
        t.solid(0.9, D + 0.6, top + 3.2, sx * (W / 2 - 0.45), 0, 0, m='plaster', c=0x8fa0c0, uv=4.0, snow=True)
    working = {2: 0.95, 7: 1.0, 8: 0.7}
    for k, (face, fx, fy, wd) in enumerate(faces(W, D)):
        if face in 'fb':
            g = litgrid(300 + k, NF, 10, 0.06, cols=OFFICE, rows=working)
            t.panes(face, fx, fy, wd - 1.0, G, FH, 10, 2.25, 2.0, g, sill=1.0, strip=True)
            if not t.lod:
                with b.wall(fx, fy, 0, face):
                    for i in range(6):
                        t.solid(0.34, 0.5, top - G + 0.3, -12.5 + i * 5.0, -0.2, G - 0.3, c=0xdbe2ee)
        else:
            # the stair core glows all night
            g = [[scale_c(0xcfffe0, 0.55)] for _ in range(NF)]
            t.panes(face, fx, fy - 0.0, 2.6, G, FH, 1, 2.0, 2.7, g, sill=0.5, off=0.38)
    # lobby and the name on the top band
    t.panes('f', 0, -D / 2, 15.6, 0.3, 4.2, 6, 2.3, 3.5, [[0xffd9a0] * 6], sill=0.2)
    with b.wall(0, -D / 2, 0, 'f'):
        b.beam(14, 20, 9, 0, 0.0, c=0xffc880, k=0.5)
        t.neon('COPE & SEETHE LLP', 1.5, 0, top - 0.75, -0.25, c=0xdfeaff, k=0.6)
    t.solid(9, 2.6, 0.35, 0, -D / 2 - 1.3, 4.3, c=0x55627c, snow=True)
    # helipad: a raised deck kept clear of snow
    zp = top + 0.75
    b.cyl(5.6, 0.75, 0, 0, top, c=0x5f6c86, seg=16, snow=False)
    hc = scale_c(0xf4f6ff, 0.55)
    with b.at(0, 0, zp + 0.03):
        for x, y, w_, d_ in ((-1.4, 0, 0.75, 4.2), (1.4, 0, 0.75, 4.2), (0, 0, 2.1, 0.75)):
            t.glow.quad([(x - w_ / 2, y - d_ / 2, 0), (x + w_ / 2, y - d_ / 2, 0), (x + w_ / 2, y + d_ / 2, 0), (x - w_ / 2, y + d_ / 2, 0)], hc)
        seg = 8 if t.lod else 16
        rc = scale_c(0xffc233, 0.4)
        for i in range(seg):
            a0, a1 = i / seg * math.tau, (i + 1) / seg * math.tau
            t.glow.quad([(math.cos(a0) * 4.35, math.sin(a0) * 4.35, 0), (math.cos(a0) * 4.75, math.sin(a0) * 4.75, 0),
                         (math.cos(a1) * 4.75, math.sin(a1) * 4.75, 0), (math.cos(a1) * 4.35, math.sin(a1) * 4.35, 0)], rc)
        for i in range(12):
            a = (i + 0.5) / 12 * math.tau
            b.bulb((math.cos(a) * 5.35, math.sin(a) * 5.35, 0.12), GREEN, 0.3)
    b.pool(5.5, 0, 0, zp + 0.06, c=0xdfeaff, k=0.22)
    # plant along both ends, a mast, obstruction lights
    for sx in (-1, 1):
        for y in (-4.2, 0, 4.2):
            t.solid(2.2, 2.4, 1.6, sx * 11.2, y, top, c=0x8f9bb3, snow=True, detail=(y != 0))
            if not t.lod:
                b.cyl(0.8, 0.1, sx * 11.2, y, top + 1.6, c=IRON, seg=8, snow=False)
    b.cyl(0.16, 9.5, -12.2, 6.2, top, c=0xa9b6cf, r2=0.05, seg=5, snow=False)
    t.beacon((-12.2, 6.2, top + 9.7), size=0.38)
    for sx in (-1, 1):
        for sy in (-1, 1):
            t.beacon((sx * (W / 2 - 0.45), sy * (D / 2 + 0.1), top + 3.5), size=0.3)
    t.done()


# ------------------------------------------------------------------ 4. the building site

def tower_construction(b):
    t = Kit(b)
    r = random.Random(41)
    S, FH = 20.0, 3.6
    Z0 = 21.6                           # top of the clad part
    NB = 6                              # bare storeys
    deck = Z0 + NB * FH                 # 43.2
    CON = 0x9ea7ba
    Y = 0xf2b441
    b.footprint(24, 24)
    t.solid(S, S, Z0, m='plaster', c=CON, uv=4.0, bottom=0x8c96aa, top=0xa9b2c4)
    for k, (face, fx, fy, wd) in enumerate(faces(S, S)):
        g = litgrid(400 + k, 5, 7, 0.07, cols=OFFICE)
        t.panes(face, fx, fy, wd - 1.2, FH, FH, 7, 2.2, 2.4, g, sill=0.6)
    # bare slabs, columns, the core
    for i in range(1, NB + 1):
        z = Z0 + i * FH
        t.solid(S + 0.5, S + 0.5, 0.35, 0, 0, z - 0.35, m='plaster', c=0xb4bccb, uv=4.0, snow=(i == NB))
    t.cap(S + 0.5, S + 0.5, 0, 0, deck)
    if t.lod:
        for sx in (-1, 1):
            for sy in (-1, 1):
                t.solid(0.8, 0.8, deck - Z0, sx * 9.4, sy * 9.4, Z0, c=CON)
    else:
        for i in range(NB):
            for sx, sy in ((-1, -1), (0, -1), (1, -1), (1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0)):
                t.solid(0.62, 0.62, FH - 0.35, sx * 9.4, sy * 9.4, Z0 + i * FH, m='plaster', c=CON, uv=4.0)
    t.solid(5, 5, deck + 3.6 - Z0, 0, 0, Z0, m='plaster', c=0x8c96aa, uv=4.0, snow=True)
    if not t.lod:
        for i in range(10):
            a = i / 10 * math.tau
            b.cyl(0.04, 1.3, math.cos(a) * 2.1, math.sin(a) * 2.1, deck + 3.6, c=0xc8643a, seg=3, snow=False)
    # festoon lights under every bare slab, and their glow on the floors
    for i in range(NB):
        zz = Z0 + i * FH + 2.75
        for face, fx, fy, wd in faces(S + 0.6, S + 0.6):
            with b.wall(fx, fy, 0, face):
                t.string((-wd / 2 + 0.6, -0.05, zz), (wd / 2 - 0.6, -0.05, zz), 'warm', spacing=3.1, size=0.3, out=(0, -1, 0), sag=0.3)
        if i % 2 == 0:
            b.pool(8.5, 0, 0, Z0 + i * FH + 0.06, c=0xffb060, k=0.3)
    # netting and a tarpaulin
    if not t.lod:
        with b.wall(0, -S / 2 - 0.3, 0, 'f'):
            t.plain.wallq(8.2, 3.1, -5.6, Z0 + FH + 1.6, 0, L(0xff7a2a), two=True)
            t.plain.wallq(5.0, 3.1, 6.5, Z0 + 3 * FH + 1.6, 0, L(0xff7a2a), two=True)
        with b.wall(S / 2 + 0.3, 0, 0, 'r'):
            t.plain.wallq(9.0, 3.1, 2.0, Z0 + 2 * FH + 1.6, 0, L(0x3f7fd0), two=True)
    # the banner
    with b.wall(0, -S / 2, 0, 'f'):
        t.plain.wallq(15.5, 3.6, 0, 15.2, -0.3, L(0x2c3a66))
        t.neon('2 MORE WEEKS', 1.75, 0, 15.2, -0.42, c=0xffb23d, k=0.8)
    # the deck: floodlights, a cabin, pallets
    zd = deck
    for x, y in ((9.3, -9.3), (9.3, 9.3), (-9.3, -9.3)):
        t.solid(0.2, 0.2, 4.6, x, y, zd, c=0x8a93a8, detail=True)
        with b.at(x, y, zd + 4.4, math.degrees(math.atan2(-y, -x)) - 90):
            if not t.lod:
                b.box(1.0, 0.3, 0.55, 0, 0, 0, m='glow3', c=scale_c(0xdfeaff, 0.8), bevel=0)
        b.pool(6.5, x * 0.62, y * 0.62, zd + 0.5, c=0xdfeaff, k=0.3)
    t.solid(4.6, 2.4, 2.5, 0, 8.3, zd, c=0x3f8f6a, snow=True)
    with b.wall(0, 8.3 - 1.2, zd, 'f'):
        t.win.wallq(1.5, 0.9, -1.0, 1.75, -0.05, L(0xffc070))
        b.beam(1.8, 4.5, 4.0, -1.0, zd + 0.4, c=0xffc070, k=0.5)
    for x, y, w_, d_, h_ in ((8.4, 1.0, 1.4, 2.4, 1.0), (-3.5, -8.6, 2.6, 1.3, 0.8), (8.6, -2.6, 1.2, 1.2, 1.4)):
        t.solid(w_, d_, h_, x, y, zd, c=0xb48c5c, snow=True, detail=True)
    # the crane: mast in the back left corner, jib across the building to the front right
    mx, my, zj = -8.2, 8.2, 60.0
    if t.lod:
        t.solid(1.7, 1.7, zj - zd, mx, my, zd, c=Y)
    else:
        for sx in (-1, 1):
            for sy in (-1, 1):
                t.solid(0.3, 0.3, zj - zd, mx + sx * 0.8, my + sy * 0.8, zd, c=Y)
        n = 5
        seg = (zj - zd) / n
        yc = scale_c(Y, 0.9)
        for k in range(n):
            za, zb = zd + k * seg, zd + (k + 1) * seg
            s = 1 if k % 2 == 0 else -1
            for sy in (-1, 1):
                y = my + sy * 0.8
                t.plain.quad([(mx - s * 0.8, y, za), (mx + s * 0.8, y, zb), (mx + s * 0.8, y, zb + 0.26), (mx - s * 0.8, y, za + 0.26)], yc, two=True)
            for sx in (-1, 1):
                x = mx + sx * 0.8
                t.plain.quad([(x, my - s * 0.8, za), (x, my + s * 0.8, zb), (x, my + s * 0.8, zb + 0.26), (x, my - s * 0.8, za + 0.26)], yc, two=True)
    with b.at(mx, my, zj, -45):
        t.solid(2.4, 2.4, 1.2, 0, 0, 0, c=IRON)
        t.solid(1.5, 1.4, 1.9, 1.3, -1.7, -0.3, c=0xf4f6fa, snow=True, detail=True)
        with b.at(2.07, -1.7, 0, 90):
            t.win.wallq(1.1, 0.9, 0, 0.95, 0.0, L(0xffc070))
        JL = 23.0
        if t.lod:
            t.solid(JL, 1.5, 1.5, JL / 2, 0, 1.2, c=Y)
        else:
            for sy in (-1, 1):
                t.solid(JL - 1.0, 0.28, 0.28, 1.0 + (JL - 1.0) / 2, sy * 0.75, 1.2, c=Y)
            t.solid(JL - 3.0, 0.28, 0.28, 1.0 + (JL - 3.0) / 2, 0, 2.6, c=Y, snow=True)
            yc = scale_c(Y, 0.9)
            for k in range(10):
                xa, xb = 1.0 + k * 2.0, 3.0 + k * 2.0
                for sy in (-1, 1):
                    p, q = ((xa, sy * 0.75, 1.3), (xb, 0, 2.7)) if k % 2 == 0 else ((xa, 0, 2.7), (xb, sy * 0.75, 1.3))
                    t.plain.quad([p, (p[0] + 0.26, p[1], p[2]), (q[0] + 0.26, q[1], q[2]), q], yc, two=True)
        # counter-jib and its weights
        t.solid(6.4, 1.7, 0.2, -3.4, 0, 1.2, c=Y, snow=True)
        for x in (-4.0, -5.1, -6.2):
            t.solid(0.95, 1.5, 1.8, x, 0, 1.4, c=0xaeb6c2, snow=True, detail=(x != -5.1))
        # cat head and ties
        t.solid(0.3, 0.3, 6.2, 0, 0, 1.2, c=Y)
        tie = L(0x8a93a8)
        if not t.lod:
            t.plain.quad([(0, 0, 7.3), (14, 0, 2.8), (14, 0, 2.94), (0, 0, 7.44)], tie, two=True)
            t.plain.quad([(-6.4, 0, 1.5), (0, 0, 7.3), (0, 0, 7.44), (-6.4, 0, 1.64)], tie, two=True)
        t.beacon((0, 0, 7.7), size=0.5)
        t.beacon((JL + 0.2, 0, 1.9), size=0.42)
        t.beacon((-6.8, 0, 2.2), size=0.38)
        t.string((1.5, 0, 2.95), (JL - 2.2, 0, 2.95), 'multi', spacing=1.25, size=0.28, out=(0, 0, 1))
        # trolley, hook, and what the night shift hung on it
        tx = 15.0
        t.solid(1.3, 1.5, 0.4, tx, 0, 0.8, c=IRON, detail=True)
        if not t.lod:
            for sy in (-1, 1):
                t.plain.quad([(tx, sy * 0.3, -6.3), (tx + 0.1, sy * 0.3, -6.3), (tx + 0.1, sy * 0.3, 0.8), (tx, sy * 0.3, 0.8)], tie, two=True)
            t.solid(0.5, 0.7, 0.7, tx, 0, -6.9, c=Y)
        with b.at(tx, 0, -11.6):
            hang_tree(t, 4.6, 1.7)
    b.pool(4.5, 2.4, -2.4, zd + 0.5, c=0xffc233, k=0.3)
    # hoarding round the site, a gate at the front
    hc = 0x3f6fb5
    for x, y, w_, d_ in ((-7.4, -11.8, 8.8, 0.14), (7.4, -11.8, 8.8, 0.14), (0, 11.8, 23.6, 0.14), (-11.8, 0, 0.14, 23.6), (11.8, 0, 0.14, 23.6)):
        t.solid(w_, d_, 2.4, x, y, 0, m='plank', c=hc, uv=4.0)
        if not t.lod:
            t.solid(w_ + 0.06 * (w_ > 1), d_ + 0.06 * (d_ > 1), 0.3, x, y, 2.0, c=0xf4f6fa, snow=True)
    if not t.lod:
        for sx in (-1, 1):
            t.solid(0.3, 0.3, 3.0, sx * 3.0, -11.8, 0, c=Y)
            b.box(0.5, 0.3, 0.4, sx * 3.0, -11.8, 3.0, m='glow3', c=scale_c(0xffc070, 0.9), bevel=0)
        for x, y in ((-10.6, -10.6), (10.5, 10.4), (-10.4, 10.6)):
            b.drift(x, y, 1.6, 1.4, 0.9)
        t.solid(3.2, 1.7, 1.2, 7.0, -13.2 + 2.6, 0, c=0xd2a23a, snow=True)
    b.pool(5.5, 0, -12.5, 0.08, c=0xffc070, k=0.5)
    t.done()


# ------------------------------------------------------------------ 5. the deco spire

def tower_deco(b):
    t = Kit(b)
    ST, LIGHT = 0xcbb894, 0xdccdae
    b.footprint(24, 24)
    tiers = [(24, 0, 14), (18, 14, 46), (8, 46, 58), (5.5, 58, 64), (3.8, 64, 67.5), (2.4, 67.5, 70.5), (1.3, 70.5, 73)]
    for i, (w, z0, z1) in enumerate(tiers):
        t.solid(w, w, z1 - z0, 0, 0, z0, m='plaster', c=ST if i < 2 else LIGHT, snow=True, uv=4.0, bottom=0xb9a684 if i < 2 else None)
        if i < 4:
            t.cap(w, w, 0, 0, z1)
    b.cyl(0.45, 10, 0, 0, 73, c=GOLD, r2=0.06, seg=6, snow=False)
    t.beacon((0, 0, 83.3), size=0.5)
    # piers: stone at the corners, gold caps; slimmer ones on the faces (near)
    for sx in (-1, 1):
        for sy in (-1, 1):
            t.solid(1.7, 1.7, 35.5, sx * 8.6, sy * 8.6, 14, m='plaster', c=LIGHT, uv=4.0, snow=True)
            t.gold(1.1, 1.1, 1.6, sx * 8.6, sy * 8.6, 49.5, detail=True)
            t.solid(2.6, 2.6, 16.5, sx * 10.9, sy * 10.9, 0, m='plaster', c=LIGHT, uv=4.0, snow=True, detail=True)
            if not t.lod:
                b.box(1.2, 1.2, 1.3, sx * 10.9, sy * 10.9, 16.9, m='glow3', c=scale_c(0xffc860, 0.6), bevel=0)
                t.gold(1.6, 1.6, 0.4, sx * 10.9, sy * 10.9, 16.5)
            t.gold(0.8, 0.8, 8.5, sx * 3.7, sy * 3.7, 52.5, detail=True)
            t.gold(0.6, 0.6, 5.5, sx * 2.5, sy * 2.5, 61.5, detail=True)
    if not t.lod:
        for face, fx, fy, wd in faces(18, 18):
            with b.wall(fx, fy, 0, face):
                for x in (-3, 3):
                    t.solid(1.0, 0.8, 34.4, x, -0.1, 14, m='plaster', c=LIGHT, uv=4.0, snow=True)
                    t.gold(0.7, 0.6, 1.2, x, -0.1, 48.4)
    # windows: vertical strips between the piers
    teal = 0x3f8f8a
    for k, (face, fx, fy, wd) in enumerate(faces(18, 18)):
        g = litgrid(500 + k, 8, 6, 0.15)
        t.panes(face, fx, fy, wd - 1.6, 15.2, 3.75, 6, 1.5, 2.3, g, sill=0.8, back=teal, off=0.15)
    for k, (face, fx, fy, wd) in enumerate(faces(24, 24)):
        g = litgrid(520 + k, 3, 6, 0.22)
        if face == 'f':
            for i in range(3):
                g[i][2] = g[i][3] = None
        t.panes(face, fx, fy, wd - 6.0, 0.8, 4.2, 6, 1.6, 3.0, g, sill=0.8, back=teal, off=0.15)
    # the crown: lit slits stepping up
    gold_l = 0xffd27a
    for face, fx, fy, wd in faces(8, 8):
        t.panes(face, fx, fy, 6.0, 46.6, 3.6, 3, 1.2, 2.6, [[gold_l] * 3] * 3, sill=0.5)
    for face, fx, fy, wd in faces(5.5, 5.5):
        with b.wall(fx, fy, 0, face):
            for x, h_ in ((-1.5, 2.6), (0, 4.4), (1.5, 2.6)):
                t.glow.wallq(0.8, h_, x, 58.6 + h_ / 2, -0.08, scale_c(gold_l, 0.55))
    for w, z0, z1 in tiers[4:6]:
        for face, fx, fy, wd in faces(w, w):
            with b.wall(fx, fy, 0, face):
                t.glow.wallq(w - 0.9, z1 - z0 - 0.9, 0, (z0 + z1) / 2, -0.08, scale_c(0xfff0c0, 0.45))
    # uplights on every setback
    amber = 0xffa84a
    for face, fx, fy, wd in faces(18, 18):
        with b.wall(fx, fy, 0, face):
            for x in (-6, 0, 6):
                t.uplight(3.6, 17, x, 14.5, amber, 0.5, spread=1.25)
    for face, fx, fy, wd in faces(8, 8):
        with b.wall(fx, fy, 0, face):
            t.uplight(5.5, 11, 0, 46.5, amber, 0.55, spread=1.2)
    for face, fx, fy, wd in faces(24, 24):
        with b.wall(fx, fy, 0, face):
            for x in (-8.5, 8.5):
                t.uplight(3.5, 11, x, 0.3, amber, 0.4, spread=1.4)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.pool(4.5, sx * 6.2, sy * 6.2, 46.55, c=amber, k=0.3)
    # the door: a tall gold portal
    with b.wall(0, -12, 0, 'f'):
        t.gold(7.4, 0.5, 10.6, 0, -0.1, 0)
        t.plain.wallq(6.2, 9.6, 0, 4.9, -0.37, L(0x2c3350))
        b.beam(7, 13, 10, 0, 0.0, c=0xffc880, k=0.55)
        t.neon('HODL HOUSE', 1.25, 0, 11.6, -0.25, c=0xffc233, k=0.8)
    t.panes('f', 0, -12.4, 5.4, 0.3, 2.9, 3, 1.5, 2.5, [[0xffd9a0] * 3] * 3, sill=0.3)
    t.done()


# ------------------------------------------------------------------ 6. the casino hotel

def tower_casino(b):
    t = Kit(b)
    PW, PD, PZ = 26.0, 20.0, 8.5
    W, D, FH, NF = 22.0, 16.0, 3.5, 10
    top = PZ + NF * FH + 0.6            # 44.1
    PURPLE, CREAM = 0x8b3f9e, 0xe2b566
    b.footprint(PW, PD)
    t.solid(PW, PD, PZ, m='plaster', c=CREAM, snow=True, uv=4.0)
    t.solid(W, D, top - PZ, 0, 0, PZ, m='plaster', c=PURPLE, snow=True, uv=4.0, bottom=0x7a3690, top=0x9a4cae)
    t.parapet(W, D, top, 0.9, 0.45, c=0x9a4cae)
    t.cap(PW, PD, 0, 0, PZ - 0.35)
    pink = (0xffb04e, 0xffc068, 0xff9ac0, 0xffd088, 0xffa23e)
    for k, (face, fx, fy, wd) in enumerate(faces(W, D)):
        n = 8 if face in 'fb' else 5
        g = litgrid(600 + k, NF, n, 0.34, cols=pink)
        t.panes(face, fx, fy, wd - 1.6, PZ + 0.2, FH, n, 1.7, 2.0, g, sill=0.9)
    for k, (face, fx, fy, wd) in enumerate(faces(PW, PD)):
        if face != 'f':
            n = 8 if face == 'b' else 6
            t.panes(face, fx, fy, wd - 2.0, 2.6, 3.0, n, 2.0, 2.8, litgrid(620 + k, 1, n, 0.75, cols=pink), sill=0.3)
    # neon lines and gold corners
    t.band(W, D, PZ + 3 * FH + 0.45, 0.22, 0x3df2ff, 0.5)
    t.band(W, D, PZ + 7 * FH + 0.45, 0.22, 0x3df2ff, 0.5)
    t.band(W, D, top + 0.45, 0.5, 0xff3d81, 0.6)
    t.band(PW, PD, PZ - 0.7, 0.5, 0xffc233, 0.5)
    for sx in (-1, 1):
        for sy in (-1, 1):
            t.gold(1.2, 1.2, top + 1.6 - PZ, sx * W / 2, sy * D / 2, PZ, detail=True)
            x, y = sx * (W / 2 + 0.62), sy * (D / 2 + 0.62)
            t.string((x, y, PZ + 0.8), (x, y, top + 1.5), 'gold', spacing=1.8, size=0.32, out=(sx, sy, 0))
    # chase lights along the parapet and the podium
    for face, fx, fy, wd in faces(W, D):
        with b.wall(fx, fy, 0, face):
            t.string((-wd / 2 + 1.2, -0.15, top + 1.0), (wd / 2 - 1.2, -0.15, top + 1.0), 'gold', spacing=1.8, size=0.3, out=(0, -1, 0))
    for face, fx, fy, wd in faces(PW, PD):
        with b.wall(fx, fy, 0, face):
            t.string((-wd / 2 + 0.5, -0.15, PZ - 0.25), (wd / 2 - 0.5, -0.15, PZ - 0.25), 'neon', spacing=2.2, size=0.32, out=(0, -1, 0))
    # the doors and the marquee
    t.panes('f', 0, -PD / 2, 13.0, 0.3, 4.0, 5, 2.2, 3.6, [[0xffd9a0] * 5], sill=0.2)
    cy0, cy1 = -PD / 2, -PD / 2 - 7.0
    t.solid(14, 7, 0.9, 0, (cy0 + cy1) / 2, 4.6, c=PURPLE, snow=True)
    t.band(14.1, 7.1, 5.05, 0.5, 0xff3d81, 0.6, y=(cy0 + cy1) / 2)
    for sx in (-1, 1):
        b.cyl(0.45, 4.6, sx * 6.2, cy1 + 0.6, 0, c=GOLD, seg=8, snow=False)
    if t.lod:
        t.glow.quad([(-6.6, cy0, 4.55), (-6.6, cy1, 4.55), (6.6, cy1, 4.55), (6.6, cy0, 4.55)], scale_c(0xffc860, 0.3))
    else:
        for i in range(4):
            y = cy0 - 1.0 - i * 1.7
            t.string((-6.3, y, 4.52), (6.3, y, 4.52), 'gold', spacing=1.3, size=0.26, out=(0, 0, -1))
    with b.wall(0, cy1, 0, 'f'):
        t.string((-7, -0.12, 5.5), (7, -0.12, 5.5), 'gold', spacing=1.2, size=0.28, out=(0, -1, 0))
        t.neon('CASINO', 1.5, 0, 6.5, 0.2, c=0xffc233, k=0.85, two=True)
    for sx in (-1, 1):
        with b.wall(sx * 7, (cy0 + cy1) / 2, 0, 'r' if sx > 0 else 'l'):
            t.string((-3.4, -0.12, 5.5), (3.4, -0.12, 5.5), 'gold', spacing=1.2, size=0.28, out=(0, -1, 0))
        b.tree(sx * 8.8, cy1 + 0.2, h=4.6, r=1.5, pal=None if t.lod else 'gold', star=not t.lod)
    t.plain.quad([(-1.9, cy1 - 2.0, 0.07), (1.9, cy1 - 2.0, 0.07), (1.9, cy0 - 0.05, 0.07), (-1.9, cy0 - 0.05, 0.07)], L(0xc2182b))
    b.pool(9.5, 0, (cy0 + cy1) / 2, 0.09, c=0xffc070, k=0.7, sx=1.0, sy=0.62)
    # the roof: the name, and the golden candle itself
    roof_sign(t, 'LAST HOPIUM', 3.0, -D / 2 + 0.9, top + 0.4, 0xff3d81, 20.6, 0.85)
    zc = top
    b.cyl(2.3, 1.3, 0, 0, zc, c=GOLD, seg=12, snow=False)
    b.cyl(1.25, 8.6, 0, 0, zc + 1.3, m='glow3', c=scale_c(0xffc233, 0.32), seg=10, snow=False)
    if not t.lod:
        b.cyl(1.4, 0.5, 0, 0, zc + 9.5, m='glow3', c=scale_c(0xffe9a8, 0.42), seg=10, snow=False)
        b.cyl(0.07, 0.9, 0, 0, zc + 9.9, c=0x3a3f4a, seg=4, snow=False)
    b.ball(0.95, 0, 0, zc + 12.1, m='glow3', c=scale_c(0xff9a2a, 0.9), scale=(0.85, 0.85, 1.9), sub=2)
    b.ball(0.5, 0, 0, zc + 11.6, m='glow3', c=scale_c(0xfff0b0, 1.0), scale=(0.8, 0.8, 1.6), sub=1, detail=True)
    b.pool(8.5, 0, 0, zc + 0.5, c=0xffc233, k=0.4)
    t.done()


# ------------------------------------------------------------------ 7. the garden tower

def tower_garden(b):
    t = Kit(b)
    r = random.Random(71)
    b.footprint(24, 20)
    WALL, SLAB = 0xe6d3b4, 0xf4ecdc
    # (width, depth, x, y, z0, z1): it steps down toward the front right, a garden on every step
    steps = [(24, 20, 0, 0, 0, 24.6), (19, 16, -2.5, 2, 24.6, 34.8), (13, 12, -5.5, 4, 34.8, 45.0)]
    FH = 3.4
    for i, (w, d, x, y, z0, z1) in enumerate(steps):
        t.solid(w, d, z1 - z0, x, y, z0, m='plaster', c=WALL, snow=False, uv=4.0)
        nf = round((z1 - z0) / FH) - (1 if i == 0 else 0)
        base = z0 + (4.4 if i == 0 else 0.2)
        for k, (face, fx, fy, wd) in enumerate(faces(w, d, x, y)):
            n = max(3, round(wd / 3.2))
            g = litgrid(700 + i * 10 + k, nf, n, 0.24, 0.06)
            if i == 2:
                g[-1] = [0xffc068] * n                       # the top floor is one long party
            t.panes(face, fx, fy, wd, base, FH, n, 2.3, 2.1, g, sill=0.55, strip=True)
            if face in 'fr' and not t.lod:
                with b.wall(fx, fy, 0, face):
                    for q in range(nf):
                        t.solid(wd + 0.3, 1.0, 0.22, 0, -0.45, base + q * FH + 0.12, c=SLAB, snow=True)
        t.solid(w + 0.7, d + 0.7, 0.5, x, y, z1 - 0.4, c=SLAB, snow=True)
        t.cap(w, d, x, y, z1)
        with b.wall(x, y - d / 2 - 0.35, 0, 'f'):
            t.string((-w / 2, 0, z1 + 0.15), (w / 2, 0, z1 + 0.15), 'warm', spacing=1.5, size=0.26, out=(0, -1, 0))
        with b.wall(x + w / 2 + 0.35, y, 0, 'r'):
            t.string((-d / 2, 0, z1 + 0.15), (d / 2, 0, z1 + 0.15), 'warm', spacing=1.5, size=0.26, out=(0, -1, 0))
    # gardens on the steps
    for z, spots in ((24.7, ((9.4, -6.8, 3.6), (4.6, -8.0, 2.8), (9.7, 3.4, 3.2), (-6.5, -8.0, 3.0))), (34.9, ((5.0, 0.4, 3.4), (3.0, -4.2, 2.8), (4.9, 7.0, 3.0)))):
        for x, y, h in spots:
            with b.at(0, 0, z):
                b.tree(x, y, h, h * 0.36, pal='multi' if h > 3.3 else 'warm')
            b.pool(2.8, x, y, z + 0.5, c=0xffc070, k=0.35)
    for x, y, w_, d_, z in ((-1.0, -8.6, 6.0, 0.9, 24.7), (10.6, -1.4, 0.9, 6.0, 24.7), (6.0, 3.6, 0.8, 4.0, 34.9)):
        t.solid(w_, d_, 0.9, x, y, z, c=0x3f8f56, snow=True)
    # greenhouse on the first step: tomatoes, and mining rigs for the heat
    gx, gy, gz = 0.6, -7.9, 24.7
    for sg in (-1, 1):
        t.win.quad([(gx - 2.4, gy + sg * 1.1, gz), (gx + 2.4, gy + sg * 1.1, gz), (gx + 2.4, gy + sg * 1.1, gz + 1.5), (gx - 2.4, gy + sg * 1.1, gz + 1.5)][::-sg], L(0xc8ff9a))
        t.win.quad([(gx - 2.4, gy + sg * 1.1, gz + 1.5), (gx + 2.4, gy + sg * 1.1, gz + 1.5), (gx + 2.4, gy, gz + 2.5), (gx - 2.4, gy, gz + 2.5)][::-sg], scale_c(0xc8ff9a, 0.8))
    # roof: heated pool, palms, tank, the name
    zd = 45.1
    water(t, 5.4, 3.0, -4.0, 0.6, zd)
    palm(t, -0.9, 1.2, zd, 3.4)
    palm(t, -8.0, 0.4, zd, 3.0)
    t.solid(4.6, 3.6, 3.0, -8.6, 7.4, zd, c=WALL, snow=True)
    tank(t, -3.0, 7.0, zd)
    with b.at(-5.5, 0, 0):
        roof_sign(t, 'DIAMOND HANDS', 1.7, -1.7, zd + 0.1, 0x5fe8ff, 12.0, 0.85)
    t.panes('f', 0, -10, 13, 0.3, 4.0, 5, 2.2, 3.4, [[0xffd9a0] * 5], sill=0.2)
    with b.wall(0, -10, 0, 'f'):
        b.beam(12, 17, 8, 0, 0, c=0xffc880, k=0.5)
    t.beacon((-8.6, 7.4, zd + 3.6), size=0.4)
    t.done()


# ------------------------------------------------------------------ 8. the media tower

def tower_media(b):
    t = Kit(b)
    W, D, top = 22.0, 16.0, 46.0
    b.footprint(W, D)
    t.solid(W, D, top, m='metal', c=0x5a5f9a, snow=True, uv=4.0, bottom=0x474c80, top=0x6a70ae)
    t.parapet(W, D, top, 0.9, 0.45, c=0x6a70ae)
    for k, (face, fx, fy, wd) in enumerate(faces(W, D)):
        n = 7 if face in 'fb' else 5
        g = litgrid(800 + k, 11, n, 0.16, 0.06, cols=OFFICE, rows={10: 0.8})
        t.panes(face, fx, fy, wd - 1.4, 4.6, 3.7, n, (wd - 1.4) / n - 0.6, 2.2, g, sill=0.8, strip=True)
    t.band(W, D, top + 0.45, 0.5, 0x9a5cff, 0.6)
    # the big screen, wrapped over the street
    with b.wall(0, -D / 2 - 0.3, 0, 'f'):
        billboard(t, [('BUY HIGH', 2.9, 0x35e07a, 4.0), ('SELL LOW', 2.9, 0xff4d5a, 0.4), ('it is a community thing', 1.15, 0xffe9a8, -3.0), ('$COPE', 1.7, 0x3df2ff, -5.0)], 18.5, 13.5, 0, 28.5, bg=0x2a1a6a, bk=0.34, border=0xffc233)
    with b.wall(W / 2 + 0.3, 0, 0, 'r'):
        billboard(t, [('STILL', 2.8, 0xfff2e0, 6.6), ('EARLY', 2.8, 0xfff2e0, 3.4), ('STILL', 2.8, 0xff3d81, -0.8), ('RENTING', 2.4, 0xff3d81, -4.0)], 12.6, 18.0, 0, 26.0, bg=0x0f4a5c, bk=0.36, border=0xff3d81)
    with b.wall(-W / 2 - 0.3, 0, 0, 'l'):
        billboard(t, [('YOUR KEYS?', 1.9, 0xffc233, 4.6), ('OUR KEYS.', 2.1, 0xffc233, 1.6), ('trust us custody', 1.1, 0xffffff, -2.2)], 13.0, 13.0, 0, 28.0, bg=0x6a1a2a, bk=0.36, border=0xffe9a8)
    with b.wall(0, D / 2 + 0.3, 0, 'b'):
        billboard(t, [('NFA', 4.6, 0x35e07a, 2.4), ('NOT EVEN ADVICE', 1.55, 0xffffff, -2.6)], 16.5, 11.0, 0, 29.0, bg=0x123a2a, bk=0.4, border=0x35e07a)
    # blades of neon on the corners
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * (W / 2 + 0.1), sy * (D / 2 + 0.1)
            t.string((x, y, 5.5), (x, y, top + 0.8), 'neon', spacing=1.9, size=0.32, out=(sx, sy, 0))
    # the roof shouts as well: a board on legs, two tanks, plant, a dish
    with b.at(0, 0.9, 0):
        billboard(t, [('THE DIP', 2.0, 0xffffff, 1.5), ('HAS A BASEMENT', 1.6, 0xffc233, -1.2)], 14.5, 5.2, 0, top + 5.4, bg=0x7a1030, bk=0.42, border=0xff4d5a, legs=2.4, two=True)
    tank(t, -8.4, 0.2, top)
    tank(t, 8.6, 0.6, top, r=1.45, c=0x8f6a8a)
    ac_units(t, ((-2.4, 6.0), (0.4, 6.0), (3.0, 6.0)), top)
    dish(t, -2.0, -6.0, top, 1.1, rz=20)
    b.pool(6.5, 0, -3.2, top + 0.5, c=0xff5a7a, k=0.35, sx=1.3, sy=0.6)
    t.panes('f', 0, -D / 2, 13, 0.3, 4.0, 5, 2.2, 3.4, [[0xd9e6ff] * 5], sill=0.2)
    with b.wall(0, -D / 2, 0, 'f'):
        b.beam(12, 17, 8, 0, 0, c=0xff9ad0, k=0.5)
    t.beacon((-8.4, 0.2, top + 6.9), size=0.4)
    t.done()


F = dict(snow_tris=380, thick=0.4, voxel=0.22, ao_dist=4.0, ao_strength=0.6, lump=0.05)
T = lambda fn, seed, mats, deck, flat=True: dict(fn=fn, seed=seed, mats=mats, kind='tower', style=fn.__name__[6:], flat_roof=flat, deck=deck)
make('city_towers', {
    'tower_exchange': T(tower_exchange, 71, ('metal', 'stone'), 62.4),
    'tower_apartment': T(tower_apartment, 72, ('brick', 'plank'), 37.2),
    'tower_office': T(tower_office, 73, ('plaster',), 48.2),
    'tower_construction': T(tower_construction, 74, ('plaster', 'plank'), 43.6),
    'tower_deco': T(tower_deco, 75, ('plaster',), 46.4),
    'tower_casino': T(tower_casino, 76, ('plaster',), 44.5),
    'tower_garden': T(tower_garden, 77, ('plaster',), 45.4, False),
    'tower_media': T(tower_media, 78, ('metal',), 46.4),
}, finish=F, gap=46, views=((-28, 16), (150, 38)))
