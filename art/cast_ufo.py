"""
The Greys' saucer, about 7.2 m across. Origin at its centre, front toward -Y.

Nodes:  hull   everything that does not move (T_metal, T_plain, T_glow3)
        bulbs  the 24 rim lights (the game gives them the chasing-comet shader)
        dome   the glass (material "glass": the game swaps in its own)
The pilot's head comes from cast_alien.glb (node pilot_head); his shoulders are part of the hull.
"""
import math
import random

from kit import *

reset()
rng = random.Random(7)
TAU = math.tau

STEEL = 0xcdd6e2
STEEL_D = 0x8e9bb4
BELLY = 0x76829e
TEAL = 0x27b3a4
CHROME = 0xf2f5fa
DARK = 0x2b3140
ACID = 0x7dff5a
HAZ_Y = 0xf5c518
HAZ_K = 0x2a2c33
GREY = 0x8fa594

FONT = 'C:/Windows/Fonts/impact.ttf'
if not os.path.exists(FONT):
    FONT = None


def spin(ob, a):
    """Turn an object placed at the front (-Y) round the craft's axis."""
    apply(ob)
    ob.data.transform(Matrix.Rotation(a, 4, 'Z'))
    return ob


def ringed(make, n, a0=0.0):
    return [spin(make(i), a0 + i / n * TAU) for i in range(n)]


def glow(ob, color, k=1.0):
    c = lin(color)
    return paint(ob, mat('T_glow3'), (c[0] * k, c[1] * k, c[2] * k))


# ------------------------------------------------------------------ hull
PROFILE = [
    (0.0, -0.52), (0.42, -0.58), (0.60, -0.84), (0.68, -0.92), (0.93, -0.93), (1.04, -0.88), (1.10, -0.72), (1.22, -0.62),
    (2.04, -0.475), (2.12, -0.455), (2.20, -0.41), (3.05, -0.205), (3.36, -0.115), (3.44, -0.09), (3.50, -0.05),
    (3.585, -0.025), (3.61, 0.02), (3.575, 0.062), (3.46, 0.095), (3.40, 0.10), (3.30, 0.125),
    (2.12, 0.42), (2.07, 0.455), (2.03, 0.50), (1.97, 0.525), (1.72, 0.625), (1.64, 0.685), (1.60, 0.72), (1.50, 0.72), (1.50, 0.70), (0.0, 0.70),
]
SEG = 60
hull = lathe(PROFILE, SEG, name='hull', angle=32)


def deck_z(r):
    return 0.125 + (3.30 - r) * 0.25


def belly_z(r):
    return -0.205 - (3.05 - r) * (0.205 / 0.85) if r < 3.05 else -0.205 + (r - 3.05) * 0.29


# dents: the saucer has been driven hard
DENTS = [((2.9, 0.4), 0.42, 0.10, 1), ((2.5, 2.3), 0.5, 0.12, 1), ((3.2, 4.1), 0.3, 0.07, 1), ((2.7, 5.3), 0.6, 0.11, -1), ((2.4, 1.2), 0.5, 0.1, -1), ((3.0, 3.0), 0.4, 0.09, -1)]


def dent(co):
    r = math.hypot(co.x, co.y)
    a = math.atan2(co.x, -co.y)
    out = None
    for (dr, da), rad, depth, side in DENTS:
        if (co.z > 0) != (side > 0):
            continue
        d = math.hypot(r - dr, ((a - da + math.pi) % TAU - math.pi) * dr)
        if d < rad * 2:
            k = math.exp(-(d / rad) ** 2 * 2.5)
            co.z -= side * depth * k
            out = co
    return out


warp(hull, dent)
uv_box(hull, 2.0)
paint(hull, tile('metal'), STEEL)
hull.data.materials.append(tile('plain'))

SCORCH = [((2.75, 3.6), 0.75), ((3.1, 0.9), 0.5), ((2.6, 5.0), 0.6)]


