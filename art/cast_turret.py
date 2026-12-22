"""
The Humbug's rooftop snow cannon, about 2 m: an oil drum, welded scrap and a stovepipe with icicle fangs.
Origin on the roof, the barrel points to the front (-Y).

Nodes (each with its own pivot at its origin, the game stacks them):
  base   drum, outriggers, sandbags, swivel ring           (sits at 0)
  yoke   turntable, cheeks, control box, aerial and flag    (pivot 0.84 m up: turns left / right)
  gun    barrel, hopper, tank, crank                        (pivot 0.56 m above the yoke's: tilts and recoils)
  lamp   the warning lamp (the game blinks it)
"""
import math
import random

from kit import *

reset()
rng = random.Random(5)
TAU = math.tau

RUSTC = 0xb4572f
RUST_D = 0x7a3d24
IRON = 0x6c7482
STEEL = 0xaab3c2
GREEN = 0x7a9a48
GREEN_D = 0x587236
SNOWC = 0xe9f1fb
FONT = 'C:/Windows/Fonts/impact.ttf'
if not os.path.exists(FONT):
    FONT = None


def plain(ob, color, **kw):
    return paint(ob, tile('plain'), color, **kw)


def metal(ob, color):
    return paint(uv_box(ob, 1.0), tile('metal'), color)


def spin(ob, a):
    apply(ob)
    ob.data.transform(Matrix.Rotation(a, 4, 'Z'))
    return ob


def grime(ob, amount=0.35, scale=5.0, seed=0, rust=None):
    """Blotchy weathering: darker lows, rust blooming through paint."""
    off = Vector((seed * 3.1, seed * 1.7, seed * 5.3))
    rc = lin(rust) if rust is not None else None

    def f(co, no, c):
        n = noise.fractal(co * scale + off, 0.8, 2.0, 3)
        k = 1 - amount * max(0.0, n + 0.15)
        c = (c[0] * k, c[1] * k, c[2] * k)
        if rc and n > 0.22:
            q = min(1.0, (n - 0.22) * 3.5)
            c = tuple(c[i] + (rc[i] - c[i]) * q for i in range(3))
        return c
    return shade(ob, f)


def weld(a, b, r=0.02, color=IRON, n=4):
    """A lumpy bead of weld between two points."""
    a, b = Vector(a), Vector(b)
    pts = [a.lerp(b, i / n) + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * r * 0.25 for i in range(n + 1)]
    return plain(tube(pts, lambda u: r * (0.8 + 0.4 * math.sin(u * 40)), seg=5, steps=n * 2), color)


# ================================================================== base
base = []
drum = lathe([(0, 0.04), (0.43, 0.04), (0.455, 0.07), (0.455, 0.25), (0.48, 0.265), (0.48, 0.295), (0.455, 0.31), (0.455, 0.49), (0.48, 0.505), (0.48, 0.535), (0.455, 0.55),
              (0.455, 0.73), (0.43, 0.76), (0, 0.76)], 20, name='drum', angle=35)


def dent(co):
    a = math.atan2(co.x, -co.y)
    for da, dz, rad, depth in ((0.6, 0.4, 0.2, 0.06), (2.6, 0.62, 0.16, 0.05), (-1.5, 0.2, 0.18, 0.05)):
        d = math.hypot(((a - da + math.pi) % TAU - math.pi) * 0.45, co.z - dz)
        if d < rad * 2 and math.hypot(co.x, co.y) > 0.3:
            k = 1 - depth * math.exp(-(d / rad) ** 2 * 2.5) / 0.455
            co.x *= k
            co.y *= k
    return co


warp(drum, dent)
plain(drum, RUSTC)


