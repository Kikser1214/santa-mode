"""
The gift bench: a heavy plank table with candy-stripe trim where finished gifts pile up, and behind
it the contraption that makes them. Toys go into the pot-bellied hopper on the right, up the brass
pipe that arches over the table (the READY sign hangs from it), down into the wrapping box on the
left, out along the belt and off the chute in the middle.
Nodes: bench (static), bench_gear_a / bench_gear_b (spin), bench_ready (the letters), bench_lid (bobs).
Front = -Y. Table top flat and EMPTY at z = 0.82, 3.0 x 1.4 m.
"""
from bld import *

reset()
begin()

TOP, HX, HY = 0.82, 1.5, 0.7
BELT_Z, BELT_Y, BX0, BX1, BW = 1.68, 1.0, -1.56, -0.32, 0.44
CANDY, WHITEP, PINE, BRASS = 0xd6243c, 0xf4f1ea, 0x1f6a4c, 0xf2b441

# ------------------------------------------------------------------ table
for i in range(5):
    pl = bx(HX * 2, 0.276, 0.1, 0, -0.56 + i * 0.28, TOP - 0.1, bevel=0.02)
    P(pl, 'plank', 0xf0c080 if i % 2 else 0xdca868, 1.4)
    add(pl)
add(P(bx(HX * 2 - 0.16, HY * 2 - 0.16, 0.16, 0, 0, TOP - 0.25, bevel=0.02), 'plank', 0x7a5230, 1.4))
for sx in (-1, 1):
    for sy in (-1, 1):
        leg = lathe([(0.13, 0), (0.15, 0.07), (0.1, 0.15), (0.13, 0.33), (0.085, 0.48), (0.13, 0.6)], 8, (sx * 1.3, sy * 0.52, 0), angle=40)
        add(P(leg, 'plank', 0x7a5230, 1.0))
        add(P(cy(0.16, 0.05, sx * 1.3, sy * 0.52, 0, seg=8), 'gold'))
# shelf, rolls of wrapping paper, a crate of ribbon spools
add(P(bx(2.5, 0.98, 0.05, 0, 0, 0.2, bevel=0.01), 'plank', 0x9c6a37, 1.4))
for x, y, c in ((-0.55, -0.22, CANDY), (-0.5, -0.4, WHITEP), (-0.62, -0.05, PINE), (-0.4, 0.2, 0x3a66d8)):
    add(P(cyl(0.085, 1.0, (x, y, 0.335), rot=(0, math.pi / 2, 0), seg=7, bevel=0), 'plain', c))
crate(0.46, 0.72, -0.12, 0.25, 8)
cur.catch.pop()   # under the table: no snow
for i, c in enumerate((BRASS, CANDY, 0x35b070)):
    add(P(cy(0.13, 0.09, 0.62 + i * 0.1, -0.12 + (i % 2) * 0.1, 0.71 - 0.0 + i * 0.0, seg=8), 'plain', c))

# candy-stripe trim round the top, gold corner caps, bulbs under the front edge
def stripe(length, x, y, yaw):
    n = round(length / 0.2)
    w = length / n
    out = []
    for i in range(n):
        b = bx(w, 0.05, 0.2, -length / 2 + (i + 0.5) * w, 0, 0, bevel=0)
        warp(b, lambda co: Vector((co.x + (co.z - 0.1) * 0.55, co.y, co.z)))
        out.append(P(b, 'plain', WHITEP if i % 2 else CANDY))
    place(out, x, y, TOP - 0.23, yaw)
    add(out)


stripe(HX * 2 - 0.1, 0, -HY - 0.015, 0)
stripe(HY * 2 - 0.1, HX + 0.015, 0, 90)
stripe(HY * 2 - 0.1, -HX - 0.015, 0, -90)
for sx in (-1, 1):
    add(P(bx(0.15, 0.15, 0.3, sx * (HX - 0.01), -HY + 0.01, TOP - 0.27, bevel=0.03), 'gold'))
