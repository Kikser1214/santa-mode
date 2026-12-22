"""
The reindeer: long-haul professionals. The player looks at their backs for the whole Night, so the
money is in the wide pale antlers, the heart-shaped cream rump, the upturned tail and the blanket
that asks HOW'S MY FLYING?. From the front: heavy lids, a bulb of a nose, a shaggy ruff, a collar of bells.
The leader has seen things: one eye stuck open, a scar through the other, half an antler splinted
with a candy cane.

    node tools/art.mjs hero_deer            full build -> public/models/hero_deer.glb
    node tools/art.mjs hero_deer high       only sculpt and render the high model (fast look)
    node tools/art.mjs hero_deer draft      half size atlas, fewer samples

Nodes, all on one rig (bones in BONES: the old ones plus ruff, bells, flap, jaw, tongue, lidL/R):
  coat        everything the animals share (M_deer atlas)      coat_far    the same, a few hundred triangles
  kit_a / kit_b / kit_c / kit_lead   antlers, eyes and what makes each one himself (same atlas); *_far
  gold        bells and buckles (T_gold)                       bulbs_b     the fairy lights of look b (T_bulb)
Positions are in GAME space (x = its left, y up, z front) and go through P().
"""
from hero import *
from hero import _catmull
from mathutils.bvhtree import BVHTree

A = args()
HIGH_ONLY = 'high' in A
DRAFT = 'draft' in A
SIZE = 512 if DRAFT else 1024
reset()

EYE = (0.112, 1.57, 0.842)
ER = 0.054
BONES = [
    ('root', None, (0, 0, 0)), ('body', 'root', (0, 0.97, 0)), ('neck', 'body', (0, 1.04, 0.42)), ('head', 'neck', (0, 1.46, 0.68)),
    ('earL', 'head', (0.138, 1.604, 0.662)), ('earR', 'head', (-0.138, 1.604, 0.662)), ('tail', 'body', (0, 1.1, -0.6)),
    ('ruff', 'body', (0, 1.16, 0.56)), ('bells', 'body', (0, 1.0, 0.56)), ('flap', 'body', (0, 1.2, -0.3)),
    ('jaw', 'head', (0, 1.43, 0.84)), ('tongue', 'jaw', (0.03, 1.372, 1.06)),
    ('lidL', 'head', EYE), ('lidR', 'head', (-EYE[0], EYE[1], EYE[2])),
]
for s, sx in (('L', 1), ('R', -1)):
    BONES += [
        ('f1' + s, 'body', (0.15 * sx, 0.84, 0.36)), ('f2' + s, 'f1' + s, (0.15 * sx, 0.5, 0.39)), ('f3' + s, 'f2' + s, (0.15 * sx, 0.14, 0.37)),
        ('h1' + s, 'body', (0.16 * sx, 0.9, -0.4)), ('h2' + s, 'h1' + s, (0.16 * sx, 0.5, -0.56)), ('h3' + s, 'h2' + s, (0.16 * sx, 0.14, -0.5)),
    ]
J = {n: PV(p) for n, _, p in BONES}

COAT, SADDLE, CREAM, CREAM_LO, SOCK = 0xb0713a, 0x83502b, 0xf6ead2, 0xdcc6a0, 0x5a3a28
BONE, BONE_LO, PITH = 0xf0dfba, 0xb48e5e, 0xfff4dc
RED, RED_LO, TRIM, GOLD, LEATHER = 0xc71f33, 0x96142a, 0xf6efe0, 0xf2b441, 0x6e2f1f

FUR = hmat('dfur', rough=0.95, bump=0.002, scale=120, detail=3, stretch=(1, 0.16, 0.35))
LOCK = hmat('dlock', rough=0.95, bump=0.0016, scale=170, detail=2, stretch=(1, 1, 0.1))
BONEM = hmat('dbone', rough=0.62, bump=0.0016, scale=70, detail=3, stretch=(1, 1, 0.2), mottle=0.06, mottle_scale=9)
HORN = hmat('dhorn', rough=0.42, bump=0.0008, scale=60, stretch=(0.3, 0.3, 2.5))
CLOTH = hmat('dcloth', rough=0.92, bump=0.0012, scale=190, detail=2, mottle=0.05, mottle_scale=8)
LEATH = hmat('dleather', rough=0.48, bump=0.0007, scale=130, kind='voronoi', mottle=0.08, mottle_scale=12)
WET = hmat('dwet', rough=0.16, bump=0.0012, scale=150, kind='voronoi')
EYEM = hmat('deye', rough=0.06)
SKINM = hmat('dskin', rough=0.6)
THREAD = hmat('dthread', rough=0.9)
GLOSS = hmat('dgloss', rough=0.22)


def gtube(points, radius, **kw):
    return tube([P(*p) for p in points], radius, **kw)


def lock_r(R, fat=0.3):
    return lambda u: R * (math.sin(math.pi * min(1.0, u * (0.5 / fat))) ** 0.55 if u < fat else 1.0) * (1 - u ** 3.0) ** 0.8 * (1 - 0.25 * u) + 0.0015


# ------------------------------------------------------------------ the hide
def coat_paint(co, no):
    x, y, z = game(co)
    n1 = fbm(co * np.array([1, 0.25, 0.5]), 26, 3, 3)                       # brushed streaks
    n2 = fbm(co, 5, 2, 8)
    c = cmix(COAT, SADDLE, np.clip(sstep(1.06, 1.24, y + 0.03 * n2) * sstep(0.62, 0.4, z) * 0.85 + 0.12 * n1, 0, 1))
    # nape and the top of the head darker, ruff and belly cream
    ax = z - (0.42 + (y - 1.04) * 0.62)                                      # in front of the neck's own line
    nape = sstep(-0.02, -0.12, ax) * sstep(1.05, 1.25, y) * (z > 0.3)
    c = cmix(c, SADDLE, nape * 0.8)
    cream = np.maximum.reduce([
        sstep(0.05, 0.13, ax + 0.02 * n2) * sstep(0.7, 0.82, y) * sstep(1.52, 1.4, y) * (z > 0.36) * ((z < 0.86) | (y < 1.33)),
        sstep(0.84, 0.75, y + 0.025 * n2) * sstep(0.66, 0.72, y) * (np.abs(x) < 0.14) * (z < 0.5),
        sstep(0.0, 1.0, (0.235 - np.hypot(np.abs(x) - 0.075, (y - 1.03) * 0.95)) / 0.06 + 0.4 * n2) * sstep(-0.42, -0.53, z) * sstep(0.74, 0.84, y),   # heart rump
    ])
    c = cmix(c, cmix(CREAM_LO, CREAM, np.clip(0.75 + 0.6 * n1, 0, 1)), np.clip(cream, 0, 1))
    c = cmix(c, SOCK, sstep(0.52, 0.3, y + 0.05 * n2) * 0.92)
    # the face: cream muzzle and eye rings, a blaze
    head = (y > 1.3) & (z > 0.7)
    muz = sstep(0.95, 1.03, z + 0.02 * n2) * head
    c = cmix(c, CREAM, muz * 0.92)
    for sx in (-1, 1):
        r = np.linalg.norm(co - np.array(P(sx * 0.115, 1.56, 0.85)), axis=1)
        c = cmix(c, CREAM_LO, sstep(0.092, 0.07, r) * 0.85 * head)
        c = cmix(c, 0x6b4a3c, sstep(0.066, 0.056, r) * 0.7 * head)          # tired rims
        nos = np.linalg.norm((co - np.array(P(sx * 0.062, 1.43, 1.128))) / np.array([1, 1, 1.3]), axis=1)
        c = cmix(c, 0x4a2a26, sstep(0.024, 0.014, nos))
    mouth = gauss(y, 1.352 + 0.9 * (np.abs(x) - 0.04) ** 2 * 6, 0.0065)
    c = cmix(c, 0x5b362c, mouth * sstep(0.96, 1.0, z) * 0.85)
    return c * (1 + 0.16 * n1)[:, None]


