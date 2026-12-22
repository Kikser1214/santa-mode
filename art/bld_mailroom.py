"""
The Mailroom: the post office that never catches up. Sky-blue walls, a deep blue roof with
airmail stripes, a fat red pillar box, and letters: a crate of them, then a heap on the roof, then
a mountain that has buried half the building. Pneumatic tubes carry envelopes between the tower,
the mountain and the pillar box.
Nodes: mailroom_1/2/3 with envelopes riding the tubes (slide), the stamp wheel (spin), flags.
"""
from bld2 import *
from bld2 import heap as drift

reset()
BLUE, NAVY, CREAMP, POST, PAPER = 0x58a8ff, 0x4a7cf0, 0xfff6e4, 0xf03a34, 0xfbf6ea
PAPERS = (0xfff2d8, 0xffc05a, 0xff8aa8, 0x7accff, 0xffffff, 0xffa060, 0xa8f0a0)


def letter(s=1.0, c=PAPER, seal=True):
    out = [P(bx(0.74 * s, 0.5 * s, 0.07 * s, 0, 0, 0, bevel=0), 'plain', c)]
    if seal:
        out.append(P(bx(0.16 * s, 0.16 * s, 0.03 * s, 0, 0, 0.06 * s, bevel=0), 'plain', POST))
    return out


def heap(x, y, z, r, h, n, seed=0, sx=1.0, sy=1.0):
    """A mound of letters: a lumpy cream core with envelopes lying all over it."""
    rng = random.Random(seed)
    prof = [(r, -0.05), (r * 0.8, h * 0.28), (r * 0.52, h * 0.66), (r * 0.24, h * 0.92), (0.001, h)]
    core = lathe(prof, 10, angle=180)
    rough_up(core, r * 0.07, 1.2, seed, 2)
    core.scale = (sx, sy, 1)
    core.location = (x, y, z)
    add(P(apply(core), 'plain', 0xffc8a0, top=0xffdcc0, bottom=0xf09868))
    out = []
    for i in range(n):
        k = rng.random() ** 0.7
        a = rng.random() * math.tau
        # radius and height on the profile at fraction k (0 = foot, 1 = top)
        f = k * (len(prof) - 1)
        j = min(len(prof) - 2, int(f))
        t = f - j
        rr = prof[j][0] + (prof[j + 1][0] - prof[j][0]) * t
        zz = prof[j][1] + (prof[j + 1][1] - prof[j][1]) * t
        e = letter(rng.uniform(1.0, 1.6), PAPERS[i % len(PAPERS)], seal=(i % 2 == 0))
        for o in e:
            o.rotation_euler = (rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5) - 0.5, rng.random() * 6)
        place(e, x + rr * math.cos(a) * sx * 1.03, y + rr * math.sin(a) * sy * 1.03, z + zz + 0.08)
        out += e
    add(join(out, 'letters'))


def erupt(x, y, z, s=1.0, to=(1.2, -2.6, -1.4), count=7, name='erupt'):
    """The heap is still growing. Fresh post jumps out of the top."""
    e = P(bx(0.8 * s, 0.55 * s, 0.08, 0, 0, 0, bevel=0), 'plain', 0xffffff)
    f = P(bx(0.2 * s, 0.2 * s, 0.11, 0, 0, -0.015, bevel=0), 'plain', POST)
    for o in (e, f):
        o.rotation_euler = (0.5, 0.3, 0.4)
        apply(o)
    place([e, f], x, y, z)
    m = moving([e, f], (x, y, z), 'slide', to=to, period=3.4, count=count, pop=0.1, hop=1.8 * s, turn=5.0, sway=0.5, tints=[float(c) for c in PAPERS[:5]])
    m.name = name


def pillar_box(x, y, s=1.0, name='box_flag'):
    """The fat red pillar box with its little flag."""
    b = lathe([(0.62, 0), (0.66, 0.1), (0.58, 0.2), (0.58, 1.75), (0.68, 1.85), (0.66, 1.95), (0.36, 2.25), (0.001, 2.32)], 12, angle=50)
    slot = bx(0.62, 0.1, 0.1, 0, -0.56, 1.45, bevel=0)
    plate = bx(0.5, 0.06, 0.36, 0, -0.58, 0.9, bevel=0)
    grp = [P(b, 'plain', POST, top=0xff5048, bottom=0xb82420), P(slot, 'plain', 0x2b2d38), P(plate, 'plain', CREAMP), P(cy(0.7, 0.14, 0, 0, 0, seg=12), 'plain', 0x2b2d38)]
    place(grp, x, y, 0, scale=s)
    add(grp)
    cur.catch.append(grp[0])
    fl = [bx(0.07, 0.07, 0.75, 0, 0, 0, bevel=0), bx(0.45, 0.05, 0.3, 0.22, 0, 0.45, bevel=0)]
    f = P(join(fl, 'flag'), 'plain', 0xffb42a)
    place([f], x + 0.62 * s, y, 1.3 * s, scale=s)
    moving(f, (x + 0.62 * s, y, 1.3 * s), 'swing', axis=(0, 1, 0), amp=0.5, speed=1.7, rest=-0.5).name = name


