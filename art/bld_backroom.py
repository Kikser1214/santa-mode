"""
The Backroom: there is nothing to see here, and a very large sign says so. Grey brick, acid-green neon,
windows boarded from the inside, a dish that listens to everybody, a shredder that never stops, and a
door with a slot and somebody's eyes in it.
Level 1 a brick shed; level 2 two floors and a chute; level 3 a compound with an industrial shredder.
Nodes: backroom_1/2/3.
"""
from bld2 import *

reset()
BRICK_, BRICK2, ACID, SLATE, STEEL, STEEL2, WOOD = 0xc4cae0, 0xe0e4f2, 0x9dff1e, 0x7a80a8, 0xc4cede, 0x6c7694, 0xf0b070
NEON = 0x86f014
DKP = 0x343a50


def blackout(w, h, x, y, z, yaw=0.0, seed=0):
    """A window nobody is meant to look through: painted over, boarded up, and leaking green."""
    rng = random.Random(seed)
    out = [P(bx(w + 0.3, 0.14, h + 0.3, 0, 0, -h / 2 - 0.15, bevel=0), 'plain', STEEL)]
    out.append(P(bx(w, 0.06, h, 0, -0.07, -h / 2, bevel=0), 'plain', DKP))
    t = 0.07
    leak = [bx(t, 0.05, h * 0.94, -w / 2 + t, -0.11, -h * 0.47, bevel=0), bx(w * 0.94, 0.05, t, 0, -0.11, -h / 2 + t * 0.5, bevel=0), bx(t, 0.05, h * 0.5, w / 2 - t, -0.11, -h * 0.1, bevel=0)]
    out.append(P(join(leak), 'glow3', NEON))
    for k in range(2):
        b = bx(w + 0.5, 0.07, 0.26, 0, -0.17, -0.13, bevel=0)
        b.rotation_euler.y = (0.32, -0.26)[k] + rng.uniform(-0.1, 0.1)
        b.location.z += (0.12, -0.16)[k] * h
        out.append(P(apply(b), 'plain', (WOOD, 0xd89858)[k]))
    place(out, x, y, z, yaw)
    return add(out)


def slot_door(x, y, w=1.9, h=2.8, name='eyes'):
    """Steel door, no handle on this side, and a slot with a pair of eyes that check left, then right."""
    add(P(bx(w + 0.5, 0.26, h + 0.3, x, y, 0.15, bevel=0.05), 'plain', STEEL2))
    add(P(bx(w, 0.16, h, x, y - 0.14, 0.15, bevel=0.04), 'plain', 0x5fae3a))
    for k in range(3):
        for sx in (-1, 1):
            add(P(ball(0.07, (x + sx * (w / 2 - 0.15), y - 0.24, 0.4 + k * (h - 0.5) / 2), sub=1), 'plain', STEEL))
    sz = 0.15 + h * 0.68
    add(P(bx(w * 0.74, 0.12, 0.56, x, y - 0.22, sz - 0.08, bevel=0.03), 'plain', STEEL))
    add(P(bx(w * 0.62, 0.06, 0.38, x, y - 0.28, sz + 0.01, bevel=0), 'plain', 0x23242c))
    e = []
    for sx in (-1, 1):
        e.append(P(ball(0.15, (x + sx * 0.2, y - 0.29, sz + 0.2), (1, 0.4, 1), sub=2), 'glow3', 0xb0b080))
        e.append(P(ball(0.07, (x + sx * 0.2, y - 0.35, sz + 0.2), (1, 0.5, 1.2), sub=1), 'plain', 0x23242c))
    moving(e, (x, y, sz), 'bob', axis=(1, 0, 0), amp=0.17, speed=1.7).name = name
    add(P(bx(w + 1.0, 1.0, 0.18, x, y - 0.55, -0.02, bevel=0.05), 'stone', 0xc8ced8))
    # the lamp over it, buzzing
    lz = h + 0.75
    add(P(rod((x, y + 0.1, lz), (x, y - 0.65, lz + 0.1), 0.05, 4), 'plain', STEEL2))
    add(P(cyl(0.42, 0.26, (x, y - 0.7, lz + 0.02), r2=0.12, seg=9, bevel=0), 'plain', 0x5fae3a))
    lamp = P(ball(0.17, (x, y - 0.7, lz - 0.12), sub=1), 'glow3', ACID)
    moving(lamp, (x, y - 0.7, lz - 0.12), 'flicker', rate=13, phase=0.4).name = 'lamp'
    pool(x, y - 1.8, 3.2, ACID, 0.4)