row = {}
for i in range(9):
    row.setdefault(XMAS[(i + 2) % 5], []).append(ball(0.055, (-1.2 + i * 0.3, -HY - 0.05, TOP - 0.29), scale=(1, 1, 1.2), sub=1))
for c, obs in row.items():
    add(P(join(obs, 'bulbs'), 'bulb', c))

# ------------------------------------------------------------------ the hopper (right, behind)
MX, MY = 0.8, 1.24
pot = lathe([(0.36, 0), (0.45, 0.12), (0.5, 0.5), (0.49, 0.95), (0.4, 1.28), (0.27, 1.42)], 12, (MX, MY, 0), angle=60, smooth_profile=10)
add(P(pot, 'plain', 0xf0344a, top=0xff5060, bottom=0xc01c34))
for z, r in ((0.2, 0.475), (1.02, 0.49)):
    add(P(torus(r, 0.05, (MX, MY, z), seg=12, ring=4), 'gold'))
funnel = lathe([(0.25, 1.4), (0.28, 1.56), (0.52, 1.98), (0.57, 2.0), (0.5, 1.9), (0.24, 1.54)], 12, (MX, MY, 0), angle=40)
add(P(funnel, 'gold'), catch=True)
# what is going in: a bear's head, a block, a ball
add(P(ball(0.19, (MX - 0.1, MY - 0.12, 1.98), sub=1), 'felt', 0xb07a48, 1))
for s in (-1, 1):
    add(P(ball(0.08, (MX - 0.1 + s * 0.14, MY - 0.12, 2.13), sub=1), 'felt', 0x94603a, 1))
add(P(ball(0.05, (MX - 0.1, MY - 0.3, 1.97), sub=1), 'plain', 0x2b2d38))
blk = bx(0.24, 0.24, 0.24, MX + 0.2, MY + 0.08, 1.86, rot=(0.4, 0.3, 0.5), bevel=0.03)
add(P(blk, 'plain', 0x3a8ee0))
add(P(ball(0.13, (MX + 0.12, MY - 0.24, 1.9), sub=1), 'plain', 0xffc83d))
# porthole where you can watch them tumble, dials, a lever with a red knob
porthole(0.2, MX - 0.02, MY - 0.5, 1.08, 0, WARM, 0xffc83d, 'plain', 10, 0.08, cross=False)
for i, c in enumerate((RED, GOLDL, GREEN)):
    add(P(ball(0.05, (MX - 0.16 + i * 0.16, MY - 0.4, 1.36), sub=1), 'glow3', c))
add(P(rod((MX - 0.42, MY - 0.2, 1.1), (MX - 0.62, MY - 0.42, 1.5), 0.03, 5), 'metal', 0xc9d0da, 1))
add(P(ball(0.09, (MX - 0.63, MY - 0.43, 1.53), sub=1), 'plain', CANDY))
# stove pipe with a whistle
add(P(tube([(MX + 0.3, MY + 0.35, 1.1), (MX + 0.42, MY + 0.42, 1.6), (MX + 0.42, MY + 0.42, 2.5)], 0.075, seg=6, steps=6), 'metal', 0x7c8799, 1))
add(P(cyl(0.14, 0.12, (MX + 0.42, MY + 0.42, 2.56), r2=0.04, seg=6, bevel=0), 'metal', 0x7c8799, 1), catch=True)
smoke(MX + 0.42, MY + 0.42, 2.7, 0.22, 2.2)

# ------------------------------------------------------------------ the pipe over the top
AZ = 2.72
pipe = [(MX - 0.3, MY + 0.12, 1.3), (MX - 0.42, MY + 0.2, 2.2), (MX - 0.8, MY + 0.16, AZ), (0, MY + 0.02, AZ + 0.12), (-1.3, MY + 0.02, AZ - 0.05), (-1.78, MY, 2.36), (-1.84, MY, 1.95)]
p = tube(pipe, 0.11, seg=7, steps=18)
add(P(p, 'gold'), catch=True)
for k in (2, 4):
    add(P(torus(0.13, 0.035, pipe[k], (0, math.pi / 2, 0), 7, 4), 'metal', 0xc9d0da, 1))
