"""
Set dressing the game places by name (src/assets/northpole/decor.ts) and the street lamps.
  lamp_post, lamp_post_b   candy_cane_a, candy_cane_b   pole_sign   igloo   gift_pile_a, gift_pile_b
  gate (the arch over the road in)   runway + runway_chase0..2 (lights that run towards the ramp)
Front is -Y. The runway launches towards -Y: deck from y = +24 to -10, ramp from -10 to -30.
"""
from world import *

reset()
R = random.Random(77)
IRON_C = 0x3a4152
POST_G = 0x2a5f47


def striped_tube(points, r, seg=10, twists=1.0, bands=1, c0=0xe0283c, c1=0xf6f2ea, steps=None, m='plain', r_fn=None):
    """A tube whose colour winds round it like a barber pole."""
    pts = [Vector(p) for p in points]
    if steps:
        pts = [Vector(p) for p in _catmull_pts(pts, steps)]
    n = len(pts)
    vs, fs, cols = [], [], []
    up = Vector((0, 0, 1))
    prev_n = None
    for i, p in enumerate(pts):
        d = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
        nn = (prev_n - d * prev_n.dot(d)).normalized() if prev_n is not None else (Vector((1, 0, 0)) - d * d.x).normalized()
        prev_n = nn
        bb = d.cross(nn)
        rr_ = r * (r_fn(i / (n - 1)) if r_fn else 1.0)
        for k in range(seg):
            a = k / seg * TAU
            vs.append(tuple(p + (nn * math.cos(a) + bb * math.sin(a)) * rr_))
            u = (i / (n - 1) * twists * 1.0 + k / seg) * bands
            cols.append(lin(c0) if (u % 1.0) < 0.5 else lin(c1))
    for i in range(n - 1):
        for k in range(seg):
            a, b = i * seg + k, i * seg + (k + 1) % seg
            fs.append((a, b, b + seg, a + seg))
    vs += [tuple(pts[0]), tuple(pts[-1])]
    for k in range(seg):
        fs.append((len(vs) - 2, (k + 1) % seg, k))
        fs.append((len(vs) - 1, (n - 1) * seg + k, (n - 1) * seg + (k + 1) % seg))
    cols += [lin(c0), lin(c1)]
    ob = raw(vs, fs, 'stripes', angle=60)
    paint(ob, M(m), 0xffffff)
    table = {tuple(round(c, 3) for c in v): col for v, col in zip(vs, cols)}
    shade(ob, lambda co, no, col: table.get(tuple(round(c, 3) for c in co), col))
    return ob


def _catmull_pts(pts, steps):
    out = []
    n = len(pts)
    for i in range(n - 1):
        p0, p1, p2, p3 = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(n - 1, i + 2)]
        for s in range(steps):
            t = s / steps
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(pts[-1])
    return out


def bow(x, y, z, s=1.0, color=SANTA_RED, yaw=0.0, m='plain'):
    out = [P(ball(0.09 * s, (0, 0, 0), sub=1), m, color)]
    for sx in (-1, 1):
        lp = ball(0.16 * s, (sx * 0.17 * s, 0, 0.02 * s), scale=(1.0, 0.45, 0.62), sub=1)
        out.append(P(lp, m, color))
        tail = bx(0.09 * s, 0.03 * s, 0.34 * s, sx * 0.07 * s, 0, -0.36 * s, rot=(0, math.radians(sx * 14), 0), bevel=0)
        out.append(P(tail, m, color))
    return place(out, x, y, z, yaw)


def wreath(x, y, z, r=0.27, s=1.0):
    out = [P(torus(r, 0.085, (0, 0, 0), rot=(math.pi / 2, 0, 0), seg=9, ring=4), 'plain', 0x2c7a4c)]
    for k in range(3):
        a = k / 3 * TAU + 0.4
        out.append(P(bx(0.07, 0.07, 0.07, math.cos(a) * r, -0.08, math.sin(a) * r, bevel=0), 'plain', 0xe0283c))
    out += bow(0, -0.1, -r, 0.8)
    return place(out, x, y, z)