def neon_words(rows, x, y, z, rx=14, scaffold=True, back=0.0):
    """The sign: [(text, size)] top to bottom on one board. Each row flickers on its own."""
    ts = [letters(t, s, 0.14, NEON, 'glow3', None, 1) for t, s in rows]
    w = max(t['w'] for t in ts) + 0.7
    H = sum(t['h'] for t in ts) + 0.28 * (len(ts) + 1)
    out = [P(bx(w, 0.2, H, 0, 0.1, 0, bevel=0.05), 'plain', 0x3a3560)]
    ed = P(join([rod((sx * w / 2, -0.03, 0), (sx * w / 2, -0.03, H), 0.06, 4) for sx in (-1, 1)] + [rod((-w / 2, -0.03, zz), (w / 2, -0.03, zz), 0.06, 4) for zz in (0, H)]), 'glow3', 0xff3dc8)
    out.append(ed)
    zz = H
    mv = []
    for t in ts:
        zz -= 0.28 + t['h'] / 2
        t.location = (0, -0.08, zz)
        apply(t)
        zz -= t['h'] / 2
        mv.append(t)
    tilt(out + mv, rx=-rx)
    place(out + mv, x, y, z)
    add(out)
    cur.catch.append(out[0])
    for i, t in enumerate(mv):
        moving(t, (x, y, z), 'flicker', rate=10 + i * 3, phase=1.1 + i * 2.3).name = f'neon_{i}'
    if scaffold:
        for sx in (-0.36, 0.36):
            add(P(rod((x + sx * w, y + 0.3, z + H * 0.6), (x + sx * w, y + 1.5, z - 0.1), 0.07, 4), 'plain', STEEL2))
            add(P(rod((x + sx * w, y + 0.1, z + 0.1), (x + sx * w, y + 0.1, z - 0.6), 0.08, 4), 'plain', STEEL2))


def dish(x, y, z, R, speed=0.45, mast=1.2, yaw0=0.0):
    """The big ear."""
    add(P(lathe([(R * 0.34, 0), (R * 0.3, 0.15), (R * 0.13, 0.3), (R * 0.1, mast)], 9, (x, y, z), angle=40), 'plain', STEEL2))
    prof = [(0.001, 0), (R * 0.3, R * 0.03), (R * 0.6, R * 0.13), (R * 0.85, R * 0.28), (R, R * 0.42)]
    n = 22
    b = lathe(prof + [(R * 1.03, R * 0.4)] + [(a, c - R * 0.07) for a, c in reversed(prof[1:])], n, name='dish', angle=50)
    P(b, 'plain', 0xf0f5ff)

    def rings(c, no, q):
        r = math.hypot(c.x, c.y) / R
        if r > 0.97:
            return lin(0x7be01a)
        if 0.52 < r < 0.7:
            return lin(0x8df02a)
        return q
    shade(b, rings)
    out = [b]
    f = Vector((0, 0, R * 0.85))
    for k in range(3):
        a = k / 3 * math.tau + 0.5
        out.append(P(rod((R * 0.8 * math.cos(a), R * 0.8 * math.sin(a), R * 0.25), tuple(f), 0.035 * R, 4), 'plain', STEEL2))
    out.append(P(cy(0.09 * R, 0.2 * R, 0, 0, R * 0.78, seg=7), 'plain', 0x3a3560))
    out.append(P(ball(0.1 * R, (0, 0, R * 0.78), sub=1), 'glow3', 0xff3dc8))
    out.append(P(bx(R * 0.3, R * 0.3, R * 0.35, 0, 0, -R * 0.3, bevel=0.03), 'plain', STEEL2))
    for o in out:
        apply(o)
        o.data.transform(Matrix.Translation((0, 0, R * 0.3)) @ Matrix.Rotation(math.radians(48), 4, 'X'))
    place(out, x, y, z + mast, yaw0)
    m = moving(out, (x, y, z + mast), 'swing', axis=(0, 0, 1), amp=1.0, speed=speed, rest=0.0)
    m.name = 'dish'
    return m


