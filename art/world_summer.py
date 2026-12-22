"""
Six weeks of summer: what comes up when the snow gives in. All T_plain, so everything moves and fades as one mesh
(src/assets/northpole/world-summer.ts scales each piece up and down).
  grass_a..c      patches of tufts, 1 to 1.8 m across     flowers_a..c   the same with daisies, poppies, something blue
  puddle_a, b     meltwater with a rim of mud             mud_a, b       churned mud for the streets
  sunbather, parasol, melted, boat, grill, flamingo, sign_summer, hose       the staff at leisure
"""
from world import *

reset()
R = random.Random(77)
G0, G1, G2 = 0x55802c, 0x86b43c, 0xc2d95a   # the thawed ground of the town is this yellow-green


def blade(x, y, h, lean, az, w, c0, c1):
    """One bent leaf: 3 triangles, each side."""
    dx, dy = math.cos(az), math.sin(az)
    px, py = -dy * w / 2, dx * w / 2
    m = Vector((x + dx * lean * 0.35, y + dy * lean * 0.35, h * 0.6))
    t = Vector((x + dx * lean, y + dy * lean, h))
    vs = [(x - px, y - py, 0), (x + px, y + py, 0), (m.x + px * 0.8, m.y + py * 0.8, m.z), (m.x - px * 0.8, m.y - py * 0.8, m.z), tuple(t)]
    return vs * 2, [(0, 1, 2, 3), (3, 2, 4), (8, 7, 6, 5), (9, 7, 8)]


def tufts(n, rad, h, seed, c0=G0, c1=G1, per=5):
    r = random.Random(seed)
    vs, fs, tone = [], [], []
    for i in range(n):
        a, d = r.uniform(0, TAU), rad * math.sqrt(r.random())
        x, y = math.cos(a) * d, math.sin(a) * d
        k = r.uniform(0.7, 1.25) * (1 - 0.35 * d / rad)
        for j in range(per):
            az = j / per * TAU + r.uniform(-0.3, 0.3)
            v, f = blade(x + math.cos(az) * 0.05, y + math.sin(az) * 0.05, h * k * r.uniform(0.7, 1.15), h * r.uniform(0.25, 0.75), az, 0.17, c0, c1)
            m = len(vs)
            vs += v
            fs += [tuple(q + m for q in g) for g in f]
            tone += [r.uniform(0.85, 1.12)] * len(v)
    ob = raw(vs, fs, 'grass', angle=180)
    P(ob, 'plain', c1)
    lo, hi, top = lin(c0), lin(c1), lin(G2)
    shade(ob, lambda co, no, col: tuple(mix_(lo[i], mix_(hi[i], top[i], ramp(co.z, h * 0.6, h * 1.3)), ramp(co.z, 0, h * 0.7)) for i in range(3)))
    # normals up: grass is lit like the ground it stands on
    up(ob)
    return ob


def mix_(a, b, t):
    return a + (b - a) * t


def up(ob):
    me = ob.data
    me.normals_split_custom_set([(0.0, 0.0, 1.0)] * len(me.loops))


def disc(r, seg, seed, color, z, wob=0.18, sq=1.0):
    vs = [(0, 0, z)]
    for i in range(seg):
        a = i / seg * TAU
        k = r * (1 + wob * noise.noise(Vector((math.cos(a) * 1.4 + seed * 3.1, math.sin(a) * 1.4, seed * 1.7))) * 2)
        vs.append((math.cos(a) * k, math.sin(a) * k * sq, z))
    return P(face_up(raw(vs, [(0, 1 + i, 1 + (i + 1) % seg) for i in range(seg)], 'disc', angle=180)), 'plain', color)


def rim_disc(r, seg, seed, c0, c1, z, h, wob=0.16, sq=0.8):
    """A low patch of earth: flat in the middle, its edge sinking into the ground."""
    vs = [(0, 0, z + h)]
    for j, (k0, zz) in enumerate(((0.55, z + h), (0.85, z + h * 0.8), (1.0, z - 0.04))):
        for i in range(seg):
            a = i / seg * TAU
            k = r * k0 * (1 + wob * noise.noise(Vector((math.cos(a) * 1.6 + seed * 3.1, math.sin(a) * 1.6, seed * 1.7 + j * 0.2))) * 2)
            vs.append((math.cos(a) * k, math.sin(a) * k * sq, zz))
    fs = [(0, 1 + i, 1 + (i + 1) % seg) for i in range(seg)]
    for j in range(2):
        for i in range(seg):
            a, b = 1 + j * seg + i, 1 + j * seg + (i + 1) % seg
            fs.append((a, a + seg, b + seg, b))
    ob = P(face_up(raw(vs, fs, 'earth', angle=180)), 'plain', c0)
    a0, a1 = lin(c0), lin(c1)
    n = lambda co: 0.5 + 0.5 * noise.noise(Vector((co.x * 1.7, co.y * 1.7, seed)))
    return shade(ob, lambda co, no, col: tuple(mix_(a0[i], a1[i], n(co)) for i in range(3)))


