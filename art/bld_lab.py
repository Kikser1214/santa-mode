"""
The Lab: where candy meets quantitative finance. A flask as big as a house, sunk in a white drum and
always on the boil, lightning over the front door, and a price chart that only looks good until you see
the right-hand side. One corner of the roof is missing. They are "looking into it".
Level 1 a shed with a flask through the roof; level 2 the drum, a coil and a screen; level 3 the full works.
Nodes: lab_1/2/3.
"""
from bld2 import *

reset()
WHITE_, ICE, TEAL, STEEL, STEEL2, COPPER = 0xf4f8ff, 0x7fe4ff, 0x18b8d8, 0xb8c8dc, 0x7488a8, 0xff9a5a
CY, VIO = 0x3df2ff, 0xc09aff
CAND = (0xff5fa2, 0xffd23a, 0x5ad1ff, 0xb6ff3a, 0xff8a2a)


def flask(R, x, y, z, tip=(0.32, -0.12), level=0.52, col=(0x06a0c8, 0x46f0ff), neck=1.0, bub=7, seed=1):
    """Round-bottomed flask, centre of the ball at (x, y, z), neck leaning by `tip`. The liquid is the lamp."""
    nl = R * 0.95 * neck
    prof = [(0.001, -R)] + [(R * math.cos(a), R * math.sin(a)) for a in [math.radians(q) for q in (-72, -54, -36, -18, -4, 10, 22, 34, 46, 57, 66)]]
    prof += [(R * 0.36, R * 1.0), (R * 0.33, R * 1.0 + nl * 0.55), (R * 0.33, R + nl)]
    b = lathe(prof, 26, name='flask', angle=180)
    paint(b, M('plain'), 0x3a8ad8)
    liq = lathe([(0.001, -R * 1.035)] + [(R * 1.035 * math.cos(a), R * 1.035 * math.sin(a)) for a in [math.radians(q) for q in (-66, -44, -24, -6, 12, math.degrees(math.asin(level)))]] + [(R * 0.9 * math.cos(math.asin(level)), R * level)], 26, name='liquid', angle=180)
    paint(liq, M('glow3'), 0xffffff)
    lo, hi = lin(col[0]), lin(col[1])
    lv = R * level

    def tint(c, n, q):
        a = math.atan2(c.y, c.x)
        rim = 0.55 + 0.45 * max(0, math.cos(a + math.pi / 2 + 0.3))
        if c.z < lv + 0.1:
            k = min(1, max(0, (c.z + R) / (lv + R)))
            return tuple((lo[i] + (hi[i] - lo[i]) * k * k) * (0.24 + 0.2 * rim) for i in range(3))
        return q
    shade(liq, tint)
    dull, glass = lin(0x3f86b8), lin(0x4aa4f0)
    shade(b, lambda c, n, q: dull if c.z < lv else tuple(v * (0.55 + 0.45 * abs(math.cos(math.atan2(c.y, c.x))) ** 2) for v in glass))

    def lean(c):
        k = max(0, (c.z - R * 0.7) / R)
        return Vector((c.x + tip[0] * R * k * k * 0.55, c.y + tip[1] * R * k * k * 0.55, c.z))
    warp(b, lean)
    top = lean(Vector((0, 0, R + nl)))
    out = [b]
    # glints on the glass: a long one and a short one, upper left
    for a0, a1, e0, e1 in ((2.25, 2.95, 24, 52), (2.08, 2.2, 26, 44)):
        vs, fs = [], []
        for j in range(5):
            for i in range(3):
                a = -(a0 + (a1 - a0) * i / 2) + 0.35
                e = math.radians(e0 + (e1 - e0) * j / 4)
                vs.append((R * 1.055 * math.cos(e) * math.cos(a), R * 1.055 * math.cos(e) * math.sin(a), R * 1.055 * math.sin(e)))
        for j in range(4):
            for i in range(2):
                fs.append((j * 3 + i, j * 3 + i + 1, j * 3 + i + 4, j * 3 + i + 3))
        g = raw(vs, fs, 'glint', angle=180)
        if g.data.polygons[0].normal.dot(Vector(g.data.polygons[0].center)) < 0:
            g.data.flip_normals()
        paint(g, M('plain'), 0xffffff)
        out.append(g)
    for o in out:
        place([o], x, y, z)
    add(out)
    lip = P(torus(R * 0.36, R * 0.075, seg=14, ring=5), 'plain', 0xdff6ff)
    place([lip], x + top.x, y + top.y, z + top.z)
    add(lip)
    # froth along the surface, breathing; and bubbles pressing at the glass
    rng = random.Random(seed)
    rr = math.sqrt(R * R - lv * lv)
    fr = []
    for k in range(11):
        a = -math.pi / 2 + (k / 10 - 0.5) * 4.0 + rng.uniform(-0.1, 0.1)
        s = R * rng.uniform(0.07, 0.13)
        fr.append(uvball(s, (rr * math.cos(a), rr * math.sin(a), lv + rng.uniform(-0.02, 0.05) * R), u=8, v=5))
    for k in range(6):
        a, e = -math.pi / 2 + rng.uniform(-1.5, 1.5), rng.uniform(-0.5, 0.18)
        s = R * rng.uniform(0.05, 0.11)
        fr.append(uvball(s, (R * 1.02 * math.cos(e) * math.cos(a), R * 1.02 * math.cos(e) * math.sin(a), R * 1.02 * math.sin(e)), u=8, v=5))
    fr = paint(join(fr, 'froth'), M('glow3'), 0x9ff8ff)
    shade(fr, lambda c, n, q: tuple(v * (0.2 + 0.2 * max(0, n.z)) for v in q))
    place([fr, liq], x, y, z)
    moving([fr, liq], (x, y, z), 'pulse', amp=0.018, speed=2.6, hide=1).name = 'froth'
    # and the ones that got away
    p = Vector((x + top.x, y + top.y, z + top.z + 0.1))
    bb = P(uvball(R * 0.2, (0, 0, 0), u=9, v=6), 'glow3', 0xffffff)
    shade(bb, lambda c, n, q: tuple(v * (0.2 + 0.25 * max(0, c.z / (R * 0.2))) for v in q))
    place([bb], *p)
    m = moving(bb, tuple(p), 'slide', to=(R * 0.5, -R * 0.15, R * 2.1), period=5.2, count=bub, pop=0.16, sway=R * 0.16, hide=1, tints=[float(c) for c in (0xff7ab8, 0x5ad1ff, 0xffe04a, 0x9dff5a, 0xffa050)])
    m.name = 'bubbles'
    return p


