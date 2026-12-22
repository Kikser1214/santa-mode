"""
The North Pole Express Freight ("arrives when it arrives"): engine, tender, wagons, caboose, wheels, and what stands
beside the track. Every car is centred on the origin with the rail tops at z = 0 and its front to -Y.
Extras: axles / drive [y, ...], len, smoke [x, y, z], lamp [x, y, z], elves [x, y, z] ...
"""
from far import *

reset()
RED, DRED, GREEN, DGREEN = 0xc9202f, 0x8f1a2c, 0x1f7a52, 0x155a40
CREAM, IRON, IRONL, WOOD, WOODL, WOODD = 0xf4e6c8, 0x3c4458, 0x6d7a92, 0xa8703f, 0xcf9a5e, 0x74492c
BLUE, SKIN, SNOW, YEL = 0x2f62b8, 0xf0b890, 0xf0f5fd, 0xf5c23a
WARM = 0xffb352


def elf(x, y, z, hat=RED, coat=GREEN, s=1.0, yaw=0, lean=0, arms=True, asleep=False):
    """An elf from the waist up, facing the front."""
    p = [
        P(lathe([(0, 0), (0.24, 0.0), (0.27, 0.16), (0.2, 0.42), (0.1, 0.5), (0, 0.5)], 9), 'plain', coat),
        O(0.21, 0, -0.01, 0.66, SKIN, scale=(1, 0.95, 0.98)),
        O(0.055, 0, -0.22, 0.64, 0xe88a70, sub=1),
        P(lathe([(0.23, 0.0), (0.25, 0.06), (0.21, 0.12)], 9, (0, 0, 0.72)), 'plain', SNOW),
        P(tube([(0, 0, 0.8), (0, 0.03, 1.02), (0.1, 0.05, 1.18), (0.26, 0.05, 1.12)], lambda u: 0.2 * (1 - u) + 0.035, 8, 6), 'plain', hat),
        O(0.07, 0.29, 0.05, 1.08, SNOW, sub=1),
    ]
    for sx in (-1, 1):
        p.append(P(cyl(0.05, 0.22, (sx * 0.27, 0.02, 0.68), (0, sx * math.pi / 2, 0), 0.005, 5, 0), 'plain', SKIN))
        p.append(O(0.032, sx * 0.08, -0.19, 0.71, 0x23242c, sub=1, scale=(1.3, 0.6, 0.35) if asleep else (0.8, 0.6, 1.2)))
        if arms:
            p.append(stick((sx * 0.2, 0, 0.4), (sx * 0.36, -0.2, 0.22), 0.075, coat))
            p.append(O(0.085, sx * 0.37, -0.24, 0.2, CREAM, sub=1))
    ob = join(p)
    ob.data.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(lean), 4, 'X') @ Matrix.Scale(s, 4))
    return ob


def lantern(x, y, z, col=WARM):
    return [Cz(0.1, 0.05, x, y, z, IRON, seg=8), Cz(0.075, 0.16, x, y, z + 0.05, col, 'glow3', 8), Cz(0.11, 0.08, x, y, z + 0.2, IRON, seg=8, r2=0.03)]


def frame(L, color=IRON):
    out = [B(1.5, L - 0.2, 0.22, 0, 0, 0.72, color, bevel=0.04)]
    for sy in (-1, 1):
        out.append(B(1.9, 0.16, 0.3, 0, sy * (L / 2 - 0.12), 0.74, DRED))
        for sx in (-0.55, 0.55):
            out.append(Cy(0.12, 0.2, sx, sy * (L / 2), 0.74, IRONL, seg=8))
    out.append(Cy(0.05, 0.34, 0, L / 2 + 0.1, 0.62, IRON, seg=6))
    return out


def bogie_axles(L):
    a = L / 2 - 0.85
    return [-a, a]


