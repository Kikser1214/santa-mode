"""
The Vault: where the money sleeps, badly guarded. Pale stone and concrete, gold on top, and a round
door taller than a house that swings, thinks about it, and swings back.
Level 1 a pillbox with a second-hand door and a piggy bank on the roof; level 2 a proper bunker with a coin;
level 3 a rotunda under a gold dome, lasers, cameras, and somebody already digging their way in.
Nodes: vault_1/2/3.
"""
from bld2 import *

reset()
STONE, CONC, GOLD, GOLD2, STEEL, STEEL2 = 0xf2e6d2, 0xdfe3ee, 0xffb42a, 0xe8821c, 0xb4c2d8, 0x7f90ac
HOT = 0xffa62a


def face_front(obs, at):
    """Parts built around Z (lathe, torus) turned so +Z looks to the front (-Y), then moved."""
    m = Matrix.Translation(at) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    for o in obs:
        apply(o)
        o.data.transform(m)
    return obs


def ring_of(n, r, z, shape):
    return [apply_at(shape(), r * math.cos(k / n * math.tau), r * math.sin(k / n * math.tau), z, k / n * 360) for k in range(n)]


def apply_at(o, x, y, z, yaw):
    place([o], x, y, z, yaw)
    return o


def wheel(R, spokes=5):
    out = [P(torus(R, R * 0.13, seg=16, ring=5), 'plain', GOLD)]
    for k in range(spokes):
        a = k / spokes * math.tau
        out.append(P(rod((0, 0, 0), (R * 1.32 * math.cos(a), R * 1.32 * math.sin(a), 0), R * 0.09, 5), 'plain', GOLD))
        out.append(P(ball(R * 0.17, (R * 1.35 * math.cos(a), R * 1.35 * math.sin(a), 0), sub=1), 'plain', 0xd6243c))
    out.append(P(cyl(R * 0.3, R * 0.4, (0, 0, 0.05), r2=R * 0.2, seg=9, bevel=0), 'plain', GOLD2))
    return out


def vault_door(R, x, y, z, rest=-0.7, amp=0.55, speed=0.42, bars=True):
    """Frame, glowing room behind it, and the leaf on its hinge (left). y = front of the wall."""
    # the room: a bright hole, hottest low down where the gold is
    disc = lathe([(R, 0), (R * 0.72, 0.001), (R * 0.4, 0.002), (0.001, 0.003)], 20, angle=180)
    paint(disc, M('glow3'), HOT)
    shade(disc, lambda c, n, q: tuple(v * (0.16 + 0.62 * (1 - min(1, math.hypot(c.x, c.y + R * 0.25) / (R * 1.1)))) for v in q))
    face_front([disc], (x, y - 0.06, z))
    add(disc)
    fr = [P(lathe([(R * 1.0, 0.02), (R * 1.0, 0.36), (R * 1.08, 0.44), (R * 1.24, 0.4), (R * 1.3, 0.2), (R * 1.3, -0.1)], 28, angle=40), 'plain', STEEL)]
    for k in range(12):
        a = (k + 0.5) / 12 * math.tau
        fr.append(P(cy(R * 0.05, 0.12, R * 1.16 * math.cos(a), R * 1.16 * math.sin(a), 0.4, seg=6), 'plain', GOLD))
    face_front(fr, (x, y, z))
    add(fr)
    if bars:   # what it is all about
        gold_stack(x + R * 0.28, y - 0.45, z - R * 0.86, 3, 3, R * 0.27)
    # the leaf
    T = 0.26 * R
    leaf = [P(lathe([(R * 0.9, 0), (R * 0.97, T * 0.3), (R * 0.97, T * 0.75), (R * 0.9, T), (R * 0.72, T)], 26, angle=35), 'plain', STEEL)]
    leaf.append(P(lathe([(R * 0.72, T * 0.98), (R * 0.68, T * 1.14), (R * 0.58, T * 1.14), (R * 0.54, T * 0.98)], 26, angle=35), 'plain', GOLD))
    leaf.append(P(lathe([(R * 0.55, T), (R * 0.4, T * 1.05), (R * 0.36, T * 1.3), (0.001, T * 1.34)], 20, angle=35), 'plain', STEEL2))
    leaf.append(P(lathe([(0.001, 0.0), (R * 0.9, 0.0)], 26, angle=35), 'plain', STEEL2))
    for k in range(8):
        a = (k + 0.5) / 8 * math.tau
        leaf.append(P(cy(R * 0.075, T * 0.2, R * 0.82 * math.cos(a), R * 0.82 * math.sin(a), T, seg=7), 'plain', GOLD))
        leaf.append(P(rod((R * 0.85 * math.cos(a), R * 0.85 * math.sin(a), T * 0.5), (R * 1.07 * math.cos(a), R * 1.07 * math.sin(a), T * 0.5), R * 0.055, 6), 'plain', 0xf4f1ea))
    face_front(leaf, (x, y - 0.42, z))
    hx = x - R * 1.12
    for sg in (-1, 1):
        leaf.append(P(bx(R * 0.5, T * 0.7, R * 0.2, hx + R * 0.2, y - 0.42 - T * 0.5, z + sg * R * 0.42 - R * 0.1, bevel=0.03), 'plain', GOLD2))
        add(P(cy(R * 0.09, R * 0.34, hx, y - 0.42 - T * 0.5, z + sg * R * 0.42 - R * 0.17, seg=8), 'plain', STEEL2))
    d = moving(leaf, (hx, y - 0.42 - T * 0.5, z), 'swing', axis=(0, 0, 1), rest=rest, amp=amp, speed=speed)
    d.name = 'vault_door'
    wx, wy = x, y - 0.42 - T * 1.55
    w = face_front(wheel(R * 0.33), (wx, wy, z))
    m = moving(w, (wx, wy, z), 'spin', axis=(0, 1, 0), speed=1.6)
    m.name = 'wheel'
    ride(m, d)
    pool(x + R * 0.4, y - R * 1.1, R * 2.0, HOT, 0.55)
    return d