def coil(x, y, h, s=1.0):
    """Tesla coil wound like a candy cane. Returns the point lightning starts from."""
    add(P(lathe([(0.85 * s, 0), (0.85 * s, 0.35 * s), (0.6 * s, 0.6 * s), (0.42 * s, 0.7 * s)], 10, (x, y, 0), angle=40), 'plain', WHITE_), catch=False)
    r = 0.3 * s
    z0, z1 = 0.65 * s, h - 0.5 * s
    n, seg = 12, 8
    vs, fs = [], []
    for j in range(n + 1):
        for i in range(seg):
            a = i / seg * math.tau
            vs.append((x + r * math.cos(a), y + r * math.sin(a), z0 + (z1 - z0) * (j + i / seg) / (n + 1)))
    cols = []
    for j in range(n):
        for i in range(seg - 1):
            q = j * seg + i
            fs.append((q, q + 1, q + seg + 1, q + seg))
            cols.append(j)
        q = j * seg + seg - 1
        if j < n - 1:
            fs.append((q, (j + 1) * seg, (j + 2) * seg, q + seg))
            cols.append(j)
    c = P(raw(vs, fs, 'coil', angle=180), 'plain', 0xffffff)
    lay = c.data.color_attributes['Col'].data
    for p, j in zip(c.data.polygons, cols):
        for li in p.loop_indices:
            lay[li].color = (*(lin(0xff3a4a) if j % 2 else lin(0xffffff)), 1)
    add(facet(c))
    for k, (R, zz) in enumerate(((0.75, h - 0.55), (1.0, h - 0.2), (0.7, h + 0.12))):
        add(P(torus(R * s, 0.17 * s, (x, y, zz), seg=14, ring=5), 'plain', (COPPER, STEEL, COPPER)[k]))
    add(P(ball(0.4 * s, (x, y, h + 0.45 * s), sub=2), 'plain', STEEL))
    add(P(ball(0.17 * s, (x, y, h + 0.95 * s), sub=1), 'glow3', VIO))
    pool(x, y, 2.6 * s, VIO, 0.35)
    return Vector((x, y, h + 0.75 * s))