lights((-1.5, MY - 0.14, AZ - 0.2), (MX - 0.6, MY - 0.14, AZ - 0.12), 11, sag=0.34, r=0.06)

# ------------------------------------------------------------------ the wrapping box (left) and the belt
WX = -1.84
box_ = bx(0.62, 0.78, 0.78, WX, BELT_Y, 1.26, bevel=0.06, seg=1)
add(P(box_, 'plain', PINE, top=0x2a8a62, bottom=0x154a36), catch=True)
for zz in (1.3, 1.92):
    add(P(bx(0.67, 0.83, 0.07, WX, BELT_Y, zz, bevel=0.015), 'gold'))
add(P(bx(0.12, 0.83, 0.8, WX, BELT_Y, 1.25, bevel=0.01), 'plain', CANDY))
# its mouth, with rubber flaps
add(P(bx(0.05, BW + 0.06, 0.4, WX + 0.31, BELT_Y, BELT_Z - 0.03, bevel=0), 'plain', 0x1a1c24))
for i in range(4):
    f = bx(0.03, 0.1, 0.3, WX + 0.34, BELT_Y - 0.165 + i * 0.11, BELT_Z + 0.06, bevel=0)
    f.rotation_euler.y = -0.12 - (i % 2) * 0.12
    add(P(f, 'plain', 0xffc83d if i % 2 else 0x2b2d38))
ribbon_bow = [ball(0.13, (WX + s * 0.13, BELT_Y, 2.1), scale=(1.2, 0.6, 0.8), sub=1) for s in (-1, 1)] + [ball(0.07, (WX, BELT_Y, 2.08), sub=1)]
add(P(join(ribbon_bow, 'bow'), 'plain', CANDY))
# two legs under the box
for s in (-1, 1):
    add(P(bx(0.09, 0.09, 1.26, WX, BELT_Y + s * 0.26, 0, bevel=0.01), 'metal', 0x4a5262, 1))

cx, ln = (BX0 + BX1) / 2, BX1 - BX0
add(P(bx(ln, BW, 0.06, cx, BELT_Y, BELT_Z - 0.07, bevel=0), 'plain', 0x3a3f52))
for s in (-1, 1):
    add(P(bx(ln + 0.1, 0.07, 0.15, cx, BELT_Y + s * (BW / 2 + 0.04), BELT_Z - 0.13, bevel=0.02), 'plain', CANDY))
for x in (BX0, BX1):
    add(P(cyl(0.07, BW + 0.06, (x, BELT_Y, BELT_Z - 0.06), rot=(math.pi / 2, 0, 0), seg=7, bevel=0), 'metal', 0xc9d0da, 1))
for x in (BX0 + 0.5, BX1 - 0.16):
    for s in (-1, 1):
        add(P(bx(0.07, 0.07, BELT_Z - 0.12, x, BELT_Y + s * 0.22, 0, bevel=0.01), 'metal', 0x4a5262, 1))
    add(P(bx(0.06, 0.44, 0.06, x, BELT_Y, 0.7, bevel=0), 'metal', 0x4a5262, 1))

# ------------------------------------------------------------------ the chute: tray, then a slide to the table
TRAY = BELT_Z - 0.12
add(P(bx(0.66, 0.54, 0.04, 0.02, BELT_Y, TRAY, bevel=0), 'metal', 0xc9d0da, 1))
y0, y1, z1 = BELT_Y - 0.27, 0.48, TOP + 0.4
sl = math.hypot(y0 - y1, TRAY - z1)
sa = math.atan2(TRAY - z1, y0 - y1)
slide = [bx(0.66, sl, 0.04, 0, 0, -0.02, bevel=0)]
P(slide[0], 'metal', 0xc9d0da, 1)
for s in (-1, 1):
    for i in range(3):
        w = bx(0.05, sl / 3, 0.18, s * 0.33, -sl / 2 + (i + 0.5) * sl / 3, 0, bevel=0)
        slide.append(P(w, 'plain', WHITEP if i % 2 else CANDY))