def bar(s, x, y, z, yaw=0.0, c=GOLD):
    o = bx(s * 2.1, s, s * 0.62, 0, 0, 0, bevel=0)
    for v in o.data.vertices:
        if v.co.z > 0:
            v.co.x *= 0.84
            v.co.y *= 0.72
    apply(o)
    place([o], x, y, z, yaw)
    return P(o, 'plain', c)


def gold_stack(x, y, z, n, layers, s=0.42, yaw=0.0):
    out = []
    for k in range(layers):
        m = n - k
        for i in range(m):
            o = bar(s, 0, (i - (m - 1) / 2) * s * 1.08, k * s * 0.63, 0, (GOLD, 0xffc05a, 0xf08a18)[(i + k) % 3])
            out.append(o)
    place(out, x, y, z, yaw)
    return add(out)


def pallet(x, y, yaw=0.0, n=3, layers=3, s=0.5):
    with group() as g:
        add(P(bx(2.5 * s, 3.9 * s, 0.22, 0, 0, 0, bevel=0.02), 'plank', 0xffc890, 1.2))
        gold_stack(0, 0, 0.22, n, layers, s)
    g.place(x, y, 0, yaw)


def coin(R, x, y, z, name='coin', speed=0.7, kind='spin', **kw):
    """The big one. Stands on its edge at height z."""
    T = R * 0.2
    out = [P(lathe([(0.001, -T * 0.7), (R * 0.8, -T * 0.7), (R * 0.84, -T), (R * 0.97, -T), (R, -T * 0.8), (R, T * 0.8), (R * 0.97, T), (R * 0.84, T), (R * 0.8, T * 0.7), (0.001, T * 0.7)], 26, angle=35), 'plain', GOLD)]
    shade(out[0], lambda c, n, q: q if math.hypot(c.x, c.y) > R * 0.82 else tuple(a * b for a, b in zip(q, (0.95, 0.62, 0.35))))
    face_front(out, (0, 0, 0))
    for yaw in (0, 180):
        t = letters('$', R * 1.75, 0.16, 0xffc030, 'glow3', None, 1)
        shade(t, lambda c, n, q: tuple(v * 0.62 for v in q))
        t.location.y = -T * 0.75
        place([t], 0, 0, 0, yaw)
        out.append(t)
    place(out, x, y, z + R)
    m = moving(out, (x, y, z), kind, axis=(0, 0, 1), speed=speed, **kw)
    m.name = name
    return m