def bolt(a, b, seed, n=9, amp=0.5, r=0.055, forks=3, col=0xe0ccff):
    rng = random.Random(seed)
    a, b = Vector(a), Vector(b)
    pts = [a]
    for i in range(1, n):
        k = i / n
        w = math.sin(k * math.pi) * amp + 0.12
        pts.append(a.lerp(b, k) + Vector((rng.uniform(-0.3, 0.3), rng.uniform(-w, w), rng.uniform(-w, w) + math.sin(k * math.pi) * 0.5)))
    pts.append(b)
    seg = [(pts[i], pts[i + 1]) for i in range(n)]
    for f in range(forks):
        i = rng.randrange(2, n - 1)
        p = pts[i]
        q = p + Vector((rng.uniform(-0.6, 0.6), rng.uniform(-0.5, 0.1), rng.uniform(-0.9, 0.9)))
        seg += [(p, q), (q, q + Vector((rng.uniform(-0.5, 0.5), 0, rng.uniform(-0.6, 0.3))))]
    return P(join([rod(p, q, r, 4) for p, q in seg]), 'glow3', col)


def lightning(a, b, seed=0, amp=0.5, name='arc', **kw):
    """Three shapes of the same arc taking turns, so it crackles."""
    for k, (period, duty, phase) in enumerate(((0.83, 0.3, 0.0), (0.83, 0.26, 0.45), (1.9, 0.2, 0.3))):
        m = moving(bolt(a, b, seed + k, amp=amp, **kw), tuple(a), 'blink', period=period, duty=duty, phase=phase, hide=1)
        m.name = f'{name}_{k}'


def blast(x, y, z, r, pitch, yaw=0.0, seed=0, size=0.8):
    """The hole: soot, a ring of snapped boards, embers. Lies on a roof slope tipped `pitch` degrees to the front."""
    rng = random.Random(seed)
    out = []
    n = 13
    pts = [(r * (1.25 if i % 2 else 0.95) * rng.uniform(0.9, 1.15) * math.cos(i / n * math.tau), r * (1.2 if i % 2 else 0.9) * rng.uniform(0.9, 1.15) * math.sin(i / n * math.tau)) for i in range(n)]
    vs = [(0, 0, 0.05)] + [(px, py, 0.02) for px, py in pts]
    soot = P(raw(vs, [(0, i + 1, (i + 1) % n + 1) for i in range(n)], 'soot', angle=180), 'plain', 0x2a2a38)
    out.append(soot)
    hole = lathe([(r * 0.5, 0.09), (r * 0.26, 0.1), (0.001, 0.1)], 9, angle=180)
    paint(hole, M('glow3'), 0xff5a1a)
    shade(hole, lambda c, nn, q: tuple(v * (0.02 + 0.2 * (1 - min(1, math.hypot(c.x, c.y) / (r * 0.48)))) for v in q))
    out.append(hole)
    for i in range(11):
        a = i / 11 * math.tau + rng.uniform(-0.15, 0.15)
        L = r * rng.uniform(0.7, 1.15)
        o = bx(0.24 + 0.12 * r, L, 0.1, 0, L * 0.5, 0, bevel=0)
        for v in o.data.vertices:       # snapped ends
            if v.co.y > L * 0.4:
                v.co.y -= 0.22 * (1 if v.co.x > 0 else 0)
        o.rotation_euler = (rng.uniform(0.5, 1.1), 0, 0)
        o.location = (0, r * 0.62, 0.05)
        apply(o)
        o.data.transform(Matrix.Rotation(a, 4, 'Z'))
        out.append(P(o, 'plain', (0xffe2b0, 0xffc27a, 0x8a5a48)[i % 3]))
    tilt(out, rx=pitch)
    place(out, x, y, z, yaw)
    add(out)
    smoke(x, y, z + 0.6, size, 5.0)