# ================================================================ engine
e = [
    B(2.3, 5.5, 0.2, 0, 0.05, 1.22, RED, bevel=0.07, seg=2),
    B(2.36, 5.56, 0.06, 0, 0.05, 1.33, 0xffffff, 'gold', bevel=0.02),
    B(1.3, 5.0, 0.36, 0, 0.1, 0.95, IRON),
    Cy(0.9, 3.0, 0, -0.72, 2.16, GREEN, seg=22, bevel=0.05),
    Cy(0.96, 0.5, 0, -2.3, 2.16, IRON, seg=22, bevel=0.09),
]
for y in (-1.95, -1.0, 0.0):
    e.append(Cy(0.935, 0.12, 0, y, 2.16, 0xffffff, 'gold', seg=22, bevel=0.03))
# smokebox door with a wreath on it
e += [O(0.72, 0, -2.5, 2.16, 0x4a5368, scale=(1, 0.26, 1), sub=3), Cy(0.1, 0.24, 0, -2.72, 2.16, 0xffffff, 'gold', seg=8)]
wr = torus(0.62, 0.15, (0, -2.68, 2.16), (math.pi / 2, 0, 0), 18, 7)
wr = rough_up(apply(wr), 0.05, 5, 3)
e.append(P(wr, 'plain', 0x2c8a50, jitter=0.25, seed=2))
for i in range(7):
    a = i / 7 * math.tau + 0.4
    e.append(O(0.055, math.cos(a) * 0.62, -2.84, 2.16 + math.sin(a) * 0.62, 0xff4a3a, 'glow1', sub=1))
for sx in (-1, 1):
    e.append(O(0.17, sx * 0.2, -2.86, 1.52, RED, scale=(1.2, 0.5, 0.75), rot=(0, sx * 0.35, 0), sub=2))
    e.append(P(slab([(0, 0), (sx * 0.12, -0.42), (sx * 0.3, -0.36), (sx * 0.1, 0.02)], 0.06, (sx * 0.03, -2.86, 1.5), bevel=0), 'plain', RED))
e.append(O(0.08, 0, -2.92, 1.52, 0xffffff, 'gold', sub=1))
# chimney: fat, flared, slightly drunk
ch = lathe([(0.34, 0), (0.27, 0.14), (0.25, 0.5), (0.34, 0.8), (0.52, 1.08), (0.54, 1.2), (0.42, 1.36), (0.34, 1.36), (0.3, 1.1)], 16, (0, -2.0, 2.95), (math.radians(-3), 0, 0))
e.append(P(ch, 'plain', RED))
e.append(P(torus(0.53, 0.06, (0, -2.07, 4.1), (math.radians(-3), 0, 0), 18, 6), 'gold'))
e.append(P(torus(0.27, 0.05, (0, -2.0, 3.12), (0, 0, 0), 14, 5), 'gold'))
# headlight
e += [B(0.44, 0.34, 0.5, 0, -2.42, 3.32, RED, bevel=0.08), P(torus(0.2, 0.05, (0, -2.6, 3.34), (math.pi / 2, 0, 0), 14, 6), 'gold'), Cy(0.18, 0.05, 0, -2.6, 3.34, 0xffe6a8, 'glow8', seg=14, bevel=0), B(0.5, 0.42, 0.07, 0, -2.42, 3.6, 0xffffff, 'gold', bevel=0.02)]
# domes, whistle, bell
e += [P(lathe([(0.38, 0), (0.34, 0.2), (0.33, 0.4), (0.22, 0.56), (0, 0.62)], 14, (0, -0.9, 2.95)), 'gold'), P(lathe([(0.34, 0), (0.29, 0.18), (0.28, 0.36), (0.18, 0.5), (0, 0.54)], 14, (0, 0.18, 2.95)), 'plain', RED)]
e += [stick((0.2, 0.55, 2.95), (0.2, 0.55, 3.4), 0.05, 0xffffff, 'gold', 6), stick((0.2, 0.55, 3.4), (0.2, 0.55, 3.62), 0.09, 0xffffff, 'gold', 8)]
# cab
CAB = 0.85
for sx in (-1, 1):
    e += [B(0.12, 1.75, 0.95, sx * 1.12, 1.78, 1.8, GREEN), B(0.12, 0.2, 1.1, sx * 1.12, 1.0, 2.75, GREEN), B(0.12, 0.2, 1.1, sx * 1.12, 2.56, 2.75, GREEN), B(0.16, 1.5, 0.08, sx * 1.14, 1.78, 2.3, 0xffffff, 'gold', bevel=0.02), B(0.16, 1.3, 0.06, sx * 1.14, 1.78, 1.55, 0xffffff, 'gold', bevel=0.02)]
    e.append(words('NP 24', 0.42, sx * 1.2, 1.78, 1.82, YEL, 90 * sx))
    # candy cane handrails along the boiler
    for k in range(6):
        e.append(stick((sx * 0.98, -1.9 + k * 0.42, 2.5), (sx * 0.98, -1.9 + (k + 1) * 0.42, 2.5), 0.045, RED if k % 2 else SNOW, seg=5))
    e += [Cy(0.32, 0.95, sx * 1.12, -1.75, 0.86, GREEN, seg=12), Cy(0.335, 0.1, sx * 1.12, -2.2, 0.86, 0xffffff, 'gold', seg=12), Cy(0.335, 0.1, sx * 1.12, -1.3, 0.86, 0xffffff, 'gold', seg=12)]
    e += lantern(sx * 0.95, -2.62, 1.36)
