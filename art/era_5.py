"""Era 5, Living Game: the letters come from the players now. The machine cannot cope, the vote is being helped along,
and the holidays debate who gets July."""
from erakit import *

start(5)
island(dents=steps([scr(-8.6, -1.6), scr(-5.4, -4.4), scr(-3.0, -5.0)], 0.62) + steps([scr(7.4, -7.0), scr(4.6, -7.4)], 0.62))
YAW = CAM_AZ - 12
MX, MY = scr(-1.6, 2.6)
M0 = Matrix.Translation((MX, MY, ground(MX, MY))) @ Matrix.Rotation(math.radians(YAW), 4, 'Z')


def m(ob, x=0, y=0, z=0):
    bpy.context.view_layer.update()
    ob.matrix_world = M0 @ Matrix.Translation((x, y, z)) @ ob.matrix_world
    return ob


def mp(x, y, z):
    return M0 @ Vector((x, y, z))


# the machine: a letterbox the size of a church
RED, DK, CREAM = 0xd8263a, 0xa81a30, 0xfff3dc
W, D_, H = 6.0, 4.6, 7.2
out = [(-W / 2, 0.8), (W / 2, 0.8), (W / 2, H)]
for i in range(1, 16):
    a = i / 16 * math.pi
    out.append((math.cos(a) * W / 2, H + math.sin(a) * W / 2 * 0.86))
out.append((-W / 2, H))
body = slab(out, D_, bevel=0.22, seg=4)
P(body, RED)
pr = [body]
rim = [(x * 1.05, z if z < 1 else z + (0.12 if z > H else 0)) for x, z in out]
for y in (-D_ / 2 + 0.1, D_ / 2 - 0.1):
    pr.append(P(slab(rim, 0.36, (0, y, 0), bevel=0.12, seg=3), DK))
pr.append(P(slab([(x * 0.9, 0.8 + (z - 0.8) * 0.955) for x, z in out], 0.2, (0, -D_ / 2 - 0.12, 0), bevel=0.06), RED))
for sx in (-1, 1):
    for sy in (-1, 1):
        pr.append(P(lathe([(0.55, 0), (0.6, 0.12), (0.4, 0.3), (0.34, 0.9)], 20, (sx * (W / 2 - 0.6), sy * (D_ / 2 - 0.6), 0)), 0xf5b83a, 'gold'))
# the mouth
pr += [P(box(4.6, 0.7, 1.5, (0, -D_ / 2 - 0.15, 6.4), bevel=0.2, seg=3), 0xf5b83a, 'gold'), P(box(4.0, 0.8, 0.95, (0, -D_ / 2 - 0.2, 6.35), bevel=0.12), 0x2b2838), P(box(4.5, 0.9, 0.2, (0, -D_ / 2 - 0.55, 7.2), (math.radians(28), 0, 0), bevel=0.07), 0xf5b83a, 'gold')]
# an envelope for a badge
pr += [P(cyl(0.95, 0.24, (0, -D_ / 2 - 0.2, 8.35), (math.pi / 2, 0, 0), seg=40, bevel=0.05), CREAM)]
m(join(pr, 'machine'))
lt = letter(1.15)
lt.data.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
m(lt, 0, -D_ / 2 - 0.36, 8.35)
# the window with gears turning behind it, dials, a pipe, a funnel, smoke
g_ = [P(box(2.7, 0.2, 2.5, (-1.35, -D_ / 2 - 0.2, 3.6), bevel=0.12), 0xf5b83a, 'gold'), P(box(2.35, 0.24, 2.15, (-1.35, -D_ / 2 - 0.22, 3.6), bevel=0.05), 0xffd98a, 'glow1')]
m(join(g_, 'hatch'))
for r_, x, z, c in ((0.72, -1.85, 3.95, 0x8a5ad0), (0.55, -0.82, 3.45, 0x2f9aa8), (0.42, -1.75, 2.92, 0xf5b83a)):
    m(gear(r_, 10, 0.26, (0, 0, 0), (90, 12, 0), c, 'plain'), x, -D_ / 2 - 0.42, z)
