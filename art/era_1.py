"""Era 1, The Firm: Baba Mrazica behind the big desk, Santa behind the small one, the elves outside with signs,
and a trapdoor to the market that does not exist."""
from erakit import *

start(1)
sn, rk = island(dents=steps([scr(-3.6, -7.6), scr(-6.2, -4.6), scr(-9.2, 0.4)]) + steps([scr(-3.4, -8.2), scr(-7.0, -4.8), scr(-9.4, -0.6)], 0.58) + steps([(-0.6, -0.4), (1.0, -3.4)]) + steps([(0.4, -7.6), (2.6, -6.9)]))
# the basement: a pit in the floor, front right
HX, HY, HW, HD, DEEP = 4.4, -3.9, 5.6, 4.6, 3.4
YAW = 33.0
sn = cut(sn, place(box(HW + 0.05, HD + 0.05, 9, bevel=0), (HX, HY, 0), YAW))
sn.name = 'snow'


def pit(x, y, z):
    return Matrix.Translation((HX, HY, 0)) @ Matrix.Rotation(math.radians(YAW), 4, 'Z') @ Vector((x, y, z))


def inpit(ob, x, y, z, yaw=0):
    bpy.context.view_layer.update()
    ob.matrix_world = Matrix.Translation(pit(x, y, z)) @ Matrix.Rotation(math.radians(YAW + yaw), 4, 'Z') @ ob.matrix_world
    return ob


w = [P(box(HW, 0.12, DEEP, (0, HD / 2 - 0.05, -DEEP / 2), bevel=0.01), 0x6b4a8e, 'brick'), P(box(0.12, HD, DEEP, (-HW / 2 + 0.05, 0, -DEEP / 2), bevel=0.01), 0x7a549c, 'brick'),
     P(box(0.12, HD, DEEP, (HW / 2 - 0.05, 0, -DEEP / 2), bevel=0.01), 0x5e4080, 'brick'), P(box(HW, HD, 0.1, (0, 0, -DEEP + 0.05), bevel=0.01), 0x8a5a4a, 'plank')]
inpit(join(w, 'cellar'), 0, 0, 0)
# from below: a brick cellar somebody built without a permit, with lit windows and a back door over nothing
XW, XD = HW + 0.5, HD + 0.5
ex = [P(box(XW, 0.24, 3.0, (0, sy * (XD / 2 - 0.12), -2.75), bevel=0.05), 0xc06a52, 'brick', metres=2.0) for sy in (-1, 1)]
ex += [P(box(0.24, XD, 3.0, (sx * (XW / 2 - 0.12), 0, -2.75), bevel=0.05), 0xc06a52, 'brick', metres=2.0) for sx in (-1, 1)]
ex += [P(box(XW + 0.3, XD + 0.3, 0.32, (0, 0, -4.3), bevel=0.1), 0x8d5a48, 'plank')]
fy = -XD / 2 - 0.02
for x in (-1.75, 1.75):
    ex += [P(box(1.15, 0.16, 0.95, (x, fy, -3.25), bevel=0.05), 0xf0dcb4, 'plank'), P(box(0.92, 0.2, 0.72, (x, fy, -3.25), bevel=0.02), 0xff8ae0 if x < 0 else 0x9dff7a, 'glow3')]
    ex += [P(box(0.09, 0.26, 0.76, (x + d_, fy, -3.25), bevel=0.02), 0x4a4358) for d_ in (-0.25, 0, 0.25)]
ex += [P(box(1.2, 0.16, 1.55, (0, fy, -3.35), bevel=0.05), 0xf0dcb4, 'plank'), P(box(0.95, 0.22, 1.38, (0, fy, -3.38), bevel=0.04), 0x7a3fa8, 'plank'), P(ball(0.08, (0.32, fy - 0.14, -3.4), sub=2), 0xf5b83a, 'gold'), P(box(0.5, 0.24, 0.13, (0, fy - 0.02, -2.95), bevel=0.02), 0xffd34d, 'glow3')]
ex += [P(box(1.7, 0.75, 0.14, (0, fy - 0.36, -4.16), bevel=0.04), 0xc98850, 'plank')]
ex = join(ex, 'cellar from below')
inpit(ex, 0, 0, 0)
lamp(tuple(pit(0, fy - 1.0, -3.1)), 0xffa0e8, 60, 0.4)
# frame and the two doors thrown open
f = []
for x, y, a, b in ((0, HD / 2 + 0.12, HW + 0.5, 0.26), (0, -HD / 2 - 0.12, HW + 0.5, 0.26), (-HW / 2 - 0.12, 0, 0.26, HD), (HW / 2 + 0.12, 0, 0.26, HD)):
    f.append(P(box(a, b, 0.3, (x, y, 0.12), bevel=0.06), 0xb06a3c, 'plank'))