def build_hide():
    b = []
    B = lambda x, y, z, sx, sy, sz, **k: b.append(ball(1, P(x, y, z), scale=(sx, sz, sy), sub=4, **k))
    B(0, 0.985, 0.0, 0.262, 0.235, 0.46)
    B(0, 0.98, 0.33, 0.272, 0.275, 0.25)
    B(0, 1.15, 0.26, 0.16, 0.12, 0.24)                                      # withers
    for sx in (-1, 1):
        B(sx * 0.115, 1.0, -0.42, 0.178, 0.23, 0.225)                       # buttocks: two of them, and proud
        B(sx * 0.17, 0.93, 0.3, 0.13, 0.2, 0.15)                            # shoulders
    b.append(gtube([(0, 1.0, 0.36), (0, 1.2, 0.53), (0, 1.36, 0.635), (0, 1.5, 0.7)], lambda u: 0.225 - 0.075 * u, seg=32, steps=30))
    for sx in (-1, 1):
        b.append(gtube([(sx * 0.15, 0.9, 0.35), (sx * 0.152, 0.7, 0.375), (sx * 0.15, 0.5, 0.39), (sx * 0.15, 0.3, 0.38), (sx * 0.15, 0.13, 0.375)],
                       curve_r([(0, 0.135), (0.3, 0.112), (0.5, 0.084), (0.62, 0.066), (0.85, 0.066), (1, 0.078)]), seg=24, steps=40))
        b.append(gtube([(sx * 0.15, 0.96, -0.36), (sx * 0.165, 0.72, -0.43), (sx * 0.16, 0.5, -0.555), (sx * 0.16, 0.3, -0.525), (sx * 0.16, 0.13, -0.495)],
                       curve_r([(0, 0.17), (0.28, 0.15), (0.5, 0.088), (0.62, 0.068), (0.85, 0.066), (1, 0.078)]), seg=24, steps=40))
    # head: a big sad suitcase
    B(0, 1.55, 0.73, 0.168, 0.16, 0.175)
    b.append(gtube([(0, 1.52, 0.8), (0, 1.465, 0.94), (0, 1.425, 1.06)], curve_r([(0, 0.142), (0.5, 0.118), (1, 0.128)]), seg=28, steps=20))
    B(0, 1.42, 1.075, 0.135, 0.098, 0.092)                                    # the bulb at the end
    for sx in (-1, 1):
        B(sx * 0.062, 1.437, 1.11, 0.048, 0.044, 0.045)                       # nostrils
        B(sx * 0.066, 1.372, 1.075, 0.076, 0.052, 0.075)                      # jowls
        B(sx * 0.108, 1.625, 0.815, 0.062, 0.028, 0.055)                      # brow
        B(sx * 0.112, 1.515, 0.855, 0.052, 0.024, 0.036)                      # bags
        B(sx * 0.07, 1.665, 0.70, 0.05, 0.05, 0.05)                           # antler burrs
    hide = remesh(join(b, 'hide'), 0.0065, 4)

    def f(co, no):
        x, y, z = game(co)
        d = 0.006 * fbm(co, 5, 3, 1) + 0.0035 * fbm(co * np.array([1, 0.3, 0.6]), 24, 2, 2)
        for sx in (-1, 1):
            r = np.linalg.norm(co - np.array(P(sx * EYE[0], EYE[1], EYE[2])), axis=1)
            d -= 0.012 * np.exp(-(r / 0.045) ** 2)
            nos = np.linalg.norm((co - np.array(P(sx * 0.066, 1.432, 1.148))) / np.array([1, 1, 1.4]), axis=1)
            d -= 0.018 * np.exp(-(nos / 0.014) ** 2)
            # the line between shoulder and ribs, stifle and flank
            d -= 0.008 * gauss(z - 0.17 + 0.25 * (y - 0.9), 0, 0.03) * gauss(y, 0.93, 0.12)
            d -= 0.008 * gauss(z + 0.2 - 0.3 * (y - 0.9), 0, 0.03) * gauss(y, 0.9, 0.12)
        d -= 0.012 * gauss(x, 0, 0.02) * sstep(-0.5, -0.6, z) * sstep(1.08, 0.95, y)     # the cleft
        d -= 0.005 * gauss(x, 0, 0.01) * (z > 1.1) * (y < 1.42)                         # lip
        return d
    sculpt(hide, f)
    return dress(hide, FUR, coat_paint)


def curve_r(tab):
    f = curve1(tab)
    return lambda u: float(f(u))


hide = build_hide()
_bm = bmesh.new()
_bm.from_mesh(hide.data)
TREE = BVHTree.FromBMesh(_bm)


def cast(o, d, far=2.0):
    """Last hit on the hide from inside point o along d (game space) -> game point."""
    o, d = PV(o), PV(d).normalized()
    hit = TREE.ray_cast(o + d * far, -d, far)
    q = hit[0] if hit[0] is not None else o + d * 0.2
    return Vector((q.x, q.z, -q.y)), (Vector((hit[1].x, hit[1].z, -hit[1].y)) if hit[1] is not None else Vector(d))


def around(centre, u, v, a, off=0.0):
    """Point on the hide round `centre` in the plane (u, v), at angle a from u toward v."""
    d = Vector(u) * math.cos(a) + Vector(v) * math.sin(a)
    q, _ = cast(centre, d)
    return q + d.normalized() * off


# ------------------------------------------------------------------ fur that hangs
def build_fur():
    r = random.Random(4)
    specs = []

    def lock(o, d, hang, L, R, n=4, flat=0.6, lift=0.4):
        """Root by casting from o along d; grows out, then hangs along `hang`."""
        q, nn = cast(o, d)
        n3 = Vector(d).normalized()
        a = q - n3 * 0.02
        h = Vector(hang).normalized()
        j = Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))) * 0.12
        pts = [a, a + n3 * (0.02 + R * lift) + h * L * 0.3, a + n3 * (0.02 + R * lift * 0.9) + (h + j).normalized() * L * 0.7, a + n3 * (0.01 + R * 0.5) + (h + j * 1.6).normalized() * L]
        specs.append(dict(points=[P(*p) for p in pts], radius=lock_r(R), flat=flat, up=P(*n3), ridges=n, ridge=0.14, twist=r.uniform(-1, 1), seg=12, steps=14))

    # the ruff: three tiers down the front of the neck, longest at the chest
    for tier, (y, z, L, R, m, sp) in enumerate(((1.0, 0.4, 0.2, 0.062, 9, 1.35), (1.13, 0.48, 0.24, 0.062, 9, 1.4), (1.25, 0.56, 0.24, 0.056, 8, 1.45), (1.36, 0.63, 0.2, 0.046, 7, 1.3))):
        for i in range(m):
            a = (i / (m - 1) * 2 - 1) * sp + r.uniform(-0.05, 0.05)
            lock((0, y + r.uniform(-0.015, 0.015), z), (math.sin(a), -0.22, math.cos(a)), (0.25 * math.sin(a), -1, -0.1 + 0.25 * math.cos(a)), L * r.uniform(0.85, 1.12) * (1 - 0.25 * abs(a) / sp), R)
    # nape: a scruffy crest all the way up
    for i in range(9):
        k = i / 8
        o = (r.uniform(-0.03, 0.03), 1.12 + 0.38 * k, 0.44 + 0.24 * k)
        for sx in (-0.45, 0.45):
            lock(o, (sx + r.uniform(-0.2, 0.2), 0.75, -0.8), (sx * 0.6, -0.35, -0.9), r.uniform(0.11, 0.15), 0.036)
    # cheeks, forelock (it falls over one eye)
    for sx in (-1, 1):
        for i in range(4):
            lock((0, 1.47 - 0.012 * i, 0.72 - 0.02 * i), (sx, -0.25 - 0.18 * i, 0.12 - 0.12 * i), (sx * 0.3, -1, -0.25), r.uniform(0.1, 0.13), 0.034)
    for i in range(5):
        a = (i - 1.6) * 0.32
        lock((0, 1.6, 0.72), (math.sin(a) * 0.7, 1, 0.35), (math.sin(a) + 0.2, -0.15, 1.0), r.uniform(0.1, 0.15), 0.032)
    # belly fringe, elbows, trousers
    for sx in (-1, 1):
        for i in range(6):
            z = -0.22 + i * 0.09
            lock((0, 0.95, z), (sx * 0.62, -1, 0), (sx * 0.15, -1, -0.45), r.uniform(0.07, 0.1), 0.034)
        for i in range(5):
            lock((sx * 0.13, 0.98 - i * 0.055, -0.42), (sx * 0.35, -0.1, -1), (sx * 0.1, -1, -0.22), r.uniform(0.1, 0.13), 0.036)
        # feathered fetlocks: he wears flares
        for (fx, fz) in ((0.15, 0.375), (0.16, -0.505)):
            for i in range(20):
                a = i / 10 * math.tau + (0.3 if i > 9 else 0)
                lock((sx * fx, 0.2 if i > 9 else 0.27, fz), (math.sin(a), 0.0, math.cos(a)), (math.sin(a) * 0.32, -1, math.cos(a) * 0.32 - 0.08), r.uniform(0.11, 0.14), 0.036, 3)
    return remesh(strands(specs, 'locks'), 0.0055, 1, 0.4)


