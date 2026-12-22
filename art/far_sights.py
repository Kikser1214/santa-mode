"""
What people have put up out there: a lighthouse on a hill (there is no sea; nobody asks), log cabins, an old ski lift, a
frozen waterfall, and on the lake an ice fishing hut, a pier and a seal with a business model.
Fronts to -Y. Extras: smoke / lamp / top [x, y, z].
"""
from far import *

reset()
RED, WHITE, DARK, WOOD, WOODL, WOODD = 0xcc2a34, 0xf3efe6, 0x3c4458, 0x9a6640, 0xc8935a, 0x6e4830
STONE, STONED, SNOW, YEL, GREEN, BLUE = 0x8794b4, 0x62708f, 0xf0f5fd, 0xf5c23a, 0x1f7a52, 0x2f62b8
WARM = 0xffb95e


def rock(r, x, y, z, seed, scale=(1, 1, 0.8), color=STONE):
    o = ball(r, (0, 0, 0), scale, sub=2)
    rough_up(o, r * 0.35, 1.1 / r, seed, 2)
    o.location = (x, y, z)
    return P(o, 'plain', color, jitter=0.1, seed=seed, bottom=STONED)


def gable(w, d, z, h, over, th, color, x=0, y=0):
    """Pitched roof, ridge along Y, as two slabs. Eaves at z."""
    out = []
    a = math.atan2(h, w / 2)
    L = math.hypot(w / 2, h) + over
    for s in (-1, 1):
        cx = s * (w / 2 + over * math.cos(a)) / 2
        cz = z + h - math.sin(a) * L / 2 + th / 2
        out.append(P(box(L, d + over * 1.6, th, (x + cx, y, cz), (0, s * a, 0), 0.04, 1), 'plain', color))
    return out


# ================================================================ lighthouse
p = []
H = 11.5
for i in range(5):
    z0, z1 = i / 5 * H, (i + 1) / 5 * H
    rad = lambda z: 2.0 - 0.75 * (z / H) ** 0.8
    c = lathe([(rad(z0), z0), (rad(z1), z1)], 18)
    p.append(P(c, 'plain', RED if i % 2 else WHITE))
for k, (a, z) in enumerate(((-20, 2.6), (25, 5.2), (-10, 7.9))):
    r = math.radians(a)
    R = 2.0 - 0.75 * (z / H) ** 0.8
    p.append(B(0.75, 0.3, 1.05, math.sin(r) * R, -math.cos(r) * R, z, DARK, rot=(0, 0, r)))
    p.append(pane(0.5, 0.8, math.sin(r) * (R + 0.17), -math.cos(r) * (R + 0.17), z, a, WARM, 'glow1'))
p += [Cz(1.95, 0.25, 0, 0, H, DARK, seg=18), Cz(1.0, 1.5, 0, 0, H + 0.25, 0xffe9b0, 'glow3', 14, 0)]
for i in range(9):
    a = i / 9 * math.tau
    p += [stick((math.cos(a) * 1.05, math.sin(a) * 1.05, H + 0.2), (math.cos(a) * 1.05, math.sin(a) * 1.05, H + 1.8), 0.06, DARK, seg=4), stick((math.cos(a) * 1.85, math.sin(a) * 1.85, H + 0.2), (math.cos(a) * 1.85, math.sin(a) * 1.85, H + 0.95), 0.045, WHITE, seg=4)]