def camera(x, y, z, yaw=0.0, phase=0.0, s=1.0):
    add(P(rod((x, y, z - 0.75 * s), (x, y, z), 0.07 * s, 5), 'plain', STEEL2))
    out = [P(bx(0.5 * s, 1.05 * s, 0.44 * s, 0, -0.15 * s, 0, bevel=0.05), 'plain', 0xf4f6fb)]
    out.append(P(bx(0.62 * s, 1.0 * s, 0.07 * s, 0, -0.3 * s, 0.46 * s, bevel=0), 'plain', 0xd6243c))
    out.append(P(cyl(0.18 * s, 0.24 * s, (0, -0.76 * s, 0.22 * s), (math.pi / 2, 0, 0), seg=8, bevel=0), 'plain', DARK))
    out.append(P(ball(0.11 * s, (0, -0.9 * s, 0.22 * s), sub=1), 'glow3', RED))
    place(out, 0, 0, 0, yaw)
    place(out, x, y, z)
    m = moving(out, (x, y, z), 'swing', axis=(0, 0, 1), amp=0.75, speed=0.8, phase=phase)
    m.name = 'camera'


def sandbags(cx, cy_, r, a0, a1, layers=3, s=0.42, seed=0):
    rng = random.Random(seed)
    obs = []
    n = max(2, int(abs(math.radians(a1 - a0)) * r / (s * 1.75)))
    for k in range(layers):
        m = n - (k % 2)
        for i in range(m):
            a = math.radians(a0 + (a1 - a0) * (i + 0.5 + 0.5 * (k % 2)) / n)
            o = uvball(s, (0, 0, 0), (0.62, 1.08, 0.48), u=7, v=4)
            o.rotation_euler.z = a + rng.uniform(-0.12, 0.12)
            o.location = (cx + r * math.cos(a), cy_ + r * math.sin(a), s * 0.42 + k * s * 0.76)
            obs.append(P(apply(o), 'plain', rng.choice((0xe8cf9a, 0xd9bd84, 0xf2dcae))))
    return add(join(obs, 'sandbags'), catch=False)


def lasers(pts, zs=(0.45, 0.95, 1.45)):
    """Red beams between posts, blinking: something is worth guarding."""
    seg = []
    for i, (x, y) in enumerate(pts):
        add(P(bx(0.24, 0.24, 1.8, x, y, 0, bevel=0.03), 'plain', STEEL2))
        add(P(bx(0.3, 0.3, 0.14, x, y, 1.8, bevel=0.02), 'plain', 0xd6243c))
        if i < len(pts) - 1:
            seg += [((x, y, z), (*pts[i + 1], z)) for z in zs]
    m = moving(lines(seg, 0.032, RED), (pts[0][0], pts[0][1], 1), 'blink', period=2.6, duty=0.8, hide=1)
    m.name = 'lasers'


def tunnel(x, y, yaw=0.0):
    """Somebody is already digging."""
    with group() as g:
        rim = torus(0.95, 0.42, (0, 0, 0.02), seg=12, ring=5)
        rough_up(rim, 0.14, 1.6, 3, 2)
        add(P(rim, 'plain', 0xa8714a))
        add(P(cy(0.95, 0.06, 0, 0, 0.03, seg=12), 'plain', 0x3a2a30))
        hp = lathe([(1.0, -0.05), (0.75, 0.3), (0.35, 0.72), (0.001, 0.85)], 9, (1.75, 0.5, 0), angle=180)
        add(P(rough_up(hp, 0.12, 1.5, 5, 2), 'plain', 0xb87c50))
        add(P(rod((1.75, 0.45, 0.6), (2.1, 0.1, 1.9), 0.06, 5), 'plain', 0xe0a868))
        e = elf(0, 0, -0.62, 0, 1.15, 0x8affb4, 0xffc83d, pose='down')
        e.append(P(ball(0.15, (0, -0.4, 1.28), sub=1), 'glow3', 0xfff0b0))
        digger = moving(e, (0, 0, -0.5), 'bob', axis=(0, 0, 1), amp=0.42, speed=1.5)
        digger.name = 'digger'
        sign('NOT A TUNNEL', 0.34, -0.2, -1.55, 0.95, rx=12, color=0x4a2a1a, mat_name='plain', board=0xffd9a0, pad=0.14, res=1)
        for sx in (-0.9, 0.6):
            add(P(rod((sx, -1.5, 0), (sx, -1.5, 0.75), 0.06, 4), 'plain', 0xe0a868))
    g.place(x, y, 0, yaw)