e += [B(2.3, 0.12, 2.0, 0, 0.92, 2.3, DGREEN), pane(0.5, 0.5, 0.75, 0.85, 2.85, 0, WARM, 'glow1'), pane(0.5, 0.5, -0.75, 0.85, 2.85, 0, WARM, 'glow1')]
e += [B(1.9, 0.08, 0.7, 0, 1.0, 1.75, 0xff7a2a, 'glow1')]
rf = cyl(1.5, 2.3, (0, 1.75, 2.42), (math.pi / 2, 0, 0), seg=28, bevel=0.04)
apply(rf)
warp(rf, lambda c: Vector((c.x * 0.93, c.y, max(c.z, 3.3 + (c.z - 3.3) * 0.0) if c.z < 3.3 else c.z * 0.55 + 1.5)))
rf = P(rf, 'plain', RED)
e.append(rf)
e.append(cap_snow([rf], 0.16, 150, 0.12))
# driver leaning out to see what he hit
e.append(elf(1.05, 1.75, 1.95, YEL, BLUE, 1.15, yaw=25))
# cow catcher (moose catcher)
for i in range(7):
    k = (i - 3) / 3
    e.append(stick((k * 0.5, -2.75, 1.05), (k * 1.05, -3.35 + abs(k) * 0.35, 0.22), 0.055, YEL if i % 2 else RED, seg=5))
e.append(stick((-1.05, -3.0, 0.22), (0, -3.38, 0.22), 0.06, RED, seg=5))
e.append(stick((1.05, -3.0, 0.22), (0, -3.38, 0.22), 0.06, RED, seg=5))
node('engine', e, axles=[-2.05], drive=[-0.95, 0.4, 1.75], len=5.9, smoke=[0, -2.07, 4.3], lamp=[0, -2.68, 3.34])

# ================================================================ tender
t = frame(3.4)
t += [B(2.2, 3.1, 0.14, 0, 0, 0.92, RED), B(2.16, 3.0, 1.15, 0, 0, 1.55, GREEN, bevel=0.1, seg=2), B(2.26, 3.1, 0.1, 0, 0, 2.12, 0xffffff, 'gold', bevel=0.03)]
for sx in (-1, 1):
    t.append(words('COAL', 0.62, sx * 1.1, 0, 1.55, YEL, 90 * sx))
rr = random.Random(4)
heap = [O(rr.uniform(0.3, 0.5), rr.uniform(-0.65, 0.65), rr.uniform(-1.1, 1.1), 2.15 + rr.uniform(0, 0.2), 0x3a3f52, sub=1, rot=(rr.random() * 3, rr.random() * 3, 0)) for _ in range(12)]
heap += [O(0.42, 0.1, -0.2, 2.5, 0x424860, sub=1), O(0.34, -0.3, 0.4, 2.5, 0x353a4c, sub=1)]
t += heap
t.append(cap_snow(heap, 0.08, 110, 0.13))
# somebody's carrot nose and shovel
t += [stick((0.6, 0.9, 2.2), (0.75, 1.35, 3.1), 0.045, WOODL), B(0.32, 0.06, 0.42, 0.79, 1.42, 3.2, IRONL, rot=(-0.4, 0, 0))]
node('tender', t, axles=bogie_axles(3.4), len=3.6)