def paint_hull(ob):
    """Enamel (T_plain) or bare metal per face, then burns and streaks per corner."""
    me = ob.data
    lay = me.color_attributes['Col'].data
    for p in me.polygons:
        c = p.center
        r = math.hypot(c.x, c.y)
        a = math.atan2(c.x, -c.y) % TAU
        top = c.z > 0.03 or (c.z > -0.03 and p.normal.z > 0)
        enamel = False
        if r < 0.62 and c.z < -0.4:
            col, enamel = lin(0x1a2420), True                    # the emitter's throat
        elif r > 3.43:
            col = lin(CHROME)                                     # bumper
        elif top:
            if 2.28 < r < 3.06:                                   # enamel band, chipped at the edges
                chip = noise.fractal(Vector((c.x * 2.6, c.y * 2.6, 5.0)), 0.9, 2.0, 3)
                edge = min(r - 2.28, 3.06 - r)
                if chip > 0.3 + edge * 1.6:
                    col = lin(STEEL_D)
                else:
                    col, enamel = lin(TEAL), True
            elif r < 1.52:
                col, enamel = lin(DARK), True
            else:
                col = lin(STEEL)
            if not enamel:
                col = tuple(x * (0.9 if int(a / (TAU / 12)) % 2 else 1.0) for x in col)
        else:
            if 1.26 < r < 2.02:                                   # hazard ring round the emitter
                col, enamel = (lin(HAZ_Y) if int((a + 0.02) / (TAU / 32)) % 2 else lin(HAZ_K)), True
            elif r <= 1.26:
                col = lin(STEEL_D)
            elif 2.2 < r < 3.3:                                   # painted belly panels: they catch what light there is
                col, enamel = tuple(x * (0.8 if int((a + 0.13) / (TAU / 8)) % 2 else 1.0) for x in lin(0x6f7fa6)), True
            else:
                col = lin(BELLY)
        p.material_index = 1 if enamel else 0
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            vr = math.hypot(co.x, co.y)
            va = math.atan2(co.x, -co.y) % TAU
            k = 0.0
            if top:
                for (sr, sa), rad in SCORCH:
                    d = math.hypot(vr - sr, ((va - sa + math.pi) % TAU - math.pi) * sr)
                    q = max(0.0, 1 - d / rad)
                    k = max(k, q * q * (0.9 + 0.6 * noise.noise(Vector((co.x * 4, co.y * 4, 1.0)))) * 1.5)
            elif vr > 2.1:                                        # re-entry streaks under the rim
                k = max(0.0, noise.noise(Vector((va * 9.0, 2.0, 0.0))) - 0.1) * ramp(vr, 2.2, 3.3) * 1.3
            k = min(1.0, max(0.0, k))
            lay[li].color = (col[0] * (1 - 0.82 * k), col[1] * (1 - 0.85 * k), col[2] * (1 - 0.85 * k), 1)


paint_hull(hull)
parts = [hull]
glows = []


def metal(ob, color, m=2.0):
    return paint(uv_box(ob, m), tile('metal'), color)


def plain(ob, color):
    return paint(ob, tile('plain'), color)


# seams and trim rings
parts.append(metal(torus(3.07, 0.022, (0, 0, deck_z(3.07) + 0.004), seg=48, ring=3), STEEL_D))
parts.append(metal(torus(2.27, 0.022, (0, 0, deck_z(2.27) + 0.004), seg=48, ring=3), STEEL_D))
parts.append(metal(torus(2.08, 0.05, (0, 0, 0.45), seg=48, ring=4), CHROME))
parts.append(metal(torus(2.16, 0.035, (0, 0, -0.44), seg=48, ring=3), STEEL_D))
parts.append(metal(torus(1.24, 0.03, (0, 0, -0.615), seg=32, ring=4), CHROME))

# deck ribs with a rivet at each end
SL = math.atan(0.25)


def rib(i):
    return metal(box(0.11, 0.74, 0.07, (0, -2.67, deck_z(2.67) + 0.012), (SL, 0, 0), bevel=0.02, seg=1), CHROME)


parts += ringed(rib, 12)


