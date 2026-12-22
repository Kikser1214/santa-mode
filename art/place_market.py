"""
Plot 1: the Christmas market. Nobody is happy to be here and business is excellent.
  market        three stalls round a square, tables, fairy lights. Front = -Y.
  rotor         the propeller on top of the big wooden pyramid
  tier0, tier1  its two turning floors with their passengers
  ladle         stirs the red stuff
  seller        behind the red counter                      (bobs)
  seller2       behind the green one                        (bobs)
  drinker, drinker_arm   an elf with a mug, used three times (the arm lifts the mug)
Movers are T_plain (rotor and tiers too), built round their own pivots; `at` says where.
"""
from world import *

reset()
R = random.Random(101)
s = []


# ---------------------------------------------------------------- a stall: 3.9 wide, counter to the front
def stall(c0, c1, wood, sign, sign_c, ink, size):
    o = [P(bx(3.9, 2.3, 0.14, 0, 0, 0, bevel=0.02), 'plank', WOOD_D, uv=1.4),
         P(bx(3.7, 0.12, 2.6, 0, 1.0, 0.1, bevel=0), 'plank', wood, uv=1.4, jitter=0.05),
         P(bx(3.7, 0.5, 1.0, 0, -0.75, 0.12, bevel=0.03), 'plank', wood, uv=1.4, jitter=0.05),
         P(bx(4.0, 0.72, 0.1, 0, -0.78, 1.12, bevel=0.03), 'plank', WOOD_L, uv=1.2)]
    for sx in (-1, 1):
        o.append(P(bx(0.12, 1.9, 1.5, sx * 1.8, 0.05, 0.1, bevel=0), 'plank', wood, uv=1.4))
        o.append(P(bx(0.15, 0.15, 2.75, sx * 1.8, -0.9, 0.1, bevel=0.02), 'plain', c1))
        o.append(P(bx(0.15, 0.15, 3.2, sx * 1.8, 1.0, 0.1, bevel=0.02), 'plain', c1))
        # warm light under the canvas
        o.append(P(bx(0.24, 0.24, 0.3, sx * 1.35, -0.6, 2.32, bevel=0.03), 'glow3', WARM))
    o.append(P(bx(3.5, 0.03, 1.2, 0, 0.92, 1.35, bevel=0), 'glow1', 0xc98a48))
    aw = awning(4.4, 3.0, 3.42, c0, c1, n=8, drop=0.62)
    o += aw
    sn = snow_on(aw, 0.16, 0.1, 260, seed=len(sign), slope=0.6)
    if sn:  # it has slid off the front
        warp(sn, lambda co: Vector((co.x * 0.96, max(co.y, -0.55 + 0.25 * math.sin(co.x * 2.1)), co.z)))
        o.append(sn)
    b = board(3.7, 0.72, [sign], 0, 0, 0, sign_c, ink, 0.09, size, m='plain', frame=0xf2c21a)
    b.append(snow_on(b[:1], 0.12, 0.08, 60, seed=3, slope=0.8))
    tilt(b, rx=-12)
    o += place(b, 0, -1.2, 3.12)
    o += [mound(1.2, 0.5, 0.35, -1.5, 1.3, 0, seed=4 + len(sign), seg=9, rings=2), mound(0.9, 0.5, 0.3, 1.8, 1.2, 0, seed=5 + len(sign), seg=9, rings=2)]
    return o


def mug(x, y, z, c=0xd8283c):
    return [P(cy(0.12, 0.24, x, y, z, seg=8), 'plain', c), P(cy(0.1, 0.02, x, y, z + 0.235, seg=8), 'plain', 0x8a2440), P(torus(0.075, 0.025, (x + 0.15, y, z + 0.12), rot=(math.pi / 2, 0, 0), seg=7, ring=4), 'plain', c)]


