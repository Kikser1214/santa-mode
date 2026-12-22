"""
Unbuilt plots: Santa's company went bust and this is what is left.
Three ruins in the BUILDING's frame (door side = front = -Y; the plot is 16 x 16 m, flat for 21 x 21):
  ruin_a  footing + corner of a brick wall and "FORECLOSED" at the back RIGHT
  ruin_b  footing + a tired bulldozer and "COMING SOON (TM)" at the back LEFT
  ruin_c  footing + pallets under a tarp and "SEIZED" at the back RIGHT
The middle and the front edge stay under 0.35 m: Santa walks over a plot and the pads are drawn in front of it.
"""
from world import *

reset()


def footing(seed, gaps=0.22, hx=6.7, hy=6.4):
    """Perimeter of stone blocks with holes in it, a cracked slab inside, joists, bricks."""
    R = random.Random(seed)
    out = []
    stone = (0xa9b3c9, 0x98a3bb, 0xb7c0d4, 0x8b96b0)

    def run(a, b, front):
        a, b = Vector(a), Vector(b)
        L = (b - a).length
        d = (b - a).normalized()
        yaw = math.degrees(math.atan2(d.y, d.x))
        t = 0.0
        while t < L - 0.5:
            w = min(R.uniform(0.9, 1.5), L - t)
            # the doorway in the front run, and holes where blocks were carted off
            mid = t + w / 2
            door = front and abs(mid - L / 2) < 1.5
            if not door and R.random() > gaps:
                h = R.uniform(0.2, 0.32) if not front else R.uniform(0.16, 0.24)
                blk = bx(w - 0.06, R.uniform(0.44, 0.56), h, 0, 0, 0, bevel=0)
                P(blk, 'stone', R.choice(stone), uv=1.6)
                p = a + d * mid
                place(blk, p.x + R.uniform(-0.05, 0.05), p.y + R.uniform(-0.05, 0.05), -0.02, yaw + R.uniform(-4, 4))
                out.append(blk)
            t += w
    run((-hx, -hy, 0), (hx, -hy, 0), True)
    run((hx, -hy, 0), (hx, hy, 0), False)
    run((hx, hy, 0), (-hx, hy, 0), False)
    run((-hx, hy, 0), (-hx, -hy, 0), False)
    # slab tiles: what is left of the floor
    for i in range(-3, 4):
        for j in range(-3, 4):
            if R.random() < 0.3:
                s = R.uniform(1.3, 1.75)
                tl = bx(s, s, 0.07, 0, 0, 0, bevel=0)
                P(tl, 'stone', R.choice((0xc2cadb, 0xb2bbd0, 0xcdd4e2)), uv=2.2)
                place(tl, i * 1.8 + R.uniform(-0.1, 0.1), j * 1.75 + R.uniform(-0.1, 0.1), -0.02 + R.uniform(0, 0.02), R.uniform(-5, 5))
                out.append(tl)
    # the doorstep: two steps to nowhere and a mat
    out.append(P(bx(2.6, 0.9, 0.14, 0, -hy - 0.25, 0, bevel=0), 'stone', 0xb7c0d4, uv=1.6))
    out.append(P(bx(2.2, 0.7, 0.26, 0, -hy + 0.15, 0, bevel=0), 'stone', 0xa9b3c9, uv=1.6))
    out.append(P(bx(1.1, 0.6, 0.03, 0.1, -hy - 0.3, 0.14, rot=(0, 0, 0.12), bevel=0.01), 'plain', 0xb5452a, uv=0.5))
    return out


def joists(x, y, n, L, yaw, seed):
    R = random.Random(seed)
    out = []
    for i in range(n):
        p = plank(L * R.uniform(0.7, 1.0), 0.16, 0.12, R.uniform(-0.2, 0.2), i * 0.62, 0, R.uniform(-3, 3), color=R.choice((WOOD, WOOD_L, WOOD_GREY)), seed=seed + i)
        out.append(p)
    return place(out, x, y, 0, yaw)


