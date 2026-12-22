"""Era 7, Endgame: time is broken and every Santa there ever was wants the job back."""
from erakit import *

start(7)
island(dents=steps([scr(-1.4, 0.4), scr(-4.8, -2.8)], 0.7, 0.24, 0.2) + steps([scr(1.6, 0.4), scr(5.2, -2.6)], 0.7, 0.24, 0.2) + steps([scr(0.2, 0.2), scr(0.2, -2.6)], 0.7, 0.24, 0.2) + steps([scr(1.0, -9.0), scr(0.8, -7.0)], 0.7, 0.24, 0.2))
rng = random.Random(4)
GOLD, CREAM = 0xf5b83a, 0xfff3dc
RW = 4.35
WX, WY = scr(0, 2.6)
W0 = Matrix.Translation((WX, WY, ground(WX, WY) + RW + 0.35)) @ Matrix.Rotation(math.radians(CAM_AZ), 4, 'Z') @ Matrix.Rotation(math.radians(-9), 4, 'X') @ Matrix.Rotation(math.radians(5), 4, 'Y')


def w_(ob, x=0, y=0, z=0):
    """In the watch: x right, z up, -y toward us."""
    bpy.context.view_layer.update()
    ob.matrix_world = W0 @ Matrix.Translation((x, y, z)) @ ob.matrix_world
    return ob


def on_dial(a, r):
    """a in degrees, clockwise from twelve."""
    a = math.radians(a)
    return math.sin(a) * r, math.cos(a) * r


def arc_ring(a0, a1, prof, seg=2.0):
    """A piece of the case: profile (radius, depth) swept from a0 to a1 degrees."""
    n = max(3, int((a1 - a0) / seg))
    vs, fs = [], []
    m = len(prof)
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        for r, d in prof:
            j = (0.10 * noise.noise(Vector((r * 3, d * 3, a0)))) if i in (0, n) else 0
            x, z = on_dial(a + j * 40, r)
            vs.append((x, d, z))
    for i in range(n):
        for k in range(m):
            a, b = i * m + k, i * m + (k + 1) % m
            fs.append((a, b, b + m, a + m))
    fs += [tuple(range(m))[::-1], tuple(n * m + k for k in range(m))]
    o = raw(vs, fs, 'case', angle=35)
    fix_normals(o)
    return o


case = [(RW - 0.62, 0.45), (RW - 0.5, -0.5), (RW - 0.2, -0.78), (RW + 0.15, -0.78), (RW + 0.42, -0.45), (RW + 0.5, 0.0), (RW + 0.4, 0.5), (RW, 0.72)]
# the case is in one piece from 74 to 398 degrees; the rest of it floats
P(w_(arc_ring(74, 396, case)), GOLD, 'gold')
for a0, a1, dx, dz, tw in ((40, 52, 0.45, 0.4, 14), (54, 66, 0.95, 0.5, -20)):
    o = arc_ring(a0, a1, case)
    cx, cz = on_dial((a0 + a1) / 2, RW)
    o.data.transform(Matrix.Translation((-cx, 0, -cz)))
    o.data.transform(Matrix.Rotation(math.radians(tw), 4, 'Y'))
    P(w_(o, cx + dx, -0.3, cz + dz), GOLD, 'gold')
# minute track: cream enamel with marks and no numbers
track = [(RW - 1.25, -0.28), (RW - 0.55, -0.28), (RW - 0.55, -0.05), (RW - 1.25, -0.05)]
P(w_(arc_ring(78, 392, track)), CREAM)
tk = []
for i in range(60):
    a = i * 6
    if 34 < a < 76:
        continue
    big = i % 5 == 0
    x, z = on_dial(a, RW - 0.9)
    b = box(0.2 if big else 0.07, 0.1, 0.55 if big else 0.28, bevel=0.02, seg=1)
    b.data.transform(Matrix.Translation((x, -0.33, z)) @ Matrix.Rotation(math.radians(a), 4, 'Y'))
    tk.append(P(b, 0x3a3550 if not big else 0xd8263a if i % 15 == 0 else 0x3a3550))