def lock_paint(co, no):
    base = coat_paint(co, no)
    k = np.clip(0.5 + 0.5 * no[:, 2] + 0.25 * fbm(co * np.array([1, 1, 0.2]), 40, 2, 5), 0, 1)
    y = co[:, 2]
    # flares are cream below the dark sock
    base = cmix(base, cmix(CREAM_LO, CREAM, k), sstep(0.27, 0.2, y))
    return base * (0.86 + 0.2 * k)[:, None]


fur = dress(build_fur(), LOCK, lock_paint)


def build_tail():
    r = random.Random(8)
    specs = []
    o = Vector((0, 1.1, -0.585))
    bud = Vector((0, 1.215, -0.70))
    for i in range(46):                                                  # a flag of a tail, straight up
        k = i / 46
        a = i * 2.399
        d = Vector((math.sin(a) * 0.62, 0.1 + 0.9 * k, math.cos(a) * 0.6 - 0.25)).normalized()
        b = o.lerp(bud, 0.35 + 0.75 * k)
        L = r.uniform(0.09, 0.125)
        pts = [b, b + d * L * 0.55, b + d * L * 0.85 + Vector((0, 0.035, 0)), b + d * L + Vector((0, 0.075, 0))]
        specs.append(dict(points=[P(*p) for p in pts], radius=lock_r(0.036), flat=0.8, up=P(*d.orthogonal()), ridges=3, ridge=0.14, seg=10, steps=10))
    core = [ball(0.072, P(*bud), scale=(1, 1, 1.35), sub=3), gtube([tuple(o), tuple(bud)], 0.05, seg=16, steps=6)]
    t = remesh(join([strands(specs, 'tail'), *core], 'tail'), 0.005, 1, 0.4)

    def paint_fn(co, no):
        k = sstep(-0.3, 0.7, -no[:, 1] * 0 + no[:, 2] * 0.5 + 0.5 * fbm(co, 30, 2, 3))
        c = cmix(CREAM_LO, 0xfffaf0, 0.45 + 0.55 * k)
        return cmix(c, COAT, sstep(-0.69, -0.63, -co[:, 1]) * 0.8)
    return dress(t, LOCK, paint_fn)


tail = build_tail()


def build_ear(sx):
    """A long leaf that has given up standing. Hinge at the ear bone."""
    o = Vector((0.12 * sx, 1.6, 0.662))
    tip = Vector((0.39 * sx, 1.535, 0.60))
    ax = (tip - o).normalized()
    up = Vector((0, 0.9, 0.42)).normalized()
    side = ax.cross(up).normalized()
    up = side.cross(ax).normalized()
    rows = []
    for i in range(28):
        u = i / 27
        w = 0.066 * math.sin(math.pi * min(1, 0.12 + u * 0.95)) ** 0.75 * (1 - 0.35 * u) + 0.012 * (1 - u)
        c = o + ax * (tip - o).length * u + Vector((0, 0.035 * math.sin(u * math.pi) - 0.03 * u * u, 0))
        ring = []
        for j in range(24):
            a = j / 24 * math.tau
            y = math.cos(a) * w
            t = math.sin(a) * 0.02 * (1 - 0.4 * u)
            cup = -0.35 * (w - abs(y)) if t > 0 else -0.2 * (w - abs(y))      # hollow toward the front
            ring.append(P(*(c + up * y + side * sx * (t + cup))))
        rows.append(ring)
    e = subsurf(surface(np.array(rows), 'ear'), 1)

    def paint_fn(co, no):
        g = np.stack(game(co), 1) - np.array(o)
        front = no @ np.array(P(*(side * sx)))
        k = np.abs(g @ np.array(up)) / 0.06
        c = cmix(COAT, SADDLE, np.clip(0.4 + 0.5 * fbm(co, 18, 2, 4), 0, 1))
        inner = sstep(0.1, 0.6, front) * sstep(1.0, 0.55, k)
        return cmix(c, 0xeab79a, inner * 0.9)
    return dress(e, FUR, paint_fn)


ears = [build_ear(1), build_ear(-1)]
# a yellow livestock tag: HR's idea
tag = box(0.052, 0.006, 0.062, P(0.29, 1.535, 0.66), rot=(0.1, 0, -0.25), bevel=0.002)
dress(tag, GLOSS, 0xffd21f)
tagt = dress(text('007½', size=0.024, depth=0.002, loc=P(0.29, 1.532, 0.6645), rot=(math.pi / 2 + 0.1, 0, -0.25), bevel=0), SKINM, 0x2a1a10)


def build_jaw():
    j = remesh(join([ball(1, P(0, 1.345, 1.03), scale=(0.082, 0.085, 0.038), sub=3), ball(1, P(0, 1.375, 0.93), scale=(0.075, 0.11, 0.045), sub=3)], 'jaw'), 0.005, 3)
    dress(j, FUR, lambda co, no: cmix(cmix(CREAM_LO, CREAM, 0.7 + 0.5 * fbm(co, 30, 2, 2)), 0x8a4a42, sstep(1.366, 1.376, co[:, 2]) * (game(co)[2] > 0.98)))
    # two teeth that never met a dentist
    th = [box(0.026, 0.012, 0.034, P(sx * 0.0145 + 0.012, 1.378, 1.102), rot=(-0.12, 0, sx * 0.05), bevel=0.005, seg=2) for sx in (-1, 1)]
    th = dress(join(th, 'teeth'), GLOSS, 0xf4e9c4)
    tg = gtube([(0.02, 1.365, 1.0), (0.034, 1.374, 1.08), (0.055, 1.34, 1.135), (0.07, 1.27, 1.14), (0.076, 1.22, 1.125)], curve_r_flat([(0, 0.03), (0.4, 0.034), (0.8, 0.036), (1, 0.014)], 0.3), seg=18, steps=26)
    dress(tg, WET, lambda co, no: cmix(0xe8687a, 0xc9485e, gauss(np.abs(game(co)[0] - 0.045 - 0.1 * (1.36 - co[:, 2])), 0, 0.008)))
    return j, th, tg


def curve_r_flat(tab, k):
    f = curve1(tab)
    return lambda u: (float(f(u)), float(f(u)) * k)


jaw, teeth, tongue = build_jaw()


def build_hooves():
    out, lows = [], []
    for sx in (-1, 1):
        for (hx, hz) in ((0.15, 0.385), (0.16, -0.487)):
            parts = []
            for t in (-1, 1):
                parts.append(ball(1, P(sx * hx + t * 0.036, 0.05, hz + 0.018), scale=(0.048, 0.092, 0.07), rot=(0, 0, t * 0.12), sub=3))
            h = remesh(join(parts, 'hoof'), 0.004, 1)
            warp(h, lambda co: Vector((co.x, co.y, max(co.z, 0.002 + max(0, co.z) * 0.1))))
            out.append(dress(h, HORN, lambda co, no: cmix(0x3b2b28, 0x6d5348, sstep(0.02, 0.09, co[:, 2] + 0.02 * fbm(co, 20, 2, 1)))))
            lows.append(lathe([(0.0, 0.0), (0.078, 0.002), (0.088, 0.03), (0.076, 0.115), (0.0, 0.12)], seg=7, loc=P(sx * hx, 0, hz + 0.014), name='hoof'))
            lows[-1].scale = (1, 1.12, 1)
    return out, lows


hooves, hoof_lows = build_hooves()


# ------------------------------------------------------------------ harness and blanket
Z0, Z1, AMAX = -0.41, 0.17, 1.14
AX_Y = 0.98


def blanket_pt(a, z, off):
    """a: angle from the top of the back toward its left."""
    q, _ = cast((0, AX_Y, z), (math.sin(a), math.cos(a), 0))
    return q + Vector((math.sin(a), math.cos(a), 0)) * off