# ------------------------------------------------------------------ street lamps
def lantern(z):
    out = [P(cy(0.3, 0.14, 0, 0, z, r2=0.13, seg=6), 'plain', IRON_C),
           P(cy(0.2, 0.52, 0, 0, z + 0.14, r2=0.26, seg=6), 'glow3', WARM)]
    for k in range(6):
        a = (k + 0.5) / 6 * TAU
        out.append(P(rod((math.cos(a) * 0.215, math.sin(a) * 0.215, z + 0.13), (math.cos(a) * 0.275, math.sin(a) * 0.275, z + 0.67), 0.022, 3), 'plain', IRON_C))
    out.append(P(cy(0.4, 0.3, 0, 0, z + 0.66, r2=0.06, seg=6), 'plain', IRON_C))
    out.append(P(ball(0.07, (0, 0, z + 1.02), sub=1), 'plain', 0xf2b441))
    cap = mound(0.36, 0.36, 0.2, 0, 0, z + 0.78, seed=3, seg=8, rings=2)
    out.append(cap)
    return out


def lamp_post(variant):
    out = [P(cy(0.27, 0.16, 0, 0, 0, seg=8, bevel=0.02), 'plain', IRON_C),
           P(cy(0.2, 0.34, 0, 0, 0.16, r2=0.13, seg=8), 'plain', IRON_C)]
    if variant == 0:
        out.append(P(cy(0.105, 3.4, 0, 0, 0.5, r2=0.07, seg=7), 'plain', POST_G))
    else:
        out.append(striped_tube([(0, 0, 0.5), (0, 0, 3.9)], 0.1, seg=8, twists=5, steps=16, r_fn=lambda t: 1.0 - 0.3 * t))
    for z in (0.56, 1.1, 3.72):
        out.append(P(cy(0.14 if z < 3 else 0.11, 0.07, 0, 0, z - 0.035, seg=7), 'plain', 0xf2c860))
    out += lantern(3.86)
    if variant == 0:
        # a crossbar with a banner, and a wreath
        out.append(P(rod((-0.08, 0, 3.25), (0.78, 0, 3.25), 0.03, 5), 'plain', IRON_C))
        out.append(P(ball(0.05, (0.8, 0, 3.25), sub=1), 'plain', 0xf2b441))
        cloth = slab([(-0.26, 0), (0.26, 0), (0.26, -0.82), (0, -1.05), (-0.26, -0.82)], 0.03, bevel=0)
        cloth.location = (0.44, 0, 3.2)
        out.append(P(cloth, 'plain', SANTA_RED))
        out.append(P(bx(0.5, 0.045, 0.07, 0.44, 0, 3.14, bevel=0), 'plain', 0xf2c860))
        st = ball(0.11, (0.44, -0.03, 2.72), scale=(1, 0.3, 1), sub=1)
        out.append(P(st, 'plain', 0xf2c860))
        out += wreath(-0.02, -0.12, 2.5)
    else:
        out += wreath(0, -0.12, 2.75, 0.3)
        hp = sag((-0.02, -0.1, 3.6), (0.02, -0.12, 1.5), 8, 0.0)
        pts = [Vector((math.cos(i * 1.9) * 0.16, math.sin(i * 1.9) * 0.16, 3.6 - i * 0.2)) for i in range(11)]
        out.append(bulbs(pts, 0.05, XMAS, seed=4))
    out.append(mound(0.5, 0.5, 0.2, 0, 0, 0, seed=9 + variant, seg=9, rings=2))
    return out


prop('lamp_post', lamp_post(0), pools=[0, 0, 6.5, 0.5, WARM])
prop('lamp_post_b', lamp_post(1), pools=[0, 0, 6.5, 0.5, WARM])


