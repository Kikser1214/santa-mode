"""Era 2, Enemies: everybody who hates Christmas on one hill. The mothership takes the gifts and, by mistake, a reindeer."""
from erakit import *

start(2)


def hill(x, y):
    a = 2.6 * math.exp(-((x + 5.6) ** 2 + (y - 0.2) ** 2) / 9.0)
    return a


island(hill, dents=steps([(-3.6, -8.6), (1.5, -5.4), (6.6, -3.4)], 0.8, 0.26, 0.22, 0.17) + steps([(-9, 1.0), (-7.2, -1.8)]))
# the house under the beam: only its roof stands out of the snow
use('bld_barracks', 'barracks_1', on(*scr(-1.6, 3.4), 0.05), 40, 0.62)

# the mothership
UX, UY, UZ = 1.0, 2.6, 8.1
US = 1.72
tilt = (8, -7, 20)
use('cast_ufo', 'hull', (UX, UY, UZ), 0, US, tilt)
use('cast_ufo', 'bulbs', (UX, UY, UZ), 0, US, tilt)
d = use('cast_ufo', 'dome', (UX, UY, UZ), 0, US, tilt)
for i, m in enumerate(d.data.materials):
    d.data.materials[i] = clear('dome', 0xc8ffe4, 0.12, 0.05)
ghost(d)
up = Matrix.Rotation(math.radians(tilt[2]), 4, 'Z') @ Matrix.Rotation(math.radians(tilt[1]), 4, 'Y') @ Matrix.Rotation(math.radians(tilt[0]), 4, 'X')
al = actor('cast_alien', {'armL': (-1.3, 0, 0.5), 'armR': (-1.3, 0, -0.5)}, (UX, UY, UZ + 0.7), CAM_AZ, 1.7)
bm_top = Vector((UX, UY - 0.3, UZ - 1.5))
bm_bot = Vector((1.6, -4.2, -0.2))
beam(bm_top, 1.2, bm_bot, 3.5, 0x7dff96, 1.4, 0.26)
ring(bm_bot + Vector((0, 0, 0.25)), 3.4)
for s in (-1, 1):
    r_ = Vector((math.cos(math.radians(CAM_AZ)), math.sin(math.radians(CAM_AZ)), 0)) * s
    trace([bm_top + r_ * 1.3, bm_bot + r_ * 3.5], 'dash')
lamp((2.0, -2.0, 1.2), 0x8dffa0, 380, 1.0)
lamp((1.2, 0.2, 7.4), 0x8dffa0, 260, 0.8)
rng = random.Random(3)
ax = bm_bot - bm_top
for i, (t, a, d_, s) in enumerate(((0.30, 40, 0.5, 0.7), (0.46, 200, 0.8, 0.85), (0.95, 250, 2.4, 1.05), (0.92, 330, 2.4, 1.0), (0.86, 140, 2.3, 0.9), (0.40, 300, 1.0, 0.75), (0.98, 290, 1.0, 1.1))):
    p = bm_top + ax * t + Vector((math.cos(math.radians(a)) * d_, math.sin(math.radians(a)) * d_, 0))
    gift(s, *GIFTS[(i * 3 + 1) % 8], tuple(p), 0, 0.8, (rng.uniform(-40, 40), rng.uniform(-40, 40), rng.uniform(0, 90)))
c = bm_top + ax * 0.66
deer('b', {'f1L': (-0.7, 0, 0.2), 'f1R': (0.3, 0, -0.2), 'f2L': (0.8, 0, 0), 'f2R': (0.6, 0, 0), 'h1L': (0.5, 0, 0.25), 'h1R': (-0.4, 0, -0.25), 'h2L': (0.2, 0, 0), 'neck': (0.25, 0.3, 0), 'head': (0.1, 0.3, 0.2), 'tail': (0.5, 0, 0),
           'lidL': (-0.5, 0, 0), 'lidR': (-0.5, 0, 0)}, (c.x, c.y - 0.6, c.z - 1.6), 0, 1.8, (-14, 14, -36))

