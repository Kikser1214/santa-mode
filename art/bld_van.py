"""
The van: no plates, back doors open on a bay lit red, the fixer squatting inside with a fan of
notes, NO QUESTIONS in red neon on a board roped to the roof, a rolled carpet with two elf shoes
sticking out of it. One skinned model, bones as in src/assets/tycoon/van.ts:
root, body (suspension), doorL, doorR (modelled OPEN), bulb, fig, fChest, fHead, fArmL/R, fForeL/R.
Blender: rear doors at -Y (game +Z), his left (+X).
"""
from bld import *

reset()

HX, IX = 0.98, 0.9
SILL, FLOOR, ROOF = 0.46, 0.62, 2.14
RY, BULK, NOSE = -2.2, 1.0, 2.26
WR, WY = 0.4, (-1.38, 1.42)
FX, FY = 0.2, -1.22
BULB = (-0.15, -1.35, 1.78)
OPEN_L, OPEN_R = 2.25, -2.05

BODY, BODY_LO, PRIMER, RUST = 0x6f4f9c, 0x47356a, 0x9a9ea8, 0xb05a2a
GLASS, TYRE, CHROME = 0x2a3558, 0x2b2d38, 0xc9d0da
COAT, COAT_D, HAT, SKIN, GLOVE = 0xcfae72, 0x94763f, 0x5a4332, 0xdda583, 0x2b2d38
CASH, CASH_B = 0x4fd67a, 0xfbf3d8

parts = []


def part(ob, bone='body'):
    for o in ob if isinstance(ob, (list, tuple)) else [ob]:
        parts.append(skin(o, bone))
    return ob


# ------------------------------------------------------------------ shell

prof = [(RY, SILL), (RY, 2.06), (-1.7, 2.15), (0.1, 2.2), (0.92, 2.15), (1.2, 2.02), (1.72, 1.42), (2.1, 1.28), (NOSE, 1.1), (NOSE, 0.52), (2.2, SILL)]
sh = slab(prof, HX * 2, bevel=0.1, seg=3, name='shell')
sh.rotation_euler.z = math.pi / 2
apply(sh)
sh = cut(sh, box(IX * 2, 3.6, 2.02 - FLOOR, (0, -2.65 + 1.8, (2.02 + FLOOR) / 2), bevel=0))
wells = []
for s in (-1, 1):
    for wy in WY:
        arch = lambda: cyl(0.52, 0.6, (s * 1.02, wy, 0.41), rot=(0, math.pi / 2, 0), seg=20, bevel=0)
        sh = cut(sh, arch())
        if wy < 0:
            wells.append(cut(box(0.3, 1.16, 0.4, (s * 0.8, wy, 0.8), bevel=0), arch()))
sh = join([sh, *wells], 'shell')
sh = remesh(sh, voxel=0.034, relax=3, factor=0.5)
rough_up(sh, 0.012, 1.3, 3, 2)
sh = decimate(sh, 2800)
smooth(sh, 50)


def body_col(co, no, col):
    c = mixc(BODY_LO, BODY, ramp(co.z, 0.5, 1.9))
    # the sliding door on his left came off another van
    if co.x > 0.9 and -0.78 < co.y < 0.42 and 0.7 < co.z < 1.96:
        c = lin(PRIMER)
    # rust blooming round the arches and along the sill
    if abs(co.x) > 0.8:
        d = min(math.hypot(co.y - wy, co.z - 0.41) for wy in WY)
        n = noise.noise(Vector((co.y * 3.1, co.z * 3.1, co.x)))
        if d < 0.66 + n * 0.14 or co.z < 0.6 + n * 0.1:
            c = mixc(c, RUST, 0.85)
    # road salt up the flanks
    c = mixc(c, 0xa6a2b8, 0.35 * (1 - ramp(co.z, 0.45, 1.0)))
    return c


P(sh, 'plain')
shade(sh, body_col)
part(sh)
snow_on = [sh]

# ------------------------------------------------------------------ glass, nose, sides