def rivet(r, z, s=0.05):
    return lambda i: metal(uvball(s, (0, -r, z), (1, 1, 0.6), u=5, v=3), CHROME)


parts += ringed(rivet(3.2, deck_z(3.2) + 0.008, 0.06), 12, TAU / 24)
parts += ringed(rivet(2.17, deck_z(2.17) + 0.008), 12, TAU / 24)
parts += ringed(rivet(1.84, 0.59, 0.04), 12)
parts += ringed(rivet(2.75, belly_z(2.75) - 0.008, 0.06), 12, 0.1)

# a patch somebody riveted on, an access hatch
patch = metal(box(0.62, 0.5, 0.03, (0, -2.66, deck_z(2.66) + 0.016), (SL, 0, 0.2), bevel=0.012, seg=1), 0xb0683a)
parts.append(spin(patch, 2.25))
for dx, dy in ((-0.25, -0.19), (0.25, -0.19), (-0.25, 0.19), (0.25, 0.19)):
    b = metal(uvball(0.032, (dx, -2.66 + dy, deck_z(2.66 - dy) + 0.034), (1, 1, 0.6), u=6, v=4), STEEL)
    parts.append(spin(b, 2.25 + 0.2 * 0))
hatch = metal(box(0.7, 0.55, 0.035, (0, -2.66, deck_z(2.66) + 0.014), (SL, 0, 0), bevel=0.02, seg=2), STEEL)
parts.append(spin(hatch, -1.3))
parts.append(spin(metal(tube([(-0.18, -2.5, deck_z(2.5) + 0.03), (-0.18, -2.5, deck_z(2.5) + 0.1), (0.18, -2.5, deck_z(2.5) + 0.1), (0.18, -2.5, deck_z(2.5) + 0.03)], 0.02, seg=6, steps=8), CHROME), -1.3))

# bent aerial with a lamp on the end, bolted to the deck
aer = [(0, -1.86, 0.57), (0, -1.9, 0.95), (0.04, -1.98, 1.3), (0.2, -2.1, 1.62), (0.32, -2.12, 1.86)]
parts.append(spin(metal(tube(aer, lambda u: 0.03 - 0.014 * u, seg=6, steps=10), STEEL_D), 0.95))
parts.append(spin(metal(cyl(0.085, 0.09, (0, -1.86, 0.6), seg=10, r2=0.05), STEEL_D), 0.95))
glows.append(spin(glow(uvball(0.075, aer[-1], u=8, v=6), 0xff3030), 0.95))

# rim: a socket for every bulb
N = 24


def socket(i):
    return metal(lathe([(0.185, -0.03), (0.215, 0.03), (0.165, 0.04)], 12, (0, -3.56, 0.02), (math.pi / 2, 0, 0)), STEEL_D)


parts += ringed(socket, N)
bulbs = smooth(join(ringed(lambda i: uvball(0.155, (0, -3.61, 0.02), (1, 0.85, 1), u=8, v=6), N), 'bulbs'), 180)
paint(bulbs, mat('rimlight', ACID, 0.3, emit=2.0), ACID)

# under-rim seam of light, glowing collar where the dome sits
glows.append(glow(torus(3.42, 0.03, (0, 0, -0.105), seg=48, ring=3), ACID, 0.75))
glows.append(glow(torus(1.55, 0.06, (0, 0, 0.735), seg=40, ring=4), ACID, 0.85))

# belly: three thruster pods with glowing lenses
for i in range(3):
    a = i / 3 * TAU + math.pi / 3
    pod = metal(uvball(0.6, (0, -2.0, -0.42), (1, 1, 0.72), u=14, v=8), STEEL_D)
    lip = metal(torus(0.37, 0.06, (0, -2.0, -0.83), seg=14, ring=4), CHROME)
    lens = glow(uvball(0.34, (0, -2.0, -0.8), (1, 1, 0.42), u=10, v=5), ACID, 0.9)
    fin = metal(box(0.08, 0.9, 0.3, (0, -2.5, -0.42), (-0.24, 0, 0), bevel=0.03, seg=1), STEEL)
    parts += [spin(pod, a), spin(lip, a), spin(fin, a)]
    glows.append(spin(lens, a))

