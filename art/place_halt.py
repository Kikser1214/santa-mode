"""
Plot 5: a railway halt called NOWHERE. The track passes in front of it (-Y, about 8 m from the middle, the town beyond);
the game's camera looks from the back left (-X, +Y), so signs are turned that way and the tall things stand on the right.
  halt            everything that stands still
  arm             the signal arm                 (drops when a train is near)
  lens_r, lens_g  its red and green eye          (T_glow3, one of them is scaled to nothing)
  hand_m, hand_h  hands of the clock             (one of them runs backwards)
  commuter        a snowman with a briefcase who has been waiting since 1987
  master, flag    the station master, a penguin with a cap; its wing with the flag
Movers are built round their own pivots; `at` and `yaw` say where.
"""
from world import *

reset()
R = random.Random(505)
s = []
H = 0.5            # platform height
CAM = -120         # yaw that turns a front towards the camera

# ---------------------------------------------------------------- the platform
s.append(P(bx(15.0, 4.6, H - 0.06, 0, -3.1, 0, bevel=0.05), 'stone', 0x9aa3b8, uv=2.0))
for i in range(10):
    s.append(P(bx(1.46, 3.9, 0.08, -6.75 + i * 1.5, -2.75, H - 0.08, bevel=0.0), 'plank', mixc(0xb07a4a, 0x8f6238, R.random()), uv=1.4))
s.append(P(bx(15.1, 0.62, 0.12, 0, -5.12, H - 0.1, bevel=0.03), 'stone', 0xd5dcea, uv=2.0))
s.append(P(bx(15.0, 0.16, 0.012, 0, -4.68, H, bevel=0), 'plain', 0xf2c21a))
for i, w in enumerate((1.5, 1.1)):  # steps at the camera's end
    s.append(P(bx(0.5, w * 1.6, 0.25 * (i + 1), -8.0 + i * 0.42 - 0.05, -2.6, 0, bevel=0.03), 'stone', 0xb4bdd0, uv=2.0))
drift = [mound(1.6, 0.6, 0.55, -3.8, -0.75, 0.05, seed=1, seg=11, rings=3), mound(1.2, 0.5, 0.42, 0.4, -0.8, 0.1, seed=2, seg=10, rings=3), mound(1.0, 0.55, 0.3, 6.6, -4.1, H - 0.02, seed=3, seg=9, rings=2),
         mound(0.9, 0.5, 0.24, -6.4, -1.4, H - 0.02, seed=4, seg=9, rings=2)]
s += drift