a = math.atan2(0.5, 0.6)
ws = bx(1.62, 0.05, 0.6, 0, 0, -0.3, bevel=0.02)
ws.rotation_euler.x = a
ws.location = (0, 1.47 + 0.035 * math.cos(a), 1.7 + 0.035 * math.sin(a))
part(P(ws, 'plain', GLASS, top=0x5a74ac, bottom=0x232c4a))
for i, (x0, x1) in enumerate(((-0.7, -0.35), (0.2, 0.42))):  # the wipers stopped where they were
    w = rod((x0, 1.72 + 0.06, 1.44 + 0.03), (x1, 1.5 + 0.06, 1.72 + 0.04), 0.014, 4)
    part(P(w, 'plain', 0x14161c))
for s in (-1, 1):
    g = slab([(1.08, 1.44), (1.08, 1.94), (1.3, 1.94), (1.62, 1.44)], 0.04, bevel=0.012, seg=1)
    g.rotation_euler.z = math.pi / 2
    g.location.x = s * 0.985
    part(P(apply(g), 'plain', GLASS, top=0x5a74ac, bottom=0x232c4a))
    # wing mirror
    part(P(rod((s * 0.97, 1.5, 1.46), (s * 1.13, 1.58, 1.52), 0.02, 4), 'plain', 0x14161c))
    part(P(bx(0.07, 0.14, 0.22, s * 1.16, 1.6, 1.44, bevel=0.025), 'plain', BODY_LO if s < 0 else 0xa9adb6))
    # rub strip, slide rail, handles
    part(P(bx(0.04, 1.7, 0.1, s * 0.985, 0.02, 0.6, bevel=0.015), 'plain', 0x2b2d38))
    part(P(bx(0.03, 1.6, 0.04, s * 0.985, -1.2, 1.38, bevel=0), 'metal', 0x8d93a0, 1))
    part(P(bx(0.05, 0.18, 0.06, s * 0.99, 0.84, 1.2, bevel=0.015), 'metal', CHROME, 1))
    # tail lights on the rear posts: his left one works
    part(P(bx(0.09, 0.05, 0.36, s * 0.93, RY - 0.012, 0.84, bevel=0.015), 'glow3' if s > 0 else 'plain', 0xff3020 if s > 0 else 0x7a2420))
    part(P(bx(0.09, 0.05, 0.11, s * 0.93, RY - 0.012, 1.24, bevel=0.015), 'glow1' if s > 0 else 'plain', 0xff9a3c if s > 0 else 0x8a6a2a))
tape = bx(0.16, 0.03, 0.05, -0.93, RY - 0.03, 0.98, bevel=0)
tape.rotation_euler.y = 0.5
part(P(tape, 'plain', 0xc9ced6))

# grille, lamps (one dead), bumper
part(P(bx(1.06, 0.05, 0.3, 0, NOSE - 0.01, 0.76, bevel=0.02), 'plain', 0x2b2d38))
for i in range(3):
    part(P(bx(0.98, 0.03, 0.035, 0, NOSE + 0.02, 0.8 + i * 0.085, bevel=0), 'metal', 0x8d93a0, 1))
for s in (-1, 1):
    part(P(cyl(0.15, 0.06, (s * 0.7, NOSE + 0.0, 0.9), rot=(math.pi / 2, 0, 0), seg=10, bevel=0.015), 'metal', CHROME, 1))
    part(P(cyl(0.115, 0.04, (s * 0.7, NOSE + 0.03, 0.9), rot=(math.pi / 2, 0, 0), seg=10, bevel=0), 'glow1' if s > 0 else 'plain', 0xfff0c0 if s > 0 else 0x4a5068))