def screen(x, y, z, w, h, yaw=0.0, rx=16, posts=True, seed=3, n=11, title='SUGAR'):
    """The price of sugar. Everything went well until it didn't."""
    with group() as g:
        out = [P(bx(w + 0.4, 0.3, h + 0.4, 0, 0.16, -0.2, bevel=0.07), 'plain', WHITE_)]
        out.append(P(bx(w, 0.06, h, 0, -0.01, 0, bevel=0), 'plain', 0x1c3a66))
        for k in range(1, 4):
            out.append(P(bx(w * 0.94, 0.02, 0.035, 0, -0.05, h * k / 4, bevel=0), 'glow3', 0x174a70))
        rng = random.Random(seed)
        lv = h * 0.16
        cw = w * 0.88 / n
        for i in range(n):
            up = i not in (3, 6)
            d = h * (0.1 + 0.05 * rng.random()) * (1 if up else -0.55)
            if i == n - 1:
                d = -h * 0.62
            a, b = lv, lv + d
            lo, hi = min(a, b), max(a, b)
            px = -w * 0.44 + cw * (i + 0.5)
            c = 0x2ee87a if d > 0 else 0xff3040
            if i < n - 1:
                out.append(P(bx(cw * 0.62, 0.05, hi - lo, px, -0.07, lo, bevel=0), 'glow3', c))
                out.append(P(bx(cw * 0.12, 0.04, (hi - lo) + h * 0.12, px, -0.06, lo - h * 0.05, bevel=0), 'glow3', c))
            else:
                last = [P(bx(cw * 0.72, 0.06, hi - lo, px, -0.08, lo, bevel=0), 'glow3', c), P(bx(cw * 0.14, 0.05, (hi - lo) + h * 0.16, px, -0.07, lo - h * 0.06, bevel=0), 'glow3', c)]
            lv = b
        t = letters(title, h * 0.17, 0.05, 0xffe9a0, 'glow3', None, 1)
        t.location = (-w * 0.27, -0.06, h * 0.84)
        out.append(apply(t))
        tilt(out + last, rx=-rx)
        add(out)
        cur.catch.append(out[0])
        moving(last, (0, 0, 0), 'bob', axis=(0, 0, 1), amp=h * 0.05, speed=1.9).name = 'candle'
        if posts:
            for sx in (-1, 1):
                add(P(rod((sx * w * 0.38, 0.35, 0.3), (sx * w * 0.38, 0.25, -z), 0.13, 6), 'plain', STEEL2))
                add(P(rod((sx * w * 0.38, 0.4, h * 0.5), (sx * w * 0.38, 1.4, -z), 0.08, 5), 'plain', STEEL2))
    g.place(x, y, z, yaw)
    v = Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Vector((0, -1.8, 0))
    pool(x + v.x, y + v.y, w * 0.8, 0x7ad8ff, 0.3)