# ================================================================ wagon with gifts
g = frame(3.9)
g += [B(2.25, 3.8, 0.14, 0, 0, 0.92, WOODD)]
for sx in (-1, 1):
    for z, c in ((1.15, WOOD), (1.42, WOODL), (1.69, WOOD)):
        g.append(B(0.1, 3.7, 0.23, sx * 1.07, 0, z, c, jitter=0.06, seed=int(z * 9)))
    for y in (-1.7, -0.55, 0.6, 1.7):
        g.append(B(0.1, 0.14, 1.05, sx * 1.15, y, 1.42, RED))
for sy in (-1, 1):
    for z, c in ((1.15, WOODL), (1.42, WOOD), (1.69, WOODL)):
        g.append(B(2.1, 0.1, 0.23, 0, sy * 1.83, z, c))


def gift(x, y, z, w, d, h, c, r, yaw=0, tilt_=0):
    p = [B(w, d, h, 0, 0, h / 2, c, bevel=0.04), B(w * 0.2, d + 0.03, h + 0.03, 0, 0, h / 2, r, bevel=0.01), B(w + 0.03, d * 0.2, h + 0.03, 0, 0, h / 2, r, bevel=0.01)]
    for s in (-1, 1):
        p.append(O(0.16 * w + 0.05, s * 0.15 * w, 0, h + 0.07, r, scale=(1.1, 0.5, 0.65), rot=(0, -s * 0.5, 0), sub=1))
    ob = join(p)
    ob.data.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(tilt_), 4, 'Y'))
    return ob


gs = [
    gift(-0.45, -1.2, 1.0, 1.05, 1.0, 1.05, 0xd42a3a, YEL, 6), gift(0.55, -1.15, 1.0, 0.85, 0.9, 1.35, BLUE, SNOW, -8), gift(-0.45, 0.0, 1.0, 1.0, 1.1, 0.95, 0x2fa066, 0xd42a3a, -5),
    gift(0.5, 0.05, 1.0, 0.95, 1.05, 1.1, YEL, 0x8a3fc0, 9), gift(-0.4, 1.2, 1.0, 1.1, 0.95, 1.2, 0x8a3fc0, YEL, 4), gift(0.55, 1.2, 1.0, 0.8, 0.9, 0.9, SNOW, 0xd42a3a, -4),
    gift(0.0, -0.55, 2.05, 0.95, 0.9, 0.75, 0x2bb0b8, SNOW, 24, 5), gift(0.1, 0.75, 2.05, 0.85, 0.85, 0.7, 0xe8619a, YEL, -20, -6), gift(0.05, 0.1, 2.72, 0.62, 0.62, 0.55, 0xd42a3a, SNOW, 35, 8),
]
g += gs
node('gifts', g, axles=bogie_axles(3.9), len=4.1)

# ================================================================ the staff wellness wagon
h = frame(4.0)
h += [B(2.3, 3.9, 0.14, 0, 0, 0.92, WOODD)]
for i in range(9):
    h.append(B(2.24, 0.39, 0.06, 0, -1.7 + i * 0.425, 1.0, WOODL if i % 2 else WOOD, bevel=0.02))
n = 16
for i in range(n):
    a = i / n * math.tau
    h.append(B(0.42, 0.1, 0.95, math.sin(a) * 1.04, -math.cos(a) * 1.04, 1.5, WOODL if i % 2 else 0xb98048, bevel=0.03, rot=(0, 0, a)))
for z in (1.2, 1.78):
    h.append(P(torus(1.1, 0.045, (0, 0, z), seg=24, ring=5), 'gold'))