def smooth_grid(g, n, k=0.5):
    for _ in range(n):
        h = g.copy()
        h[1:-1] += k * ((g[:-2] + g[2:]) / 2 - g[1:-1])
        h[:, 1:-1] += k * ((g[:, :-2] + g[:, 2:]) / 2 - g[:, 1:-1])
        g = h
    return g


def blanket_grid(nz, na, off):
    """Cloth pulled taut over the back: radius from the axis, hollows bridged, never inside the animal."""
    a = np.linspace(-AMAX, AMAX, na)
    zs = np.linspace(Z0, Z1, nz)
    R = np.array([[math.hypot((q := blanket_pt(t, z, 0)).x, q.y - AX_Y) for t in a] for z in zs])
    S = R.copy()
    for _ in range(int(nz * na * 0.05)):
        for ax in (0, 1):
            p = np.pad(S, [(1, 1) if ax == 0 else (0, 0), (0, 0) if ax == 0 else (1, 1)], mode='edge')
            m = (p[:-2] + p[2:]) / 2 if ax == 0 else (p[:, :-2] + p[:, 2:]) / 2
            S = np.maximum(S * 0.5 + m * 0.5, R)
    S = smooth_grid(S[..., None], 3)[..., 0] + off
    return np.stack([S * np.sin(a)[None], AX_Y + S * np.cos(a)[None], np.repeat(zs[:, None], na, 1)], -1)


def build_blanket():
    G = blanket_grid(56, 80, 0.016)
    PB = np.stack([G[..., 0], -G[..., 2], G[..., 1]], -1)
    bl = surface(PB, 'blanket', closed=False, caps=False)
    n = vno(bl)
    if n[:, 2].mean() < 0:
        bl.data.flip_normals()
    bl = subsurf(bl, 1)
    sculpt(bl, lambda co, no: 0.0035 * np.abs(np.sin((co[:, 0] + co[:, 1]) * 34)) ** 0.4 * np.abs(np.sin((co[:, 0] - co[:, 1]) * 34)) ** 0.4)   # quilting
    dress(bl, CLOTH, lambda co, no: cmix(RED_LO, RED, np.clip(0.75 + 0.4 * fbm(co, 8, 2, 2), 0, 1)))
    # fat cream piping all round, a gold line inside it
    edge = [PB[0, j] for j in range(0, 80, 3)] + [PB[i, -1] for i in range(1, 56, 3)] + [PB[-1, j] for j in range(79, -1, -3)] + [PB[i, 0] for i in range(54, 0, -3)]
    ring = loop_smooth([Vector(p) for p in edge], 150)
    pipe = fleece(tube(ring, 0.022, seg=10, closed=True, name='pipe'), 520, 0.012, seed=3, droop=(0, 0, -0.2), voxel=0.005)
    dress(pipe, LOCK, lambda co, no: cmix(0xd8cbb4, TRIM, np.clip(0.6 + 0.5 * no[:, 2], 0, 1)))
    bm = bmesh.new()
    bm.from_mesh(bl.data)
    tree = BVHTree.FromBMesh(bm)

    def drape(ob, off):
        """Wrap something lying flat (x across, y along the spine) round the blanket."""
        def f(co):
            t = co.x / 0.262
            d = Vector((math.sin(t), 0, math.cos(t)))
            c = Vector((0, co.y, AX_Y))
            h = tree.ray_cast(c + d, -d)
            return h[0] + d * (off + co.z) if h[0] is not None else co
        return warp(apply(ob), f)

    deco = []
    # read from behind: HOW'S MY FLYING?
    for s, size, z in (("HOW'S MY", 0.074, -0.165), ('FLYING?', 0.086, -0.258)):
        t = densify(text(s, size=size, depth=0.006, loc=P(0, 0, z), rot=(0, 0, math.pi), bevel=0.001, res=2), 0.02)
        deco.append(dress(drape(t, 0.004), CLOTH, 0xffd977))
    # a gold star over the withers end
    st = [(math.cos(i / 10 * math.tau + math.pi / 2) * (0.03 if i % 2 else 0.074), math.sin(i / 10 * math.tau + math.pi / 2) * (0.03 if i % 2 else 0.074)) for i in range(10)]
    star = slab(st, 0.008, bevel=0.002, seg=1, name='star')
    star.rotation_euler = (math.pi / 2, 0, 0)
    apply(star)
    star.location = P(0, 0, -0.02)
    deco.append(dress(drape(densify(star, 0.02), 0.004), CLOTH, 0xffd977))
    # a patch: this blanket has been in incidents
    pt = drape(densify(box(0.085, 0.075, 0.004, P(-0.19, 0, 0.02), rot=(0, 0, 0.3), bevel=0.001), 0.015), 0.003)
    deco.append(dress(pt, CLOTH, 0x2f7d5a))
    fine = blanket_grid(55, 81, 0.02)
    low = fine[::9, ::8]
    lo = surface(np.stack([low[..., 0], -low[..., 2], low[..., 1]], -1), 'blanket_low', closed=False, caps=False)
    if vno(lo)[:, 2].mean() < 0:
        lo.data.flip_normals()
    lp = [ring[i] for i in range(0, 150, 6)]
    lo2 = tube(lp, 0.026, seg=4, closed=True, name='pipe_low')
    return [bl, pipe, *deco], [lo, lo2]


blanket, blanket_lows = build_blanket()


def strap_ring(centre, u, v, a0, a1, w, off, n, axis, thick=0.007, name='strap', closed=False, seg=8):
    """A flat strap lying on the hide round `centre`: width w along `axis`."""
    ax = Vector(axis).normalized()
    N = n if closed else n + 1
    rows = []
    for i in range(N):
        a = a0 + (a1 - a0) * i / n
        q = around(centre, u, v, a, off)
        o = (Vector(u) * math.cos(a) + Vector(v) * math.sin(a)).normalized()
        row = []
        for j in range(seg):
            b = j / seg * math.tau
            row.append(P(*(q + ax * (w * abs(math.cos(b)) ** 0.5 * math.copysign(1, math.cos(b))) + o * thick * math.sin(b))))
        rows.append(row)
    pts = np.array(rows)
    if closed:
        for _ in range(3):
            pts = pts * 0.5 + 0.25 * (np.roll(pts, 1, 0) + np.roll(pts, -1, 0))
        pts = np.concatenate([pts, pts[:1]], 0)
        return weld(surface(pts, name, caps=False), 1e-5)
    return surface(pts, name)


