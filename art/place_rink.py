"""
Plot 3, right on the front street: the company skating rink. Low, because the camera looks over it.
  rink                 everything that stands still. Front (-Y) looks at the gate, the town is behind it (+Y).
  deer                 a reindeer that has lost control, legs in all directions    (glides round and slowly turns)
  dancer, dancer_arm   an elf who can actually skate                               (spins; the arm is used twice)
  penguin              on its belly, much faster than it planned                   (laps along the boards)
  leg                  one leg with a skate on it, sticking out of the hole        (used twice, kicks)
Everything that moves is T_plain and built round its own pivot; `at` says where.
"""
from world import *

reset()
R = random.Random(303)

W, D = 13.6, 11.2          # ice, X by Y
CY = -1.3                  # its centre
RAD = 2.6
ICE_Z = 0.07


def rrect(w, d, r, n=6):
    pts = []
    for cx, cy__, a0 in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((cx + math.cos(a) * r, cy__ + math.sin(a) * r))
    return pts


s = []
# ---------------------------------------------------------------- the ice: rings of quads with a soft gradient, darker in the middle
out = [(x, y + CY) for x, y in rrect(W, D, RAD)]
vs, fs = [(0, CY, ICE_Z)], []
RN = 5
for j in range(1, RN + 1):
    for x, y in out:
        vs.append((x * j / RN, CY + (y - CY) * j / RN, ICE_Z))
m = len(out)
for i in range(m):
    fs.append((0, 1 + i, 1 + (i + 1) % m))
    for j in range(RN - 1):
        a, b = 1 + j * m + i, 1 + j * m + (i + 1) % m
        fs.append((a, a + m, b + m, b))
ice = face_up(raw(vs, fs, 'ice', angle=180))
P(ice, 'ice', 0xbfe2f7, uv=3.2)
shade(ice, lambda co, no, col: mixc(0x8fc4ea, 0xe4f3fd, ramp(max(abs(co.x) / (W / 2), abs(co.y - CY) / (D / 2)), 0.25, 1.0)))
s.append(ice)
LZ = ICE_Z + 0.012
# markings: red centre ring, two blue lines, and an outline nobody has explained
s.append(P(ribbon([(math.cos(k / 28 * TAU) * 1.6, CY + math.sin(k / 28 * TAU) * 1.6) for k in range(28)], 0.14, LZ), 'plain', 0xd8283c))
for sx in (-1, 1):
    s.append(P(ribbon([(sx * 3.3, CY - D / 2 + 0.35), (sx * 3.3, CY + D / 2 - 0.35)], 0.14, LZ, False), 'plain', 0x2f6fd0))
body = [(0.0, 1.0), (0.24, 0.92), (0.3, 0.68), (0.2, 0.48), (0.42, 0.36), (0.95, 0.62), (1.12, 0.46), (0.98, 0.3), (0.48, 0.0), (0.42, -0.42), (0.62, -0.95), (1.0, -1.25), (0.86, -1.46),
        (0.5, -1.22), (0.06, -0.62), (-0.22, -1.05), (-0.3, -1.62), (-0.58, -1.6), (-0.52, -0.95), (-0.36, -0.38), (-0.42, 0.06), (-0.82, -0.26), (-1.02, -0.1), (-0.9, 0.1), (-0.42, 0.42), (-0.2, 0.5), (-0.3, 0.7), (-0.22, 0.92)]
ang = math.radians(28)
bp = [(-4.75 + (x * math.cos(ang) - y * math.sin(ang)) * 1.05, CY - 2.2 + (x * math.sin(ang) + y * math.cos(ang)) * 1.05) for x, y in body]
s.append(P(ribbon(bp, 0.13, LZ), 'plain', 0xffffff))
for i in range(16):  # scratches
    a0 = R.uniform(0, TAU)
    rr_ = R.uniform(0.8, 4.2)
    x, y = R.uniform(-3.4, 3.4), CY + R.uniform(-2.4, 2.4)
    span = R.uniform(0.5, 1.7)
    pts = [(max(-W / 2 + 0.5, min(W / 2 - 0.5, x + math.cos(a0 + span * k / 8) * rr_)), max(CY - D / 2 + 0.5, min(CY + D / 2 - 0.5, y + math.sin(a0 + span * k / 8) * rr_ * 0.8))) for k in range(9)]
    s.append(P(ribbon(pts, 0.045, LZ - 0.004, False), 'plain', 0xf2faff))