def confetti_heap(x, y, r, h, seed=0, n=12, rings=5):
    """Yesterday's paperwork."""
    prof = [(r * 1.25, -0.03), (r * 0.98, h * 0.16), (r * 0.74, h * 0.42), (r * 0.5, h * 0.62), (r * 0.27, h * 0.9), (0.001, h)]
    o = lathe(prof, n + 4, angle=180)
    rough_up(o, r * 0.2, 1.3, seed, 2)
    for v in o.data.vertices:       # sprawls, and slumps to one side
        a = math.atan2(v.co.y, v.co.x)
        k = 1 + 0.2 * math.sin(3 * a + seed) + 0.1 * math.sin(7 * a)
        v.co.x = v.co.x * k + 0.25 * r * max(0, v.co.z) / h
        v.co.y *= k
    o.location = (x, y, 0)
    apply(o)
    P(o, 'plain', 0xffffff)
    rng = random.Random(seed)
    lay = o.data.color_attributes['Col'].data
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    P(o, 'plain', 0xffffff)
    lay = o.data.color_attributes['Col'].data
    for p in o.data.polygons:
        c = lin(rng.choice((0xffffff, 0xfff0f8, 0xe8f4ff, 0xfff6d8)))
        for li in p.loop_indices:
            lay[li].color = (*c, 1)
    add(facet(o))
    # thousands of strips, or as many as we can afford
    vs, fs, cs = [], [], []
    for k in range(int(r * 95)):
        a, q = rng.random() * math.tau, rng.random() ** 0.6 * 1.5
        px, py = r * q * math.cos(a), r * q * math.sin(a)
        f = min(q / 1.25, 1)
        pz = 0.05 + (h * (1 - f) ** 1.25 + 0.05 if q < 1.25 else 0)
        for v in o.data.vertices:           # sit on the real, lumpy surface where there is one near
            if math.hypot(v.co.x - x - px, v.co.y - y - py) < r * 0.14:
                pz = v.co.z + 0.06
        m = Matrix.Translation((x + px, y + py, pz)) @ Matrix.Rotation(rng.random() * 6, 4, 'Z') @ Matrix.Rotation(rng.uniform(-0.5, 0.5), 4, 'X')
        L, w = rng.uniform(0.12, 0.2), 0.07
        n0 = len(vs)
        vs += [tuple(m @ Vector(c)) for c in ((-L, -w, 0), (L, -w, 0), (L, w, 0), (-L, w, 0))]
        fs.append((n0, n0 + 1, n0 + 2, n0 + 3))
        cs.append(lin(rng.choice(CONFETTI)))
    bits = P(raw(vs, fs, 'bits', angle=180), 'plain', 0xffffff)
    lay = bits.data.color_attributes['Col'].data
    for p, c in zip(bits.data.polygons, cs):
        for li in p.loop_indices:
            lay[li].color = (*c, 1)
    add(bits)


def spit(a, to, count=14, period=1.9, size=1.0, hop=0.7):
    """Confetti in flight."""
    out = []
    for k, (dx, dy, dz) in enumerate(((0, 0, 0), (0.28, 0.1, 0.12), (-0.22, 0.12, 0.2), (0.05, -0.2, 0.28))):
        b = bx(0.24 * size, 0.16 * size, 0.03, 0, 0, 0, bevel=0)
        b.rotation_euler = (0.7 * k, 0.5 + k, k * 1.1)
        b.location = (a[0] + dx * size, a[1] + dy * size, a[2] + dz * size)
        out.append(P(apply(b), 'plain', 0xffffff))
    m = moving(out, a, 'slide', to=to, period=period, count=count, pop=0.08, hop=hop, turn=9.0, sway=0.16, tints=[float(c) for c in CONFETTI])
    m.name = 'confetti'


