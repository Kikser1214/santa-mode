"""
Plot 11, top right behind the lab, the one place seen from the title screen: the WHEEL OF MISFORTUNE.
  wheel_base      platform, legs, booth, sign, queue. Front = -Y
  wheel           rims, spokes, bulbs, the star            (turns round Y)
  car             a cup hanging from the rim, used eight times and tinted (kept upright by the game)
  happy, sick     passengers in a car
  operator, lever the elf who runs it, and the lever he should let go of
Movers are built round their own pivots; `at` says where.
"""
from world import *

reset()
R = random.Random(1111)
CX, CY, CZ = 0.0, 0.6, 6.7
RAD = 5.1
GAP = 0.95        # half the distance between the two rims
s = []

# ---------------------------------------------------------------- platform and legs
s.append(P(bx(9.6, 5.0, 0.42, 0, 0.4, 0, bevel=0.05), 'plank', 0x8a5a38, uv=1.6))
s.append(P(bx(9.8, 0.16, 0.5, 0, -2.12, 0, bevel=0.03), 'plain', 0xd8283c))
for i in range(12):
    s.append(P(bx(0.4, 0.02, 0.22, -4.5 + i * 0.82, -2.21, 0.14, bevel=0), 'plain', 0xfff3df))
for i in range(2):
    s.append(P(bx(2.4, 0.5, 0.21 * (i + 1), 0, -2.95 + i * 0.42, 0, bevel=0.03), 'plank', WOOD_L, uv=1.4))
for sy in (-1, 1):
    y = CY + sy * (GAP + 0.55)
    for sx in (-1, 1):
        a, b = Vector((sx * 3.6, y + sy * 0.25, 0.4)), Vector((0, y, CZ))
        s.append(P(beam(a, b, 0.3, 0.3), 'plain', 0xd8283c))
        for k in range(1, 7):  # white bands: sugar cane
            p, q = a.lerp(b, k / 7.4), a.lerp(b, k / 7.4 + 0.06)
            s.append(P(beam(p, q, 0.325, 0.325), 'plain', 0xfff3df))
        s.append(P(bx(0.8, 0.6, 0.18, a.x, a.y, 0.4, bevel=0.03), 'plain', 0x3a4d78))
    s.append(P(beam(Vector((-2.0, y + sy * 0.13, 3.3)), Vector((2.0, y + sy * 0.13, 3.3)), 0.18, 0.18), 'plain', 0xf2c860))
s.append(P(cyl(0.2, 2 * GAP + 1.6, (0, CY, CZ), rot=(math.pi / 2, 0, 0), seg=10, bevel=0), 'plain', 0x3a4d78))
for sx in (-1, 1):
    s.append(mound(0.9, 0.6, 0.3, sx * 4.4, 2.4, 0.3, seed=3 + sx, seg=9, rings=2))

# ---------------------------------------------------------------- the sign, on two posts in front, with bulbs round it
b = board(6.4, 1.25, ['WHEEL OF MISFORTUNE'], 0, 0, 0, 0x7a1f35, 0xffe9a8, 0.12, 0.72, m='plain', frame=0xf2c21a)
pts = [Vector((-3.1 + 6.2 * i / 14, -0.1, z)) for z in (0.02, 1.24) for i in range(15)]
b.append(bulbs(pts, 0.075, (0xffd27a, 0xffe9b0), seed=2))
b.append(snow_on(b[:1], 0.17, 0.12, 110, seed=2, slope=0.8))
tilt(b, rx=-8)
s += place(b, 0, -2.0, 1.75)
for sx in (-1, 1):
    s.append(P(bx(0.18, 0.18, 2.7, sx * 2.85, -1.9, 0.3, bevel=0.02), 'plain', 0x3a4d78))
    s.append(P(ball(0.17, (sx * 2.85, -1.9, 3.12), sub=1), 'glow3', 0xffc46b))

# ---------------------------------------------------------------- ticket booth with a striped hat
bo = [P(bx(1.7, 1.7, 0.95, 0, 0, 0, bevel=0.03), 'plank', 0x2f7d6a, uv=1.4), P(bx(1.9, 1.9, 0.1, 0, 0, 0.95, bevel=0.02), 'plank', WOOD_L, uv=1.2),
      P(bx(1.5, 1.5, 1.1, 0, 0, 1.05, bevel=0), 'glow1', 0xffb765)]