def coins_spill(x, y, r, h, n, seed=0):
    hp = lathe([(r, -0.04), (r * 0.7, h * 0.35), (r * 0.35, h * 0.8), (0.001, h)], 11, angle=180)
    rough_up(hp, 0.07, 2.5, seed, 2)
    hp.location = (x, y, 0)
    add(P(apply(hp), 'plain', GOLD))
    rng = random.Random(seed)
    for k in range(n):
        a, q = rng.random() * math.tau, r * (0.35 + 1.0 * rng.random())
        zz = max(0.03, h * (1 - q / r) + 0.05)
        o = cyl(0.2, 0.06, (x + q * math.cos(a), y + q * math.sin(a), zz), (rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5), 0), seg=7, bevel=0)
        add(P(o, 'plain', rng.choice((0xffc860, GOLD, 0xf59020))))


def guard(x, y, yaw):
    """A snowman with a tin hat. He takes it seriously; nobody else does."""
    with group() as g:
        add(paint(fused([(0, 0, 0.55, 0.72), (0, 0, 1.4, 0.5), (0, 0, 2.02, 0.36)], 0.13, 260), M('snow'), 0xf2f7ff))
        add(P(cyl(0.08, 0.5, (0, -0.5, 2.0), (math.pi / 2, 0, 0), r2=0.01, seg=5, bevel=0), 'plain', 0xff8a2a))
        h = lathe([(0.5, 2.16), (0.44, 2.22), (0.36, 2.42), (0.16, 2.56), (0.001, 2.58)], 10, angle=60)
        add(P(h, 'plain', 0x4f9a5a), catch=True)
        for sx in (-1, 1):
            add(P(ball(0.05, (sx * 0.13, -0.32, 2.1), sub=1), 'plain', DARK))
            add(P(ball(0.07, (0, -0.68 + abs(sx - 1) * 0.1, 0.8 + (sx + 1) * 0.3), sub=1), 'plain', DARK))
        cane = tube([(0.62, -0.35, 0.2), (0.62, -0.35, 1.7), (0.62, -0.25, 2.05), (0.62, 0.05, 2.05), (0.62, 0.12, 1.8)], 0.08, seg=5, steps=12)
        P(cane, 'plain', 0xffffff)
        shade(cane, lambda c, n, q: lin(0xd6243c) if int((c.z + c.y) * 4.0) % 2 else q)
        add(cane)
        add(P(rod((0.35, -0.1, 1.5), (0.62, -0.33, 1.3), 0.05, 4), 'plain', 0x8a5a38))
    g.place(x, y, 0, yaw)


def piggy(x, y, z, s=1.0, yaw=0.0):
    out = [P(uvball(1.0, (0, 0, 1.15), (1.35, 1.0, 0.98), u=16, v=10), 'plain', 0xff9ac0)]
    out.append(P(cyl(0.4, 0.4, (1.4, 0, 1.15), (0, math.pi / 2, 0), r2=0.36, seg=10, bevel=0.05), 'plain', 0xff7aa8))
    for sy in (-1, 1):
        out.append(P(ball(0.07, (1.61, sy * 0.14, 1.15), sub=1), 'plain', 0x8a2a50))
        out.append(P(ball(0.1, (1.06, sy * 0.5, 1.52), sub=1), 'plain', DARK))
        ear = cyl(0.26, 0.5, (0.72, sy * 0.55, 2.0), (sy * -0.35, 0.3, 0), r2=0.04, seg=5, bevel=0)
        out.append(P(ear, 'plain', 0xff7aa8))
        for sx in (-0.7, 0.7):
            out.append(P(cy(0.26, 0.5, sx, sy * 0.5, 0, r2=0.3, seg=8), 'plain', 0xff86b2))
    out.append(P(tube([(-1.3, 0, 1.3), (-1.55, 0.1, 1.5), (-1.65, -0.1, 1.3), (-1.8, 0, 1.55)], 0.06, seg=4, steps=8), 'plain', 0xff7aa8))
    out.append(P(bx(0.75, 0.16, 0.06, 0, 0, 2.1, bevel=0), 'plain', 0x8a2a50))
    place(out, x, y, z, yaw, s)
    add(out)
    c = coin(0.62 * s, 0, 0, 0, kind='bob', speed=1.3, amp=0.35 * s)
    c['axis'] = [0.0, 0.0, 1.0]
    c.location = (x, y, z + 1.75 * s)
    c.name = 'coin'