def shredder(x, y, s=1.0):
    """Industrial. Documents go in at the top, a party comes out at the front."""
    W, D, H = 3.0 * s, 2.3 * s, 2.3 * s
    add(P(bx(W, D, H, x, y, 0.25 * s, bevel=0.12), 'plain', 0xd6dcec))
    for sx in (-1, 1):
        for sy in (-1, 1):
            add(P(bx(0.4 * s, 0.4 * s, 0.35 * s, x + sx * W * 0.4, y + sy * D * 0.38, 0, bevel=0), 'plain', DKP))
    # warning stripes along the top edge
    n = 10
    for k in range(n):
        add(P(bx(W / n, 0.06, 0.28 * s, x - W / 2 + (k + 0.5) * W / n, y - D / 2 - 0.02, H - 0.1 * s, bevel=0), 'plain', (0xffc83d, 0x343a50)[k % 2]))
    z = H + 0.25 * s
    hop = lathe([(0.8 * s, 0), (1.55 * s, 1.0 * s), (1.65 * s, 1.0 * s), (1.65 * s, 1.12 * s), (1.45 * s, 1.12 * s), (0.7 * s, 0.1 * s)], 4, name='hopper', angle=30)
    hop.rotation_euler.z = math.pi / 4
    apply(hop)
    hop.location = (x, y, z)
    add(P(apply(hop), 'plain', 0x7bd62a))
    # two toothed rollers, visible from above
    for k, sx in enumerate((-0.36, 0.36)):
        g = gear(0.42 * s, 7, 1.5 * s, tooth=0.14 * s, hole=0.3, spokes=0, color=(0xff3dc8, 0xc4cede)[k], mat_name='plain', hub=STEEL2)
        spinner(g, (x + sx * s, y, z + 0.42 * s), speed=(3.2, -3.2)[k], name=f'roller_{k}')
    # the paperwork
    doc = []
    for k in range(3):
        d = bx(0.62 * s, 0.86 * s, 0.03, 0, 0, 0, bevel=0)
        d.rotation_euler = (0.5 - 0.5 * k, 0.4 * k - 0.3, 0.7 * k)
        d.location = (x + (0.3 * k - 0.3) * s, y + (0.2 - 0.2 * k) * s, z + (2.9 + 0.35 * k) * s)
        doc.append(P(apply(d), 'plain', 0xffffff))
    moving(doc, (x, y, z + 2.9 * s), 'slide', to=(0, 0, -2.5 * s), period=2.4, count=3, pop=0.14, turn=2.0).name = 'papers'
    # chute and lights
    c0, c1 = Vector((x - W * 0.2, y - D / 2 + 0.1, 1.75 * s)), Vector((x - W * 0.28, y - D / 2 - 1.15 * s, 1.35 * s))
    add(P(tube([c0, (c0.x, c0.y - 0.6 * s, c0.z + 0.05), c1], lambda u: (0.42 + 0.16 * u) * s, seg=8, steps=6, caps=False), 'plain', 0x7bd62a))
    add(P(torus(0.58 * s, 0.09 * s, tuple(c1), (math.pi / 2 - 0.4, 0, 0), 10, 4), 'plain', 0xffc83d))
    add(P(cyl(0.5 * s, 0.05, tuple(c1 + Vector((0, 0.08, 0.03))), (math.pi / 2 - 0.4, 0, 0), seg=10, bevel=0), 'plain', DKP))
    spit((c1.x, c1.y - 0.1, c1.z), (-0.3 * s, -1.4 * s, -1.0 * s), size=s)
    confetti_heap(c1.x - 0.25 * s, c1.y - 1.35 * s, 1.35 * s, 0.8 * s, 3)
    add(bulbs([(x + W * (0.12 + 0.12 * k), y - D / 2 - 0.08, 1.35 * s, (0xff3b30, 0xffc46b, ACID)[k]) for k in range(3)], 0.13 * s))
    pool(x, y - D * 0.9, 3.0 * s, ACID, 0.22)