def drum_paint(co, no, c):
    a = math.atan2(co.x, -co.y) % TAU
    if 0.31 < co.z < 0.49 and math.hypot(co.x, co.y) > 0.4:
        stripe = int((a + (co.z - 0.31) * 2.2) / (TAU / 16)) % 2
        return lin(0xf2c21c) if stripe else lin(0x2a2c33)
    if abs(co.z - 0.28) < 0.02 or abs(co.z - 0.52) < 0.02:
        return lin(RUST_D)
    return c


shade(drum, drum_paint)
grime(drum, 0.4, 6, 1, RUST_D)
base.append(drum)
for i in range(3):
    a = i / 3 * TAU + 0.5
    leg = plain(tube([(0, -0.4, 0.6), (0, -0.78, 0.36), (0, -1.08, 0.08)], 0.05, seg=6, steps=6), IRON)
    brace = plain(tube([(0, -0.44, 0.2), (0, -0.8, 0.33)], 0.03, seg=5, steps=2), IRON)
    pad = plain(cyl(0.17, 0.06, (0, -1.08, 0.03), seg=10, r2=0.15), RUST_D)
    bag = plain(ball(0.2, (0.02, -1.04, 0.15), (1.15, 0.8, 0.5), (0, 0, 0.4), sub=2), 0xc2a56a)
    bag2 = plain(ball(0.18, (-0.05, -1.1, 0.27), (1.1, 0.75, 0.45), (0, 0.1, -0.5), sub=2), 0xb39760)
    for o in (leg, brace, pad, bag, bag2):
        base.append(spin(o, a))
    for o in (bag, bag2):
        grime(o, 0.25, 9, i)
# swivel ring with gear teeth
base.append(plain(cyl(0.41, 0.1, (0, 0, 0.8), seg=20, r2=0.36), IRON))
for i in range(14):
    base.append(spin(plain(box(0.09, 0.09, 0.07, (0, -0.4, 0.795), bevel=0, seg=1), 0x4a505c), i / 14 * TAU))
# a jerry can and a thermos somebody left behind
base.append(plain(box(0.2, 0.12, 0.3, (0.52, 0.42, 0.15), (0, 0, 0.5), bevel=0.03, seg=2), 0xc0392b))
base.append(plain(cyl(0.035, 0.06, (0.55, 0.44, 0.33), seg=8), 0x2a2c33))
base_snow = snow(base, thick=0.07, voxel=0.045, slope=0.5, relax=4, tris=380, lump=0.015, seed=2, clear=0.5, name='base_snow')

# ================================================================== yoke (built in place, pivot at z 0.84)
YZ = 0.84
yoke = []
yoke.append(plain(cyl(0.36, 0.08, (0, 0, YZ + 0.06), seg=18, r2=0.34), RUST_D))
for s in (1, -1):
    cheek = slab([(-0.2, 0), (0.2, 0), (0.17, 0.5), (0.08, 0.66), (-0.08, 0.66), (-0.17, 0.5)], 0.07, (s * 0.31, 0, YZ + 0.08), (0, 0, math.pi / 2), bevel=0.018, seg=1)
    yoke.append(grime(plain(cheek, IRON), 0.3, 8, 3 + s, RUST_D))
    yoke.append(plain(cyl(0.09, 0.1, (s * 0.34, 0, YZ + 0.56), (0, math.pi / 2, 0), seg=10), STEEL))
    yoke.append(plain(tube([(s * 0.31, 0.3, YZ + 0.1), (s * 0.31, 0.12, YZ + 0.42)], 0.035, seg=5, steps=2), RUSTC))
    yoke.append(weld((s * 0.345, -0.19, YZ + 0.1), (s * 0.345, 0.19, YZ + 0.1), 0.022))