# ---------------------------------------------------------------- the hole
HX, HY = 3.9, CY - 2.7
hole = [(HX + math.cos(k / 9 * TAU) * R.uniform(0.72, 1.0), HY + math.sin(k / 9 * TAU) * R.uniform(0.6, 0.85)) for k in range(9)]
hv = [(x, y, LZ + 0.004) for x, y in hole] + [(HX, HY, LZ + 0.004)]
s.append(P(face_up(raw(hv, [(k, (k + 1) % 9, 9) for k in range(9)], 'hole', angle=180)), 'plain', 0x1d3f66))
for k in range(9):
    x, y = hole[k]
    if k % 4 == 2:
        continue
    c = bx(0.55, 0.3, 0.16, x + (x - HX) * 0.18, y + (y - HY) * 0.18, ICE_Z - 0.02, rot=(R.uniform(-0.3, 0.3), R.uniform(-0.35, 0.35), k / 9 * TAU + 1.5), bevel=0.03)
    s.append(P(c, 'plain', R.choice((0xe4f4ff, 0xc3e2f8, 0xf4fbff))))
for k in range(7):  # cracks
    a = k / 7 * TAU + 0.3
    p = [(HX + math.cos(a) * 0.9, HY + math.sin(a) * 0.75)]
    for q in range(3):
        a += R.uniform(-0.5, 0.5)
        p.append((min(W / 2 - 0.3, p[-1][0] + math.cos(a) * R.uniform(0.3, 0.7)), max(CY - D / 2 + 0.3, p[-1][1] + math.sin(a) * R.uniform(0.3, 0.7))))
    s.append(P(ribbon(p, 0.06, LZ, False), 'plain', 0x5d93c4))
sg = board(1.7, 0.66, ['THIN ICE'], 0, 0, 0.72, 0xf2c21a, 0x23242c, 0.06, 0.38, m='plain', frame=0x23242c)
for sx in (-1, 1):
    sg.append(P(rod((sx * 0.5, 0.05, 1.2), (sx * 0.62, 0.42, 0), 0.035, 4), 'plain', WOOD_D))
    sg.append(P(rod((sx * 0.5, 0.02, 1.2), (sx * 0.62, -0.2, 0), 0.035, 4), 'plain', WOOD_D))
s += place(sg, HX - 1.9, HY + 0.75, ICE_Z, -14)

# ---------------------------------------------------------------- boards round it, open towards the street
brd = [(x, y + CY) for x, y in rrect(W + 0.24, D + 0.24, RAD + 0.1, 5)]
fine = []
for i in range(len(brd)):  # resample to panels of about 1.3 m
    a, b = Vector(brd[i]), Vector(brd[(i + 1) % len(brd)])
    k = max(1, round((b - a).length / 1.35))
    fine += [a.lerp(b, q / k) for q in range(k)]
snowy = []
for i in range(len(fine)):
    a, b = fine[i], fine[(i + 1) % len(fine)]
    mid = (a + b) / 2
    if mid.y > CY + D / 2 - 0.2 and abs(mid.x) < 1.6:
        continue  # the gate on the town side
    L = (b - a).length
    yaw = math.degrees(math.atan2(b.y - a.y, b.x - a.x))
    pan = [P(bx(L + 0.03, 0.11, 0.72, 0, 0, 0, bevel=0), 'plain', 0xf4f1ea),
           P(bx(L + 0.03, 0.15, 0.14, 0, 0, 0, bevel=0), 'plain', 0xf2c21a)]
    snowy += place([P(bx(L + 0.05, 0.2, 0.1, 0, 0, 0.7, bevel=0.03), 'plain', 0xd8283c if i % 2 else 0x2f6fd0)], mid.x, mid.y, 0, yaw)
    s += place(pan, mid.x, mid.y, 0, yaw)
s += snowy
for (tx, w_, x_, c_, ink) in (('BRING A LAWYER', 3.4, -2.6, 0xf2c21a, 0x23242c), ('SKATE NOW. SUE LATER.', 4.0, 2.0, 0x2f8f5b, 0xfff3df)):
    s.append(P(bx(w_, 0.03, 0.48, x_, CY - D / 2 - 0.19, 0.19, bevel=0), 'plain', c_))
    s.append(letters(tx, 0.34, 0.02, x_, CY - D / 2 - 0.21, 0.43, ink))