# ---------------------------------------------------------------- the station house, gable end to the camera
def house():
    w, d, h = 4.2, 3.6, 2.7    # along X, along Y, walls
    o = [P(bx(w + 0.2, d + 0.2, 0.5, 0, 0, 0, bevel=0.04), 'stone', 0x8a94ac, uv=2.0),
         P(bx(w, d, h, 0, 0, 0.5, bevel=0.03), 'plank', 0x2f7d6a, uv=1.6, jitter=0.03)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            o.append(P(bx(0.22, 0.22, h, sx * w / 2, sy * d / 2, 0.5, bevel=0.02), 'plain', 0xfff3df))
    gb = slab([(-d / 2, 0), (d / 2, 0), (0, 1.75)], w - 0.02, bevel=0)
    o += place([P(gb, 'plank', 0x2f7d6a, uv=1.6)], 0, 0, 0.5 + h, 90)
    roof = []
    for sy in (-1, 1):
        r = P(bx(w + 1.1, 3.05, 0.14, 0, 0, 0, bevel=0.03), 'plank', 0xa8483a, uv=1.2)
        tilt(r, rx=-44 * sy)
        roof += place([r], 0, sy * 1.12, 0.5 + h + 0.68)
        for sx in (-1, 1):  # barge boards
            q = P(bx(0.1, 3.1, 0.26, 0, 0, 0, bevel=0.02), 'plain', 0xfff3df)
            tilt(q, rx=-44 * sy)
            o += place([q], sx * (w / 2 + 0.55), sy * 1.12, 0.5 + h + 0.56)
    o += roof
    chim = P(bx(0.6, 0.6, 1.9, 1.0, 0.55, 0.5 + h + 0.5, bevel=0.04), 'stone', 0xb4685a, uv=1.2)
    ctop = P(bx(0.76, 0.76, 0.18, 1.0, 0.55, 0.5 + h + 2.35, bevel=0.03), 'stone', 0x8a94ac, uv=1.2)
    o += [chim, ctop]
    o.append(snow_on(roof, 0.24, 0.1, 420, seed=5, slope=0.4, lump=0.04))
    # windows: gable end (camera side) and front and back
    def window(x, y, z, ww, hh, yaw):
        q = [P(bx(ww, 0.05, hh, 0, 0, 0, bevel=0), 'glow1', 0xffb765), P(bx(ww + 0.22, 0.12, 0.12, 0, -0.02, -0.12, bevel=0.02), 'plain', 0xfff3df), P(bx(ww + 0.22, 0.1, 0.12, 0, -0.02, hh, bevel=0.02), 'plain', 0xfff3df),
             P(bx(0.07, 0.09, hh, 0, -0.02, 0, bevel=0), 'plain', 0xfff3df), P(bx(ww, 0.09, 0.07, 0, -0.02, hh / 2, bevel=0), 'plain', 0xfff3df)]
        for sx in (-1, 1):
            q.append(P(bx(0.12, 0.1, hh + 0.1, sx * (ww / 2 + 0.05), -0.02, -0.05, bevel=0.0), 'plain', 0xfff3df))
        q.append(mound(ww * 0.6, 0.14, 0.12, 0, -0.08, 0.0, seed=int(ww * 10), seg=8, rings=2))
        return place(q, x, y, z, yaw)
    o += window(-w / 2 - 0.02, -0.85, 1.35, 0.95, 1.15, -90) + window(-w / 2 - 0.02, 0.85, 1.35, 0.95, 1.15, -90)
    o += window(-0.9, d / 2 + 0.02, 1.35, 1.0, 1.1, 180) + window(1.1, d / 2 + 0.02, 1.35, 1.0, 1.1, 180)
    o += window(-1.2, -d / 2 - 0.02, 1.35, 0.9, 1.1, 0)
    o += [P(bx(1.0, 0.1, 2.0, 0.6, -d / 2 - 0.02, 0.5, bevel=0.02), 'plain', 0xa8283a), P(bx(1.24, 0.08, 2.14, 0.6, -d / 2, 0.5, bevel=0.02), 'plain', 0xfff3df)]
    b = board(2.7, 0.62, ['LOST PROPERTY'], 0, 0, 0, 0x1f3f6a, 0xfff3c8, 0.08, 0.38, m='plain', frame=0xf2c21a)
    o += place(b, -w / 2 - 0.1, 0, 2.95, -90)
    # what was lost: a leg, a trumpet and a tuba case leaning at the gable
    o.append(P(rod((-w / 2 - 0.3, 1.55, 0.05), (-w / 2 - 0.12, 1.5, 1.2), 0.1, 6), 'plain', 0xf0c09a))
    o.append(P(ball(0.16, (-w / 2 - 0.42, 1.55, 0.12), scale=(1.5, 0.9, 0.8), sub=1), 'plain', 0x6e4a30))
    return o


s += place(house(), 4.6, 1.2, 0, 0)


# ---------------------------------------------------------------- the name of the place, for both directions
def nameboard():
    o = []
    for yaw in (0, 180):
        b = board(4.6, 1.05, ['NOWHERE'], 0, 0, 0, 0xfff3df, 0x1f3f6a, 0.08, 0.92, m='plain', frame=0xd8283c)
        o += place(b, 0, 0.05 if yaw else -0.05, 1.7, yaw)
        c = board(3.4, 0.42, ['CHANGE HERE FOR ELSEWHERE'], 0, 0, 0, 0xd8283c, 0xfff3df, 0.06, 0.25, m='plain')
        o += place(c, 0, 0.05 if yaw else -0.05, 1.22, yaw)
    for sx in (-1, 1):
        o.append(P(bx(0.17, 0.17, 3.0, sx * 2.25, 0, 0, bevel=0.02), 'plain', 0x3a4d78))
        o.append(P(ball(0.15, (sx * 2.25, 0, 3.05), sub=1), 'plain', 0xf2c860))
    o.append(snow_on(o[:1], 0.17, 0.09, 110, seed=7, slope=0.8))
    return o


s += place(nameboard(), -2.0, 0.55, 0, CAM + 12)

# departures: amber letters, all of them bad news
dep = [P(bx(2.7, 0.2, 1.8, 0, 0, 1.55, bevel=0.04), 'plain', 0x2b3044), P(bx(2.9, 0.3, 0.12, 0, 0, 3.33, bevel=0.02), 'plain', 0xf2c860)]
for i, (a, b) in enumerate((('1', 'LATE'), ('2', 'LATER'), ('3', 'LOL'))):
    z = 3.02 - i * 0.55
    dep.append(letters(a, 0.5, 0.02, -1.02, -0.11, z, 0xffe9b0, m='glow1'))
    dep.append(letters(b, 0.5, 0.02, 0.32, -0.11, z, 0xff9a3c, m='glow3'))
for sx in (-1, 1):
    dep.append(P(bx(0.14, 0.14, 1.6, sx * 1.1, 0, 0, bevel=0.02), 'plain', 0x3a4d78))
dep.append(mound(1.4, 0.3, 0.2, 0, 0, 3.42, seed=8, seg=10, rings=2))
s += place(dep, -0.3, -3.9, H, CAM)

# ---------------------------------------------------------------- lamps, clock, bench, luggage
for x in (-7.0, 0.9):
    s += [P(cy(0.17, 0.3, x, -1.15, H, seg=7), 'plain', 0x3a4d78), P(cy(0.08, 3.1, x, -1.15, H, r2=0.06, seg=6), 'plain', 0x3a4d78),
          P(cy(0.26, 0.4, x, -1.15, H + 3.1, r2=0.34, seg=7), 'glow3', WARM), P(cy(0.46, 0.24, x, -1.15, H + 3.5, r2=0.06, seg=7), 'plain', 0x3a4d78), mound(0.38, 0.38, 0.16, x, -1.15, H + 3.62, seed=9, seg=8, rings=2)]
CLK = (4.3, -4.2)
s += [P(cy(0.22, 0.25, *CLK, H, seg=8), 'plain', 0x3a4d78), P(cy(0.09, 2.9, *CLK, H, seg=6), 'plain', 0x3a4d78)]
face = [P(cyl(0.72, 0.3, (0, 0, 0), rot=(math.pi / 2, 0, 0), seg=16, bevel=0.03), 'plain', 0x3a4d78), P(cyl(0.62, 0.33, (0, 0, 0), rot=(math.pi / 2, 0, 0), seg=16, bevel=0), 'glow1', 0xffe9c0)]
for k in range(12):
    a = k / 12 * TAU
    face.append(P(bx(0.05 if k % 3 else 0.08, 0.345, 0.12, 0, 0, 0.44, bevel=0), 'plain', 0x23242c))
    tilt(face[-1], ry=math.degrees(a))
face.append(mound(0.5, 0.2, 0.18, 0, 0, 0.66, seed=10, seg=8, rings=2))
s += place(face, *CLK, H + 3.5, CAM)

b = [P(bx(2.2, 0.55, 0.09, 0, 0, 0.55, bevel=0.02), 'plank', 0x8a4a34, uv=1.0), P(bx(2.2, 0.08, 0.5, 0, 0.3, 0.75, rot=(-0.15, 0, 0), bevel=0.02), 'plank', 0x8a4a34, uv=1.0)]
for sx in (-1, 1):
    b.append(P(bx(0.09, 0.5, 0.56, sx * 0.9, 0, 0, bevel=0.0), 'plain', 0x3a4d78))
# the passenger who has been here longest: hat, coat, newspaper, no skin
BONE = 0xf4ead2
b += [P(lathe([(0, 0.6), (0.4, 0.6), (0.36, 0.95), (0.3, 1.35), (0.12, 1.45), (0, 1.45)], 9, angle=60), 'plain', 0x4a5f9a),
      P(ball(0.27, (0, -0.02, 1.72), scale=(0.95, 1, 1.05), sub=2), 'plain', BONE), P(bx(0.24, 0.2, 0.14, 0, -0.12, 1.42, bevel=0.03), 'plain', BONE),
      P(lathe([(0, 1.9), (0.42, 1.9), (0.42, 1.94), (0.25, 1.95), (0.24, 2.18), (0, 2.2)], 10, angle=50), 'plain', 0x8a4a34)]
for sx in (-1, 1):
    b.append(P(ball(0.075, (sx * 0.1, -0.235, 1.74), sub=1), 'plain', 0x23242c))
    b.append(P(rod((sx * 0.18, -0.1, 0.72), (sx * 0.2, -0.62, 0.7), 0.075, 5), 'plain', BONE))
    b.append(P(rod((sx * 0.2, -0.62, 0.7), (sx * 0.2, -0.6, 0.12), 0.06, 5), 'plain', BONE))
    b.append(P(ball(0.14, (sx * 0.2, -0.7, 0.08), scale=(0.8, 1.5, 0.6), sub=1), 'plain', 0x23242c))
    b.append(P(rod((sx * 0.32, -0.05, 1.28), (sx * 0.36, -0.5, 1.12), 0.07, 5), 'plain', 0x4a5f9a))
    np_ = P(bx(0.42, 0.02, 0.62, sx * 0.21, -0.58, 0.95, rot=(0.2, 0, -sx * 0.25), bevel=0), 'plain', 0xf4f1ea)
    b.append(np_)
b += [letters('1987', 0.2, 0.01, 0.21, -0.66, 1.42, 0x23242c, yaw=-14), mound(0.35, 0.3, 0.14, 0, 0, 2.17, seed=11, seg=8, rings=2), mound(0.34, 0.25, 0.14, -0.75, 0, 0.63, seed=12, seg=8, rings=2)]
s += place(b, -3.6, -1.9, H, -62)

tr = [P(bx(2.0, 1.1, 0.12, 0, 0, 0.42, bevel=0.02), 'plank', WOOD_L, uv=1.2), P(rod((1.0, -0.45, 0.45), (1.35, -0.45, 1.35), 0.04, 5), 'plain', 0x3a4d78), P(rod((1.0, 0.45, 0.45), (1.35, 0.45, 1.35), 0.04, 5), 'plain', 0x3a4d78), P(rod((1.35, -0.45, 1.35), (1.35, 0.45, 1.35), 0.04, 5), 'plain', 0x3a4d78)]
for sx in (-0.65, 0.65):
    for sy in (-0.56, 0.56):
        tr.append(P(cyl(0.24, 0.09, (sx, sy, 0.24), rot=(math.pi / 2, 0, 0), seg=10, bevel=0), 'plain', 0xd8283c))


def case(w, d, h, c, x, y, z, yaw, band=0xf2c860):
    q = [P(bx(w, d, h, 0, 0, 0, bevel=0.05), 'plain', c)]
    for sx in (-0.28, 0.28):
        q.append(P(bx(0.08, d + 0.02, h + 0.02, sx * w, 0, 0, bevel=0), 'plain', band))
    q.append(P(bx(0.24, 0.07, 0.08, 0, 0, h, bevel=0), 'plain', 0x3a2a24))
    return place(q, x, y, z, yaw)


tr += case(1.2, 0.8, 0.5, 0xa8483a, -0.25, 0, 0.54, 4) + case(0.95, 0.65, 0.42, 0x2f6fd0, -0.3, 0.05, 1.04, -12, 0xfff3df) + case(0.6, 0.45, 0.34, 0xf2c21a, -0.2, 0, 1.46, 20, 0x8a4a34) + case(0.55, 0.7, 0.75, 0x2f8f5b, 0.68, 0, 0.54, 0)
s += place(tr, 2.6, -2.6, H, 14)

# ---------------------------------------------------------------- the signal mast, and a water tank on stilts
SIG = (-6.9, -4.55)
s += [P(cy(0.13, 5.6, *SIG, H, r2=0.09, seg=7), 'plain', 0xfff3df), P(cy(0.15, 0.7, *SIG, H, seg=7), 'plain', 0x3a4d78), P(cy(0.14, 0.12, *SIG, H + 5.5, r2=0.02, seg=7), 'plain', 0xd8283c)]
for k in range(3):
    s.append(P(cy(0.125, 0.3, *SIG, H + 1.6 + k * 1.1, seg=7), 'plain', 0xd8283c))
TX, TY = 6.4, 5.4
for sx in (-1, 1):
    for sy in (-1, 1):
        s.append(P(rod((TX + sx * 0.95, TY + sy * 0.95, 0), (TX + sx * 0.75, TY + sy * 0.75, 3.3), 0.11, 5), 'plank', WOOD_D))
    s.append(P(rod((TX + sx * 0.9, TY - 0.9, 0.5), (TX + sx * 0.8, TY + 0.8, 2.9), 0.06, 4), 'plank', WOOD_D))
    s.append(P(rod((TX - 0.9, TY + sx * 0.9, 0.5), (TX + 0.8, TY + sx * 0.8, 2.9), 0.06, 4), 'plank', WOOD_D))
tank = P(lathe([(0, 3.3), (1.25, 3.3), (1.32, 4.2), (1.25, 5.2), (0, 5.2)], 12, angle=50), 'plank', 0xb5703c, uv=1.2)
cone = P(lathe([(1.5, 5.15), (0.8, 5.75), (0.0, 6.2)], 12, angle=50), 'plank', 0xa8483a, uv=1.2)
s += [tank, cone, snow_on([cone], 0.2, 0.1, 200, seed=14, slope=0.4)]
for z in (3.6, 4.8):
    s.append(P(torus(1.32, 0.045, (TX * 0, 0, z), seg=12, ring=4), 'plain', 0x3a4d78))
for o in (tank, cone, s[-1], s[-2], s[-3]):
    if o is not None:
        place([o], TX, TY, 0)
s.append(P(tube([(TX - 1.2, TY - 0.4, 3.6), (TX - 1.7, TY - 0.7, 3.5), (TX - 1.8, TY - 0.8, 2.6)], 0.12, seg=6, steps=6), 'plain', 0x3a4d78))
ic = icicles((TX - 1.3, TY - 0.6, 3.36), (TX + 0.6, TY - 1.25, 3.36), 8, (0.2, 0.6), 0.05, seed=3)
s.append(paint(ic, M('plain'), 0xcfeaff))
s += [mound(1.5, 1.2, 0.5, TX, TY, 0, seed=15, seg=11, rings=3), mound(1.4, 0.8, 0.5, 1.2, 3.6, 0, seed=16, seg=11, rings=3, yaw=30), mound(1.1, 0.8, 0.4, -5.8, 2.2, 0, seed=17, seg=10, rings=3)]

prop('halt', s, pools=[-7.0, -0.9, 4.0, 0.5, WARM, 0.9, -1.0, 4.0, 0.5, WARM, 1.6, 1.2, 3.4, 0.45, 0xffb765],
     steam=[5.6, 1.75, 5.9, 1.5, 1.4], solid=[4.6, 1.2, 2.9, TX, TY, 1.4, -2.0, 0.55, 1.2])

# ================================================================ what moves
FACE = math.radians(CAM)
fx, fy = math.sin(FACE), -math.cos(FACE)          # the way signs look, on the ground
arm = [P(bx(1.9, 0.07, 0.36, 0.95, 0, -0.18, bevel=0.0), 'plain', 0xd8283c), P(bx(0.2, 0.08, 0.37, 1.45, 0, -0.185, bevel=0), 'plain', 0xfff3df), P(bx(0.5, 0.06, 0.6, -0.15, 0, -0.3, bevel=0.02), 'plain', 0x3a4d78)]
prop('arm', arm, lift=9, at=[SIG[0] + fx * 0.2, SIG[1] + fy * 0.2, H + 4.9], yaw=CAM)
for nm, c, z in (('lens_r', 0xff3b30, 4.35), ('lens_g', 0x35e07a, 3.95)):
    prop(nm, [P(ball(0.17, (0, 0, 0), sub=2), 'glow3', c)], ao=False, at=[SIG[0] + fx * 0.2, SIG[1] + fy * 0.2, H + z], yaw=CAM)
for nm, L, w in (('hand_m', 0.52, 0.05), ('hand_h', 0.34, 0.075)):
    prop(nm, [P(bx(w, 0.03, L, 0, 0, -0.06, bevel=0), 'plain', 0xb5202f)], ao=False, at=[CLK[0] + fx * 0.2, CLK[1] + fy * 0.2, H + 3.5], yaw=CAM)
c = snowbody(1.1, 'bowler', 0xd8283c)
c += case(0.8, 0.28, 0.55, 0x8a4a34, 0.85, -0.05, 0.02, 0)
c.append(P(rod((0.42, -0.02, 1.35), (0.85, -0.05, 0.66), 0.045, 5), 'plain', 0x6a4a34))
c.append(P(rod((-0.42, -0.02, 1.35), (-0.55, -0.5, 1.5), 0.045, 5), 'plain', 0x6a4a34))
c.append(P(cyl(0.12, 0.05, (-0.55, -0.55, 1.52), rot=(math.pi / 2, 0, 0), seg=9, bevel=0), 'plain', 0xf2c860))
prop('commuter', c, lift=9, at=[-2.0, -3.9, H], yaw=-70)
m_ = penguin(1.35, coat=0x2b3b6a, scarf=0xd8283c)
m_ += [P(cy(0.36, 0.2, 0, 0, 2.02, r2=0.42, seg=10), 'plain', 0xd8283c), P(bx(0.5, 0.3, 0.05, 0, -0.42, 2.02, bevel=0.02), 'plain', 0x23242c), P(ball(0.07, (0, -0.4, 2.14), sub=1), 'plain', 0xf2c860)]
prop('master', m_, lift=9, at=[-5.0, -3.8, H], yaw=-75)
fl = [P(ball(0.3, (0, 0, -0.32), scale=(0.24, 0.55, 1.2), sub=1), 'plain', 0x2b3b6a), P(rod((0, -0.05, -0.6), (0, -0.75, -0.7), 0.03, 5), 'plain', WOOD_L), P(bx(0.03, 0.62, 0.5, 0, -0.72, -1.22, bevel=0), 'plain', 0x35c060)]
prop('flag', fl, lift=9, at=[0.6, 0, 1.4])

ship('place_halt', step=30, views=((-120, 36), (20, 30)), per=40, res=900, whole=True, ao_distance=1.6)