w_(join(tk, 'minutes'))
# the hole in time
nr, na = 70, 200
vs, fs = [(0, 1.7, 0)], []
for i in range(1, nr + 1):
    r = (RW - 1.2) * i / nr
    for j in range(na):
        a = j / na * math.tau
        vs.append((math.cos(a) * r, 1.7 * (1 - i / nr) ** 1.6, math.sin(a) * r))
for j in range(na):
    fs.append((0, 1 + (j + 1) % na, 1 + j))
    for i in range(nr - 1):
        a, b = 1 + i * na, 1 + (i + 1) * na
        fs.append((a + j, a + (j + 1) % na, b + (j + 1) % na, b + j))
pt = raw(vs, fs, 'portal', angle=180)
fix_normals(pt)
P(pt, 0x6a4ae0, 'glow1')
CP = [np.array(lin(c)) for c in (0x3a2a9a, 0x6a3fe0, 0x2f9af0, 0x9af4ff, 0xffffff)]


def swirl(co, no, col):
    r = math.hypot(co.x, co.z) / (RW - 1.2)
    a = math.atan2(co.z, co.x) / math.tau
    t = (a * 3 + 1.5 * math.log(r + 0.08) + 0.12 * noise.noise(co * 1.1)) % 1
    t = 1 - abs(t * 2 - 1)
    t = max(0, min(1, (t - 0.12) * 1.25)) * (0.55 + 0.45 * r) + max(0, 0.24 - r) * 4.0
    k = min(3.999, max(0, t) * 3.4)
    i = int(k)
    c = CP[i] + (CP[i + 1] - CP[i]) * (k - i)
    return tuple(c)


shade(pt, swirl)
w_(pt, 0, 0.0, 0)
for k in range(3):                              # the swirl for the pen
    pts = []
    for i in range(60):
        r = (RW - 1.3) * (0.1 + 0.9 * i / 59)
        a = (k - 1.5 * math.log(r / (RW - 1.2) + 0.08)) / 3 * math.tau
        pts.append(W0 @ Vector((math.cos(a) * r, 0.1, math.sin(a) * r)))
    trace(pts, 'line')