h.append(Cz(1.0, 0.04, 0, 0, 1.72, 0x4fe0e8, 'glow1', 20, 0))
fo = random.Random(2)
for i in range(9):
    a = fo.uniform(0, 6.28)
    q = fo.uniform(0.3, 0.85)
    h.append(O(fo.uniform(0.07, 0.15), math.cos(a) * q, math.sin(a) * q, 1.76, SNOW, sub=1, scale=(1, 1, 0.5)))
h += [O(0.13, 0.1, -0.5, 1.84, YEL, sub=1), O(0.085, 0.1, -0.6, 1.98, YEL, sub=1), O(0.05, 0.1, -0.7, 1.97, 0xff8a2a, sub=1, scale=(1, 1, 0.5))]
# stove, sign, towels
h += [Cz(0.24, 0.6, -0.75, 1.55, 1.0, IRON), Cz(0.09, 1.5, -0.75, 1.55, 1.6, IRONL, seg=8), Cz(0.17, 0.08, -0.75, 1.55, 3.1, IRON, seg=8, r2=0.05), Cy(0.1, 0.05, -0.75, 1.3, 1.3, 0xff7a2a, 'glow3', seg=8, bevel=0)]
h += [stick((0.95, 1.7, 1.0), (0.95, 1.7, 2.7), 0.06, WOODD), B(0.09, 1.25, 0.72, 0.95, 1.5, 2.45, CREAM, bevel=0.03)]
for sx in (-1, 1):
    h += [words('NO PANTS', 0.24, 0.95 + sx * 0.05, 1.5, 2.6, DRED, 90 * sx), words('NO PROBLEM', 0.18, 0.95 + sx * 0.05, 1.5, 2.3, 0x2b2d38, 90 * sx)]
h += [stick((-0.95, -1.85, 1.0), (-0.95, -1.85, 1.95), 0.05, WOODD), stick((0.95, -1.85, 1.0), (0.95, -1.85, 1.95), 0.05, WOODD), stick((-0.95, -1.85, 1.9), (0.95, -1.85, 1.9), 0.04, WOODL), B(0.5, 0.12, 0.62, -0.4, -1.85, 1.62, 0xd42a3a, bevel=0.04), B(0.45, 0.12, 0.5, 0.35, -1.85, 1.68, BLUE, bevel=0.04)]
h += [Cz(0.1, 0.26, 0.98, -0.45, 1.98, 0x7a2a48, seg=8), O(0.11, 0.98, -0.45, 2.3, 0xc23a5a, sub=1)]
node('tub', h, axles=bogie_axles(4.0), len=4.2, steam=[0.1, 0.2, 1.9, -0.75, 1.55, 3.25], elves=[-0.5, 0.35, 0.55, 0.3])
node('bather_a', [elf(0, 0, 0, RED, SKIN, 1.2, arms=True)], at=[-0.48, 0.3, 1.45], yaw=-0.5)
node('bather_b', [elf(0, 0, 0, YEL, SKIN, 1.2, arms=True)], at=[0.5, 0.35, 1.45], yaw=0.6)

# ================================================================ caboose, with the night shift on the roof
c = frame(4.6)
c += [B(2.25, 4.5, 0.14, 0, 0, 0.92, WOODD), B(2.1, 3.3, 1.75, 0, 0.1, 1.9, RED, bevel=0.07)]
for sx in (-1, 1):
    for i in range(8):
        c.append(B(0.05, 0.06, 1.6, sx * 1.06, -1.4 + i * 0.43, 1.88, DRED, bevel=0))
    for y in (-0.75, 0.95):
        c += [B(0.12, 0.92, 0.86, sx * 1.05, y, 2.1, CREAM, bevel=0.03), pane(0.72, 0.66, sx * 1.125, y, 2.1, 90 * sx, WARM, 'glow1'), B(0.05, 0.06, 0.68, sx * 1.13, y, 2.1, CREAM, bevel=0), B(0.05, 0.74, 0.06, sx * 1.13, y, 2.1, CREAM, bevel=0)]
    c += [B(0.14, 3.4, 0.1, sx * 1.07, 0.1, 1.3, 0xffffff, 'gold', bevel=0.02)]