# control box with a lever, humbug green
yoke.append(grime(plain(box(0.28, 0.2, 0.22, (0.2, 0.36, YZ + 0.2), (0, 0, -0.3), bevel=0.03, seg=1), GREEN), 0.3, 9, 7, RUST_D))
yoke.append(plain(cyl(0.06, 0.06, (0.2, 0.36, YZ + 0.34), seg=8, r2=0.05), 0x3a2020))
yoke.append(plain(tube([(0.33, 0.3, YZ + 0.2), (0.4, 0.26, YZ + 0.36)], 0.014, seg=5, steps=2), STEEL))
yoke.append(plain(ball(0.04, (0.4, 0.26, YZ + 0.38), sub=1), 0xd81e3a))
# whip aerial with the flag
yoke.append(plain(tube([(-0.3, 0.3, YZ + 0.1), (-0.3, 0.33, YZ + 0.8), (-0.29, 0.38, YZ + 1.46)], 0.014, seg=5, steps=6), 0x2a2c33))
FLAG = (-0.07, 0.385, YZ + 1.27)
vs, fs = [], []
NX = 8
for j in range(2):
    for i in range(NX + 1):
        u = i / NX
        vs.append((FLAG[0] - 0.22 + u * 0.44, FLAG[1] + 0.03 * math.sin(u * 5.0) * u, FLAG[2] + (j - 0.5) * 0.3 - 0.02 * u * u))
for i in range(NX):
    fs.append((i, i + 1, NX + 2 + i, NX + 1 + i))
flag = raw(vs, fs, 'flag', angle=180)
flag = mod(flag, 'SOLIDIFY', thickness=0.012, offset=0)
yoke.append(plain(flag, 0x2b2f38))