def tube_run(a, b, n=3, period=5.0, name='tube', r=0.42, color=0xbfe6ff):
    """A pneumatic tube you can see into: two rails and a run of hoops, envelopes shooting through."""
    a, b = Vector(a), Vector(b)
    d = b - a
    side = Vector((-d.y, d.x, 0))
    side = (side.normalized() if side.length > 1e-4 else Vector((1, 0, 0))) * r
    up = d.cross(side).normalized() * r
    rails = [rod(a + side, b + side, 0.045, 4), rod(a - side, b - side, 0.045, 4), rod(a - up, b - up, 0.045, 4)]
    add(P(join(rails, 'rails'), 'plain', color))
    hoops = []
    m = max(2, int(d.length / 1.5))
    for i in range(m + 1):
        h = torus(r, 0.085, (0, 0, 0), seg=8, ring=3)
        h.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
        h.location = a + d * (i / m)
        hoops.append(h)
    add(P(join(hoops, 'hoops'), 'plain', POST if name.endswith('a') else 0xffb42a))
    e = join(letter(0.9), 'env')
    e.rotation_euler = d.to_track_quat('X', 'Z').to_euler()
    e.location = a
    apply(e)
    mv = moving(e, tuple(a), 'slide', to=tuple(d), period=period, count=n, pop=0.08)
    mv.name = name
    # stubby posts under long runs
    for k in (0.33, 0.66):
        p = a + d * k
        if p.z > 2.5 and d.length > 5:
            add(P(rod(p - up, (p.x, p.y, 0), 0.07, 4), 'plain', CREAMP))