for nm, n, rad, h, sd in (('grass_a', 9, 0.9, 0.5, 1), ('grass_b', 13, 1.25, 0.42, 2), ('grass_c', 5, 0.55, 0.62, 3)):
    prop(nm, [tufts(n, rad, h, sd)], ao=False)


def bloom(x, y, z, r, petal, heart, n=5, seed=0):
    """A flat flower that looks at the sky and a little at the camera."""
    vs, fs = [(0, 0, 0.03)], []
    for i in range(n * 2):
        a = i / (n * 2) * TAU + seed
        k = r if i % 2 == 0 else r * 0.62
        vs.append((math.cos(a) * k, math.sin(a) * k, 0.05 if i % 2 == 0 else 0.0))
    fs = [(0, 1 + i, 1 + (i + 1) % (n * 2)) for i in range(n * 2)]
    o = P(face_up(raw(vs, fs, 'bloom', angle=180)), 'plain', petal)
    h = P(cy(r * 0.34, 0.06, 0, 0, 0.02, seg=5), 'plain', heart)
    return place(tilt([o, h], rx=24), x, y, z)


for nm, petal, heart, n, h, sd in (('flowers_a', 0xffffff, 0xffc93c, 6, 0.55, 5), ('flowers_b', 0xf0402f, 0x2b2430, 5, 0.6, 6), ('flowers_c', 0x6a7cf0, 0xffe26a, 7, 0.5, 7)):
    r = random.Random(sd)
    o = [tufts(7, 0.8, 0.36, sd)]
    for i in range(n):
        a, d = i / n * TAU + r.uniform(-0.4, 0.4), 0.75 * math.sqrt(r.uniform(0.1, 1))
        x, y, hh = math.cos(a) * d, math.sin(a) * d, h * r.uniform(0.8, 1.2)
        o.append(P(rod((x, y, 0), (x, y - 0.03, hh), 0.022, 3), 'plain', 0x5b9440))
        o += bloom(x, y, hh, 0.2 * r.uniform(0.85, 1.15), petal, heart, 5 if petal != 0xffffff else 6, r.uniform(0, 1))
    prop(nm, o, ao=False)

for nm, r_, sd in (('puddle_a', 1.5, 11), ('puddle_b', 1.0, 12)):
    o = [rim_disc(r_ * 1.12, 22, sd, 0x5c5246, 0x74695a, 0.0, 0.035)]
    w = disc(r_, 22, sd, 0x5fa8dc, 0.055, 0.16, 0.8)
    lo, hi = lin(0x3f86c4), lin(0xa9dbf6)
    shade(w, lambda co, no, col: tuple(mix_(lo[i], hi[i], ramp(co.y, -r_ * 0.7, r_ * 0.8)) for i in range(3)))
    o.append(w)
    for (x, y, l, wd) in ((-0.2, 0.36, 0.8, 0.09), (0.15, 0.18, 0.45, 0.06), (-0.45, -0.2, 0.3, 0.05)):  # the sky in it
        o.append(P(ribbon([(x * r_ - l * r_ / 2, y * r_), (x * r_ + l * r_ / 2, y * r_ + 0.06)], wd * r_, 0.062, False), 'plain', 0xf2fbff))
    prop(nm, o, ao=False)
for nm, r_, sd in (('mud_a', 1.7, 21), ('mud_b', 1.2, 22)):
    o = [rim_disc(r_, 20, sd, 0x54473a, 0x6b5c4b, 0.0, 0.03, 0.34, 0.62)]
    r = random.Random(sd)
    for i in range(7):  # bootprints
        x = -r_ * 0.6 + i * r_ * 0.2
        o += place([disc(0.15, 7, i, 0x3d3328, 0.042, 0.0, 0.55)], x, (0.13 if i % 2 else -0.13), 0, 8)
    prop(nm, o, ao=False)

