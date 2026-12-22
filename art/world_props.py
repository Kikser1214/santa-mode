"""
Street clutter for the town: everything that lies about between the buildings.
Nodes (all standing at the origin, front = -Y):
  drift_a..d, bank_a/b, log_pile, stump, crate, crate_open, crate_stack, barrel, barrel_down, brazier,
  sled, sledge, woodpile, lantern, bench, fence, fence_broken, snowman_intern, snowman_rekt, snowman_dip,
  signpost, mailbox, pallet, sacks, shovel_pile, cone, hydrant, cart
"""
from world import *

reset()
R = random.Random(11)


# ------------------------------------------------------------------ snow

def drifts():
    def blown(ob, rx, tail=0.35, bend=0.12):
        """The wind comes from -X: a round head, a lower and slimmer tail that curls away a little."""
        def f(co):
            u = co.x / rx
            k = 1 - tail * ramp(u, -0.4, 1.2)
            return Vector((co.x, co.y * k + bend * rx * u * u, co.z * (k if co.z > 0 else 1)))
        return warp(ob, f)
    prop('drift_a', blown(mound(1.9, 1.3, 0.55, seed=1, seg=16, rings=5, skew=-0.2, lump=0.05), 1.9))
    prop('drift_b', blown(mound(1.2, 0.95, 0.38, seed=2, seg=14, rings=4, skew=-0.2, lump=0.05), 1.2, 0.3, -0.12))
    prop('drift_c', mound(0.7, 0.6, 0.28, seed=3, seg=12, rings=3, lump=0.05))
    prop('drift_d', blown(mound(2.2, 1.3, 0.5, seed=4, seg=18, rings=5, skew=-0.25, lump=0.05), 2.2, 0.4, -0.15))
    # banks along a path: long and low, one steep side (the shovelled side faces -Y)
    for name, L, sd in (('bank_a', 6.0, 6), ('bank_b', 4.0, 7)):
        n = int(L / 0.5)
        prof = [(-0.75, -0.03), (-0.55, 0.2), (-0.3, 0.4), (0.05, 0.46), (0.5, 0.3), (1.0, 0.1), (1.45, -0.03)]
        vs, fs = [], []
        for i in range(n + 1):
            u = i / n
            xx = -L / 2 + L * u
            # thin at both ends, highest off the middle, with dips where the shovel stopped: a loaf reads as a coffin
            end = math.sin(math.pi * min(1, max(0, u)) ** (0.75 + 0.1 * (sd % 5))) ** 0.9
            end *= 0.78 + 0.45 * noise.noise(Vector((xx * 0.9, sd * 7.7, 2.0)))
            end = max(0.0, min(1.0, end))
            wig = noise.noise(Vector((xx * 0.5, sd * 3.1, 0)))
            for j, (yy, zz) in enumerate(prof):
                hh = zz * end * (1 + 0.35 * noise.noise(Vector((xx * 0.8, j * 0.7, sd))))
                vs.append((xx, yy * (0.12 + 0.88 * end ** 0.7) + wig * 0.7, hh - 0.03 * (1 - end) if zz > 0 else zz))
        m = len(prof)
        for i in range(n):
            for j in range(m - 1):
                a, b = i * m + j, (i + 1) * m + j
                fs.append((a, b, b + 1, a + 1))
        ob = face_up(raw(vs, fs, name, angle=180))
        paint(ob, M('snow'), SNOW)
        prop(name, shade_z(ob, 0xc4d4ee, SNOW, 0.0, 0.3))


# ------------------------------------------------------------------ wood

def crate_parts(s=1.0, color=WOOD, lid=True, seed=0, stencil=None):
    """Slatted crate, side s, standing on z = 0."""
    out = []
    rr = random.Random(seed)
    inner = P(bx(s * 0.9, s * 0.9, s * 0.9, 0, 0, s * 0.04, bevel=0), 'plank', mixc(color, 0x000000, 0.25), uv=0.7)
    out.append(inner)
    n = 4
    for face in range(4):
        for i in range(n):
            zc = s * (i + 0.5) / n
            b = P(bx(s, 0.045, s / n - 0.035, 0, -s / 2 + 0.01, zc - (s / n - 0.035) / 2, bevel=0), 'plank', color, uv=0.8, jitter=0.12, seed=seed * 9 + face * 4 + i)
            out.append(place(b, yaw=face * 90))
    for face in range(4):  # corner posts
        out.append(place(P(bx(0.09, 0.09, s + 0.02, s / 2 - 0.02, -s / 2 + 0.02, 0, bevel=0.015), 'plank', mixc(color, 0xffffff, 0.12), uv=0.6), yaw=face * 90))
    if lid:
        for i in range(3):
            out.append(P(bx(s / 3 - 0.02, s + 0.04, 0.045, -s / 3 + i * s / 3, 0, s, bevel=0), 'plank', color, uv=0.8, jitter=0.12, seed=seed + 50 + i))
    if stencil:
        out.append(letters(stencil, s * 0.2, 0.012, 0, -s / 2 - 0.012, s * 0.52, 0x2b2d38, lean=rr.uniform(-6, 6)))
    return out


