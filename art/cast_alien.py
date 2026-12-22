"""
A Grey on foot, 1.2 m: funny and slightly disgusting. Wet skin, veins on a lobed cranium, a proud pot belly
over a bum bag, knock knees, eyes far too big (one bigger than the other), something dripping from the nose.

Nodes:  rig          the skeleton (same joints as before, plus belly / tongue / drip)
        alien        the skinned body, one baked 512 texture set
        alien_glow   gem, buckle, eye glints, the glowing finger (T_glow3)
        pilot_head   the same head, not skinned, origin at the neck: the saucer's pilot
"""
import math
import random

from kit import *
from mathutils.bvhtree import BVHTree

reset()
rng = random.Random(11)

SKIN = 0x9ab59c
SKIN_L = 0xc2d0a4
SKIN_D = 0x6f8a7c
PINK = 0xb58aa6
VEIN = 0x6a5aa8
SLIME = 0xc8f47a
ACID = 0x7dff5a


def G(x, y, z):
    """Game coordinates (y up, front +z) -> Blender."""
    return (x, -z, y)


# ------------------------------------------------------------------ skeleton
BONES = [
    ('root', None, (0, 0, 0)), ('hips', 'root', G(0, 0.44, 0)), ('chest', 'hips', G(0, 0.48, 0)), ('belly', 'chest', G(0, 0.53, 0.06)),
    ('head', 'chest', G(0, 0.8, 0)), ('blink', 'head', G(0, 0.985, 0.1)), ('mouth', 'head', G(0, 0.858, 0.11)),
    ('tongue', 'head', G(0, 0.862, 0.1)), ('drip', 'head', G(0.014, 0.9, 0.15)),
]
SX = 0.088
for S, s in (('L', 1), ('R', -1)):
    BONES += [
        ('arm' + S, 'chest', G(s * SX, 0.705, 0)), ('fore' + S, 'arm' + S, G(s * SX, 0.515, 0)), ('hand' + S, 'fore' + S, G(s * SX, 0.33, 0)),
        ('leg' + S, 'hips', G(s * 0.05, 0.44, 0)), ('shin' + S, 'leg' + S, G(s * 0.05, 0.24, 0)), ('foot' + S, 'shin' + S, G(s * 0.05, 0.045, 0)),
    ]


# ------------------------------------------------------------------ materials for the sculpt
def wet(name, rough=0.3, bump=0.0012, cells=240.0, metal=0.0):
    """Skin for the high model: vertex paint, pebbled bump, patchy gloss. All of it lands in the bake."""
    m = mat(name, 0xffffff, rough, metal)
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    if bump:
        vor = nt.nodes.new('ShaderNodeTexVoronoi')
        vor.inputs['Scale'].default_value = cells
        noi = nt.nodes.new('ShaderNodeTexNoise')
        noi.inputs['Scale'].default_value = cells * 0.22
        noi.inputs['Detail'].default_value = 3
        mix = nt.nodes.new('ShaderNodeMath')
        mix.operation = 'ADD'
        nt.links.new(vor.outputs['Distance'], mix.inputs[0])
        nt.links.new(noi.outputs['Fac'], mix.inputs[1])
        b = nt.nodes.new('ShaderNodeBump')
        b.inputs['Strength'].default_value = 0.7
        b.inputs['Distance'].default_value = bump
        nt.links.new(mix.outputs[0], b.inputs['Height'])
        nt.links.new(b.outputs['Normal'], p.inputs['Normal'])
        rr = nt.nodes.new('ShaderNodeMapRange')
        rr.inputs['To Min'].default_value = rough * 0.6
        rr.inputs['To Max'].default_value = min(1, rough * 1.5)
        nt.links.new(noi.outputs['Fac'], rr.inputs['Value'])
        nt.links.new(rr.outputs['Result'], p.inputs['Roughness'])
    return m


M_SKIN = wet('skin', 0.34)
M_EYE = wet('eye', 0.03, bump=0)
M_SLIME = wet('slime', 0.06, bump=0)
M_VEIN = wet('vein', 0.3, bump=0.0006, cells=400)
M_GUM = wet('gum', 0.12, bump=0.0006, cells=500)
M_STEEL = wet('steel', 0.3, bump=0, metal=1.0)
M_CLOTH = mat('bag', 0xffffff, 0.8)


