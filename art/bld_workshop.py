"""
The Workshop: the toy factory. Red brick, a teal roof, yellow gears.
Level 1 a scruffy shed with one big gear leaning on the roof; level 2 grows a front wing, a tower
and a belt that carries parcels out to the yard; level 3 is a wind-up toy of a building: a giant
key turns on the ridge, gears mesh on the gable, the stack is striped like a candy cane.
Nodes: workshop_1/2/3 with spinning gears, the key, and belt parcels.
"""
from bld import *

reset()
BRICK, TEAL, WOOD, DOOR, YEL = 0xff9a80, 0x35c8be, 0xffe0a8, 0x25925f, 0xffc83d


def build(L):
    begin()
    i = L - 1
    W, D, H, R = (7.5, 9.5, 11.5)[i], (5.5, 6.2, 7.0)[i], (2.9, 3.4, 3.8)[i], (2.5, 3.0, 3.4)[i]
    oy = (0.6, 1.6, 2.0)[i]
    fy = oy - D / 2            # front wall
    m = hall(W, D, H, R, 0, oy, axis='x', wall_color=BRICK, roof_color=TEAL, gable_color=WOOD, sag=(0.12, 0.09, 0.07)[i], seed=L, over=0.7)
    ridge = m['ridge']

    if L == 1:
        dx = -1.5
        door(1.7, 2.5, dx, fy - 0.04, 0.3, color=DOOR)
        window(1.4, 1.3, 1.7, fy - 0.04, 1.75, shutters=DOOR)
        window(1.1, 1.1, W / 2 + 0.04, oy, 1.8, 90)
        window(1.1, 1.1, -W / 2 - 0.04, oy - 0.4, 1.8, -90)
        porthole(0.5, W / 2 + 0.2, oy, H + 1.0, 90)
        chimney(1.1, 2.6, 2.3, oy + 1.0, H + 0.9, lean=(0.1, 0.05), seed=1)
        sign('TOYS', 0.62, dx, fy - 0.72, H + 0.5, rx=18, color=YEL, board=0x7a3a2a, border=TRIM, wonky=0.06)
        g = gear(1.25, 10, 0.3, color=YEL, mat_name='plain', hub=0xd6243c, spokes=4)
        spinner(g, (2.0, fy + 0.75, H + 1.25), rx=38, speed=0.8, name='gear_a')
        crate(0.9, 2.9, fy - 1.2, 0, 12)
        crate(0.7, 3.0, fy - 1.25, 0.9, -15)
        barrel(0.42, 0.95, 0.4, fy - 0.9)
        sack(0.42, -3.2, fy - 0.9, seed=2)
        gift(0.6, 0.5, 0.6, 1.6, fy - 1.5, 0, 20, 0x3a66d8)
        lights((-W / 2 - 0.5, fy - 0.72, H + 0.02), (W / 2 + 0.5, fy - 0.72, H + 0.02), 12, sag=0.35)
        ladder(-2.9, fy - 0.3, 0, H + 0.6, 0, lean=0.22)
    else:
        # the front wing with the big door, gable to the street
        ww, wp, wr = (4.4, 5.0)[i - 1], (2.8, 3.2)[i - 1], (2.7, 3.1)[i - 1]
        wx = -W / 2 + ww / 2 + 0.7
        wy = fy - wp / 2 + 0.6
        hall(ww, wp + 1.2, H, wr, wx, wy, axis='y', wall_color=BRICK, roof_color=TEAL, gable_color=WOOD, sag=0.04, seed=L + 5, over=0.6, ends=(True, False), )
        gy = wy - (wp + 1.2) / 2          # the wing's gable wall
        dx = wx
        door(2.1, 2.9, dx, gy - 0.04, 0.3, color=DOOR, double=True)
        porthole(0.55, wx, gy - 0.2, H + wr * 0.52, 0)
        sign('TOYS' if L == 2 else 'TOY WORKS', (0.6, 0.5)[i - 1], wx, gy - 0.5, H + 0.55, rx=14, color=YEL, board=0x7a3a2a, border=TRIM)
        # gears meshing on the gable
        g = gear(0.8, 9, 0.24, color=YEL, mat_name='plain', hub=0xd6243c)
        spinner(g, (wx - 1.25, gy - 0.3, H + 1.35), rx=6, speed=1.0, name='gear_a')
        g = gear(0.52, 6, 0.24, color=0xd6243c, mat_name='plain', hub=YEL, spokes=3)
        spinner(g, (wx + 1.3, gy - 0.3, H + 1.3), rx=6, speed=-1.5, name='gear_b', phase=0.4)
        # main front wall
        for k, x in enumerate((wx + ww / 2 + 1.3, wx + ww / 2 + 3.3, wx + ww / 2 + 5.3)[: 2 if L == 2 else 3]):
            window(1.3, 1.5, x, fy - 0.04, 1.9, shutters=DOOR, arch=(k == 1))
        window(1.2, 1.3, W / 2 + 0.04, oy - 0.5, 1.9, 90)
        window(1.2, 1.3, -W / 2 - 0.04, oy + 0.6, 1.9, -90)
        chimney(1.2, 3.0, -W / 2 + 1.4, oy + 1.2, H + 0.8, lean=(-0.08, 0.05), seed=1)
        # the tower at the back corner
        tr, th_ = (1.5, 1.9)[i - 1], (6.4, 8.2)[i - 1]
        tx, ty = W / 2 - 0.6, oy + D / 2 - 0.9
        tower(tr, th_, tx, ty, 0, hat_h=(2.6, 3.4)[i - 1], wall_color=BRICK, roof_color=TEAL, tip=(0.35, -0.3))
        porthole(0.55, tx, ty - tr * 1.05 - 0.02, th_ - 1.2, 0)
        window(0.8, 1.2, tx, ty - tr * 1.04 - 0.02, th_ - 3.2, arch=True)
        # the belt: out of a hatch in the roof, down to the yard
        hx, hy, hz = W / 2 - 3.0, fy + 1.3, H + 1.5
        dorm = bx(1.6, 1.4, 1.5, hx, hy, H + 0.5, bevel=0.05)
        add(P(dorm, 'plank', WOOD), catch=True)
        add(P(bx(1.9, 1.7, 0.16, hx, hy - 0.05, H + 2.0, bevel=0.03), 'plain', TRIM), catch=True)
        add(P(bx(1.0, 0.1, 0.8, hx, hy - 0.72, hz - 0.2, bevel=0), 'plain', 0x2b2d38))
        ex, ey = W / 2 - 1.6, fy - 4.4 if L == 3 else fy - 3.6
        conveyor((hx, hy - 0.8, hz), (ex, ey, 1.5), n=(4, 5)[i - 1], period=6.0)
        # where they land: a cart heaped with parcels
        add(P(bx(1.7, 1.3, 0.7, ex, ey - 0.9, 0.35, bevel=0.05), 'plank', 0xd9a05e, 1.2), catch=True)
        for s in (-1, 1):
            add(P(cyl(0.38, 0.14, (ex + s * 0.95, ey - 0.9, 0.38), rot=(0, math.pi / 2, 0), seg=10, bevel=0), 'plain', 0xd6243c))
        gift(0.7, 0.6, 0.7, ex - 0.3, ey - 0.95, 1.0, 15, 0x3a66d8)
        gift(0.6, 0.5, 0.6, ex + 0.45, ey - 0.8, 1.0, -20, 0xff3d81)
        gift(0.55, 0.5, 0.55, ex + 0.05, ey - 0.9, 1.55, 40, 0x35b070)
        lights((wx + ww / 2 + 0.2, fy - 0.72, H + 0.02), (W / 2 + 0.5, fy - 0.72, H + 0.02), 10, sag=0.35)
        lights((wx - ww / 2 - 0.3, gy - 0.5, H - 0.05), (wx + ww / 2 + 0.3, gy - 0.5, H - 0.05), 8, sag=0.3)
        crate(1.0, -W / 2 - 0.9, fy - 1.0, 0, 10)
        crate(0.75, -W / 2 - 0.85, fy - 1.0, 1.0, -12)
        barrel(0.45, 1.0, -W / 2 - 1.0, fy - 2.3)
        if L == 3:
            # the giant wind-up key on the ridge
            kx = -0.6
            add(P(cy(0.55, 0.5, kx, oy, ridge - 0.3, seg=10), 'plain', TRIM), catch=False)
            key = [cy(0.2, 1.6, 0, 0, 0, seg=7)]
            for s in (-1, 1):
                key.append(torus(0.8, 0.23, (s * 0.92, 0, 2.3), (math.pi / 2, 0, 0), 12, 6))
            key.append(bx(0.6, 0.4, 0.6, 0, 0, 1.5, bevel=0.06))
            key = P(join(key, 'key'), 'plain', YEL)
            place([key], kx, oy, ridge + 0.1)
            moving(key, (kx, oy, ridge + 0.1), 'spin', axis=(0, 0, 1), speed=1.1).name = 'key'
            # a third gear, and a candy-striped stack
            g = gear(0.42, 6, 0.24, color=0x3a8ee0, mat_name='plain', hub=YEL, spokes=3)
            spinner(g, (wx + 0.15, gy - 0.3, H + wr * 0.52 + 1.25), rx=6, speed=1.9, name='gear_c', phase=0.2)
            sx, sy = -W / 2 + 3.6, oy + D / 2 - 1.2
            for k in range(7):
                add(P(cy(0.5 - k * 0.012, 0.72, sx, sy, H + 1.2 + k * 0.7, seg=9), 'plain', 0xd6243c if k % 2 else TRIM))
            cap = cy(0.62, 0.2, sx, sy, H + 1.2 + 7 * 0.7, seg=9)
            add(P(cap, 'plain', YEL), catch=True)
            smoke(sx, sy, H + 1.2 + 7 * 0.7 + 0.8, 0.8, 7)
            chimney(1.0, 2.4, W / 2 - 4.6, oy + 1.5, H + 1.2, lean=(0.08, 0.04), seed=2)
            lantern(dx - 2.0, gy - 1.6, 0, post=2.2)
            lantern(dx + 2.0, gy - 1.6, 0, post=2.2)
            lights((tx - 1.9, ty - 1.2, th_ - 0.2), (hx, hy, H + 2.1), 9, sag=0.9)

    fd = (dx, (fy if L == 1 else gy) - 2.0, 0)
    drifts = yard_snow([(-W / 2 - 0.3, oy + D / 2 + 0.2, 1.3, 0.55), (W / 2 + 0.4, oy + D / 2 + 0.1, 1.2, 0.5), (W / 2 + 0.6, fy - 0.2, 1.0, 0.4), (-W / 2 - 0.6, fy + 0.6, 0.9, 0.35), (0.5, oy + D / 2 + 0.5, 1.5, 0.45)], L)
    return finish(f'workshop_{L}', door=fd, snow_tris=(900, 1500, 2000)[i], snow_thick=0.34, snow_voxel=0.17, extra_snow=drifts, seed=L)


roots = [build(L) for L in (1, 2, 3)]
home = row(roots, 17)
preview('bld_workshop', roots, views=((-15, 30), (20, 45)), res=900)
home()
export('bld_workshop', roots)