def build_harness():
    highs, lows, gold = [], [], []
    C, U, V = (0, 1.06, 0.42), (0, -0.78, 0.62), (1, 0, 0)          # collar plane; angle 0 = bottom front
    axis = (0, 0.62, 0.78)
    CR = 0.03

    def collar_loop(n, off):
        pts = [around(C, U, V, i / n * math.tau, off) for i in range(n)]
        for _ in range(3):
            pts = [pts[i] * 0.5 + (pts[i - 1] + pts[(i + 1) % n]) * 0.25 for i in range(n)]
        return pts
    loop = collar_loop(48, 0.034)
    hi = tube([P(*p) for p in loop], (0.036, 0.036), seg=16, closed=True, name='collar')
    dress(hi, LEATH, lambda co, no: cmix(0x8e1a28, RED, sstep(-0.4, 0.7, no[:, 2] + 0.4 * fbm(co, 14, 2, 2))))
    highs.append(hi)
    piping = tube([P(*(Vector(p) + Vector(axis) * 0.034)) for p in loop], 0.0075, seg=8, closed=True, name='cpipe')
    piping2 = tube([P(*(Vector(p) - Vector(axis) * 0.034)) for p in loop], 0.0075, seg=8, closed=True, name='cpipe')
    highs += [dress(o, THREAD, 0xffd977) for o in (piping, piping2)]
    low_loop = collar_loop(48, 0.034)[::3]
    lows.append(tube([P(*p) for p in low_loop], (0.041, 0.039), seg=6, closed=True, name='collar_low'))
    # bells: fat sleigh bells on the lower half
    for i, a in enumerate((-1.25, -0.62, 0.0, 0.62, 1.25)):
        q = around(C, U, V, a, 0.075 + 0.055 * math.cos(a) ** 2) + Vector((0, -0.03, 0.012))
        R = 0.052 if i == 2 else 0.043
        gold.append(uvball(R, P(*q), scale=(1, 1, 1.02), u=8, v=5, name='bell'))
        gold.append(torus(R * 1.0, R * 0.13, P(*q), seg=8, ring=3))
    # girth strap
    g = strap_ring((0, 0.96, -0.02), (0, 1, 0), (1, 0, 0), AMAX - 0.1, math.tau - AMAX + 0.1, 0.026, 0.006, 40, (0, 0, 1), name='girth')
    highs.append(dress(g, LEATH, lambda co, no: cmix(LEATHER, 0xa05236, 0.5 + 0.5 * fbm(co, 16, 2, 1))))
    lows.append(strap_ring((0, 0.96, -0.02), (0, 1, 0), (1, 0, 0), AMAX - 0.1, math.tau - AMAX + 0.1, 0.027, 0.007, 12, (0, 0, 1), name='girth_low', seg=4, thick=0.009))
    # breast strap to the hitch rings (the traces pull from here)
    for sx in (-1, 1):
        q, _ = cast((0, 1.0, 0.36), (sx, 0, 0))
        gold.append(torus(0.034, 0.009, P(*(q + Vector((sx * 0.02, 0, 0)))), rot=(0, math.pi / 2, 0), seg=8, ring=3))
        q2, _ = cast((0, 0.98, -0.02), (sx, -0.1, 0))
        gold.append(box(0.012, 0.062, 0.05, P(*(q2 + Vector((sx * 0.012, 0, 0)))), bevel=0.006, seg=1))
    # bridle: noseband, cheek straps, brow band
    n1 = dict(centre=(0, 1.455, 0.965), u=(0, 1, 0.35), v=(1, 0, 0), axis=(0, -0.35, 1))
    hb = strap_ring(n1['centre'], n1['u'], n1['v'], 0, math.tau, 0.016, 0.004, 40, n1['axis'], name='noseband', closed=True)
    lb = strap_ring(n1['centre'], n1['u'], n1['v'], 0, math.tau, 0.017, 0.006, 12, n1['axis'], name='noseband_low', closed=True, seg=4, thick=0.008)
    highs.append(hb)
    lows.append(lb)
    for sx in (-1, 1):
        pts = []
        for (y, z, dy, dz) in ((1.47, 0.965, 0, 0), (1.485, 0.9, -0.3, 0), (1.5, 0.8, -0.35, 0), (1.56, 0.72, 0.1, 0), (1.62, 0.7, 0.6, 0)):
            q, _ = cast((0, y, z), (sx, dy, dz))
            pts.append(q + Vector((sx * 0.005, 0, 0)))
        highs.append(gtube(pts, (0.0055, 0.013), seg=8, steps=30, name='cheek'))
        lows.append(gtube(pts, (0.007, 0.014), seg=4, steps=7, name='cheek_low'))
        q, _ = cast((0, 1.47, 0.965), (sx, 0, 0))
        gold.append(torus(0.026, 0.0075, P(*(q + Vector((sx * 0.012, -0.012, 0)))), rot=(0, math.pi / 2, 0), seg=7, ring=3))
    for o in highs[-3:]:
        dress(o, LEATH, lambda co, no: cmix(0x8e1a28, RED, 0.5 + 0.5 * fbm(co, 16, 2, 1)))
    return highs, lows, gold


harness, harness_lows, gold_parts = build_harness()


# ------------------------------------------------------------------ eyes
def build_eyes(lead):
    highs, lows = [], []
    for sx in (-1, 1):
        c = P(sx * EYE[0], EYE[1], EYE[2])
        hi = apply(uvball(ER, c, u=200, v=130))
        g = np.array(PV((sx * 0.52, -0.1 if not lead else 0.02, 1)).normalized())
        cc = np.array(c)
        pr, ir = (0.15, 0.5) if lead else (0.36, 0.66)

        def fn(co, no, g=g, cc=cc, pr=pr, ir=ir):
            n = (co - cc) / ER
            ang = np.arccos(np.clip(n @ g, -1, 1))
            c = cmix(0xfbf4e6, 0xe5a392, sstep(0.8, 1.45, ang) * 0.8)
            if lead:                                                     # no sleep since the incident
                t = np.arctan2(n[:, 2], n[:, 0])
                vein = (np.sin(t * 9 + 5 * ang) > 0.93) & (ang > ir + 0.12)
                c = np.where(vein[:, None], np.array(lin(0xd0503f)), c)
            c = np.where((ang < ir)[:, None], cmix(0xc27a2c, 0x6a3713, sstep(pr, ir, ang)), c)
            c = np.where((ang < pr)[:, None], np.array(lin(0x140d0a)), c)
            c = np.where(((ang > ir - 0.05) & (ang < ir + 0.03))[:, None], np.array(lin(0x3a1f10)), c)
            gl = n @ (np.array(P(0.35 * 1, 0.5, 0.95)) / np.linalg.norm([0.35, 0.5, 0.95]))
            return np.where((gl > 0.984)[:, None], np.array([1.0, 1.0, 1.0]), c)
        highs.append(dress(hi, EYEM, fn))
        lows.append(apply(uvball(ER, c, u=9, v=6)))
    lo = join(lows, 'eyes')
    lo['texel'] = 2.2
    return highs, lo


def build_lids():
    highs, lows = [], []
    for sx in (-1, 1):
        c = P(sx * EYE[0], EYE[1], EYE[2])
        hi = lune(c, ER * 1.1, 14, 130, half=1.0, nu=36, nv=30, thick=0.006)
        rim = [Vector(c) + Vector((math.cos(t) * ER * 1.09, -math.sin(t) * math.cos(math.radians(14)) * ER * 1.09, math.sin(t) * math.sin(math.radians(14)) * ER * 1.09)) for t in np.linspace(0.05, math.pi - 0.05, 22)]
        lash = tube(rim, 0.0058, seg=8, steps=30, name='lash')
        highs.append(dress(hi, FUR, lambda co, no: cmix(0x8a5530, COAT, sstep(1.56, 1.63, co[:, 2]))))
        highs.append(dress(lash, THREAD, 0x40261a))
        lows.append(lune(c, ER * 1.1, 14, 130, half=1.0, nu=7, nv=4, thick=0.006, name='lid'))
    lo = join(lows, 'lids')
    lo['texel'] = 1.4
    return highs, lo


eyes_p_hi, eyes_p = build_eyes(False)
eyes_l_hi, eyes_l = build_eyes(True)
lids_hi, lids_low = build_lids()

# ------------------------------------------------------------------ antlers
BEAM = [(0.07, 1.635, 0.70), (0.15, 1.78, 0.61), (0.32, 1.93, 0.52), (0.47, 2.12, 0.52), (0.52, 2.33, 0.63), (0.47, 2.47, 0.78)]
TINES = [   # start fraction is baked into the points; r0, r1
    ([(0.095, 1.7, 0.67), (0.12, 1.77, 0.83), (0.11, 1.88, 0.95)], 0.036, 0.018),                  # brow
    ([(0.27, 1.88, 0.545), (0.25, 2.03, 0.44), (0.27, 2.17, 0.38)], 0.033, 0.014),
    ([(0.4, 2.02, 0.515), (0.35, 2.2, 0.53), (0.35, 2.36, 0.58)], 0.033, 0.014),
    ([(0.47, 2.12, 0.52), (0.58, 2.22, 0.45), (0.605, 2.36, 0.45)], 0.033, 0.014),
    ([(0.52, 2.31, 0.62), (0.6, 2.42, 0.63), (0.625, 2.54, 0.68)], 0.03, 0.013),
]