top = B(2.5, 4.3, 0.16, 0, 0.0, 2.86, DGREEN, bevel=0.06, seg=2)
cup = [B(1.5, 1.35, 0.62, 0, 0.75, 3.22, RED), B(1.8, 1.7, 0.13, 0, 0.75, 3.58, DGREEN, bevel=0.05)]
for sx in (-1, 1):
    cup.append(pane(0.85, 0.34, sx * 0.76, 0.75, 3.26, 90 * sx, WARM, 'glow1'))
cup.append(pane(1.0, 0.34, 0, 0.06, 3.26, 0, WARM, 'glow1'))
c += [top] + cup
c.append(cap_snow([top, cup[1]], 0.17, 330, 0.13, seed=3))
c += [Cz(0.13, 0.9, -0.7, -0.4, 2.9, IRONL, seg=9), Cz(0.21, 0.12, -0.7, -0.4, 3.8, IRON, seg=9, r2=0.07)]
for sy, yy in ((1, 2.12), (-1, -1.95)):
    for x in (-0.95, -0.5, 0.5, 0.95):
        c.append(stick((x, yy, 1.0), (x, yy, 1.8), 0.04, YEL))
    c.append(stick((-0.98, yy, 1.8), (0.98, yy, 1.8), 0.05, YEL))
    c += lantern(0.95, yy, 1.86, 0xff3a2a if sy > 0 else WARM)
c += [B(0.7, 0.06, 1.3, 0, 1.77, 1.7, WOODD), pane(0.4, 0.4, 0, 1.81, 2.05, 180, WARM, 'glow1')]
c += [stick((0.98, 2.1, 1.8), (0.98, 2.1, 3.6), 0.04, WOODL), P(slab([(0, 0), (0.85, 0.08), (0.7, 0.3), (0.9, 0.5), (0, 0.55)], 0.05, (1.0, 2.1, 3.0), (0, 0, -1.2), bevel=0), 'plain', RED)]
node('caboose', c, axles=bogie_axles(4.6), len=4.8, smoke=[-0.7, -0.4, 4.0])

# lying on the roof with a blanket and a bottle of warm milk (it says so on the label)
s = [elf(0, 0, 0, GREEN, RED, 1.25, arms=False, asleep=True)]
s[0].data.transform(Matrix.Rotation(-math.pi / 2, 4, 'X'))   # on his back, head to +Y
bl = P(rough_up(ball(0.62, (0, -0.35, 0.05), (0.75, 1.15, 0.5), sub=3), 0.05, 2, 1), 'plain', 0x4a6fd0)
s += [bl, B(0.8, 0.42, 0.18, 0, 0.95, -0.08, CREAM, bevel=0.08), O(0.14, -0.13, -1.05, 0.1, 0x6a4a30, sub=1, scale=(0.9, 0.8, 1.4)), O(0.14, 0.16, -1.05, 0.12, 0x6a4a30, sub=1, scale=(0.9, 0.8, 1.4))]
node('sleeper', s, at=[0.15, -1.1, 3.08])


# ================================================================ running gear
def wheel(r, x, spokes, col=RED, w=0.14):
    out = [P(lathe([(r * 0.8, -w / 2), (r, -w / 2), (r * 1.1, w / 2), (r * 0.8, w / 2), (r * 0.8, -w / 2)], 14, (x, 0, 0), (0, -math.copysign(math.pi / 2, x), 0)), 'plain', IRONL)]
    out.append(Cx(r * 0.24, w + 0.08, x, 0, 0, 0xffffff, 'gold', 7, 0))
    for i in range(spokes):
        a = i / spokes * math.tau
        out.append(stick((x, 0, 0), (x, math.sin(a) * r * 0.85, math.cos(a) * r * 0.85), 0.055, col, seg=3))
    return out


G_ = 0.78
w = [Cx(0.09, 1.7, 0, 0, 0, IRON, seg=5, bevel=0)]
for sx in (-1, 1):
    w += wheel(0.62, sx * G_, 7)
    w += [B(0.12, 0.36, 0.42, sx * (G_ + 0.02), 0, -0.36, RED), Cx(0.08, 0.3, sx * (G_ + 0.2), 0, 0.27, 0xffffff, 'gold', 7)]