def fuse(obs, voxel=0.004, relax=2, name='hi'):
    ob = join(obs, name)
    return remesh(ob, voxel, relax, 0.5)


def caster(ob):
    apply(ob)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    return tree


def mix3(a, b, k):
    k = min(1, max(0, k))
    return (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k)


cS, cL, cD, cP = lin(SKIN), lin(SKIN_L), lin(SKIN_D), lin(PINK)


def blotch(co, col, amount=1.0):
    """Mottling: liver spots, purple bruises, pale patches."""
    n = noise.fractal(co * 16.0 + Vector((3, 1, 7)), 1.0, 2.0, 3)
    col = mix3(col, cD, max(0, n - 0.12) * 1.3 * amount)
    n2 = noise.fractal(co * 9.0 + Vector((11, 5, 2)), 1.0, 2.0, 2)
    col = mix3(col, cP, max(0, n2 - 0.25) * 1.2 * amount)
    n3 = noise.noise(co * 55.0)
    col = mix3(col, cL, max(0, n3 - 0.45) * 0.9 * amount)
    return col


# ================================================================== head
HC = Vector((0, 0.012, 1.035))


def egg(co):
    """Unit-ish ball -> inverted egg with a face pushed forward."""
    d = co - HC
    t = d.z / 0.2
    w = 0.6 + 0.4 * ramp(t, -1.0, 0.15)
    d.x *= 1.1 * w
    d.y *= (1.2 if d.y > 0 else 1.0) * w
    if d.z < 0:
        d.z *= 1.2
        d.y -= 0.03 * ramp(-t, 0.1, 0.9)       # the chin juts
    else:
        d.z *= 0.95
    return HC + d


skull = ball(0.2, sub=4)
skull.location = HC
apply(skull)
warp(skull, egg)
ray = caster(skull)


def face(x, z, lift=0.0):
    """Point on the front of the skull at (x, z), and its normal."""
    hit = ray.ray_cast(Vector((x, -1.0, z)), Vector((0, 1, 0)))
    return hit[0] + hit[1] * lift, hit[1]


def out(direction, lift=0.0):
    hit = ray.ray_cast(HC + Vector((0, 0, 0.02)), Vector(direction).normalized())
    return hit[0] + hit[1] * lift, hit[1]


head_parts = [skull]
# two lobes on top with a groove between them: the brain shows
for s in (1, -1):
    head_parts.append(ball(0.118, (s * 0.062, 0.03, 1.108), (1.0, 1.35, 0.95), sub=3))
    head_parts.append(ball(0.06, (s * 0.1, 0.12, 1.02), (1, 1, 1.2), sub=2))     # bulge behind the ear hole
# brow ridges, cheekbones, chin, a tiny nose bump
EYE = {1: (0.102, 0.99, 1.14), -1: (-0.096, 0.985, 1.0)}     # x, z, size: his left eye is the big one
for s in (1, -1):
    ex, ez, k = EYE[s]
    pts = []
    for i in range(6):
        u = i / 5
        x = s * (0.018 + u * 0.165)
        z = ez + 0.03 + u * 0.07 * k + 0.02 * math.sin(u * math.pi)
        pts.append(face(x, z, 0.004)[0])
    head_parts.append(tube(pts, lambda u: 0.02 - 0.008 * u, seg=8, steps=14))
    head_parts.append(ball(0.03, face(s * 0.075, 0.905, -0.008)[0], (1.2, 0.8, 0.8), sub=2))
head_parts.append(ball(0.03, face(0, 0.822, -0.012)[0], (1.1, 1, 0.9), sub=2))
head_parts.append(ball(0.014, face(0, 0.915, 0.0)[0], (1.5, 1, 1.4), sub=2))
# lips: a thin unimpressed frown, slightly crooked
lip = [face(x, 0.857 - 0.012 * abs(x / 0.035) ** 1.5 + x * 0.12, 0.002)[0] for x in (-0.038, -0.02, 0.0, 0.02, 0.036)]
head_parts.append(tube(lip, 0.0075, seg=8, steps=12))
lip2 = [face(x, 0.846 - 0.01 * abs(x / 0.03) ** 1.5 + x * 0.12, 0.001)[0] for x in (-0.028, 0.0, 0.028)]
head_parts.append(tube(lip2, 0.006, seg=8, steps=8))
# neck with two tendons and an Adam's apple
head_parts.append(tube([(0, 0.012, 0.72), (0, 0.014, 0.78), (0, 0.016, 0.84)], lambda u: 0.034 - 0.006 * u, seg=12, steps=8))
for s in (1, -1):
    head_parts.append(tube([(s * 0.03, -0.008, 0.72), (s * 0.026, -0.012, 0.78), (s * 0.02, -0.03, 0.835)], 0.009, seg=6, steps=8))