# ------------------------------------------------------------------ candy canes
def candy_cane(h, lean, seed, c0=0xe0283c):
    path = [(0, 0, 0), (0, 0, h * 0.5), (0, 0, h * 0.82), (0.25, 0, h * 0.97), (0.75, 0, h), (1.2, 0, h * 0.92), (1.35, 0, h * 0.76)]
    cane = striped_tube(path, 0.27, seg=10, twists=7, steps=8, c0=c0)
    out = [cane]
    out += bow(0, -0.3, h * 0.52, 1.7, 0x2f8f5b if c0 == 0xe0283c else SANTA_RED)
    out.append(snow_on([cane], 0.1, 0.07, 160, seed=seed, slope=0.6))
    tilt(out, ry=lean)
    out.append(mound(0.95, 0.85, 0.34, 0.05, 0, 0, seed=seed, seg=10, rings=3))
    return out


prop('candy_cane_a', candy_cane(4.3, 7, 1))
prop('candy_cane_b', candy_cane(3.6, -9, 2, 0x2f8f5b))


# ------------------------------------------------------------------ the Pole itself
def arrow_board(w, text_, color, ink, z, yaw, point=1, size=None):
    sgn = 1 if point > 0 else -1
    o = slab([(-w / 2, 0), (w / 2, 0), (w / 2 + 0.3, 0.24), (w / 2, 0.48), (-w / 2, 0.48)] if sgn > 0 else
             [(-w / 2 - 0.3, 0.24), (-w / 2, 0), (w / 2, 0), (w / 2, 0.48), (-w / 2, 0.48)], 0.07, bevel=0.01)
    out = [P(o, 'plank', color, uv=1.0), letters(text_, size or 0.27, 0.03, 0, -0.035, 0.25, ink)]
    return place(out, sgn * (w / 2 - 0.1), -0.26, z, yaw)


pole = [P(cy(0.75, 0.3, 0, 0, 0, seg=8, bevel=0.04), 'plain', 0xa9b3c9, uv=1.5),
        P(cy(0.5, 0.25, 0, 0, 0.3, seg=8, bevel=0.04), 'plain', 0x98a3bb, uv=1.5),
        striped_tube([(0, 0, 0.55), (0, 0, 5.2)], 0.24, seg=10, twists=9, steps=24),
        P(cy(0.34, 0.14, 0, 0, 5.15, seg=10, bevel=0.03), 'gold', 0xf2b441),
        P(ball(0.42, (0, 0, 5.62), sub=2), 'gold', 0xffd45a),
        mound(0.34, 0.34, 0.2, 0, 0, 5.92, seed=8, seg=8, rings=2),
        mound(1.25, 1.15, 0.3, 0, 0, 0, seed=12, seg=10, rings=3)]
pole += arrow_board(2.3, 'NORTH POLE', SANTA_RED, CREAMP, 4.25, 6, 1, 0.3)
pole += arrow_board(1.9, 'TRENCHES', 0x2c8f86, CREAMP, 3.55, -12, -1)
pole += arrow_board(2.0, 'EXIT SCAM', 0x7a4fb8, 0xffd27a, 2.9, 14, 1)
pole += arrow_board(1.9, 'REFUNDS', 0xf2a93a, 0x2b2d38, 2.25, -5, -1)
pole.append(snow_on(pole[7:], 0.08, 0.06, 260, seed=3))
prop('pole_sign', pole)


