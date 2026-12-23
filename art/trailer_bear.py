"""The Bear Market in person, for the trailer: a suit's worst idea of a bear, roaring, with a red candle for a club.

  blender -b --factory-startup --python-use-system-env --python art/trailer_bear.py -- --size 1500 --samples 96   (PYTHONPATH=art/lib)
  -> shots/era/raw/era-bear.png (see-through); tools/film/trailer.mjs turns it into shots/film/trailer/bear.png
"""
import erakit
from erakit import *

erakit.CAM_EL = 4.0
A = math.radians(CAM_AZ)
start('bear', (0, 0, 2.62), 5.3)
FUR, DARK, FACE = 0x5a3b28, 0x3a2419, 0x9a7250


def tufts(b, count, skip, seed=3):
    r = random.Random(seed)
    vs, fs, cs = [], [], []
    pool = [v for v in b.data.vertices if not skip(v.co)]
    for v in r.sample(pool, min(count, len(pool))):
        n = v.normal
        d = (Vector((0, 0, -1)) - n * n.dot(Vector((0, 0, -1)))) + n * 0.5 + Vector((r.uniform(-0.3, 0.3), r.uniform(-0.3, 0.3), 0))
        d.normalize()
        L, w = r.uniform(0.16, 0.36), r.uniform(0.045, 0.08)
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
        cs += [mixc(DARK, 0x7d5638, r.random() ** 1.4)] * 10
    tf = raw(vs, fs, 'tufts', angle=180)
    P(tf, FUR)
    lay = tf.data.color_attributes['Col'].data
    for i_, p_ in enumerate(tf.data.polygons):
        for li in p_.loop_indices:
            lay[li].color = (*cs[min(i_, len(cs) - 1)], 1)
    return tf


# body, head, ears, two arms up
f = [ball(1.35, (0, 0.15, 0.95), (1.08, 0.85, 1.2)), ball(1.0, (0, 0.05, 2.15), (1.15, 0.82, 0.8)), ball(0.86, (0, -0.2, 3.35), (1.06, 0.95, 0.95)),
     ball(0.3, (-0.7, -0.02, 4.0), (1, 0.6, 1)), ball(0.3, (0.7, -0.02, 4.0), (1, 0.6, 1)), ball(0.3, (-0.5, -0.72, 3.12)), ball(0.3, (0.5, -0.72, 3.12))]
for sx in (-1, 1):
    f += [ball(0.5, (sx * 1.0, 0, 2.35)), tube([(sx * 1.0, 0, 2.35), (sx * 1.7, -0.15, 2.3), (sx * 1.92, -0.35, 2.95), (sx * 1.86, -0.5, 3.45)], lambda u: 0.46 - 0.1 * u, 16, 24), ball(0.47, (sx * 1.84, -0.55, 3.62), (1.05, 0.75, 1.0))]
b = remesh(join(f, 'fur'), 0.05, 4)
P(b, FUR, 'felt', metres=3)
smooth(b, 180)


def bald(c):
    face = c.y < -0.55 and 2.75 < c.z < 3.75 and abs(c.x) < 0.62
    palm = c.y < -0.72 and c.z > 3.2 and abs(c.x) > 1.4
    return face or palm or c.z < -0.4


