"""
The Lounge: where the elves go to forget the workshop. Plum walls, magenta roof, and a beer mug the size
of a bus stop on the ridge that tilts and slops foam down the shingles.
Level 1 a shack with a tankard; level 2 a half-timbered pub with a terrace; level 3 a disco on the roof of
the annex, a DJ booth nobody applied for, and a snowman who had to be carried out and wasn't.
Nodes: lounge_1/2/3.
"""
from bld2 import *

reset()
PLUM, PLUM2, MAG, BEAM, TRIM_ = 0xb45ad0, 0xd884e8, 0xff3f9a, 0xe8a562, 0xffe6c0
PINK, AMB = 0xff4fa0, 0xffa030
PARTY = (0xff4fa0, 0xffc46b, 0x5ad1ff, 0xb06bff, 0xffe9b0)
DOORC = 0x4fffd0


def mug(x, y, z, s=1.0, amp=0.13, rest=0.1, speed=0.9, seed=1, drops=5, land=2.6):
    """The giant mug. (x, y, z) = where it stands. R = 1.55, 3.4 tall, before scaling."""
    R, H = 1.55, 3.3
    out = []
    # the beer: self-lit, darker at the foot, with the vertical glass panels painted and pressed in
    n = 30
    prof = [(1.0, 0.3), (1.02, 0.9), (1.03, 1.6), (1.03, 2.3), (1.02, H - 0.1)]
    vs, fs = [], []
    for i in range(n):
        a = i / n * math.tau
        dent = 0.05 * (0.5 + 0.5 * math.cos(a * 6))
        for rr, zz in prof:
            d = dent if 0.5 < zz < 2.9 else 0
            vs.append((R * (rr - d) * math.cos(a), R * (rr - d) * math.sin(a), zz))
    m = len(prof)
    for i in range(n):
        for j in range(m - 1):
            a, b = i * m + j, ((i + 1) % n) * m + j
            fs.append((a, b, b + 1, a + 1))
    beer = raw(vs, fs, 'beer', angle=180)
    paint(beer, M('glow1'), 0xffa51e)
    lo, hi, rib = lin(0xd9560a), lin(0xffb52a), lin(0xffe08a)

    def tint(co, no, c):
        k = min(1, max(0, (co.z - 0.3) / (H - 0.6)))
        a = math.atan2(co.y, co.x)
        g = max(0, -math.cos(a * 6)) ** 2 * (0.35 + 0.4 * k)
        edge = 0.72 + 0.28 * abs(math.sin(a + 0.35))
        return tuple((lo[q] + (hi[q] - lo[q]) * k + (rib[q] - lo[q]) * g * 0.6) * edge for q in range(3))
    shade(beer, tint)
    out.append(beer)
    for a, w, z0, z1, c in ((-2.62, 0.13, 0.75, 2.75, 0xfff0c0), (-2.36, 0.05, 1.2, 2.75, 0xffe6a0)):   # glints (the mug is turned 200 degrees below)
        pts = [((R * 1.055) * math.cos(a + math.pi + d), (R * 1.055) * math.sin(a + math.pi + d), q) for q in (z0, z1) for d in (-w, w)]
        out.append(P(raw(pts, [(0, 1, 3, 2)], 'glint', angle=180), 'glow1', c))
    # thick glass foot and lip, fat handle
    glass = 0xffe9c4
    out.append(P(lathe([(R * 0.98, 0.0), (R * 1.12, 0.08), (R * 1.13, 0.26), (R * 1.03, 0.4)], 18, angle=60), 'plain', glass))
    out.append(P(torus(R * 1.04, 0.12, (0, 0, H - 0.05), seg=18, ring=4), 'plain', glass))
    out.append(P(tube([(R * 0.98, 0, 2.75), (R * 1.5, 0, 2.9), (R * 1.95, 0, 2.35), (R * 1.92, 0, 1.35), (R * 1.45, 0, 0.72), (R * 0.98, 0, 0.85)], 0.27, seg=7, steps=10), 'plain', glass))
    # the head
    rng = random.Random(seed)
    bl = [(0, 0, H + 0.25, 1.25, (1, 1, 0.62))]
    for k in range(9):
        a = k / 9 * math.tau + rng.uniform(-0.15, 0.15)
        bl.append((math.cos(a) * R * 0.86, math.sin(a) * R * 0.86, H + 0.14 + rng.uniform(-0.05, 0.12), rng.uniform(0.5, 0.68)))
    bl += [(0.3, -0.35, H + 0.95, 0.72), (-0.5, 0.3, H + 0.85, 0.66), (0.55, 0.5, H + 0.78, 0.55), (0.1, 0.0, H + 1.32, 0.42)]
    for a, L in ((-1.9, 1.3), (-1.2, 0.75), (-0.35, 1.0), (-2.7, 0.7)):    # runs down the glass, front and sides
        for q in range(5):
            t = q / 4
            bl.append((math.cos(a) * R * 1.08, math.sin(a) * R * 1.08, H - 0.1 - L * t, 0.3 - 0.06 * t + (0.07 if q == 4 else 0)))
    head = fused(bl, 0.14, 520, 5)
    out.append(P(head, 'plain', FOAM))
    place(out, 0, 0, 0, 200)          # handle to the left, a little to the front
    place(out, x, y, z, 0, s)
    m_ = moving(out, (x, y, z), 'swing', axis=(-0.45, 1.0, 0), amp=amp, rest=rest, speed=speed)
    m_.name = 'mug'
    # what does not stay in: blobs that leave the lip and run down the roof
    blob = P(ball(0.34 * s, (0, 0, 0), (1.15, 0.9, 0.8), sub=2), 'plain', FOAM)
    px, py, pz = x + 1.35 * s, y - 1.15 * s, z + (H + 0.1) * s
    place([blob], px, py, pz)
    d = moving(blob, (px, py, pz), 'slide', to=(0.9 * s, -2.6 * s, -land), period=2.3, count=2, pop=0.14, hop=1.1 * s, sway=0.12)
    d.name = 'slops'