# ------------------------------------------------------------------ igloo
def igloo():
    rad = 3.0
    rows, segs = 6, 16
    vs, fs, cols = [], [], []
    rr = random.Random(5)
    # courses of blocks: each block its own quad (so each can have its own tint), slightly proud
    for j in range(rows):
        e0, e1 = j / rows * 1.42, (j + 1) / rows * 1.42
        n = max(5, round(segs * math.cos((e0 + e1) / 2)))
        off = rr.uniform(0, 1)
        for i in range(n):
            a0, a1 = (i + off) / n * TAU, (i + 1 + off) / n * TAU
            g = 0.012
            tint = rr.choice((0xf4f8ff, 0xe4edfb, 0xd6e3f8, 0xeef4fd))
            b = len(vs)
            for (a, e) in ((a0 + g, e0 + g), (a1 - g, e0 + g), (a1 - g, e1 - g), (a0 + g, e1 - g)):
                rj = rad * (1.0 + 0.012 * rr.uniform(-1, 1))
                vs.append((math.cos(a) * math.cos(e) * rj, math.sin(a) * math.cos(e) * rj, math.sin(e) * rj * 0.86))
                cols.append(lin(tint))
            fs.append((b, b + 1, b + 2, b + 3))
    dome = fix_normals(raw(vs, fs, 'blocks', angle=30))
    paint(dome, M('snow'), 0xffffff)
    table = {tuple(round(c, 3) for c in v): col for v, col in zip(vs, cols)}
    shade(dome, lambda co, no, col: table.get(tuple(round(c, 3) for c in co), col))
    # the mortar: a slightly smaller dome in shadow blue under the blocks
    inner = lathe([(rad * 0.985 * math.cos(e), rad * 0.985 * 0.86 * math.sin(e)) for e in [i / 8 * math.pi / 2 for i in range(9)]], seg=18, angle=180)
    out = [dome, paint(inner, M('snow'), 0xa9bfe6)]
    # entrance tunnel towards the front, with the fire glowing inside
    tun = cyl(1.15, 2.2, (0, -rad - 0.3, 0), rot=(math.pi / 2, 0, 0), seg=12, bevel=0)
    out.append(P(tun, 'snow', 0xeaf1fc))
    arch = torus(1.15, 0.2, (0, -rad - 1.42, 0), rot=(math.pi / 2, 0, 0), seg=12, ring=5)
    out.append(P(arch, 'snow', 0xf6f9ff))
    hole = cyl(0.93, 0.1, (0, -rad - 1.44, 0), rot=(math.pi / 2, 0, 0), seg=12, bevel=0)
    out.append(P(hole, 'glow3', 0xb05a20))
    # things cut off below the ground are simply buried
    out.append(P(cy(0.14, 1.0, 0.9, 0.6, rad * 0.86 - 0.5, seg=6), 'plain', 0x8a95a8))
    out.append(P(cy(0.2, 0.08, 0.9, 0.6, rad * 0.86 + 0.48, seg=6), 'plain', 0x6b7690))
    out.append(P(rod((-1.4, 1.0, 2.0), (-1.4, 1.0, 4.4), 0.035, 5), 'plain', WOOD_D))
    fl = slab([(0, 0), (0.95, -0.22), (0, -0.5)], 0.02, bevel=0)
    fl.location = (-1.38, 1.0, 4.36)
    out.append(P(fl, 'plain', SANTA_RED))
    sg = board(1.5, 0.5, ['SUBLET'], 0, 0, 0, 0xf2c21a, 0x2b2d38, 0.05, 0.3, m='plain')
    sg.append(P(bx(0.08, 0.07, 1.0, 0, 0.03, -0.95, bevel=0.01), 'plain', WOOD_D))
    tilt(sg, ry=-7)
    out += place(sg, 2.3, -3.4, 0.95, 14)
    out += [mound(1.4, 1.0, 0.4, -2.6, -2.4, 0, seed=31, seg=10, rings=3), mound(1.2, 0.9, 0.35, 2.8, 1.6, 0, seed=32, seg=10, rings=3),
            mound(1.0, 0.8, 0.3, 1.6, -3.9, 0, seed=33, seg=9, rings=2)]
    return out


prop('igloo', igloo(), pools=[0, -5.3, 3.4, 0.55, 0xffa040], smoke=[0.9, 0.6, 3.2, 0.3, 3.0])


# ------------------------------------------------------------------ gift piles
GC = ((0xd8283c, 0xffd45a), (0x2f8f5b, 0xe8eef8), (0x2f6fd0, 0xffd45a), (0xe8eef8, 0xd8283c), (0xb040c0, 0xffe9a8), (0xf2a03a, 0x2f8f5b), (0x1fb6a0, 0xd8283c))


