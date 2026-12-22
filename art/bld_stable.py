"""
The Stable: a fat red barn under a straw-gold gambrel roof with a hay loft, and (from level 2) the
reindeer carousel that keeps them fit: a striped canopy that turns with the herd under it.
Level 1 is a small barn, a paddock and a weather vane.
Nodes: stable_1/2/3 with vane (spin), hay bale on the hoist (swing), carousel (spin), flag.
"""
from bld2 import *

reset()
RED, STRAW, WHITE_, HAY, BROWN = 0xff5040, 0xffa24a, 0xfff4e0, 0xffc068, 0xd08a50


def bale(x, y, z, yaw=0.0, s=1.0, reg=True):
    b = bx(1.1 * s, 0.62 * s, 0.52 * s, 0, 0, 0, bevel=0.07, seg=1)
    rough_up(b, 0.03, 4.0, int(x * 7 + y * 3) % 9, 2)
    out = [P(b, 'plain', HAY, top=0xffd890, bottom=0xe89a40)]
    for sx in (-0.3, 0.3):
        out.append(P(bx(0.05 * s, 0.66 * s, 0.56 * s, sx * s, 0, -0.02, bevel=0), 'plain', 0xd6243c))
    place(out, x, y, z, yaw)
    if reg:
        add(out)
        cur.catch.append(out[0])
    return out


def reindeer(c=BROWN):
    """A plump carousel reindeer facing +X, hooves at z = 0."""
    o = [ball(1, (0, 0, 0.95), scale=(0.62, 0.3, 0.34), sub=1), ball(1, (0.62, 0, 1.38), scale=(0.3, 0.2, 0.22), sub=1)]
    o.append(rod((0.4, 0, 1.0), (0.56, 0, 1.3), 0.13, 5))
    for sx in (-0.38, 0.38):
        for sy in (-0.14, 0.14):
            o.append(rod((sx, sy, 0.9), (sx + 0.1, sy, 0.0), 0.07, 4))
    body = P(join(o, 'deer'), 'plain', c, top=c, bottom=mixc(c, 0x3a2a20, 0.4))
    extra = [P(ball(0.085, (0.92, 0, 1.36), sub=1), 'plain', 0xff3b30)]
    for sy in (-1, 1):
        extra.append(P(tube([(0.56, sy * 0.1, 1.55), (0.5, sy * 0.24, 1.86), (0.62, sy * 0.36, 2.1)], 0.035, seg=3, steps=4), 'plain', 0xfff0d0))
        extra.append(P(rod((0.5, sy * 0.24, 1.86), (0.36, sy * 0.3, 2.02), 0.03, 3), 'plain', 0xfff0d0))
    extra.append(P(bx(0.34, 0.64, 0.1, -0.02, 0, 1.22, bevel=0.03), 'plain', 0x2f9e5c))
    return [body] + extra


def graze(x, y, yaw, c=BROWN, s=1.0, amp=0.16, speed=1.3, phase=0.0, cig=False, name='graze'):
    """A reindeer off duty. With `cig`: on its break."""
    d = reindeer(c)
    for o in d:
        apply(o)
    if cig:
        d.append(P(rod((0.9, -0.08, 1.24), (1.18, -0.2, 1.22), 0.035, 4), 'plain', 0xffffff))
        d.append(P(ball(0.055, (1.2, -0.21, 1.22), sub=1), 'glow3', 0xff5a1a))
    place(d, x, y, 0, yaw, s)
    moving(d, (x, y, 0.5), 'swing', axis=(-math.sin(math.radians(yaw)), math.cos(math.radians(yaw)), 0), amp=amp, speed=speed, phase=phase).name = name
    if cig:
        a = math.radians(yaw)
        smoke(x + 1.2 * s * math.cos(a), y + 1.2 * s * math.sin(a), 1.35 * s, 0.2, 2.4)