# 1. mulled regret: a cauldron and a mountain of mugs
A = stall(0xd8283c, 0xfff3df, 0xa0522e, 'MULLED REGRET', 0x7a1f35, 0xffe9b0, 0.5)
pot = lathe([(0, 0), (0.42, 0.02), (0.62, 0.25), (0.62, 0.55), (0.52, 0.7), (0.58, 0.76), (0.5, 0.78), (0.44, 0.66), (0, 0.64)], 14, angle=60)
A.append(place(P(pot, 'plain', 0x4a5470), -0.75, -0.72, 1.24))
A.append(P(cy(0.47, 0.03, -0.75, -0.72, 1.88, seg=14), 'glow1', 0xb82a3c))
A.append(P(cy(0.46, 0.05, -0.75, -0.72, 1.2, seg=10), 'glow3', 0xff7a2a))
for i, (x, z) in enumerate(((0.35, 1.22), (0.7, 1.22), (1.05, 1.22), (1.4, 1.22), (0.52, 1.47), (0.88, 1.47), (1.23, 1.47), (0.7, 1.72), (1.05, 1.72))):
    A += mug(x, -0.7, z, (0xd8283c, 0xf4f1ea, 0x2f8f5b)[i % 3])
A += board(1.2, 0.5, ['3 PER ELF'], 1.0, -1.03, 0.4, 0x2b3350, 0xfff3df, 0.05, 0.26, m='plain')

# 2. regifted gifts: shelves of things nobody wanted the first time
B = stall(0x2f8f5b, 0xfff3df, 0xb5703c, 'REGIFTED GIFTS', 0x1f6a48, 0xfff3c8, 0.5)
GC = ((0xd8283c, 0xffd45a), (0x2f6fd0, 0xfff3df), (0xf2c21a, 0xd8283c), (0xb040c0, 0xffe9a8), (0x1fb6a0, 0xd8283c), (0xf4f1ea, 0x2f8f5b))
B.append(P(bx(3.3, 0.45, 0.08, 0, 0.68, 1.95, bevel=0), 'plank', WOOD_L, uv=1.2))
xs = -1.45
i = 0
while xs < 1.5:
    w = R.uniform(0.36, 0.6)
    for (y, z, hh) in ((-0.75, 1.22, R.uniform(0.25, 0.5)), (0.68, 2.03, R.uniform(0.25, 0.45))):
        c, rb = GC[(i * 5 + (z > 2) * 2) % 6]
        B.append(P(bx(w, 0.42, hh, xs + w / 2, y, z, rot=(0, 0, R.uniform(-0.15, 0.15)), bevel=0.03), 'plain', c))
        B.append(P(bx(w * 0.2, 0.44, hh + 0.02, xs + w / 2, y, z, bevel=0), 'plain', rb))
        B.append(P(ball(0.1, (xs + w / 2, y, z + hh + 0.05), scale=(1.5, 0.8, 0.8), sub=1), 'plain', rb))
    xs += w + 0.12
    i += 1
B += board(1.7, 0.56, ['LIKE NEW-ISH'], 0, -1.03, 0.36, 0xf2c21a, 0x23242c, 0.05, 0.28, m='plain')

# 3. hot chestnuts, probably: a roasting drum with the door open
C = stall(0xf08a24, 0xfff3df, 0x8a5a38, 'HOT, PROBABLY', 0xb5521a, 0xfff3c8, 0.5)
dr = cyl(0.5, 1.5, (-0.5, -0.72, 1.72), rot=(0, math.pi / 2, 0), seg=14, bevel=0.04)
C.append(P(dr, 'plain', 0x59627a))
C.append(P(bx(1.1, 0.12, 0.42, -0.5, -1.16, 1.5, bevel=0), 'glow3', 0xff6a1f))
for sx in (-1, 1):
    C.append(P(torus(0.5, 0.05, (-0.5 + sx * 0.6, -0.72, 1.72), rot=(0, math.pi / 2, 0), seg=14, ring=4), 'plain', 0xf2c860))