# ---------------------------------------------------------------- an elf on a deck chair, done to a turn
CLOTH = (0xf2c21a, 0xffffff)


def deckchair():
    o = []
    for sx in (-1, 1):
        o.append(P(beam((sx * 0.6, -1.15, 0.05), (sx * 0.6, 0.75, 1.5), 0.09, 0.09), 'plain', 0xb5794a))
        o.append(P(beam((sx * 0.52, 0.65, 0.05), (sx * 0.52, -0.85, 0.75), 0.09, 0.09), 'plain', 0xb5794a))
    for i in range(6):
        x0, x1 = -0.54 + i * 0.18, -0.36 + i * 0.18
        pr = [(-0.98, 0.62), (-0.55, 0.42), (-0.1, 0.48), (0.35, 0.98), (0.68, 1.42)]
        vs = [(x, y, z) for y, z in pr for x in (x0, x1)]
        vs += [(x, y, z - 0.03) for x, y, z in vs]
        n = len(pr) * 2
        fs = [(k * 2, k * 2 + 1, k * 2 + 3, k * 2 + 2) for k in range(4)] + [(n + k * 2 + 2, n + k * 2 + 3, n + k * 2 + 1, n + k * 2) for k in range(4)]
        o.append(P(smooth(raw(vs, fs, 'cloth', angle=60), 60), 'plain', CLOTH[i % 2]))
    return o


BURN = 0xff8a6a
o = deckchair()
o += [P(ball(0.36, (0, -0.02, 0.86), scale=(1, 1.25, 0.95), rot=(0.75, 0, 0), sub=2), 'plain', BURN), P(ball(0.3, (0, -0.3, 0.72), scale=(1.08, 1, 0.8), sub=1), 'plain', 0xd8283c),
      P(ball(0.33, (0, 0.5, 1.5), scale=(1, 0.95, 0.92), sub=2), 'plain', BURN), P(ball(0.09, (0, 0.2, 1.58), sub=1), 'plain', 0xff5a40)]
for sx in (-1, 1):
    o.append(P(tube([(sx * 0.17, -0.45, 0.72), (sx * 0.24, -0.85, 0.86), (sx * 0.26, -1.3, 0.5)], 0.11, seg=6, steps=5), 'plain', BURN))
    o.append(P(ball(0.13, (sx * 0.27, -1.36, 0.52), scale=(0.8, 0.7, 1.3), sub=1), 'plain', BURN))
    o.append(P(tube([(sx * 0.32, 0.22, 1.18), (sx * 0.62, -0.02, 1.0), (sx * 0.64, -0.32, 0.8)], 0.085, seg=6, steps=5), 'plain', BURN))
    o.append(P(bx(0.22, 0.05, 0.13, sx * 0.13, 0.19, 1.62, rot=(-0.35, 0, 0), bevel=0), 'plain', 0x23242c))
    o.append(P(cyl(0.09, 0.28, (sx * 0.42, 0.52, 1.56), rot=(0, sx * 1.15, 0), r2=0.01, seg=5, bevel=0), 'plain', BURN))
h_ = tube([(0, 0.6, 1.68), (0.02, 0.76, 1.86), (0.12, 0.95, 1.86), (0.3, 1.02, 1.66)], lambda u: 0.3 * (1 - u) ** 0.8 + 0.03, seg=8, steps=6, caps=False)
o += [P(h_, 'plain', 0xd8283c), P(torus(0.3, 0.07, (0, 0.6, 1.68), rot=(-0.6, 0, 0), seg=10, ring=5), 'plain', 0xfff3df), P(ball(0.09, (0.31, 1.02, 1.6), sub=1), 'plain', 0xfff3df)]
# a drink on a crate, with a straw and an umbrella
o += place([P(bx(0.6, 0.6, 0.5, 0, 0, 0, bevel=0.0), 'plain', 0xb5794a), P(cy(0.1, 0.32, 0, 0, 0.5, r2=0.15, seg=8), 'plain', 0xff7ab0), P(rod((0.02, 0, 0.7), (0.12, 0, 1.05), 0.02, 4), 'plain', 0xffffff),
            P(cyl(0.16, 0.08, (-0.1, -0.04, 0.95), rot=(0.3, -0.3, 0), r2=0.01, seg=6, bevel=0), 'plain', 0x3df2c0)], 1.15, -0.2, 0)