head_parts.append(ball(0.014, (0, -0.022, 0.765), sub=2))
# warts
for i in range(16):
    a, e = rng.uniform(0.6, math.tau - 0.6), rng.uniform(-0.1, 1.1)
    p, n = out((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    if p.z > 0.9:
        head_parts.append(ball(rng.uniform(0.005, 0.011), p, sub=1))
# eye sockets: a soft rim round each eye
for s in (1, -1):
    ex, ez, k = EYE[s]
    p, n = face(ex, ez, -0.012)
    head_parts.append(ball(0.084 * k, p, (0.82, 0.3, 1.3), (0, s * 0.72, s * 0.4), sub=3))
head_hi = fuse(head_parts, 0.0035, 2, 'head_hi')
ray2 = caster(head_hi)


def eye_ob(s, grow=1.0, sub=4, depth=0.44):
    ex, ez, k = EYE[s]
    p, n = face(ex, ez, -0.004)
    return ball(0.074 * k * grow, p + Vector((0, -0.006, 0)), (0.78, depth, 1.3), (0, s * 0.72, s * 0.4), sub=sub)


def head_paint(co, no, c):
    col = mix3(cS, cL, ramp(co.z, 1.0, 1.2) * 0.8)
    col = blotch(co, col, 0.6 + ramp(co.z, 0.95, 1.15))
    # the groove between the lobes and the back of the skull go purple
    if co.z > 1.1:
        col = mix3(col, cP, (1 - ramp(abs(co.x), 0.0, 0.035)) * 0.7)
    # dark, bruised sockets
    for s in (1, -1):
        ex, ez, k = EYE[s]
        d = math.hypot((co.x - ex) / 0.086, (co.z - ez - (abs(co.x) - abs(ex)) * 0.75) / 0.062) / k
        if co.y < 0:
            col = mix3(col, lin(0x54486a), (1 - ramp(d, 0.75, 1.35)) * 0.85)
    # lips and nostril slits
    if co.y < -0.04 and co.z < 0.93:
        dl = abs(co.z - (0.855 - 0.012 * abs(co.x / 0.035) ** 1.5 + co.x * 0.12))
        if abs(co.x) < 0.045:
            col = mix3(col, lin(0x6a4a6a), (1 - ramp(dl, 0.004, 0.014)) * 0.9)
        for s in (1, -1):
            dn = math.hypot((co.x - s * 0.013) / 0.005, (co.z - 0.905 - s * 0.002) / 0.012)
            col = mix3(col, lin(0x23242c), 1 - ramp(dn, 0.6, 1.3))
    # under the chin and down the neck
    col = mix3(col, cD, (1 - ramp(co.z, 0.76, 0.84)) * 0.5)
    return col


paint(head_hi, M_SKIN, SKIN)
shade(head_hi, head_paint)

eyes_hi = []
for s in (1, -1):
    e = eye_ob(s)
    paint(e, M_EYE, 0x0a0b10)
    shade(e, lambda co, no, c: mix3(lin(0x08090c), lin(0x3a2a66), ramp(no.z, 0.2, 0.9) * 0.5))
    eyes_hi.append(e)

# veins wandering over the cranium, slime running down it, both left as loose pieces for the bake
extras = []
for i in range(9):
    a = rng.uniform(1.0, math.tau - 1.0) if i > 2 else rng.choice((1, -1)) * rng.uniform(0.5, 1.1)
    e = rng.uniform(0.25, 0.6)
    pts = []
    for j in range(7):
        d = (math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))
        hit = ray2.ray_cast(HC + Vector((0, 0, 0.03)), Vector(d).normalized())
        if hit[0] is None:
            break
        pts.append(hit[0] + hit[1] * 0.0005)
        a += rng.uniform(-0.22, 0.22)
        e += rng.uniform(0.02, 0.2)
        if e > 1.45:
            break
    if len(pts) > 3:
        v = tube(pts, lambda u: 0.0052 * (1 - 0.6 * u), seg=6, steps=20)
        extras.append(paint(v, M_VEIN, VEIN))
        if i % 2 == 0 and len(pts) > 4:     # a branch
            q = pts[2] + (pts[3] - pts[2]).cross(Vector((0, 0, 1))).normalized() * 0.04
            hit = ray2.find_nearest(q)
            extras.append(paint(tube([pts[2], (pts[2] + hit[0]) / 2 + hit[1] * 0.002, hit[0]], 0.003, seg=5, steps=8), M_VEIN, VEIN))
for a, e0, n in ((-1.9, 1.25, 6), (2.3, 1.1, 5), (0.35, 1.2, 4), (-0.9, 1.15, 3)):
    pts = []
    e = e0
    for j in range(n):
        d = (math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))
        hit = ray2.ray_cast(HC + Vector((0, 0, 0.03)), Vector(d).normalized())
        pts.append(hit[0] + hit[1] * 0.001)
        e -= 0.17
        a += rng.uniform(-0.05, 0.05)
    t = tube(pts, lambda u: 0.006 + 0.004 * u * u, seg=8, steps=16)
    drop = ball(0.0115, pts[-1] + Vector((0, 0, -0.004)), (1, 1, 1.3), sub=2)
    extras.append(paint(join([t, drop]), M_SLIME, SLIME))