def striped(points, r, steps, a=0xffffff, b=0xff3a5a, seg=6, every=1):
    """A candy-striped pipe."""
    t = P(tube(points, r, seg=seg, steps=steps), 'plain', a)
    lay = t.data.color_attributes['Col'].data
    for i, p in enumerate(t.data.polygons):
        if (i // seg // every) % 2:
            for li in p.loop_indices:
                lay[li].color = (*lin(b), 1)
    return add(facet(t))


def vat(x, y, r, h, color=0xff5fb0, coilpipe=True, turns=2.5, phase=0.0):
    add(P(lathe([(r * 1.1, 0), (r * 1.1, 0.3), (r, 0.4), (r, h * 0.3)], 14, (x, y, 0), angle=40), 'plain', WHITE_))
    band = lathe([(r * 0.96, h * 0.3), (r * 0.96, h * 0.55), (r * 0.96, h * 0.8)], 14, (x, y, 0), angle=180)
    paint(band, M('glow3'), color)
    shade(band, lambda c, n, q: tuple(v * (0.25 + 0.3 * (c.z / h)) for v in q))
    add(band)
    top = lathe([(r, h * 0.8), (r * 1.05, h * 0.84), (r * 0.95, h * 0.95), (r * 0.5, h * 1.08), (0.001, h * 1.12)], 14, (x, y, 0), angle=50)
    add(P(top, 'plain', WHITE_), catch=True)
    if coilpipe:
        n = 7
        pts = []
        for i in range(int(turns * n) + 1):
            a = i / n * math.tau + phase
            pts.append((x + r * 1.25 * math.cos(a), y + r * 1.25 * math.sin(a), 0.5 + (h * 0.86 - 0.5) * i / (turns * n)))
        pts.append((x, y, h * 1.35))
        striped(pts, 0.13 * max(1, r), len(pts) * 2, seg=5)
    pool(x, y - r * 1.4, r * 2.4, color, 0.25)


def radar(x, y, z, s=1.0):
    add(P(cy(0.14 * s, 1.1 * s, x, y, z, r2=0.1 * s, seg=6), 'plain', STEEL2))
    d = lathe([(0.001, 0.0), (0.5, 0.08), (0.95, 0.3), (1.25, 0.62), (1.2, 0.66), (0.9, 0.38), (0.001, 0.12)], 14, angle=60)
    out = [P(d, 'plain', WHITE_), P(rod((0, 0, 0.1), (0, 0, 0.95), 0.05, 4), 'plain', STEEL2), P(ball(0.16, (0, 0, 0.98), sub=1), 'glow3', 0xff3b50)]
    for o in out:
        apply(o)
        o.data.transform(Matrix.Scale(s, 4) @ Matrix.Rotation(math.radians(62), 4, 'X'))
    zz = z + 1.15 * s
    place(out, x, y, zz)
    moving(out, (x, y, zz), 'spin', axis=(0, 0, 1), speed=1.2).name = 'radar'


def singed(x, y, yaw, s=1.2):
    """The person who pressed the button."""
    e = elf(0, 0, 0, 0, s, 0xffffff, 0x3a3a48, pose='down')
    soot = lin(0x6a5a68)
    for o in e:
        if o.data.materials[0].name == 'T_plain':
            shade(o, lambda c, n, q: soot if (abs(c.z - 1.33 * s) < 0.3 * s and q[0] > 0.8 and q[2] < 0.6) else q)
    e.append(P(torus(0.13, 0.05, (-0.13 * s, -0.33 * s, 1.42 * s), (math.pi / 2, 0, 0), 8, 4), 'plain', 0x7ff0ff))
    e.append(P(torus(0.13, 0.05, (0.13 * s, -0.33 * s, 1.42 * s), (math.pi / 2, 0, 0), 8, 4), 'plain', 0x7ff0ff))
    place(e, x, y, 0, yaw)
    moving(e, (x, y, 0), 'swing', axis=(0.4, 1, 0), amp=0.09, speed=2.1).name = 'singed'
    smoke(x + 0.2, y, 2.3 * s, 0.22, 3.0)
    # scorched ground, fading into the snow
    sc = lathe([(1.3, 0.0), (1.0, 0.03), (0.55, 0.04), (0.001, 0.045)], 20, angle=180)
    for v in sc.data.vertices:
        a = math.atan2(v.co.y, v.co.x)
        k = 1 + 0.06 * math.sin(3 * a) + (0.09 if round(a / math.tau * 20) % 2 else -0.05)
        v.co.x *= k
        v.co.y *= k
        v.co.z += 0.02
    P(sc, 'snow', 0xffffff)
    shade(sc, lambda c, n, q: tuple(u + (v - u) * ramp(math.hypot(c.x, c.y), 0.5, 1.3) for u, v in zip(lin(0x3c3a50), lin(0xa8b0cc))))
    place([sc], x, y, 0)
    add(sc)


def drum_house(x, y, r, h, seg=22):
    """The white drum that holds the flask: cyan light bands, portholes, a bolted collar."""
    add(P(drum(r * 1.05, 0.6, x, y, 0, seg=seg, rings=1), 'stone', 0xd0dcec))
    add(P(drum(r, h, x, y, 0, r2=r * 0.97, seg=seg, rings=3), 'plaster', WHITE_))
    for zz, t in ((h - 0.62, 0.16), (0.75, 0.12)):
        add(P(torus(r * 1.0, t * 0.6, (x, y, zz), seg=seg, ring=4), 'glow3', 0x1fb8d8))
    add(P(lathe([(r * 0.97, h - 0.1), (r * 1.1, h), (r * 1.1, h + 0.35), (r * 0.98, h + 0.5), (r * 0.78, h + 0.42)], seg, (x, y, 0), angle=40), 'plain', TEAL), catch=False)
    n = 12
    for k in range(n):
        a = (k + 0.5) / n * math.tau
        add(P(cy(0.17, 0.2, x + r * 1.03 * math.cos(a), y + r * 1.03 * math.sin(a), h + 0.38, seg=6), 'plain', 0xffc23a))
    for a in (-152, -118, -62, -28):
        q = math.radians(a)
        porthole(r * 0.17, x + (r - 0.02) * math.cos(q), y + (r - 0.02) * math.sin(q), h * 0.52, a + 90, color=0x9ff4ff, frame=STEEL, seg=10)


def airlock(x, y, w, h, d, sign_, size):
    """The way in: a white barrel-roofed porch with a cyan rim. y = its front."""
    prof = [(-w / 2, 0)] + [(w / 2 * math.sin(a), h - w / 2 * 0.8 + w / 2 * 0.8 * math.cos(a)) for a in [math.radians(q) for q in range(-90, 91, 20)]] + [(w / 2, 0)]
    o = slab(prof, d, bevel=0.0)
    o.location = (x, y + d / 2, 0)
    add(P(apply(o), 'plaster', WHITE_), catch=True)
    rim = [(x + a * 1.02, y - 0.02, b * 1.01) for a, b in prof]
    add(P(tube(rim, 0.13, seg=5, steps=22, caps=False), 'plain', TEAL))
    door(w * 0.62, h * 0.78, x, y - 0.02, 0.1, color=0x5fe0f0, frame=STEEL, glow=CY, mat_door='plain', double=True, lamp=False)
    pool(x, y - 1.8, 3.0, CY, 0.4)
    t = letters(sign_, size, 0.24, 0xff4fa8, 'glow3', None, 2)
    shade(t, lambda c, n, q: tuple(v * 0.75 for v in q))
    tilt([t], rx=-14)
    place([t], x, y + 0.25, h + size * 0.5 + 0.12)
    add(t)
    for sx in (-1, 1):
        add(P(rod((x + sx * size * 0.7, y + 0.35, h - 0.3), (x + sx * size * 0.7, y + 0.35, h + 0.3), 0.06, 4), 'plain', STEEL2))


def annex(W, D, H, ox, oy, rise, seed, blast_at=None, r=1.1, z_=0):
    """The old wing: white boards, an ice-blue roof, and the hole."""
    fy = oy - D / 2
    block(W, D, H, ox, oy, 0, 'plaster', WHITE_, seed=seed, taper=0.02, bottom=0xb8c8e0)
    add(P(bx(W + 0.3, D + 0.3, 0.4, ox, oy, -0.05, bevel=0.08), 'stone', 0xd0dcec))
    top = roof(W, D, rise, ox, oy, H, 'x', ICE, sag=0.1, over=0.7, seed=seed, snow_frac=0.4, trim=WHITE_, gable_mat='plaster', gable_color=0xd8f4ff)
    if blast_at:
        # sits on the front slope: find the height of the bell-shaped gable there
        bx_, k = blast_at
        u = 1 - k
        z = H + rise * 0.95 * (1 - u) ** 1.3
        pitch = math.degrees(math.atan(rise * 1.3 * (1 - u) ** 0.3 / (D / 2)))
        blast(ox + bx_, oy - D / 2 * u, z + 0.12, r, pitch, seed=seed, size=0.75)
    return fy, top


def level1():
    W, D, H = 6.2, 5.0, 2.8
    ox, oy = -0.7, 1.7
    fy, top = annex(W, D, H, ox, oy, 2.1, 4, (-1.9, 0.42), 0.8)
    door(1.5, 2.3, ox - 1.6, fy - 0.08, 0.25, color=0x5fe0f0, frame=STEEL, glow=CY, mat_door='plain')
    window(1.4, 1.2, ox + 1.0, fy - 0.08, 1.6, color=0x9ff4ff, color2=0x2ad0ff, frame=STEEL, bars=(3, 2))
    window(1.1, 1.1, ox + W / 2 + 0.1, oy, 1.6, 90, color=0x9ff4ff, frame=STEEL)
    # the flask came through the roof and stayed
    fx = ox + 1.4
    add(P(torus(1.15, 0.24, (fx, oy, top - 0.35), seg=14, ring=5), 'plain', TEAL))
    flask(1.5, fx, oy, top + 0.35, bub=5, seed=2)
    sign('LAB', 0.6, ox - 1.6, fy - 0.85, H + 0.45, rx=16, color=0xff4fa8, board=0x2a4a7a, border=WHITE_, res=1, wonky=-0.05)
    c = coil(4.4, -1.9, 3.6, 0.8)
    lightning(c, (fx + 1.2, oy - 0.7, top + 0.9), 5, 0.35, forks=2)
    screen(-4.9, -3.6, 0.9, 2.6, 1.7, 14, seed=4, n=8)
    vat(4.2, 2.2, 0.75, 2.3, 0xff5fb0, turns=2.0)
    singed(1.2, -3.4, -15)
    crate(0.9, 3.0, 0.2, 0, 15, color=0xffd9a0)
    fringe((ox - W / 2, fy - 0.74, H - 0.28), (ox + W / 2, fy - 0.74, H - 0.28), 13, 3)
    garland((ox - W / 2 - 0.3, fy - 0.74, H - 0.08), (ox + W / 2 + 0.3, fy - 0.74, H - 0.08), 11, CAND, 0.25)
    drifts = heap([(ox - W / 2 - 0.2, oy + 0.4, 0.9, 1.9, 0.8, 0), (ox, oy + D / 2 + 0.3, 2.8, 0.9, 0.8, 0)], 1)
    return close('lab_1', door=(ox - 1.6, fy - 2.2, 0), snow_tris=700, extra_snow=drifts, seed=1)


def level2():
    x, y, r, h = 2.0, 2.5, 3.0, 2.9
    drum_house(x, y, r, h, 20)
    flask(2.35, x, y, h + 1.35, bub=6, seed=3)
    airlock(x, y - r - 1.0, 2.7, 3.0, 2.0, 'LAB', 1.0)
    fy, top = annex(5.4, 5.2, 3.2, -4.0, 3.0, 2.4, 7, (0.7, 0.42), 1.0)
    for k in (-1.3, 1.2):
        window(1.3, 1.3, -4.0 + k, fy - 0.08, 1.8, color=0x9ff4ff, color2=0x2ad0ff, frame=STEEL)
    radar(-5.4, 3.0, top - 0.35, 0.95)
    a = coil(-1.0, -2.6, 4.6, 0.95)
    b = coil(5.6, -2.6, 4.6, 0.95)
    lightning(a, b, 11, 0.6, n=10)
    screen(-5.0, -3.9, 1.0, 3.9, 2.4, 12, seed=5, n=10)
    vat(6.4, 2.6, 0.95, 3.0, 0xff5fb0)
    singed(2.6, -5.2, -12)
    fringe((-6.6, fy - 0.74, 2.95), (-1.6, fy - 0.74, 2.95), 12, 5)
    garland((-6.9, fy - 0.74, 3.1), (-1.2, fy - 0.74, 3.1), 12, CAND, 0.25)
    drifts = heap([(-6.9, 3.4, 0.8, 2.0, 0.8, 0), (-3.8, 6.0, 2.6, 0.8, 0.8, 0), (2.0, 5.9, 2.4, 0.8, 0.8, 0)], 2)
    return close('lab_2', door=(x, y - r - 3.0, 0), snow_tris=1000, extra_snow=drifts, seed=2)


def level3():
    x, y, r, h = 2.1, 2.9, 3.7, 3.3
    drum_house(x, y, r, h, 24)
    flask(3.05, x, y, h + 1.75, bub=8, seed=3)
    airlock(x, y - r - 1.2, 3.2, 3.5, 2.4, 'LAB', 1.25)
    fy, top = annex(5.4, 6.0, 3.9, -4.6, 3.5, 2.8, 9, (0.8, 0.42), 1.25)
    for k in (-1.4, 1.1):
        window(1.4, 1.5, -4.6 + k, fy - 0.08, 2.1, color=0x9ff4ff, color2=0x2ad0ff, frame=STEEL)
    radar(-6.1, 3.5, top - 0.4, 1.25)
    a = coil(-1.4, -3.2, 5.9, 1.1)
    b = coil(5.8, -3.2, 5.9, 1.1)
    lightning(a, b, 21, 0.8, n=12, r=0.07, forks=4)
    screen(-4.9, -4.9, 1.1, 4.7, 2.9, 10, seed=5, n=11)
    vat(6.6, 4.8, 0.95, 4.4, 0xff5fb0, turns=3)
    vat(6.7, 1.6, 0.85, 3.2, 0x9dff4a, turns=2.5, phase=1.0)
    striped([(-2.6, 3.6, 5.6), (-1.6, 3.4, 7.2), (-0.9, 3.0, 6.6), (-0.6, 2.8, 5.0)], 0.24, 13, seg=6)
    singed(4.6, -5.6, -12)
    # yellow tape across the damage, for insurance reasons
    fringe((-7.2, fy - 0.74, 3.65), (-2.1, fy - 0.74, 3.65), 13, 5)
    garland((-7.4, fy - 0.74, 3.8), (-1.8, fy - 0.74, 3.8), 12, CAND, 0.25)
    drifts = heap([(-7.2, 4.0, 0.7, 2.2, 0.8, 0), (-4.4, 6.9, 2.6, 0.7, 0.8, 0), (2.1, 6.9, 2.4, 0.8, 0.8, 0)], 3)
    return close('lab_3', door=(x, y - r - 3.4, 0), snow_tris=1100, extra_snow=drifts, seed=3)


tour('lab', lambda L: (level1, level2, level3)[L - 1]())