def flag_text(front):
    t = apply(text('BAH!', 0.17, 0.012, (0, 0, 0), (0, 0, 0), bevel=0, font=FONT, res=1))
    bm = bmesh.new()
    bm.from_mesh(t.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < 0.5], context='FACES')
    bmesh.ops.dissolve_limit(bm, angle_limit=0.02, verts=bm.verts, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(t.data)
    bm.free()

    def f(co):
        x = co.x if front else -co.x
        u = (x + 0.22) / 0.44
        y = FLAG[1] + 0.03 * math.sin(u * 5.0) * u + (-0.0085 if front else 0.0085)
        return Vector((FLAG[0] + x, y, FLAG[2] + co.y - 0.02 * u * u))
    warp(t, f)
    if front:
        t.data.flip_normals()
    return plain(smooth(t, 20), 0xff3b46)


yoke += [flag_text(True), flag_text(False)]

# ================================================================== gun (built in place, pivot at z 1.40)
GZ = YZ + 0.56


def along(profile, seg, color=None, name='lathe', smooth_profile=0):
    """A lathe lying along the barrel: profile is [(radius, distance toward the muzzle)]."""
    ob = lathe(profile, seg, (0, 0, GZ), (math.pi / 2, 0, 0), name=name, angle=35, smooth_profile=smooth_profile)
    return apply(ob)


def hoop(s, R, r=0.03, color=STEEL):
    return metal(apply(torus(R, r, (0, -s, GZ), (math.pi / 2, 0, 0), seg=14, ring=3)), color)


gun = []
breech = plain(along([(0, -0.57), (0.16, -0.55), (0.235, -0.45), (0.245, -0.3), (0.245, 0.18), (0.21, 0.22)], 14), RUSTC)
gun.append(grime(breech, 0.4, 7, 11, RUST_D))
pipe = plain(along([(0.2, 0.2), (0.195, 0.75), (0.19, 1.3), (0.2, 1.32)], 14), GREEN)
gun.append(grime(pipe, 0.35, 8, 12, RUST_D))
bell = plain(along([(0.195, 1.3), (0.225, 1.4), (0.3, 1.53), (0.33, 1.565), (0.335, 1.585), (0.31, 1.59), (0.27, 1.54), (0.2, 1.42)], 16), RUST_D)
gun.append(grime(bell, 0.3, 9, 13))
throat = paint(along([(0.275, 1.545), (0.2, 1.43), (0.1, 1.36), (0.0, 1.35)], 16), mat('T_glow3'), tuple(x * 0.32 for x in lin(0x6fc4ff)))
gun += [hoop(-0.32, 0.25), hoop(0.2, 0.235), hoop(0.76, 0.2, 0.028, RUST_D), hoop(1.3, 0.205)]
# welded patches with rivets
for s_, ang, w, col in ((1.0, 0.6, 0.24, STEEL), (-0.05, -0.9, 0.2, RUST_D), (0.5, 2.4, 0.2, 0x8a6a3a)):
    R = 0.2 if s_ > 0.2 else 0.25
    p = box(w, w * 0.9, 0.02, (0, 0, R + 0.004), bevel=0.006, seg=1)
    warp(p, lambda co: Vector((math.sin(co.x / R) * co.z, co.y, math.cos(co.x / R) * co.z)))
    apply(p)
    p.data.transform(Matrix.Translation((0, -s_, GZ)) @ Matrix.Rotation(ang, 4, 'Y'))
    gun.append(plain(p, col) if col != STEEL else metal(p, col))
    for dx in (-1, 1):
        for dy in (-1, 1):
            b = ball(0.016, (0, 0, 0), sub=1)
            aa = dx * w * 0.4 / R
            b.data.transform(Matrix.Translation((0, -s_, GZ)) @ Matrix.Rotation(ang, 4, 'Y') @ Matrix.Translation((math.sin(aa) * (R + 0.016), dy * w * 0.36, math.cos(aa) * (R + 0.016))))
            gun.append(plain(b, 0x3c4048))
# icicle fangs round the muzzle: longer at the top, a broken row underneath
ice = []
for i in range(11):
    a = (i - 5) / 5 * 1.25 + rng.uniform(-0.05, 0.05)
    L = rng.uniform(0.12, 0.26) * (1 - abs(i - 5) * 0.07)
    x, z = math.sin(a) * 0.318, math.cos(a) * 0.318
    ice.append(lathe([(0.0, -L), (0.012, -L * 0.6), (0.034, 0.0), (0.0, 0.03)], 5, (x, -1.575, GZ + z)))
for i in range(6):
    a = math.pi + (i - 2.5) / 2.5 * 0.9 + rng.uniform(-0.05, 0.05)
    L = rng.uniform(0.05, 0.11)
    x, z = math.sin(a) * 0.318, math.cos(a) * 0.318
    ice.append(lathe([(0.0, L), (0.01, L * 0.5), (0.028, 0.0), (0.0, -0.03)], 5, (x, -1.575, GZ + z)))
ice = paint(join(ice, 'ice'), tile('ice'), 0xcfeaff)
uv_box(ice, 1.0)
# hopper: a funnel heaped with snowballs
hop = lathe([(0.09, 0.0), (0.11, 0.1), (0.3, 0.36), (0.32, 0.39), (0.3, 0.385), (0.1, 0.13), (0.0, 0.13)], 14, (0, -0.05, GZ + 0.19), name='hopper', angle=35)
gun.append(grime(plain(hop, IRON), 0.3, 8, 15, RUST_D))
balls = []
for x, y, z, r in ((0, 0.05, 0.54, 0.15), (0.14, 0.1, 0.52, 0.115), (-0.13, 0.0, 0.52, 0.125), (0.03, -0.1, 0.52, 0.115), (0.0, 0.04, 0.68, 0.115), (-0.07, 0.17, 0.52, 0.095), (0.1, -0.02, 0.63, 0.09)):
    balls.append(ball(r, (x, -y, GZ + z), sub=2))
balls = rough_up(join(balls, 'balls'), 0.012, 9, 3)
paint(balls, tile('snow'), SNOWC)
# red gas tank slung underneath, straps, a gauge that glows, a hose
tank = plain(along([(0, -0.34), (0.08, -0.33), (0.105, -0.27), (0.105, 0.2), (0.08, 0.26), (0, 0.27)], 12), 0xc8362b)
apply(tank)
tank.data.transform(Matrix.Translation((0, 0, -0.31)))
gun.append(grime(tank, 0.25, 10, 17))
for s_ in (-0.2, 0.12):
    gun.append(plain(apply(torus(0.11, 0.016, (0, -s_, GZ - 0.31), (math.pi / 2, 0, 0), seg=12, ring=4)), 0x2b2f36))
    gun.append(plain(box(0.03, 0.03, 0.12, (0, -s_, GZ - 0.2), bevel=0.006, seg=1), 0x2b2f36))
gun.append(metal(cyl(0.062, 0.03, (0.115, -0.3, GZ - 0.26), (0, math.pi / 2, 0), seg=10), 0xd8b04a))
gauge = paint(cyl(0.048, 0.034, (0.118, -0.3, GZ - 0.26), (0, math.pi / 2, 0), seg=10, bevel=0), mat('T_glow3'), tuple(x * 0.4 for x in lin(0xe8f4e0)))
gun.append(plain(tube([(0.0, -0.3, GZ - 0.2), (0.14, -0.4, GZ - 0.12), (0.2, -0.36, GZ + 0.06), (0.14, -0.3, GZ + 0.17)], 0.018, seg=6, steps=10), 0x2a2c33))
# hand crank on his side
gun.append(metal(tube([(-0.24, 0.3, GZ), (-0.4, 0.3, GZ), (-0.4, 0.3, GZ + 0.16), (-0.47, 0.3, GZ + 0.16)], 0.02, seg=6, steps=12), STEEL))
gun.append(plain(cyl(0.036, 0.1, (-0.5, 0.3, GZ + 0.16), (0, math.pi / 2, 0), seg=8), 0x7a5230))
# trunnion pins, ring sight
gun.append(metal(cyl(0.055, 0.62, (0, 0, GZ), (0, math.pi / 2, 0), seg=8), STEEL))
gun.append(plain(apply(torus(0.06, 0.01, (0, -1.12, GZ + 0.3), (math.pi / 2, 0, 0), seg=10, ring=4)), 0x2a2c33))
gun.append(plain(box(0.016, 0.016, 0.08, (0, -1.12, GZ + 0.215), bevel=0, seg=1), 0x2a2c33))
gun_snow = snow(gun, thick=0.05, voxel=0.04, slope=0.6, relax=4, tris=230, lump=0.012, seed=4, clear=0.3, name='gun_snow')

# ================================================================== occlusion, then every node to its own pivot
solid = base + yoke + gun + [ice, balls]
ao(solid + [base_snow, gun_snow], distance=0.5, samples=24, strength=0.8)
base_n = join(base + [base_snow], 'base')
yoke_n = join(yoke, 'yoke')
gun_n = join(gun + [ice, balls, gun_snow, throat, gauge], 'gun')
yoke_n.data.transform(Matrix.Translation((0, 0, -YZ)))
gun_n.data.transform(Matrix.Translation((0, 0, -GZ)))
lamp = paint(ball(0.085, (0, 0, 0), sub=2, name='lamp'), mat('T_glow8'), tuple(x * 0.6 for x in lin(0xff2a2a)))
for o in (base_n, yoke_n, gun_n):
    print('NOTE', o.name, tri_count(o), 'tris', len(o.data.materials), 'materials')

# preview: put them back together
yoke_n.location = (0, 0, YZ)
gun_n.location = (0, 0, GZ)
gun_n.rotation_euler = (-0.35, 0, 0)
lamp.location = (0.2, 0.36, YZ + 0.39)
preview('cast_turret', [base_n, yoke_n, gun_n, lamp], views=((-35, 14), (60, 20), (160, 25), (-15, 55)), res=600)
for o in (yoke_n, gun_n, lamp):
    o.location = (0, 0, 0)
    o.rotation_euler = (0, 0, 0)
export('cast_turret', [base_n, yoke_n, gun_n, lamp])