def antler(sx, skip=(), bite=(), cutoff=1.0):
    """(high parts, low parts, far parts) of one antler. skip: tines left out; bite: tines with a chewed end; cutoff: where the beam snaps (0..1)."""
    hi, lo, far = [], [], []

    def branch(pts, r0, r1, chewed, seg=7, steps=5):
        pts = [Vector((p[0] * sx, p[1], p[2])) for p in pts]
        tip = lambda u: math.sqrt(max(0.05, 1 - (max(0, u - 0.88) / 0.12) ** 2))
        rf = (lambda u: r0 * (1 - 0.22 * u)) if chewed else (lambda u: (r0 + (r1 - r0) * u ** 1.2) * tip(u))
        h = gtube(pts, rf, seg=20, steps=36, name='tine')
        end = pts[-1]
        if chewed:
            d = (pts[-1] - pts[-2]).normalized()
            rng = random.Random(int(end.y * 1000))
            sd = d.orthogonal().normalized()
            for k in range(4):                                          # tooth marks
                t = k / 4 * math.tau + rng.random()
                o = end + (sd * math.cos(t) + d.cross(sd) * math.sin(t)) * r0 * 0.75 - d * r0 * rng.uniform(-0.2, 1.3)
                h = cut(h, ball(r0 * 0.55, P(*o), sub=3))
        apply(h)
        ends = np.array(P(*end))
        ca, cb = np.array(P(*pts[0])), r0

        def fn(co, no):
            d = np.linalg.norm(co - ends, axis=1)
            y = co[:, 2]
            c = cmix(BONE_LO, BONE, np.clip(sstep(1.6, 1.95, y) * 0.75 + 0.25 + 0.3 * fbm(co, 16, 3, 2), 0, 1))
            if chewed:
                return cmix(c, PITH, sstep(r0 * 1.25, r0 * 0.7, d))
            return cmix(c, PITH, sstep(0.09, 0.02, d) * 0.7)
        hi.append(dress(h, BONEM, fn))
        lo.append(gtube(pts, lambda u: rf(u) * 1.04 + (0.003 if u > 0.95 and not chewed else 0), seg=seg, steps=steps, name='tine_low'))
        far.append(gtube(pts, lambda u: rf(u) * 1.25, seg=4 if seg > 5 else 3, steps=5 if seg > 5 else 3, name='tine_far'))
    beam = _catmull([Vector(p) for p in BEAM], 24)
    n = max(4, int(round(24 * cutoff)))
    branch(beam[:n:3] + ([beam[n - 1]] if (n - 1) % 3 else []), 0.052, 0.019 if cutoff >= 1 else 0.036, cutoff < 1, 7, max(4, int(9 * cutoff)))
    for i, (pts, r0, r1) in enumerate(TINES):
        if i in skip:
            continue
        if i in bite:
            pts = pts[:2] + [Vector(pts[1]).lerp(Vector(pts[2]), 0.45)]
        branch(pts, r0 * 1.05, r1, i in bite, 5, 5)
    for q in ([Vector((sx * 0.068, 1.65, 0.70))]):                          # the burr
        b = torus(0.052, 0.017, P(*q), rot=(0.4, 0, 0), seg=30, ring=10)
        sculpt(apply(b), lambda co, no: 0.006 * fbm(co, 60, 2, 1))
        hi.append(dress(b, BONEM, BONE_LO))
        lo.append(torus(0.052, 0.019, P(*q), rot=(0.4, 0, 0), seg=8, ring=4))
    return hi, lo, far


def kit_a():
    """The chewer: two tips gone, and a bauble nobody has told him about."""
    h1, l1, f1 = antler(1, bite=(3,))
    h2, l2, f2 = antler(-1, bite=(2, 4))
    q = Vector((0.605, 2.36, 0.45)).lerp(Vector((0.58, 2.22, 0.45)), 0.75)
    b = uvball(0.062, P(q.x, q.y - 0.15, q.z), u=40, v=28)
    dress(b, GLOSS, lambda co, no: cmix(0x1f8fd6, 0xf4f7fb, (np.abs(np.sin((co[:, 2]) * 60)) > 0.86).astype(float) * 0.9))
    s = gtube([(q.x, q.y + 0.02, q.z), (q.x, q.y - 0.09, q.z)], 0.004, seg=6, steps=3)
    dress(s, THREAD, 0xe9e2d2)
    cap_ = dress(cyl(0.018, 0.022, P(q.x, q.y - 0.086, q.z), seg=16, bevel=0.003), GLOSS, 0xf2b441)
    lo = [uvball(0.063, P(q.x, q.y - 0.15, q.z), u=9, v=7), gtube([(q.x, q.y + 0.02, q.z), (q.x, q.y - 0.1, q.z)], 0.006, seg=3, steps=2)]
    return h1 + h2 + [b, s, cap_], l1 + l2 + lo, [], f1 + f2 + [uvball(0.07, P(q.x, q.y - 0.15, q.z), u=5, v=4)]


def kit_b():
    """Went through somebody's garden: the fairy lights came along."""
    h1, l1, f1 = antler(1, bite=(4,))
    h2, l2, f2 = antler(-1, skip=(1,))
    cols = (0xff3b30, 0xffc233, 0x39d98a, 0x3aa0ff, 0xff5fb3)
    bulbs, hi, lo = [], [], []
    k = 0
    beam = _catmull([Vector(p) for p in BEAM], 60)

    def wind(sx, u0, u1, turns, m):
        pts = []
        for i in range(m):
            u = u0 + (u1 - u0) * i / (m - 1)
            j = min(58, int(u * 58))
            c = beam[j]
            t = (beam[j + 1] - c).normalized()
            s = t.cross(Vector((0, 0, 1))).normalized()
            w = t.cross(s)
            a = u * turns * math.tau
            q = c + (s * math.cos(a) + w * math.sin(a)) * 0.056
            pts.append(Vector((q.x * sx, q.y, q.z)))
        return pts
    pa = wind(1, 0.95, 0.1, 5, 34)
    pb = wind(-1, 0.12, 0.8, 4, 28)
    mid = [Vector((0.09, 1.76, 0.6)), Vector((0.0, 1.71, 0.56)), Vector((-0.08, 1.76, 0.6))]
    tailp = [pb[-1] + Vector((-0.05, -0.12, -0.08)), pb[-1] + Vector((-0.07, -0.3, -0.16)), pb[-1] + Vector((-0.02, -0.45, -0.2))]
    path = pa + mid + pb + tailp
    wire = gtube(path, 0.0065, seg=8, steps=260, name='wire')
    hi.append(dress(wire, GLOSS, 0x1f6b43))
    lo.append(gtube(path, 0.0085, seg=3, steps=52, name='wire_low'))
    for i in range(1, len(path), 4):
        c = path[i]
        bulbs.append(paint(uvball(0.027, P(c.x, c.y + 0.012, c.z), scale=(1, 1, 1.35), u=5, v=3, name='bulb'), mat('T_bulb'), cols[k % 5]))
        k += 1
    return h1 + h2 + hi, l1 + l2 + lo, bulbs, f1 + f2


def kit_c():
    """Somebody's stocking, still on the branch it was taken with."""
    h1, l1, f1 = antler(1, skip=(3,), bite=(0,))
    h2, l2, f2 = antler(-1, bite=(1,))
    c = Vector((-0.6, 2.3, 0.45))
    path = [c + Vector((0, 0.1, 0)), c + Vector((-0.005, -0.02, -0.02)), c + Vector((-0.01, -0.17, -0.05)), c + Vector((-0.012, -0.23, 0.0)), c + Vector((-0.01, -0.24, 0.09))]
    rad = curve_r([(0, 0.058), (0.2, 0.054), (0.65, 0.05), (0.8, 0.054), (1, 0.034)])
    sock = remesh(gtube(path, rad, seg=28, steps=44, name='sock'), 0.004, 2)
    sculpt(sock, lambda co, no: 0.004 * fbm(co, 14, 2, 4))
    dress(sock, CLOTH, lambda co, no: cmix(0x2f9a62, 0xf6efe0, (np.sin(co[:, 2] * 105) > 0).astype(float)))
    cuff = dress(fleece(torus(0.056, 0.02, P(*(c + Vector((0, 0.085, 0)))), seg=24, ring=8), 90, 0.012, seed=6), LOCK, TRIM)
    lo = [gtube(path, lambda u: rad(u) * 1.04, seg=7, steps=9, name='sock_low'), torus(0.056, 0.027, P(*(c + Vector((0, 0.085, 0)))), seg=8, ring=4)]
    return h1 + h2 + [sock, cuff], l1 + l2 + lo, [], f1 + f2 + [gtube(path, lambda u: rad(u) * 1.15, seg=4, steps=4, name='sock_far')]