inpit(join(f, 'frame'), 0, 0, 0.05)
for s in (-1, 1):
    d = [P(box(0.62, HD, 0.16, (s * (0.34 + 0.66 * i), 0, 0), bevel=0.04), (0xc27a44, 0xb56e3b, 0xcc8650, 0xb87240)[i], 'plank') for i in range(4)]
    d += [P(box(2.6, 0.2, 0.1, (s * 1.33, yy, -0.12), bevel=0.03), 0x6e7788, 'metal') for yy in (-1.3, 1.3)]
    d = join(d, 'door')
    d.data.transform(Matrix.Rotation(-s * math.radians(38), 4, 'Y'))
    inpit(d, s * (HW / 2 + 0.2), 0, 0.3)
# the market down there: shelves of things that glow, behind a counter
for z in (-0.95, -1.95):
    inpit(P(box(HW - 0.5, 0.5, 0.12, bevel=0.03), 0xd08a4a, 'plank'), 0.0, HD / 2 - 0.35, z)
    for i, c in enumerate((0x9dff6a, 0xff7ad0, 0x6ad8ff, 0xffd34d, 0x9dff6a, 0xff9a5a)):
        if z > -1 and i == 2:
            inpit(gift(0.62, 0xd8344a, 0xf6c044), -2.1 + i * 0.84, HD / 2 - 0.4, z + 0.06, 12)
            continue
        if z < -1 and i == 4:
            inpit(gift(0.6, 0x2f9a62, 0xfff2dc), -2.1 + i * 0.84, HD / 2 - 0.4, z + 0.06, -12)
            continue
        j = [P(cyl(0.22, 0.44, (0, 0, 0.24), seg=18, bevel=0.06), c, 'glow3'), P(cyl(0.15, 0.12, (0, 0, 0.52), seg=14), 0xc98d55)]
        inpit(join(j, 'jar'), -2.1 + i * 0.84, HD / 2 - 0.42, z + 0.04)
lamp(tuple(pit(0.2, -0.4, -0.7)), 0xff7ad8, 420, 0.5)
lamp(tuple(pit(1.6, -0.6, -2.0)), 0x9dff8a, 90, 0.4)
# ladder and the elf who was never here
lad = [P(tube([(x, 0, 0), (x, 0, 5.2)], 0.09, 10, 4), 0xe0a860, 'plank') for x in (-0.42, 0.42)] + [P(cyl(0.065, 0.95, (0, 0, 0.45 + i * 0.6), (0, math.pi / 2, 0), seg=10), 0xe0a860) for i in range(8)]
lad = join(lad, 'ladder')
lad.data.transform(Matrix.Rotation(math.radians(12), 4, 'X'))
inpit(lad, -1.5, -0.5, -DEEP + 0.1)
e = pit(-1.5, -1.35, -1.25)
elf('fixer', {'armR': (-2.4, 0, -0.15), 'foreR': (-0.5, 0, 0), 'armL': (-1.7, 0, 0.3), 'foreL': (-0.6, 0, 0), 'head': (-0.15, 0.35, 0.05), 'propL': dict(s=0.001), 'propR': dict(s=0.001)}, tuple(e), YAW + 8, 2.7, seed=4)

# the office: a floor, two walls with windows
OX, OY = -1.3, 3.4
OYAW = 33.0


def off(ob, x, y, z=0.0, yaw=0):
    bpy.context.view_layer.update()
    ob.matrix_world = Matrix.Translation((OX, OY, 0.12)) @ Matrix.Rotation(math.radians(OYAW), 4, 'Z') @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ ob.matrix_world
    return ob


def offp(x, y, z=0.0):
    return tuple(Matrix.Translation((OX, OY, 0.12)) @ Matrix.Rotation(math.radians(OYAW), 4, 'Z') @ Vector((x, y, z)))


