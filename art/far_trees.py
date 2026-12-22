"""
The forest: snow-loaded trees made tier by tier. Every tier is a skirt of drooping boughs (green, dark underneath) with its
own heavy pad of snow lying on it, thick at the rim, sagging between the boughs. One material: the paint is all vertex colour,
the game's forest material (src/assets/northpole/far.ts) thaws whatever is white and lets the tops sway.

Nodes: spruce fir spire young bent (near, 700 to 1100 tris), *_far (110 to 150), dead stump log.
"""
from far import *

reset()
GREEN = [lin(c) for c in (0x22775a, 0x1d6654, 0x2f8658)]
DEEP = lin(0x17504a)
TIP = lin(0x55a878)
SNOWC, SHADE = lin(0xf2f7ff), lin(0x9db9e6)
BARK, BARKD = lin(0x7a5844), lin(0x4a3630)


def mix(a, b, k):
    k = min(1, max(0, k))
    return tuple(x + (y - x) * k for x, y in zip(a, b))


class Mesh:
    def __init__(self):
        self.v, self.f, self.c = [], [], []

    def vert(self, p, c):
        self.v.append(p)
        self.c.append(c)
        return len(self.v) - 1

    def ring(self, pts, cols):
        return [self.vert(p, c) for p, c in zip(pts, cols)]

    def bridge(self, a, b, flip=False):
        n = len(a)
        for i in range(n):
            j = (i + 1) % n
            q = (a[i], a[j], b[j], b[i])
            self.f.append(q if not flip else q[::-1])

    def fan(self, a, top, flip=False):
        n = len(a)
        for i in range(n):
            t = (a[i], a[(i + 1) % n], top)
            self.f.append(t if not flip else t[::-1])

    def object(self, name, lean=None):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        me.update()
        ob = obj(me, name)
        paint(ob, tile('plain'), 0xffffff)
        cols = me.color_attributes['Col'].data
        for l in me.loops:
            cols[l.index].color = (*self.c[l.vertex_index], 1)
        if lean:
            warp(ob, lean)
        return smooth(ob, 180)