def carousel(r, x, y, n=5, tiers=1, name='carousel'):
    """Platform and post stay; the canopy, its snow and the herd go round."""
    add(P(drum(r, 0.45, x, y, 0, seg=14, rings=1), 'plain', WHITE_, bottom=0xc8b8a0, top=WHITE_))
    add(P(cy(r + 0.14, 0.2, x, y, 0.0, seg=14), 'plain', RED))
    H = 3.7
    for k in range(6):
        add(P(cy(0.34, H / 6, x, y, 0.45 + k * H / 6, seg=8), 'plain', RED if k % 2 else WHITE_))
    spin = []
    for i in range(n):
        a = i / n * math.tau
        rr = r * 0.78
        d = reindeer(BROWN if i % 2 else 0xd9a36a)
        place(d, rr * math.cos(a), rr * math.sin(a), 0.75 + (i % 2) * 0.35, math.degrees(a) + 90)
        spin += d
        spin.append(P(rod((rr * math.cos(a), rr * math.sin(a), 0.5), (rr * math.cos(a), rr * math.sin(a), H + 0.4), 0.05, 4), 'plain', 0xffb42a))
    # canopy: striped wedges, a scalloped skirt, bulbs on the rim
    stripe = lambda n, a, b: (lambda co, no, col: lin(a) if int((math.atan2(co.y, co.x) / math.tau + 1) * n + 0.5) % 2 else lin(b))
    can = facet(hat(r, 1.7, 0, 0, H + 0.3, seg=16, e=1.25, over=0.0, rings=4))
    P(can, 'plain', RED)
    for p_ in can.data.polygons:      # one colour per wedge, from the middle of the face
        c = lin(RED) if int((math.atan2(p_.center.y, p_.center.x) / math.tau + 1) * 16) % 2 else lin(WHITE_)
        for li in p_.loop_indices:
            can.data.color_attributes['Col'].data[li].color = (*c, 1)
    spin.append(can)
    skirt = lathe([(r + 0.02, H + 0.32), (r + 0.05, H - 0.1)], 16, angle=40)
    P(skirt, 'plain', 0xffb42a)
    spin.append(skirt)
    if tiers > 1:
        top = facet(hat(r * 0.45, 1.3, 0, 0, H + 1.55, seg=12, e=1.2, over=0.15, rings=3))
        P(top, 'plain', WHITE_)
        for p_ in top.data.polygons:
            c = lin(WHITE_) if int((math.atan2(p_.center.y, p_.center.x) / math.tau + 1) * 12) % 2 else lin(0x2f9e5c)
            for li in p_.loop_indices:
                top.data.color_attributes['Col'].data[li].color = (*c, 1)
        spin.append(top)
    spin.append(P(ball(0.24, (0, 0, H + (3.0 if tiers > 1 else 2.1)), sub=1), 'plain', 0xffb42a))
    cap = lathe([(r * 0.62, H + 0.3 + 1.7 * (1 - 0.6) ** 1.25 + 0.05), (r * 0.3, H + 0.3 + 1.7 * (1 - 0.29) ** 1.25 + 0.16), (0.02, H + 2.1)], 12, angle=180) if tiers == 1 else None
    if cap:
        rough_up(cap, 0.05, 1.5, 3, 2)
        spin.append(paint(cap, M('snow'), 0xe9f1fb))
    bulbs = [uvball(0.13, ((r + 0.08) * math.cos(i / 14 * math.tau), (r + 0.08) * math.sin(i / 14 * math.tau), H + 0.02), u=5, v=4) for i in range(14)]
    spin.append(P(join(bulbs, 'bulbs'), 'bulb', WARM))
    place(spin, x, y, 0)
    moving(spin, (x, y, 0), 'spin', axis=(0, 0, 1), speed=0.45).name = name
    pool(x, y, r + 2.2, WARM, 0.3)