C.append(P(rod((-1.1, 0.4, 1.9), (-1.1, 0.4, 4.3), 0.11, 7), 'plain', 0x6b7690))
C.append(P(cy(0.2, 0.1, -1.1, 0.4, 4.25, r2=0.1, seg=7), 'plain', 0x59627a))
for i in range(5):  # paper cones
    k = cyl(0.03, 0.42, (0.55 + i * 0.27, -0.72 + 0.1 * (i % 2), 1.4), r2=0.13, seg=7, bevel=0)
    C.append(P(k, 'plain', 0xf4f1ea if i % 2 else 0xd8283c))
    C.append(P(ball(0.11, (0.55 + i * 0.27, -0.72 + 0.1 * (i % 2), 1.63), sub=1), 'plain', 0x7a4a2a))

PLACES_ = ((A, -4.7, 3.4, 24), (B, 0.6, 5.6, -4), (C, 5.4, 2.6, -46))
AT = {}
for key, (o, x, y, yaw) in zip('ABC', PLACES_):
    place(o, x, y, 0, yaw)
    AT[key] = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z')
    s += o


def on(key, x, y, z):
    return AT[key] @ Vector((x, y, z))


# ---------------------------------------------------------------- the pyramid: a wooden toy as tall as a house
PX, PY = -0.2, -0.6
hexa = [P(cy(1.75, 0.42, 0, 0, 0, seg=6, bevel=0.04), 'plank', 0x8a4a34, uv=1.4),
        P(cy(1.85, 0.1, 0, 0, 0.42, seg=6, bevel=0.02), 'plain', 0xf2c860)]
for k in range(6):
    a = k / 6 * TAU
    hexa.append(P(rod((math.cos(a) * 1.55, math.sin(a) * 1.55, 0.5), (math.cos(a) * 1.0, math.sin(a) * 1.0, 3.0), 0.06, 5), 'plain', 0xd8283c))
    hexa.append(P(rod((math.cos(a) * 1.05, math.sin(a) * 1.05, 3.05), (math.cos(a) * 0.3, math.sin(a) * 0.3, 4.75), 0.05, 5), 'plain', 0x2f8f5b))
    # candles on arms
    cx, cy_ = math.cos(a + TAU / 12) * 1.75, math.sin(a + TAU / 12) * 1.75
    hexa.append(P(cy(0.1, 0.42, cx, cy_, 0.5, seg=7), 'plain', 0xfff3df))
    hexa.append(P(ball(0.095, (cx, cy_, 1.04), scale=(0.8, 0.8, 1.7), sub=1), 'glow8', 0xffb04a))
hexa += [P(torus(1.05, 0.08, (0, 0, 3.0), seg=6, ring=5), 'plain', 0xf2c860), P(rod((0, 0, 0.4), (0, 0, 5.2), 0.06, 6), 'plain', WOOD_L), P(torus(0.32, 0.07, (0, 0, 4.75), seg=6, ring=5), 'plain', 0xf2c860)]
s += place(hexa, PX, PY, 0, 0)

# ---------------------------------------------------------------- standing tables with mugs, a bin of regrets, the house rules
TABLES = ((-3.6, -3.0), (3.3, -3.4))
for i, (x, y) in enumerate(TABLES):
    t = [P(cy(0.42, 0.08, 0, 0, 0, seg=9), 'plain', 0x3a4152), P(cy(0.07, 1.25, 0, 0, 0.05, seg=6), 'plain', 0x3a4152),
         P(lathe([(0.66, 0.74), (0.72, 1.0), (0.74, 1.3), (0.7, 1.35), (0, 1.35)], 12, angle=50), 'plain', (0xd8283c, 0x2f6fd0)[i])]
    t += mug(-0.3, -0.2, 1.35, 0xf4f1ea) + mug(0.25, 0.3, 1.35, 0x2f8f5b)
    t.append(P(cy(0.09, 0.2, 0.05, -0.05, 1.35, seg=7), 'plain', 0xfff3df))
    t.append(P(ball(0.07, (0.05, -0.05, 1.62), scale=(0.8, 0.8, 1.6), sub=1), 'glow8', 0xffb04a))
    s += place(t, x, y, 0, i * 40)