def parapet(w, d, x, y, z, color=STONE, h=0.5, t=0.4, m='stone'):
    for (ww, dd, px, py) in ((w, t, x, y - d / 2 + t / 2), (w, t, x, y + d / 2 - t / 2), (t, d, x - w / 2 + t / 2, y), (t, d, x + w / 2 - t / 2, y)):
        add(P(bx(ww, dd, h, px, py, z, bevel=0.05), m, color), catch=True)


def level1():
    ox, oy = -0.8, 1.6
    W, D, H = 6.4, 5.0, 3.0
    fy = oy - D / 2
    block(W, D, H, ox, oy, 0, 'plaster', CONC, taper=-0.05, seed=3, wob=0.12, bevel=0.3, bottom=0xa8a8c0)
    add(P(bx(W + 0.5, D + 0.6, 0.45, ox, oy, H - 0.05, bevel=0.14), 'stone', STONE), catch=True)
    # the door came off something much bigger
    R = 1.55
    block(4.0, 1.0, 3.9, ox + 0.5, fy - 0.2, 0, 'stone', STONE, seed=5, wob=0.08, bevel=0.2, catch=True)
    vault_door(R, ox + 0.5, fy - 0.72, 2.0, rest=-0.55, amp=0.42)
    add(P(rod((ox + 3.6, fy - 2.6, 0), (ox + 2.6, fy - 0.75, 2.9), 0.13, 5), 'plank', 0xffc890, 1.0))
    window(0.9, 0.6, ox + W / 2 + 0.02, oy, 2.0, 90, color=AMBER, bars=(4, 1), frame=STEEL)
    window(0.9, 0.6, ox - W / 2 - 0.02, oy, 2.0, -90, color=AMBER, bars=(4, 1), frame=STEEL)
    sign('VAULT-ISH', 0.5, ox + 0.5, fy - 0.85, 4.35, rx=16, color=GOLDL, board=0x5a3a2a, border=GOLD, res=1, wonky=0.05)
    piggy(ox + 0.1, oy + 0.4, H + 0.42, 1.12, -28)
    stovepipe(ox - 2.3, oy + 1.6, H + 0.3, h=1.3, color=STEEL)
    sandbags(ox - 3.0, fy - 2.4, 1.7, 180, 320, 2, 0.42, 2)
    guard(ox - 2.9, fy - 2.3, 10)
    pallet(4.2, 0.4, 12, 2, 2, 0.46)
    camera(ox + W / 2 - 0.1, fy + 0.2, H + 1.3, 20)
    fringe((ox - W / 2, fy - 0.32, H), (ox - 1.6, fy - 0.32, H), 7, 2)
    drifts = heap([(ox - W / 2 - 0.2, oy + 0.6, 0.9, 1.8, 0.8, 0), (ox, oy + D / 2 + 0.2, 2.8, 0.9, 0.8, 0), (ox + W / 2 + 0.3, oy + 1.5, 0.9, 1.4, 0.7, 0)], 1)
    return close('vault_1', door=(ox + 0.8, fy - 3.2, 0), snow_tris=700, extra_snow=drifts, seed=1)