def bricks(x, y, n, spread, seed, colors=(0xb5563f, 0xc46a4c, 0xa84a38)):
    R = random.Random(seed)
    out = []
    for i in range(n):
        b = bx(0.42, 0.2, 0.14, 0, 0, 0, bevel=0)
        P(b, 'brick', R.choice(colors), uv=0.8)
        place(b, x + R.gauss(0, spread), y + R.gauss(0, spread), R.choice((0, 0, 0.13)), R.uniform(0, 180))
        out.append(b)
    return out


def tarp(w, d, h, x, y, color, seed, yaw=0.0):
    """A sheet thrown over a heap: a draped height field, pinned at the corners."""
    n = 8
    vs, fs = [], []
    for j in range(n + 1):
        for i in range(n + 1):
            u, v = i / n * 2 - 1, j / n * 2 - 1
            box_h = h * ramp(1 - max(abs(u), abs(v)), 0.12, 0.5)
            wr = 0.09 * noise.noise(Vector((u * 2.7 + seed, v * 2.7, seed * 0.3))) + 0.05 * math.sin((u + v) * 9 + seed)
            edge = ramp(1 - max(abs(u), abs(v)), 0.0, 0.2)
            vs.append((u * w / 2 * (1 + 0.06 * math.sin(v * 5 + seed)), v * d / 2 * (1 + 0.06 * math.sin(u * 4 + seed)), max(0.015, box_h + wr * (0.4 + box_h / max(h, 0.01)) * edge)))
    for j in range(n):
        for i in range(n):
            a = j * (n + 1) + i
            fs.append((a, a + 1, a + n + 2, a + n + 1))
    ob = raw(vs, fs, 'tarp', angle=180)
    paint(ob, M('plain'), color)
    c = lin(color)
    shade(ob, lambda co, no, col: tuple(c[i] * (0.8 + 0.5 * ramp(no.z, 0.3, 1.0)) for i in range(3)))
    place(ob, x, y, 0, yaw)
    pins = [P(bx(0.4, 0.2, 0.14, 0, 0, 0, bevel=0.02), 'brick', 0xb5563f, uv=0.8) for _ in range(4)]
    for k, p in enumerate(pins):
        sx, sy = (1 if k % 2 else -1), (1 if k < 2 else -1)
        place(p, sx * (w / 2 - 0.25), sy * (d / 2 - 0.2), 0.02, 30 * k)
        place(p, x, y, 0, yaw)
    return [ob] + pins


def big_sign(lines, w=3.6, h=1.5, z=1.5, color=CREAMP, ink=SANTA_RED, inks=None, size=None, lean=3.0, post=WOOD_D, cross=True, seed=0):
    """A site board on two posts, a bit crooked, planks nailed across a corner."""
    R = random.Random(seed)
    out = []
    for sx in (-1, 1):
        out.append(P(bx(0.16, 0.14, z + h + 0.25, sx * (w / 2 - 0.35), 0.1, 0, bevel=0.02), 'plank', post, uv=0.6))
    out += board(w, h, lines, 0, 0, z, color, ink, 0.08, size, m='plank', frame=post, inks=inks)
    if cross:
        for a in (24, -18):
            c = plank(w * 0.42, 0.2, 0.04, 0, 0, 0, color=WOOD_GREY, seed=seed + a)
            tilt(c, rx=90)
            tilt(c, ry=a)
            out.append(place(c, w * 0.31, -0.1, z + h * 0.28))
    tilt(out, ry=lean, pivot=(0, 0, 0))
    return out