# low head: the fused skull, plus plain little eyeballs so their outline stays crisp
head_lo = decimate(copy(head_hi), 1250)
eyes_lo = [eye_ob(s, 1.0, 2) for s in (1, -1)]
head_lo = join([head_lo] + eyes_lo, 'head_lo')

# eyelids (blink): wrinkled shells that cover the eyes
lids_hi, lids_lo = [], []
for s in (1, -1):
    l = eye_ob(s, 1.09, 3, 0.52)
    paint(l, M_SKIN, SKIN_L)
    shade(l, lambda co, no, c: mix3(lin(SKIN_L), lin(0x8a7a9a), 0.5 + 0.5 * math.sin(co.z * 420)))
    lids_hi.append(l)
    lids_lo.append(eye_ob(s, 1.09, 2, 0.52))
lids_hi = join(lids_hi, 'lids_hi')
lids_lo = join(lids_lo, 'lids_lo')

# the open mouth: a wet little hole with gums
mp = face(0, 0.852, 0.0)[0]
mouth_hi = join([
    paint(ball(0.024, mp + Vector((0, 0.004, 0)), (1.0, 0.55, 1.2), sub=3), M_GUM, 0x2a1830),
    paint(torus(0.02, 0.0065, mp + Vector((0, -0.006, 0)), (math.pi / 2, 0, 0), seg=16, ring=8), M_GUM, 0x9a6a9a),
], 'mouth_hi')
warp(mouth_hi, lambda co: Vector((co.x, co.y, mp.z + (co.z - mp.z) * 1.25)))
mouth_lo = decimate(copy(mouth_hi), 90)

# the tongue: long enough to reach his own eyeball
tp = [mp + Vector((0, 0.01, 0.004)), mp + Vector((0.012, -0.05, 0.02)), Vector((0.05, -0.215, 0.93)), Vector((0.085, -0.225, 0.985))]
tongue_hi = join([tube(tp, lambda u: 0.011 + 0.004 * u, seg=10, steps=18), ball(0.019, tp[-1], (1, 0.7, 1.1), sub=2)], 'tongue_hi')
tongue_hi = remesh(tongue_hi, 0.003, 2)
paint(tongue_hi, M_GUM, 0xb86aa8)
shade(tongue_hi, lambda co, no, c: mix3(lin(0xb86aa8), lin(0x7a4a9a), 0.5 + 0.5 * noise.noise(co * 120)))
tongue_lo = decimate(copy(tongue_hi), 110)