def rotunda(x, y, r, h, seg=20, butt=8, dome_r=None, dome_h=0.8, lit=0.16, up=1.2):
    """A drum with buttresses, a lit collar and the gold dome. Returns the top."""
    add(P(drum(r * 1.08, 0.7, x, y, 0, seg=seg, rings=1), 'stone', 0xd2c8bc))
    add(P(drum(r, h, x, y, 0, r2=r * 0.95, seg=seg, rings=2), 'plaster', CONC))
    for k in range(butt):
        a = (k + 0.5) / butt * math.tau
        o = block(1.0, 0.95, h + 0.2, 0, 0, 0, 'stone', STONE, taper=-0.12, wob=0.0, bevel=0.12, edge=3)
        place([o], x + r * 1.02 * math.cos(a), y + r * 1.02 * math.sin(a), 0, math.degrees(a) + 90)
        cur.catch.append(o)
    add(P(drum(r * 1.12, 0.42, x, y, h - 0.05, seg=seg, rings=1), 'stone', STONE), catch=True)
    dr = dome_r or r * 0.76
    add(P(drum(dr, up, x, y, h + 0.3, seg=seg, rings=1), 'plaster', CONC))
    n = 12
    for k in range(n):     # slits of light around the collar
        a = k / n * math.tau + 0.13
        o = bx(dr * 0.26, 0.1, up * 0.52, 0, 0, 0, bevel=0)
        place([o], x + (dr + 0.02) * math.cos(a), y + (dr + 0.02) * math.sin(a), h + 0.3 + up * 0.26, math.degrees(a) + 90)
        add(P(o, 'glow3', 0xff9a24))
    z = h + 0.3 + up
    add(P(cy(dr * 1.1, 0.26, x, y, z - 0.05, seg=seg), 'plain', GOLD))
    d = dome(dr * 1.02, x, y, z + 0.16, dome_h, seg=24, rings=7)
    P(d, 'plain', GOLD)
    shade(d, lambda c, nn, q: tuple(v * (0.8 + 0.2 * math.cos(12 * math.atan2(c.y - y, c.x - x))) * f for v, f in zip(q, (1, 0.93, 0.8))))
    add(d)
    for k in range(6):
        a = k / 6 * math.pi
        pts = [(x + dr * 1.05 * math.cos(b) * math.cos(a), y + dr * 1.05 * math.cos(b) * math.sin(a), z + 0.16 + dr * 1.05 * dome_h * math.sin(b)) for b in (0, math.pi / 4, math.pi / 2, 3 * math.pi / 4, math.pi)]
        add(P(tube(pts, 0.11, seg=4, steps=12, caps=False), 'plain', GOLD2))
    # snow only clings to the crown, a little to one side
    cap_ = lathe([(dr * 0.62, dr * dome_h * 0.8), (dr * 0.42, dr * dome_h * 0.94), (0.001, dr * dome_h * 1.04)], 12, angle=180)
    warp(cap_, lambda c: Vector((c.x * (1 + 0.25 * math.sin(3 * math.atan2(c.y, c.x))) + 0.1, c.y * (1 + 0.2 * math.cos(2 * math.atan2(c.y, c.x))), c.z)))
    cap_.location = (x, y, z + 0.18)
    catcher(apply(cap_))
    return z + 0.16 + dr * 1.02 * dome_h