for sx in (-1, 1):
    for sy in (-1, 1):
        bo.append(P(bx(0.16, 0.16, 1.2, sx * 0.76, sy * 0.76, 1.0, bevel=0), 'plain', 0xfff3df))
for k in range(12):
    a0, a1 = k / 12 * TAU, (k + 1) / 12 * TAU
    vs = [(0, 0, 3.35)] + [(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((0.75, 2.75), (1.4, 2.2), (1.42, 1.95)) for a in (a0, a1)]
    ob = raw(vs, [(0, 1, 2), (1, 3, 4, 2), (3, 5, 6, 4)], 'hat', angle=60)
    bo.append(P(ob, 'plain', 0xd8283c if k % 2 else 0xfff3df))
bo.append(P(ball(0.17, (0, 0, 3.42), sub=1), 'glow3', 0xffc46b))
bo += [mound(0.8, 0.5, 0.2, 0.2, 0.1, 2.86, seed=9, seg=9, rings=2)]
tk = board(1.5, 0.5, ['ONE WAY'], 0, 0, 0, 0xf2c21a, 0x23242c, 0.06, 0.34, m='plain')
bo += place(tk, 0, -0.98, 0.3)
s += place(bo, -5.9, -2.2, 0, 14)

w = board(2.0, 1.5, ['YOU MUST BE', 'THIS TIRED', 'TO RIDE'], 0, 0, 0.9, CREAMP, 0x1f3f6a, 0.08, 0.34, m='plain', frame=0xd8283c)
w += [P(bx(0.14, 0.14, 1.9, 0, 0.1, 0, bevel=0.02), 'plain', WOOD_D), mound(0.6, 0.5, 0.25, 0, 0, 0, seed=12, seg=8, rings=2)]
s += place(w, 5.4, -3.0, 0, -12)
# the bucket: a service for the guests underneath
s += place([P(cy(0.3, 0.55, 0, 0, 0, r2=0.4, seg=10), 'plain', 0x8f9cb8), P(cy(0.36, 0.03, 0, 0, 0.5, seg=10), 'plain', 0x86b84a), P(torus(0.4, 0.035, (0, 0, 0.55), seg=10, ring=4), 'plain', 0xd5dcea)], 3.3, -1.2, 0.42)
# rope and posts of the queue
for i in range(4):
    x, y = -3.4 + i * 1.0 - 0.6, -3.2 - 0.25 * (i % 2)
    s += [P(cy(0.06, 1.0, x, y, 0, seg=6), 'plain', 0xf2c860), P(ball(0.11, (x, y, 1.03), sub=1), 'plain', 0xf2c860)]
    if i:
        q = (-3.4 + (i - 1) * 1.0 - 0.6, -3.2 - 0.25 * ((i - 1) % 2))
        s.append(P(cord(sag(Vector((*q, 0.92)), Vector((x, y, 0.92)), 6, 0.28), 0.04, 0xb5202f, 4), 'plain', 0xb5202f))
s += [mound(1.5, 0.8, 0.5, 6.2, 1.5, 0, seed=21, seg=11, rings=3, yaw=70), mound(1.6, 0.9, 0.55, -6.2, 2.0, 0, seed=22, seg=11, rings=3, yaw=100)]
prop('wheel_base', s, pools=[-5.9, -3.8, 3.4, 0.5, 0xffb765, 0, -3.4, 4.8, 0.55, 0xffc46b], solid=[-2.6, 0.5, 2.4, 2.6, 0.5, 2.4, 0, 0.5, 2.4, -5.9, -2.2, 1.3])

# ================================================================ the wheel, round the origin, axle along Y
w = []
N = 8


def on(a, r, y):
    return Vector((math.cos(a) * r, y, math.sin(a) * r))


for sy in (-1, 1):
    y = sy * GAP
    w.append(P(torus(RAD, 0.12, (0, y, 0), rot=(math.pi / 2, 0, 0), seg=40, ring=5), 'plain', 0xfff3df))
    w.append(P(torus(RAD * 0.62, 0.075, (0, y, 0), rot=(math.pi / 2, 0, 0), seg=28, ring=4), 'plain', 0xf2c21a))
    for k in range(N):
        a = k / N * TAU
        w.append(P(beam(on(a, 0.3, y), on(a, RAD, y), 0.13, 0.13), 'plain', 0xd8283c if k % 2 else 0x2f8f5b))
        a2 = a + TAU / N / 2
        w.append(P(rod(on(a, RAD * 0.62, y), on(a2, RAD, y), 0.045, 4), 'plain', 0xf2c21a))
        w.append(P(rod(on(a + TAU / N, RAD * 0.62, y), on(a2, RAD, y), 0.045, 4), 'plain', 0xf2c21a))
    w.append(P(cyl(0.62, 0.2, (0, y, 0), rot=(math.pi / 2, 0, 0), seg=14, bevel=0.03), 'plain', 0x3a4d78))
for k in range(N):
    a = k / N * TAU
    w.append(P(rod(on(a, RAD, -GAP), on(a, RAD, GAP), 0.07, 5), 'plain', 0x3a4d78))
FY = -GAP - 0.15
w.append(bulbs([on(k / 40 * TAU, RAD, FY) for k in range(40)], 0.115, (0xffd27a, 0xffd27a, 0xff5a4a, 0xffd27a, 0x5ae08a), seed=4))
w.append(bulbs([on(k / N * TAU, r, FY + 0.03) for k in range(N) for r in (1.4, 2.2, 3.95, 4.55)], 0.085, (0xffe9b0,), seed=5))
# a star for a hub
sv = [(math.cos(math.pi / 2 + k * TAU / 10) * (1.15 if k % 2 == 0 else 0.5), math.sin(math.pi / 2 + k * TAU / 10) * (1.15 if k % 2 == 0 else 0.5)) for k in range(10)]
w += place([P(slab(sv, 0.16, bevel=0.0), 'glow3', 0xffc93c)], 0, -GAP - 1.05, 0)
prop('wheel', w, lift=12, ao=False, at=[CX, CY, CZ])

# ---------------------------------------------------------------- a car: half a bauble on a hanger, pivot at the rim
c = [P(lathe([(0, -2.2), (0.45, -2.12), (0.82, -1.78), (0.92, -1.4), (0.84, -1.4), (0.76, -1.72), (0, -1.85)], 12, angle=60), 'plain', 0xffffff),
     P(torus(0.9, 0.075, (0, 0, -1.4), seg=12, ring=5), 'plain', 0xf2c860), P(ball(0.13, (0, 0, -2.24), sub=1), 'plain', 0xf2c860)]
for sx in (-1, 1):
    c.append(P(tube([(sx * 0.86, 0, -1.4), (sx * 0.8, 0, -0.5), (sx * 0.4, 0, -0.12), (0, 0, 0)], 0.05, seg=5, steps=6), 'plain', 0xf2c860))
prop('car', c, lift=6, ao=False, at=[0, 0, 0])

e = elf(coat=0xf2c21a, hat=0xd8283c, s=0.72)
hp = place(e['body'], 0, 0, -1.95)
for sx in (-1, 1):  # both arms up, still enjoying it
    am = [apply(copy(o)) for o in e['arm']]
    tilt(am, rx=-165, ry=sx * 20)
    hp += place(am, sx * 0.24, 0, -1.18)
prop('happy', hp, lift=6, at=[0, 0, 0])
e = elf(coat=0x2f6fd0, hat=0x2f8f5b, skin=0x9cc46a, s=0.72)
sk = e['body']
tilt(sk, rx=38, pivot=(0, 0, 0.5))    # over the edge
place(sk, 0, -0.18, -1.98)
prop('sick', sk, lift=6, at=[0, 0, 0])

e = elf(coat=0xb5202f, hat=0x2b3350, trim=0xf2c860, beard=0xc8743a, s=1.05)
prop('operator', e['body'], lift=9, at=[3.9, -1.4, 0.42], yaw=-20)
lv = [P(cy(0.05, 1.35, 0, 0, 0, seg=6), 'plain', 0xd5dcea), P(ball(0.13, (0, 0, 1.4), sub=1), 'plain', 0xd8283c), P(bx(0.5, 0.4, 0.3, 0, 0, -0.12, bevel=0.03), 'plain', 0x3a4d78)]
prop('lever', lv, lift=9, at=[3.0, -1.75, 0.5])

ship('place_wheel', step=30, views=((-15, 30), (150, 30)), per=40, res=900, whole=True, ao_distance=1.6)