# the Humbug on his hill, with the snow cannon
HB = (-6.1, -0.3)
turn = CAM_AZ + 38
use('cast_turret', 'base', on(-4.6, -1.6), turn, 1.75)
G = ground(-4.6, -1.6)
use('cast_turret', 'yoke', (-4.6, -1.6, G + 0.84 * 1.75), turn, 1.75)
use('cast_turret', 'gun', (-4.6, -1.6, G + (0.84 + 0.56) * 1.75), 0, 1.75, (-32, 0, turn))
actor('cast_humbug', {'chest': (0.22, 0.3, 0), 'neck': (0.1, -0.22, 0), 'head': (-0.42, -0.12, 0.12), 'legL': (0.22, 0, 0.06), 'shinL': (0.1, 0, 0), 'legR': (-0.42, 0, -0.05), 'shinR': (0.5, 0, 0), 'footR': (-0.1, 0, 0),
                      'armR': (-2.0, 0.25, 0), 'foreR': (-0.05, 0, 0), 'fing': (0, 0, 1.9), 'armL': (0.45, 0, 0.55), 'foreL': (-1.0, 0, 0), 'tailL': (0.45, 0, 0.1), 'tailR': (0.45, 0, -0.1), 'jaw': (0.4, 0, 0)},
      on(-7.4, -2.6, -0.05), CAM_AZ + 14, 2.45, role='h')
use('hero_gift', 'coal0', on(-3.0, -3.4, 0.2), 0, 1.0)