def build(L):
    i = L - 1
    W, D, H, R = (5.6, 6.8, 7.8)[i], (6.0, 7.2, 8.2)[i], (2.9, 3.3, 3.7)[i], (2.7, 3.2, 3.7)[i]
    ox, oy = (-1.6, -2.8, -2.4)[i], (1.2, 1.8, 2.0)[i]
    fy = oy - D / 2
    m = hall(W, D, H, R, ox, oy, axis='y', wall='plain', wall_color=RED, roof_color=STRAW, gable_mat='plain', gable_color=RED, style='gambrel', sag=0.06, seed=L, over=0.55, trim=WHITE_, snow_frac=0.3)
    ridge = m['ridge']
    # white corner boards, the big door with its X, the loft with hay coming out of it
    for sx in (-1, 1):
        add(P(bx(0.28, 0.2, H, ox + sx * (W / 2 - 0.05), fy - 0.03, 0.3, bevel=0.02), 'plain', WHITE_))
    dw, dh = (2.4, 2.8, 3.2)[i], (2.5, 2.8, 3.0)[i]
    lv = door(dw, dh, ox, fy - 0.05, 0.3, color=0xc8301e, frame=WHITE_, arch=False, double=True, glow=None, mat_door='plain', lamp=True)
    for sgn in (-1, 1):
        x0, x1 = ox + sgn * 0.12, ox + sgn * (dw / 2 - 0.1)
        for za, zb in ((0.45, dh + 0.1), (dh + 0.1, 0.45)):
            add(P(rod((x0, fy - 0.3, za), (x1, fy - 0.3, zb), 0.075, 4), 'plain', WHITE_))
    sign(('UNSTABLE', 'STABLE-ISH', 'STABLE')[i], (0.62, 0.66, 0.95)[i], ox, fy - 0.75, H + 0.12, rx=18, color=0xffb43a, board=0x7a2a3a, border=WHITE_, res=1, wonky=(0.07, -0.03, 0.0)[i])
    # the loft: lamplit, stuffed with hay
    lz = H + R * 0.36
    add(P(bx(1.9, 0.2, 1.35, ox, fy - 0.02, lz, bevel=0.02), 'plain', WHITE_))
    lo = bx(1.6, 0.06, 1.1, ox, fy - 0.14, lz + 0.12, bevel=0)
    paint(lo, M('glow3'), 0xffa040)
    shade(lo, lambda c, n, q: tuple(v * 0.4 for v in q))
    add(lo)
    bale(ox - 0.35, fy - 0.2, lz + 0.05, 8, 0.85)
    bale(ox + 0.35, fy - 0.1, lz + 0.05, -14, 0.8)
    # hoist beam and the bale on the rope
    bz = H + R * 0.9
    add(P(rod((ox, fy + 0.6, bz), (ox, fy - 1.5, bz), 0.1, 5), 'plain', 0x8a5a38))
    hang = bale(0, 0, -1.05, 20, 0.75, reg=False) + [P(rod((0, 0, 0), (0, 0, -0.6), 0.025, 3), 'plain', 0xe8e0d0)]
    place(hang, ox, fy - 1.35, bz)
    moving(hang, (ox, fy - 1.35, bz), 'swing', axis=(1, 0, 0), amp=0.16, speed=1.5).name = 'hoist'
    # side windows, lights along the eaves
    for k in range(L + 1):
        y = fy + 1.4 + k * (D - 2.4) / max(1, L)
        window(1.0, 1.0, ox + W / 2 + 0.04, y, 1.8, 90, frame=WHITE_, bars=(2, 2))
        if k % 2 == 0:
            window(1.0, 1.0, ox - W / 2 - 0.04, y, 1.8, -90, frame=WHITE_, bars=(2, 2))
    garland((ox - W / 2 - 0.4, fy - 0.62, H + 0.05), (ox + W / 2 + 0.4, fy - 0.62, H + 0.05), 11, XMAS, 0.5)
    # weather vane: a running reindeer
    vx, vy, k = ox, oy + D * 0.12, (1.5, 1.9, 2.5)[i]
    add(P(cy(0.07 * k, 1.5 * k + 0.2, vx, vy, ridge - 0.2, seg=6), 'plain', 0x9aa8c8))
    add(P(ball(0.17 * k, (vx, vy, ridge + 0.45 * k), sub=1), 'plain', RED))
    vane = slab([(-0.7, 0), (-0.5, 0.25), (0.1, 0.25), (0.35, 0.55), (0.3, 0.95), (0.42, 0.72), (0.55, 0.98), (0.52, 0.62), (0.85, 0.5), (0.8, 0.36), (0.5, 0.33), (0.3, 0.1), (0.62, -0.18), (0.55, -0.27), (0.2, -0.05), (-0.35, 0), (-0.6, -0.3), (-0.85, -0.32), (-0.68, -0.1)], 0.16, bevel=0)
    arrow = slab([(-1.1, -0.06), (0.95, -0.06), (0.95, -0.2), (1.3, 0), (0.95, 0.2), (0.95, 0.06), (-1.1, 0.06), (-1.3, 0.2), (-1.3, -0.2)], 0.1, bevel=0)
    arrow.location.z = -0.5
    v = [shade(P(join([vane, apply(arrow)], 'vane'), 'glow3', 0xffa028), lambda c, n, q: tuple(v * (0.2 if abs(n.y) > 0.5 else 0.1) for v in q)), P(ball(0.1, (0.88, 0, 0.44), sub=1), 'glow3', 0xff3020)]
    place(v, vx, vy, ridge + 1.45 * k, 0, k)
    moving(v, (vx, vy, ridge + 1.45 * k), 'swing', axis=(0, 0, 1), amp=0.9, speed=0.6).name = 'vane'

    if L == 1:
        # paddock, trough, bales
        px = ox + W / 2 + 0.6
        fence([(px, fy + 0.3), (px, fy - 3.0), (px + 4.6, fy - 3.0), (px + 4.6, fy + 3.2), (px, fy + 3.2)], color=0xfff4e0)
        add(P(bx(1.8, 0.7, 0.55, px + 2.6, fy + 2.4, 0, bevel=0.05), 'plank', 0xd9a05e, 1.2), catch=True)
        bale(px + 1.2, fy - 1.6, 0, 30)
        bale(px + 2.2, fy - 1.9, 0, -10)
        bale(px + 1.7, fy - 1.75, 0.52, 12, 0.9)
        lantern(ox - W / 2 - 0.8, fy - 1.2, 0, post=2.0)
        graze(px + 2.9, fy + 0.7, 200, BROWN, 1.25)
        graze(ox - W / 2 - 0.9, fy - 2.6, -40, 0xe8aa70, 1.25, amp=0.05, cig=True, name='smoker')
    else:
        cr = (2.7, 3.3)[i - 1]
        cx, cy_ = (4.0, 4.2)[i - 1], (-2.8, -3.9)[i - 1]
        carousel(cr, cx, cy_, n=(5, 6)[i - 1], tiers=L - 1)
        bale(ox - W / 2 - 1.0, fy - 0.9, 0, 30)
        bale(ox - W / 2 - 0.9, fy - 1.9, 0, -15)
        bale(ox - W / 2 - 0.95, fy - 1.3, 0.52, 10, 0.9)
        fence([(ox + W / 2 + 0.2, fy - 0.4), (ox + W / 2 + 0.2, fy - 3.6)], color=0xfff4e0)
        graze(ox - W / 2 + (0.2, 1.0)[i - 1], fy - 2.9, -40, 0xe8aa70, 1.3, amp=0.05, cig=True, name='smoker')
        if L == 3:
            # the silo
            sx, sy = ox + W / 2 + 1.9, oy + D / 2 - 1.6
            tower(1.5, 6.6, sx, sy, 0, hat_h=1.9, wall='plain', wall_color=WHITE_, roof_color=RED, tip=(0.0, 0.0), e=1.1, band=RED, seg=12)
            for z in (1.6, 3.4, 5.2):
                add(P(cy(1.6, 0.16, sx, sy, z, seg=12), 'plain', RED))
            ladder(sx - 0.2, sy - 1.62, 0, 6.3, 0, lean=0.03)
            flag(sx, sy, 8.4, h=1.6, w=1.2, color=0xffb42a)
            garland((ox + W / 2 + 0.3, fy + 0.4, H + 0.2), (cx, cy_, 3.4), 9, XMAS, 0.5)
            lantern(ox - 2.6, fy - 1.9, 0, post=2.2)
            lantern(ox + 2.6, fy - 1.9, 0, post=2.2)

    drifts = heap([(ox - W / 2 - 0.2, oy + 0.8, 0.8, 2.0, 0.8, 0), (ox, oy + D / 2 + 0.3, W * 0.45, 0.7, 0.8, 0)], L)
    return close(f'stable_{L}', door=(ox, fy - 2.2, 0), snow_tris=(800, 1100, 1300)[i], extra_snow=drifts, seed=L)


tour('stable', build)