for i, (x, z) in enumerate(((0.75, 4.35), (1.75, 4.35))):
    m(join([P(cyl(0.42, 0.2, rot=(math.pi / 2, 0, 0), seg=28), 0xf5b83a, 'gold'), P(cyl(0.34, 0.26, rot=(math.pi / 2, 0, 0), seg=28), 0xffffff), P(box(0.06, 0.32, 0.3, (0.08, 0, 0.09), (0, math.radians(50 + 40 * i), 0), bevel=0.01), RED), P(torus(0.27, 0.03, (0, -0.13, 0), (math.pi / 2, 0, 0), 24, 6), 0xff7a4a)], 'dial'), x, -D_ / 2 - 0.25, z)
for i in range(6):
    m(P(ball(0.16, sub=2), (0xff5a4a, 0xffd24a, 0x5adf7a)[i % 3], 'glow3'), 0.62 + (i % 3) * 0.62, -D_ / 2 - 0.25, 3.45 - (i // 3) * 0.55)
pipe = [P(tube([(W / 2 - 0.1, 0.6, 5.2), (W / 2 + 1.0, 0.6, 5.2), (W / 2 + 1.3, 0.6, 6.0), (W / 2 + 1.3, 0.6, 8.8)], 0.36, 18, 30), 0xc9774a, 'metal'), P(lathe([(0.42, 0), (0.55, 0.2), (0.5, 0.25), (0.36, 0.1)], 20, (W / 2 + 1.3, 0.6, 8.75)), 0xf5b83a, 'gold')]
pipe += [P(torus(0.4, 0.09, (W / 2 + 1.3, 0.6, z), seg=24, ring=8), 0xf5b83a, 'gold') for z in (6.4, 7.8)]
m(join(pipe, 'pipe'))
smoke(tuple(mp(W / 2 + 1.35, 0.6, 9.5)), 0.5, 4, 0.75, (0.45, 0.2), seed=5)
tmp = m(slab(out, D_, bevel=0.2))
cap = snow([tmp], 0.42, 0.14, slope=0.5, relax=7, tris=9000, lump=0.1, seed=5)
cap.name = 'snow cap'
paint(cap, surface('T_snow'), 0xf3f7ff)
bpy.data.objects.remove(tmp)
# the red flag of a letterbox, up
m(join([P(box(0.2, 0.3, 2.6, (0, 0, 1.1), bevel=0.06), 0xf5b83a, 'gold'), P(box(1.5, 0.22, 0.95, (-0.6, 0, 2.2), bevel=0.08), 0x3a6ad8)], 'signal'), -W / 2 - 0.3, -D_ / 2 + 0.7, 5.6)

# the flood
rng = random.Random(12)
cols = (0xfff6e6, 0xffffff, 0xffe9c4, 0xffd9dc, 0xd8ecff, 0xe4f6d4)
seals = (0xd8263a, 0x2f9a62, 0x3a6ad8, 0x8a55c8)
L_ = []
for i in range(26):                            # out of the mouth and down
    t = rng.random()
    x = rng.gauss(0, 0.95) * (0.8 + 0.5 * t)
    y = -D_ / 2 - 0.5 - 3.0 * t ** 0.8
    z = 6.5 + 1.4 * t - 7.2 * t * t + rng.uniform(-0.3, 0.4)
    o = letter(rng.uniform(0.62, 0.95), tuple(mp(x, y, max(0.9, z))), (rng.uniform(-70, 70), rng.uniform(-50, 50), rng.uniform(0, 360)), rng.choice(cols), rng.choice(seals))
    L_.append(o)
for i in range(150):                            # the heap
    a, d = rng.random() * math.tau, rng.random() ** 0.75
    x, y = math.cos(a) * d * 3.5, -D_ / 2 - 2.9 + math.sin(a) * d * 1.9
    z = 1.75 * (1 - d) ** 0.9 * rng.uniform(0.75, 1.05) + 0.12
    w_ = mp(x, y, 0)
    o = letter(rng.uniform(0.6, 0.98), (w_.x, w_.y, ground(w_.x, w_.y) + z), (rng.uniform(-24, 24) + 30 * math.sin(a) * -(1 - d), rng.uniform(-24, 24) + 24 * math.cos(a) * (1 - d), rng.uniform(0, 360)), rng.choice(cols), rng.choice(seals))
    L_.append(o)
join(L_, 'letters')
# an elf who has been under there since Tuesday
q = mp(1.1, -D_ / 2 - 3.6, 1.35)
elf('crafter', {'armL': (-2.7, 0, 0.7), 'foreL': (-0.3, 0, 0), 'armR': (-2.6, 0, -0.75), 'foreR': (-0.35, 0, 0), 'head': (-0.3, 0.1, 0.1), 'mouth': dict(s=1.1), 'propL': dict(s=0.001), 'propR': dict(s=0.001)}, (q.x, q.y, q.z - 0.75), CAM_AZ - 5, 2.7, seed=21)

# the feeders on the left: a ladder and a sack that goes in the side
sx, sd = -7.0, -1.6
a = elf('handler', 'carry', on(*scr(sx, sd)), CAM_AZ + 120, 2.8, seed=6)
h = (a.at('handL') + a.at('handR')) / 2
sk = [P(remesh(join([ball(0.95, (0, 0, 0.9), (1, 0.92, 1.0)), ball(0.5, (0, 0, 1.75), (1, 1, 0.6))], 'sack'), 0.06, 5), 0xc79a62, 'felt'), P(torus(0.42, 0.08, (0, 0, 1.72), seg=24, ring=8), RED)]
for i in range(7):
    lr = letter(0.7, (rng.uniform(-0.28, 0.28), rng.uniform(-0.25, 0.25), 2.05 + rng.uniform(-0.05, 0.25)), (rng.uniform(50, 110), rng.uniform(-30, 30), rng.uniform(0, 180)), rng.choice(cols), rng.choice(seals))
    sk.append(lr)
place(join(sk, 'mail sack'), (h.x, h.y, h.z - 0.5), 20, 0.95)
for k_, (sx, sd, z_) in enumerate(((-8.3, -3.2, 1.0), (-6.9, -4.4, 0.8))):
    sk = [P(remesh(join([ball(0.95, (0, 0, 0.8), (1, 0.95, 0.95)), ball(0.5, (0, 0, 1.6), (1, 1, 0.6))], 'sack'), 0.06, 5), (0xc79a62, 0xb5876a)[k_], 'felt'), P(torus(0.42, 0.08, (0, 0, 1.58), seg=24, ring=8), RED)]
    for i in range(9):
        sk.append(letter(0.7, (rng.uniform(-0.3, 0.3), rng.uniform(-0.28, 0.28), 1.88 + rng.uniform(-0.05, 0.3)), (rng.uniform(50, 110), rng.uniform(-30, 30), rng.uniform(0, 180)), rng.choice(cols), rng.choice(seals)))
    place(join(sk, 'mail sack'), on(*scr(sx, sd), -0.1), 40 * k_, z_ * 1.05)
# somebody shovels it like snow
b = elf('crafter', {'armL': (-1.1, 0, -0.3), 'foreL': (-0.4, 0, 0), 'armR': (-0.9, 0, 0.3), 'foreR': (-0.6, 0, 0), 'chest': (0.25, 0.15, 0), 'head': (0.1, 0.2, 0), 'propL': dict(s=0.001), 'propR': dict(s=0.001)}, on(*scr(-3.9, -7.0)), CAM_AZ + 70, 2.8, seed=9)
h0, h1 = b.at('handR'), b.at('handL')
sv = h0 + (h1 - h0) * 0.5
d_ = Vector((*scr(1, 0.1), 0)).normalized()
tip = sv + d_ * 1.5 - Vector((0, 0, 0.75))
P(tube([tuple(sv - d_ * 0.8 + Vector((0, 0, 0.4))), tuple(sv), tuple(tip)], 0.06, 10, 12), 0xb07a48)
place(join([P(box(1.0, 1.15, 0.09, (0, 0, 0), bevel=0.04), 0x3a6ad8)] + [letter(0.75, (rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), 0.12 + 0.09 * i), (rng.uniform(-14, 14), rng.uniform(-14, 14), rng.uniform(0, 360)), rng.choice(cols), rng.choice(seals)) for i in range(6)], 'shovel'), tuple(tip + d_ * 0.45), CAM_AZ, 1.0)
for i in range(12):
    q_ = scr(rng.uniform(-3.0, 1.2), rng.uniform(-8.6, -6.0))
    letter(0.75, on(*q_, 0.08), (rng.uniform(-10, 10), rng.uniform(-10, 10), rng.uniform(0, 360)), rng.choice(cols), rng.choice(seals))

# the ballot box, being helped along
bx, by = scr(4.4, -5.2)
BB = [P(box(2.4, 1.9, 2.0, (0, 0, 1.55), bevel=0.1, seg=3), 0x3a6ad8), P(box(2.65, 2.15, 0.3, (0, 0, 2.6), bevel=0.1), 0xfff3dc), P(box(1.3, 0.28, 0.12, (0, 0, 2.74), bevel=0.02), 0x2b2838), P(box(2.9, 2.4, 0.5, (0, 0, 0.3), bevel=0.08), 0xc98850, 'plank')]
ck = [P(box(0.26, 0.14, 0.62, (-0.3, -1.0, 1.42), (0, math.radians(-42), 0), bevel=0.05), 0xffffff), P(box(0.26, 0.14, 1.2, (0.16, -1.0, 1.6), (0, math.radians(38), 0), bevel=0.05), 0xffffff)]
place(join(BB + ck, 'ballot box'), on(bx, by, -0.05), CAM_AZ - 6)
for i in range(3):
    place(P(box(0.95, 0.05, 0.75, bevel=0.01), (0xffffff, 0xffe9c4, 0xffffff)[i]), (bx - 0.2 + 0.22 * i, by, 2.95 + 0.16 * i), 0, 1, (0, 14 - 16 * i, CAM_AZ - 6))
f = elf('fixer', {'armL': (-1.7, 0, 0.0), 'foreL': (-0.3, 0, 0), 'armR': (-1.8, 0, 0.1), 'foreR': (-0.3, 0, 0), 'head': (0.0, 0.7, 0.05), 'chest': (0.15, 0, 0), 'propL': dict(s=0.001), 'propR': dict(s=0.001)}, on(*scr(6.9, -5.9), 0.75), CAM_AZ - 78, 2.8, seed=4)
use('world_props', 'crate', on(*scr(6.9, -5.9), -0.2), 20, 0.85)
h = (f.at('handL') + f.at('handR')) / 2
st = [P(box(0.95, 0.75, 0.07, (rng.uniform(-0.05, 0.05), rng.uniform(-0.05, 0.05), i * 0.075), (0, 0, rng.uniform(-0.12, 0.12)), bevel=0.01, seg=1), rng.choice((0xffffff, 0xffe9c4, 0xf4f0ff))) for i in range(14)]
place(join(st, 'ballots'), (h.x, h.y, h.z - 0.1), CAM_AZ - 78)

# the debate stage: pumpkin, egg, heart
SX, SY = scr(6.2, 2.0)
S0 = Matrix.Translation((SX, SY, ground(SX, SY))) @ Matrix.Rotation(math.radians(CAM_AZ - 24), 4, 'Z')


def st_(ob, x=0, y=0, z=0):
    bpy.context.view_layer.update()
    ob.matrix_world = S0 @ Matrix.Translation((x, y, z)) @ ob.matrix_world
    return ob


stg = [P(box(6.0, 2.9, 0.85, (0, 0, 0.42), bevel=0.08), 0xb56e3b, 'plank'), P(box(6.2, 3.1, 0.14, (0, 0, 0.88), bevel=0.05), 0xd08a4a, 'plank')]
for i in range(12):
    stg.append(P(ball(0.3, (-2.75 + i * 0.5, -1.48, 0.72), (0.85, 0.35, 1.0), sub=2), (0x8a55c8, 0xffd34d)[i % 2]))
for sx in (-1, 1):
    stg.append(P(cyl(0.12, 4.9, (sx * 2.85, 1.1, 2.6), seg=14), 0xfff3dc))
    stg.append(P(ball(0.2, (sx * 2.85, 1.1, 5.1), sub=2), 0xf5b83a, 'gold'))
st_(join(stg, 'stage'))
# holiday bunting
pts = [Vector((-2.85, 1.1, 4.9)).lerp(Vector((2.85, 1.1, 4.9)), t / 8) - Vector((0, 0, 0.9 * 4 * (t / 8) * (1 - t / 8) * 0.8)) for t in range(9)]
bn = [P(tube([tuple(p_) for p_ in pts], 0.035, 6, 30), 0x6a4a3a)]
for i in range(8):
    p_ = (pts[i] + pts[i + 1]) / 2
    bn.append(P(slab([(-0.3, 0), (0.3, 0), (0, -0.72)], 0.05, tuple(p_), bevel=0.012), (0xff8a2a, 0x8a55c8, 0xffb3d0, 0xe02a4a, 0x35a552, 0xffd34d, 0x3a9ad8, 0xffffff)[i]))
st_(join(bn, 'bunting'))


def face(x, y, z, s, mood):
    e = [P(ball(0.1 * s, (x + k * 0.24 * s, y, z), (0.8, 0.5, 1.2), sub=2), 0x23242c) for k in (-1, 1)]
    e += [P(tube([(x + k * 0.1 * s, y - 0.03, z + 0.17 * s), (x + k * 0.38 * s, y + 0.03, z + (0.30 if mood else 0.24) * s)], 0.035 * s, 8, 6), 0x23242c) for k in (-1, 1)]
    e.append(P(tube([(x - 0.2 * s, y + 0.02, z - (0.34 if mood else 0.26) * s), (x, y - 0.03, z - 0.27 * s), (x + 0.2 * s, y + 0.02, z - (0.34 if mood else 0.24) * s)], 0.035 * s, 8, 10), 0x23242c))
    return e


pk = [P(ball(0.42, (math.cos(i / 9 * math.tau) * 0.42, math.sin(i / 9 * math.tau) * 0.4, 0), (0.8, 0.8, 1.55)), 0xff8a2a) for i in range(9)] + [P(tube([(0, 0, 0.5), (0.05, 0, 0.8), (0.22, 0, 0.92)], lambda u: 0.12 - 0.04 * u, 10, 8), 0x4a8a3a)] + face(0, -0.8, 0.12, 1.15, 1)
eg = ball(0.78, (0, 0, 0), (0.88, 0.88, 1.18), sub=5)
P(eg, 0xffd0e0)
shade(eg, lambda co, no, col: lin(0x5ac8d8) if abs(co.z - 0.42 - 0.09 * math.sin(math.atan2(co.y, co.x) * 8)) < 0.1 else lin(0xffd34d) if abs(co.z + 0.5 - 0.09 * math.sin(math.atan2(co.y, co.x) * 8)) < 0.1 else col)
eg = [eg] + face(0, -0.7, 0.05, 1.0, 0)
hv = []
for i in range(40):
    t = i / 40 * math.tau
    hv.append((0.052 * 16 * math.sin(t) ** 3, 0.052 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))))
hr = [P(subsurf(slab(hv, 0.5, bevel=0.16, seg=3), 1), 0xf0304e)] + face(0, -0.34, 0.12, 1.0, 1)
for x, it, z in ((-1.95, pk, 2.62), (0, eg, 2.85), (1.95, hr, 2.8)):
    st_(join(it, 'candidate'), x, 0.1, z)
    st_(join([P(box(1.15, 0.7, 1.15, (0, 0, 0.55), bevel=0.07), 0x7a4aa8 if x < 0 else 0x2f9aa8 if x == 0 else 0xe8b030, 'plank'), P(box(1.35, 0.85, 0.13, (0, 0, 1.16), (0.16, 0, 0), bevel=0.05), 0xfff3dc), P(tube([(0.2, -0.1, 1.2), (0.2, -0.3, 1.5), (0.15, -0.45, 1.58)], 0.03, 8, 10), 0x5a6070), P(ball(0.09, (0.15, -0.47, 1.6), sub=2), 0x3a3d4a)], 'lectern'), x, -0.75, 0.9)
tree(on(*scr(-8.0, 3.8)), 4.8, 'pine_a', 1)
tree(on(*scr(4.6, 7.0)), 4.4, 'pine_a', 2)
standard_marks()
finish()