def barrel_table(x, y, z, seed=0):
    barrel(0.52, 1.0, x, y, z, color=0xffc88a, hoop=0x9aa6ba)
    cur.catch.pop()
    pint(x - 0.18, y - 0.1, z + 1.0, 1.15)
    pint(x + 0.24, y + 0.12, z + 1.0, 1.0)
    rng = random.Random(seed)
    for k in range(2):
        a = rng.uniform(0, 6.28) if k else rng.uniform(3.5, 5.5)
        add(P(cy(0.27, 0.6, x + math.cos(a) * 1.0, y + math.sin(a) * 1.0, z, r2=0.31, seg=7), 'plain', (PINK, 0x35c8be)[k]))


def deck(x0, y0, x1, y1, z=0.3, color=0xffc890):
    ob = add(P(bx(x1 - x0, y1 - y0, z, (x0 + x1) / 2, (y0 + y1) / 2, 0, bevel=0.04), 'plank', color, 2.4))
    densify(ob, 1.1)
    add(P(bx(x1 - x0 + 0.16, 0.14, 0.2, (x0 + x1) / 2, y0, z - 0.12, bevel=0.02), 'plain', TRIM_))


def rail(pts, z, gaps=()):
    """Terrace rail: fat posts, one handrail."""
    out = []
    for i, (x, y) in enumerate(pts):
        out.append(bx(0.2, 0.2, 1.05, x, y, z, bevel=0.02))
        if i < len(pts) - 1 and i not in gaps:
            out.append(rod((x, y, z + 0.95), (*pts[i + 1], z + 0.95), 0.085, 5))
            out.append(rod((x, y, z + 0.5), (*pts[i + 1], z + 0.5), 0.05, 4))
    add(P(join(out, 'rail'), 'plain', BEAM), catch=True)