def build(L):
    i = L - 1
    W, D, H, R = (5.4, 7.6, 9.6)[i], (4.6, 5.6, 6.4)[i], (2.9, 3.4, 3.8)[i], (2.3, 2.8, 3.2)[i]
    ox, oy = (-0.8, -1.2, -0.9)[i], (1.2, 1.8, 2.2)[i]
    fy = oy - D / 2
    m = hall(W, D, H, R, ox, oy, axis='x', wall='plain', wall_color=BLUE, roof_color=NAVY, gable_mat='plain', gable_color=CREAMP, sag=0.08, seed=L + 20, over=0.65, trim=POST, snow_frac=0.34)
    ridge = m['ridge']
    # airmail stripes along the front eave
    n = int(W / 0.5)
    for k in range(n):
        c = (POST, CREAMP, NAVY, CREAMP)[k % 4]
        add(P(bx(W / n, 0.1, 0.26, ox - W / 2 + (k + 0.5) * W / n, fy - 0.74, H - 0.32, bevel=0), 'plain', c))
    dx = ox - W / 2 + 1.5
    door(1.7, 2.6, dx, fy - 0.04, 0.3, color=POST, frame=CREAMP)
    # the counter window with its awning, more windows as it grows
    wx = dx + 2.6
    window(1.7, 1.3, wx, fy - 0.04, 1.8, frame=CREAMP, bars=(3, 1))
    aw = sweep([(-0.55, 0.0), (0.0, 0.32), (0.4, 0.5)], 2.1, 'x', 0, 0.08, 2, wx, fy - 0.5, 2.62)
    P(facet(aw), 'plain', POST)
    for p_ in aw.data.polygons:
        c = lin(POST) if int((p_.center.x - wx + 10) / 0.525) % 2 else lin(CREAMP)
        for li in p_.loop_indices:
            aw.data.color_attributes['Col'].data[li].color = (*c, 1)
    add(aw, catch=True)
    for k in range(L - 1):
        window(1.2, 1.4, wx + 2.3 + k * 2.1, fy - 0.04, 1.85, frame=CREAMP, shutters=POST)
    window(1.1, 1.2, ox + W / 2 + 0.04, oy, 1.85, 90, frame=CREAMP)
    window(1.1, 1.2, ox - W / 2 - 0.04, oy + 0.3, 1.85, -90, frame=CREAMP)
    sign('POST', (0.6, 0.7, 0.8)[i], dx + 0.4, fy - 0.78, H + 0.62, rx=18, color=0xffb43a, board=0x24408a, border=POST, res=1)
    chimney(1.0, 2.4, ox - (W / 2 - 1.1 if L == 1 else 1.5), oy + 1.0, H + 0.7, lean=(-0.1, 0.04), seed=3, color=0xffb0a0)
    garland((ox - W / 2 - 0.4, fy - 0.8, H - 0.1), (ox + W / 2 + 0.4, fy - 0.8, H - 0.1), 9 + 3 * L, XMAS, 0.3)
    # the pillar box out front
    bxx, byy = ox + W / 2 + (1.6, 1.4, 1.2)[i], fy - (1.6, 2.4, 3.0)[i]
    pillar_box(bxx, byy, (1.15, 1.3, 1.45)[i])
    sack(0.45, dx - 1.5, fy - 0.9, color=0xe8d8b8, seed=1)
    sack(0.38, dx - 1.3, fy - 1.6, color=0xd8c8a0, seed=2)

    if L == 1:
        crate(1.2, wx + 0.2, fy - 1.3, 0, 8, color=0xf0c080)
        heap(wx + 0.2, fy - 1.3, 1.15, 0.75, 0.55, 12, 1)
        legs_up(wx + 0.2, fy - 1.3, 1.6, 1.1)
        erupt(ox + 1.2, fy + 0.9, H + 1.5, 0.8, (-1.6, -2.4, -2.0), 4)
        tube_run((ox + 1.2, fy + 0.6, H + 1.1), (bxx, byy, 2.75), n=2, period=4.0, name='tube_a')
        add(P(bx(1.0, 1.0, 0.9, ox + 1.2, fy + 0.9, H + 0.5, bevel=0.05), 'plain', CREAMP), catch=True)
    else:
        # the tower
        tr, th_ = (1.4, 1.7)[i - 1], (6.6, 8.6)[i - 1]
        tx, ty = ox - W / 2 + 0.4, oy + D / 2 - 1.0
        tower(tr, th_, tx, ty, 0, hat_h=(2.4, 3.0)[i - 1], wall='plain', wall_color=BLUE, roof_color=NAVY, tip=(-0.3, -0.25), band=POST)
        porthole(0.6, tx, ty - tr * 1.05 - 0.02, th_ - 1.3, 0, frame=CREAMP)
        window(0.8, 1.1, tx, ty - tr * 1.04 - 0.02, th_ - 3.4, arch=True, frame=CREAMP)
        flag(tx - 0.3, ty - 0.25, th_ + (2.3, 2.9)[i - 1], h=1.5, w=1.2, color=POST, name='flag_a')
        # the heap on the roof, and what has slid off it
        hr, hh = (1.9, 3.1)[i - 1], (1.7, 3.4)[i - 1]
        hx, hy = ox + W / 2 - (2.2, 2.4)[i - 1], oy - (0.4, 0.2)[i - 1]
        heap(hx, hy, H + R * 0.42, hr, hh, (40, 70)[i - 1], L, sx=1.15, sy=1.0)
        legs_up(hx - hr * 0.55, hy - hr * 0.55, H + R * 0.42 + hh * 0.62, (1.25, 1.6)[i - 1])
        erupt(hx, hy, H + R * 0.42 + hh, 1.0 + 0.2 * i, (-1.5, -3.4, -2.2), 6 + i)
        tube_run((tx + 0.4, ty - 0.6, th_ - 0.6), (hx - 0.3, hy + 0.2, H + R * 0.42 + hh + 0.5), n=3, period=4.5, name='tube_a')
        tube_run((hx + 0.6, hy - 1.0, H + R * 0.42 + hh * 0.6), (bxx, byy, 2.4 * (1.3, 1.45)[i - 1]), n=3, period=5.0, name='tube_b')
        crate(1.1, wx + 3.0 + (L - 2) * 2.4, fy - 1.5, 0, -10, color=0xf0c080)
        heap(wx + 3.0 + (L - 2) * 2.4, fy - 1.5, 1.05, 0.7, 0.5, 9, 4)
        if L == 3:
            # the avalanche down the right-hand side
            heap(ox + W / 2 + 1.0, oy + 0.4, 0, 2.2, 2.6, 44, 7, sx=0.9, sy=1.4)
            heap(ox + W / 2 + 2.2, oy - 1.6, 0, 1.2, 0.9, 12, 8)
            # stamp wheel on the gable, a third tube out to the street
            g = gear(0.95, 12, 0.22, color=CREAMP, mat_name='plain', hub=POST, spokes=6, hole=0.7)
            spinner(g, (ox - W / 2 - 0.3, oy - 0.2, H + 1.5), rx=0, speed=0.8, name='stamp', rz=-90)
            tube_run((tx - 0.2, ty - 1.0, th_ - 2.2), (ox - W / 2 - 1.6, fy - 3.2, 1.2), n=3, period=5.5, name='tube_c')
            add(P(bx(1.3, 1.0, 1.1, ox - W / 2 - 1.6, fy - 3.6, 0, bevel=0.06), 'plain', NAVY), catch=True)
            add(P(bx(0.9, 0.08, 0.5, ox - W / 2 - 1.6, fy - 4.12, 0.4, bevel=0), 'plain', CREAMP))
            lantern(dx - 1.4, fy - 2.4, 0, post=2.2)
            lantern(dx + 1.6, fy - 2.4, 0, post=2.2)
            flag(hx, hy, H + R * 0.42 + hh - 0.1, h=1.6, w=1.1, color=0xff9a30, name='flag_b')

    drifts = drift([(ox - W / 2 - 0.2, oy, 0.7, 1.8, 0.8, 0), (ox, oy + D / 2 + 0.4, W * 0.42, 0.7, 0.8, 0)], L)
    return close(f'mailroom_{L}', door=(dx, fy - 2.0, 0), snow_tris=(800, 1100, 1300)[i], extra_snow=drifts, seed=L)


tour('mailroom', build)