prop('sunbather', o)

o = [P(cy(0.07, 2.9, 0, 0, 0, seg=6), 'plain', 0xfff3df), P(ball(0.11, (0, 0, 2.98), sub=1), 'plain', 0xf2c21a)]
for k in range(12):
    a0, a1 = k / 12 * TAU, (k + 1) / 12 * TAU
    vs = [(0, 0, 2.95)] + [(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((0.9, 2.72), (1.7, 2.25)) for a in (a0, a1)]
    vs += [(x, y, z - 0.03) for x, y, z in vs]
    o.append(P(raw(vs, [(0, 1, 2), (1, 3, 4, 2), (7, 6, 5), (7, 9, 8, 6)], 'para', angle=40), 'plain', 0x2f9fd8 if k % 2 else 0xffffff))
tilt(o, rx=9, ry=8)
prop('parasol', o)

# ---------------------------------------------------------------- he had plans for the autumn
o = [rim_disc(1.6, 22, 31, 0x5c5246, 0x74695a, 0, 0.03), disc(1.45, 22, 31, 0x7ec0ea, 0.05, 0.16, 0.85),
     P(ball(0.85, (0, 0, 0.1), scale=(1, 0.85, 0.5), sub=2), 'plain', 0xf4f8ff), P(ball(0.46, (0.06, 0.02, 0.62), scale=(1, 0.95, 0.72), sub=2), 'plain', 0xf4f8ff),
     P(cyl(0.065, 0.42, (0.02, -0.6, 0.5), rot=(math.pi / 2 + 0.55, 0, 0), r2=0.005, seg=6, bevel=0), 'plain', 0xff7a1f),
     P(torus(0.5, 0.1, (0.02, 0, 0.36), rot=(0.1, 0.12, 0), seg=11, ring=5), 'plain', 0xd8283c), P(bx(0.2, 0.7, 0.05, 0.5, -0.75, 0.12, rot=(0.12, 0, 0.3), bevel=0), 'plain', 0xd8283c)]
tp = [P(lathe([(0, 0), (0.44, 0), (0.45, 0.04), (0.27, 0.05), (0.29, 0.48), (0, 0.48)], 10, angle=50), 'plain', 0x3a3f55), P(cy(0.285, 0.1, 0, 0, 0.06, seg=10), 'plain', 0xf2c21a)]
tilt(tp, ry=16, rx=-6)
o += place(tp, 0.1, 0.05, 0.88)
for sx in (-1, 1):
    o.append(P(ball(0.055, (0.04 + sx * 0.16, -0.38, 0.76 - (sx > 0) * 0.1), sub=1), 'plain', 0x23242c))
    o.append(P(rod((sx * 0.55, 0, 0.42), (sx * 1.35, -0.3, 0.08), 0.045, 5, r2=0.03), 'plain', 0x7a5236))
for i in range(5):  # the mouth has slipped
    o.append(P(ball(0.035, (-0.1 + i * 0.07, -0.44, 0.58 + abs(i - 2) * -0.03), sub=0), 'plain', 0x23242c))
sg = board(1.5, 0.62, ['BACK IN', 'NOVEMBER'], 0, 0, 0.55, 0xf4e6c4, 0x23242c, 0.05, 0.26, m='plain')
sg.append(P(bx(0.1, 0.1, 0.8, 0, 0.07, 0, bevel=0), 'plain', WOOD_D))
o += place(sg, 1.75, 0.25, 0, -14)
prop('melted', o)

# ---------------------------------------------------------------- a rowing boat, and what floats beside it
o = []
SEC = 9
vs, fs = [], []
for i in range(SEC):  # hull along X
    u = i / (SEC - 1) * 2 - 1
    w = 0.78 * (1 - abs(u) ** 2.6 * (1.0 if u > 0 else 0.45))
    top = 0.62 + 0.24 * u * u
    bot = 0.02 + 0.22 * max(0, u) ** 3
    x = u * 2.0
    for yy, zz in ((-w, top), (-w * 0.8, bot + (top - bot) * 0.35), (0, bot), (w * 0.8, bot + (top - bot) * 0.35), (w, top)):
        vs.append((x, yy, zz))
m = len(vs)
for i in range(SEC - 1):
    for j in range(4):
        a = i * 5 + j
        fs.append((a, a + 1, a + 6, a + 5))
fs.append((0, 1, 2, 3, 4)[::-1])
hull = raw(vs, fs, 'hull', angle=50)
hull = mod(hull, 'SOLIDIFY', thickness=0.07, offset=1)
hull.data.update()
P(hull, 'plain', 0xd8283c)
wh, rd, wd = lin(0xfff3df), lin(0xc8283c), lin(0xb5794a)
shade(hull, lambda co, no, col: wh if co.z > 0.52 + 0.24 * (co.x / 2.0) ** 2 else rd)
o.append(hull)
for x in (-1.1, 0.0, 1.0):
    o.append(P(bx(0.36, 1.28 - abs(x) * 0.22, 0.06, x, 0, 0.48, bevel=0), 'plain', 0xb5794a))
for sy in (-1, 1):
    o.append(P(rod((0.1, sy * 0.5, 0.75), (-0.7, sy * 2.0, 0.2), 0.04, 5), 'plain', 0xc89258))
    bl = P(bx(0.7, 0.2, 0.04, 0, 0, 0, bevel=0), 'plain', 0xfff3df)
    o += place([bl], -0.86, sy * 2.3, 0.1, -sy * 62)
o.append(letters('TITANIC II', 0.3, 0.01, 0.05, -0.80, 0.52, 0xfff3df))
prop('boat', o)

# a rubber ring in the shape of a flamingo
o = [P(torus(0.62, 0.24, (0, 0, 0.24), seg=14, ring=7), 'plain', 0xff7ab8), P(tube([(0, -0.6, 0.35), (0, -0.95, 0.75), (0, -0.7, 1.15), (0, -0.78, 1.45), (0, -1.02, 1.42)], lambda u: 0.14 - 0.03 * u, seg=7, steps=10), 'plain', 0xff7ab8),
     P(ball(0.18, (0, -0.98, 1.45), sub=1), 'plain', 0xff7ab8), P(cyl(0.08, 0.3, (0, -1.2, 1.36), rot=(math.pi / 2 + 0.6, 0, 0), r2=0.02, seg=6, bevel=0), 'plain', 0x23242c),
     P(cyl(0.2, 0.4, (0, 0.85, 0.5), rot=(-0.7, 0, 0), r2=0.02, seg=6, bevel=0), 'plain', 0xff9ccc)]
for sx in (-1, 1):
    o.append(P(ball(0.04, (sx * 0.15, -1.06, 1.52), sub=1), 'plain', 0x23242c))
prop('flamingo', o)

# ---------------------------------------------------------------- the grill, and the weather report
o = [P(lathe([(0, 0.85), (0.35, 0.9), (0.55, 1.12), (0.56, 1.2), (0, 1.2)], 12, angle=50), 'plain', 0x3a4d78), P(cy(0.5, 0.03, 0, 0, 1.2, seg=12), 'plain', 0xff6a2a)]
for k in range(3):
    a = k / 3 * TAU + 0.5
    o.append(P(rod((math.cos(a) * 0.3, math.sin(a) * 0.3, 0.95), (math.cos(a) * 0.55, math.sin(a) * 0.55, 0), 0.04, 5), 'plain', 0x8f9cb8))
for i in range(5):
    o.append(P(rod((-0.44 + i * 0.22, -0.42, 1.25), (-0.44 + i * 0.22, 0.42, 1.25), 0.018, 4), 'plain', 0xd5dcea))
for i, (x, y, a) in enumerate(((-0.2, 0.1, 0.3), (0.12, -0.05, -0.2), (0.05, 0.25, 0.9), (-0.1, -0.25, 0.1))):
    o.append(P(rod((x - math.cos(a) * 0.16, y - math.sin(a) * 0.16, 1.32), (x + math.cos(a) * 0.16, y + math.sin(a) * 0.16, 1.32), 0.06, 6), 'plain', 0xa8482a if i else 0x2b2430))
sg = board(2.1, 0.9, ['SUMMER', '3 PM TO 4 PM'], 0, 0, 1.0, 0x2f9fd8, 0xffffff, 0.06, (0.44, 0.27), m='plain', frame=0xfff3df)
sg.append(P(bx(0.12, 0.12, 1.2, 0, 0.09, 0, bevel=0), 'plain', WOOD_D))
o += place(sg, 1.9, 0.35, 0, -10)
prop('grill', o, smoke=[0, 0, 1.4, 0.4, 0.5])

ship('world_summer', step=8, views=((-20, 34), (160, 34)), per=20, res=900, ao_distance=0.8)