def post(x, y, z, h):
    add(P(cy(0.1, h, x, y, z, r2=0.08, seg=6), 'plain', BEAM))
    add(P(ball(0.17, (x, y, z + h), sub=1), 'plain', 0xffc83d))
    return (x, y, z + h - 0.1)


def keg(x, y, z, yaw=0.0, c=0xff9a5a):
    o = lathe([(0.3, 0), (0.42, 0.08), (0.4, 0.3), (0.44, 0.5), (0.4, 0.7), (0.42, 0.92), (0.3, 1.0), (0.001, 1.0)], 10, angle=40)
    o.rotation_euler = (math.pi / 2, 0, math.radians(yaw))
    o.location = (x, y, z + 0.43)
    add(P(apply(o), 'plain', c))


def bar_sign(s, size, x, y, z, rx=16, name='sign', bulbs_=True):
    out = sign(s, size, x, y, z, rx=rx, color=PINK, board=0x5a2f7a, border=0xffc83d, pad=0.26, register=False, res=1)
    add(out[1:])
    w, h = out[0]['w'] + 0.52, out[0]['h'] + 0.52
    m = moving(out[0], (x, y, z), 'flicker', rate=11, phase=1.3)
    m.name = name
    if bulbs_:
        it = []
        n = max(4, round(w / 0.42))
        for k in range(n + 1):
            u = -w / 2 + w * k / n
            for sg in (-1, 1):
                v = Matrix.Rotation(math.radians(-rx), 4, 'X') @ Vector((u, -0.12, sg * (h / 2 + 0.02)))
                it.append((x + v.x, y + v.y, z + v.z, (0xffc46b, PINK)[k % 2]))
        add(bulbs(it, 0.1))
    return m


def level1():
    W, D, H = 6.6, 5.2, 2.7
    ox, oy = -1.6, 1.8
    fy = oy - D / 2
    block(W, D, H, ox, oy, 0, 'plank', 0xe08aec, seed=3, taper=0.03, wob=0.1, uv=2.2)
    add(P(bx(W + 0.3, D + 0.3, 0.35, ox, oy, -0.05, bevel=0.06), 'stone', 0xc8ced8))
    top = roof(W, D, 2.3, ox, oy, H, 'x', MAG, sag=0.17, over=0.75, seed=4, snow_frac=0.38, trim=TRIM_, gable_mat='plank', gable_color=0xffc890)
    # patches nobody painted
    for x, y, a in ((ox + 1.9, fy + 0.5, 8), (ox - 2.4, fy + 0.35, -11)):
        o = bx(1.1, 0.9, 0.08, 0, 0, 0, bevel=0.01)
        o.rotation_euler = (0.62, 0, math.radians(a))
        o.location = (x, y, H + 0.72)
        add(P(apply(o), 'plank', 0xffd9a0, 1.2))
    dx = ox - 1.7
    door(1.5, 2.3, dx, fy - 0.08, 0.25, color=DOORC, glow=AMB)
    window(1.7, 1.2, ox + 1.2, fy - 0.08, 1.6, color=AMB, frame=TRIM_, bars=(3, 2), shutters=DOORC)
    window(1.1, 1.1, ox + W / 2 + 0.1, oy, 1.6, 90, color=PINK, frame=TRIM_)
    window(1.1, 1.1, ox - W / 2 - 0.1, oy, 1.6, -90, color=AMB, frame=TRIM_)
    bar_sign('BAR', 0.62, dx + 0.1, fy - 0.95, H + 0.42, bulbs_=False)
    chimney(0.95, 2.3, ox - 2.3, oy + 1.2, H + 0.6, lean=(-0.12, 0.05), seed=2, color=0xffb09a, mat_name='stone', smoke_size=0.5)
    # the tankard: on a pallet, because the roof said no
    mx, my = ox + 1.3, oy
    add(P(bx(2.2, 1.7, 0.7, mx, my, top - 0.75, bevel=0.06), 'plank', 0xffc890, 1.4))
    mug(mx, my, top - 0.05, 0.72, amp=0.14, rest=0.1, drops=4, land=3.0)
    deck(1.9, -5.6, 6.6, -0.4)
    z = 0.3
    barrel_table(3.2, -2.1, z, 1)
    barrel_table(5.0, -4.2, z, 2)
    heater(5.6, -1.6, z)
    a = post(2.0, -5.5, z, 3.0)
    b = post(6.5, -5.5, z, 3.0)
    c = post(6.5, -0.6, z, 3.0)
    e = (ox + W / 2 + 0.4, fy - 0.6, H + 0.1)
    garland(e, a, 8, PARTY, 0.5)
    garland(a, b, 9, PARTY, 0.5)
    garland(b, c, 9, PARTY, 0.5)
    garland((ox - W / 2 - 0.4, fy - 0.72, H - 0.05), e, 12, PARTY, 0.3)
    fringe((ox - W / 2, fy - 0.78, H - 0.25), (ox + W / 2, fy - 0.78, H - 0.25), 15, 3)
    pool(4.2, -3.2, 4.2, PINK, 0.3)
    keg(2.6, 1.2, 0, 90)
    keg(2.6, 2.1, 0, 90)
    keg(2.6, 1.65, 0.72, 90)
    snowman_out(-3.6, -4.2, 0, 60, 0.85)
    drifts = heap([(-5.4, 2.4, 1.0, 1.9, 0.6, 0), (-1.4, 4.7, 2.8, 0.9, 0.7, 0), (2.4, 3.6, 1.2, 0.9, 0.5, 0)], 1)
    return close('lounge_1', door=(dx, fy - 2.0, 0), snow_tris=700, extra_snow=drifts, seed=1)


