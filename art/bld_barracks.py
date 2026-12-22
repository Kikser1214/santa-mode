"""
The Barracks: where the elves sleep. Bunk caravans in mustard, tomato and pea green under green
barrel roofs, parked, then stacked, then stacked again at angles nobody signed off, with ladders,
stove pipes and washing lines strung between them.
Nodes: barracks_1/2/3 with washing lines and a flag that flap.
"""
from bld import *

reset()
ROOF, TRIMC = 0x3fae5a, 0xf4ecd8
BODY = (0xffc24a, 0xff7a5a, 0x9ad66a, 0x6ac8e8, 0xffa0c0)


def caravan(c, length=5.6, wide=2.7, h=2.2, wheels=True, seed=0, door_end=1, roof=ROOF, porch=False):
    """A bunk caravan around the origin, long side to the front (-Y), floor at z = 0."""
    add(P(walls(length, wide, h, 0, 0, 0, wob=0.03, seed=seed, taper=0.04), 'plain', c, bottom=mixc(c, 0x6a4a3a, 0.35), top=c))
    add(P(bx(length + 0.2, wide + 0.2, 0.16, 0, 0, -0.1, bevel=0.03), 'plain', TRIMC))
    prof = arc_roof(wide * 1.04, 0.95, 0.4)
    r = sweep(prof, length + 0.9, 'x', 0.05, 0.16, z=h, seed=seed)
    add(P(r, 'shingle', roof, 1.6))
    snowcap(prof, length + 0.9, 'x', 0.05, 0.5, 0, 0, h, seed)
    for s in (-1, 1):
        e = slab([(a, b) for a, b in prof[1:-1]], 0.16, bevel=0)
        e.rotation_euler.z = math.pi / 2
        e.location = (s * (length / 2 + 0.02), 0, h - 0.04)
        add(P(apply(e), 'plain', TRIMC))
    # bunk windows: two rows of small panes, somebody is always awake
    for k in range(3):
        x = -length / 2 + 1.0 + k * (length - 2.0) / 2
        window(0.9, 0.62, x, -wide / 2 - 0.05, 1.5, bars=(2, 1), sill=False, frame=TRIMC, color=WARM if (k + seed) % 3 else 0xffe9b0)
        window(0.9, 0.5, x, -wide / 2 - 0.05, 0.66, bars=(2, 1), sill=False, frame=TRIMC, color=AMBER if (k + seed) % 2 else WARM)
    porthole(0.42, -door_end * (length / 2 + 0.06), 0, 1.35, 90 * -door_end, cross=True)
    door(0.95, 1.75, door_end * (length / 2 + 0.05), 0, 0.02, 90 * door_end, color=0x2f7a56, arch=True, step=False, lamp=porch, frame=TRIMC, lit=0.3)
    if wheels:
        for sx in (-1, 1):
            for sy in (-1, 1):
                w = cyl(0.5, 0.2, (sx * length * 0.32, sy * (wide / 2 + 0.02), -0.25), rot=(math.pi / 2, 0, 0), seg=10, bevel=0.03)
                add(P(w, 'plain', 0xd6243c))
                add(P(cyl(0.16, 0.24, (sx * length * 0.32, sy * (wide / 2 + 0.03), -0.25), rot=(math.pi / 2, 0, 0), seg=6, bevel=0), 'plain', 0xffc83d))