parts = [b, tufts(b, 3600, bald)]
# muzzle, wide open
mz = remesh(join([ball(0.46, (0, -0.98, 3.3), (1.05, 0.9, 0.62)), ball(0.3, (-0.24, -1.18, 3.22), (1, 0.9, 0.8)), ball(0.3, (0.24, -1.18, 3.22), (1, 0.9, 0.8))], 'muzzle'), 0.035, 5)
smooth(mz, 180)
parts.append(P(mz, FACE))
jaw = remesh(join([ball(0.4, (0, -0.92, 2.55), (1.0, 0.95, 0.42)), ball(0.3, (0, -1.1, 2.55), (1.05, 0.7, 0.5))], 'jaw'), 0.035, 5)
smooth(jaw, 180)
parts.append(P(jaw, FACE))
parts.append(P(ball(0.44, (0, -0.8, 2.92), (0.95, 0.8, 0.95)), 0x5a0f1c))
parts.append(P(ball(0.27, (0, -1.02, 2.72), (0.85, 1.1, 0.36), (0.35, 0, 0)), 0xff5a6e))
parts.append(P(ball(0.2, (0, -1.44, 3.46), (1.25, 0.7, 0.8)), 0x17131c))
parts.append(P(ball(0.05, (-0.07, -1.57, 3.53), (1.5, 0.6, 0.8), sub=2), 0xffffff))
IV = 0xfff3da
for sx in (-1, 1):
    parts.append(P(cyl(0.085, 0.36, (sx * 0.27, -1.2, 2.96), (math.pi, 0, 0), r2=0.012, seg=14, bevel=0), IV))
    parts.append(P(cyl(0.07, 0.27, (sx * 0.25, -1.12, 2.78), (0, 0, 0), r2=0.012, seg=14, bevel=0), IV))
    for k in (0.07, 0.165):
        parts.append(P(cyl(0.042, 0.13, (sx * k, -1.33, 3.0), (math.pi, 0, 0), r2=0.02, seg=10, bevel=0), IV))
    # eyes: two little furnaces under a heavy brow
    parts.append(P(ball(0.17, (sx * 0.34, -0.93, 3.67), (1.05, 0.7, 0.85)), 0x120a0c))
    parts.append(P(ball(0.125, (sx * 0.33, -1.0, 3.66), (1.05, 0.7, 0.85), sub=3), 0xff1200, 'glow1'))
    parts.append(P(ball(0.035, (sx * 0.31, -1.09, 3.67), sub=2), 0xfff0a0, 'glow3'))
    parts.append(P(tube([(sx * 0.08, -1.05, 3.71), (sx * 0.3, -1.06, 3.85), (sx * 0.62, -0.86, 3.99)], lambda u: 0.115 - 0.03 * u, 12, 16), DARK))
    parts.append(P(ball(0.17, (sx * 0.71, -0.19, 4.01), (1, 0.45, 1)), 0xc88a6a))
    # pads and claws
    parts.append(P(ball(0.24, (sx * 1.84, -0.88, 3.52), (1.1, 0.4, 0.9)), 0x2a1a18))
    for k in range(4):
        x = sx * 1.84 + (k - 1.5) * 0.21
        z = 3.86 + 0.09 * (1.5 - abs(k - 1.5))
        parts.append(P(ball(0.1, (x, -0.84, z), (1, 0.6, 1), sub=3), 0x2a1a18))
        parts.append(P(tube([(x, -0.8, z + 0.08), (x * 1.0, -0.98, z + 0.28), (x, -1.2, z + 0.32)], lambda u: 0.066 * (1 - u) + 0.006, 10, 14), IV))
# he came from the office
RED = 0xe0283d
parts.append(P(torus(0.88, 0.085, (0, -0.08, 2.52), (0.2, 0, 0), 48, 12), 0xfff6ee))
for sx in (-1, 1):
    parts.append(P(place(box(0.42, 0.07, 0.2, (0, 0, 0), bevel=0.03), (sx * 0.27, -0.97, 2.3), 0, 1, (12, sx * 32, sx * 14)), 0xfff6ee))
tie = [box(0.26, 0.12, 0.22, (0, -1.06, 2.2), (0.15, 0, 0), bevel=0.05)]
tie += [raw([(-0.12, -1.08, 2.12), (0.12, -1.08, 2.12), (0.27, -1.24, 1.0), (0, -1.24, 0.72), (-0.27, -1.24, 1.0), (-0.12, -0.98, 2.12), (0.12, -0.98, 2.12), (0.27, -1.12, 1.0), (0, -1.12, 0.72), (-0.27, -1.12, 1.0)],
            [(0, 4, 3, 2, 1), (5, 6, 7, 8, 9), (0, 1, 6, 5), (1, 2, 7, 6), (2, 3, 8, 7), (3, 4, 9, 8), (4, 0, 5, 9)], 'blade', angle=20)]
parts += [P(t, RED, 'felt') for t in tie]
o = join(parts, 'bear')
o.matrix_world = Matrix.Rotation(A, 4, 'Z') @ o.matrix_world
# red light from below, as if the chart were burning
v = Matrix.Rotation(A, 4, 'Z')
lamp(tuple(v @ Vector((-1.6, -3.2, 0.2))), 0xff3a22, 420, 1.2)
lamp(tuple(v @ Vector((2.2, -2.6, 0.6))), 0xff5a2a, 260, 1.0)
finish(lines=False)