def wall_stub(seed):
    """What is left of a brick corner: stepped top, a window that kept its sill, snow, icicles."""
    R = random.Random(seed)
    out = []
    brick = (0xc0624a, 0xb5563f, 0xcc7052)
    # back wall (along X) and side wall (along Y), stepping down away from the corner
    for i, (w, h) in enumerate(((1.3, 2.7), (1.1, 2.0), (1.0, 1.25), (0.9, 0.6))):
        x = -sum((1.3, 1.1, 1.0, 0.9)[:i]) - w / 2
        b = bx(w + 0.02, 0.42, h, x, 0, 0, bevel=0.03)
        out.append(P(b, 'brick', brick[i % 3], uv=1.6))
    for i, (w, h) in enumerate(((1.2, 2.2), (1.0, 1.4), (0.9, 0.7))):
        y = -0.21 - sum((1.2, 1.0, 0.9)[:i]) - w / 2
        b = bx(0.42, w + 0.02, h, 0, y, 0, bevel=0.03)
        out.append(P(b, 'brick', brick[(i + 1) % 3], uv=1.6))
    out.append(P(bx(0.5, 0.5, 2.95, 0, 0, 0, bevel=0.04), 'brick', 0xa84a38, uv=1.6))
    out.append(P(bx(1.1, 0.5, 0.1, -1.85, 0, 2.0, bevel=0.02), 'stone', 0xcdd4e2, uv=1.2))
    out.append(snow_on(out, 0.16, 0.08, 320, seed=seed))
    out += bricks(-1.5, -1.2, 9, 0.6, seed)
    return out


def bulldozer():
    """Small, yellow, tired. The blade has sunk on one side and one headlight still tries."""
    Y, YD, DARK = 0xf2b62a, 0xd9981c, 0x3a4152
    out = []
    for sx in (-1, 1):  # tracks
        tr = slab([(-1.35, 0.12), (-1.15, 0.0), (1.15, 0.0), (1.4, 0.16), (1.35, 0.5), (1.1, 0.62), (-1.1, 0.62), (-1.38, 0.45)], 0.5, bevel=0.06)
        tr.rotation_euler = (0, 0, math.pi / 2)
        tr.location = (sx * 0.85, 0, 0)
        out.append(P(tr, 'plain', 0x59627a, uv=0.6))
        for k in range(4):
            out.append(P(cyl(0.2, 0.52, (sx * 0.85, -0.95 + k * 0.63, 0.3), rot=(0, math.pi / 2, 0), seg=8, bevel=0.02), 'plain', 0x8a95a8))
    body = bx(1.5, 2.3, 0.75, 0, 0.1, 0.45, bevel=0.1, seg=1)
    wobble(body, 0.03, 0.9, 1)
    out.append(P(body, 'plain', Y))
    hood = bx(1.25, 1.0, 0.5, 0, -0.65, 1.15, bevel=0.1, seg=1)
    out.append(P(hood, 'plain', YD))
    cab = bx(1.3, 1.1, 1.05, 0, 0.55, 1.15, bevel=0.08, seg=1)
    out.append(P(cab, 'plain', Y))
    roof = bx(1.55, 1.35, 0.14, 0, 0.55, 2.2, rot=(math.radians(-5), 0, math.radians(2)), bevel=0.05)
    out.append(P(roof, 'plain', DARK))
    # windows: heavy lids
    out.append(P(bx(1.0, 0.04, 0.55, 0, -0.01, 1.52, bevel=0.01), 'plain', 0x2a3a5c))
    for sx in (-1, 1):
        lid = bx(0.56, 0.06, 0.26, sx * 0.27, -0.04, 1.86, rot=(0, math.radians(sx * 13), 0), bevel=0.02)
        out.append(P(lid, 'plain', YD))
        out.append(P(bx(0.04, 0.8, 0.5, sx * 0.66, 0.55, 1.55, bevel=0.01), 'plain', 0x2a3a5c))
    # grille + lights: one dead, one dim
    out.append(P(bx(0.8, 0.05, 0.3, 0, -1.17, 1.22, bevel=0.01), 'plain', DARK))
    out.append(P(cyl(0.12, 0.08, (-0.48, -1.17, 1.48), rot=(math.pi / 2, 0, 0), seg=8, bevel=0.01), 'plain', 0x59627a))
    out.append(P(cyl(0.12, 0.08, (0.48, -1.17, 1.48), rot=(math.pi / 2, 0, 0), seg=8, bevel=0.01), 'plain', 0xffe9a8))
    # exhaust: bent
    out.append(P(tube([(0.4, -0.5, 1.6), (0.4, -0.5, 2.1), (0.5, -0.55, 2.45), (0.72, -0.6, 2.6)], 0.06, seg=6, steps=8), 'plain', 0x59627a))
    # blade and arms, sagging to the left
    blade = slab([(-0.1, 0.0), (0.06, 0.02), (0.14, 0.3), (0.12, 0.62), (0.0, 0.86), (-0.1, 0.9), (-0.02, 0.6), (0.0, 0.3)], 2.5, bevel=0.03)
    blade.rotation_euler = (0, 0, math.pi / 2)
    blade.location = (0, -1.85, 0.0)
    P(blade, 'plain', 0xc9ced8, uv=1.0)
    arms = [P(beam((sx * 1.18, 0.3, 0.55), (sx * 1.1, -1.75, 0.3), 0.12, 0.16), 'plain', YD) for sx in (-1, 1)]
    bl = [blade] + arms
    tilt(bl, ry=-6, pivot=(0, -1.8, 0.3))
    out += bl
    out.append(letters('OUT OF', 0.16, 0.02, 0, -1.9, 0.62, 0x2b2d38))
    out.append(letters('ORDER', 0.16, 0.02, 0, -1.9, 0.42, 0x2b2d38))
    sn = snow_on(out, 0.16, 0.09, 420, seed=3)
    out.append(sn)
    out += [mound(1.3, 0.9, 0.5, -1.2, -1.6, 0, seed=51, seg=12, rings=3), mound(1.0, 0.8, 0.4, 1.3, 1.2, 0, seed=52, seg=10, rings=3)]
    return out