def on_hide(points, w, off, n=24, name='strip', thick=None, low=False):
    """A ribbon through (x, y) points seen from the front, laid on the face."""
    q = _catmull([Vector((a, b, 0)) for a, b in points], n)
    rows = []
    for i, p in enumerate(q):
        t = (q[min(n - 1, i + 1)] - q[max(0, i - 1)]).normalized()
        s = Vector((-t.y, t.x, 0))
        ww = w(i / (n - 1)) if callable(w) else w
        row = []
        for k in ((-1, 0, 1) if low else (-1, -0.5, 0, 0.5, 1)):
            x, y = p.x + s.x * ww * k, p.y + s.y * ww * k
            h = TREE.ray_cast(Vector(P(x, y, 2)), Vector((0, 1, 0)))
            row.append(tuple(h[0] + h[1] * off) if h[0] is not None else P(x, y, 0.9))
        rows.append(row)
    s = surface(np.array(rows), name, closed=False, caps=False)
    if vno(s)[:, 1].mean() > 0:
        s.data.flip_normals()
    return s


def kit_lead():
    """The one with the nose. Left antler whole; the right one snapped, splinted with a candy cane and a lot of tape."""
    h1, l1, f1 = antler(1, bite=(2,))
    h2, l2, f2 = antler(-1, skip=(2, 3, 4), cutoff=0.5)
    hi, lo = [], []
    a, b = Vector((-0.2, 1.80, 0.53)), Vector((-0.37, 2.24, 0.44))
    m = a.lerp(b, 0.5)
    hook = [a, a.lerp(b, 0.4), a.lerp(b, 0.8), b, b + Vector((0.0, 0.11, 0.01)), b + Vector((-0.09, 0.15, 0.01)), b + Vector((-0.155, 0.08, 0.01)), b + Vector((-0.15, 0.0, 0.01))]
    cane = gtube(hook, 0.03, seg=24, steps=90, name='cane')
    ax = np.array(PV(b - a).normalized())
    dress(cane, GLOSS, lambda co, no: cmix(0xfbf6ee, 0xdb1f36, (np.sin(((co @ ax) + 0.5 * co[:, 0]) * 62) > 0.05).astype(float)))
    hi.append(cane)
    lo.append(gtube(hook, 0.031, seg=6, steps=13, name='cane_low'))
    d = (b - a).normalized()
    beam = _catmull([Vector((-p[0], p[1], p[2])) for p in BEAM], 60)
    for k in (0.08, 0.21, 0.34):                                                    # duct tape, generously
        c = a.lerp(b, k)
        near = min(beam[:31], key=lambda q: (q - c).length)
        cc = (c + near) / 2
        s = near - c
        r1 = s.length / 2 + 0.042
        rot = Vector((0, 0, 1)).rotation_difference(PV(d)).to_euler()
        t = cyl(1, 0.075, P(*cc), rot=rot, seg=40, bevel=0)
        t.scale = (r1, max(0.046, r1 * 0.72), 1)
        apply(t)
        sculpt(t, lambda co, no: 0.003 * fbm(co, 40, 2, 3))
        hi.append(dress(t, SKINM, lambda co, no: cmix(0x9aa3b0, 0xc6ccd6, 0.5 + 0.7 * fbm(co * np.array([1, 1, 4]), 30, 2, 1))))
        t2 = cyl(1, 0.078, P(*cc), rot=rot, seg=7, bevel=0)
        t2.scale = (r1 * 1.03, max(0.046, r1 * 0.72) * 1.03, 1)
        lo.append(apply(t2))
    # the scar: down through the brow and out over the cheek (his left)
    for pts in ([(0.052, 1.70), (0.075, 1.665), (0.092, 1.63)], [(0.122, 1.512), (0.128, 1.49), (0.126, 1.462)]):
        band = on_hide(pts, 0.017, 0.0035)
        dress(band, SKINM, lambda co, no: np.tile(np.array(lin(0xe39a86)), (len(co), 1)))
        line = on_hide(pts, 0.004, 0.0055)
        dress(line, SKINM, 0xa8423c)
        hi += [band, line]
        q = _catmull([Vector((x, y, 0)) for x, y in pts], 9)
        for i in range(1, 8, 2):
            t = (q[i + 1] - q[i - 1]).normalized()
            s = Vector((-t.y, t.x, 0)) * 0.014
            hi.append(dress(on_hide([(q[i].x - s.x, q[i].y - s.y), (q[i].x + s.x, q[i].y + s.y)], 0.002, 0.007, 5), THREAD, 0x3a2018))
        lo.append(on_hide(pts, 0.019, 0.005, 5, 'scar_low', low=True))
    return h1 + h2 + hi, l1 + l2 + lo, [], f1 + f2 + [gtube(hook, 0.038, seg=3, steps=9, name='cane_far')]


KITS = {'a': kit_a(), 'b': kit_b(), 'c': kit_c(), 'lead': kit_lead()}
nose_hi = dress(sculpt(ball(1, P(0, 1.446, 1.135), scale=(0.07, 0.05, 0.05), sub=4), lambda co, no: 0.002 * fbm(co, 40, 2, 2)), WET, 0x3a2622)
nose_lo = uvball(1, P(0, 1.446, 1.135), scale=(0.071, 0.051, 0.051), u=10, v=7)

SHARED_HI = [hide, fur, tail, *ears, tag, tagt, jaw, teeth, tongue, *hooves, *blanket, *harness, *lids_hi]
for n_, c_, d_ in (('hitch', (0, 1.0, 0.36), (1, 0, 0)), ('collar top', (0, 1.06, 0.42), (0, 0.78, -0.62)), ('bit', (0, 1.47, 0.965), (1, 0, 0)), ('rump', (0, 1.0, -0.4), (0, 0, -1))):
    print('NOTE %s at %s' % (n_, tuple(round(v, 3) for v in cast(c_, d_)[0])))