def wood():
    # log pile
    parts = []
    for row, (n, z) in enumerate(((4, 0.0), (3, 0.3), (2, 0.6))):
        for i in range(n):
            parts += log(R.uniform(2.3, 2.8), R.uniform(0.17, 0.21), R.uniform(-0.12, 0.12), (i - (n - 1) / 2) * 0.4, z, R.uniform(-3, 3), color=R.choice((0x9a7250, 0x8a6648, 0xa87e58)))
    for sy in (-1, 1):  # stakes holding the pile
        parts.append(P(cy(0.05, 0.9, 0.6 * sy * 0 + R.uniform(-0.8, 0.8), sy * 0.92, 0, seg=6), 'bark', 0x7a5a40))
    parts.append(snow_on(parts, 0.12, 0.07, 260, seed=1))
    prop('log_pile', parts)

    # stump with the axe left in it
    st = lathe([(0.0, 0), (0.62, 0), (0.5, 0.12), (0.42, 0.3), (0.4, 0.62), (0.0, 0.62)], 10, angle=50)
    wobble(st, 0.05, 1.2, 3)
    P(st, 'bark', 0x8a6648, uv=0.8)
    top = P(cy(0.37, 0.02, 0, 0, 0.615, seg=10), 'plain', 0xe0bb86)
    handle = P(rod((0.05, 0, 0.66), (0.62, 0.1, 1.28), 0.03, 6), 'plank', WOOD_L)
    head = P(bx(0.2, 0.05, 0.13, 0.02, -0.01, 0.6, rot=(0, math.radians(-45), 0.15), bevel=0.012), 'metal', 0xc8d0de)
    sn = [mound(0.26, 0.2, 0.12, -0.12, 0.1, 0.62, seed=8, seg=8, rings=2), mound(0.75, 0.6, 0.16, -0.3, 0.25, 0, seed=9, seg=10, rings=3)]
    prop('stump', [st, top, handle, head] + sn)

    # crates
    c = crate_parts(1.0, WOOD, seed=1, stencil='FRAGILE')
    c.append(snow_on(c, 0.1, 0.07, 120, seed=2))
    prop('crate', c)
    c = crate_parts(1.05, WOOD_L, lid=False, seed=2, stencil='TOYS')
    # unsold stock sticking out: a teddy ear, a gift, straw
    c.append(P(bx(0.45, 0.45, 0.4, -0.15, 0.1, 0.72, rot=(0.15, 0.1, 0.4), bevel=0.04), 'plain', 0x2f8fd6))
    c.append(P(bx(0.47, 0.09, 0.42, -0.15, 0.1, 0.72, rot=(0.15, 0.1, 0.4), bevel=0.02), 'plain', GOLD))
    c.append(P(ball(0.2, (0.25, -0.15, 0.98), sub=2), 'felt', 0xb07a48))
    for sx in (-1, 1):
        c.append(P(ball(0.08, (0.25 + sx * 0.14, -0.15, 1.14), sub=1), 'felt', 0xb07a48))
    lidp = [P(bx(0.33, 1.09, 0.045, (i - 1) * 0.35, 0, 0, bevel=0.012), 'plank', WOOD_L, uv=0.8, jitter=0.12, seed=70 + i) for i in range(3)]
    tilt(lidp, ry=-68, pivot=(0, 0, 0))
    place(lidp, 0.95, 0, 0.5)
    c += lidp
    c.append(snow_on(c, 0.08, 0.07, 120, seed=3))
    prop('crate_open', c)
    c = crate_parts(1.2, WOOD, seed=3, stencil='THIS WAY UP')
    tilt(c, ry=180, pivot=(0, 0, 0.6))
    c += place(crate_parts(1.0, WOOD_L, seed=4, stencil='RETURNS'), 1.15, 0.1, 0, 14)
    c += place(crate_parts(0.9, 0xb5884f, seed=5, stencil='SEIZED'), 0.25, 0.05, 1.2, -18)
    c += place(crate_parts(0.7, WOOD, seed=6), 1.2, 0.15, 1.0, 30)
    c.append(snow_on(c, 0.11, 0.08, 300, seed=4))
    prop('crate_stack', c)

    # barrels
    def barrel(color=0x9a6a40, hoop=0x59627a):
        b = lathe([(0.0, 0), (0.34, 0), (0.4, 0.22), (0.43, 0.5), (0.4, 0.78), (0.34, 1.0), (0.0, 1.0)], 12, angle=60)
        P(b, 'plank', color, uv=0.6)
        hs = [P(torus(r, 0.022, (0, 0, z), seg=12, ring=5), 'metal', hoop) for r, z in ((0.385, 0.14), (0.425, 0.4), (0.425, 0.62), (0.385, 0.87))]
        return [b] + hs
    b = barrel()
    b.append(mound(0.36, 0.36, 0.14, 0, 0, 0.98, seed=4, seg=9, rings=2))
    prop('barrel', b)
    b = barrel(0x8a5a38)
    tilt(b, rx=90, pivot=(0, 0, 0.5))
    place(b, 0, 0, -0.07)
    b += [mound(0.5, 0.42, 0.14, 0.1, 0, 0.84, seed=5, seg=9, rings=2), mound(0.6, 0.4, 0.2, -0.35, 0.75, 0, seed=6, seg=9, rings=2)]
    prop('barrel_down', b)

    # brazier: oil drum with holes, embers, a grill
    d = lathe([(0.0, 0.08), (0.42, 0.08), (0.44, 0.5), (0.44, 1.05), (0.4, 1.07), (0.37, 1.02), (0.0, 0.9)], 12, angle=50)
    P(d, 'metal', 0x6a7388, uv=0.8)
    shade_z(d, 0x4a5166, 0xb0744a, 0.2, 1.05)
    legs = [P(bx(0.08, 0.08, 0.1, math.cos(a) * 0.3, math.sin(a) * 0.3, 0, bevel=0.01), 'metal', 0x4a5166) for a in (0.5, 2.6, 4.7)]
    emb = P(cy(0.37, 0.04, 0, 0, 0.93, seg=12), 'glow3', 0xff7a2a)
    coals = bulbs([(math.cos(a) * rr, math.sin(a) * rr, 0.98) for a, rr in ((0.3, 0.2), (1.4, 0.12), (2.6, 0.24), (3.5, 0.08), (4.4, 0.22), (5.4, 0.16))], 0.075, (0xffb347, 0xff5a1f, 0xffd27a), 'glow3', 3)
    holes = [P(bx(0.09, 0.02, 0.09, 0, -0.445, 0.34 + (i % 2) * 0.2, bevel=0), 'glow3', 0xff8a3a) for i in range(8)]
    for i, h in enumerate(holes):
        place(h, yaw=i * 45 + 10)
    prop('brazier', [d, emb, coals] + legs + holes, pools=[0, 0, 6.0, 0.55, AMBER], smoke=[0, 0, 1.2, 0.35, 3.0])

    # a child's sled, rope trailing
    s = []
    for sy in (-1, 1):
        run = tube([(-0.75, sy * 0.24, 0.04), (0.4, sy * 0.24, 0.04), (0.72, sy * 0.24, 0.12), (0.84, sy * 0.24, 0.34)], 0.028, seg=5, steps=10)
        s.append(P(run, 'metal', 0xd24a3a))
        for xx in (-0.5, 0.2):
            s.append(P(bx(0.05, 0.05, 0.2, xx, sy * 0.24, 0.05, bevel=0.008), 'plank', SANTA_RED))
    for i in range(4):
        s.append(plank(1.25, 0.12, 0.03, -0.08, -0.2 + i * 0.133, 0.25, color=0xd8a060, seed=i))
    for xx in (-0.5, 0.2):
        s.append(P(bx(0.07, 0.56, 0.035, xx, 0, 0.22, bevel=0.008), 'plank', SANTA_RED))
    s.append(cord([(0.84, -0.24, 0.34), (1.2, -0.1, 0.06), (1.6, 0.3, 0.03), (1.9, 0.2, 0.03)], 0.016, 0xe8d9b0))
    s.append(cord([(0.84, 0.24, 0.34), (1.15, 0.3, 0.07), (1.6, 0.3, 0.03)], 0.016, 0xe8d9b0))
    prop('sled', s)

    # the big cargo sledge, loaded with sacks nobody collected
    s = []
    for sy in (-1, 1):
        run = tube([(-1.5, sy * 0.6, 0.06), (1.0, sy * 0.6, 0.06), (1.45, sy * 0.6, 0.2), (1.62, sy * 0.6, 0.62)], 0.05, seg=6, steps=10)
        s.append(P(run, 'plank', WOOD_D, uv=0.6))
        for xx in (-1.1, -0.2, 0.7):
            s.append(P(bx(0.09, 0.09, 0.42, xx, sy * 0.6, 0.08, bevel=0.012), 'plank', WOOD_D))
    for i in range(7):
        s.append(plank(2.7, 0.19, 0.05, -0.2, -0.63 + i * 0.21, 0.5, color=WOOD, seed=20 + i))
    for xx in (-1.45, 1.05):
        s.append(P(bx(0.08, 1.4, 0.3, xx, 0, 0.55, bevel=0.012), 'plank', WOOD_L))
    sack_c = (0xc8a878, 0xb89a6a, 0xd2b488)
    for i, (xx, yy, zz, sc) in enumerate(((-0.9, -0.2, 0.55, 0.42), (-0.15, 0.2, 0.55, 0.46), (0.55, -0.15, 0.55, 0.4), (-0.5, 0.05, 0.98, 0.36))):
        sk = ball(sc, (xx, yy, zz + sc * 0.8), scale=(1, 0.9, 0.95), sub=2)
        rough_up(sk, 0.04, 2.5, i)
        s.append(P(sk, 'felt', sack_c[i % 3], uv=0.6))
        s.append(P(cy(sc * 0.2, sc * 0.3, xx, yy, zz + sc * 1.6, r2=sc * 0.3, seg=7), 'felt', sack_c[(i + 1) % 3]))
    s.append(cord([(-1.4, -0.66, 0.6), (-0.9, -0.3, 1.3), (-0.2, 0.2, 1.42), (0.5, -0.2, 1.3), (1.0, 0.66, 0.6)], 0.02, 0x8a6a40))
    s.append(snow_on(s, 0.1, 0.08, 260, seed=6))
    prop('sledge', s)

    # firewood under a little roof
    s = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            s.append(P(bx(0.1, 0.1, 1.5 if sy > 0 else 1.2, sx * 1.1, sy * 0.38, 0, bevel=0.012), 'plank', WOOD_D))
    for i in range(6):
        for j in range(9):
            xx = -0.9 + j * 0.225 + (i % 2) * 0.1
            if xx > 0.95:
                continue
            l = cyl(R.uniform(0.085, 0.11), 0.72, (xx, R.uniform(-0.03, 0.03), 0.12 + i * 0.165), rot=(math.pi / 2, 0, 0), seg=6, bevel=0)
            s.append(P(l, 'bark', R.choice((0xa07a55, 0x8a6648, 0xb89068)), uv=0.5))
            s.append(P(cyl(0.07, 0.02, (xx, -0.37, 0.12 + i * 0.165), rot=(math.pi / 2, 0, 0), seg=6, bevel=0), 'plain', R.choice((0xe0bb86, 0xd2a870))))
    roof = [plank(2.7, 0.24, 0.04, 0, -0.5 + i * 0.25, 0, color=WOOD_GREY, seed=30 + i) for i in range(5)]
    tilt(roof, rx=-17)
    place(roof, 0, 0, 1.36)
    s += roof
    s.append(snow_on(roof, 0.14, 0.07, 200, seed=7, slope=0.3))
    prop('woodpile', s)

    # pallet with a tarp over something square
    s = []
    for i in range(5):
        s.append(plank(1.2, 0.2, 0.03, 0, -0.5 + i * 0.25, 0.12, color=0xc0a070, seed=40 + i))
    for yy in (-0.5, 0, 0.5):
        s.append(P(bx(1.2, 0.1, 0.1, 0, yy, 0.02, bevel=0.01), 'plank', 0xa88858))
    prop('pallet', s)


