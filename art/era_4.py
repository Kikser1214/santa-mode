"""Era 4, Multiplayer: three Santas, one roof, one chimney. The elf in the chimney waves the flag and regrets it."""
from erakit import *

start(4)
island(dents=steps([scr(-8, -2), scr(-4, -7.6), scr(0, -8.6)], 0.62) + steps([scr(3, -8.2), scr(7.6, -4.4)], 0.62))
HX, HY = scr(0.4, 1.2)
YAW = CAM_AZ - 24                          # the ridge runs across the picture, a little turned

# the house: walls, a fat roof under a fat blanket
L, D_, WALL, RISE = 11.4, 8.4, 2.3, 3.1


def house(ob, x=0, y=0, z=0):
    bpy.context.view_layer.update()
    ob.matrix_world = Matrix.Translation((HX, HY, 0)) @ Matrix.Rotation(math.radians(YAW), 4, 'Z') @ Matrix.Translation((x, y, z)) @ ob.matrix_world
    return ob


def hp(x, y, z):
    return Matrix.Translation((HX, HY, 0)) @ Matrix.Rotation(math.radians(YAW), 4, 'Z') @ Vector((x, y, z))


w, d = L - 1.6, D_ - 1.8
gable = [(-d / 2, -0.3), (d / 2, -0.3), (d / 2, WALL), (0, WALL + RISE * (d / D_)), (-d / 2, WALL)]
b = slab(gable, w, bevel=0.06)
b.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Z'))
P(b, 0xc9604a, 'brick')
parts = [b]
for sx in (-1, 1):
    for sy in (-1, 1):
        parts.append(P(box(0.4, 0.4, WALL + 0.3, (sx * w / 2, sy * d / 2, WALL / 2 - 0.1), bevel=0.06), 0xf0dcc0, 'stone'))
# windows and a door toward us
for x, k in ((-3.4, 0), (-1.3, 0), (3.4, 0)):
    parts += [P(box(1.45, 0.2, 1.6, (x, -d / 2 - 0.02, 1.35), bevel=0.05), 0xfff3dc), P(box(1.2, 0.26, 1.35, (x, -d / 2 - 0.02, 1.35), bevel=0.02), 0xe88a26, 'glow1'), P(box(0.09, 0.34, 1.35, (x, -d / 2, 1.35), bevel=0.02), 0xfff3dc), P(box(1.2, 0.34, 0.09, (x, -d / 2, 1.4), bevel=0.02), 0xfff3dc),
              P(box(1.7, 0.5, 0.16, (x, -d / 2 - 0.1, 0.5), bevel=0.06), 0xf3f7ff)]
parts += [P(box(1.5, 0.26, 2.15, (1.1, -d / 2 - 0.02, 0.95), bevel=0.05), 0xfff3dc), P(box(1.2, 0.34, 1.95, (1.1, -d / 2 - 0.02, 0.88), bevel=0.05), 0x2f8f86, 'plank'), P(torus(0.36, 0.11, (1.1, -d / 2 - 0.26, 1.25), (math.pi / 2, 0, 0), 24, 8), 0x3aa84a), P(ball(0.1, (1.1, -d / 2 - 0.36, 0.95), sub=2), 0xd8263a), P(ball(0.07, (1.5, -d / 2 - 0.26, 0.8), sub=2), 0xf5b83a, 'gold')]
house(join(parts, 'house'))
for x in (-3.4, 3.4):
    lamp(tuple(hp(x, -d / 2 - 0.9, 1.2)), 0xffb35c, 70, 0.4)
roof = []
for sy in (-1, 1):
    ang = math.atan2(RISE, D_ / 2)
    ln = math.hypot(RISE, D_ / 2) + 0.35
    o = box(L, ln, 0.3, (0, 0, 0), bevel=0.06)
    o.matrix_world = Matrix.Translation((0, sy * D_ / 4, WALL + RISE / 2)) @ Matrix.Rotation(-sy * ang, 4, 'X')
    apply(o)
    uv_slope(o, 2.6)
    paint(o, surface('T_shingle'), 0x3f6fae)
    roof.append(o)
roof = house(join(roof, 'roof'))
sn = snow([roof], 0.55, 0.13, slope=0.4, relax=8, tris=14000, lump=0.14, seed=3)
sn.name = 'snow roof'
paint(sn, surface('T_snow'), 0xf3f7ff)
P(house(icicles((-L / 2 + 0.3, -D_ / 2 - 0.1, WALL + 0.02), (L / 2 - 0.3, -D_ / 2 - 0.1, WALL + 0.02), 22, (0.25, 0.95), 0.08, 4)), 0xbfe4ff, 'ice')

# THE chimney
CH = (0.6, -0.3)
top = WALL + RISE + 1.7
c = [P(box(1.9, 1.9, 3.6, (0, 0, top - 1.8), bevel=0.06), 0xd05a42, 'brick'), P(box(2.35, 2.35, 0.45, (0, 0, top - 0.1), bevel=0.1), 0xb04a38, 'brick')]
for sx, sy, a_, b_ in ((-1, 0, 0.36, 2.4), (1, 0, 0.36, 2.4), (0, -1, 2.4, 0.36), (0, 1, 2.4, 0.36)):
    c.append(P(box(a_, b_, 0.3, (sx * 1.0, sy * 1.0, top + 0.25), bevel=0.13, seg=3), 0xf3f7ff, 'plain'))