gold = join(gold_parts, 'gold')
paint(gold, mat('T_gold'), GOLD)
print('NOTE high model built: %d k triangles' % (sum(tri_count(o) for o in SHARED_HI) // 1000), flush=True)

if HIGH_ONLY:
    every = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    look = next((k for k in ('b', 'c', 'lead') if k in A), 'a')
    show = SHARED_HI + [gold] + KITS[look][0] + KITS[look][2] + (eyes_l_hi if look == 'lead' else eyes_p_hi + [nose_hi])
    for o in every:
        o.hide_render = o not in show
    preview('hero_deer_high', show, views=((-30, 8), (75, 6), (180, 25), (-155, 30)), res=720, samples=40)
    preview('hero_deer_face', show, views=((0, 4), (-42, 6)), res=800, samples=48, focus=P(0, 1.55, 0.85), dist=0.3)
    sys.exit(0)

# ------------------------------------------------------------------ the light model
hide_low = low_of([hide], 0.011, 2450, 1, 'hide', soft=[fur], soft_voxel=0.013, soft_relax=5, soft_inflate=0.001)
tail_low = low_of([tail], 0.011, 170, 2, 'tail')
ear_lows = [low_of([e], 0.007, 80, 1, 'ear') for e in ears]
tag_low = box(0.054, 0.009, 0.064, P(0.29, 1.535, 0.66), rot=(0.1, 0, -0.25), bevel=0)
tag_low['texel'] = 1.6
jaw_low = low_of([jaw], 0.007, 110, 1, 'jaw')
teeth_low = low_of([teeth], 0.003, 36, 0, 'teeth')
tongue_low = gtube([(0.02, 1.365, 1.0), (0.034, 1.374, 1.08), (0.055, 1.34, 1.135), (0.07, 1.27, 1.14), (0.076, 1.22, 1.125)], curve_r_flat([(0, 0.03), (0.4, 0.034), (0.8, 0.036), (1, 0.014)], 0.34), seg=6, steps=7, name='tongue_low')
hoof_low = join(hoof_lows, 'hooves')
hoof_low['texel'] = 0.5
blanket_low = blanket_lows[0]
blanket_low['texel'] = 1.9
pipe_low = blanket_lows[1]
harness_low = join(harness_lows, 'harness')
jaw_low['texel'] = 1.1

parts = {
    'hide': (hide_low, [hide, fur], 0.03), 'tail': (tail_low, [tail], 0.03), 'earL': (ear_lows[0], [ears[0]], 0.012), 'earR': (ear_lows[1], [ears[1]], 0.012),
    'tag': (tag_low, [tag, tagt], 0.006), 'jaw': (jaw_low, [jaw], 0.012), 'teeth': (teeth_low, [teeth], 0.006), 'tongue': (tongue_low, [tongue], 0.008),
    'hooves': (hoof_low, hooves, 0.03), 'blanket': (blanket_low, blanket, 0.024), 'pipe': (pipe_low, blanket[1:2], 0.02),
    'harness': (harness_low, harness, 0.012), 'lids': (lids_low, lids_hi, 0.005), 'eyes_p': (eyes_p, eyes_p_hi, 0.004), 'eyes_l': (eyes_l, eyes_l_hi, 0.004),
    'nose': (nose_lo, [nose_hi], 0.006),
}
for k, (hi, lo, _, _) in KITS.items():
    j = join(lo, 'ant_' + k)
    j['texel'] = 0.52
    parts['ant_' + k] = (j, hi, 0.014)
for n, (o, _, _) in parts.items():
    o.name = o.data.name = n
    print('NOTE low %s: %d tris' % (n, tri_count(o)), flush=True)
names = list(parts)
lows = unwrap_parts([parts[n][0] for n in names])
L = dict(zip(names, lows))
common = [h for n in names if not n.startswith('ant_') and n not in ('eyes_l', 'nose') for h in parts[n][1]]
L['hide']['ao'] = 0.8
L['pipe']['ao'] = L['tail']['ao'] = 0.5
baked = bake_parts([(L[n], parts[n][1], parts[n][2], common) for n in names], SIZE, samples=6 if DRAFT else 12)


def grade(c):
    return np.clip(c, 0, 1)


skin_mat = atlas_material('deer', baked, SIZE, occlusion=0.45, occ_tint=(0.72, 0.6, 0.62), grade=grade, dump=os.path.join(SHOTS, 'hero_deer_atlas.png'))
for n in skin_mat.node_tree.nodes:                     # detail lives in the colour; the other two can be half size
    if n.type == 'TEX_IMAGE' and not n.image.name.endswith('_color') and SIZE > 512:
        n.image.scale(SIZE // 2, SIZE // 2)
        n.image.pack()
for n in names:
    wear(L[n], skin_mat)

# ------------------------------------------------------------------ skinning
rig = rig_from(BONES)


def near_line(p, a, b):
    t = max(0.0, min(1.0, (p - a).dot(b - a) / (b - a).length_squared))
    return (p - a.lerp(b, t)).length


def w_hide(co):
    p = Vector(co)
    x, y, z = p.x, p.z, -p.y
    s = 'L' if x > 0 else 'R'
    out = {}
    front = z > -0.08
    ids = ('f1', 'f2', 'f3') if front else ('h1', 'h2', 'h3')
    js = [(n + s, J[n + s]) for n in ids]
    w = chain(p, 'body', js, (0.13 if front else 0.15, 0.055, 0.035))
    if y > 0.66:
        d = near_line(p, js[0][1] + Vector((0, 0, 0.12)), js[1][1])
        m = 1 - ramp(d, 0.12 if front else 0.17, 0.2 if front else 0.27)
        m *= ramp(abs(x), 0.0, 0.07)
        w = {k: v * m for k, v in w.items()}
        w['body'] = w.get('body', 0) + 1 - m
    # neck and head
    if z > 0.25 and y > 0.85:
        ax = (J['head'] - J['neck']).normalized()
        kn = ramp((p - J['neck']).dot(ax), -0.05, 0.2)
        kh = ramp((p - J['head']).dot(PV((0, 0.62, 0.78)).normalized()), -0.09, 0.06)
        kr = 0.75 * ramp(z, 0.5, 0.66) * (1 - ramp(y, 1.02, 1.24))
        base = {k: v * (1 - kn) * (1 - kr) for k, v in w.items()}
        base['ruff'] = kr * (1 - kn)
        base['neck'] = kn * (1 - kh)
        base['head'] = kn * kh
        w = base
    return w


def w_blanket(co):
    k = 1 - ramp(-co.y, -0.42, -0.2)
    return {'body': 1 - 0.75 * k, 'flap': 0.75 * k}


def w_harness(co):
    if -co.y > 0.8 or (co.z > 1.36 and -co.y > 0.66):               # the noseband dips below the collar's top
        return {'head': 1.0}
    return {'body': 1.0}


def w_gold(co):
    y, z = co.z, -co.y
    if y > 1.36 and z > 0.7:
        return {'head': 1.0}
    if z > 0.44:
        return {'bells': 1.0}
    return {'body': 1.0}


def side(a, b):
    return lambda co: a if co.x > 0 else b


def w_hoof(co):
    return ('f3' if -co.y > 0 else 'h3') + ('L' if co.x > 0 else 'R')


def dictw(f):
    return lambda co: {f(co): 1.0}


weights(L['hide'], w_hide)
weights(L['tail'], 'tail')
weights(L['earL'], 'earL')
weights(L['earR'], 'earR')
weights(L['tag'], 'earL')
weights(L['jaw'], 'jaw')
weights(L['teeth'], 'jaw')
weights(L['tongue'], 'tongue')
weights(L['hooves'], dictw(w_hoof))
weights(L['blanket'], w_blanket)
weights(L['pipe'], w_blanket)
weights(L['harness'], w_harness)
weights(L['lids'], dictw(side('lidL', 'lidR')))
for n in ('eyes_p', 'eyes_l', 'nose', *('ant_' + k for k in KITS)):
    weights(L[n], 'head')
weights(gold, w_gold)


def clone(o, tris, name):
    """A cheap far version: collapsed, atlas UVs and weights kept."""
    c = decimate(copy(o), tris)
    c.name = c.data.name = name
    return smooth(c, 180)


FAR = {'hide': 420, 'tail': 26, 'earL': 14, 'earR': 14, 'hooves': 48, 'blanket': 44, 'pipe': 60, 'harness': 70}
body_far = join([clone(L[n], t, n + '_f') for n, t in FAR.items()], 'coat_far')
kits = []


def borrow_uv(o, src):
    """Give every face of a crude far part the texel of the nearest face of the detailed one."""
    sm, om = src.data, o.data
    tree = BVHTree.FromPolygons([v.co[:] for v in sm.vertices], [tuple(p.vertices) for p in sm.polygons])
    uvs = sm.uv_layers[0].data
    for u in list(om.uv_layers):
        om.uv_layers.remove(u)
    lay = om.uv_layers.new(name='UVMap').data
    for p in om.polygons:
        i = tree.find_nearest(p.center)[2]
        q = sm.polygons[i].loop_indices
        uv = sum((Vector(uvs[l].uv) for l in q), Vector((0, 0))) / len(q)
        for l in p.loop_indices:
            lay[l].uv = uv
    return o


for k, (_, _, bulbs, crude) in KITS.items():
    far = borrow_uv(join(crude, 'kit_%s_far' % k), L['ant_' + k])
    wear(far, skin_mat)
    weights(far, 'head')
    face = [copy(L['eyes_l'])] if k == 'lead' else [copy(L['eyes_p']), copy(L['nose'])]
    kits.append(join([L['ant_' + k], *face], 'kit_' + k))
    kits.append(far)
    if bulbs:
        bl = join(bulbs, 'bulbs_' + k)
        weights(bl, 'head')
        kits.append(bl)
for n in ('eyes_p', 'eyes_l', 'nose'):
    bpy.data.objects.remove(L[n])
body = join([L[n] for n in names if n not in ('eyes_p', 'eyes_l', 'nose') and not n.startswith('ant_')], 'coat')
ao([gold], distance=0.3, strength=0.5, floor=False)
out = [body, body_far, gold, *kits]
for o in out:
    skin(o, rig)
    print('NOTE %s: %d tris' % (o.name, tri_count(o)), flush=True)

keep = set(out) | {rig}
for o in list(bpy.context.scene.objects):
    if o not in keep and o.type == 'MESH':
        bpy.data.objects.remove(o)
by = {o.name: o for o in out}


def only(*ns):
    for o in out:
        o.hide_render = o.name not in ns
    return [by[n] for n in ns]


preview('hero_deer', only('coat', 'gold', 'kit_a'), views=((-30, 8), (75, 6), (180, 25), (-155, 30)), res=720, samples=32)
preview('hero_deer_lead', only('coat', 'gold', 'kit_lead'), views=((0, 4), (-42, 6)), res=800, samples=32, focus=P(0, 1.55, 0.85), dist=0.3)
preview('hero_deer_far', only('coat_far', 'kit_b_far', 'bulbs_b'), views=((-30, 8), (180, 25)), res=480, samples=24)
for o in out:
    o.hide_render = False
export_hero('hero_deer', [rig])