# Krampus: fur, horns, a long tongue, and somebody's boots sticking out of the basket
def krampus(loc, yaw, s):
    fur = [ball(0.62, (0, 0, 1.75), (1, 0.8, 1.05)), ball(0.55, (0, 0.04, 1.2), (0.92, 0.8, 0.95)), ball(0.4, (0, -0.16, 2.45), (0.92, 0.92, 1.0)), ball(0.3, (0, -0.42, 2.3), (0.8, 1.0, 0.7)),
           ball(0.3, (0.55, 0, 2.05)), ball(0.3, (-0.55, 0, 2.05))]
    for sx in (-1, 1):
        fur += [tube([(sx * 0.26, 0.02, 1.0), (sx * 0.34, -0.14, 0.62), (sx * 0.3, 0.1, 0.32), (sx * 0.3, 0.0, 0.08)], lambda u: 0.27 - 0.14 * u, 12, 14)]
    fur += [tube([(-0.55, 0, 2.05), (-0.98, -0.12, 1.7), (-0.95, -0.55, 1.45)], lambda u: 0.22 - 0.07 * u, 12, 14),
            tube([(0.55, 0, 2.05), (0.95, 0.1, 2.25), (0.8, 0.35, 2.55)], lambda u: 0.22 - 0.07 * u, 12, 14),
            tube([(0, 0.35, 1.0), (0.2, 0.75, 0.7), (0.5, 0.9, 0.95)], lambda u: 0.09 - 0.03 * u, 8, 14), ball(0.14, (0.5, 0.9, 1.0), sub=2)]
    b = remesh(join(fur, 'fur'), 0.045, 5)
    r = random.Random(5)
    P(b, 0x3c3c4c, 'felt', metres=3)
    smooth(b, 180)
    # the coat: a thousand tufts combed downward
    vs, fs, cs = [], [], []
    pool = [v for v in b.data.vertices if v.co.z > 0.22 and not (v.co.y < -0.22 and 2.08 < v.co.z < 2.78 and abs(v.co.x) < 0.42)]
    for v in r.sample(pool, min(1500, len(pool))):
        n = v.normal
        d = (Vector((0, 0, -1)) - n * n.dot(Vector((0, 0, -1)))) + n * 0.45 + Vector((r.uniform(-0.25, 0.25), r.uniform(-0.25, 0.25), 0))
        d.normalize()
        L, w = r.uniform(0.16, 0.34), r.uniform(0.05, 0.085)
        s1 = d.cross(n).normalized()
        s2 = d.cross(s1).normalized()
        k = len(vs)
        base = v.co - n * 0.03
        for t, q in ((0.0, 1.0), (0.5, 0.75)):
            for j in range(5):
                an = j / 5 * math.tau
                vs.append(base + d * L * t - n * 0.05 * t * t + s1 * math.cos(an) * w * q + s2 * math.sin(an) * w * q * 0.6)
        vs.append(base + d * L - n * 0.02)
        for j in range(5):
            fs.append((k + j, k + (j + 1) % 5, k + 5 + (j + 1) % 5, k + 5 + j))
            fs.append((k + 5 + j, k + 5 + (j + 1) % 5, k + 10))
        cs += [mixc(0x33343f, 0x5a5a70, r.random() ** 1.6)] * 10
    tf = raw(vs, fs, 'tufts', angle=180)
    P(tf, 0x3c3c4c)
    lay = tf.data.color_attributes['Col'].data
    for i_, p_ in enumerate(tf.data.polygons):
        for li in p_.loop_indices:
            lay[li].color = (*cs[min(i_, len(cs) - 1)], 1)
    # a grey face of his own: brow, cheeks, muzzle, a grin
    fc = remesh(join([ball(0.31, (0, -0.24, 2.46), (0.95, 0.8, 0.95)), ball(0.2, (0, -0.48, 2.3), (1.1, 1.0, 0.8)), ball(0.13, (-0.2, -0.42, 2.36)), ball(0.13, (0.2, -0.42, 2.36)), ball(0.12, (0, -0.5, 2.12), (1.0, 0.9, 0.8)),
                      tube([(-0.3, -0.4, 2.62), (0, -0.55, 2.58), (0.3, -0.4, 2.62)], 0.075, 10, 14)], 'face'), 0.03, 4)
    P(fc, 0x9aa0b0)
    parts = [b, tf, fc]
    hoof = 0x3a3444
    for sx in (-1, 1):
        parts.append(P(cyl(0.2, 0.2, (sx * 0.3, -0.03, 0.09), r2=0.15, seg=18, bevel=0.03), hoof))
        h = tube([(sx * 0.2, -0.12, 2.75), (sx * 0.42, 0.0, 3.15), (sx * 0.75, 0.25, 3.35), (sx * 0.98, 0.3, 3.1), (sx * 0.95, 0.1, 2.85)], lambda u: 0.17 * (1 - u) + 0.02, 14, 40)
        P(h, 0xf0dcb4)
        shade(h, lambda co, no, col: tuple(c * (0.72 if math.sin((co.z + abs(co.x)) * 26) > 0.4 else 1) for c in col))
        parts.append(h)
        parts.append(P(ball(0.075, (sx * 0.15, -0.51, 2.5), sub=3), 0xffe04a, 'glow3'))
        parts.append(P(tube([(sx * 0.05, -0.59, 2.58), (sx * 0.17, -0.58, 2.64), (sx * 0.31, -0.44, 2.76)], 0.055, 8, 10), 0x33343f))
        e = ball(0.2, (sx * 0.46, -0.08, 2.52), (1.2, 0.35, 0.55), (0, sx * -0.3, 0), sub=2)
        parts.append(P(e, 0x9aa0b0))
        parts.append(P(cyl(0.035, 0.13, (sx * 0.13, -0.665, 2.17), (math.pi, 0, 0), r2=0.004, seg=10, bevel=0), 0xfff6e6))
    parts.append(P(ball(0.09, (0, -0.68, 2.36), (1.3, 0.8, 0.8), sub=2), 0x2c2c38))
    parts.append(P(tube([(-0.24, -0.5, 2.28), (-0.12, -0.645, 2.18), (0, -0.67, 2.155), (0.12, -0.645, 2.18), (0.24, -0.5, 2.28)], lambda u: 0.02 + 0.04 * math.sin(math.pi * u), 10, 20), 0x6a2030))
    parts.append(P(ball(0.085, (0.05, -0.68, 2.12), (0.8, 0.6, 1.1), (0.4, 0, 0), sub=2), 0xe8324a))
    # chain and bell
    for i in range(26):                         # iron chain, link by link: the belt and one end that drags
        a_ = i / 26 * math.tau
        parts.append(P(place(torus(0.085, 0.028, seg=14, ring=6), (math.cos(a_) * 0.74, math.sin(a_) * 0.66, 1.3), 0, (1.4, 1, 1), (90 * (i % 2), 0, math.degrees(a_) + 90)), 0xb4bccb, 'metal'))
    for i in range(12):
        parts.append(P(place(torus(0.085, 0.028, seg=14, ring=6), (0.62 + 0.045 * i, -0.52 - 0.06 * i, max(0.06, 1.22 - 0.15 * i)), 0, (1, 1, 1.5), (90, 0, 90 * (i % 2))), 0xb4bccb, 'metal'))
    parts.append(P(ball(0.13, (0, -0.76, 1.2), sub=2), 0xf5b83a, 'gold'))
    # birch
    for i in range(9):
        parts.append(P(tube([(-0.95, -0.6, 1.42), (-1.0 + r.uniform(-0.05, 0.05), -0.8, 1.9), (-1.05 + r.uniform(-0.3, 0.3), -0.95 + r.uniform(-0.2, 0.2), 2.6 + r.uniform(-0.2, 0.2))], lambda u: 0.035 - 0.025 * u, 6, 10), 0xb98a5a))
    parts.append(P(torus(0.07, 0.04, (-0.97, -0.72, 1.65), (0.4, 0, 0), 16, 8), 0xd8263a))
    # the basket
    bk = lathe([(0.42, 1.15), (0.5, 1.5), (0.6, 2.1), (0.64, 2.2), (0.55, 2.2), (0.5, 1.9)], 28, (0.05, 0.82, 0.05))
    P(bk, 0xc98d55, 'plank', metres=1.2)
    parts.append(bk)
    for z in (1.42, 1.72, 2.02):
        parts.append(P(torus(0.44 + (z - 1.2) * 0.2, 0.045, (0.05, 0.75, z), seg=32, ring=8), 0x9a6438))
    for i in range(16):
        a_, d_ = r.random() * math.tau, r.random() ** 0.5 * 0.42
        c_ = rough_up(ball(r.uniform(0.13, 0.2), (0.05 + math.cos(a_) * d_, 0.8 + math.sin(a_) * d_, 2.22 + r.uniform(0, 0.12)), sub=1), 0.05, 6, i)
        parts.append(P(smooth(c_, 20), 0x2e2f3b))
    for sx in (-1, 1):
        parts.append(P(tube([(sx * 0.18, 0.75, 2.0), (sx * 0.22, 0.7, 2.55), (sx * 0.24, 0.72, 2.95)], 0.11, 12, 12), (0xfff3dc if sx < 0 else 0xfff3dc)))
        for k in range(3):
            parts.append(P(torus(0.112, 0.03, (sx * 0.23, 0.71, 2.35 + k * 0.18), seg=18, ring=6), 0xd8263a))
        parts.append(P(ball(0.17, (sx * 0.26 , 0.62, 3.06), (0.85, 1.6, 0.8), (0.5, 0, sx * -0.3), sub=3), 0x2f9a62))
        parts.append(P(ball(0.06, (sx * 0.33, 0.36, 3.24), sub=2), 0xf5b83a, 'gold'))
    o = join(parts, 'krampus')
    return place(o, loc, yaw, s)


krampus(on(7.0, -3.0, -0.05), 16, 1.85)
tree(on(*scr(8.6, 2.6)), 4.8, 'pine_a', 2)
tree(on(*scr(6.6, 4.6)), 3.6, 'pine_b', 9)
tree(on(*scr(-4.6, 6.4)), 4.4, 'pine_a', 4)
tree(on(-8.4, 3.2), 3.6, 'pine_b', 7)
use('world_props', 'snowman_rekt', on(-3.4, -6.4), 30, 1.25)
standard_marks()
finish()