def build(L):
    begin()
    i = L - 1
    Z0 = 0.75
    spots = [(-0.9, 0.4, Z0, 4, 0, 1)]
    if L >= 2:
        spots += [(3.3, 2.2, Z0, -84, 1, -1), (-1.4, 0.9, Z0 + 3.2, -7, 2, -1)]
    if L == 3:
        spots += [(3.0, 2.0, Z0 + 3.2, -70, 3, 1), (0.6, 1.4, Z0 + 6.4, 14, 4, 1)]
    for n, (x, y, z, yaw, ci, de) in enumerate(spots):
        with group() as g:
            caravan(BODY[ci], wheels=z < 1, seed=n + L, door_end=de, porch=(n == 0), length=5.6 if n != 4 else 5.0)
            stovepipe(-1.6 * de, 0.5, 2.9, h=1.3, lean=(0.12 * de, 0.05), smoke_size=0.35)
        g.place(x, y, z, yaw, rx=(0, 0, 2.5, -2, 3)[n], ry=(1.5, -1.5, -2, 2.5, -3)[n])
        if z > 1:   # props under the upper ones
            for sx in (-1, 1):
                p = Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Vector((sx * 2.2, -1.5, 0))
                add(P(rod((x + p.x, y + p.y, 0), (x + p.x * 0.9, y + p.y * 0.9, z - 0.05), 0.11, 5), 'plank', 0xd9a05e, 1.2))

    # front steps and the yard
    dx, dy = 2.6, -0.2
    add(P(bx(1.3, 1.2, 0.3, dx + 0.1, dy + 0.1, 0, bevel=0.04), 'plank', 0xd9a05e, 1.2), catch=True)
    add(P(bx(1.1, 0.9, 0.3, dx + 0.5, dy + 0.1, 0.3, bevel=0.04), 'plank', 0xd9a05e, 1.2))
    barrel(0.45, 1.0, -4.6, -1.6)
    crate(0.8, 4.4, -2.0, 0, 20)
    # boots outside the door
    for k in range(3):
        add(P(ball(0.16, (dx + 0.9 + k * 0.32, dy - 0.75, 0.12), scale=(0.8, 1.3, 0.8), sub=1), 'plain', (0xd6243c, 0x3fae5a, 0x3a8ee0)[k]))

    pole1 = (-5.6, -2.6)
    add(P(cy(0.1, 3.6, pole1[0], pole1[1], 0, seg=6), 'plank', 0xd9a05e, 1.2))
    washing((pole1[0], pole1[1], 3.4), (-3.4, -1.0, Z0 + 2.3), n=5, seed=1, name='wash_a')
    lights((-3.7, -1.15, Z0 + 2.25), (1.9, -0.9, Z0 + 2.25), 9, sag=0.3)
    if L >= 2:
        ladder(-3.2, -1.25, 0, Z0 + 3.2, 0, lean=0.2)
        pole2 = (6.0, -3.6)
        add(P(cy(0.1, 6.2, pole2[0], pole2[1], 0, seg=6), 'plank', 0xd9a05e, 1.2))
        washing((1.2, -0.6, Z0 + 5.4), (pole2[0], pole2[1], 6.0), n=7, seed=2, sag=0.8, name='wash_b')
        lights((-4.0, -0.6, Z0 + 5.5), (1.0, -0.7, Z0 + 5.5), 8, sag=0.3)
        lantern(4.6, -3.2, 0, post=2.0)
    if L == 3:
        ladder(4.6, 0.3, Z0 + 3.0, Z0 + 6.5, -70, lean=0.18)
        washing((3.4, 0.2, Z0 + 8.7), (pole2[0] + 0.1, pole2[1], 6.1), n=6, seed=3, sag=0.7, name='wash_c')
        # the lookout on top: a barrel, a telescope, the flag
        tz = Z0 + 6.4 + 3.1
        add(P(drum(0.9, 1.1, 0.4, 1.4, tz, r2=1.0, seg=9), 'plank', 0xd9a05e, 1.2), catch=True)
        add(P(cy(1.05, 0.14, 0.4, 1.4, tz + 1.05, seg=9), 'plain', 0xd6243c))
        flag(0.4, 1.4, tz + 1.1, h=2.4, w=1.5, color=0xd6243c)
        lights((-2.0, 0.2, Z0 + 8.7), (3.2, 2.0, Z0 + 8.7), 8, sag=0.3)
        lantern(-5.0, -3.6, 0, post=2.0)

    drifts = yard_snow([(-5.0, 1.6, 1.3, 0.5), (5.9, 3.4, 1.2, 0.5), (0.5, 3.6, 1.6, 0.5), (-4.4, -3.0, 0.9, 0.3), (6.3, -1.0, 0.9, 0.35)], L)
    return finish(f'barracks_{L}', door=(dx + 2.2, dy - 0.3, 0), snow_tris=(700, 1300, 1900)[i], snow_thick=0.3, snow_voxel=0.17, extra_snow=drifts, seed=L)


roots = [build(L) for L in (1, 2, 3)]
home = row(roots, 17)
preview('bld_barracks', roots, views=((-15, 30), (20, 45)), res=900)
home()
export('bld_barracks', roots)