house(join(c, 'chimney'), *CH)
# racing elf in it: arms up, chequered flag
e = elf('crafter', 'cheer', tuple(hp(CH[0], CH[1], top - 0.95)), CAM_AZ, 2.7, seed=3, more={'mouth': dict(s=1.1)})
h = e.at('handR')
fl = flag((0, 0, 0), 1.9, 1.25, 0xffffff, 2.5, 0, 0.16, lambda u, v: 0x2a2d3a if (int(u * 6) + int(v * 4)) % 2 else 0xffffff)
place(fl, (h.x, h.y, h.z - 0.5), 0, 1.0, (0, -14, CAM_AZ + 8))


def crew(p, yaw, pitch, roll, color, suit, kit, phase, more, s=1.55, gap=2.55):
    """Sleigh, Santa and one deer, all on one leaning frame. The nose goes to -Y."""
    M = Matrix.Translation(p) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(pitch), 4, 'X') @ Matrix.Rotation(math.radians(roll), 4, 'Y') @ Matrix.Scale(s, 4)
    sl = sleigh(scale=1.0, color=color)
    sa = santa('sit', (0, 0.15, 0.42), 0, 1.0, more)
    if suit is not None:
        recolor(sa, suit)
    de = deer(kit, phase, (0, -gap, 0.1), 0, 1.0)
    rn = [P(tube([(sx * 0.3, -0.35, 1.25), (sx * 0.4, -1.3, 1.05), (sx * 0.31, -gap + 0.1, 1.2)], 0.03, 8, 16), 0x7a3a26) for sx in (-1, 1)]
    extra = [join(rn, 'reins')]
    bpy.context.view_layer.update()
    for o in [sl.ob, sa.ob, de.ob] + extra:
        o.matrix_world = M @ o.matrix_world
    return M, sa


def P3(sx, sd, z):
    return (*scr(sx, sd), z)


T_L = {'armR': (-2.5, 0, -0.35), 'foreR': (-0.7, 0, 0), 'head': (-0.1, 0.5, 0), 'chest': (0.05, 0.25, 0)}
T_R = {'armL': (-2.4, 0, 0.45), 'foreL': (-0.7, 0, 0), 'head': (-0.1, -0.5, 0), 'chest': (0.05, -0.25, 0)}
# red from the left, green from the right, blue over the top: all of them to the same hole
crew(P3(-6.7, -0.4, 6.7), CAM_AZ + 78, -9, 14, None, None, 'a', 0.10, T_R)
crew(P3(7.0, -0.6, 6.6), CAM_AZ - 74, -7, -14, (0.88, 0.95, 1.05), 0x2f9a52, 'b', 0.45, T_L)
crew(P3(4.3, -5.0, 3.5), CAM_AZ - 104, -20, -10, (0.12, 1.0, 1.15), 0x2f62d8, 'c', 0.7, T_L, 1.5)

# ammunition
rng = random.Random(6)
for i, (sx, sd, z, s) in enumerate(((-3.9, -2.0, 11.3, 0.85), (-3.3, -3.0, 6.2, 0.9), (4.3, -2.0, 11.4, 0.85), (-3.6, -4.8, 4.0, 0.95), (-0.9, -4.6, 5.4, 0.85))):
    gift(s, *GIFTS[(i * 3) % 8], P3(sx, sd, z), 0, 0.8, (rng.uniform(-50, 50), rng.uniform(-50, 50), rng.uniform(0, 90)))
for i, (sx, sd, z) in enumerate(((-2.1, -3.0, 6.9), (6.4, -2.0, 11.6), (0.3, -2.0, 12.0), (-5.2, -4.0, 5.2))):
    o = use('hero_gift', 'coal' + str(i % 3), P3(sx, sd, z), rng.uniform(0, 360), 1.35)
# what missed
gift_pile(scr(-6.6, -4.6), 4, 1.5, 3, (0.8, 1.15))
gift_pile(scr(6.8, -4.2), 3, 1.2, 5, (0.7, 1.05))
for i, (sx, sd) in enumerate(((-3.0, -7.4), (1.6, -8.0), (4.6, -6.6))):
    use('hero_gift', 'coal' + str(i % 3), on(*scr(sx, sd), 0.12), i * 70, 1.3)
use('world_props', 'snowman_intern', on(*scr(-2.4, -6.4)), CAM_AZ, 1.1)
tree(on(*scr(-8.4, 2.0)), 5.0, 'pine_a', 1)
tree(on(*scr(8.6, 1.6)), 4.6, 'pine_a', 2)
c_ = hp(CH[0], CH[1], top)
for q in ((-6.7, -0.4, 7.3), (7.0, -0.6, 7.2), (4.3, -5.0, 4.2)):
    trace([Vector(P3(*q)), c_ + Vector((0, 0, 0.4))], 'dash')
ring(c_ + Vector((0, 0, 0.4)), 1.9)
standard_marks()
finish()