# the drip: a bead of something green hanging from his nose
dp = face(0.014, 0.9, 0.0)[0]
drip_hi = join([ball(0.0085, dp + Vector((0, -0.003, -0.02)), (1, 1, 1.25), sub=2), tube([dp + Vector((0, 0.004, 0.004)), dp + Vector((0, -0.002, -0.008)), dp + Vector((0, -0.003, -0.02))], lambda u: 0.0035 + 0.002 * u, seg=6, steps=6)], 'drip_hi')
paint(drip_hi, M_SLIME, SLIME)
drip_lo = decimate(copy(drip_hi), 50)

# ================================================================== body
B = []
B.append(tube([(0, 0.0, 0.40), (0, 0.004, 0.5), (0, 0.012, 0.62), (0, 0.012, 0.72), (0, 0.012, 0.77)],
              lambda u: (0.083 - 0.02 * u + 0.006 * math.sin(u * 3.1), 0.07 - 0.022 * u), seg=20, steps=18))
B.append(ball(0.112, (0, -0.052, 0.525), (0.98, 1.0, 0.98), sub=3))             # the belly
B.append(ball(0.07, (0, -0.075, 0.47), (1.25, 1.0, 0.7), sub=3))                # and its overhang
B.append(ball(0.011, (0, -0.166, 0.515), sub=2))                                # outie
B.append(ball(0.055, (0, 0.012, 0.69), (1.75, 0.9, 0.7), sub=2))                # narrow shoulders
for s in (1, -1):
    B.append(ball(0.034, (s * SX, 0.006, 0.705), sub=2))
    B.append(ball(0.05, (s * 0.036, 0.055, 0.425), (1, 0.9, 1.05), sub=2))      # a small sad bottom
    for i in range(4):                                                          # ribs
        z = 0.675 - i * 0.026
        B.append(tube([(s * 0.008, -0.058 - i * 0.004, z), (s * 0.04, -0.054 - i * 0.004, z - 0.006), (s * 0.068, -0.02, z - 0.014), (s * 0.07, 0.03, z - 0.012)], 0.0075, seg=6, steps=10))
    B.append(tube([(s * 0.022, -0.05, 0.725), (s * 0.06, -0.035, 0.722), (s * 0.085, -0.012, 0.712)], 0.009, seg=6, steps=8))   # collar bone
    # legs: sticks with knobbly knees
    B.append(tube([(s * 0.05, 0, 0.45), (s * 0.05, 0, 0.34), (s * 0.05, 0.002, 0.24), (s * 0.05, 0.004, 0.14), (s * 0.05, 0.0, 0.04)],
                  lambda u: 0.034 - 0.012 * u + 0.004 * math.sin(u * 6.3), seg=12, steps=20))
    B.append(ball(0.031, (s * 0.05, -0.006, 0.24), (1, 1.1, 1.05), sub=2))
    B.append(ball(0.022, (s * 0.05, 0.004, 0.05), sub=2))
    # flat feet, three fat toes
    B.append(ball(0.036, (s * 0.052, -0.04, 0.022), (1.0, 1.9, 0.6), sub=3))
    for i in (-1, 0, 1):
        B.append(ball(0.0165, (s * 0.052 + i * 0.022, -0.108 + abs(i) * 0.012, 0.016), (1, 1.2, 0.9), sub=2))
for i in range(7):                                                              # spine
    z = 0.47 + i * 0.04
    B.append(ball(0.011, (0, 0.062 - (z - 0.47) * 0.06, z), sub=1))
body_hi = fuse(B, 0.004, 2, 'body_hi')


def body_paint(co, no, c):
    col = cS
    front = ramp(-co.y, 0.0, 0.08)
    belly = max(0, 1 - (co - Vector((0, -0.07, 0.52))).length / 0.13)
    col = mix3(col, lin(0xd2d8a8), belly * 1.1 * front)                           # pale, tight belly
    col = mix3(col, lin(0xd88a9a), max(0, 1 - (co - Vector((0, -0.166, 0.515))).length / 0.02))
    col = blotch(co, col, 0.9)
    for z0, r in ((0.24, 0.045), (0.02, 0.05)):                                   # knees and toes go pink
        col = mix3(col, cP, (1 - ramp(abs(co.z - z0), r * 0.4, r)) * 0.65)
    col = mix3(col, cD, (1 - ramp(co.z, 0.0, 0.012)) * 0.6)
    # blue veins over the belly
    v = abs(noise.noise(co * 38.0 + Vector((2, 9, 4))))
    col = mix3(col, lin(VEIN), (1 - ramp(v, 0.0, 0.035)) * 0.45 * belly * 2)
    return col