rules = board(2.3, 1.3, ['NO REFUNDS', 'NO EYE CONTACT'], 0, 0, 1.0, CREAMP, 0xb5202f, 0.08, (0.42, 0.35), m='plain', frame=0x7a4a34)
rules.append(P(bx(0.14, 0.14, 1.9, 0, 0.1, 0, bevel=0.02), 'plain', WOOD_D))
rules.append(snow_on(rules[:1], 0.12, 0.08, 60, seed=6, slope=0.8))
rules.append(mound(0.6, 0.5, 0.25, 0, 0.05, 0, seed=61, seg=8, rings=2))
s += place(rules, -6.4, -3.6, 0, 16)
# someone has had three per elf: boots out of a snow heap
hp = [mound(1.1, 0.8, 0.6, 0, 0, 0, seed=62, seg=11, rings=3)]
for sx in (-1, 1):
    hp.append(P(rod((sx * 0.2, -0.45, 0.22), (sx * 0.26, -1.15, 0.3), 0.13, 6), 'plain', 0xfff3df if sx > 0 else 0xd8283c))
    hp.append(P(ball(0.19, (sx * 0.27, -1.25, 0.38), scale=(0.85, 0.75, 1.35), sub=1), 'plain', 0x6e4a30))
hp += place(mug(0, 0, 0, 0xd8283c), 0.95, -0.7, 0.1, 30)
s += place(hp, 6.4, -3.9, 0, 24)

# ---------------------------------------------------------------- a tree lot nobody watches: two small trees and a price
for (x, y, h, sd) in ((-7.0, 0.3, 2.6, 1), (-6.3, -1.0, 1.9, 2)):
    tr = [P(cy(0.12, 0.4, 0, 0, 0, seg=6), 'plain', WOOD_D)]
    for q in range(3):
        c = cyl((0.85 - q * 0.22) * h / 2.4, h * 0.42, (0, 0, 0.3 + h * (0.2 + q * 0.23)), r2=0.03, seg=9, bevel=0)
        wobble(c, 0.12, 1.4, sd * 3 + q)
        tr.append(P(c, 'plain', (0x24704a, 0x2f8557, 0x3d9a66)[q], top=0x57b673))
    tr.append(P(ball(0.13, (0, 0, h * 1.0), sub=1), 'glow3', 0xffd45a))
    tr.append(mound(0.6, 0.55, 0.2, 0, 0, 0, seed=70 + sd, seg=8, rings=2))
    s += place(tr, x, y, 0, sd * 30)

# ---------------------------------------------------------------- fairy lights from stall to stall over the square
pole_ = [(-6.6, -2.4), (6.9, -1.6)]
tops = [Vector((x, y, 3.9)) for x, y in pole_]
for x, y in pole_:
    s.append(P(cy(0.09, 3.95, x, y, 0, r2=0.06, seg=6), 'plain', 0x2a5f47))
    s.append(P(ball(0.15, (x, y, 4.02), sub=1), 'bulb', 0xffc46b))
    s.append(mound(0.5, 0.45, 0.22, x, y, 0, seed=int(80 + x), seg=8, rings=2))
crown = Vector((PX, PY, 4.75))
WB = (0xffd27a, 0xffb347, 0xffe9b0)
for i, q in enumerate((on('A', 1.9, 0.6, 3.55), on('B', -1.9, 0.4, 3.55), on('B', 1.9, 0.4, 3.55), on('C', -1.9, 0.6, 3.55), tops[0], tops[1])):
    s += fairy(q, crown, 9, 0.55, 0.08, WB if i % 2 else XMAS, seed=i)

vA, vC = on('A', -0.75, -0.72, 1.95), on('C', -1.1, 0.4, 4.4)
vT = [(x, y, 1.65) for x, y in TABLES]
sm = [*vA, 1.3, 1.1, *vC, 1.5, 1.5]
for v in vT:
    sm += [*v, 0.7, 0.8]
pl = []
for k in 'ABC':
    p = on(k, 0, -2.0, 0)
    pl += [p.x, p.y, 3.6, 0.55, WARM]
pl += [PX, PY - 1.8, 3.6, 0.35, 0xffb04a]
prop('market', s, pools=pl, steam=sm, solid=[*on('A', 0, 0, 0)[:2], 2.0, *on('B', 0, 0, 0)[:2], 2.0, *on('C', 0, 0, 0)[:2], 2.0, PX, PY, 1.9, *TABLES[0], 0.8, *TABLES[1], 0.8])