def pub(W, D, H1, H2, ox, oy, rise, seed, sag=0.08):
    """Ground floor in plum, an upper floor that leans out over it in timber, a magenta roof."""
    fy = oy - D / 2
    j = 0.4                       # how far the upper floor leans out
    block(W, D, H1 + 0.1, ox, oy, 0, 'plaster', PLUM, seed=seed, bottom=0x8a48b0)
    add(P(bx(W + 0.3, D + 0.3, 0.5, ox, oy, -0.05, bevel=0.08), 'stone', 0xd0c8dc))
    block(W + j * 2, D + j * 2, H2, ox, oy, H1, 'plaster', PLUM2, seed=seed + 1, wob=0.04)
    add(P(bx(W + j * 2 + 0.16, D + j * 2 + 0.16, 0.26, ox, oy, H1 - 0.12, bevel=0.05), 'plain', BEAM))
    uw, ud = W + j * 2, D + j * 2
    uf = oy - ud / 2
    timber(uw, H2 - 0.22, ox, uf - 0.02, H1, 0, posts=6, braces=(1, -5), color=BEAM)
    timber(ud, H2 - 0.22, ox + uw / 2 + 0.02, oy, H1, 90, posts=3, color=BEAM)
    timber(ud, H2 - 0.22, ox - uw / 2 - 0.02, oy, H1, -90, posts=3, color=BEAM)
    top = roof(uw, ud, rise, ox, oy, H1 + H2, 'x', MAG, sag=sag, over=0.75, seed=seed, snow_frac=0.34, trim=TRIM_, gable_mat='plaster', gable_color=PLUM2)
    return fy, uf, top


def porch(w, d, h, rise, x, y, seed, text_, size):
    """The gabled porch with the door and the sign. y = its front wall."""
    cy_ = y + d / 2
    block(w, d, h, x, cy_, 0, 'plaster', 0xd070e8, seed=seed)
    roof(w, d + 1.0, rise, x, cy_ + 0.3, h, 'y', MAG, sag=0.03, over=0.6, seed=seed, snow_frac=0.4, trim=TRIM_, gable_mat='plaster', gable_color=0xffb0e0, ends=(True, False), nu=5)
    door(1.8, 2.6, x, y - 0.08, 0.3, color=DOORC, glow=AMB, double=True)
    bar_sign(text_, size, x, y - 0.75, h + 0.75, rx=20)