lamp(tuple(W0 @ Vector((0, -1.6, 0.2))), 0x8f8aff, 420, 1.6)
# crown, bow, chain
cr = [P(cyl(0.5, 0.6, (0, 0, RW + 0.75), seg=28, bevel=0.06), GOLD, 'gold'), P(cyl(0.78, 0.6, (0, 0, RW + 1.25), seg=20, bevel=0.1), GOLD, 'gold')]
cr += [P(box(0.09, 0.09, 0.5, (math.cos(i / 16 * math.tau) * 0.79, math.sin(i / 16 * math.tau) * 0.79, RW + 1.25), bevel=0.02), 0xc98a2a, 'metal') for i in range(16)]
w_(join(cr, 'crown'))
cn = []
p0 = W0 @ Vector((-0.75, 0, RW + 1.2))
path = [p0, p0 + Vector((*scr(-2.2, 0.4), -0.5)), Vector((*scr(-5.4, 2.6), 6.2)), Vector((*scr(-6.7, 1.9), 2.4)), Vector((*scr(-7.3, 0.8), 0.35)), Vector((*scr(-7.7, -1.2), 0.25)), Vector((*scr(-6.6, -2.2), 0.25))]
cur = []
for i in range(400):
    u = i / 399 * (len(path) - 1)
    k = min(int(u), len(path) - 2)
    f = u - k
    a, b, c, d = path[max(0, k - 1)], path[k], path[k + 1], path[min(len(path) - 1, k + 2)]
    cur.append(0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
acc, nxt, ln = 0, 0, 0
for a, b in zip(cur[:-1], cur[1:]):
    acc += (b - a).length
    if acc >= nxt:
        l_ = torus(0.24, 0.075, seg=20, ring=8)
        l_.data.transform(Matrix.Diagonal((1.45, 1, 1, 1)))
        l_.data.transform(Matrix.Rotation(math.pi / 2 * (ln % 2), 4, 'X'))
        l_.matrix_world = Matrix.Translation(a) @ (b - a).to_track_quat('X', 'Z').to_matrix().to_4x4()
        cn.append(P(l_, GOLD, 'gold'))
        nxt += 0.46
        ln += 1
join(cn, 'chain')
# hands: one bent like a paper clip, one gone through the case
hd = [P(tube([(0, -0.7, 0), (-0.9, -0.8, 0.9), (-1.7, -1.0, 1.5), (-1.9, -1.4, 2.4)], lambda u: 0.13 - 0.05 * u, 10, 24), 0x3a3550), P(place(cyl(0.34, 0.03, (0, 0, 0), r2=0.0, seg=3, bevel=0), (-1.92, -1.45, 2.6), 0, 1, (0, 0, 0)), 0x3a3550)]
hub = [P(cyl(0.3, 0.3, (0, -0.7, 0), (math.pi / 2, 0, 0), seg=28, bevel=0.05), GOLD, 'gold')]
w_(join(hd + hub, "hands"))
# springs and gears that left
sp = tube([(3.2 + math.cos(i * 0.7) * 0.32 + i * 0.03, -0.6 - i * 0.012, 2.9 + math.sin(i * 0.7) * 0.32 + i * 0.045) for i in range(56)], 0.045, 8, 220)
w_(P(sp, 0xb4bccb, 'metal'))
for r_, x, y, z, rx, ry, c, kd in ((0.75, 4.6, -1.0, 4.9, 70, 25, GOLD, 'gold'), (0.5, 5.7, -1.2, 3.3, 40, -30, 0xc9774a, 'metal'), (0.38, 3.6, -1.4, 5.6, 100, 40, 0xb4bccb, 'metal'), (0.42, 6.0, -0.6, 1.6, 60, 50, GOLD, 'gold')):
    w_(gear(r_, 11, 0.24, (0, 0, 0), (rx, ry, 0), c, kd), x, y, z)
for r_, sx, sd, tilt in ((1.05, 7.9, -0.6, 74), (0.62, 7.3, -2.2, 6), (0.7, -8.4, -3.6, 8)):
    x, y = scr(sx, sd)
    gear(r_, 12, 0.28, (x, y, ground(x, y) + (r_ * 0.62 if tilt > 30 else 0.14)), (tilt, 0, CAM_AZ + 14), GOLD if r_ != 0.62 else 0xc9774a, 'gold' if r_ != 0.62 else 'metal')
# snow heaped round the foot of the watch
hp = [ball(1.5, (*scr(sx, 2.3), 0.05), (1.25, 0.9, 0.62), sub=4) for sx in (-1.9, 0, 1.9)]
P(remesh(join(hp, 'heap'), 0.12, 8), 0xf3f7ff, 'snow')

# ---- the candidates
S = 2.0
# chairman of the board
a = santa({'armL': (-0.5, 0, 0.1), 'foreL': (-1.6, 0, -0.35), 'armR': (-0.02, 0, -0.16), 'foreR': (-0.12, 0, 0.05), 'chest': (-0.03, 0, 0), 'head': (-0.06, -0.2, 0.0), 'legL': (-0.25, 0, 0.05), 'shinL': (0.2, 0, 0), 'legR': (0.22, 0, -0.05)}, on(*scr(-4.9, -2.7)), CAM_AZ + 14, S)
recolor(a, 0x3d4a78, 0.8)
tie = [P(slab([(-0.05, 0), (0.05, 0), (0.09, -0.42), (0, -0.52), (-0.09, -0.42)], 0.035, bevel=0.01), 0xe8324a), P(box(0.11, 0.07, 0.09, (0, 0, 0.03), bevel=0.025), 0xe8324a)]
wear(a, 'belly', join(tie, 'tie'), (0, -0.2, 0.3), (-20, 0, 0))
bc = [P(box(0.16, 0.62, 0.44, (0, 0, -0.3), bevel=0.05, seg=3), 0x9a5a34, 'leather'), P(box(0.18, 0.64, 0.05, (0, 0, -0.24), bevel=0.02), 0x7a4426), P(tube([(0, -0.12, -0.08), (0, -0.1, 0.02), (0, 0.1, 0.02), (0, 0.12, -0.08)], 0.025, 8, 14), 0x5a3a2a), P(box(0.19, 0.1, 0.08, (0, -0.16, -0.2), bevel=0.02), GOLD, 'gold'), P(box(0.19, 0.1, 0.08, (0, 0.16, -0.2), bevel=0.02), GOLD, 'gold')]
wear(a, 'handR', join(bc, 'briefcase'), (0, 0, -0.1))
sg = [P(box(0.15, 0.03, 0.09, (sx * 0.09, 0, 0), bevel=0.03), 0x2a2d3a) for sx in (-1, 1)] + [P(box(0.06, 0.03, 0.025, bevel=0.01), 0x2a2d3a)]
wear(a, 'head', join(sg, 'glasses'), (0, -0.29, 0.17))

# the one from 1843, robe to the ground, not impressed
b = santa({'armL': (-0.9, 0, 0.35), 'foreL': (-0.75, 0, 0), 'armR': (-0.55, 0, -0.35), 'foreR': (-1.1, 0, 0.1), 'chest': (0.06, 0, 0), 'head': (0.02, 0.1, 0.04)}, on(*scr(-0.3, -2.4)), CAM_AZ - 2, S * 1.06)
recolor(b, 0x2f8a56, 0.95)
rb = lathe([(0.40, 1.02), (0.44, 0.8), (0.50, 0.45), (0.58, 0.06), (0.52, 0.04), (0.34, 0.9)], 48, smooth_profile=24)
warp(rb, lambda co: Vector((co.x * (1 + 0.05 * math.sin(math.atan2(co.y, co.x) * 9) * (1.05 - co.z)), co.y * (1 + 0.05 * math.sin(math.atan2(co.y, co.x) * 9) * (1.05 - co.z)), co.z)))
rb = [P(rb, 0x2f8a56, 'felt'), P(torus(0.56, 0.085, (0, 0, 0.1), seg=48, ring=12), 0xf6f1e8)]
wear(b, 'root', join(rb, 'robe'))
hl = [P(torus(0.235, 0.05, seg=32, ring=8), 0x2f7a3a)] + [P(ball(0.075, (math.cos(i / 9 * math.tau) * 0.25, math.sin(i / 9 * math.tau) * 0.25, 0.03), (1.4, 0.7, 0.5), (0.4, 0.3, i * 0.7), sub=2), 0x3aa84a) for i in range(9)] + [P(ball(0.042, (math.cos(i / 6 * math.tau) * 0.28, math.sin(i / 6 * math.tau) * 0.28, 0.06), sub=2), 0xe8324a) for i in range(6)]
wear(b, 'head', join(hl, 'holly'), (0, 0.02, 0.36), (-8, 0, 0))
h = b.at('handL')
x, y, z = h
P(tube([(x, y, ground(x, y)), (x, y, z), (x, y, z + 1.6), (x + scr(0.3, 0)[0], y + scr(0.3, 0)[1], z + 2.1), (x + scr(0.75, 0)[0], y + scr(0.75, 0)[1], z + 1.95), (x + scr(0.7, 0)[0], y + scr(0.7, 0)[1], z + 1.6)], 0.075, 12, 40), 0x8a5a38, 'bark')
use('world_props', 'lantern', tuple(b.at('handR', (0, 0, -0.42))), CAM_AZ, 1.1)
lamp(tuple(b.at('handR', (0, -0.25, -0.2))), 0xffb35c, 40, 0.2)

# version 9.0, ships itself
c = santa({'armL': (-1.45, 0, 0.35), 'foreL': (-0.35, 0, 0), 'armR': (-1.45, 0, -0.35), 'foreR': (-0.35, 0, 0), 'chest': (0, 0, 0), 'head': (0, 0.14, 0.0), 'legL': (-0.35, 0, 0.04), 'legR': (0.3, 0, -0.04), 'shinR': (0.1, 0, 0)}, on(*scr(4.7, -2.7)), CAM_AZ - 14, S)
recolor(c, 0xc4d0e2, 1.0, 0.75, 0.86, 0.3)
rbt = [P(cyl(0.1, 0.1, (sx * 0.09, 0, 0), (math.pi / 2, 0, 0), seg=24, bevel=0.02), 0x4a5268, 'metal') for sx in (-1, 1)] + [P(cyl(0.07, 0.12, (sx * 0.09, -0.01, 0), (math.pi / 2, 0, 0), seg=24, bevel=0.01), 0xff4a3a, 'glow3') for sx in (-1, 1)]
wear(c, 'head', join(rbt, 'eyes'), (0, -0.27, 0.17))
an = [P(tube([(0, 0, 0), (0.02, 0, 0.2), (-0.02, 0, 0.42)], 0.018, 8, 10), 0x8d97ab, 'metal'), P(ball(0.06, (-0.02, 0, 0.45), sub=2), 0xff4a3a, 'glow3')]
wear(c, 'head', join(an, 'aerial'), (-0.1, 0.04, 0.42), (0, -10, 0))
pn = [P(box(0.34, 0.08, 0.26, bevel=0.04), 0x5a6680, 'metal')] + [P(ball(0.035, (-0.1 + 0.1 * (i % 3), -0.05, 0.06 - 0.11 * (i // 3)), sub=2), (0xff5a4a, 0xffd24a, 0x5adf7a)[i % 3], 'glow3') for i in range(6)]
wear(c, 'belly', join(pn, 'panel'), (0, -0.2, 0.2), (-22, 0, 0))
bt = [P(cyl(0.05, 0.1, (sx * 0.2, 0, 0), (0, math.pi / 2, 0), seg=6, bevel=0.01), 0x6a748c, 'metal') for sx in (-1, 1)]
wear(c, 'head', join(bt, 'bolts'), (0, -0.02, 0.12))

# from a warmer branch of the tree: half in, half out
d = santa({'armR': (-0.3, 0, -2.2), 'foreR': (-0.2, 0, -0.35), 'armL': (-0.7, 0, 0.3), 'foreL': (-0.9, 0, 0), 'head': (0, 0, -0.08), 'legL': (-0.7, 0, 0.05), 'shinL': (0.5, 0, 0)}, tuple(W0 @ Vector((1.35, -0.35, -1.9))), CAM_AZ - 6, S * 0.92)
recolor(d, 0xff8ac0, 1.1)
fr = torus(0.62, 0.19, (0, 0, 0), seg=48, ring=16)
fr = [P(fr, 0xffd34d)]
shade(fr[0], lambda co, no, col: lin(0xffd34d) if int((math.atan2(co.y, co.x) / math.tau + 1) * 10) % 2 else lin(0xffffff))
wear(d, 'hips', join(fr, 'swim ring'), (0, -0.05, 0.02))

# ours, with a mug, who has only just sat down
e = santa({'armL': (-0.6, 0, 0.1), 'foreL': (-1.5, 0, -0.2), 'armR': (-0.1, 0, -0.2), 'foreR': (-0.3, 0, 0.1), 'head': (-0.16, 0.25, 0), 'spine': (-0.05, 0, 0)}, on(*scr(2.3, -6.9)), CAM_AZ + 146, S)
mg = [P(cyl(0.085, 0.17, seg=24, bevel=0.02), 0xffffff), P(torus(0.06, 0.018, (0.1, 0, 0), (math.pi / 2, 0, 0), 20, 8), 0xffffff), P(cyl(0.07, 0.02, (0, 0, 0.085), seg=20), 0x6a3d28)]
wear(e, 'handL', join(mg, 'mug'), (0, -0.09, -0.02), (80, 0, 0))
tree(on(*scr(-8.0, 3.4)), 4.6, 'pine_a', 1)
tree(on(*scr(8.3, 3.0)), 4.4, 'pine_a', 2)
c0 = W0 @ Vector((0, -0.8, 0))
nn = (W0.to_3x3() @ Vector((0, -1, 0)))
ring(tuple(c0), RW + 1.0, tuple(nn), 'dash')
trace([W0 @ Vector((-RW - 1.4, -0.8, 0)), W0 @ Vector((RW + 1.4, -0.8, 0))], 'center')
trace([W0 @ Vector((0, -0.8, -RW)), W0 @ Vector((0, -0.8, RW + 0.4))], 'center')
standard_marks()
finish()