def laundry(a, b, n, name='laundry'):
    """Money. On a washing line."""
    a, b = Vector(a), Vector(b)
    d = b - a
    pt = lambda k: a.lerp(b, k) + Vector((0, 0, -4 * k * (1 - k) * 0.35))
    out = [P(tube([pt(i / 5) for i in range(6)], 0.03, seg=3, steps=6, caps=False), 'plain', 0xf4f1ea)]
    yaw = math.atan2(d.y, d.x)
    for i in range(n):
        p = pt((i + 0.5) / n)
        w = d.length / n * 0.82
        note = [P(bx(w, 0.03, w * 0.56, 0, 0, -w * 0.58, bevel=0), 'plain', (0x6cf08a, 0x8dffa8)[i % 2])]
        note.append(P(cyl(w * 0.17, 0.05, (0, 0, -w * 0.3), (math.pi / 2, 0, 0), seg=8, bevel=0), 'plain', 0xf4fff0))
        for sx in (-1, 1):
            note.append(P(bx(w * 0.12, 0.05, w * 0.4, sx * w * 0.38, 0, -w * 0.5, bevel=0), 'plain', 0x2f9a58))
            note.append(P(bx(0.07, 0.09, 0.18, sx * w * 0.36, 0, -0.08, bevel=0), 'plain', 0xffc83d))
        place(note, 0, 0, 0, math.degrees(yaw))
        place(note, p.x, p.y, p.z)
        out += note
    m = moving(out, tuple(a), 'swing', axis=tuple(d.normalized()), amp=0.2, speed=1.9)
    m.name = name


def pole(x, y, h):
    add(P(cy(0.1, h, x, y, 0, seg=6), 'plain', WOOD))
    add(P(ball(0.15, (x, y, h), sub=1), 'plain', 0x7bd62a))