def level2():
    W, D, H1, H2 = 7.4, 5.4, 2.9, 1.9
    ox, oy = -2.9, 3.1
    fy, uf, top = pub(W, D, H1, H2, ox, oy, 2.7, 5)
    px = ox - 1.7
    porch(3.3, 1.9, 3.0, 2.0, px, fy - 1.7, 8, 'BAR', 0.85)
    for k, x in enumerate((ox + 1.2, ox + 2.9)):
        window(1.3, 1.5, x, fy - 0.06, 1.75, color=AMB, frame=TRIM_, bars=(2, 3), arch=True)
    for k, x in enumerate((ox + 0.6, ox + 2.1, ox + 3.5)):
        window(0.95, 1.05, x, uf - 0.08, H1 + 1.0, color=(PINK, AMB, WARM)[k], frame=TRIM_, sill=False)
    for sg in (-1, 1):
        window(1.2, 1.4, ox + sg * (W / 2 + 0.06), oy - 0.3, 1.75, 90 * sg, color=AMB if sg > 0 else PINK, frame=TRIM_)
        porthole(0.5, ox + sg * (W / 2 + 0.72), oy, H1 + H2 + 1.0, 90 * sg, color=PINK, frame=TRIM_)
    chimney(1.05, 3.0, ox - 2.9, oy + 1.4, H1 + H2 + 0.5, lean=(-0.1, 0.04), seed=2, color=0xffb09a, mat_name='stone')
    mx = ox + 1.0
    add(P(bx(2.9, 2.2, 0.8, mx, oy, top - 0.8, bevel=0.06), 'plank', 0xffc890, 1.6))
    mug(mx, oy, top, 0.92, amp=0.13, rest=0.1, drops=5, land=3.4)
    # terrace
    x0, y0, x1, y1, z = -0.4, -6.4, 7.3, fy - 0.1, 0.3
    deck(x0, y0, x1, y1, z)
    rail([(x0, y0), (2.0, y0), (4.7, y0), (x1, y0), (x1, -3.6), (x1, -0.8)], z, gaps=(0,))
    a, b, c, d = post(x0, y0, z, 3.4), post(3.4, y0, z, 3.2), post(x1, y0, z, 3.4), post(x1, fy - 0.3, z, 3.4)
    e1, e2 = (ox + 0.6, uf - 0.75, H1 + H2 - 0.1), (ox + W / 2 + 0.9, uf - 0.75, H1 + H2 - 0.1)
    for p, q, n in ((a, e1, 9), (b, e2, 10), (d, e2, 6), (a, b, 7), (b, c, 7), (c, d, 11)):
        garland(p, q, n, PARTY, 0.55)
    garland((ox - W / 2 - 0.8, uf - 0.75, H1 + H2 - 0.1), e2, 16, PARTY, 0.25)
    for k, (x, y) in enumerate(((1.2, -2.0), (4.3, -1.7), (2.2, -4.6), (5.6, -4.4))):
        barrel_table(x, y, z, k + 3)
    heater(3.0, -3.0, z)
    heater(6.5, -2.3, z)
    pool(3.4, -3.5, 5.5, PINK, 0.32)
    sign('HAPPY HOUR 9-5', 0.42, 3.4, y0 - 0.1, z + 0.75, rx=14, color=0xffd23a, board=0x5a2f7a, border=TRIM_, pad=0.16, res=1)
    barrel(0.5, 1.05, 2.0, 1.3, 0, color=0xffc88a)
    for k in range(3):
        keg(2.35 + (k % 2) * 0.9, 3.0, 0, 0)
    keg(2.8, 3.0, 0.74, 0)
    snowman_out(-4.9, -4.9, 0, 50, 0.95)
    fringe((ox - W / 2, uf - 0.78, H1 + H2 - 0.28), (ox + W / 2 + 0.4, uf - 0.78, H1 + H2 - 0.28), 18, 7)
    drifts = heap([(-6.9, 3.2, 0.9, 2.2, 0.7, 0), (-2.6, 6.2, 3.4, 1.0, 0.8, 0), (1.6, 4.6, 1.0, 1.6, 0.6, 0), (-6.4, -0.4, 1.0, 0.9, 0.3, 0)], 2)
    return close('lounge_2', door=(px, fy - 3.6, 0), snow_tris=1000, extra_snow=drifts, seed=2)