part(P(bx(2.06, 0.2, 0.17, 0, NOSE + 0.04, 0.4, bevel=0.05), 'metal', 0x8d93a0, 1))
# rear bumper on one bolt, empty plate holder, tow ball, exhaust
rb = [P(bx(2.04, 0.22, 0.17, 0, RY - 0.1, 0.34, bevel=0.05), 'metal', 0x8d93a0, 1), P(bx(0.46, 0.03, 0.13, 0, RY - 0.22, 0.36, bevel=0.01), 'plain', 0x2b2d38)]
rb += [P(ball(0.02, (s * 0.18, RY - 0.24, 0.425), sub=1), 'metal', CHROME, 1) for s in (-1, 1)]
tilt(rb, ry=6.5, pivot=(0.9, RY - 0.1, 0.42))
part(rb)
part(P(rod((0, RY - 0.1, 0.33), (0, RY - 0.32, 0.33), 0.03, 5), 'metal', 0x5b6477, 1))
part(P(ball(0.055, (0, RY - 0.32, 0.385), sub=1), 'metal', CHROME, 1))
EXH = (1.02, RY - 0.2, 0.3)
part(P(tube([(0.6, -1.75, 0.36), (0.78, -2.08, 0.31), EXH], 0.05, seg=6, steps=5), 'plain', 0x8a4a2a))

# ------------------------------------------------------------------ wheels (on the ground: bone root)

for s in (-1, 1):
    for wy in WY:
        t = lathe([(0.2, -0.14), (0.35, -0.15), (WR, -0.09), (WR, 0.09), (0.35, 0.15), (0.2, 0.14)], 12, (s * 0.86, wy, WR), (0, math.pi / 2, 0), angle=50)
        part(P(t, 'plain', TYRE), 'root')
        if s > 0 and wy < 0:  # the hubcap that fell off: a rusty rim and five nuts
            part(P(cyl(0.22, 0.05, (s * 0.95, wy, WR), rot=(0, math.pi / 2, 0), seg=10, bevel=0), 'plain', RUST), 'root')
            part(P(cyl(0.08, 0.05, (s * 0.99, wy, WR), rot=(0, math.pi / 2, 0), seg=6, bevel=0), 'plain', 0x4a3a34), 'root')
        else:
            cap = lathe([(0.24, 0), (0.2, 0.04), (0.1, 0.07), (0.001, 0.075)], 10, (s * 1.0, wy, WR), (0, s * math.pi / 2, 0), angle=60)
            part(P(cap, 'metal', CHROME, 1), 'root')
hub = lathe([(0.24, 0), (0.2, 0.04), (0.1, 0.07), (0.001, 0.075)], 10, (1.75, -1.55, 0.03), (0.2, -0.25, 0), angle=60)
part(P(hub, 'metal', CHROME, 1), 'root')

# ------------------------------------------------------------------ the bay: lit red from one bare bulb

lin_ = box(IX * 2 - 0.02, 3.16, 2.0 - FLOOR - 0.02, (0, RY + 0.02 + 1.58, (2.0 + FLOOR) / 2), bevel=0, name='liner')
bm = bmesh.new()
bm.from_mesh(lin_.data)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y < -0.9], context='FACES')
bmesh.ops.reverse_faces(bm, faces=bm.faces)
bm.to_mesh(lin_.data)
bm.free()
densify(lin_, 0.45)
paint(lin_, M('glow1'), 0xff3a1c)


def bay(co, no, col):
    d = math.hypot((co.x - BULB[0]) * 0.8, (co.y - BULB[1]) * 0.5, (co.z - BULB[2]) * 0.9)
    k = 0.1 + 0.95 * math.exp(-d * d * 1.25)
    floor = co.z < FLOOR + 0.05
    r = lin(0xb8402a) if floor else lin(0xff3a1c)
    # ribs on the walls
    if not floor and abs((co.y * 2.2) % 1 - 0.5) < 0.09:
        k *= 0.6
    return (r[0] * k, r[1] * k, r[2] * k)


shade(lin_, bay)
part(lin_)

# bulb on a flex, and the air freshener that is not winning
part(P(rod((BULB[0], BULB[1], 2.0), (BULB[0], BULB[1], BULB[2] + 0.05), 0.01, 3), 'plain', 0x14161c), 'bulb')
part(P(ball(0.07, BULB, scale=(1, 1, 1.25), sub=1), 'glow8', 0xffd9a0), 'bulb')
tree = slab([(-0.09, 0), (0.09, 0), (0.03, 0.07), (0.07, 0.07), (0.02, 0.14), (0.05, 0.14), (0, 0.22), (-0.05, 0.14), (-0.02, 0.14), (-0.07, 0.07), (-0.03, 0.07)], 0.015, bevel=0)
tree.location = (BULB[0] + 0.12, BULB[1], BULB[2] - 0.2)
part(P(apply(tree), 'self', 0x35c070), 'bulb')
part(P(rod((BULB[0] + 0.12, BULB[1], BULB[2] + 0.02), (BULB[0] + 0.01, BULB[1], BULB[2] + 0.2), 0.006, 3), 'plain', 0x14161c), 'bulb')