# tractor emitter: bright ring in the throat, a core, three prongs
glows.append(glow(torus(0.78, 0.085, (0, 0, -0.935), seg=28, ring=5), ACID, 1.1))
glows.append(glow(uvball(0.2, (0, 0, -0.64), u=10, v=6), 0xd8ffcc, 1.0))
parts += ringed(lambda i: metal(box(0.07, 0.34, 0.12, (0, -0.42, -0.74), (0.5, 0, 0), bevel=0.02, seg=1), CHROME), 3, 0.5)


# ------------------------------------------------------------------ lettering
def lettering(s, size, mid_r, mid_z, slope, angle, color, top_side, lift=0.012, spacing=1.0):
    """Stencil lettering laid on the hull's cone. top_side: True on the deck (tops toward the dome), False under the belly (tops toward the rim)."""
    t = text(s, size, 0.02, (0, 0, 0), (0, 0, 0), bevel=0, font=FONT, res=1)
    t = apply(t)
    bm = bmesh.new()
    bm.from_mesh(t.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < 0.5], context='FACES')
    bmesh.ops.dissolve_limit(bm, angle_limit=0.02, verts=bm.verts, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(t.data)
    bm.free()

    def f(co):
        return on_cone(co.x * spacing, co.y, lift, mid_r, mid_z, slope, angle, top_side)
    warp(t, f)
    smooth(t, 20)
    print('NOTE lettering', s, tri_count(t))
    return plain(t, color)


def on_cone(x, y, h, mid_r, mid_z, slope, angle, top_side):
    cs, sn = math.cos(slope), math.sin(slope)
    if top_side:      # y runs up the slope toward the centre, normal up and outward
        rho = mid_r - y * cs + h * sn
        z = mid_z + y * sn + h * cs
    else:             # belly: y runs outward (and up), normal down and outward
        rho = mid_r + y * cs + h * sn
        z = mid_z + y * sn - h * cs
    phi = x / mid_r + angle
    return Vector((-rho * math.sin(phi), rho * math.cos(phi), z))


def plate(w, hgt, mid_r, mid_z, slope, angle, color, top_side, lift=0.006, nx=10):
    vs, fs = [], []
    for j in range(2):
        for i in range(nx + 1):
            vs.append(on_cone((i / nx - 0.5) * w, (j - 0.5) * hgt, lift, mid_r, mid_z, slope, angle, top_side))
    for i in range(nx):
        fs.append((i, i + 1, nx + 2 + i, nx + 1 + i))
    p = raw(vs, fs, 'plate', angle=180)
    zc = sum(f.normal.z for f in p.data.polygons)
    if (zc > 0) != top_side:
        p.data.flip_normals()
    return plain(p, color)


# bumper sticker on the rear deck
STICK = math.radians(15)
parts.append(plate(1.12, 0.6, 2.66, deck_z(2.66), SL, STICK, 0xf6f2e6, True, nx=8))
parts.append(lettering('HONK IF\nABDUCTED', 0.235, 2.66, deck_z(2.66), SL, STICK, 0xc81e3c, True, lift=0.016))
# stencilled under the belly, for the people looking up
BSL = math.atan(0.205 / 0.85)
# (between two pods, in paint that glows a little, so it reads against a night sky)
glows.append(glow(lettering('NOT A WEATHER BALLOON', 0.52, 2.74, belly_z(2.74), BSL, math.radians(60), 0xf6f2e6, False, lift=0.014, spacing=1.1), 0xf6f2e6, 0.13))

# ------------------------------------------------------------------ cockpit
parts.append(plain(cyl(1.49, 0.03, (0, 0, 0.715), seg=32, bevel=0), 0x2d3446))
# seat
parts.append(plain(box(0.84, 0.2, 0.95, (0, 0.44, 1.12), (0.12, 0, 0), bevel=0.08, seg=1), 0x8a2f4a))
parts.append(plain(box(0.8, 0.7, 0.18, (0, 0.12, 0.8), bevel=0.07, seg=1), 0x8a2f4a))
# console: a curved desk in front of him, with buttons
desk = lathe([(0.62, 0.71), (0.66, 0.9), (0.74, 0.985), (0.98, 0.94), (1.12, 0.71)], 28, name='desk', angle=50)
bm = bmesh.new()
bm.from_mesh(desk.data)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if not (f.calc_center_median().y < -0.38)], context='FACES')
bm.to_mesh(desk.data)
bm.free()
cap(desk)
parts.append(plain(desk, 0x39415a))
BTN = [0xff3d81, 0x3df2ff, ACID, 0xf2b441, 0xff3d81, 0x3df2ff, ACID]
for i, c in enumerate(BTN):
    a = -0.6 + i * 0.2
    glows.append(glow(uvball(0.05, (math.sin(a) * 0.86, -math.cos(a) * 0.86, 0.975), (1, 1, 0.7), u=6, v=4), c, 0.9))