def tiles(x0, y0, nx, ny, s, z):
    """The dance floor: two sets of tiles that take turns."""
    cols = (0xff2f8a, 0x2fd0ff, 0xffc21e, 0x9a4bff)
    sets = [[], []]
    for i in range(nx):
        for j in range(ny):
            q = bx(s * 0.9, s * 0.9, 0.08, x0 + (i + 0.5) * s, y0 + (j + 0.5) * s, z, bevel=0)
            sets[(i + j) % 2].append(P(q, 'glow1', cols[(i * 3 + j * 2 + (i * j) % 3) % 4]))
    for k in (0, 1):
        m = moving(sets[k], (x0, y0, z), 'blink', period=1.1, duty=0.62, phase=0.5 * k)
        m.name = f'floor_{k}'


def disco(x, y, z, r=0.85):
    b = uvball(r, u=14, v=9)
    smooth(b, 1)
    paint(b, M('glow1'), 0xffffff)
    rng = random.Random(5)
    pal = [lin(c) for c in (0xffffff, 0xff7ac0, 0x7ae0ff, 0x6a5a9a, 0x8a80c0, 0xffe08a, 0x5a4a8a, 0xc0b0ff)]
    lay = b.data.color_attributes['Col'].data
    for p in b.data.polygons:
        c = rng.choice(pal)
        for li in p.loop_indices:
            lay[li].color = (*c, 1)
    place([b], x, y, z)
    m = moving(b, (x, y, z), 'spin', axis=(0, 0, 1), speed=1.3)
    m.name = 'disco'


def speaker(x, y, z, yaw, phase):
    with group() as g:
        add(P(bx(1.05, 0.8, 2.0, 0, 0, 0, bevel=0.06), 'plain', 0x6a3f9a), catch=True)
        cones = []
        for zz, r in ((0.62, 0.4), (1.45, 0.27)):
            add(P(cyl(r * 1.12, 0.06, (0, -0.42, zz), (math.pi / 2, 0, 0), seg=12, bevel=0), 'plain', 0xffc83d))
            cones.append(P(cyl(r, 0.14, (0, -0.44, zz), (math.pi / 2, 0, 0), r2=r * 0.4, seg=12, bevel=0), 'plain', 0xf4f1ea))
        moving(cones, (0, -0.4, 1.0), 'pulse', amp=0.07, speed=11.4, phase=phase).name = 'speaker'
    g.place(x, y, z, yaw)