def tree(name, h, r, tiers, lobes, seg, seed, snow=1.0, trunk=0.13, z0=0.14, power=0.9, green=0, far=False, lean=None):
    rng = random.Random(seed)
    m = Mesh()
    # trunk
    t0 = m.ring([(math.cos(a) * r * trunk, math.sin(a) * r * trunk, -0.6) for a in [i / 5 * math.tau for i in range(5)]], [BARKD] * 5)
    t1 = m.ring([(math.cos(a) * r * trunk * 0.7, math.sin(a) * r * trunk * 0.7, h * (z0 + 0.12)) for a in [i / 5 * math.tau for i in range(5)]], [BARK] * 5)
    m.bridge(t0, t1)
    ox = oy = 0.0
    for t in range(tiers):
        k = t / max(1, tiers - 1)
        n = max(5, round(seg * (1 - 0.35 * k)))
        lb = max(3, round(lobes * (1 - 0.3 * k)))
        rad = r * (1 - k) ** power + r * 0.2
        z = h * (z0 + (0.93 - z0) * (k ** 0.94))                   # height of the rim
        up = h * (1 - z0) / tiers * (1.75 if not far else 1.95) * (1.0 if t < tiers - 1 else 0.62)     # how far the cone reaches up under the next tier
        ph = rng.uniform(0, math.tau)
        ox += rng.uniform(-0.03, 0.03) * r
        oy += rng.uniform(-0.03, 0.03) * r
        g = mix(GREEN[(green + t) % 3], TIP, 0.25 * k)
        rim, und, sn_o, sn_i, sn_m, c_r, c_s, c_o, c_m = [], [], [], [], [], [], [], [], []
        for i in range(n):
            a = i / n * math.tau
            w = math.cos((a * lb) + ph)                              # +1 on a bough, -1 between two
            q = noise.noise(Vector((math.cos(a) * 1.7 + seed, math.sin(a) * 1.7, t * 1.3)))
            R = rad * (1 + 0.17 * w + 0.2 * q)
            droop = up * (0.17 + 0.10 * w + 0.10 * q)
            ca, sa = math.cos(a), math.sin(a)
            rim.append((ox + ca * R, oy + sa * R, z - droop))
            c_r.append(mix(g, TIP, 0.35 + 0.35 * w))
            und.append((ox + ca * R * 0.42, oy + sa * R * 0.42, z + up * 0.02))
            # the snow pad: its lip stands back from the needles and hangs over between them
            S = R * min(0.9, 0.63 + 0.12 * w + 0.14 * q + 0.13 * (snow - 1))
            th = up * 0.115 * snow * (1 + 0.5 * q) + 0.03 * r
            sn_o.append((ox + ca * S, oy + sa * S, z - droop * (S / R) ** 1.5 + up * 0.03 * (1 + 3 * (1 - S / R))))
            c_s.append(mix(SHADE, SNOWC, 0.12))
            sn_i.append((ox + ca * S * 0.9, oy + sa * S * 0.9, z - droop * (S / R) ** 1.5 * 0.72 + th * 1.6))
            c_o.append(mix(SHADE, SNOWC, 0.78 + 0.22 * w))
            sn_m.append((ox + ca * S * 0.48, oy + sa * S * 0.48, z + up * 0.40 + th * 0.5))
            c_m.append(SNOWC)
        a_, b_ = m.ring(rim, c_r), m.ring(und, [DEEP] * n)
        gr = m.ring([tuple(p) for p in sn_o], [mix(g, DEEP, 0.35)] * n)     # needles right up to the lip of the snow
        so = m.ring([(p[0], p[1], p[2] + 0.02) for p in sn_o], c_s)
        si = m.ring(sn_i, c_o)
        top = m.vert((ox, oy, z + up), mix(SNOWC, SHADE, 0.55 if t < tiers - 1 else 0))
        if t == tiers - 1 and not far:      # the last pad ends in a knob of snow, not a needle
            m.v[top] = (ox, oy, z + up * 0.86)
        if not far:
            m.bridge(b_, a_, True)          # underside
            m.bridge(a_, gr, False)         # green showing under the snow
            m.bridge(so, si)
            sm = m.ring(sn_m, c_m)
            m.bridge(si, sm)
            m.fan(sm, top)
        else:
            m.bridge(a_, gr)
            m.bridge(so, si)
            m.fan(si, top)
    if name.startswith('spruce') and not far:
        pass
    return m.object(name, lean)


def leaning(h, amt, a=0.6):
    def f(co):
        k = max(0, co.z / h)
        co.x += math.cos(a) * amt * k ** 2.6
        co.y += math.sin(a) * amt * k ** 2.6
        co.z -= amt * 0.55 * k ** 5
        return co
    return f


out = [
    tree('spruce', 9.2, 2.35, 8, 7, 18, 1),
    tree('fir', 6.9, 2.75, 6, 7, 19, 2, snow=1.25, green=1),
    tree('spire', 10.6, 1.75, 8, 5, 14, 3, snow=1.9, power=0.75, green=2),
    tree('young', 3.6, 1.45, 4, 5, 13, 4, snow=0.9, green=2),
    tree('bent', 8.4, 2.0, 7, 6, 15, 6, snow=1.6, green=1, lean=leaning(8.4, 2.6)),
    tree('spruce_far', 9.2, 2.35, 5, 4, 7, 1, far=True),
    tree('fir_far', 6.9, 2.75, 4, 4, 7, 2, snow=1.3, green=1, far=True),
    tree('spire_far', 10.6, 1.8, 5, 4, 6, 3, snow=1.9, power=0.75, green=2, far=True),
]

# ---------------------------------------------------------------- dead wood