def gift(w, d, h, color, ribbon, x, y, z=0.0, yaw=0.0, rx=0.0):
    b = [P(bx(w, d, h, 0, 0, 0, bevel=0.03), 'plain', color),
         P(bx(w + 0.02, d * 0.16, h + 0.02, 0, 0, 0, bevel=0), 'plain', ribbon),
         P(bx(w * 0.16, d + 0.02, h + 0.02, 0, 0, 0, bevel=0), 'plain', ribbon)]
    for sx in (-1, 1):
        b.append(P(bx(0.2, 0.09, 0.14, sx * 0.13, 0, h + 0.02, rot=(0, sx * 0.5, 0), bevel=0), 'plain', ribbon))
    if rx:
        tilt(b, rx=rx)
    return place(b, x, y, z, yaw)


def gift_pile(seed, n):
    rr = random.Random(seed)
    out = []
    c, rb = GC[seed % len(GC)]
    out += gift(1.3, 1.2, 1.0, c, rb, 0, 0, 0, rr.uniform(0, 40))
    c, rb = GC[(seed + 3) % len(GC)]
    out += gift(0.75, 0.7, 0.6, c, rb, 0.1, 0.05, 1.0, rr.uniform(0, 60))
    for i in range(n):
        a = i / n * TAU + rr.uniform(-0.2, 0.2)
        r_ = rr.uniform(1.0, 1.9)
        c, rb = GC[rr.randrange(len(GC))]
        w = rr.uniform(0.45, 0.95)
        out += gift(w, w * rr.uniform(0.7, 1.25), rr.uniform(0.3, 0.8), c, rb, math.cos(a) * r_, math.sin(a) * r_, 0, rr.uniform(0, 90), rr.choice((0, 0, 0, 12)))
    # a hat box
    out.append(P(cy(0.42, 0.5, -1.2, 1.0, 0, seg=12, bevel=0.02), 'plain', 0xe04f9a))
    out.append(P(cy(0.45, 0.12, -1.2, 1.0, 0.44, seg=12, bevel=0.02), 'plain', 0xffe9a8))
    out.append(snow_on(out, 0.07, 0.07, 240, seed=seed))
    return out


prop('gift_pile_a', gift_pile(1, 7))
prop('gift_pile_b', gift_pile(4, 9))


# ------------------------------------------------------------------ the gate on the road in
def gate():
    out = []
    for sx in (-1, 1):
        out.append(P(cy(0.7, 0.5, sx * 4.3, 0, 0, seg=8, bevel=0.05), 'plain', 0xa9b3c9, uv=1.5))
        p = striped_tube([(sx * 4.3, 0, 0.5), (sx * 4.3, 0, 5.3)], 0.34, seg=10, twists=6 * sx, steps=20)
        out.append(p)
        out.append(P(ball(0.46, (sx * 4.3, 0, 5.75), sub=2), 'plain', 0xffd45a))
        out.append(mound(1.1, 1.0, 0.35, sx * 4.4, 0.1, 0, seed=20 + sx, seg=10, rings=3))
        out.append(mound(0.4, 0.4, 0.22, sx * 4.3, 0, 6.1, seed=22 + sx, seg=8, rings=2))
    bd = board(8.4, 1.25, ['NORTH POLE'], 0, 0, 0, SANTA_RED, CREAMP, 0.16, 0.86, m='plank', frame=0xf2c860)
    out += place(bd, 0, 0, 4.1)
    sub = board(5.6, 0.46, ['A WHOLLY OWNED SUBSIDIARY'], 0, 0, 0, CREAMP, 0x2b2d38, 0.08, 0.22, m='plank')
    tilt(sub, ry=-2.5)
    out += place(sub, 0.2, -0.06, 3.5)
    pts = sag((-4.0, -0.2, 5.25), (4.0, -0.2, 5.25), 18, 0.32)
    out.append(cord(pts, 0.02))
    out.append(bulbs([p + Vector((0, 0, -0.08)) for p in pts[1:-1]], 0.1, XMAS, seed=6))
    out.append(snow_on(out[10:18], 0.16, 0.09, 260, seed=9))
    return out