def level3():
    W, D, H1, H2 = 7.2, 5.8, 3.0, 2.1
    ox, oy = -3.4, 3.4
    fy, uf, top = pub(W, D, H1, H2, ox, oy, 3.0, 11, 0.09)
    px = ox - 1.6
    porch(3.5, 2.0, 3.2, 2.2, px, fy - 1.8, 9, 'BAR', 1.0)
    window(1.5, 1.6, ox + 2.0, fy - 0.06, 1.8, color=AMB, frame=TRIM_, bars=(3, 3), arch=True)
    for k, x in enumerate((ox + 0.7, ox + 2.2, ox + 3.55)):
        window(0.95, 1.15, x, uf - 0.08, H1 + 1.08, color=(PINK, AMB, WARM)[k], frame=TRIM_, sill=False)
    for sg in (-1, 1):
        if sg < 0:
            window(1.2, 1.5, ox - W / 2 - 0.06, oy - 0.3, 1.8, -90, color=PINK, frame=TRIM_)
        porthole(0.55, ox + sg * (W / 2 + 0.72), oy, H1 + H2 + 1.1, 90 * sg, color=PINK, frame=TRIM_)
    chimney(1.1, 3.2, ox - 2.8, oy + 1.5, H1 + H2 + 0.6, lean=(-0.1, 0.04), seed=2, color=0xffb09a, mat_name='stone')
    # the mug, on a stage of its own
    mx = ox + 0.9
    add(P(bx(3.3, 2.6, 0.9, mx, oy, top - 0.85, bevel=0.08), 'plank', 0xffc890, 1.8))
    it = [(mx - 1.6 + 3.2 * k / 7, oy - 1.36, top - 0.2, PARTY[k % 5]) for k in range(8)]
    add(bulbs(it, 0.13))
    mug(mx, oy, top + 0.05, 1.08, amp=0.13, rest=0.1, drops=6, land=3.8)

    # the annex: a dance floor on its roof
    ax, ay, aw, ad, ah = 3.95, 3.5, 7.2, 6.0, 3.3
    af = ay - ad / 2
    block(aw, ad, ah, ax, ay, 0, 'plaster', 0x9a5ae0, seed=21, bottom=0x7040a8)
    add(P(bx(aw + 0.3, ad + 0.3, 0.45, ax, ay, -0.05, bevel=0.08), 'stone', 0xd0c8dc))
    for (w, d, x, y) in ((aw + 0.4, 0.36, ax, af), (aw + 0.4, 0.36, ax, ay + ad / 2), (0.36, ad + 0.3, ax + aw / 2, ay), (0.36, ad + 0.3, ax - aw / 2, ay)):
        add(P(bx(w, d, 0.75, x, y, ah - 0.1, bevel=0.06), 'plain', TRIM_), catch=y > ay or w < 1)
    tiles(1.05, 0.95, 5, 4, 1.16, ah + 0.02)
    for k, x in enumerate((ax - 2.2, ax, ax + 2.2)):
        window(1.5, 1.6, x, af - 0.06, 1.75, color=(PINK, VIOLET, PINK)[k], frame=TRIM_, bars=(2, 2), arch=True, color2=0xb03bff)
    n = 13
    add(bulbs([(ax - aw / 2 + aw * k / (n - 1), af - 0.24, ah + 0.3, (0xffc46b, PINK)[k % 2]) for k in range(n)], 0.14))
    # arch, ball, booth, speakers
    A, Bp = (1.0, 4.6), (7.0, 4.6)
    arch = []
    for off in (0.0,):
        arch.append(tube([(A[0], A[1] + off, ah), (A[0] + 0.25, A[1] + off, ah + 2.8), (ax, A[1] + off, ah + 4.2), (Bp[0] - 0.25, A[1] + off, ah + 2.8), (Bp[0], A[1] + off, ah)], 0.14, seg=5, steps=10))
    add(P(join(arch), 'plain', 0xffc83d))
    garl = []
    for k in range(13):
        t = k / 12
        a = math.pi * t
        garl.append((ax - 3.0 * math.cos(a), 4.3, ah + 0.6 + 3.55 * math.sin(a) ** 0.75, PARTY[k % 5]))
    add(bulbs(garl, 0.16))
    add(P(rod((ax, 4.6, ah + 4.15), (ax, 4.6, ah + 3.5), 0.04, 4), 'plain', 0xf4f1ea))
    disco(ax, 4.6, ah + 2.75, 0.95)
    add(P(bx(2.2, 0.7, 1.1, ax, 5.75, ah, bevel=0.06), 'plain', 0xff3f9a), catch=True)
    add(P(bx(1.9, 0.06, 0.16, ax, 5.38, ah + 0.7, bevel=0), 'glow3', 0x3df2ff))
    speaker(ax - 2.2, 5.75, ah, 14, 0.0)
    speaker(ax + 2.2, 5.75, ah, -14, 1.6)
    d2 = moving(elf(5.6, 2.2, ah + 0.1, -20, 1.1, 0xffa0d0, 0xffd84d), (5.6, 2.2, ah), 'swing', axis=(-0.2, 1, 0), amp=0.26, speed=5.7, phase=2.6)
    d2.name = 'dancer_b'
    d1 = moving(elf(2.7, 2.6, ah + 0.1, 25, 1.1, 0x8affb4, 0xff4a4a), (2.7, 2.6, ah), 'swing', axis=(0.2, 1, 0), amp=0.3, speed=5.7, phase=1.0)
    d1.name = 'dancer'

    # terrace
    x0, y0, x1, y1, z = -1.0, -7.0, 7.5, af - 0.1, 0.3
    deck(x0, y0, x1, y1, z)
    rail([(x0, y0), (1.4, y0), (4.6, y0), (x1, y0), (x1, -4.2), (x1, -1.4)], z, gaps=(0,))
    a, b, c, d = post(x0, y0, z, 3.6), post(3.2, y0, z, 3.4), post(x1, y0, z, 3.6), post(x1, -0.4, z, 3.8)
    e1, e2, e3 = (ox + 0.6, uf - 0.75, H1 + H2 - 0.1), (ax - 1.6, af - 0.25, ah + 0.6), (ax + 1.8, af - 0.25, ah + 0.6)
    for p, q, n in ((a, e1, 9), (b, e2, 9), (c, e3, 9), (a, b, 7), (b, c, 7), (c, d, 9)):
        garland(p, q, n, PARTY, 0.6)
    garland((ox - W / 2 - 0.8, uf - 0.75, H1 + H2 - 0.1), (ox + W / 2 + 0.6, uf - 0.75, H1 + H2 - 0.1), 15, PARTY, 0.25)
    for k, (x, y) in enumerate(((0.6, -1.6), (3.6, -1.7), (6.2, -3.1), (4.6, -5.3))):
        barrel_table(x, y, z, k + 3)
    heater(2.1, -3.2, z)
    heater(6.6, -5.9, z)
    barrel(0.62, 1.15, 0.6, -5.2, z, color=0xffc88a, hoop=0x9aa6ba)
    cur.catch.pop()
    legs_up(0.6, -5.2, z + 1.15, 1.0, 20)
    snowman_out(-4.6, -5.4, 0, 55, 1.0)
    pool(3.4, -3.8, 6.0, PINK, 0.34)
    pool(7.0, 1.0, 4.0, 0x9a4bff, 0.3)
    sign('HAPPY HOUR 9-5', 0.44, 4.4, y0 - 0.12, z + 0.8, rx=14, color=0xffd23a, board=0x5a2f7a, border=TRIM_, pad=0.16, res=1)
    for k in range(2):
        keg(-1.6 + k * 0.9, -0.9, 0, 0)
    fringe((ox - W / 2, uf - 0.8, H1 + H2 - 0.28), (ox + W / 2 + 0.3, uf - 0.8, H1 + H2 - 0.28), 18, 7)
    drifts = heap([(-7.0, 3.4, 0.75, 2.4, 0.8, 0), (-3.4, 6.7, 3.4, 0.9, 0.8, 0), (4.4, 6.8, 2.8, 0.8, 0.7, 0), (-7.0, -0.3, 0.9, 0.9, 0.3, 0)], 3)
    return close('lounge_3', door=(px, fy - 3.7, 0), snow_tris=1000, extra_snow=drifts, seed=3)


tour('lounge', lambda L: (level1, level2, level3)[L - 1]())