FW, FD, WH = 11.6, 6.8, 6.0
rng = random.Random(4)
fl = [P(box(1.06, FD, 0.35, (-FW / 2 + 0.55 + i * 1.1, 0, 0.1), bevel=0.05), rng.choice((0xc98850, 0xbd7c46, 0xd4945c)), 'plank') for i in range(10)]
off(join(fl, 'floor'), 0, 0)
wall = [P(box(FW, 0.35, WH, (0, FD / 2, WH / 2 + 0.1), bevel=0.06), 0x2f8f86, 'plank'), P(box(FW + 0.3, 0.5, 0.35, (0, FD / 2, WH + 0.2), bevel=0.1), 0xc98850, 'plank'), P(box(FW, 0.45, 0.7, (0, FD / 2 - 0.03, 0.55), bevel=0.06), 0x9a5a34, 'plank'),
        P(box(0.35, FD, WH, (-FW / 2, 0, WH / 2 + 0.1), bevel=0.06), 0x2a7f7a, 'plank'), P(box(0.5, FD + 0.3, 0.35, (-FW / 2, 0, WH + 0.2), bevel=0.1), 0xc98850, 'plank'), P(box(0.45, FD, 0.7, (-FW / 2 + 0.03, 0, 0.55), bevel=0.06), 0x9a5a34, 'plank')]
off(join(wall, 'wall'), 0, 0)
off(snow([P(box(FW + 0.3, 0.6, 0.2, (0, FD / 2, WH + 0.35)), 0), P(box(0.6, FD + 0.3, 0.2, (-FW / 2, 0, WH + 0.35)), 0)], 0.35, 0.11, seed=2, tris=6000), 0, 0)
for o in list(bpy.context.scene.objects):
    if o.name.startswith('box'):
        bpy.data.objects.remove(o)
# a chart that goes the right way for her
off(join([P(box(3.4, 0.12, 2.3, bevel=0.05), 0xfff3dc)] + [P(box(0.36, 0.1, 0.35 + 0.3 * i, (-1.15 + i * 0.56, -0.08, -0.85 + (0.35 + 0.3 * i) / 2), bevel=0.02), (0x2f9a62, 0xf2b441, 0x3a6ad8, 0x8a55c8, 0xd8263a)[i]) for i in range(5)], 'chart'), 3.6, FD / 2 - 0.27, 4.0)
# her portrait of herself, gold frame
off(join([P(box(1.7, 0.16, 2.1, bevel=0.08), 0xf5b83a, 'gold'), P(box(1.35, 0.1, 1.75, (0, -0.07, 0), bevel=0.02), 0x3a6a9a), P(ball(0.42, (0, -0.1, 0.12), (1, 0.18, 1.1)), 0xd8263a), P(ball(0.27, (0, -0.16, 0.08), (1, 0.2, 1.1)), 0xf0c39c), P(ball(0.6, (0, -0.08, -0.75), (1, 0.12, 0.6)), 0x8a1f3a)], 'portrait'), -2.6, FD / 2 - 0.27, 3.9)
# window on the left wall
off(join([P(box(0.14, 2.2, 1.9, bevel=0.03), 0xffd98a, 'window')] + [P(box(0.2, 0.14, 2.0, (0.04, o_, 0), bevel=0.03), 0xfff3dc) for o_ in (-1.1, 0, 1.1)] + [P(box(0.2, 2.4, 0.14, (0.04, 0, o_), bevel=0.03), 0xfff3dc) for o_ in (-0.95, 0, 0.95)], 'window'), -FW / 2 + 0.2, 0.6, 3.1)

# THE desk
D = [P(box(6.2, 2.3, 0.32, (0, 0, 2.0), bevel=0.1, seg=3), 0xa8522c, 'plank'), P(box(5.6, 0.3, 1.8, (0, -0.85, 1.0), bevel=0.06), 0x8f4424, 'plank')]
for sx in (-1, 1):
    D.append(P(box(1.5, 1.9, 1.85, (sx * 2.1, 0, 0.95), bevel=0.08), 0x9a4a28, 'plank'))
    for z in (0.5, 1.05, 1.6):
        D.append(P(box(1.2, 0.12, 0.42, (sx * 2.1, -1.0, z), bevel=0.04), 0xb8602f, 'plank'))
        D.append(P(ball(0.09, (sx * 2.1, -1.1, z), sub=2), 0xf5b83a, 'gold'))