# little screen in the middle of the desk
glows.append(glow(box(0.3, 0.02, 0.16, (0, -0.72, 1.06), (-0.5, 0, 0), bevel=0.006, seg=1), 0x3df2ff, 0.5))
# steering yoke
parts.append(metal(tube([(-0.2, -0.5, 1.0), (-0.22, -0.46, 1.1), (0, -0.44, 1.14), (0.22, -0.46, 1.1), (0.2, -0.5, 1.0)], 0.028, seg=6, steps=10), CHROME))
parts.append(metal(cyl(0.03, 0.3, (0, -0.56, 0.98), (-0.9, 0, 0), seg=6, bevel=0), STEEL_D))
# the pilot's shoulders and arms (his head is its own node, from cast_alien.glb)
body = lathe([(0.0, 0.72), (0.36, 0.74), (0.42, 0.9), (0.34, 1.1), (0.2, 1.24), (0.1, 1.31), (0.0, 1.33)], 16, (0, 0.06, 0), name='pilot', smooth_profile=8, angle=180)
parts.append(plain(body, GREY))
for s in (1, -1):
    arm = tube([(s * 0.3, 0.05, 1.14), (s * 0.4, -0.16, 0.98), (s * 0.27, -0.42, 1.07)], lambda u: 0.07 - 0.02 * u, seg=8, steps=8)
    parts.append(plain(arm, GREY))
    parts.append(plain(uvball(0.085, (s * 0.25, -0.45, 1.09), u=8, v=6), GREY))
parts.append(metal(torus(0.15, 0.045, (0, 0.06, 1.29), seg=14, ring=6), CHROME))
# fuzzy dice hanging from the top of the dome
for dx, dz, rot in ((-0.07, 1.78, 0.4), (0.08, 1.7, 1.1)):
    parts.append(plain(box(0.14, 0.14, 0.14, (dx, -0.5, dz), (0.3, rot, 0.5), bevel=0.03, seg=1), 0xff5fa8))
    parts.append(plain(tube([(0, -0.3, 2.06), (dx * 0.5, -0.42, 1.95), (dx, -0.5, dz + 0.07)], 0.008, seg=4, steps=5), 0xf4f1ea))

# ------------------------------------------------------------------ dome
dome = uvball(1.5, (0, 0, 0.72), (1, 1, 0.94), u=32, v=18, name='dome')
bm = bmesh.new()
bm.from_mesh(dome.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.001], context='VERTS')
bm.to_mesh(dome.data)
bm.free()
smooth(dome, 180)
paint(dome, mat('glass', 0xc4ffe6, 0.05, alpha=0.3, vcol=False), 0xc4ffe6)

# ------------------------------------------------------------------ bake and write
solid = [p for p in parts]
ao(solid, distance=0.7, samples=24, strength=0.75, floor=False)
hull = join(solid + glows, 'hull')
smooth(hull, 32)

preview('cast_ufo', [hull, bulbs, dome], views=((-25, 22), (150, 55), (30, 8), (180, 18)), res=560)
export('cast_ufo', [hull, bulbs, dome])