slide.append(P(bx(0.74, 0.06, 0.06, 0, -sl / 2, -0.03, bevel=0.015), 'gold'))
tilt(slide, rx=math.degrees(sa))
place(slide, 0, (y0 + y1) / 2, (TRAY + z1) / 2)
add(slide)
for i in range(3):
    add(P(bx(0.05, 0.54 / 3, 0.3, 0.36, BELT_Y - 0.27 + (i + 0.5) * 0.18, TRAY, bevel=0), 'plain', CANDY if i % 2 else WHITEP))
    add(P(bx(0.7 / 3, 0.05, 0.3, -0.33 + (i + 0.5) * 0.7 / 3, BELT_Y + 0.29, TRAY, bevel=0), 'plain', WHITEP if i % 2 else CANDY))
for s in (-1, 1):
    add(P(bx(0.07, 0.07, TRAY, s * 0.3, BELT_Y + 0.24, 0, bevel=0.01), 'metal', 0x4a5262, 1))

# ------------------------------------------------------------------ READY: hangs from the pipe, tipped back to the camera
SY, SZ = MY - 0.2, 2.26
brd = [P(bx(1.5, 0.08, 0.5, 0, 0, -0.25, bevel=0.03), 'plain', 0x12382a)]
for s in (-1, 1):
    brd.append(P(bx(1.56, 0.11, 0.06, 0, 0, s * 0.25 - 0.03, bevel=0.015), 'gold'))
    brd.append(P(bx(0.06, 0.11, 0.56, s * 0.75, 0, -0.28, bevel=0.015), 'gold'))
tilt(brd, rx=-24)
place(brd, 0, SY, SZ)
add(brd)
for s in (-1, 1):
    add(P(rod((s * 0.6, SY + 0.1, SZ + 0.2), (s * 0.62, MY, AZ + 0.02), 0.018, 4), 'metal', 0x4a5262, 1))
rd = letters('READY', 0.3, 0.07, GREEN, 'glow3')
rd.location.y = -0.07
tilt([rd], rx=-24)
place([rd], 0, SY, SZ)
moving(rd, (0, SY, SZ), 'ready').name = 'bench_ready'

# ------------------------------------------------------------------ gears on the hopper's flank, the lid that rattles
GA, GB = (MX + 0.66, MY - 0.2, 1.02), (MX + 1.06, MY - 0.2, 1.34)
add(P(rod((MX + 0.3, MY - 0.1, 1.02), (GA[0], GA[1] + 0.1, GA[2]), 0.045, 5), 'metal', 0x4a5262, 1))
add(P(rod((GA[0], GA[1] + 0.1, GA[2]), (GB[0], GB[1] + 0.1, GB[2]), 0.04, 5), 'metal', 0x4a5262, 1))
ga = gear(0.34, 10, 0.12, color=0xffc83d, mat_name='plain', hub=0xd6243c)
place([ga], *GA)
moving(ga, GA, 'spin', axis=(0, 1, 0), speed=2.2).name = 'bench_gear_a'
gb = gear(0.2, 6, 0.12, color=CANDY, mat_name='plain', hub=BRASS, spokes=3)
place([gb], *GB)
moving(gb, GB, 'spin', axis=(0, 1, 0), speed=-3.67, phase=0.3).name = 'bench_gear_b'

pool(0, -1.15, 2.7, WARM, 0.42)
drifts = [mound(0.42, 0.2, -1.4, -0.66, 0, 1.2, 0.8, 5), mound(0.36, 0.17, 1.42, -0.6, 0, 1, 0.9, 6), mound(0.6, 0.22, 0.3, 1.62, 0, 1.8, 0.6, 7), mound(0.4, 0.2, -1.9, 1.3, 0, 1, 1, 8)]
root = finish('bench', door=(0, -1.6, 0), snow_tris=700, snow_thick=0.1, snow_voxel=0.06, snow_slope=0.55, ao_dist=0.9, extra_snow=drifts, lump=0.02, snow_clear=0.6)
preview('bld_bench', [root], views=((-20, 25), (25, 42), (160, 25)), res=640)
export('bld_bench', [root])