def stakes_tape(points, seed):
    """Short stakes with barrier tape sagging between them."""
    R = random.Random(seed)
    out = []
    for i, p in enumerate(points):
        st = P(bx(0.07, 0.07, 0.95, p[0], p[1], 0, bevel=0.01), 'plank', WOOD_L, uv=0.5)
        tilt(st, rx=R.uniform(-7, 7), ry=R.uniform(-7, 7), pivot=(p[0], p[1], 0))
        out.append(st)
        if i:
            q = points[i - 1]
            pts = sag((q[0], q[1], 0.82), (p[0], p[1], 0.82), 6, 0.22)
            n = len(pts)
            vs, fs = [], []
            for k, c in enumerate(pts):
                vs += [(c.x, c.y, c.z + 0.05), (c.x, c.y, c.z - 0.05)]
            for k in range(n - 1):
                fs.append((k * 2, k * 2 + 1, k * 2 + 3, k * 2 + 2))
            t = raw(vs, fs, 'tape', angle=180)
            paint(t, M('plain'), 0xf2c21a)
            cols = (lin(0xf2c21a), lin(0x23242c))
            L = (Vector(p) - Vector(q)).length
            shade(t, lambda co, no, col: cols[int(((co - Vector((q[0], q[1], 0))).length / L) * 14) % 2])
            out.append(t)
            out.append(copy(t))
            out[-1].data.flip_normals()
    return out


def ruin_a():
    s = footing(1)
    s += joists(-4.6, -2.2, 6, 3.4, 8, 10)
    s += bricks(2.5, 1.5, 7, 0.9, 11)
    s += place(wall_stub(2), 6.7, 6.4, 0, 0)
    sg = big_sign(['FORECLOSED', 'NO REFUNDS'], 4.4, 1.7, 1.45, CREAMP, SANTA_RED, inks=(SANTA_RED, 0x2b2d38), size=(0.62, 0.24), seed=1)
    s += place(sg, 2.2, 7.5, 0, -6)
    s += stakes_tape([(-7.4, 7.2), (-7.5, 3.6), (-7.4, 0.2)], 3)
    s += [mound(1.9, 1.2, 0.45, -4.8, 6.3, 0, seed=60, seg=12, rings=3), mound(1.2, 0.9, 0.3, 6.6, -1.5, 0, seed=61, seg=10, rings=3),
          mound(1.4, 0.8, 0.25, -6.6, -5.5, 0, seed=62, seg=10, rings=2), mound(2.2, 1.5, 0.22, 0.5, 0.8, 0, seed=63, seg=12, rings=2)]
    sn = snow_on([q for i, q in enumerate(s[:60]) if i % 5 < 2], 0.1, 0.09, 260, seed=5, lump=0.015)
    prop('ruin_a', s + [sn])