paint(body_hi, M_SKIN, SKIN)
shade(body_hi, body_paint)
body_lo = decimate(copy(body_hi), 1500)

# collar, belt and the bum bag
gear_hi, gear_lo = [], []
for seg, ring, dest in ((40, 12, gear_hi), (14, 5, gear_lo)):
    col = torus(0.05, 0.016, (0, 0.006, 0.742), seg=seg, ring=ring)
    col.scale = (1.3, 1.0, 0.9)
    col.rotation_euler = (0.14, 0, 0)
    belt = torus(0.083, 0.011, (0, 0.004, 0.447), seg=seg, ring=ring)
    belt.scale = (1.0, 0.92, 1.1)
    dest += [paint(col, M_STEEL, 0xb4c0d4), paint(belt, M_STEEL, 0x9aa7c0)]
bag_hi = remesh(join([box(0.085, 0.04, 0.05, (0.03, -0.092, 0.438), (0.1, 0, -0.25), bevel=0.016, seg=3), box(0.06, 0.012, 0.03, (0.031, -0.113, 0.434), (0.1, 0, -0.25), bevel=0.005, seg=2)]), 0.0025, 2)
paint(bag_hi, M_CLOTH, 0x8a4fd0)
shade(bag_hi, lambda co, no, c: lin(0xf2c84b) if abs(co.z - 0.452) < 0.0022 and co.y < -0.085 else lin(0x8a4fd0))
bag_lo = decimate(copy(bag_hi), 110)
gear_hi = join(gear_hi + [bag_hi], 'gear_hi')
gear_lo = join(gear_lo + [bag_lo], 'gear_lo')

# ================================================================== arm (the left one; the right is its mirror)
A = []
A.append(tube([(SX, 0.004, 0.715), (SX, 0.004, 0.61), (SX, 0.006, 0.515), (SX, 0.002, 0.42), (SX, 0, 0.33)],
              lambda u: 0.026 - 0.008 * u + 0.003 * math.sin(u * 6.3), seg=12, steps=20))
A.append(ball(0.031, (SX, 0.004, 0.71), sub=2))
A.append(ball(0.0255, (SX, 0.012, 0.515), sub=2))                               # elbow
A.append(ball(0.02, (SX, 0, 0.335), (1, 1, 0.8), sub=2))                        # wrist knob
A.append(ball(0.03, (SX, 0, 0.302), (0.62, 1.05, 1.1), sub=3))                  # palm
FING = ((-0.021, 0.07, -0.027), (0.0, 0.098, 0.0), (0.021, 0.072, 0.027))
for y0, L, splay in FING:
    a, b = Vector((SX, y0, 0.288)), Vector((SX, y0 + splay, 0.288 - L))
    A.append(tube([a, (a + b) / 2 + Vector((0.004, 0, 0)), b], 0.0085, seg=8, steps=8))
    A.append(ball(0.011, (a + b) / 2 + Vector((0.004, 0, 0)), sub=2))           # knuckle
    A.append(ball(0.0165, b, (0.85, 1, 1.05), sub=2))                           # sucker pad
arm_hi = fuse(A, 0.003, 2, 'arm_hi')


def arm_paint(co, no, c):
    col = blotch(co, cS, 0.9)
    col = mix3(col, cP, (1 - ramp(abs(co.z - 0.515), 0.012, 0.04)) * 0.6)
    col = mix3(col, cP, (1 - ramp(co.z, 0.2, 0.3)) * 0.5)
    col = mix3(col, cL, (1 - ramp(co.z, 0.17, 0.215)) * 0.8)                      # pale pads
    return col


paint(arm_hi, M_SKIN, SKIN)
shade(arm_hi, arm_paint)
arm_lo = decimate(copy(arm_hi), 560)