# ------------------------------------------------------------------ street furniture

def furniture():
    # ground lantern on a short post
    post = P(lathe([(0.0, 0), (0.16, 0), (0.13, 0.08), (0.06, 0.14), (0.05, 1.25), (0.09, 1.3), (0.0, 1.3)], 8, angle=50), 'plain', 0x2f6a4f)
    cage = [P(bx(0.3, 0.3, 0.05, 0, 0, 1.3, bevel=0.01), 'metal', 0x59627a), P(bx(0.34, 0.34, 0.05, 0, 0, 1.68, bevel=0.01), 'metal', 0x59627a)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            cage.append(P(bx(0.03, 0.03, 0.36, sx * 0.125, sy * 0.125, 1.34, bevel=0), 'metal', 0x59627a))
    glass = P(bx(0.22, 0.22, 0.32, 0, 0, 1.36, bevel=0.02), 'glow3', WARM)
    hat = P(lathe([(0.24, 1.72), (0.12, 1.84), (0.0, 1.9)], 4, angle=30), 'metal', 0x59627a)
    place(hat, yaw=45)
    sn = [mound(0.2, 0.2, 0.1, 0, 0, 1.82, seed=11, seg=8, rings=2), mound(0.4, 0.35, 0.16, 0.05, 0.03, 0, seed=12, seg=8, rings=2)]
    prop('lantern', [post, glass, hat] + cage + sn, pools=[0, 0, 4.2, 0.5, WARM])

    # park bench, snow on the seat, one corner swept clean where somebody sat
    s = []
    for sx in (-1, 1):
        leg = slab([(-0.3, 0), (-0.24, 0), (-0.2, 0.42), (0.22, 0.42), (0.26, 0), (0.32, 0), (0.3, 0.5), (0.36, 0.98), (0.28, 1.0), (0.2, 0.52), (-0.24, 0.5)], 0.07, bevel=0.012)
        leg.rotation_euler = (0, 0, math.pi / 2)
        leg.location = (sx * 0.85, 0, 0)
        s.append(P(leg, 'metal', 0x3d4660))
    for i in range(4):
        s.append(plank(2.0, 0.12, 0.04, 0, -0.2 + i * 0.14, 0.5, color=0x2f7d5a if i % 2 else 0x35875f, seed=i))
    for i in range(3):
        s.append(plank(2.0, 0.12, 0.04, 0, 0.27 + i * 0.035, 0.62 + i * 0.15, color=0x2f7d5a, rx=75, seed=10 + i))
    seat_snow = snow_on(s, 0.09, 0.05, 220, seed=8, clear=0.3)
    s.append(seat_snow)
    s.append(mound(0.9, 0.3, 0.18, 0.2, 0.42, 0, seed=13, seg=10, rings=2))
    prop('bench', s)

    # rail fence, 3 m, and a broken length of it
    def fence(broken):
        s = []
        for i, xx in enumerate((-1.5, 0, 1.5)):
            p = P(cy(0.075, 1.15 if not (broken and i == 2) else 0.7, xx, 0, 0, r2=0.06, seg=7), 'bark', 0x8a6a4a, uv=0.6)
            if broken and i == 2:
                tilt(p, ry=24, pivot=(xx, 0, 0))
            s.append(p)
            s.append(mound(0.11, 0.11, 0.09, xx, 0, 1.13 if not (broken and i == 2) else -5, seed=20 + i, seg=7, rings=2))
        for k, zz in enumerate((0.42, 0.82)):
            for j, (a, b) in enumerate((((-1.5, 0.06, zz), (0, 0.06, zz + 0.03)), ((0, -0.06, zz + 0.02), (1.5, -0.06, zz)))):
                if broken and j == 1:
                    b = (1.25, -0.5, 0.06) if k == 0 else (1.4, -0.06, zz - 0.3)
                r = P(rod(a, b, 0.045, 6), 'bark', 0x9a7a58, uv=0.6)
                s.append(r)
        s.append(snow_on(s, 0.07, 0.05, 180, seed=9 + broken, clear=0.2))
        s.append(mound(1.6, 0.35, 0.2, 0, 0.2, 0, seed=14 + broken, seg=12, rings=2))
        return s
    prop('fence', fence(False))
    prop('fence_broken', fence(True))

    # crooked signpost
    s = [P(cy(0.07, 2.9, 0, 0, 0, r2=0.055, seg=7), 'bark', 0x8a6a4a, uv=0.6)]
    tilt(s, ry=4)
    arrows = (('PLAZA', 2.35, 12, 0x2f7d7a, 1), ('REGRET', 1.9, -160, 0x8a4aa8, 1), ('HR (CLOSED)', 1.45, 60, SANTA_RED, 1), ('EXIT', 1.0, -80, 0xd8902a, 1))
    for txt, zz, yaw, col, _ in arrows:
        w = 0.42 + len(txt) * 0.125
        ar = slab([(-w / 2, -0.15), (w / 2 - 0.12, -0.15), (w / 2 + 0.08, 0), (w / 2 - 0.12, 0.15), (-w / 2, 0.15)], 0.05, bevel=0.012)
        a = [P(ar, 'plank', col, uv=0.8), letters(txt, 0.17, 0.02, -0.03, -0.025, 0.0, CREAMP)]
        tilt(a, ry=R.uniform(-5, 5))
        place(a, w * 0.32, -0.1, zz, 0)
        place(a, 0.14, 0, 0, yaw)
        s += a
    s.append(mound(0.12, 0.12, 0.1, 0.2, 0, 2.88, seed=15, seg=7, rings=2))
    s.append(mound(0.5, 0.45, 0.18, 0, 0, 0, seed=16, seg=9, rings=2))
    s.append(snow_on(s[1:], 0.05, 0.05, 160, seed=11, clear=0.2))
    prop('signpost', s)

    # mailbox: letters to Santa, full, with a note
    s = [P(cy(0.06, 1.0, 0, 0, 0, seg=7), 'plain', 0x3a4152)]
    body = slab([(-0.28, 0), (0.28, 0), (0.28, 0.4), (0.2, 0.56), (0, 0.62), (-0.2, 0.56), (-0.28, 0.4)], 0.5, bevel=0.03)
    s.append(P(place(body, 0, 0, 1.0), 'plain', SANTA_RED))
    s.append(P(bx(0.4, 0.02, 0.05, 0, -0.262, 1.38, bevel=0.005), 'plain', 0x2b2d38))
    s.append(letters('SANTA', 0.11, 0.015, 0, -0.262, 1.2, GOLD))
    for i in range(3):  # letters jammed in the slot
        s.append(P(bx(0.24, 0.16, 0.012, -0.06 + i * 0.05, -0.32, 1.385 + i * 0.012, rot=(0.25 + i * 0.1, 0, 0.2 - i * 0.2), bevel=0), 'plain', (0xfff6e0, 0xffe9c0, 0xe8f0ff)[i]))
    s.append(P(bx(0.22, 0.012, 0.15, 0.02, -0.268, 1.02, rot=(0, 0.12, 0), bevel=0), 'plain', 0xfff6a0))
    s.append(mound(0.3, 0.27, 0.14, 0, 0, 1.6, seed=17, seg=9, rings=2))
    s.append(mound(0.4, 0.36, 0.15, 0, 0.05, 0, seed=18, seg=9, rings=2))
    prop('mailbox', s)

    # coal sacks: the naughty list is long
    s = []
    for i, (xx, yy, sc, ya) in enumerate(((0, 0, 0.5, 0), (0.75, 0.12, 0.44, 30), (0.3, -0.6, 0.4, -40))):
        sk = ball(sc, (0, 0, sc * 0.82), scale=(1, 0.85, 1.0), sub=2)
        rough_up(sk, 0.05, 2.2, i + 5)
        g = [P(sk, 'felt', (0x8f7f6a, 0x9c8a70, 0x85755f)[i], uv=0.6)]
        if i < 2:
            g.append(P(cy(sc * 0.42, 0.06, 0, 0, sc * 1.62, seg=9), 'plain', 0x2a2c36))
            g.append(bulbs([(math.cos(a) * sc * 0.2, math.sin(a) * sc * 0.2, sc * 1.7) for a in (0.2, 2.2, 4.3)], 0.09, 0x2f313c, 'plain', i))
        else:
            tilt(g, rx=80, pivot=(0, 0, sc * 0.4))
            g.append(bulbs([(R.uniform(-0.2, 0.3), -0.5 - R.uniform(0, 0.5), 0.06) for _ in range(6)], 0.08, 0x2f313c, 'plain', 9))
        place(g, xx, yy, 0, ya)
        s += g
    s.append(letters('COAL', 0.2, 0.02, 0, -0.44, 0.5, 0x2b2d38))
    prop('sacks', s)

    # a pile somebody started shovelling and gave up on
    s = [mound(1.1, 0.9, 0.75, seed=19, seg=12, rings=4, power=1.1)]
    sh = [P(rod((0, 0, 0.35), (0, 0, 1.5), 0.028, 6), 'plank', WOOD_L), P(bx(0.2, 0.04, 0.07, 0, 0, 1.47, bevel=0.012), 'plank', WOOD_L),
          P(bx(0.34, 0.03, 0.4, 0, 0, 0.0, bevel=0.012), 'metal', 0xc2182b)]
    tilt(sh, rx=16, ry=-12)
    place(sh, 0.45, -0.35, 0.3)
    prop('shovel_pile', s + sh)

    # traffic cone and hydrant: the council was here once
    c = lathe([(0.0, 0.03), (0.26, 0.03), (0.24, 0.07), (0.15, 0.09), (0.05, 0.68), (0.0, 0.7)], 10, angle=50)
    P(c, 'plain', 0xff6a1f)
    shade(c, lambda co, no, col: lin(0xf6f2ea) if 0.3 < co.z < 0.45 else col)
    base = P(bx(0.5, 0.5, 0.04, 0, 0, 0, bevel=0.015), 'plain', 0xe85a14)
    prop('cone', [c, base, mound(0.09, 0.09, 0.07, 0, 0, 0.68, seed=21, seg=7, rings=2)])

    h = lathe([(0.0, 0), (0.2, 0), (0.2, 0.08), (0.14, 0.12), (0.14, 0.62), (0.17, 0.66), (0.17, 0.72), (0.12, 0.8), (0.05, 0.88), (0.0, 0.9)], 10, angle=50)
    arms = [P(cyl(0.07, 0.42, (0, 0, 0.5), rot=(0, math.pi / 2, 0), seg=8, bevel=0.01), 'plain', SANTA_RED), P(cyl(0.085, 0.14, (0, -0.16, 0.42), rot=(math.pi / 2, 0, 0), seg=8, bevel=0.01), 'plain', GOLD)]
    ice = icicles((-0.2, 0, 0.47), (0.2, 0, 0.47), 4, (0.08, 0.25), 0.03, 3)
    prop('hydrant', [P(h, 'plain', SANTA_RED), mound(0.13, 0.13, 0.1, 0, 0, 0.86, seed=22, seg=7, rings=2), ice] + arms)

    # hand cart tipped on its handles
    s = []
    tray = [plank(1.5, 0.2, 0.04, 0, -0.4 + i * 0.2, 0.55, color=WOOD, seed=60 + i) for i in range(5)]
    tray += [P(bx(1.5, 0.05, 0.3, 0, sy * 0.5, 0.57, bevel=0.012), 'plank', WOOD_L, uv=0.8) for sy in (-1, 1)]
    tray += [P(bx(0.05, 1.0, 0.3, -0.75, 0, 0.57, bevel=0.012), 'plank', WOOD_L, uv=0.8)]
    tray += [P(rod((0.7, sy * 0.45, 0.6), (1.75, sy * 0.45, 0.6), 0.035, 6), 'plank', WOOD_D) for sy in (-1, 1)]
    tilt(tray, ry=14, pivot=(-0.2, 0, 0.42))
    s += tray
    for sy in (-1, 1):
        w = torus(0.36, 0.05, (-0.2, sy * 0.58, 0.41), rot=(math.pi / 2, 0, 0), seg=14, ring=5)
        s.append(P(w, 'plank', WOOD_D, uv=0.5))
        for k in range(4):
            s.append(P(rod((-0.2 + math.cos(k * 0.785) * 0.34, sy * 0.58, 0.41 + math.sin(k * 0.785) * 0.34), (-0.2 - math.cos(k * 0.785) * 0.34, sy * 0.58, 0.41 - math.sin(k * 0.785) * 0.34), 0.02, 4), 'plank', WOOD_L))
    s.append(P(rod((-0.2, -0.62, 0.41), (-0.2, 0.62, 0.41), 0.03, 6), 'metal', 0x59627a))
    s.append(snow_on(tray, 0.08, 0.07, 140, seed=12))
    prop('cart', s)


# ------------------------------------------------------------------ snowmen with opinions

def snowman(balls, seed, tris=420):
    parts = [ball(r, (x, y, z), scale=sc, sub=2) for (x, y, z, r, sc) in balls]
    sm = lump(parts, 0.07, 6, tris, SNOW, rough=0.03, seed=seed)
    return shade_z(sm, 0xc4d4ee, SNOW, 0.0, 0.5)


def face(z, y, r, brows=0.0, mouth='frown', eyes=0.045):
    """Coal eyes, carrot, coal mouth on a head centred at height z with radius r, facing -Y."""
    out = []
    for sx in (-1, 1):
        out.append(P(ball(eyes, (sx * r * 0.36, y - r * 0.86, z + r * 0.2), sub=1), 'plain', 0x1c1e26))
        if brows:
            out.append(P(rod((sx * r * 0.14, y - r * 0.93, z + r * (0.34 + 0.0)), (sx * r * 0.58, y - r * 0.82, z + r * (0.34 + brows)), 0.016, 4), 'bark', 0x4a3a2c))
    nose = cyl(0.045, r * 0.75, (0, y - r * 1.2, z + 0.02), rot=(math.pi / 2 - 0.1, 0, 0), r2=0.004, seg=7, bevel=0)
    out.append(P(nose, 'plain', 0xff7a1f))
    n = 6
    for i in range(n):
        u = i / (n - 1) * 2 - 1
        dz = {'frown': -0.1 + 0.1 * u * u * -1 + 0.0, 'flat': -0.0, 'o': 0}[mouth] if mouth != 'frown' else (0.07 * (u * u) * -1)
        out.append(P(ball(0.022, (u * r * 0.38, y - r * (0.9 - 0.07 * abs(u)), z - r * 0.38 + (dz if mouth != 'flat' else 0)), sub=1), 'plain', 0x1c1e26))
    return out


def twig(a, b, r=0.022, forks=2, seed=0):
    rr = random.Random(seed)
    a, b = Vector(a), Vector(b)
    out = [P(rod(a, b, r, 5, r2=r * 0.6), 'bark', 0x6a4a34)]
    d = (b - a)
    for i in range(forks):
        p = a.lerp(b, 0.72 + 0.12 * i)
        q = p + Vector((rr.uniform(-1, 1), rr.uniform(-1, 1), rr.uniform(0.2, 1))).normalized() * d.length * 0.3
        out.append(P(rod(p, q, r * 0.6, 4), 'bark', 0x6a4a34))
    return out


def picket(lines, w, h, z=1.5, color=CREAMP, ink=0x2b2d38, size=None, inks=None):
    """A sign on a stick, bottom of the stick at the origin."""
    out = [P(bx(0.05, 0.035, z + h * 0.7, 0, 0.03, 0, bevel=0.008), 'plank', WOOD_L, uv=0.5)]
    out += board(w, h, lines, 0, 0, z, color, ink, 0.035, size, m='plain', inks=inks)
    return out


def snowmen():
    # the unpaid intern: frown, crossed brows, a picket sign
    s = [snowman([(0, 0, 0.5, 0.62, (1, 1, 0.86)), (0, 0, 1.25, 0.46, (1, 1, 0.9)), (0, -0.02, 1.86, 0.33, (1, 1, 0.95))], 1)]
    s += face(1.86, -0.02, 0.33, brows=-0.2)
    for i, zz in enumerate((1.0, 1.25, 1.48)):
        s.append(P(ball(0.04, (0, -0.44 + abs(zz - 1.25) * 0.25, zz), sub=1), 'plain', 0x1c1e26))
    s += twig((0.4, 0, 1.36), (0.95, -0.2, 1.05), seed=1)
    s += twig((-0.4, 0, 1.36), (-0.78, -0.42, 1.52), forks=0, seed=2)
    hat = [P(cy(0.3, 0.03, 0, 0, 2.1, seg=12), 'felt', 0x2b3350), P(cy(0.2, 0.3, 0, 0, 2.12, r2=0.21, seg=12), 'felt', 0x2b3350), P(cy(0.212, 0.07, 0, 0, 2.14, seg=12), 'plain', SANTA_RED)]
    tilt(hat, rx=-8, ry=10, pivot=(0, 0, 2.1))
    s += hat
    scarf = torus(0.3, 0.07, (0, 0, 1.6), seg=14, ring=6)
    s.append(P(scarf, 'felt', SANTA_RED, uv=0.4))
    s.append(P(bx(0.13, 0.05, 0.5, 0.2, -0.3, 1.12, rot=(0.15, 0.1, 0), bevel=0.02), 'felt', SANTA_RED, uv=0.4))
    pk = picket(['UNPAID', 'INTERN'], 1.0, 0.56, 1.45)
    tilt(pk, ry=-9)
    place(pk, -0.86, -0.45, 0, 8)
    s += pk
    s.append(mound(0.9, 0.8, 0.14, 0, 0, 0, seed=30, seg=10, rings=2))
    prop('snowman_intern', s)

    # liquidated: a puddle of slush with a hat, a carrot and a small sign
    s = [mound(1.05, 0.9, 0.3, seed=31, seg=12, rings=3, power=0.8), mound(0.5, 0.45, 0.42, 0.1, 0.05, 0.05, seed=32, seg=10, rings=3)]
    pud = P(cy(1.25, 0.012, 0, 0, 0.004, seg=16), 'snow', 0x9fc8ee, uv=1.5)
    wobble(pud, 0.25, 0.9, 5)
    s.append(pud)
    hat = [P(cy(0.34, 0.035, 0, 0, 0, seg=12), 'felt', 0x24262e), P(cy(0.22, 0.34, 0, 0, 0.02, r2=0.23, seg=12), 'felt', 0x24262e), P(cy(0.235, 0.07, 0, 0, 0.05, seg=12), 'plain', GOLD)]
    tilt(hat, rx=20, ry=-14)
    place(hat, 0.12, 0.02, 0.4)
    s += hat
    s.append(P(cyl(0.05, 0.36, (-0.45, -0.5, 0.2), rot=(1.3, 0, 0.9), r2=0.005, seg=7, bevel=0), 'plain', 0xff7a1f))
    for i, (xx, yy) in enumerate(((-0.2, -0.62), (0.05, -0.7), (0.5, -0.45), (0.62, -0.2), (-0.62, -0.1))):
        s.append(P(ball(0.045, (xx, yy, 0.2 - 0.1 * (i % 2)), sub=1), 'plain', 0x1c1e26))
    s += twig((0.5, 0.3, 0.16), (1.25, 0.6, 0.1), seed=3)
    s += twig((-0.5, 0.3, 0.2), (-1.1, 0.75, 0.6), seed=4)
    pk = picket(['REKT'], 0.72, 0.34, 0.62, color=0xffe680, ink=0xc2182b)
    tilt(pk, ry=12)
    place(pk, 0.95, -0.55, 0, -18)
    s += pk
    prop('snowman_rekt', s)

    # the optimist: sunglasses, standing in a hole, "BUY THE DIP"
    s = [snowman([(0, 0, 0.36, 0.5, (1, 1, 0.9)), (0, 0, 0.96, 0.38, (1, 1, 0.92)), (0, -0.02, 1.46, 0.28, (1, 1, 0.95))], 2, 380)]
    s += face(1.46, -0.02, 0.28, mouth='flat', eyes=0.001)
    for sx in (-1, 1):
        s.append(P(cyl(0.1, 0.03, (sx * 0.115, -0.275, 1.52), rot=(math.pi / 2, 0, 0), seg=8, bevel=0.008), 'plain', 0x16171d))
    s.append(P(bx(0.5, 0.03, 0.025, 0, -0.26, 1.555, bevel=0.005), 'plain', 0x16171d))
    cap = [P(lathe([(0.29, 0), (0.27, 0.14), (0.14, 0.25), (0.0, 0.27)], 10, angle=60), 'felt', SANTA_RED), P(ball(0.07, (0, 0, 0.3), sub=1), 'felt', 0xfff6e8), P(torus(0.285, 0.05, (0, 0, 0.02), seg=12, ring=5), 'felt', 0xfff6e8)]
    tilt(cap, rx=-10, ry=14)
    place(cap, 0, 0, 1.66)
    s += cap
    s += twig((0.33, 0, 1.05), (0.9, -0.12, 1.5), seed=5)
    s += twig((-0.33, 0, 1.05), (-0.82, -0.3, 0.86), forks=0, seed=6)
    pk = picket(['BUY', 'THE DIP'], 0.86, 0.52, 0.9, color=0xd9f5d0, ink=0x1f7a3f)
    place(pk, -0.84, -0.36, 0, 6)
    s += pk
    ring = [mound(0.5, 0.42, 0.3, math.cos(a) * 1.0, math.sin(a) * 0.95, 0, seed=40 + i, seg=8, rings=2, yaw=math.degrees(a)) for i, a in enumerate((0.4, 1.5, 2.6, 3.6, 4.6, 5.6))]
    s += ring
    prop('snowman_dip', s)


drifts()
wood()
furniture()
snowmen()
ship('world_props', views=((-25, 24), (150, 32)), per=8, res=720)