# ================================================================ what moves
rot = [P(ball(0.17, (0, 0, 0), sub=1), 'plain', 0xf2c21a), P(cy(0.05, 0.5, 0, 0, 0, seg=6), 'plain', WOOD_L), P(ball(0.13, (0, 0, 0.55), sub=1), 'plain', 0xd8283c)]
for k in range(8):
    bl = bx(1.35, 0.46, 0.05, 0.95, 0, -0.025, bevel=0.015)
    bl = P(bl, 'plain', 0xf6dba4 if k % 2 else 0xd8283c)
    tilt(bl, rx=28)
    rot += place([bl], 0, 0, 0, k * 45)
prop('rotor', rot, lift=9, at=[PX, PY, 5.2])


def rider(kind, a, r, z, sc):
    if kind == 'elf':
        b = elf(coat=0x2f6fd0, hat=0xd8283c)['body']
    elif kind == 'penguin':
        b = penguin(1.2)
    elif kind == 'snow':
        b = snowbody(0.95, 'top', 0xd8283c)
    else:
        b = gift_box()
    return place(place(b, scale=sc), math.cos(a) * r, math.sin(a) * r, z, math.degrees(a) + 180)


def gift_box():
    return [P(bx(1.1, 1.1, 1.0, 0, 0, 0, bevel=0.05), 'plain', 0xf2c21a), P(bx(0.24, 1.12, 1.02, 0, 0, 0, bevel=0), 'plain', 0xd8283c), P(ball(0.24, (0, 0, 1.1), scale=(1.5, 0.8, 0.8), sub=1), 'plain', 0xd8283c)]


t0 = [P(cy(1.3, 0.09, 0, 0, 0, seg=18, bevel=0.02), 'plain', 0xe8c88a)]
for k, kind in enumerate(('elf', 'penguin', 'snow', 'gift')):
    t0 += rider(kind, k / 4 * TAU, 0.86, 0.09, 0.52)
prop('tier0', t0, lift=9, at=[PX, PY, 0.85])
t1 = [P(cy(0.8, 0.08, 0, 0, 0, seg=14, bevel=0.02), 'plain', 0xe8c88a)]
for k, kind in enumerate(('penguin', 'gift', 'penguin')):
    t1 += rider(kind, k / 3 * TAU, 0.5, 0.08, 0.42)
prop('tier1', t1, lift=9, at=[PX, PY, 3.1])

ld = [P(rod((0, 0, -0.1), (0.35, -0.1, 0.95), 0.035, 5), 'plain', 0xc89258), P(ball(0.12, (0, 0, -0.1), sub=1), 'plain', 0xc89258)]
prop('ladle', ld, lift=9, at=list(on('A', -0.75, -0.72, 1.95)))

for name, key, coat, hat, beard, x in (('seller', 'A', 0x7a1f35, 0xfff3df, 0xf4f1ea, 0.15), ('seller2', 'B', 0xf2c21a, 0x2f8f5b, None, 0.3)):
    e = elf(coat=coat, hat=hat, beard=beard, s=1.12)
    b = e['body']
    for sx in (-1, 1):  # hands on the counter
        am = copy(e['arm'][0]), copy(e['arm'][2])
        q = [apply(o) for o in am]
        tilt(q, rx=-50)
        b += place(q, sx * 0.36, 0, 1.2)
    prop(name, b, lift=9, at=list(on(key, x, 0.05, 0.14)), yaw={'A': 24, 'B': -4}[key])

e = elf(coat=0x2f8f5b, hat=0xd8283c, s=1.05)
prop('drinker', e['body'], lift=9, at=[0, 0, 0])
arm = e['arm'] + mug(0.02, -0.2, -0.72)
prop('drinker_arm', arm, lift=9, at=list(e['shoulder']))

ship('place_market', step=28, views=((-10, 36), (150, 34)), per=40, res=900, whole=True, ao_distance=1.6)