# ================================================================== lay the pieces apart, unwrap, bake
PIECES = [  # name, low, highs, where it sits during the bake, share of the texture
    ('body', body_lo, [body_hi], (0, 0, 0), 1.0),
    ('head', head_lo, [head_hi] + eyes_hi + extras, (0, 0, 0.7), 1.45),
    ('arm', arm_lo, [arm_hi], (0.6, 0, 0), 0.9),
    ('lids', lids_lo, [lids_hi], (0, -0.7, 0), 0.8),
    ('mouth', mouth_lo, [mouth_hi], (-0.5, -0.5, 0), 1.2),
    ('tongue', tongue_lo, [tongue_hi], (-0.8, 0, 0), 0.8),
    ('drip', drip_lo, [drip_hi], (-0.6, 0.4, 0), 1.0),
    ('gear', gear_lo, [gear_hi], (0, 0.8, 0), 0.8),
]
PID = {p[0]: i for i, p in enumerate(PIECES)}
highs = []
for i, (name, lo, his, off, k) in enumerate(PIECES):
    for o in [lo] + his:
        apply(o)
        o.data.transform(Matrix.Translation(off))
    a = lo.data.attributes.new('pid', 'INT', 'POINT')
    a.data.foreach_set('value', [i] * len(lo.data.vertices))
    highs += his
low = join([p[1] for p in PIECES], 'alien')
smooth(low, 180)
uv_unwrap(low, margin=0.004)
pid = np.zeros(len(low.data.vertices), np.int32)
low.data.attributes['pid'].data.foreach_get('value', pid)
share = np.array([p[4] for p in PIECES])
uv = low.data.uv_layers[0]
vi = np.zeros(len(low.data.loops), np.int32)
low.data.loops.foreach_get('vertex_index', vi)
co = np.zeros(len(low.data.loops) * 2, np.float32)
uv.data.foreach_get('uv', co)
co = co.reshape(-1, 2) * share[pid[vi]][:, None]
uv.data.foreach_set('uv', co.ravel())
activate(low)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(margin=0.004)
bpy.ops.object.mode_set(mode='OBJECT')

bake_textures(low, highs, 'alien', size=512, cage=0.007, samples=24, occlusion=0.55, coat=0.5)
for h in highs:
    bpy.data.objects.remove(h)

# back to where they belong
low.data.attributes['pid'].data.foreach_get('value', pid)
offs = np.array([p[3] for p in PIECES], np.float32)
pos = np.zeros(len(low.data.vertices) * 3, np.float32)
low.data.vertices.foreach_get('co', pos)
pos = pos.reshape(-1, 3) - offs[pid]
low.data.vertices.foreach_set('co', pos.ravel())
low.data.update()

# the pilot's head for the saucer: same mesh, origin at the neck, no neck stump below the collar
pilot = copy(low)
pilot.name = pilot.data.name = 'pilot_head'
bm = bmesh.new()
bm.from_mesh(pilot.data)
lay = bm.verts.layers.int['pid']
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v[lay] != PID['head']], context='VERTS')
bmesh.ops.translate(bm, vec=(0, 0, -0.8), verts=bm.verts)
bm.to_mesh(pilot.data)
bm.free()

# the right arm
bm = bmesh.new()
bm.from_mesh(low.data)
lay = bm.verts.layers.int['pid']
src = [f for f in bm.faces if f.verts[0][lay] == PID['arm']]
dup = bmesh.ops.duplicate(bm, geom=src)
new_v = [e for e in dup['geom'] if isinstance(e, bmesh.types.BMVert)]
new_f = [e for e in dup['geom'] if isinstance(e, bmesh.types.BMFace)]
ARM_R = len(PIECES)
for v in new_v:
    v.co.x = -v.co.x
    v[lay] = ARM_R
bmesh.ops.reverse_faces(bm, faces=new_f)
bm.to_mesh(low.data)
bm.free()
smooth(low, 180)


# ------------------------------------------------------------------ weights
def w_body(co):
    z = co.z
    S = 'L' if co.x > 0 else 'R'
    leg = (1 - ramp(z, 0.395, 0.455)) * ramp(abs(co.x), 0.0, 0.02)
    shin = 1 - ramp(z, 0.21, 0.27)
    foot = 1 - ramp(z, 0.03, 0.07)
    chest = ramp(z, 0.42, 0.5)
    bel = max(0.0, 1 - (co - Vector((0, -0.075, 0.52))).length / 0.125) ** 1.5 * 0.75
    up = 1 - leg
    return {'foot' + S: foot * leg, 'shin' + S: (shin - foot) * leg, 'leg' + S: (1 - shin) * leg,
            'hips': up * (1 - chest), 'chest': up * chest * (1 - bel), 'belly': up * chest * bel}