D.append(P(gear(0.55, 8, 0.12, (0, -1.03, 1.05), (90, 0, 0)), 0xf5b83a, 'gold'))
off(join(D, 'desk'), 0.9, 0.2, 0.28)
rng = random.Random(9)
for x, y, n in ((-2.4, 0.3, 15), (-1.65, 0.45, 8), (2.5, 0.35, 21), (1.8, -0.4, 5)):
    st = []
    for i in range(n):
        st.append(P(box(0.72, 0.95, 0.085, (rng.uniform(-0.05, 0.05) + math.sin(i * 0.4) * 0.05, rng.uniform(-0.04, 0.04), i * 0.09), (0, 0, rng.uniform(-0.14, 0.14)), bevel=0.012, seg=1), rng.choice((0xfff6e6, 0xf6ead2, 0xffffff, 0xf4d9a8))))
    off(join(st, 'papers'), 0.9 + x, 0.2 + y, 0.28 + 2.2)
off(join([P(box(0.6, 0.5, 0.3, (0, 0, 0.15), bevel=0.12), 0xd8263a), P(tube([(-0.42, 0, 0.42), (-0.25, 0, 0.54), (0.25, 0, 0.54), (0.42, 0, 0.42)], 0.09, 12, 14), 0xd8263a), P(cyl(0.16, 0.06, (0, -0.2, 0.26), (1.0, 0, 0), seg=18), 0xfff3dc)], 'phone'), 0.5, -0.45, 0.28 + 2.16, -15)
B = actor('cast_baba', {'armR': (-1.62, 0.1, 0.05), 'foreR': (-0.12, 0, 0), 'propR': (1.35, 0, 0), 'armL': (0.2, 0, 0.5), 'foreL': (-0.7, 0, -0.85), 'propL': (0.2, 0, 0.6), 'chest': (0.1, 0.3, 0.03), 'head': (0.06, -0.3, 0.06),
                        'browL': dict(r=(0, 0, 0.25), p=(0, -0.012, 0)), 'browR': dict(r=(0, 0, -0.25), p=(0, -0.012, 0)), 'mouth': dict(s=0.7)}, offp(0.9, 1.75, 0.9), OYAW, 2.35, role='b')
off(P(box(2.4, 1.3, 0.75, (0, 0, 0.37), bevel=0.06), 0xc98850, 'plank'), 0.9, 1.9, 0.27)
# Santa: demoted to the children's table
td = [P(box(1.7, 1.0, 0.14, (0, 0, 0.95), bevel=0.05), 0xf2b441, 'plank')] + [P(cyl(0.07, 0.9, (sx * 0.7, sy * 0.36, 0.47), seg=10), 0xd8263a) for sx in (-1, 1) for sy in (-1, 1)]
off(join(td, 'small desk'), -3.6, -1.65, 0.28, 0)
off(P(box(0.9, 0.8, 0.5, (0, 0, 0.25), bevel=0.06), 0x3a6ad8), -3.6, -0.55, 0.28)
S = santa('sit', offp(-3.6, -0.75, 0.0), OYAW + 6, 1.5, {'head': (0.22, 0.12, 0.05), 'armL': (-0.8, 0, 0.0), 'armR': (-0.8, 0, 0.0)})
off(letter(0.55), -3.6, -1.85, 0.28 + 1.06, 12)


# the big clock of the shift, and a chimney that never stops
off(join([P(cyl(1.15, 0.3, rot=(math.pi / 2, 0, 0), seg=48, bevel=0.08), 0xf5b83a, 'gold'), P(cyl(0.95, 0.36, rot=(math.pi / 2, 0, 0), seg=48, bevel=0.03), 0xfff8ea), P(box(0.12, 0.42, 0.7, (0, 0, 0.27), bevel=0.03), 0x2a3350), P(box(0.12, 0.42, 0.5, (0.2, 0, -0.1), (0, math.radians(118), 0), bevel=0.03), 0xd8263a)]
         + [P(box(0.09, 0.42, 0.2, (math.sin(i / 12 * math.tau) * 0.78, 0, math.cos(i / 12 * math.tau) * 0.78), (0, i / 12 * math.tau, 0), bevel=0.02), 0x2a3350) for i in range(12)], 'clock'), 0.9, FD / 2 - 0.1, WH + 1.0)