prop('gate', gate(), pools=[0, -1.5, 6.5, 0.4, WARM])


# ------------------------------------------------------------------ the runway
W = 9.0
Y0, YR, Y1, RH = 23.0, -10.0, -30.0, 7.5
DECK, DECK2 = 0x6878a2, 0x55648f


def ramp_z(y):
    return 0.3 if y >= YR else 0.3 + RH * ((YR - y) / (YR - Y1)) ** 2


def runway():
    out = []
    # deck: boards across the way (laid along X, then turned)
    n = 17
    L = (Y0 - YR) / n
    for i in range(n):
        b = P(bx(W, L - 0.03, 0.3, 0, 0, 0, bevel=0.015), 'plank', DECK if i % 2 else DECK2, uv=2.4)
        out.append(place(b, 0, Y0 - (i + 0.5) * L, 0))
    for sx in (-1, 1):
        out.append(P(bx(0.22, Y0 - YR, 0.025, sx * (W / 2 - 0.5), (Y0 + YR) / 2, 0.3, bevel=0), 'plain', CREAMP))
    for k in range(-3, 4):
        out.append(P(bx(0.7, 3.2, 0.025, k * 1.1, Y0 - 2.4, 0.3, bevel=0), 'plain', CREAMP))
    y = Y0 - 8
    while y > YR + 2:
        out.append(P(bx(0.3, 2.6, 0.025, 0, y, 0.3, bevel=0), 'plain', CREAMP))
        out.append(P(bx(0.14, 2.2, 0.05, 0, y - 2.6, 0.3, bevel=0), 'glow3', 0x1f8f9a))
        y -= 5
    # the ramp: a curved board on a timber trestle
    steps = 12
    prof = [(YR + (Y1 - YR) * i / steps, ramp_z(YR + (Y1 - YR) * i / steps)) for i in range(steps + 1)]
    prof += [(yy, zz - 0.45) for yy, zz in reversed(prof)]
    rp = slab(prof, W, bevel=0)
    rp.rotation_euler = (0, 0, math.pi / 2)
    out.append(P(rp, 'plank', DECK, uv=2.4))
    for k in range(9):
        lip = bx(W / 9 + 0.01, 0.5, 0.5, -W / 2 + (k + 0.5) * (W / 9), Y1 - 0.1, ramp_z(Y1) - 0.45, rot=(math.radians(35), 0, 0), bevel=0.02)
        out.append(P(lip, 'plain', CREAMP if k % 2 else SANTA_RED))
    y = YR - 4
    while y >= Y1:
        h = ramp_z(y) - 0.45
        if h > 0.4:
            for sx in (-1, 0, 1):
                out.append(P(bx(0.3, 0.3, h, sx * (W / 2 - 0.5), y, 0, bevel=0.02), 'plank', WOOD, uv=1.0))
            out.append(P(bx(W - 0.4, 0.22, 0.22, 0, y, h * 0.5, bevel=0.02), 'plank', WOOD_D, uv=1.0))
            if h > 2.2:
                for sx in (-1, 1):
                    out.append(P(beam((sx * (W / 2 - 0.5), y - 0.16, 0.1), (0, y - 0.16, h * 0.9), 0.14, 0.14), 'plank', WOOD_D, uv=1.0))
        y -= 3.2
    for sx in (-1, 1):
        out.append(P(beam((sx * (W / 2 - 0.5), YR - 4, 0.3), (sx * (W / 2 - 0.5), Y1, ramp_z(Y1) - 0.8), 0.2, 0.2), 'plank', WOOD_D, uv=1.0))
    out.append(P(tube([(0, yy, zz + 0.05) for yy, zz in prof[:steps + 1]], 0.08, seg=4, steps=14), 'glow3', 0x1f8f9a))
    # light stakes (the lamps themselves are in the chase nodes), snow banks
    y = Y0 - 1
    while y >= Y1:
        for sx in (-1, 1):
            out.append(P(cy(0.1, 0.5, sx * (W / 2 + 0.25), y, ramp_z(y) - 0.3, seg=6), 'plain', 0x8a95a8))
        y -= 3
    i = 0
    y = Y0 - 3
    while y > YR - 6:
        for sx in (-1, 1):
            out.append(mound(1.7, 2.6, 0.5, sx * (W / 2 + 2.0), y + (1.5 if sx > 0 else 0), 0, seed=40 + i, seg=10, rings=3, skew=0.2 * sx))
            i += 1
        y -= 5.5
    # windsock
    mx, my = W / 2 + 1.6, Y0 - 2
    out.append(P(cy(0.09, 5.0, mx, my, 0, r2=0.06, seg=6), 'plain', 0xb0b8c8))
    for k in range(4):
        c = cyl(0.27 - k * 0.045, 0.45, (mx - 0.35 - k * 0.43, my, 4.75 - k * 0.1), rot=(0, math.radians(100), 0), r2=0.23 - k * 0.045, seg=8, bevel=0)
        out.append(P(c, 'plain', CREAMP if k % 2 else SANTA_RED))
    out.append(P(ball(0.13, (mx, my, 5.1), sub=1), 'glow3', 0xff3b30))
    # the launch crew's hut
    hx, hy = -W / 2 - 2.8, Y0 - 5
    hut = [P(bx(2.6, 2.2, 2.3, 0, 0, 0, bevel=0.03), 'plank', SANTA_RED, uv=1.6),
           P(bx(3.1, 2.7, 0.16, 0, 0, 2.3, rot=(0, math.radians(7), 0), bevel=0.03), 'plain', 0x4a5878),
           P(bx(0.06, 1.2, 0.8, 1.31, 0, 1.1, bevel=0), 'glow3', 0xa87838),
           P(bx(0.08, 1.3, 0.08, 1.33, 0, 1.5, bevel=0), 'plain', CREAMP),
           P(bx(0.8, 0.06, 1.6, -0.5, -1.11, 0, bevel=0.01), 'plank', WOOD_D, uv=1.0)]
    hut += place(board(2.2, 0.42, ['DEPARTURES'], 0, 0, 0, CREAMP, 0x2b2d38, 0.05, 0.26, m='plank'), 0.2, -1.14, 1.78)
    hut.append(snow_on(hut[:2], 0.2, 0.1, 200, seed=2))
    out += place(hut, hx, hy, 0, 0)
    return out


pools = []
y = Y0 - 1
while y > YR:
    for sx in (-1, 1):
        pools += [sx * (W / 2 + 0.9), y, 2.4, 0.3, 0xffc46b]
    y -= 6
pools += [-W / 2 + 0.2, Y0 - 5, 2.6, 0.35, WARM]
prop('runway', runway(), pools=pools)

chase = [[], [], []]
idx = 0
y = Y0 - 1
while y >= Y1:
    for sx in (-1, 1):
        chase[idx % 3].append(P(ball(0.2, (sx * (W / 2 + 0.25), y, ramp_z(y) + 0.34), sub=1), 'glow3', 0x3df2ff if y < YR else 0xffc46b))
    idx += 1
    y -= 3
for k in range(6):
    yy = Y0 - 9 - k * 5
    for sx in (-1, 1):
        c = bx(1.7, 0.22, 0.04, sx * 1.35, yy - 0.5, 0.31, rot=(0, 0, math.radians(sx * 43)), bevel=0)
        chase[k % 3].append(P(c, 'glow3', 0xff9a3c))
for i in range(3):
    prop(f'runway_chase{i}', chase[i], ao=False)

ship('world_decor', views=((-25, 22), (150, 30)), per=6, res=760)