def w_arm(S):
    def f(co):
        fore = 1 - ramp(co.z, 0.485, 0.545)
        hand = 1 - ramp(co.z, 0.312, 0.348)
        return {'hand' + S: hand, 'fore' + S: fore - hand, 'arm' + S: 1 - fore}
    return f


def w_gear(co):
    return {'chest': 1} if co.z > 0.6 else {'hips': 1}


WEIGHT = {PID['body']: w_body, PID['head']: 'head', PID['arm']: w_arm('L'), ARM_R: w_arm('R'), PID['lids']: 'blink',
          PID['mouth']: 'mouth', PID['tongue']: 'tongue', PID['drip']: 'drip', PID['gear']: w_gear}


def skin(ob, rig, by_vertex):
    apply(ob)
    groups = {}
    for v in ob.data.vertices:
        w = by_vertex(v)
        w = {w: 1.0} if isinstance(w, str) else w
        tot = sum(max(0, k) for k in w.values()) or 1
        for n, k in w.items():
            if k <= 1e-4:
                continue
            if n not in groups:
                groups[n] = ob.vertex_groups.new(name=n)
            groups[n].add([v.index], k / tot, 'REPLACE')
    ob.parent = rig
    m = ob.modifiers.new('rig', 'ARMATURE')
    m.object = rig
    return ob


rig = armature(BONES, 'rig')
pid = np.zeros(len(low.data.vertices), np.int32)
low.data.attributes['pid'].data.foreach_get('value', pid)


def body_w(v):
    w = WEIGHT[int(pid[v.index])]
    return w if isinstance(w, str) else w(v.co)


skin(low, rig, body_w)
low.data.attributes.remove(low.data.attributes['pid'])
pilot.data.attributes.remove(pilot.data.attributes['pid'])

# ------------------------------------------------------------------ the glowing bits
GL = mat('T_glow3')


def lit(ob, color, k, bone):
    c = lin(color)
    paint(ob, GL, (c[0] * k, c[1] * k, c[2] * k))
    apply(ob)
    a = ob.data.attributes.new('b', 'INT', 'POINT')
    a.data.foreach_set('value', [GLOW_BONES.index(bone)] * len(ob.data.vertices))
    return ob


GLOW_BONES = ['chest', 'hips', 'head', 'handR']
g = [
    lit(ball(0.019, (0, -0.062, 0.728), (1, 0.6, 1), sub=2), ACID, 1.0, 'chest'),
    lit(box(0.034, 0.012, 0.026, (-0.03, -0.087, 0.447), (0.05, 0, 0.3), bevel=0.005, seg=1), ACID, 1.0, 'hips'),
    lit(ball(0.0125, (-SX, 0.0, 0.176), sub=1), ACID, 0.7, 'handR'),
]
for s in (1, -1):
    ex, ez, k = EYE[s]
    tmp = eye_ob(s, 1.0, 3)
    er = caster(tmp)
    bpy.data.objects.remove(tmp)
    for dx, dz, r, sc, col, kk in ((-s * 0.02, 0.05 * k, 0.012 * k, (1, 0.35, 1.3), 0xffffff, 0.3), (s * 0.016, -0.032 * k, 0.006 * k, (1, 0.35, 1), 0xd8ffe0, 0.25)):
        hit = er.ray_cast(Vector((ex + dx, -1, ez + dz)), Vector((0, 1, 0)))
        g.append(lit(ball(r, hit[0] + hit[1] * 0.001, sc, (0, 0, s * 0.5), sub=1), col, kk, 'head'))
glow = join(g, 'alien_glow')
gb = np.zeros(len(glow.data.vertices), np.int32)
glow.data.attributes['b'].data.foreach_get('value', gb)
skin(glow, rig, lambda v: GLOW_BONES[int(gb[v.index])])
glow.data.attributes.remove(glow.data.attributes['b'])

print('NOTE alien body', tri_count(low), 'glow', tri_count(glow), 'pilot head', tri_count(pilot))
pilot.location = (0.9, 0, 0.8)
preview('cast_alien', [low, glow, pilot], views=((-25, 10), (55, 12), (180, 14), (-12, 4)), res=640, focus=(0.3, 0, 0.62))
pilot.location = (0, 0, 0)
export('cast_alien', [rig, pilot], texture=512)