# open briefcase on the sill, full of money
bxx, byy = -0.46, -1.86
case = [P(bx(0.6, 0.42, 0.11, bxx, byy, FLOOR + 0.02, bevel=0.025), 'self', 0x3a2c28)]
lid = bx(0.6, 0.06, 0.42, bxx, byy + 0.24, FLOOR + 0.1, bevel=0.025)
lid.rotation_euler.x = -0.2
case.append(P(lid, 'self', 0x3a2c28))
for i in range(3):
    case.append(P(bx(0.16, 0.32, 0.05, bxx + (i - 1) * 0.18, byy, FLOOR + 0.11, bevel=0.01), 'self', CASH))
    case.append(P(bx(0.165, 0.08, 0.054, bxx + (i - 1) * 0.18, byy, FLOOR + 0.11, bevel=0), 'self', CASH_B))
part(case)
# bricks of notes stacked behind it, and what has been bought so far
for i in range(6):
    lx = -0.66 + (i % 2) * 0.25 + (0.1 if i > 3 else 0)
    lz = FLOOR + 0.02 + (i // 2) * 0.09
    b = bx(0.21, 0.38, 0.085, lx, -1.27, lz, bevel=0.012)
    b.rotation_euler.z = i * 0.13 - 0.2
    part(P(b, 'self', CASH))
    w = bx(0.215, 0.09, 0.09, lx, -1.27, lz, bevel=0)
    w.rotation_euler.z = i * 0.13 - 0.2
    part(P(w, 'self', CASH_B))
begin()
gift(0.56, 0.46, 0.56, -0.42, -0.2, FLOOR + 0.02, 12, 0xe0283e, 0xf2c84a)
gift(0.5, 0.4, 0.5, 0.42, 0.0, FLOOR + 0.02, -17, 0x3a66d8, 0xfff0d0)
gift(0.4, 0.34, 0.4, -0.36, -0.18, FLOOR + 0.48, 40, 0x35b070, 0xf2c84a)
gift(0.44, 0.38, 0.44, 0.1, 0.5, FLOOR + 0.02, 30, 0xff8a2a, 0xfff0d0)
for o in cur.parts:
    o.data.materials.clear()
    o.data.materials.append(M('self'))
part(list(cur.parts))

# ------------------------------------------------------------------ rear doors, modelled open

for name, s, ang in (('doorL', 1, OPEN_L), ('doorR', -1, OPEN_R)):
    w, h = 0.85, 2.0 - FLOOR - 0.06
    cx = s * (0.87 - w / 2 - 0.005)
    d = [P(bx(w, 0.07, h, cx, RY, FLOOR + 0.03, bevel=0.025), 'plain', mixc(BODY_LO, BODY, 0.6))]
    inner = bx(w - 0.12, 0.02, h - 0.12, cx, RY + 0.04, FLOOR + 0.09, bevel=0)
    paint(inner, M('glow1'), 0xff3a1c)
    shade(inner, lambda co, no, col: tuple(c * (0.22 + 0.5 * math.exp(-((co.z - 1.5) / 0.6) ** 2)) for c in lin(0xe04030)))
    d.append(inner)
    d.append(P(bx(w - 0.2, 0.04, 0.06, cx, RY + 0.055, 1.34, bevel=0), 'self', 0x8a2a20))
    d.append(P(bx(w - 0.28, 0.03, 0.42, cx, RY - 0.04, 1.42, bevel=0.012), 'plain', GLASS, top=0x5a74ac, bottom=0x232c4a))
    for zz in (0.86, 1.74):
        d.append(P(bx(0.07, 0.07, 0.14, s * 0.875, RY - 0.035, zz, bevel=0.015), 'metal', 0x8d93a0, 1))
    if s > 0:
        d.append(P(rod((0.07, RY - 0.05, FLOOR + 0.12), (0.07, RY - 0.05, 1.9), 0.018, 5), 'metal', CHROME, 1))
        d.append(P(bx(0.18, 0.05, 0.06, 0.14, RY - 0.05, 1.14, bevel=0.015), 'metal', CHROME, 1))
        # CASH ONLY on a bit of cardboard taped inside
        card = [P(bx(0.6, 0.02, 0.4, 0, 0, -0.2, bevel=0), 'self', 0xe0c08e)]
        for txt, zz, col, sz in (('CASH', 0.085, 0x23242c, 0.14), ('ONLY', -0.09, 0xc81e2c, 0.14)):
            t = letters(txt, sz, 0.02, col, 'self', res=1)
            t.location = (0, -0.012, zz)
            card.append(t)
        for o in card:
            o.rotation_euler.y = 0.07
        place(card, 0.44, RY + 0.06, 1.12, 180)
        d += card
    else:
        patch = bx(0.36, 0.02, 0.32, -0.5, RY - 0.04, 0.8, bevel=0)
        patch.rotation_euler.y = 0.1
        d.append(P(patch, 'plain', PRIMER))
    m = Matrix.Translation((s * 0.87, RY, 0)) @ Matrix.Rotation(ang, 4, 'Z') @ Matrix.Translation((-s * 0.87, -RY, 0))
    for o in d:
        apply(o)
        o.data.transform(m)
    part(d, name)

# ------------------------------------------------------------------ the roof: rack, the sign, the carpet

for yy in (-1.75, 0.35):
    part(P(rod((-0.95, yy, ROOF + 0.16), (0.95, yy, ROOF + 0.16), 0.032, 5), 'metal', 0x8d93a0, 1))
    for s in (-1, 1):
        part(P(rod((s * 0.9, yy, ROOF - 0.02), (s * 0.9, yy, ROOF + 0.16), 0.028, 4), 'metal', 0x8d93a0, 1))

SW, SH_ = 2.8, 1.42
board = [P(bx(SW, 0.08, SH_, 0, 0, -SH_ / 2, bevel=0.03), 'self', 0x2b2438)]
for sgn in (-1, 1):
    board.append(P(bx(SW + 0.1, 0.12, 0.08, 0, 0, sgn * SH_ / 2 - 0.04, bevel=0.02), 'self', 0x8a2a3a))
    board.append(P(bx(0.08, 0.12, SH_ + 0.1, sgn * SW / 2, 0, -SH_ / 2 - 0.05, bevel=0.02), 'self', 0x8a2a3a))
neon = []
t1 = letters('NO', 0.82, 0.07, 0xff4030, 'glow3', res=1)
t1.location = (0, -0.07, 0.29)
t2 = letters('QUESTIONS', 0.52, 0.07, 0xff4030, 'glow3', res=1)
t2.location = (0, -0.07, -0.37)
neon += [t1, t2]
bulbs = []
nb = 30
for i in range(nb):
    u = i / nb * 4
    side, f = int(u), u - int(u)
    hx, hz = SW / 2 - 0.02, SH_ / 2 - 0.02
    px, pz = ((-hx + f * 2 * hx, -hz), (hx, -hz + f * 2 * hz), (hx - f * 2 * hx, hz), (-hx, hz - f * 2 * hz))[side]
    bulbs.append(ball(0.045, (px, -0.08, pz), sub=1))
bulbs = P(join(bulbs, 'bulbs'), 'bulb', 0xffb060)
back = []
for txt, zz, col in (('NO', 0.3, 0xf4f1ea), ('REFUNDS', -0.26, 0xffc83d)):
    t = letters(txt, 0.42, 0.03, col, 'self', res=1)
    place([t], 0, 0.055, zz, 180)
    back.append(t)
for sgn in (-1, 1):  # the planks it is nailed to
    back.append(P(bx(0.16, 0.05, SH_ - 0.1, sgn * 1.15, 0.06, -SH_ / 2 + 0.05, bevel=0), 'self', 0x8a5a38))
board += back
sign_all = board + neon + [bulbs]
SIGN_Y, SIGN_Z, SIGN_RX = -1.5, ROOF + 0.96, 26
for o in sign_all:
    o.rotation_euler.y = math.radians(-4)   # hung by somebody in a hurry
tilt(sign_all, rx=-SIGN_RX)
place(sign_all, 0.05, SIGN_Y, SIGN_Z)
part(board)
part(bulbs)
for s in (-1, 1):  # props and the rope that holds it
    part(P(rod((s * 0.8, 0.3, ROOF + 0.16), (s * 0.9, SIGN_Y + 0.28, SIGN_Z + 0.5), 0.03, 4), 'plank', 0x8a5a38, 1))
    part(P(rod((s * 0.95, -1.75, ROOF + 0.16), (s * 1.0, SIGN_Y - 0.2, SIGN_Z - 0.42), 0.03, 4), 'plank', 0x8a5a38, 1))
snow_on.append(board[1 + 0])

# rolled carpet with somebody's shoes sticking out of the end
roll = lathe([(0.001, -1.2), (0.2, -1.18), (0.225, -0.9), (0.21, 0), (0.225, 0.9), (0.2, 1.18), (0.001, 1.2)], 9, (0, 0, 0), (math.pi / 2, 0, 0), angle=180)
rough_up(roll, 0.03, 2.0, 3, 2)
roll.location = (-0.42, -0.55 + 0.9, ROOF + 0.36)
part(P(apply(roll), 'self', 0x6f8468, top=0x8aa080, bottom=0x4f6050))
snow_on.append(roll)
for yy in (-0.35, 1.0):
    part(P(torus(0.235, 0.022, (-0.42, yy, ROOF + 0.36), (math.pi / 2, 0, 0), 9, 4), 'self', 0xd9bf88))
for i, dx in enumerate((-0.09, 0.08)):
    shoe = tube([(-0.42 + dx, 1.5, ROOF + 0.33), (-0.42 + dx, 1.72, ROOF + 0.34), (-0.42 + dx, 1.86, ROOF + 0.42), (-0.42 + dx, 1.84, ROOF + 0.55), (-0.42 + dx, 1.76, ROOF + 0.56)], lambda u: 0.075 * (1 - u * 0.8), seg=6, steps=8)
    part(P(shoe, 'self', 0x2f9e5c))
    part(P(ball(0.04, (-0.42 + dx, 1.75, ROOF + 0.555), sub=1), 'self', 0xffc83d))
    part(P(cy(0.062, 0.1, -0.42 + dx, 1.47, ROOF + 0.3, seg=6, rot=(math.pi / 2, 0, 0)), 'self', 0xf4f1ea if i else 0xe0283e))

# ------------------------------------------------------------------ the man

FIG, CH, HD = 'fig', 'fChest', 'fHead'


def lean(co):
    front = max(0, -co.y) / (math.hypot(co.x, co.y) or 1)
    y = co.y - 0.17 * front * front * math.exp(-((co.z - 0.24) / 0.17) ** 2)
    return Vector((FX + co.x, FY + y * 0.9 - co.z * 0.13, FLOOR + co.z))


def body_w(co):
    w = ramp(co.z, 0.92, 1.16)
    return {FIG: 1 - w, CH: w}


coat = lathe([(0.3, 0.0), (0.46, 0.015), (0.48, 0.08), (0.43, 0.22), (0.33, 0.38), (0.31, 0.48), (0.36, 0.62), (0.35, 0.73), (0.2, 0.81), (0.06, 0.84)], 12, angle=180, smooth_profile=14)
warp(coat, lean)
part(P(coat, 'self', COAT, top=0xdcc088, bottom=0x8a6c3a), body_w)
belt = torus(0.325, 0.045, (0, 0, 0.43), seg=12, ring=4)
warp(belt, lambda co: lean(Vector((co.x, co.y * 1.0, co.z))))
part(P(belt, 'self', COAT_D), body_w)
for s in (-1, 1):  # boots under the hem
    part(P(ball(1, (FX + s * 0.2, FY - 0.52, FLOOR + 0.055), scale=(0.1, 0.17, 0.07), sub=1), 'self', GLOVE), FIG)
chest = []
c = bx(0.22, 0.03, 0.32, 0, -0.335, 0.47, bevel=0)
chest.append(P(c, 'self', 0x30333f))
c = bx(0.065, 0.03, 0.28, 0, -0.35, 0.48, bevel=0)
chest.append(P(c, 'self', 0xd0182c))
for s in (-1, 1):
    l = bx(0.14, 0.035, 0.38, s * 0.125, -0.34, 0.46, bevel=0)
    l.rotation_euler.y = s * -0.3
    chest.append(P(l, 'self', COAT_D))
    e = bx(0.2, 0.1, 0.035, s * 0.27, -0.02, 0.795, bevel=0)
    e.rotation_euler.y = s * 0.25
    chest.append(P(e, 'self', COAT_D))
collar = lathe([(0.17, 0.76), (0.24, 0.88), (0.3, 1.03)], 10, angle=180)
chest.append(P(collar, 'self', COAT_D))
for o in chest:
    warp(apply(o), lean)
part(chest, CH)

hx, hy, hz = FX, FY - 0.25, 1.62
head = [P(ball(0.2, (hx, hy, hz), scale=(1, 1, 1.04), sub=2), 'self', SKIN, top=SKIN, bottom=0xb07a5e)]
head.append(P(ball(0.075, (hx, hy - 0.2, hz - 0.012), scale=(0.9, 1.15, 1), sub=1), 'self', 0xd08a6c))
for s in (-1, 1):
    head.append(P(ball(1, (hx + s * 0.092, hy - 0.165, hz + 0.045), scale=(0.1, 0.045, 0.068), sub=1), 'plain', 0x14161c))
head.append(P(bx(0.4, 0.03, 0.035, hx, hy - 0.165, hz + 0.035, bevel=0), 'plain', 0x14161c))
head.append(P(bx(0.11, 0.02, 0.02, hx + 0.01, hy - 0.17, hz - 0.115, bevel=0), 'self', 0x6a3226))
head.append(P(rod((hx - 0.05, hy - 0.17, hz - 0.1), (hx - 0.1, hy - 0.3, hz - 0.115), 0.014, 4), 'self', 0xf4f0e4))
head.append(P(ball(0.022, (hx - 0.103, hy - 0.31, hz - 0.117), sub=1), 'glow8', 0xff6a1a))
# chin up: the game looks down on him, and a face nobody sees is a waste of a moustache
for o in head:
    apply(o)
    o.data.transform(Matrix.Translation((hx, hy, hz)) @ Matrix.Rotation(-0.42, 4, 'X') @ Matrix.Translation((-hx, -hy, -hz)))
# fedora: wide brim pushed back, pinched crown, a red band
brim = lathe([(0.03, 0.0), (0.36, -0.025), (0.42, 0.015), (0.38, 0.04), (0.21, 0.035)], 12, angle=180)
crown = lathe([(0.21, 0.03), (0.215, 0.13), (0.2, 0.23), (0.14, 0.27), (0.001, 0.22)], 12, angle=180)
warp(crown, lambda co: Vector((co.x * (1 - 0.32 * ramp(co.z, 0.1, 0.26) * ramp(-co.y, -0.05, 0.2)), co.y, co.z)))
band = lathe([(0.218, 0.04), (0.222, 0.1)], 12, angle=180)
hat = [P(brim, 'self', HAT), P(crown, 'self', HAT, top=0x6e5440, bottom=HAT), P(band, 'self', 0xd0182c)]
for o in hat:
    o.rotation_euler = (-0.5, 0.1, 0)
    o.location = (hx, hy + 0.075, hz + 0.1)
head += hat
part(head, HD)

for S, s in (('L', 1), ('R', -1)):
    sh_, el, wr = (FX + s * 0.3, FY - 0.13, 1.36), (FX + s * 0.36, FY - 0.16, 1.1), (FX + s * 0.37, FY - 0.2, 0.86)
    part(P(tube([sh_, el], lambda u: 0.105 - 0.025 * u, seg=7, steps=3), 'self', COAT), 'fArm' + S)
    part(P(ball(0.105, sh_, sub=1), 'self', COAT), 'fArm' + S)
    part(P(tube([el, wr], lambda u: 0.082 - 0.008 * u, seg=7, steps=3), 'self', COAT), 'fFore' + S)
    part(P(ball(0.084, el, sub=1), 'self', COAT), 'fFore' + S)
    part(P(cy(0.085, 0.06, wr[0], wr[1], wr[2] - 0.01, seg=7), 'self', COAT_D), 'fFore' + S)
    part(P(ball(0.09, (wr[0], wr[1] - 0.01, wr[2] - 0.07), scale=(0.9, 1, 1.15), sub=1), 'self', GLOVE), 'fFore' + S)
    if s > 0:  # notes hang below the fist here; with the forearm raised they fan out above it
        for i in range(4):
            n = bx(0.135, 0.014, 0.29, 0, 0, -0.29, bevel=0)
            n.rotation_euler.y = (i - 1.5) * 0.27
            n.location = (wr[0], wr[1] - 0.02 - i * 0.01, wr[2] - 0.1)
            part(P(n, 'self', CASH if i % 2 else 0x3fbe66), 'fFore' + S)
            b = bx(0.14, 0.016, 0.05, 0, 0, -0.2, bevel=0)
            b.rotation_euler.y = (i - 1.5) * 0.27
            b.location = (wr[0], wr[1] - 0.021 - i * 0.01, wr[2] - 0.1)
            part(P(b, 'self', CASH_B), 'fFore' + S)

# ------------------------------------------------------------------ snow, occlusion, skeleton

white = snow(snow_on, thick=0.09, voxel=0.05, slope=0.82, relax=5, tris=900, lump=0.02, seed=2, clear=0.5)
skin(white, 'body')
ground = [mound(0.3, 0.16, 1.06, WY[0] - 0.36, 0, 1, 1.2, 6, 7), mound(0.32, 0.15, -1.06, WY[0] + 0.32, 0, 1, 1.3, 7, 7), mound(0.26, 0.12, 1.0, WY[1] + 0.3, 0, 1, 1.2, 8, 7), mound(0.3, 0.1, 1.75, -1.6, 0, 1, 1, 9, 7)]
for g in ground:
    skin(g, 'root')

glow = [o for o in parts if is_glow(o)]
solid = join([o for o in parts if not is_glow(o)], 'van')
bake([solid, white], distance=0.9, strength=0.75)
van = join([solid, white, *ground, *glow], 'van')
neon_ob = join(neon, 'neon')
skin(neon_ob, 'body')

rig = armature([
    ('root', None, (0, 0, 0)), ('body', 'root', (0, 0, 0.5)),
    ('doorL', 'body', (0.87, RY, 1.3)), ('doorR', 'body', (-0.87, RY, 1.3)),
    ('bulb', 'body', (BULB[0], BULB[1], 2.03)),
    ('fig', 'body', (FX, FY, FLOOR)), ('fChest', 'fig', (FX, FY - 0.04, 1.02)), ('fHead', 'fChest', (FX, FY - 0.17, 1.44)),
    ('fArmL', 'fChest', (FX + 0.3, FY - 0.13, 1.36)), ('fForeL', 'fArmL', (FX + 0.36, FY - 0.16, 1.1)),
    ('fArmR', 'fChest', (FX - 0.3, FY - 0.13, 1.36)), ('fForeR', 'fArmR', (FX - 0.36, FY - 0.16, 1.1)),
], 'van_rig')
attach(van, rig)
attach(neon_ob, rig)
print(f'NOTE van: {tri_count(van) + tri_count(neon_ob)} tris, {len(van.data.materials) + 1} draws')
preview('bld_van', [van, neon_ob], views=((-25, 20), (35, 38), (160, 16), (0, 50)), res=640)
export('bld_van', [rig])