def fixer(x, y, yaw, s=1.0):
    """A snowman in a trench coat. He knows a guy. He is the guy."""
    o = [P(lathe([(0.78, 0), (0.7, 0.5), (0.52, 1.15), (0.46, 1.5), (0.2, 1.75)], 10, angle=180), 'plain', 0xf0c078)]
    o.append(P(cy(0.6, 0.14, 0, 0, 0.95, seg=10), 'plain', 0x9a5a34))
    o.append(P(uvball(0.4, (0, 0, 1.98), u=10, v=7), 'plain', 0xf4f8ff))
    o.append(P(cyl(0.72, 0.07, (0, 0, 2.24), (0.08, 0, 0), seg=12, bevel=0), 'plain', 0x6a5a8a))
    o.append(P(cyl(0.42, 0.42, (0, 0.02, 2.46), (0.08, 0, 0), r2=0.34, seg=10, bevel=0), 'plain', 0x6a5a8a))
    o.append(P(cyl(0.43, 0.1, (0, 0.02, 2.32), (0.08, 0, 0), seg=10, bevel=0), 'plain', 0x7bd62a))
    o.append(P(bx(0.66, 0.1, 0.17, 0, -0.38, 1.98, bevel=0), 'plain', 0x23242c))
    o.append(P(cyl(0.08, 0.5, (0, -0.55, 1.86), (math.pi / 2, 0, 0), r2=0.01, seg=5, bevel=0), 'plain', 0xff8a2a))
    for sx in (-1, 1):     # collar, and the coat held open to show the merchandise
        o.append(P(bx(0.3, 0.1, 0.4, sx * 0.25, -0.3, 1.5, rot=(0.2, sx * 0.5, 0), bevel=0), 'plain', 0xffd890))
    flap = bx(0.85, 0.06, 1.15, -0.78, -0.5, 0.35, bevel=0)
    o.append(P(flap, 'plain', 0xb04a6a))
    for k in range(6):
        o.append(P(cyl(0.12, 0.05, (-1.0 + 0.42 * (k % 2), -0.55, 0.6 + 0.32 * (k // 2)), (math.pi / 2, 0, 0), seg=7, bevel=0), 'plain', 0xffc83d))
    o.append(P(rod((0.45, -0.1, 1.3), (-0.45, -0.55, 1.3), 0.13, 5), 'plain', 0xf0c078))
    place(o, x, y, 0, yaw, s)
    m = moving(o, (x, y, 0), 'swing', axis=(0, 0, 1), amp=0.4, speed=0.9)
    m.name = 'fixer'


def bin_bags(x, y, n=4, seed=0):
    rng = random.Random(seed)
    for k in range(n):
        r = rng.uniform(0.4, 0.55)
        b = lathe([(r * 0.75, 0), (r, r * 0.5), (r * 0.8, r * 1.1), (r * 0.18, r * 1.5), (r * 0.32, r * 1.85), (0.001, r * 1.7)], 8, angle=180)
        rough_up(b, r * 0.12, 2.2, seed + k, 2)
        b.location = (x + (k % 2) * 0.85 + rng.uniform(-0.1, 0.1), y + (k // 2) * 0.75, 0)
        add(P(apply(b), 'plain', (0x4a4f70, 0x5a5488)[k % 2]))


def flat_top(w, d, x, y, z, color=0x8df02a):
    """Parapet with a painted cap; the roof inside is a snow field."""
    add(P(bx(w - 0.2, d - 0.2, 0.2, x, y, z - 0.1, bevel=0), 'stone', 0xb0b6c8), catch=True)
    for (ww, dd, px, py) in ((w + 0.3, 0.38, x, y - d / 2), (w + 0.3, 0.38, x, y + d / 2), (0.38, d + 0.3, x - w / 2, y), (0.38, d + 0.3, x + w / 2, y)):
        add(P(bx(ww, dd, 0.62, px, py, z - 0.12, bevel=0.05), 'brick', BRICK2, 1.6))
        add(P(bx(ww + 0.1, dd + 0.12, 0.13, px, py, z + 0.48, bevel=0), 'plain', color))


def pipes(x, y, z0, z1, n=3, color=0xff9a5a):
    for k in range(n):
        add(P(cy(0.11, z1 - z0, x + k * 0.34, y, z0, seg=6), 'plain', (color, STEEL, 0x7bd62a)[k % 3]))
        add(P(cy(0.17, 0.14, x + k * 0.34, y, z0 + (z1 - z0) * (0.3 + 0.2 * k), seg=6), 'plain', STEEL2))


def level1():
    W, D, H = 6.0, 4.8, 3.0
    ox, oy = -0.9, 1.8
    fy = oy - D / 2
    block(W, D, H, ox, oy, 0, 'brick', BRICK_, seed=3, wob=0.12, taper=-0.02, bottom=0x9098b8)
    top = roof(W, D, 1.9, ox, oy, H, 'x', SLATE, sag=0.16, over=0.65, seed=6, snow_frac=0.42, trim=0x8df02a, gable_mat='brick', gable_color=BRICK2)
    slot_door(ox - 1.5, fy - 0.05, 1.6, 2.4)
    blackout(1.4, 1.1, ox + 1.4, fy - 0.08, 1.6, seed=1)
    blackout(1.2, 1.0, ox + W / 2 + 0.08, oy, 1.6, 90, seed=2)
    fan(0.6, ox - W / 2 - 0.05, oy - 0.2, 1.9, yaw=-90, h=0.5)
    fan(0.55, ox + 2.3, oy + 1.3, H + 0.9, h=0.6, speed=7)
    neon_words([('NOTHING', 0.62)], ox + 1.0, fy - 0.45, H + 0.35, rx=16, scaffold=False)
    add(P(bx(1.2, 1.2, 0.8, ox + 0.2, oy, top - 0.6, bevel=0.05), 'plank', WOOD, 1.2))
    dish(ox + 0.2, oy, top + 0.15, 1.5, mast=0.7)
    # the hatch where the paper comes out
    hx = ox + 3.4
    add(P(bx(1.3, 1.1, 1.5, hx + 0.4, 0.4, 0, bevel=0.06), 'plain', 0xd6dcec))
    add(P(tube([(hx + 0.4, 0.2, 1.1), (hx + 0.4, -0.4, 1.15), (hx + 0.3, -0.9, 0.95)], 0.3, seg=8, steps=5, caps=False), 'plain', 0x7bd62a))
    add(P(cyl(0.29, 0.05, (hx + 0.3, -0.85, 0.96), (math.pi / 2 - 0.3, 0, 0), seg=8, bevel=0), 'plain', DKP))
    spit((hx + 0.3, -0.95, 0.95), (-0.15, -0.9, -0.7), 9, 1.7, 0.7, 0.4)
    confetti_heap(hx + 0.1, -1.95, 0.85, 0.45, 3)
    pole(-6.4, -3.0, 2.9)
    pole(-2.9, -3.0, 2.9)
    laundry((-6.4, -3.0, 2.8), (-2.9, -3.0, 2.8), 4)
    fixer(0.9, -3.3, -18, 0.95)
    bin_bags(4.9, 1.9, 3, 2)
    fringe((ox - W / 2, fy - 0.7, H - 0.25), (ox + W / 2, fy - 0.7, H - 0.25), 13, 4)
    drifts = heap([(ox - W / 2 - 0.2, oy + 1.2, 0.8, 1.4, 0.7, 0), (ox, oy + D / 2 + 0.3, 2.8, 0.9, 0.8, 0)], 1)
    return close('backroom_1', door=(ox - 1.5, fy - 2.2, 0), snow_tris=700, extra_snow=drifts, seed=1)


def level2():
    W, D, H = 7.0, 5.4, 4.5
    ox, oy = -2.6, 2.6
    fy = oy - D / 2
    block(W, D, H, ox, oy, 0, 'brick', BRICK_, seed=5, wob=0.1, taper=-0.02, bottom=0x9098b8)
    flat_top(W, D, ox, oy, H)
    slot_door(ox + 1.6, fy - 0.05)
    blackout(1.4, 1.2, ox - 1.6, fy - 0.06, 1.7, seed=1)
    fan(0.6, ox - 0.1, fy - 0.02, 3.55, yaw=0, h=0.45)
    fan(0.6, ox - 2.2, fy - 0.02, 3.55, yaw=0, h=0.45, speed=-7)
    pipes(ox + 2.95, fy - 0.15, 0, H, 1)
    dish(ox - 1.7, oy + 0.9, H + 0.1, 2.0, mast=1.2)
    fan(0.75, ox + 1.0, oy + 1.3, H + 0.1, speed=8)
    fan(0.75, ox + 2.4, oy - 0.1, H + 0.1, speed=-10)
    neon_words([('NOTHING', 0.85), ('TO SEE', 0.6)], ox + 0.5, fy + 0.1, H + 0.55, rx=14)
    # side shed
    ax, ay, aw, ad = 3.2, 3.2, 4.4, 4.2
    block(aw, ad, 2.6, ax, ay, 0, 'brick', BRICK2, seed=8, wob=0.08, bottom=0x9098b8)
    roof(aw, ad, 1.6, ax, ay, 2.6, 'x', SLATE, sag=0.14, over=0.55, seed=8, snow_frac=0.42, trim=0x8df02a, gable_mat='brick', gable_color=BRICK2, ends=(False, True))
    blackout(1.3, 1.0, ax + 0.4, ay - ad / 2 - 0.06, 1.5, seed=4)
    stovepipe(ax + 1.2, ay + 1.0, 3.2, h=1.4, color=STEEL)
    shredder(5.0, -1.2, 0.85)
    pole(-7.2, -3.6, 3.2)
    pole(-3.0, -3.6, 3.2)
    laundry((-7.2, -3.6, 3.1), (-3.0, -3.6, 3.1), 5)
    fixer(1.2, -3.9, -20, 1.05)
    bin_bags(6.4, 1.4, 4, 2)
    drifts = heap([(ox - W / 2 - 0.3, oy + 0.6, 0.9, 2.2, 0.8, 0), (ox, oy + D / 2 + 0.4, 3.2, 0.9, 0.8, 0), (4.0, 5.7, 2.2, 0.8, 0.7, 0)], 2)
    return close('backroom_2', door=(ox + 1.6, fy - 2.4, 0), snow_tris=1000, extra_snow=drifts, seed=2)


def level3():
    W, D, H = 8.0, 6.0, 5.6
    ox, oy = -3.05, 3.6
    fy = oy - D / 2
    block(W, D, H, ox, oy, 0, 'brick', BRICK_, seed=5, wob=0.1, taper=-0.025, bottom=0x9098b8)
    flat_top(W * 0.98, D * 0.98, ox, oy, H)
    # a second, crooked storey at the back: the part that is not on the plans
    ux, uy, uw, ud, uh = ox - 1.7, oy + 1.0, 4.0, 3.6, 2.3
    block(uw, ud, uh, ux, uy, H, 'brick', BRICK2, seed=9, wob=0.12, taper=0.05, lean=(-0.15, 0.0), bottom=0x9098b8)
    top = roof(uw + 0.2, ud + 0.2, 1.7, ux - 0.15, uy, H + uh, 'x', SLATE, sag=0.15, over=0.6, seed=6, snow_frac=0.4, trim=0x8df02a, gable_mat='brick', gable_color=BRICK2)
    blackout(1.3, 1.0, ux - 0.1, uy - ud / 2 - 0.1, H + 1.3, seed=7)
    dish(ux - 0.1, uy, top - 0.15, 2.5, mast=1.1)
    for k, (x, y, r, sp) in enumerate(((ox + 1.6, oy + 1.6, 0.85, 8), (ox + 3.0, oy - 0.5, 0.8, -11), (ox + 1.1, oy - 0.7, 0.62, 13))):
        fan(r, x, y, H + 0.1, speed=sp, name=f'fan_{k}')
    # front
    dx = ox + 2.2
    slot_door(dx, fy - 0.05, 2.1, 3.0)
    blackout(1.5, 1.3, ox - 0.4, fy - 0.06, 1.8, seed=1)
    blackout(1.5, 1.3, ox - 2.7, fy - 0.06, 1.8, seed=2)
    fan(0.62, ox - 0.4, fy - 0.02, 4.1, yaw=0, h=0.45, name='fan_3')
    fan(0.62, ox - 2.7, fy - 0.02, 4.1, yaw=0, h=0.45, speed=-7, name='fan_4')
    pipes(ox - 3.85, fy - 0.12, 0, H, 2)
    neon_words([('NOTHING', 1.12), ('TO SEE', 0.8)], ox + 0.7, fy + 0.1, H + 0.55, rx=14)
    # side shed
    ax, ay, aw, ad = 3.75, 4.0, 5.2, 5.0
    block(aw, ad, 3.1, ax, ay, 0, 'brick', BRICK2, seed=8, wob=0.08, bottom=0x9098b8)
    roof(aw, ad, 2.0, ax, ay, 3.1, 'x', SLATE, sag=0.15, over=0.55, seed=8, snow_frac=0.42, trim=0x8df02a, gable_mat='brick', gable_color=BRICK2, ends=(False, True))
    blackout(1.4, 1.1, ax + 0.7, ay - ad / 2 - 0.06, 1.7, seed=4)
    stovepipe(ax + 1.6, ay + 1.2, 3.9, h=1.5, color=STEEL)
    stovepipe(ax + 0.6, ay + 1.4, 4.0, h=1.2, color=0x7bd62a, lean=(-0.15, 0))
    shredder(5.4, -1.5, 1.08)
    pole(-7.5, -3.4, 3.4)
    pole(-3.2, -3.4, 3.4)
    laundry((-7.5, -3.4, 3.3), (-3.2, -3.4, 3.3), 5)
    fixer(1.0, -4.6, -20, 1.1)
    bin_bags(-6.9, -1.0, 4, 2)
    # a getaway sledge with the cases already on it
    with group() as g:
        for sx in (-0.45, 0.45):
            add(P(tube([(sx, 1.2, 0.12), (sx, -0.9, 0.12), (sx, -1.35, 0.3), (sx, -1.4, 0.62)], 0.07, seg=5, steps=8), 'plain', 0xd6243c))
        add(P(bx(1.2, 2.2, 0.12, 0, 0, 0.36, bevel=0), 'plain', 0xffc890))
        for k in range(3):
            add(P(bx(0.85, 0.36, 0.62, 0, -0.62 + k * 0.6, 0.48, bevel=0.05), 'plain', (0x8a5a3a, 0x6a5a8a, 0x8a5a3a)[k]))
            add(P(bx(0.3, 0.1, 0.1, 0, -0.62 + k * 0.6, 1.1, bevel=0), 'plain', 0xffc83d))
        add(P(bx(0.34, 0.24, 0.02, 0.62, -0.2, 0.5, rot=(0, 0.5, 0.3), bevel=0), 'plain', 0x6cf08a))
    g.place(-3.8, -5.8, 0, 62)
    pool(-3.0, -2.0, 5.0, ACID, 0.22)
    drifts = heap([(ox - W / 2 - 0.2, oy + 0.6, 0.6, 2.2, 0.8, 0), (ox, oy + D / 2 + 0.4, 3.2, 0.7, 0.8, 0), (4.0, 6.8, 2.4, 0.7, 0.7, 0)], 3)
    return close('backroom_3', door=(dx, fy - 2.6, 0), snow_tris=1100, extra_snow=drifts, seed=3)


tour('backroom', lambda L: (level1, level2, level3)[L - 1]())