# ---------------------------------------------------------------- four masts, fairy lights crossing over the middle
tops = []
for sx in (-1, 1):
    for sy in (-1, 1):
        x, y = sx * (W / 2 + 0.1), CY + sy * (D / 2 + 0.1)
        H = 3.9 if sy < 0 else 4.7
        s.append(P(cy(0.085, H, x, y, 0, r2=0.06, seg=6), 'plain', 0x2a5f47))
        for q in range(3):
            s.append(P(cy(0.1, 0.12, x, y, 0.9 + q * 1.1, seg=6), 'plain', 0xf2c860))
        s.append(P(ball(0.17, (x, y, H + 0.1), sub=1), 'bulb', (0xff3d81, 0x3df2ff, 0xffc46b, 0x35e07a)[(sx + 1) // 2 * 2 + (sy + 1) // 2]))
        s.append(mound(0.55, 0.5, 0.25, x, y, 0, seed=int(20 + sx * 3 + sy), seg=8, rings=2))
        tops.append(Vector((x, y, H)))
hub = Vector((0, CY, 3.7))
for i, t in enumerate(tops):
    s += fairy(t, hub, 11, 0.55, 0.085, seed=i)
s += fairy(tops[1], tops[3], 16, 0.8, 0.085, seed=7)
s += fairy(tops[0], tops[1], 13, 0.6, 0.085, seed=8)
s += fairy(tops[2], tops[3], 13, 0.6, 0.085, seed=9)
# a mirror ball where they meet: it is still 1979 up here
s.append(P(ball(0.34, tuple(hub - Vector((0, 0, 0.35))), sub=2), 'metal', 0xe8f2ff, uv=0.5))


# ---------------------------------------------------------------- behind the boards: skate rental, the accident board, the shovelled snow
def hut():
    o = [P(bx(2.7, 1.7, 2.1, 0, 0, 0.12, bevel=0.03), 'plank', 0xc85a3c, uv=1.4, jitter=0.05),
         P(bx(2.9, 1.9, 0.16, 0, 0, 0, bevel=0.02), 'plank', WOOD_D, uv=1.4),
         P(bx(1.9, 0.06, 0.95, 0, -0.85, 1.1, bevel=0), 'glow1', 0xffb765),
         P(bx(2.1, 0.5, 0.09, 0, -1.02, 1.03, bevel=0.02), 'plank', WOOD_L, uv=1.2)]
    for sx in (-1, 0, 1):
        o.append(P(bx(0.09, 0.1, 1.05, sx * 0.98, -0.88, 1.07, bevel=0), 'plain', 0xfff3df))
    for i in range(4):  # boots on the counter, all for the same foot
        c = (0xd8283c, 0x2f6fd0, 0xf2c21a, 0x2f8f5b)[i]
        bt = [P(bx(0.15, 0.17, 0.26, 0, 0.05, 0.05, bevel=0.03), 'plain', c), P(bx(0.14, 0.32, 0.12, 0, -0.03, 0.05, bevel=0.03), 'plain', c),
              P(bx(0.03, 0.38, 0.05, 0, -0.03, 0, bevel=0), 'plain', 0xdfe8f5)]
        o += place(bt, -0.68 + i * 0.45, -1.08, 1.12, 8)
    roof = []
    for sy in (-1, 1):  # low at the eaves, high at the ridge
        r = P(bx(3.2, 1.35, 0.1, 0, 0, 0, bevel=0.02), 'plank', 0x8a4a34, uv=1.2)
        tilt(r, rx=-34 * sy)
        roof += place([r], 0, sy * 0.53, 2.52)
    o += roof
    gb = slab([(-0.85, 0), (0.85, 0), (0, 0.6)], 2.6, bevel=0)
    o += place([P(gb, 'plank', 0xc85a3c, uv=1.4)], 0, 0, 2.2, 90)
    o.append(snow_on(roof, 0.17, 0.09, 260, seed=5, slope=0.4))
    b = board(2.9, 0.8, ['SKATE RENTAL', 'LEFT FEET ONLY'], 0, 0, 0, 0x2f5fb0, 0xfff3c8, 0.07, (0.4, 0.34), m='plain', frame=0xf2c21a)
    tilt(b, rx=-10)
    o += place(b, 0, -1.22, 2.3)
    return o


s += place(hut(), -4.7, CY + D / 2 + 1.75, 0, 8)
# the board that is changed by hand, often
b = board(3.5, 1.5, ['DAYS WITHOUT', 'ACCIDENT'], 0, 0, 1.2, 0x2f8f6b, 0xffffff, 0.09, (0.56, 0.62), m='plain', frame=0xf4f1ea)
card = P(bx(0.95, 0.06, 1.2, 0, -0.03, 2.8, bevel=0.03), 'plain', 0xf4f1ea)
b += [card, letters('0', 1.05, 0.03, 0, -0.07, 3.4, 0xd8283c)]
for sx in (-1, 1):
    b.append(P(bx(0.13, 0.13, 2.9, sx * 1.3, 0.1, 0, bevel=0.02), 'plain', WOOD_D))
b.append(snow_on([b[0], card], 0.13, 0.08, 120, seed=8, slope=0.8))
b += [mound(0.6, 0.5, 0.25, -1.3, 0, 0, seed=41, seg=8, rings=2), mound(0.7, 0.5, 0.3, 1.3, 0.1, 0, seed=42, seg=8, rings=2)]
s += place(b, 4.6, CY + D / 2 + 1.3, 0, -7)
s += [mound(1.7, 0.9, 0.8, -7.4, CY - 5.5, 0, seed=51, seg=12, rings=3, yaw=40), mound(1.2, 0.8, 0.55, 7.4, CY - 5.4, 0, seed=52, seg=10, rings=3, yaw=-40),
      mound(1.3, 0.8, 0.5, 7.7, CY + 5.0, 0, seed=53, seg=10, rings=3, yaw=60)]
sh = [P(rod((0, 0, 0.5), (0.5, 0.1, 1.9), 0.035, 5), 'plain', WOOD_L), P(bx(0.5, 0.07, 0.5, -0.1, 0, 0.18, rot=(0, 0.35, 0), bevel=0.02), 'plain', 0xd8283c)]
s += place(sh, -7.4, CY - 5.4, 0.3, 20)
prop('rink', s, pools=[-4.7, CY + D / 2 + 0.3, 3.4, 0.5, 0xffb765])


# ================================================================ who is on it

def skate(x, y, z, yaw=0.0):
    """A blade under a foot."""
    return place([P(bx(0.05, 0.62, 0.07, 0, -0.05, 0, bevel=0), 'plain', 0xe4edf7), P(bx(0.04, 0.05, 0.1, 0, -0.2, 0.06, bevel=0), 'plain', 0xb9c6da), P(bx(0.04, 0.05, 0.1, 0, 0.1, 0.06, bevel=0), 'plain', 0xb9c6da)], x, y, z, yaw)


FUR, FUR_L = 0x9a6644, 0xe0bd94
d = [P(ball(0.62, (0, 0.1, 1.12), scale=(0.86, 1.4, 0.8), sub=2), 'plain', FUR),
     P(ball(0.45, (0, 0.05, 0.92), scale=(0.9, 1.5, 0.75), sub=1), 'plain', FUR_L),
     P(ball(0.14, (0, 1.0, 1.35), sub=1), 'plain', FUR_L),
     P(tube([(0, -0.55, 1.3), (0, -0.85, 1.65), (0, -0.95, 1.95)], lambda u: 0.3 - 0.07 * u, seg=8, steps=4), 'plain', FUR),
     P(ball(0.34, (0, -1.08, 2.12), scale=(0.9, 1.15, 0.92), sub=2), 'plain', FUR),
     P(ball(0.24, (0, -1.42, 2.0), scale=(1, 1.05, 0.85), sub=1), 'plain', FUR_L),
     P(ball(0.11, (0, -1.66, 2.08), sub=1), 'plain', 0xe0283c),
     P(torus(0.3, 0.085, (0, -0.8, 1.6), rot=(0.55, 0, 0), seg=10, ring=5), 'plain', 0x2f8f5b),
     P(bx(0.17, 0.05, 0.62, 0.24, -0.92, 1.02, rot=(0.3, 0.3, 0), bevel=0), 'plain', 0x2f8f5b)]
for sx in (-1, 1):
    d.append(P(ball(0.12, (sx * 0.16, -1.32, 2.3), sub=1), 'plain', 0xffffff))   # eyes wide open
    d.append(P(ball(0.055, (sx * 0.17, -1.43, 2.32), sub=1), 'plain', 0x23242c))
    d.append(P(ball(0.17, (sx * 0.4, -0.95, 2.22), scale=(1.3, 0.5, 0.6), rot=(0, sx * 0.5, 0), sub=1), 'plain', FUR))
    d.append(P(tube([(sx * 0.14, -0.98, 2.38), (sx * 0.36, -0.9, 2.75), (sx * 0.72, -0.95, 3.0)], 0.05, seg=5, steps=5), 'plain', 0xe9cfa4))
    d.append(P(rod((sx * 0.36, -0.9, 2.75), (sx * 0.28, -1.15, 3.02), 0.04, 4, r2=0.02), 'plain', 0xe9cfa4))
    d.append(P(rod((sx * 0.55, -0.93, 2.92), (sx * 0.5, -1.1, 3.2), 0.035, 4, r2=0.02), 'plain', 0xe9cfa4))
    for sy, ex, ey in ((-1, 1.05, -1.0), (1, 0.95, 1.15)):  # legs going four ways
        hip, foot = Vector((sx * 0.35, sy * 0.5 + 0.1, 0.95)), Vector((sx * ex, ey, 0.2))
        knee = hip.lerp(foot, 0.5) + Vector((sx * 0.12, 0, 0.16))
        d.append(P(tube([hip, knee, foot], lambda u: 0.15 - 0.05 * u, seg=6, steps=4), 'plain', FUR))
        d.append(P(ball(0.14, tuple(foot), scale=(1, 1.3, 0.8), sub=1), 'plain', 0xd8283c))
        d += skate(foot.x, foot.y, 0.02, sx * sy * 38)
prop('deer', d, lift=9, at=[-1.5, CY + 1.0, ICE_Z])

e = elf(coat=0xc8327a, hat=0xf2c21a, s=1.05)
db = e['body']
db += skate(-0.18, -0.1, -0.12) + skate(0.18, -0.1, -0.12)
tutu = lathe([(0.3, 0.78), (0.86, 0.66), (0.9, 0.72), (0.34, 0.9)], 14, angle=180)
warp(tutu, lambda co: Vector((co.x, co.y, co.z + 0.07 * math.sin(math.atan2(co.y, co.x) * 7) * (math.hypot(co.x, co.y) > 0.6))))
db.append(P(tutu, 'plain', 0xffc9e0))
place(db, 0, 0, 0.12)
prop('dancer', db, lift=9, at=[1.2, CY + 1.8, ICE_Z])
prop('dancer_arm', e['arm'], lift=9, at=[1.2 + e['shoulder'][0], CY + 1.8, ICE_Z + e['shoulder'][2] + 0.12])

pg = penguin(1.05, scarf=0xf2c21a)
tilt(pg, rx=78, pivot=(0, 0, 0))     # flat on its belly, head first
place(pg, 0, 0.75, 0.42)
prop('penguin', pg, lift=9, at=[0, CY - D / 2 + 1.2, ICE_Z])

lg = [P(tube([(0, 0, -0.5), (0, 0, 0.35), (0, -0.05, 0.85)], 0.15, seg=7, steps=5), 'plain', 0x2f6fd0),
      P(cy(0.19, 0.1, 0, -0.05, 0.8, seg=7), 'plain', 0xfff3df),
      P(cy(0.17, 0.32, 0, -0.05, 0.86, seg=7), 'plain', 0x7a4a34),
      P(ball(0.17, (0, -0.16, 1.2), scale=(0.95, 1.7, 0.75), sub=1), 'plain', 0x7a4a34)]
bl = skate(0, 0, 0)
tilt(bl, rx=180)
lg += place(bl, 0, -0.16, 1.45)
prop('leg', lg, lift=9, at=[HX, HY, ICE_Z])

ship('place_rink', step=26, views=((-15, 38), (165, 32)), per=40, res=900, whole=True, ao_distance=1.6)