node('wheel_drive', w, r=0.62, bake=False)
w = [Cx(0.07, 1.7, 0, 0, 0, IRON, seg=5, bevel=0)]
for sx in (-1, 1):
    w += wheel(0.4, sx * G_, 5, WOODL)
node('wheel_small', w, r=0.4, bake=False)
w = []
for sx in (-1, 1):
    w += [B(0.08, 2.9, 0.15, sx * (G_ + 0.3), 0, 0, IRONL, bevel=0.03), B(0.08, 1.75, 0.13, sx * (G_ + 0.4), -1.75, 0.02, 0xffffff, 'gold', bevel=0.03)]
    for y in (-1.35, 0, 1.35):
        w.append(Cx(0.15, 0.1, sx * (G_ + 0.3), y, 0, 0xffffff, 'gold', 8))
node('rods', w, bake=False)

# ================================================================ beside the track
s = [Cz(0.1, 4.6, 0, 0, 0, SNOW, seg=8, r2=0.07), B(0.5, 0.5, 0.3, 0, 0, 0.1, IRONL), O(0.14, 0, 0, 4.7, 0xffffff, 'gold', sub=1)]
for i in range(4):
    s.append(Cz(0.105, 0.5, 0, 0, 0.6 + i * 1.0, RED, seg=8, bevel=0))
s += [stick((0.0, 0.1, 0.4), (0.0, 0.45, 0.4), 0.05, IRON), B(0.24, 0.24, 0.34, 0, -0.16, 3.85, IRON)]
node('signal', s)
s = [B(1.5, 0.06, 0.26, 0.75, 0, 0, RED, bevel=0.03), B(0.2, 0.07, 0.27, 1.2, 0, 0, SNOW, bevel=0.01), O(0.13, -0.24, -0.04, -0.1, 0x35e07a, 'glow3', sub=1), O(0.13, -0.24, -0.04, 0.2, 0xff3b30, 'glow3', sub=1)]
node('signal_arm', s, at=[0, -0.16, 4.1], bake=False)
s = [Cz(0.08, 2.9, 0, 0, 0, SNOW, seg=8), B(0.44, 0.44, 0.3, 0, 0, 0.1, IRONL), Cz(0.085, 0.4, 0, 0, 0.7, RED, seg=8, bevel=0), Cz(0.085, 0.4, 0, 0, 1.5, RED, seg=8, bevel=0)]
for a in (-0.7, 0.7):
    s += [B(1.5, 0.07, 0.25, 0, -0.1, 2.55, SNOW, rot=(0, a, 0), bevel=0.02), B(0.3, 0.075, 0.255, 0.55 * math.cos(a), -0.1, 2.55 - 0.55 * math.sin(a), RED, rot=(0, a, 0), bevel=0.01), B(0.3, 0.075, 0.255, -0.55 * math.cos(a), -0.1, 2.55 + 0.55 * math.sin(a), RED, rot=(0, a, 0), bevel=0.01)]
s += [B(1.0, 0.09, 0.34, 0, -0.1, 1.85, 0x2b2f3e, bevel=0.06), B(1.5, 0.08, 0.4, 0, -0.1, 1.38, YEL, bevel=0.03), words('ELF ON LINE', 0.2, 0, -0.15, 1.38, 0x2b2d38)]
node('crossing', s)
node('blinker', [Cy(0.13, 0.06, 0, 0, 0, 0xff3b30, 'glow8', 10, 0)], at=[-0.33, -0.17, 1.85, 0.33, -0.17, 1.85], bake=False)
s = [B(0.5, 0.5, 0.3, 0, 0, 0.1, IRON), stick((0, 0, 0.2), (0.25, 0, 1.3), 0.05, IRONL), O(0.13, 0.27, 0, 1.38, RED, sub=1), Cz(0.26, 0.06, -0.3, 0.3, 0.9, 0xffffff, 'gold', 10), stick((-0.3, 0.3, 0), (-0.3, 0.3, 0.9), 0.05, IRONL)]
node('points', s)
ship('train_set', views=((-38, 22), (152, 26)), res=900, dist=0.62, per_row=6)