def limb(m, pts, radii, seg=5, c0=BARKD, c1=lin(0x9a7a64)):
    prev = None
    for i, (p, r) in enumerate(zip(pts, radii)):
        p = Vector(p)
        d = (Vector(pts[min(i + 1, len(pts) - 1)]) - Vector(pts[max(0, i - 1)])).normalized()
        s = d.cross(Vector((0.3, 0.9, 0.2))).normalized()
        b = d.cross(s)
        cur = m.ring([tuple(p + (s * math.cos(a) + b * math.sin(a)) * r) for a in [k / seg * math.tau for k in range(seg)]], [mix(c0, c1, i / len(pts) + 0.3 * math.sin(k * 2.4)) for k in range(seg)])
        if prev:
            m.bridge(prev, cur)
        prev = cur
    m.fan(prev, m.vert(tuple(Vector(pts[-1])), c1))


def heap(m, x, y, z, rx, ry, h, seg=8, seed=0):
    rows = []
    for j, (k, zz) in enumerate(((1.0, 0.0), (0.92, 0.55), (0.5, 0.95))):
        rows.append(m.ring([(x + math.cos(a) * rx * k * (1 + 0.12 * math.sin(a * 3 + seed)), y + math.sin(a) * ry * k, z + h * zz) for a in [i / seg * math.tau for i in range(seg)]], [mix(SHADE, SNOWC, (0.2, 0.8, 1)[j])] * seg))
    m.bridge(rows[0], rows[1])
    m.bridge(rows[1], rows[2])
    m.fan(rows[2], m.vert((x, y, z + h * 1.02), SNOWC))


d = Mesh()
rng = random.Random(9)
limb(d, [(0, 0, -0.5), (0.08, 0.02, 1.6), (-0.1, 0.1, 3.4), (0.12, 0.0, 5.2), (0.42, -0.1, 6.6)], [0.42, 0.3, 0.23, 0.14, 0.05], 7)
for i in range(8):
    a = i * 2.4 + 0.4
    z = 2.0 + i * 0.52
    L = 1.9 * (1 - i / 11) * rng.uniform(0.8, 1.15)
    dx, dy = math.cos(a), math.sin(a)
    limb(d, [(0, 0, z), (dx * L * 0.5, dy * L * 0.5, z + 0.35 * L * 0.5), (dx * L, dy * L, z + 0.75 * L)], [0.11, 0.07, 0.025], 4)
    heap(d, dx * L * 0.55, dy * L * 0.55, z + 0.24 * L, 0.24, 0.24, 0.16, 5, i)
heap(d, 0, 0, -0.1, 0.95, 0.9, 0.5, 9, 1)
out.append(d.object('dead'))

s = Mesh()
a5 = [i / 9 * math.tau for i in range(9)]
r0 = s.ring([(math.cos(a) * (0.78 + 0.12 * math.cos(a * 3)), math.sin(a) * (0.78 + 0.12 * math.cos(a * 3)), -0.2) for a in a5], [BARKD] * 9)
r1 = s.ring([(math.cos(a) * 0.55, math.sin(a) * 0.55, 0.62 + 0.06 * math.sin(a * 2)) for a in a5], [BARK] * 9)
r2 = s.ring([(math.cos(a) * 0.5, math.sin(a) * 0.5, 0.64 + 0.06 * math.sin(a * 2)) for a in a5], [lin(0xe2b98a)] * 9)
s.bridge(r0, r1)
s.bridge(r1, r2)
s.fan(r2, s.vert((0, 0, 0.64), lin(0xb98a5e)))
heap(s, 0.08, 0.05, 0.6, 0.46, 0.44, 0.3, 8, 2)
heap(s, 0.5, -0.5, -0.1, 0.7, 0.6, 0.35, 8, 3)
out.append(s.object('stump'))

for i, o in enumerate(out):
    o.location = ((i % 5) * 7, -(i // 5) * 9, 0)
ARGS = sys.argv[sys.argv.index('--') + 1:]
if 'nosheet' not in ARGS:
    preview('far_trees', out, views=((-20, 14), (30, 42)), res=860, samples=24, dist=0.62)
for o in out:
    o.location = (0, 0, 0)
lean_export('far_trees', out, 1 / 128, normals=False, uvs=False)