def gatehouse(w, d, h, x, fy, R, zc, seed, text_, size):
    y = fy + d / 2
    block(w, d, h, x, y, 0, 'stone', STONE, taper=-0.05, seed=seed, wob=0.06, bevel=0.25, bottom=0xb8aeb8)
    add(P(bx(w + 0.5, d + 0.4, 0.5, x, y, h - 0.05, bevel=0.1), 'plaster', CONC), catch=True)
    n = 5
    for k in range(n):
        px = x - w / 2 + 0.45 + (w - 0.9) * k / (n - 1)
        hh = 0.65 + (0.55 if k == n // 2 else 0)
        add(P(bx(0.95, 0.8, hh, px, y - d / 2 + 0.3, h + 0.4, bevel=0.08), 'stone', STONE), catch=True)
    vault_door(R, x, fy + 0.02, zc)
    sign(text_, size, x, fy - 0.42, h + 0.32, rx=18, color=GOLDL, board=0x4a3550, border=GOLD, res=1)


def level2():
    x = 0.4
    top = rotunda(x, 2.9, 3.9, 3.2, butt=8, dome_h=0.72, up=0.8)
    add(P(cy(0.55, 0.5, x, 2.9, top - 0.15, r2=0.4, seg=8), 'plain', GOLD2))
    coin(1.35, x, 2.9, top + 0.35)
    fy = -2.3
    gatehouse(5.6, 2.6, 5.2, x, fy, 1.95, 2.55, 7, 'VAULT', 0.75)
    camera(x + 2.7, fy + 0.4, 6.5, 15, 0.0)
    camera(x - 2.7, fy + 0.4, 6.5, -15, 1.6)
    stovepipe(x + 2.6, 4.6, 3.4, h=1.4, color=STEEL)
    pallet(5.6, -2.9, 8, 3, 3, 0.5)
    lasers([(4.3, -4.6), (7.0, -4.6), (7.0, -1.3)])
    sandbags(-4.6, -4.4, 1.8, 175, 330, 3, 0.42, 4)
    guard(-4.4, -4.1, 12)
    coins_spill(x + 1.1, fy - 1.3, 0.9, 0.45, 9, 3)
    lantern(x + 3.1, fy - 1.2, 0, post=2.2)
    sign('NO WITHDRAWALS', 0.4, -3.4, -6.7, 0.95, rx=14, color=0xff9a2a, board=0x7a1434, border=0xf4f1ea, pad=0.16, res=1)
    for sx in (-4.8, -2.0):
        add(P(rod((sx, -6.65, 0), (sx, -6.65, 0.75), 0.07, 4), 'plain', STEEL2))
    drifts = heap([(-4.0, 3.4, 1.0, 2.0, 0.8, 0), (0.4, 6.9, 2.8, 0.8, 0.8, 0), (4.8, 3.6, 1.0, 1.8, 0.8, 0)], 2)
    return close('vault_2', door=(x + 0.6, fy - 3.6, 0), snow_tris=1000, extra_snow=drifts, seed=2)


def level3():
    x = 0.3
    ry = 2.35
    top = rotunda(x, ry, 4.75, 4.2, seg=24, butt=10, dome_h=0.8, up=1.3)
    # the crown: a pedestal with lamps, and the coin
    add(P(lathe([(1.1, 0), (0.95, 0.25), (0.6, 0.4), (0.5, 0.75), (0.75, 0.9), (0.001, 0.95)], 10, (x, ry, top - 0.25), angle=40), 'plain', GOLD2))
    coin(1.95, x, ry, top + 0.72)
    fy = -3.1
    gatehouse(7.4, 3.0, 6.7, x, fy, 2.55, 3.2, 9, 'VAULT', 1.0)
    # corner turrets with gold hats
    for sg in (-1, 1):
        tx = x + sg * 4.0
        add(P(drum(0.95, 7.4, tx, fy + 1.0, 0, r2=0.88, seg=10, rings=2), 'plaster', CONC))
        add(P(cy(1.12, 0.3, tx, fy + 1.0, 7.3, seg=10), 'stone', STONE))
        add(P(hat(1.0, 1.9, tx, fy + 1.0, 7.6, seg=10, tip=(0.2 * sg, -0.1), over=0.35), 'plain', GOLD))
        add(P(ball(0.2, (tx + 0.2 * sg, fy + 0.9, 9.55), sub=1), 'glow3', RED))
        for z in (3.2, 5.6):
            add(P(bx(0.3, 0.1, 0.9, tx, fy + 0.06, z, bevel=0), 'glow3', 0xff9a24))
    camera(x + 4.0, fy - 0.15, 7.15, 22, 0.0, 1.15)
    camera(x - 4.0, fy - 0.15, 7.15, -22, 1.6, 1.15)
    chimney(1.0, 2.4, x + 3.4, ry + 2.6, 4.3, lean=(0.1, 0.05), color=0xffffff, mat_name='stone', smoke_size=0.6)
    pallet(6.2, -3.2, 6, 4, 4, 0.52)
    lasers([(4.6, -5.4), (7.7, -5.4), (7.7, -1.2)], (0.5, 1.0, 1.5))
    sandbags(-4.9, -5.0, 1.8, 170, 335, 3, 0.42, 4)
    guard(-4.7, -4.6, 14)
    coins_spill(x + 1.6, fy - 1.7, 1.25, 0.65, 14, 3)
    tunnel(-6.3, -1.4, 0)
    lantern(x + 3.7, fy - 2.6, 0, post=2.3)
    lantern(x - 2.9, fy - 3.6, 0, post=2.3)
    sign('NO WITHDRAWALS', 0.46, 3.6, -7.1, 1.0, rx=14, color=0xff9a2a, board=0x7a1434, border=0xf4f1ea, pad=0.16, res=1)
    for sx in (2.0, 5.2):
        add(P(rod((sx, -7.05, 0), (sx, -7.05, 0.75), 0.07, 4), 'plain', STEEL2))
    drifts = heap([(-5.0, 4.0, 0.9, 2.0, 0.9, 0), (0.3, 7.1, 3.0, 0.65, 0.9, 0), (5.7, 3.8, 1.0, 1.9, 0.9, 0)], 3)
    return close('vault_3', door=(x + 0.9, fy - 4.2, 0), snow_tris=1200, extra_snow=drifts, seed=3)


tour('vault', lambda L: (level1, level2, level3)[L - 1]())