p.append(P(torus(1.85, 0.05, (0, 0, H + 0.95), seg=18, ring=4), 'plain', WHITE))
dome = P(lathe([(1.35, H + 1.7), (1.3, H + 1.85), (0.85, H + 2.5), (0.25, H + 2.9), (0.12, H + 3.4), (0, H + 3.5)], 16), 'plain', RED)
hut = [B(3.6, 2.6, 2.1, 2.7, 0.2, 1.05, WHITE), *gable(3.0, 3.6, 0, 1.3, 0.3, 0.14, GREEN)]
for o in hut[1:]:
    apply(o)
    o.data.transform(Matrix.Translation((2.7, 0.2, 2.1)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'))
hut += [pane(0.7, 0.75, 2.1, -1.12, 1.25, 0, WARM, 'glow1'), pane(0.7, 0.75, 3.6, -1.12, 1.25, 0, WARM, 'glow1'), B(0.45, 0.45, 1.4, 3.6, 0.6, 3.2, STONED)]
p += [dome] + hut
for i in range(7):
    a = i / 7 * math.tau + 0.3
    p.append(rock(0.9 + 0.4 * (i % 3), math.cos(a) * 2.7, math.sin(a) * 2.4, 0.1, i))
p.append(cap_snow([dome] + hut + p[-7:], 0.28, 420, 0.22, slope=0.4))
node('lighthouse', p, lamp=[0, 0, H + 1.0], smoke=[3.6, 0.6, 4.1])

# ================================================================ log cabin
c = []
for i in range(6):
    z = 0.2 + i * 0.36
    for s in (-1, 1):
        c.append(Cx(0.21, 4.7, 0, s * 1.75, z, WOOD if i % 2 else 0x8a5a3a, seg=7, bevel=0))
        c.append(Cy(0.21, 3.9, s * 2.05, 0, z + 0.16, WOOD if i % 2 else 0x8a5a3a, seg=7, bevel=0))
c.append(B(3.9, 3.3, 2.1, 0, 0, 1.1, WOODD))
for s in (-1, 1):
    c.append(P(slab([(-2.05, 0), (2.05, 0), (0, 1.55)], 0.16, (0, s * 1.68, 2.25), bevel=0), 'plain', WOOD))
roof = gable(4.1, 3.6, 2.2, 1.75, 0.55, 0.16, 0x7a3040)
c += roof
c += [B(0.85, 0.16, 1.5, 0, -1.95, 0.85, 0xc23a3a), B(1.1, 0.12, 0.98, -1.3, -1.92, 1.25, WHITE), pane(0.86, 0.74, -1.3, -2.0, 1.25, 0, WARM, 'glow1'), B(1.1, 0.12, 0.98, 1.3, -1.92, 1.25, WHITE), pane(0.86, 0.74, 1.3, -2.0, 1.25, 0, WARM, 'glow1'), pane(0.5, 0.5, 0, -1.8, 2.95, 0, WARM, 'glow1')]
for s in (-1, 1):
    c.append(pane(0.9, 0.7, s * 2.28, 0, 1.3, 90 * s, WARM, 'glow1'))
ch = B(0.75, 0.75, 2.6, 1.25, 0.8, 3.2, STONED, bevel=0.08)
c.append(ch)
c.append(cap_snow(roof + [ch], 0.42, 260, 0.2, slope=0.3))
node('cabin', c, smoke=[1.25, 0.8, 4.7])

# ================================================================ ski lift
g = [Cz(0.24, 9.0, 0, 0, -1.0, DARK, seg=7, r2=0.15), B(3.6, 0.22, 0.24, 0, 0, 7.9, DARK), B(0.9, 0.9, 1.0, 0, 0, -0.1, STONED, bevel=0.1)]
for s in (-1, 1):
    g += [stick((0, 0, 6.9), (s * 1.3, 0, 7.85), 0.08, DARK, seg=4), Cx(0.2, 0.1, s * 1.7, 0, 8.05, YEL, seg=9, bevel=0), Cx(0.2, 0.1, s * 1.7, 0.4, 8.05, YEL, seg=9, bevel=0)]
g += [P(lathe([(0.75, -0.1), (0.6, 0.3), (0.3, 0.5), (0, 0.55)], 8, (0.1, -0.2, 0.3)), 'plain', SNOW), B(3.0, 0.24, 0.12, 0, 0, 8.06, SNOW)]
node('pylon', g)
g = [Cz(0.05, 1.5, 0, 0, -1.5, DARK, seg=5, bevel=0), B(0.12, 0.5, 0.14, 0, 0, 0, DARK)]
body = P(remesh(box(1.7, 2.0, 1.55, (0, 0, -2.3), bevel=0.45, seg=3), 0.16, 3), 'plain', 0xffffff)
body = decimate(body, 190)
paint(body, tile('plain'), 0xffffff)
shade(body, lambda co, no, col: lin(WHITE) if co.z > -2.12 else lin(0xe8e8ee) if co.z > -2.2 else (0.72, 0.72, 0.72))
g.append(body)
for a, w, d in ((0, 0.55, 1.02), (180, 0.55, 1.02), (90, 0.75, 0.87), (-90, 0.75, 0.87)):
    r = math.radians(a)
    g.append(pane(w * 1.5, 0.52, math.sin(r) * d, -math.cos(r) * d, -2.02, a, WARM, 'glow1'))
g.append(P(lathe([(0.85, -1.6), (0.7, -1.42), (0.35, -1.34), (0, -1.32)], 9), 'plain', SNOW))
node('gondola', g, bake=False)
s = [B(5.0, 6.0, 0.6, 0, 0, 0.2, STONED), B(4.4, 3.2, 2.6, 0, 1.2, 1.7, RED), B(1.6, 0.12, 1.9, 0, -0.42, 1.4, WOODD)]
rf = gable(4.4, 6.0, 4.4, 1.5, 0.5, 0.18, GREEN)
s += rf
for x in (-2.1, 2.1):
    s += [stick((x, -2.6, 0.4), (x, -2.6, 4.6), 0.15, WOOD), stick((x, 2.6, 0.4), (x, 2.6, 4.6), 0.15, WOOD)]
    s.append(pane(0.9, 0.9, x * 1.052, 1.2, 1.9, 90 if x > 0 else -90, WARM, 'glow1'))
s += [pane(0.8, 0.8, -1.4, -0.42, 1.9, 0, WARM, 'glow1'), pane(0.8, 0.8, 1.4, -0.42, 1.9, 0, WARM, 'glow1'), P(torus(1.72, 0.12, (0, -1.2, 3.9), seg=20, ring=5), 'plain', YEL), Cz(0.2, 3.4, 0, -1.2, 0.5, DARK, seg=7), B(3.3, 0.14, 0.7, 0, -3.1, 4.5, YEL), words('UP. MOSTLY.', 0.42, 0, -3.19, 4.5, 0x2b2d38)]
s.append(cap_snow(rf, 0.35, 200, 0.24, slope=0.4))
node('station', s)
node('wheel', [P(torus(1.72, 0.1, (0, 0, 0), seg=20, ring=5), 'plain', YEL)] + [stick((0, 0, 0), (math.cos(a) * 1.7, math.sin(a) * 1.7, 0), 0.07, RED, seg=4) for a in (0, 1.05, 2.1, 3.14, 4.19, 5.24)], bake=False)

# ================================================================ frozen waterfall: a cliff with organ pipes of ice
w = []
cl = []
rr = random.Random(12)
for i in range(16):
    x = -9 + i * 1.25
    h = 15.5 - 5.5 * abs(x / 10) ** 1.8 + rr.uniform(-1.2, 1.2)
    y = 2.4 + 1.6 * abs(x / 10) + rr.uniform(-0.5, 0.5)
    cl.append(box(2.6, 4.4, h + 3, (x, y, h / 2 - 1.5), (rr.uniform(-0.05, 0.05), rr.uniform(-0.06, 0.06), rr.uniform(-0.3, 0.3)), 0.25, 1))
cliff = remesh(join(cl), 0.42, 2)
rough_up(cliff, 0.5, 0.35, 3, 3)
cliff = decimate(cliff, 900)
apply(cliff)
paint(cliff, tile('plain'), 0xb4c2e0)
shade(cliff, lambda co, no, col: tuple(c * (0.8 + 0.3 * noise.noise(Vector((co.x * 0.3, co.y * 0.3, co.z * 0.9)))) for c in lin(0xa9b8da)) if no.z < 0.45 else lin(SNOW))
smooth(cliff, 50)
w.append(cliff)
pipes = []
for i in range(17):
    x = -3.6 + i * 0.45 + rr.uniform(-0.12, 0.12)
    top = 13.8 - abs(x) * 0.45 + rr.uniform(-0.4, 0.3)
    bot = rr.choice((0, 0, 0, 1.5, 4.5, 6.5)) if abs(x) > 1.4 else 0
    y = 0.25 + 0.35 * abs(x) * 0.6 + rr.uniform(-0.25, 0.2)
    r = rr.uniform(0.34, 0.62)
    pr = [(r * 0.5, top), (r, top - 0.7), (r * 0.8, top * 0.65 + bot * 0.35), (r * 1.05, top * 0.35 + bot * 0.65), (r * (1.5 if bot == 0 else 0.12), bot)]
    pipes.append(lathe([q for q in pr[::-1]], 7, (x, y, 0)))
ice = join(pipes)
paint(ice, tile('plain'), 0xffffff)
shade(ice, lambda co, no, col: mixc(0x6fb4e8, 0xdff2ff, 0.5 + 0.5 * noise.noise(Vector((co.x * 1.7, co.y, co.z * 0.35)))))
w.append(ice)
# snow drifted up against its foot and shoulders, so it grows out of the hill
dr = [ball(3.6, (-9.6, 1.2, 0.8), (1.5, 1.1, 1.0), sub=2), ball(3.4, (9.8, 1.4, 0.7), (1.5, 1.1, 0.95), sub=2), ball(2.9, (-5.6, -0.6, 0.1), (1.4, 0.95, 0.75), sub=2), ball(2.8, (5.7, -0.5, 0.0), (1.4, 0.95, 0.75), sub=2), ball(3.6, (-11.5, 4.0, 3.2), (1.1, 1.3, 1.1), sub=2), ball(3.6, (11.8, 4.2, 2.8), (1.1, 1.3, 1.1), sub=2), ball(4.2, (0, -2.6, -1.4), (2.0, 0.9, 0.55), sub=2)]
dr = remesh(join(dr), 0.4, 5)
rough_up(dr, 0.25, 0.4, 8, 2)
dr = decimate(dr, 420)
apply(dr)
w.append(P(dr, 'snow'))
w += [P(rough_up(ball(3.2, (0, -1.2, 0), (1.5, 0.9, 0.24), sub=2), 0.3, 0.8, 4), 'plain', 0xcfe6fb), cap_snow([cliff], 0.5, 260, 0.42, slope=0.55, clear=3)]
node('waterfall', w)

# ================================================================ on the lake
h = [B(2.5, 2.3, 2.2, 0, 0, 1.45, 0x3a8fb8, bevel=0.06), B(2.7, 2.5, 0.14, 0, 0, 0.36, WOODD)]
for i in range(6):
    h.append(B(0.05, 2.34, 2.1, -1.27, 0, 1.45, 0x2f7698, bevel=0) if i == 0 else B(0.05, 0.05, 2.1, -1.1 + i * 0.44, -1.17, 1.45, 0x2f7698, bevel=0))
for s in (-1, 1):
    h.append(P(tube([(s * 0.95, -1.7, 0.42), (s * 0.95, -1.4, 0.12), (s * 0.95, 0, 0.1), (s * 0.95, 1.4, 0.1)], 0.09, 5, 7), 'plain', RED))
hr = gable(2.5, 2.5, 2.55, 0.75, 0.3, 0.12, RED)
for s in (-1, 1):
    h.append(P(slab([(-1.25, 0), (1.25, 0), (0, 0.72)], 0.1, (0, s * 1.1, 2.54), bevel=0), 'plain', 0x3a8fb8))
h += hr
h += [B(0.85, 0.1, 1.55, 0.45, -1.2, 1.2, WHITE), pane(0.5, 0.5, 0.45, -1.27, 1.55, 0, WARM, 'glow1'), pane(0.6, 0.6, -0.65, -1.2, 1.65, 0, WARM, 'glow1'), pane(0.9, 0.7, 1.27, 0, 1.65, 90, WARM, 'glow1'), Cz(0.11, 1.3, -0.7, 0.4, 2.7, DARK, seg=7), Cz(0.18, 0.1, -0.7, 0.4, 3.95, DARK, seg=7, r2=0.05), B(2.0, 0.1, 0.42, 0, -1.55, 2.95, YEL), words('BAIT & TAX ADVICE', 0.17, 0, -1.62, 2.95, 0x2b2d38)]
h.append(cap_snow(hr, 0.26, 170, 0.16, slope=0.4))
# the hole, a stool, a rod on a stand with nobody at it
h += [P(torus(0.62, 0.13, (-0.4, -3.2, 0.05), seg=14, ring=5), 'plain', 0xe4f1fc), Cz(0.6, 0.03, -0.4, -3.2, 0.03, 0x1c3a5e, seg=14, bevel=0), Cz(0.27, 0.42, 0.9, -2.9, 0, WOODL, seg=9), stick((0.75, -2.9, 0.4), (-0.35, -3.2, 1.75), 0.035, WOODL, seg=4), stick((-0.35, -3.2, 1.75), (-0.38, -3.2, 0.1), 0.012, WHITE, seg=3), Cz(0.2, 0.3, 1.45, -2.6, 0, 0x8a95a8, seg=9, r2=0.24)]
for i in range(3):
    h.append(O(0.11, 1.4 + 0.08 * i, -2.62 + 0.05 * i, 0.36, 0x9fc6d8, sub=1, scale=(0.5, 0.5, 1.8), rot=(0.3 * i, 0.3, 0)))
node('hut', h, smoke=[-0.7, 0.4, 4.15], hole=[-0.4, -3.2, 0])
s = [P(lathe([(0.44, -0.6), (0.46, 0.0), (0.4, 0.42), (0.33, 0.62), (0.3, 0.8), (0.18, 0.98), (0, 1.03)], 11), 'plain', 0x7d8aa6), O(0.17, 0, -0.29, 0.72, 0xb9c4d8, scale=(1.25, 0.8, 0.8)), O(0.06, 0, -0.43, 0.78, 0x23242c, sub=1)]
for x in (-1, 1):
    s += [O(0.055, x * 0.15, -0.27, 0.86, 0x23242c, sub=1)]
    s += [stick((x * 0.12, -0.38, 0.7), (x * 0.42, -0.42, 0.66), 0.012, WHITE, seg=3)]
s += [Cz(0.24, 0.05, 0, 0.02, 0.99, DARK, seg=10, bevel=0), Cz(0.17, 0.26, 0, 0.02, 1.02, DARK, seg=10, bevel=0), Cz(0.178, 0.06, 0, 0.02, 1.04, RED, seg=10, bevel=0)]
node('seal', s, bake=False)
q = []
for i in range(17):
    q.append(B(2.1 + 0.12 * (i % 3), 0.46, 0.1, 0.04 * (i % 2), -0.25 - i * 0.52, 0.32, (WOOD, WOODL, 0x8f7358)[i % 3], bevel=0.02, rot=(0, 0, 0.02 * (i % 3 - 1))))
for y in (-0.6, -3.4, -6.2, -8.6):
    for sx in (-1, 1):
        po = Cz(0.14, 1.75, sx * 1.0, y, -0.85, WOODD, seg=7)
        q += [po, O(0.18, sx * 1.0, y, 0.92, SNOW, sub=1, scale=(1, 1, 0.6))]
q += [stick((-1.0, -8.6, 0.8), (-1.0, -8.6, 2.4), 0.06, WOODD), stick((-1.0, -8.6, 2.35), (-0.45, -8.6, 2.45), 0.045, WOODD), Cz(0.13, 0.26, -0.45, -8.6, 2.05, 0xffc870, 'glow3', 8), Cz(0.18, 0.1, -0.45, -8.6, 2.31, DARK, seg=8, r2=0.05), B(1.0, 0.36, 0.09, 0.35, -5.0, 0.72, WOODL), B(0.09, 0.3, 0.36, 0.0, -5.0, 0.52, WOODD), B(0.09, 0.3, 0.36, 0.7, -5.0, 0.52, WOODD), P(rough_up(ball(0.8, (-0.4, -2.4, 0.33), (1.0, 1.6, 0.25), sub=2), 0.06, 1.5, 2), 'plain', SNOW)]
node('pier', q, lamp=[-0.45, -8.6, 2.2])
# slabs of ice pushed up along the shore, and stones with caps
for k in range(2):
    s = []
    r2 = random.Random(30 + k)
    for i in range(4):
        o = lathe([(0.5, -0.4), (0.62, 0.3), (0.42, 1.2 + i * 0.35), (0.0, 1.7 + i * 0.35)], 5, (r2.uniform(-1, 1), r2.uniform(-0.7, 0.7), -0.1), (r2.uniform(-0.55, 0.55), r2.uniform(-0.55, 0.55), r2.uniform(0, 3)), angle=20)
        s.append(P(o, 'plain', 0xa8d4f4, top=0xe4f5ff, bottom=0x5e9ad2))
    s.append(rock(0.7, 1.3, 0.6, 0.1, 40 + k))
    s.append(O(0.6, 1.32, 0.62, 0.5, SNOW, scale=(1.05, 1.05, 0.45)))
    node(f'shards_{"ab"[k]}', s)
ship('far_sights', views=((-30, 16), (155, 22)), res=900, dist=0.6, per_row=5)