ch = off(join([P(box(1.7, 1.7, 7.3, (0, 0, 3.65), bevel=0.06), 0xb9543f, 'brick'), P(box(2.1, 2.1, 0.5, (0, 0, 7.4), bevel=0.08), 0x9a4434, 'brick'), P(box(1.95, 1.95, 0.3, (0, 0, 7.72), bevel=0.14), 0xf3f7ff, 'plain')], 'chimney'), -FW / 2 + 1.3, FD / 2 + 1.1)
smoke(tuple(Vector(offp(-FW / 2 + 1.3, FD / 2 + 1.1, 8.25))), 0.42, 4, 0.4, (0.75, 0.3), seed=3)


# the picket line
def cane_no():
    c = candy_cane(0.85, 0.075, turns=4)
    c.data.transform(Matrix.Translation((-0.12, -0.03, -0.42)))
    return [c] + no_ring()


def sleep():
    return [P(cyl(0.42, 0.06, rot=(math.pi / 2, 0, 0), seg=32), 0x3a6ad8), P(cyl(0.35, 0.08, rot=(math.pi / 2, 0, 0), seg=32), 0xffffff), P(box(0.07, 0.1, 0.3, (0, -0.03, 0.12), bevel=0.02), 0x2a3350), P(box(0.24, 0.1, 0.07, (0.1, -0.03, 0), bevel=0.02), 0x2a3350)]


def fist():
    b = [P(box(0.5, 0.12, 0.42, (0, 0, 0.12), bevel=0.05), 0xd8263a), P(box(0.34, 0.12, 0.4, (0, 0, -0.25), bevel=0.04), 0xd8263a)]
    b += [P(box(0.105, 0.16, 0.24, (-0.19 + i * 0.127, -0.03, 0.25), bevel=0.04), 0xf04a50) for i in range(4)] + [P(box(0.36, 0.18, 0.1, (0.02, -0.05, 0.06), bevel=0.04), 0xf04a50)]
    return b


def sad():
    return [P(cyl(0.45, 0.06, rot=(math.pi / 2, 0, 0), seg=36), 0xf2b441), P(ball(0.065, (-0.16, -0.05, 0.12), sub=2), 0x2a3350), P(ball(0.065, (0.16, -0.05, 0.12), sub=2), 0x2a3350),
            P(tube([(-0.2, -0.05, -0.22), (0, -0.05, -0.1), (0.2, -0.05, -0.22)], 0.04, 8, 14), 0x2a3350)]


for i, (sx, sd, yaw, role, sd_, des) in enumerate(((-8.5, -0.4, 40, 'crafter', 2, cane_no), (-6.5, -3.5, 34, 'handler', 6, fist), (-4.5, -6.6, 28, 'crafter', 11, sad))):
    a = elf(role, 'picket', on(*scr(sx, sd)), yaw, 2.9, seed=sd_)
    s = sign_board(des(), 1.55, 1.25, 2.9, (0xfff3dc, 0xffe07a, 0xbfe4ff)[i])
    h = a.at('handR')
    place(s, (h.x, h.y, h.z - 0.9), 0, 1.15, (4 - 3 * i, 7 - 5 * i, yaw - 4))
# the third shift left its sign in the snow
place(sign_board(sleep(), 1.5, 1.2, 1.6, 0xffffff), on(*scr(-9.0, 2.6), -0.3), 0, 1.0, (-6, 12, 30))
use('world_props', 'crate_stack', on(8.0, -1.6), -20, 1.25)
use('world_props', 'crate_open', on(1.0, -4.4), 50, 1.2)
use('world_props', 'sacks', on(6.8, 0.0), 30, 1.3)
elf('snitch', {'armR': (-1.25, 0, -0.1), 'foreR': (-1.15, 0.2, 0), 'propR': (1.1, 0, 0), 'chest': (0.35, 0.2, 0), 'head': (0.05, 0.5, 0.1), 'armL': (0.5, 0, 0.3)}, on(8.4, 0.6), 10, 2.6, seed=8)
tree(on(-8.6, 2.2), 4.6, 'pine_a', 1)
tree(on(7.6, 4.4), 5.2, 'pine_a', 5)
use('world_props', 'brazier', on(*scr(-5.0, -2.0)), 0, 1.6)
standard_marks()
finish()