def ruin_b():
    s = footing(2, gaps=0.32)
    s += joists(2.2, -3.0, 5, 3.0, -12, 20)
    s += bricks(-2.5, -1.0, 6, 0.8, 21)
    s += place(bulldozer(), -4.3, 5.6, 0, -24)
    sg = big_sign(['COMING SOON', '(TM)'], 4.2, 1.6, 1.5, 0x3aa39a, CREAMP, inks=(CREAMP, 0xffd27a), size=(0.5, 0.3), cross=False, lean=-4, seed=2)
    nv = board(1.9, 0.5, ['NEVER'], 0, 0, 0, 0xf2c21a, 0x2b2d38, 0.05, 0.36, m='plank')
    tilt(nv, ry=-9)
    sg += place(nv, 0.5, -0.12, 2.05)
    s += place(sg, 1.6, 7.6, 0, 5)
    s += tarp(2.6, 2.0, 0.3, 3.4, 2.4, 0x3f78c8, 4, 20)
    s += [mound(1.6, 1.1, 0.4, 6.4, 6.2, 0, seed=64, seg=12, rings=3), mound(1.3, 0.9, 0.28, -6.7, -2.0, 0, seed=65, seg=10, rings=3),
          mound(2.0, 1.3, 0.2, -1.0, -0.5, 0, seed=66, seg=12, rings=2), mound(1.2, 0.8, 0.25, 6.5, -5.2, 0, seed=67, seg=10, rings=2)]
    sn = snow_on([q for i, q in enumerate(s[:55]) if i % 5 < 2], 0.1, 0.09, 260, seed=6, lump=0.015)
    prop('ruin_b', s + [sn])


def ruin_c():
    s = footing(3, gaps=0.26)
    s += joists(-4.0, 1.0, 4, 2.8, 80, 30)
    s += bricks(1.0, -2.5, 8, 1.0, 31)
    # pallets of returned stock under a tarp, in the back right corner
    heap = [P(bx(1.5, 1.2, 0.5, 0, 0, 0.14, bevel=0.03), 'plank', WOOD, uv=0.8), P(bx(1.1, 1.0, 0.5, -0.1, 0.05, 0.64, bevel=0.03), 'plank', WOOD_L, uv=0.8)]
    for i in range(5):
        heap.append(plank(1.6, 0.2, 0.03, 0, -0.52 + i * 0.26, 0.1, color=0xc0a070, seed=40 + i))
    tp = tarp(2.3, 2.0, 1.2, 0, 0, 0x4f9a5a, 7, 12)
    place(tp, 0, 0, 0.02)
    heap += tp
    s += place(heap, 5.3, 5.3, 0, 12)
    sg = big_sign(['SEIZED'], 3.4, 1.3, 1.5, 0xf2c21a, 0x23242c, size=0.78, cross=False, lean=5, seed=3)
    sg += place(board(2.3, 0.4, ['BY THE BOARD'], 0, 0, 0, CREAMP, 0x2b2d38, 0.05, 0.22, m='plank'), 0, -0.02, 1.05)
    s += place(sg, 1.2, 7.6, 0, 3)
    s += stakes_tape([(7.4, 2.5), (7.5, -1.0), (7.3, -4.4)], 8)
    s += [mound(1.8, 1.2, 0.42, -5.5, 6.2, 0, seed=68, seg=12, rings=3), mound(1.2, 0.9, 0.3, -6.7, 0.5, 0, seed=69, seg=10, rings=3),
          mound(2.0, 1.4, 0.2, 2.0, 1.5, 0, seed=70, seg=12, rings=2), mound(1.3, 0.8, 0.25, -6.3, -5.6, 0, seed=71, seg=10, rings=2)]
    sn = snow_on([q for i, q in enumerate(s[:60]) if i % 5 < 2], 0.1, 0.09, 260, seed=7, lump=0.015)
    prop('ruin_c', s + [sn])


ruin_a()
ruin_b()
ruin_c()
ship('world_plots', views=((-18, 38), (150, 30)), per=1, res=820, ao_distance=1.6)
