"""
Santa: a big tired boss. One skinned body with a 1024 px baked atlas, plus the Bad Santa kit
(second colourway of the same atlas, sunglasses, cigar, chain) in the same file.

    node tools/art.mjs hero_santa            full build -> public/models/hero_santa.glb
    node tools/art.mjs hero_santa high       only sculpt and render the high model (fast look)
    node tools/art.mjs hero_santa draft      512 px atlas, fewer samples

Nodes: rig (bones as in src/assets/hero/santa.ts, plus belly, lidL/R, browL/R, stacheL/R, cigar),
body (M_santa), gear (M_santa_bad: Bad Santa only), ember (T_glow3: cigar tip), tex_bad (carrier
of the Bad Santa material, never drawn).
All positions below are in GAME space (x = his left, y up, z front) and go through P().
"""
from hero import *
from hero import _catmull

A = args()
HIGH_ONLY = 'high' in A
DRAFT = 'draft' in A
SIZE = 512 if DRAFT else 1024
reset()
rng = random.Random(7)

# ------------------------------------------------------------------ skeleton (game space)
EYE = (0.086, 1.662, 0.196)
ER = 0.046                                                    # eyeball radius
BONES = [
    ('root', None, (0, 0, 0)), ('hips', 'root', (0, 0.84, 0)), ('spine', 'hips', (0, 1.0, 0)), ('belly', 'spine', (0, 1.0, 0.3)),
    ('chest', 'spine', (0, 1.24, 0)), ('head', 'chest', (0, 1.5, 0.02)), ('beard', 'head', (0, 1.5, 0.12)),
    ('hat1', 'head', (0, 1.86, -0.02)), ('hat2', 'hat1', (0.17, 1.98, -0.07)), ('pom', 'hat2', (0.318, 1.87, -0.09)),
    ('lidL', 'head', EYE), ('lidR', 'head', (-EYE[0], EYE[1], EYE[2])),
    ('browL', 'head', (0.09, 1.72, 0.2)), ('browR', 'head', (-0.09, 1.72, 0.2)),
    ('stacheL', 'head', (0.03, 1.555, 0.25)), ('stacheR', 'head', (-0.03, 1.555, 0.25)),
    ('cigar', 'head', (0.06, 1.522, 0.28)),
]
for s, sx in (('L', 1), ('R', -1)):
    BONES += [
        ('arm' + s, 'chest', (0.33 * sx, 1.4, 0)), ('fore' + s, 'arm' + s, (0.46 * sx, 1.13, 0)), ('hand' + s, 'fore' + s, (0.548 * sx, 0.885, 0.03)),
        ('leg' + s, 'hips', (0.17 * sx, 0.8, 0)), ('shin' + s, 'leg' + s, (0.18 * sx, 0.45, 0)), ('foot' + s, 'shin' + s, (0.18 * sx, 0.12, 0)),
    ]
J = {n: PV(p) for n, _, p in BONES}

# ------------------------------------------------------------------ palettes
PAL = dict(
    suit=0xbd1a2e, suit_lo=0x8e1024, pants=0xa81428, fur=0xfffaf2, fur_lo=0xe9e0d4, beard=0xfffcf6, beard_lo=0xe2dad0,
    mitt=0x2f7d5a, mitt_lo=0x1d5a40, patch=0x7a4a2c, thread=0xf0d9a6, hatfelt=0xc21b30,
)
PAL_BAD = dict(
    suit=0x7e1026, suit_lo=0x560a1b, pants=0x6a0d20, fur=0xeee5d6, fur_lo=0xc9bfb0, beard=0xeee8dd, beard_lo=0xc4bbae,
    mitt=0x34302c, mitt_lo=0x26221f, patch=0x2e2622, thread=0xd9b25a, hatfelt=0x86122a,
)
SKIN, SKIN_RED, SKIN_BAG = 0xffcdb4, 0xf05e4c, 0xe79f92
LEATHER, LEATHER_HI, SOLE = 0x33241b, 0x6a4a34, 0x4a3524
GOLD = 0xf2b441

WOOL = hmat('wool', rough=0.93, bump=0.0011, scale=230, detail=3, mottle=0.07, mottle_scale=11)
FELT = hmat('felt', rough=0.95, bump=0.0009, scale=260, detail=3, mottle=0.05, mottle_scale=9)
FUR = hmat('fur', rough=1.0, bump=0.0022, scale=95, detail=4)
HAIR = hmat('hair', rough=0.82, bump=0.0016, scale=210, detail=2, stretch=(1, 1, 0.07))
SKINM = hmat('skin', rough=0.56, bump=0.0003, scale=420, mottle=0.03, mottle_scale=25)
LEATH = hmat('leather', vrough=True, bump=0.0006, scale=120, kind='voronoi')
KNIT = hmat('knit', rough=0.96, bump=0.0012, scale=170, detail=2)
GOLDM = hmat('gold', rough=0.24, metal=1.0)
GOLDD = hmat('gold_dull', rough=0.46, metal=1.0)
EYEM = hmat('eye', rough=0.07)
LENS = hmat('lens', rough=0.05, metal=0.85)
THREAD = hmat('thread', rough=0.9)
CIGAR = hmat('cigar', rough=0.8, bump=0.0006, scale=160, stretch=(0.2, 1, 1))

PAINTERS = []   # (object, fn(palette) -> vpaint colour, roughness fn or None)


def painted(ob, material, fn, rough=None):
    """Dress a high part; fn(pal) gives its paint so the Bad Santa colourway can repaint it."""
    dress(ob, material, fn(PAL), rough)
    PAINTERS.append((ob, fn, rough))
    return ob


def repaint(pal):
    for ob, fn, rough in PAINTERS:
        vpaint(ob, fn(pal), rough)


def toward(axis):
    return Vector((0, 0, 1)).rotation_difference(PV(axis).normalized()).to_euler()


def gtube(points, radius, **kw):
    return tube([P(*p) for p in points], radius, **kw)


def stitches(pts, every=0.024, length=0.013, r=0.0028, name='stitches'):
    """Chunky hand stitches along a polyline (Blender space points)."""
    pts = [Vector(p) for p in pts]
    cs, ax = [], []
    acc = 0.0
    for a, b in zip(pts, pts[1:]):
        d = (b - a).length
        while acc < d:
            cs.append(a.lerp(b, acc / d))
            ax.append((b - a).normalized())
            acc += every
        acc -= d
    return blobs(np.array(cs), r, np.array(ax), stretch=length / (2 * r), sub=1, name=name)


# ------------------------------------------------------------------ the coat
YS = [0.655, 0.70, 0.80, 0.90, 0.97, 1.03, 1.10, 1.20, 1.30, 1.40, 1.47, 1.53]
XWf = curve1(list(zip(YS, [0.435, 0.432, 0.42, 0.402, 0.40, 0.397, 0.39, 0.378, 0.37, 0.345, 0.22, 0.09])))
ZFf = curve1(list(zip(YS, [0.455, 0.46, 0.475, 0.50, 0.53, 0.512, 0.47, 0.42, 0.36, 0.28, 0.19, 0.09])))
ZBf = curve1(list(zip(YS, [0.385, 0.38, 0.365, 0.345, 0.345, 0.35, 0.36, 0.365, 0.35, 0.30, 0.20, 0.10])))


def coat_pt(a, y, off=0.0):
    """A point on the coat at height y, compass angle a (0 = front, toward his left), pushed out by off."""
    c = math.cos(a)
    return ((float(XWf(y)) + off) * math.sin(a), y, (float(ZFf(y) if c >= 0 else ZBf(y)) + off) * c)


def build_coat():
    rows, cols = 150, 180
    ys = np.linspace(0.655, 1.53, rows)
    a = np.linspace(0, math.tau, cols, endpoint=False)
    c, s = np.cos(a), np.sin(a)
    pts = np.zeros((rows, cols, 3))
    for i, y in enumerate(ys):
        z = np.where(c >= 0, ZFf(y), ZBf(y)) * c
        pts[i, :, 0] = XWf(y) * s
        pts[i, :, 1] = -z
        pts[i, :, 2] = y
    body = surface(pts, 'coat')
    yoke = ball(1, P(0, 1.405, -0.03), scale=(0.375, 0.225, 0.13))
    caps = [ball(0.172, P(sx * 0.33, 1.4, 0)) for sx in (-1, 1)]
    hump = ball(1, P(0, 1.33, -0.2), scale=(0.3, 0.17, 0.2))   # the tired round upper back
    ob = remesh(join([body, yoke, hump, *caps], 'coat'), 0.006, 3)

    def f(co, no):
        x, y, z = game(co)
        a = np.arctan2(x, z)
        d = 0.006 * fbm(co, 4, 3, 1)
        d += 0.010 * np.sin(a * 13 + 2.2 * fbm(co, 2.5, 2, 5)) * sstep(0.90, 0.70, y)          # skirt pleats
        d += 0.011 * gauss(y, 1.04, 0.05) * (0.55 + 0.45 * np.cos(a))                           # blousing over the belt
        d += 0.004 * np.sin(a * 27 + 3 * fbm(co, 5, 2, 9)) * gauss(y, 1.04, 0.06)               # gathers
        side = sstep(0.2, 0.33, np.abs(x)) * gauss(y, 1.2, 0.13) * sstep(-0.2, 0.0, z)
        d += 0.007 * np.sin((y + 0.5 * np.abs(x) - 0.3 * z) * 52) * side                         # drag folds off the armpits
        d -= 0.004 * gauss(x, 0, 0.009) * (z < 0) * sstep(0.7, 0.8, y)                            # back seam
        return d
    sculpt(ob, f)

    def paint_fn(pal):
        def g(co, no):
            x, y, z = game(co)
            k = sstep(0.62, 1.0, y) * 0.5 + 0.5
            c = cmix(pal['suit_lo'], pal['suit'], k)
            return c * (1 + 0.05 * fbm(co, 9, 2, 3))[:, None]
        return g
    return painted(ob, WOOL, paint_fn)


def fur_paint(pal):
    def g(co, no):
        k = 0.5 + 0.5 * np.clip(no[:, 2] * 0.6 + 0.6, 0, 1)
        return cmix(pal['fur_lo'], pal['fur'], k)
    return g


def build_trims():
    hem = tube([P(*coat_pt(i / 56 * math.tau, 0.672, 0.01)) for i in range(56)], 0.05, seg=12, closed=True, name='hem')
    hem = fleece(hem, 700, 0.024, seed=1, relax=7)
    pls = []
    for y0, y1, n, sd in ((1.34, 1.012, 190, 2), (0.895, 0.70, 120, 22)):      # the placket, cinched by the belt
        pl = [(0, y, float(ZFf(y)) + 0.006) for y in np.linspace(y0, y1, 10)]
        pls.append(fleece(gtube(pl, (0.044, 0.02), seg=12, steps=30, name='placket'), n, 0.018, seed=sd, droop=(0, 0, -0.4), relax=6))
    placket = join(pls, 'placket')
    loop = []
    for i in range(40):
        a = i / 40 * math.tau
        loop.append(P(0.232 * math.sin(a), 1.452 - 0.026 * math.cos(a), -0.015 + 0.205 * math.cos(a)))
    collar = tube(loop, 0.068, seg=12, closed=True, name='collar')
    collar = fleece(collar, 480, 0.024, seed=3, relax=6)
    return [painted(o, FUR, fur_paint) for o in (hem, placket, collar)]


# ------------------------------------------------------------------ belt and buckle
def belt_pt(a, dy, off):
    return coat_pt(a, 0.955 - 0.022 * math.cos(a) + dy, off)


BELT_PROFILE = [(-0.012, -0.054), (0.010, -0.054), (0.019, -0.047), (0.022, -0.034), (0.0225, 0.0), (0.022, 0.034), (0.019, 0.047), (0.010, 0.054), (-0.012, 0.054)]
BUCKLE_Y = 0.933
BUCKLE_Z = float(ZFf(BUCKLE_Y)) + 0.03


def belt_surface(cols, sub, name):
    prof = BELT_PROFILE
    if sub > 1:
        pts = _catmull([Vector((o, dy, 0)) for o, dy in prof], (len(prof) - 1) * sub + 1)
        prof = [(q.x, q.y) for q in pts]
    grid = np.array([[P(*belt_pt(i / cols * math.tau, dy, o)) for i in range(cols)] for o, dy in prof])
    return surface(grid, name, caps=False)


def build_belt():
    strap = belt_surface(220, 4, 'belt')

    def f(co, no):
        x, y, z = game(co)
        a = np.arctan2(x, z)
        d = 0.0016 * fbm(co, 14, 3, 4)
        d -= 0.0025 * sstep(0.8, 1.0, np.sin(a * 9 + 6 * fbm(co, 3, 2, 8)))                 # the odd crease across
        return d
    strap = sculpt(mod(strap, 'SUBSURF', levels=1, render_levels=1), f)

    def paint_fn(pal):
        def g(co, no):
            x, y, z = game(co)
            a = np.arctan2(x, z)
            yc = 0.955 - 0.022 * np.cos(a)
            edge = sstep(0.036, 0.052, np.abs(y - yc))
            w = np.clip(edge * 0.8 + 0.35 * sstep(0.1, 0.6, fbm(co, 22, 3, 2)), 0, 1)
            return cmix(LEATHER, LEATHER_HI, w)
        return g

    def rough_fn(co, no):
        return 0.42 + 0.3 * sstep(-0.2, 0.6, fbm(co, 18, 3, 6))
    painted(strap, LEATH, paint_fn, rough_fn)
    rows = []
    for dy in (-0.041, 0.041):
        pts = [P(*belt_pt(i / 240 * math.tau, dy, 0.0225)) for i in range(241)]
        rows.append(stitches(pts, every=0.021, length=0.012, r=0.0026))
    st = painted(join(rows, 'belt_stitch'), THREAD, lambda pal: pal['thread'])
    # the tongue end pokes out on his left, through a keeper, with the spare holes
    tongue = tube([P(*belt_pt(0.2 + i * 0.07, -0.002 * i, 0.03 + 0.002 * i)) for i in range(5)], lambda u: (0.006, 0.036 * (1 - 0.5 * u ** 3)), seg=10, steps=14, name='tongue')
    painted(tongue, LEATH, lambda pal: LEATHER_HI, lambda co, no: np.full(len(co), 0.5))
    holes = blobs(np.array([P(*belt_pt(0.27 + i * 0.06, -0.003, 0.0375)) for i in range(3)]), 0.0075, name='holes')
    painted(holes, THREAD, lambda pal: 0x120c09)
    keeper = tube([P(*belt_pt(0.435, dy, 0.034)) for dy in (-0.06, -0.03, 0, 0.03, 0.06)], (0.011, 0.005), seg=8, steps=10, name='keeper')
    painted(keeper, LEATH, lambda pal: LEATHER, lambda co, no: np.full(len(co), 0.45))

    # the buckle: a heavy gold plate that says HO
    c = Vector(P(0, BUCKLE_Y, BUCKLE_Z))
    frame = cut(box(0.215, 0.034, 0.172, bevel=0.014, seg=3), box(0.15, 0.1, 0.108, bevel=0.006))
    plate = box(0.16, 0.012, 0.118, (0, 0.006, 0), bevel=0.002)
    letters = text('HO', size=0.092, depth=0.02, loc=(0, -0.006, -0.002), bevel=0.0035)
    prong = cyl(0.006, 0.05, (0.082, -0.016, 0), rot=(0, math.pi / 2, 0), seg=10, bevel=0.002)
    parts = []
    for o, m, col in ((frame, GOLDM, GOLD), (plate, GOLDD, 0xb07c26), (letters, GOLDM, 0xffc85a), (prong, GOLDM, GOLD)):
        o.rotation_euler.x += 0.2
        o.location = c + Vector(o.location)
        parts.append(painted(apply(o), m, lambda pal, col=col: col))
    low_strap = belt_surface(56, 1, 'belt_low')
    low_buckle = box(0.219, 0.04, 0.176, tuple(c + Vector((0, 0.0, 0))), rot=(0.2, 0, 0), bevel=0.012, seg=1, name='buckle_low')
    low_buckle['texel'] = 1.8
    return [strap, st, holes, tongue, keeper], parts, low_strap, low_buckle


# ------------------------------------------------------------------ legs and boots (left; the right is a mirror)
def build_leg():
    pants = gtube([(0.17, 0.86, 0), (0.172, 0.7, 0), (0.18, 0.45, 0), (0.18, 0.3, 0)], lambda u: 0.172 - 0.024 * u, seg=40, steps=50, name='pants')
    pants = remesh(pants, 0.005, 2)

    def f(co, no):
        x, y, z = game(co)
        return 0.011 * np.sin(y * 62 + 2.5 * fbm(co, 4, 2, 2)) * gauss(y, 0.43, 0.08) + 0.006 * fbm(co, 5, 3, 7)
    sculpt(pants, f)
    painted(pants, WOOL, lambda pal: pal['pants'])

    shaft = gtube([(0.18, 0.38, 0), (0.18, 0.25, 0.002), (0.18, 0.12, 0.006)], lambda u: 0.14 - 0.014 * u, seg=32, steps=30)
    foot = ball(1, P(0.185, 0.094, 0.082), scale=(0.137, 0.24, 0.112), rot=(0, 0, 0.16), sub=4)
    heel = ball(1, P(0.176, 0.07, -0.035), scale=(0.118, 0.12, 0.09), rot=(0, 0, 0.16), sub=3)
    boot = remesh(join([shaft, foot, heel], 'boot'), 0.004, 2)

    def flat(co):
        if co.z < 0.03:
            co.z = 0.03 - (0.03 - co.z) * 0.12
        return co
    warp(boot, flat)
    sole = ball(1, P(0.185, 0.03, 0.08), scale=(0.146, 0.25, 0.034), rot=(0, 0, 0.16), sub=4)
    heelblock = box(0.2, 0.15, 0.05, P(0.172, 0.026, -0.075), rot=(0, 0, 0.16), bevel=0.02, seg=3)
    sole = remesh(join([sole, heelblock], 'sole'), 0.004, 1)
    warp(sole, lambda co: Vector((co.x, co.y, max(co.z, 0.004))))

    def g(co, no):
        x, y, z = game(co)
        zz = z - 0.16 * (x - 0.18)
        d = -0.0045 * np.clip(np.sin(zz * 95 + 2 * fbm(co, 6, 2, 3)), 0.55, 1) * gauss(zz, 0.1, 0.06) * sstep(0.1, 0.16, y) * 2     # creases over the toes
        d += 0.006 * np.sin(y * 115 + 2 * fbm(co, 5, 2, 4)) * gauss(y, 0.19, 0.04)                                              # ankle folds
        return d + 0.002 * fbm(co, 9, 3, 5)
    sculpt(boot, g)

    def boot_paint(pal):
        def h(co, no):
            x, y, z = game(co)
            zz = z - 0.16 * (x - 0.18)
            scuff = sstep(0.17, 0.3, zz) * sstep(0.02, 0.1, y) * (0.55 + 0.45 * fbm(co, 16, 3, 1))
            c = cmix(LEATHER, LEATHER_HI, np.clip(scuff * 0.8 + 0.25 * sstep(0.0, 0.7, fbm(co, 12, 3, 9)), 0, 1))
            snowy = sstep(0.55, 0.9, no[:, 2]) * sstep(0.12, 0.2, zz) * sstep(-0.1, 0.35, fbm(co, 20, 3, 11))
            return cmix(c, 0xeef3fb, snowy)
        return h
    painted(boot, LEATH, boot_paint, lambda co, no: 0.34 + 0.35 * sstep(-0.3, 0.5, fbm(co, 14, 3, 2)))
    painted(sole, LEATH, lambda pal: SOLE, lambda co, no: np.full(len(co), 0.85))
    strap = torus(0.139, 0.013, P(0.18, 0.222, 0.004), seg=40, ring=8)
    painted(strap, LEATH, lambda pal: LEATHER_HI, lambda co, no: np.full(len(co), 0.5))
    bk = box(0.05, 0.02, 0.046, P(0.318, 0.222, 0.03), rot=(0, 0, 1.2), bevel=0.006)
    painted(bk, GOLDM, lambda pal: GOLD)
    cuff = fleece(torus(0.133, 0.05, P(0.18, 0.356, 0), seg=36, ring=10), 280, 0.02, seed=5, relax=6)
    painted(cuff, FUR, fur_paint)
    return [pants, boot, sole, strap, bk, cuff]


# ------------------------------------------------------------------ arms and mittens
def build_arm(sx):
    S = lambda p: (p[0] * sx, p[1], p[2])
    path = [S(q) for q in ((0.325, 1.415, 0), (0.395, 1.275, 0), (0.46, 1.13, 0), (0.502, 1.02, 0.012), (0.54, 0.91, 0.027))]
    rad = curve1([(0, 0.176), (0.3, 0.16), (0.5, 0.146), (0.8, 0.134), (1, 0.14)])
    sleeve = remesh(gtube(path, lambda u: float(rad(u)), seg=40, steps=60, name='sleeve'), 0.005, 2)
    elbow = Vector(S((0.46, 1.13, 0)))
    axis = Vector(S((0.36, -0.93, 0.05))).normalized()
    pc = Vector(S((0.482, 1.12, -0.13)))

    def patch_k(co):
        x, y, z = game(co)
        g = np.stack([x, y, z], 1) - np.array(pc)
        along = g @ np.array(axis)
        across = np.linalg.norm(g - along[:, None] * np.array(axis), axis=1)
        return (along / 0.095) ** 2 + (across / 0.075) ** 2

    def f(co, no):
        x, y, z = game(co)
        g = np.stack([x, y, z], 1) - np.array(elbow)
        s = g @ np.array(axis)
        d = 0.009 * np.sin(s * 78 + 2.4 * fbm(co, 4, 2, 6)) * gauss(s, 0.0, 0.075)     # elbow folds
        d += 0.006 * np.sin(s * 60 + 3 * fbm(co, 3, 2, 8)) * gauss(s, 0.2, 0.05)                 # bunching above the cuff
        d += 0.006 * fbm(co, 5, 3, 12)
        d += 0.003 * sstep(1.0, 0.8, patch_k(co)) * (z < 0)
        return d
    sculpt(sleeve, f)

    def sleeve_paint(pal):
        def g(co, no):
            x, y, z = game(co)
            c = cmix(pal['suit_lo'], pal['suit'], 0.5 + 0.5 * sstep(0.85, 1.4, y)) * (1 + 0.05 * fbm(co, 9, 2, 3))[:, None]
            return cmix(c, pal['patch'], sstep(1.0, 0.86, patch_k(co)) * (z < 0))
        return g
    painted(sleeve, WOOL, sleeve_paint)
    # stitches round the elbow patch
    co = vco(sleeve)
    k = patch_k(co)
    sel = np.where((k > 0.72) & (k < 0.9) & (game(co)[2] < 0))[0]
    out = []
    if len(sel):
        g = np.stack(game(co[sel]), 1) - np.array(pc)
        side = np.array(Vector((0, 0, 1)).cross(axis).normalized()) if abs(axis.z) < 0.9 else np.array((1.0, 0, 0))
        ang = np.arctan2(g @ side, g @ np.array(axis))
        nrm = vno(sleeve)[sel]
        cs, ax = [], []
        for i in range(18):
            t = -math.pi + (i + 0.5) / 18 * math.tau
            j = int(np.argmin(np.abs(np.angle(np.exp(1j * (ang - t))))))
            cs.append(co[sel[j]] + nrm[j] * 0.002)
            tg = math.cos(t) * side - math.sin(t) * np.array(axis)
            ax.append(P(*tg))
        out.append(painted(blobs(np.array(cs), 0.003, np.array(ax), stretch=2.6, sub=1, name='patch_stitch'), THREAD, lambda pal: pal['thread']))

    wr = S((0.548, 0.885, 0.03))
    fax = S((0.32, -0.94, 0.11))
    cuff = fleece(torus(0.112, 0.055, P(*wr), rot=toward(fax), seg=36, ring=10), 320, 0.021, seed=7 if sx > 0 else 8, droop=(0, 0, -0.2), relax=6)
    painted(cuff, FUR, fur_paint)
    hax = np.array(PV(S((0.3, -0.95, 0.06))).normalized())
    palm = blobs(np.array([P(*S((0.586, 0.765, 0.048)))]), 0.112, np.array([hax]), stretch=1.3, sub=4)
    thumb = blobs(np.array([P(*S((0.545, 0.79, 0.142)))]), 0.046, np.array([PV(S((-0.25, -0.62, 0.74)))]), stretch=1.6, sub=3)
    rib = torus(0.092, 0.026, P(*S((0.566, 0.84, 0.036))), rot=toward(fax), seg=36, ring=10)
    mitt = remesh(join([palm, thumb, rib], 'mitt'), 0.004, 2)
    cen = np.array(P(*S((0.586, 0.765, 0.048))))

    def knit(co, no):
        g = co - cen
        along = g @ hax
        rad = g - along[:, None] * hax
        ref = np.cross(hax, np.array([0.0, 1, 0]))
        ref /= np.linalg.norm(ref)
        a = np.arctan2(rad @ np.cross(hax, ref), rad @ ref)
        return 0.0022 * np.sin(a * 22) * (0.6 + 0.4 * np.sin(along * 260))
    sculpt(mitt, knit)

    def mitt_paint(pal):
        def g(co, no):
            x, y, z = game(co)
            return cmix(pal['mitt_lo'], pal['mitt'], 0.5 + 0.5 * sstep(-0.4, 0.6, no[:, 2] + 0.5 * fbm(co, 30, 2, 3)))
        return g
    painted(mitt, KNIT, mitt_paint)
    parts = [sleeve, cuff, mitt, *out]
    if sx > 0:
        # a chunky gold watch over the mitten cuff: he checks it a lot
        wc = Vector(S((0.668, 0.84, 0.04)))
        band = torus(0.097, 0.012, P(*S((0.566, 0.84, 0.036))), rot=toward(fax), seg=36, ring=8)
        band.scale = (1, 1, 2.2)
        painted(apply(band), LEATH, lambda pal: 0x24170f, lambda co, no: np.full(len(co), 0.5))
        face_rot = toward((0.95, 0.3, 0.05))
        case = cyl(0.036, 0.016, P(*wc), rot=face_rot, seg=28, bevel=0.004)
        painted(case, GOLDM, lambda pal: GOLD)
        dial = cyl(0.028, 0.004, P(wc.x + 0.009, wc.y + 0.003, wc.z), rot=face_rot, seg=24, bevel=0.001)
        painted(dial, EYEM, lambda pal: 0xf4f0e6)
        parts += [band, case, dial]
    return parts


# ------------------------------------------------------------------ head
def build_head():
    skull = ball(0.207, P(0, 1.63, 0.03), scale=(1.02, 0.98, 1.02), sub=4)
    jaw = ball(1, P(0, 1.555, 0.075), scale=(0.185, 0.165, 0.13), sub=3)
    neck = gtube([(0, 1.38, -0.01), (0, 1.5, 0.01), (0, 1.6, 0.02)], 0.125, seg=24)
    parts = [skull, jaw, neck]
    parts.append(ball(1, P(0, 1.612, 0.262), scale=(0.076, 0.07, 0.066), sub=3))                       # the nose: a bulb
    parts.append(ball(1, P(0, 1.648, 0.236), scale=(0.04, 0.04, 0.05), sub=2))                          # bridge
    for sx in (-1, 1):
        parts.append(ball(1, P(sx * 0.056, 1.592, 0.232), scale=(0.036, 0.034, 0.03), sub=2))          # nostril wing
        parts.append(ball(1, P(sx * 0.118, 1.59, 0.158), scale=(0.078, 0.07, 0.066), sub=3))           # cheek
        parts.append(ball(1, P(sx * 0.088, 1.628, 0.203), scale=(0.052, 0.026, 0.023), sub=3))         # bag under the eye
        parts.append(ball(1, P(sx * 0.098, 1.612, 0.196), scale=(0.058, 0.03, 0.02), sub=3))           # second, lower bag
        parts.append(gtube([(sx * 0.02, 1.712, 0.215), (sx * 0.09, 1.722, 0.207), (sx * 0.17, 1.7, 0.16)], lambda u: 0.03 - 0.008 * u, seg=14))   # brow ridge
        ear = ball(1, P(sx * 0.212, 1.628, 0.015), scale=(0.022, 0.04, 0.056), rot=(0, 0, sx * 0.35), sub=3)
        parts.append(ear)
    parts.append(ball(1, P(0, 1.517, 0.2), scale=(0.055, 0.03, 0.022), sub=2))                          # lower lip
    head = remesh(join(parts, 'head'), 0.0032, 3, 0.45)
    ec = [np.array(P(sx * EYE[0], EYE[1], EYE[2])) for sx in (-1, 1)]

    def f(co, no):
        d = np.zeros(len(co))
        x, y, z = game(co)
        for c in ec:
            r = np.linalg.norm(co - c, axis=1)
            d -= 0.012 * np.exp(-(r / 0.04) ** 2) * (y > 1.648)                    # sockets
        for sx in (-1, 1):                                                         # crow's feet
            for i in range(3):
                yy = 1.668 - i * 0.012 + 0.25 * (np.abs(x) - 0.14)
                d -= 0.0016 * gauss(y, yy, 0.0028) * sstep(0.135, 0.15, sx * x) * sstep(0.2, 0.17, sx * x) * (z > 0.08)
            d -= 0.0018 * gauss(np.hypot((x - sx * 0.214) / 0.012, (y - 1.628) / 0.026), 0, 1) * 2.2      # ear hollow
        return d
    sculpt(head, f)

    def skin_paint(pal):
        def g(co, no):
            x, y, z = game(co)
            c = np.tile(np.array(lin(SKIN)), (len(co), 1))
            nose = np.exp(-(np.linalg.norm(co - np.array(P(0, 1.606, 0.27)), axis=1) / 0.07) ** 2)
            c = cmix(c, SKIN_RED, np.clip(nose * 1.25, 0, 0.92))
            for sx in (-1, 1):
                ch = np.exp(-(np.linalg.norm(co - np.array(P(sx * 0.125, 1.585, 0.185)), axis=1) / 0.06) ** 2)
                c = cmix(c, SKIN_RED, ch * 0.8)
                bag = np.exp(-(np.hypot((x - sx * 0.09) / 0.05, (y - 1.622) / 0.02)) ** 2) * (z > 0.15)
                c = cmix(c, SKIN_BAG, bag * 0.6)
                ear = sstep(0.19, 0.215, sx * x)
                c = cmix(c, 0xf28d78, ear * 0.6)
            lip = np.exp(-(np.hypot((x) / 0.05, (y - 1.517) / 0.02)) ** 2) * (z > 0.17)
            c = cmix(c, 0xcf6458, lip * 0.8)
            return c
        return g
    return painted(head, SKINM, skin_paint)


def build_eyes():
    highs, lows = [], []
    gaze = np.array([0.0, -math.cos(0.11), -math.sin(0.11)])
    for sx in (-1, 1):
        c = P(sx * EYE[0], EYE[1], EYE[2])
        hi = uvball(ER, c, scale=(1, 0.86, 1), u=200, v=130)
        apply(hi)
        g = gaze + np.array([sx * -0.04, 0, 0])
        g /= np.linalg.norm(g)
        cc = np.array(c)

        def paint_fn(pal, g=g, cc=cc, sx=sx):
            def h(co, no):
                n = (co - cc) / np.array([1, 0.86, 1])
                n /= np.linalg.norm(n, axis=1, keepdims=True)
                ang = np.arccos(np.clip(n @ g, -1, 1))
                c = cmix(0xfffdf8, 0xf0b4a6, sstep(0.85, 1.5, ang) * 0.7)                       # tired, pink at the rims
                iris = cmix(0x8fd0f2, 0x2f7fb5, sstep(0.25, 0.56, ang))
                c = np.where((ang < 0.56)[:, None], iris, c)
                c = np.where((ang < 0.25)[:, None], np.array(lin(0x0d0b0c)), c)
                c = np.where(((ang > 0.52) & (ang < 0.6))[:, None], np.array(lin(0x1d3f5c)), c)
                gl = n @ (np.array([0.32 * 1, -0.9, 0.3]) / np.linalg.norm([0.32, -0.9, 0.3]))
                return np.where((gl > 0.985)[:, None], np.array([1.0, 1.0, 1.0]), c)
            return h
        highs.append(painted(hi, EYEM, paint_fn))
        lo = uvball(ER, c, scale=(1, 0.86, 1), u=12, v=8)
        lows.append(apply(lo))
    low = join(lows, 'eyes')
    low['texel'] = 2.2
    return highs, low


def build_lids():
    highs, lows = [], []
    for sx in (-1, 1):
        c = P(sx * EYE[0], EYE[1], EYE[2])
        hi = lune(c, ER * 1.13, 24, 122, half=0.95, nu=36, nv=30, thick=0.005)
        highs.append(painted(hi, SKINM, lambda pal: (lambda co, no: cmix(0xe8a590, SKIN, sstep(1.662, 1.705, co[:, 2])))))
        lows.append(lune(c, ER * 1.13, 24, 122, half=0.95, nu=6, nv=5, thick=0.005, name='lid'))
    low = join(lows, 'lids')
    low['texel'] = 1.6
    return highs, low


def hair_paint(pal):
    def g(co, no):
        k = np.clip(0.55 + 0.45 * (no[:, 2] * 0.3 - no[:, 1] * 0.5 + 0.5) + 0.12 * fbm(co * np.array([1, 1, 0.15]), 40, 2, 5), 0, 1)
        return cmix(pal['beard_lo'], pal['beard'], k)
    return g


def lock_r(R, fat=0.3):
    """Radius along a lock: swells early, runs to a point."""
    return lambda u: R * (math.sin(math.pi * min(1.0, u * (0.5 / fat))) ** 0.55 if u < fat else 1.0) * (1 - u ** 3.4) ** 0.8 * (1 - 0.25 * u) + 0.002


def build_beard():
    r = random.Random(11)

    def root(phi):
        t = abs(phi) / 1.75
        return Vector((0.188 * math.sin(phi), 1.5 + 0.13 * t ** 1.4, 0.05 + 0.168 * math.cos(phi)))

    def tip(phi, length=1.0):
        t = abs(phi) / 1.75
        y = 1.135 + 0.33 * t ** 1.5
        zf = float(ZFf(max(y, 1.0)))
        p = Vector((0.27 * math.sin(phi * 0.82), y, (zf + 0.055) * math.cos(phi * 0.8) - 0.03 * t))
        return root(phi).lerp(p, length)

    specs = []

    def lock(phi, R, out, length=1.0, wave=0.02, curl=0.02, ridges=4):
        a, b = root(phi), tip(phi, length)
        n = Vector((math.sin(phi), 0.25, math.cos(phi))).normalized()
        side = Vector((math.cos(phi), 0, -math.sin(phi)))
        w = wave * r.choice((-1, 1))
        p1 = a.lerp(b, 0.3) + n * (out + 0.045) + side * w
        p2 = a.lerp(b, 0.66) + n * (out + 0.05) - side * w * 0.8
        p3 = b + n * (out + 0.02) + side * w * 0.5
        p4 = b + n * (out + 0.02 + curl * 0.5) + Vector((0, curl * 0.4, 0)) + side * w * 0.9
        specs.append(dict(points=[P(*(a + n * out * 0.4)), P(*p1), P(*p2), P(*p3), P(*p4)], radius=lock_r(R), flat=0.62, up=P(*n), ridges=ridges, ridge=0.13, twist=r.uniform(-1.2, 1.2), seg=16, steps=22))

    for i in range(12):
        phi = -1.62 + i * (3.24 / 11) + r.uniform(-0.04, 0.04)
        lock(phi, 0.07, 0.0, r.uniform(0.9, 1.0), 0.018, 0.03)
    for i in range(13):
        phi = -1.5 + i * (3.0 / 12) + r.uniform(-0.05, 0.05)
        lock(phi, 0.056, 0.026, r.uniform(0.7, 0.92), 0.028, 0.04)
    for i in range(9):
        phi = -0.95 + i * (1.9 / 8) + r.uniform(-0.06, 0.06)
        lock(phi, 0.044, 0.05, r.uniform(0.45, 0.78), 0.03, 0.045, 3)
    for sx in (-1, 1):   # sideburns up under the hat
        specs.append(dict(points=[P(sx * 0.2, 1.735, 0.07), P(sx * 0.222, 1.65, 0.085), P(sx * 0.235, 1.56, 0.1), P(sx * 0.25, 1.48, 0.13)], radius=lock_r(0.05), flat=0.6, up=P(sx, 0, 0.2), ridges=4, seg=16, steps=18))
    locks = strands(specs, 'beard')
    core_ax = np.array(PV((0, -0.78, 0.62)))
    core = blobs(np.array([P(0, 1.335, 0.275), P(0, 1.47, 0.14)]), np.array([0.2, 0.17]), np.array([core_ax, core_ax]), stretch=np.array([1.15, 0.7]), squash=0.55, sub=3)
    beard = remesh(join([locks, core], 'beard'), 0.0042, 1, 0.4)
    return painted(beard, HAIR, hair_paint)


def build_stache():
    out = []
    r = random.Random(5)
    for sx in (-1, 1):
        specs = []
        main = [(0.002, 1.558, 0.266), (0.075, 1.54, 0.292), (0.165, 1.508, 0.272), (0.24, 1.512, 0.212), (0.288, 1.56, 0.162), (0.272, 1.61, 0.15), (0.245, 1.6, 0.16)]
        specs.append(dict(points=[P(sx * x, y, z) for x, y, z in main], radius=lambda u: 0.056 * (min(1, u * 5 + 0.5)) * (1 - u ** 2.2) ** 0.8 + 0.006, flat=0.95, up=P(0, 0.2, 1), ridges=6, ridge=0.16, twist=sx * 2.2, seg=24, steps=30))
        for k in range(5):
            dy = -0.022 + k * 0.011
            dz = r.uniform(0.004, 0.016)
            ln = r.uniform(0.7, 1.0)
            pts = [(x * ln + 0.01, y + dy * (1 - 0.6 * i / 5), z + dz) for i, (x, y, z) in enumerate(main[:5])]
            specs.append(dict(points=[P(sx * x, y, z) for x, y, z in pts], radius=lock_r(0.026), flat=0.9, up=P(0, 0.2, 1), ridges=3, twist=r.uniform(-1, 1), seg=12, steps=20))
        ob = remesh(strands(specs, 'stache'), 0.003, 1, 0.4)
        out.append(painted(ob, HAIR, lambda pal: (lambda co, no: cmix(pal['beard_lo'], 0xffffff, np.clip(0.55 + 0.5 * (no[:, 2] * 0.3 - no[:, 1] * 0.5 + 0.5), 0, 1) * 0.94))))
    return out


def build_brows():
    out = []
    r = random.Random(3)
    for sx in (-1, 1):
        line = _catmull([Vector((0.026, 1.72, 0.25)), Vector((0.09, 1.73, 0.244)), Vector((0.172, 1.7, 0.19))], 12)
        specs = [dict(points=[P(sx * q.x, q.y, q.z) for q in line], radius=lambda u: 0.021 * (0.7 + 0.5 * math.sin(math.pi * u)), flat=0.8, up=P(0, 0, 1), seg=12, steps=14)]
        for k in range(8):
            a = line[k]
            b = line[min(11, k + 3)]
            up = Vector((0.012 * sx * 0 + 0.0, r.uniform(0.008, 0.02), 0.012))
            pts = [a, a.lerp(b, 0.5) + up, b + up * 1.3 + Vector((0.01, 0.004, 0))]
            specs.append(dict(points=[P(sx * q.x, q.y, q.z) for q in pts], radius=lock_r(r.uniform(0.012, 0.017)), flat=0.8, up=P(0, 0, 1), ridges=3, seg=10, steps=10))
        ob = remesh(strands(specs, 'brow'), 0.0026, 1, 0.4)
        out.append(painted(ob, HAIR, hair_paint))
    return out


def build_hair():
    r = random.Random(9)
    specs = []
    for i in range(11):
        phi = math.pi * 0.58 + i * (math.pi * 0.84 / 10)          # round the back, ear to ear
        d = Vector((math.sin(phi), 0, math.cos(phi)))
        a = Vector((0, 1.735, 0.02)) + d * 0.19
        b = Vector((0, 1.46 + r.uniform(0, 0.05), -0.01)) + d * (0.245 + r.uniform(-0.01, 0.02))
        m1 = a.lerp(b, 0.4) + d * 0.045
        specs.append(dict(points=[P(*a), P(*m1), P(*(a.lerp(b, 0.75) + d * 0.04)), P(*(b + d * 0.03 + Vector((0, 0.02, 0))))], radius=lock_r(0.052), flat=0.6, up=P(*d), ridges=4, twist=r.uniform(-1, 1), seg=14, steps=18))
    core = ball(1, P(0, 1.6, -0.06), scale=(0.2, 0.17, 0.14), sub=3)
    hair = remesh(join([strands(specs, 'hair'), core], 'hair'), 0.0045, 1, 0.4)
    return painted(hair, HAIR, hair_paint)


# ------------------------------------------------------------------ hat
HAT_PATH = [(0, 1.74, 0.012), (0, 1.85, -0.015), (0.06, 1.945, -0.045), (0.17, 1.985, -0.07), (0.27, 1.945, -0.085), (0.318, 1.86, -0.09)]


def build_hat():
    cone = remesh(gtube(HAT_PATH, lambda u: 0.208 + (0.046 - 0.208) * u ** 0.8, seg=48, steps=70, name='hat'), 0.0045, 2)

    def f(co, no):
        x, y, z = game(co)
        bend = gauss(x, 0.07, 0.09) * sstep(1.84, 1.9, y)
        return 0.011 * np.sin((x * 0.8 + y * 0.6) * 85 + 3 * fbm(co, 5, 2, 2)) * bend * np.clip(-no[:, 2] * 0 + 0.7, 0, 1) + 0.007 * fbm(co, 6, 3, 4)
    sculpt(cone, f)
    painted(cone, FELT, lambda pal: (lambda co, no: cmix(pal['suit_lo'], pal['hatfelt'], 0.55 + 0.45 * np.clip(no[:, 2] + 0.4, 0, 1))))
    band = torus(0.189, 0.054, P(0, 1.8, 0.02), rot=(-0.2, 0, 0), seg=48, ring=12)
    band = fleece(band, 520, 0.022, seed=13, droop=(0, 0, -0.2), relax=7)
    pom = fleece(ball(0.066, P(0.326, 1.815, -0.09), sub=3), 190, 0.018, seed=14, droop=(0, 0, 0), stretch=1.6, lift=0.5, relax=5)
    return [cone, painted(band, FUR, fur_paint), painted(pom, FUR, fur_paint)]


# ------------------------------------------------------------------ Bad Santa's kit
def build_gear():
    parts, lows = [], []
    # aviators
    for sx in (-1, 1):
        lens = ball(1, P(sx * 0.09, 1.657, 0.248), scale=(0.09, 0.02, 0.066), rot=(0.05, 0, sx * 0.3), sub=4)
        parts.append(painted(apply(lens), LENS, lambda pal: 0x0b0d12))
        rim = torus(0.079, 0.0075, P(sx * 0.09, 1.657, 0.252), rot=(math.pi / 2 + 0.05, 0, sx * 0.3), seg=40, ring=8)
        rim.scale = (1.12, 0.84, 1)
        parts.append(painted(apply(rim), GOLDM, lambda pal: GOLD))
        arm = gtube([(sx * 0.17, 1.684, 0.226), (sx * 0.205, 1.672, 0.12), (sx * 0.214, 1.66, 0.02)], 0.006, seg=8, steps=10)
        parts.append(painted(arm, GOLDM, lambda pal: GOLD))
    bridge = gtube([(-0.03, 1.676, 0.268), (0, 1.684, 0.274), (0.03, 1.676, 0.268)], 0.006, seg=8, steps=8)
    parts.append(painted(bridge, GOLDM, lambda pal: GOLD))
    shades = parts[:]
    lows.append(low_of(shades, 0.006, 420, 1, 'shades', inflate=0.001))
    # cigar in the corner of the mouth
    c0 = Vector((0.06, 1.522, 0.29))
    cd = Vector((0.5, 0.08, 1)).normalized()
    at = lambda d: tuple(c0 + cd * d)
    cig = gtube([at(0), at(0.09), at(0.185)], 0.0225, seg=20, steps=16)
    painted(cig, CIGAR, lambda pal: (lambda co, no: cmix(0x6b4526, 0x8a5c34, 0.5 + 0.5 * fbm(co, 40, 2, 1))))
    bandc = gtube([at(0.05), at(0.072)], 0.0242, seg=20, steps=4)
    painted(bandc, GOLDM, lambda pal: GOLD)
    ash = gtube([at(0.18), at(0.205)], 0.0222, seg=20, steps=4)
    painted(ash, FELT, lambda pal: 0xb9b3ad)
    parts += [cig, bandc, ash]
    lows.append(low_of([cig, bandc, ash], 0.005, 160, 1, 'cigar_low', inflate=0.0008))
    ember = uvball(0.0185, P(*at(0.212)), u=10, v=6, name='ember')
    # the chain, lying over the beard, with a medallion
    loop = [(0, 1.475, -0.215), (0.18, 1.47, -0.11), (0.262, 1.445, 0.06), (0.24, 1.38, 0.26), (0.17, 1.285, 0.42), (0.08, 1.215, 0.5), (0, 1.19, 0.52),
            (-0.08, 1.215, 0.5), (-0.17, 1.285, 0.42), (-0.24, 1.38, 0.26), (-0.262, 1.445, 0.06), (-0.18, 1.47, -0.11)]
    pts = loop_smooth([P(*q) for q in loop], 46)
    links = []
    for i, q in enumerate(pts):
        t = (pts[(i + 1) % len(pts)] - pts[i - 1]).normalized()
        out = Vector((q.x, q.y, 0.3)).normalized()
        b = t.cross(out).normalized()
        n = b.cross(t).normalized()
        lk = torus(0.021, 0.0075, seg=14, ring=6)
        lk.scale = (1.4, 1, 1)
        if i % 2:
            lk.rotation_euler = (math.pi / 2, 0, 0)
        apply(lk)
        lk.matrix_world = Matrix((t, n, b)).transposed().to_4x4()
        lk.location = q
        links.append(apply(lk))
    chain_hi = painted(join(links, 'chain'), GOLDM, lambda pal: GOLD)
    mz = 0.552
    med = lathe([(0.001, -0.009), (0.064, -0.009), (0.072, -0.004), (0.072, 0.004), (0.064, 0.009), (0.001, 0.009)], 40, P(0, 1.105, mz), rot=(math.pi / 2 - 0.2, 0, 0))
    painted(med, GOLDM, lambda pal: GOLD)
    dollar = text('$', size=0.1, depth=0.012, loc=P(0, 1.105, mz + 0.01), rot=(math.pi / 2 - 0.2, 0, 0), bevel=0.003)
    painted(dollar, GOLDD, lambda pal: 0xb98a2e)
    bail = gtube([(0, 1.185, 0.522), (0, 1.168, mz - 0.006)], 0.007, seg=8, steps=4)
    painted(bail, GOLDM, lambda pal: GOLD)
    parts += [chain_hi, med, dollar, bail]
    chain_lo = tube(pts, 0.024, seg=6, closed=True, name='chain_low')
    med_lo = lathe([(0.001, -0.011), (0.074, -0.011), (0.074, 0.011), (0.001, 0.011)], 14, P(0, 1.105, mz), rot=(math.pi / 2 - 0.2, 0, 0))
    lo = join([chain_lo, med_lo], 'chain_low')
    lo['texel'] = 0.8
    lows.append(lo)
    return parts, lows, ember, (shades, [cig, bandc, ash], [chain_hi, med, dollar, bail])


# ------------------------------------------------------------------ build the high model
coat = build_coat()
trims = build_trims()
belt_hi, buckle_hi, belt_low, buckle_low = build_belt()
legL = build_leg()
armL, armR = build_arm(1), build_arm(-1)
head = build_head()
eyes_hi, eyes_low = build_eyes()
lids_hi, lids_low = build_lids()
beard = build_beard()
stache = build_stache()
brows = build_brows()
hair = build_hair()
hat = build_hat()
gear_hi, gear_lows, ember, gear_groups = build_gear()
HIGH = [coat, *trims, *belt_hi, *buckle_hi, *legL, *armL, *armR, head, *eyes_hi, *lids_hi, beard, *stache, *brows, hair, *hat]
legR_hi = [mirror(o) for o in legL]
print('NOTE high model built: %d k triangles' % (sum(tri_count(o) for o in HIGH) // 1000), flush=True)

if HIGH_ONLY:
    shown = HIGH + legR_hi + (gear_hi if 'bad' in A else [])
    for o in bpy.context.scene.objects:
        if o.type == 'MESH' and o not in shown:
            o.hide_render = True
    if 'bad' in A:
        repaint(PAL_BAD)
    preview('hero_santa_high', shown, views=((-25, 8), (60, 8), (180, 12), (0, 40)), res=720, samples=40)
    preview('hero_santa_face', shown, views=((0, 2), (-40, 4)), res=900, samples=48, focus=P(0, 1.6, 0.1), dist=0.3)
    preview('hero_santa_belt', shown, views=((0, 5), (150, 20)), res=900, samples=48, focus=P(0, 0.95, 0.2), dist=0.35)
    sys.exit(0)

# ------------------------------------------------------------------ the light model
def furless(obs):
    hard = [o for o in obs if o.data.materials[0] != FUR]
    return hard, [o for o in obs if o.data.materials[0] == FUR]


torso_low = low_of([coat], 0.011, 2900, 2, 'torso', soft=trims)
legL_low = low_of(furless(legL)[0], 0.008, 760, 2, 'legL', soft=furless(legL)[1])
armL_low = low_of(furless(armL)[0], 0.008, 900, 2, 'armL', soft=furless(armL)[1])
armR_low = low_of(furless(armR)[0], 0.008, 900, 2, 'armR', soft=furless(armR)[1])
head_low = low_of([head], 0.007, 1150, 2, 'head')
head_low['texel'] = 1.5
beard_low = low_of([beard], 0.013, 1500, 4, 'beard')
beard_low['texel'] = 1.15
stL = low_of([stache[1]], 0.006, 300, 1, 'stacheL')
stR = low_of([stache[0]], 0.006, 300, 1, 'stacheR')
stache_low = join([stL, stR], 'stache')
stache_low['texel'] = 1.4
brow_low = join([low_of([b], 0.005, 110, 1, 'brow') for b in brows], 'brows')
brow_low['texel'] = 1.5
hair_low = low_of([hair], 0.011, 340, 2, 'hair')
hat_low = low_of(furless(hat)[0], 0.01, 1150, 2, 'hat', soft=furless(hat)[1])
for o in (belt_low, buckle_low, eyes_low, lids_low, *gear_lows):
    print('NOTE low %s: %d tris' % (o.name, tri_count(o)), flush=True)

names = ['torso', 'legL', 'armL', 'armR', 'belt', 'buckle', 'head', 'eyes', 'lids', 'beard', 'stache', 'brows', 'hair', 'hat', 'shades', 'cigar', 'chain']
lows = [torso_low, legL_low, armL_low, armR_low, belt_low, buckle_low, head_low, eyes_low, lids_low, beard_low, stache_low, brow_low, hair_low, hat_low, *gear_lows]
for o, n in zip(lows, names):
    o.name = o.data.name = n
eyes_low['texel'] = 3.0                                         # round pupils or none at all
lows = unwrap_parts(lows)
L = dict(zip(names, lows))
for n, k in dict(torso=0.75, legL=0.8, armL=0.8, armR=0.8, hat=0.5, beard=0.6, stache=0.4, brows=0.35, hair=0.55, head=0.55, eyes=0.35, lids=0.4).items():
    L[n]['ao'] = k
parts = [
    (L['torso'], [coat, *trims], 0.035), (L['legL'], legL, 0.03), (L['armL'], armL, 0.03), (L['armR'], armR, 0.03),
    (L['belt'], belt_hi, 0.014), (L['buckle'], buckle_hi + [belt_hi[0]], 0.02), (L['head'], [head], 0.016),
    (L['eyes'], eyes_hi, 0.004), (L['lids'], lids_hi, 0.004), (L['beard'], [beard], 0.03), (L['stache'], stache, 0.014),
    (L['brows'], brows, 0.012), (L['hair'], [hair], 0.03), (L['hat'], hat, 0.03),
    (L['shades'], gear_groups[0], 0.006), (L['cigar'], gear_groups[1], 0.006), (L['chain'], gear_groups[2], 0.012),
]
# the shades and the chain belong to the other Santa: they must not leave their shadow on this one
# nor may the beard, which moves, print its shadow on the coat
parts = [(*p, [o for o in HIGH + legR_hi if p[0].name != 'torso' or o not in (beard, *stache)] + (gear_hi if p[0].name in ('shades', 'cigar', 'chain') else [])) for p in parts]
baked = bake_parts(parts, SIZE, samples=6 if DRAFT else 12)
mat_good = atlas_material('santa', baked, SIZE, dump=os.path.join(SHOTS, 'hero_santa_atlas.png'))
repaint(PAL_BAD)
baked_bad = bake_parts(parts, SIZE, want=('color',), note='bad ')
baked_bad['ao'] = baked['ao']
mat_bad = atlas_material('santa_bad', baked_bad, SIZE, normal_from=mat_good, orm_from=mat_good)

# ------------------------------------------------------------------ skin it
rig = rig_from(BONES)


def w_torso(co):
    y, fz = co.z, -co.y
    if y < 1.0:
        k = ramp(y, 0.8, 1.0)
        w = {'hips': 1 - k, 'spine': k}
    else:
        k = ramp(y, 1.0, 1.3)
        w = {'spine': 1 - k, 'chest': k}
    kb = 0.8 * ramp(fz, 0.12, 0.42) * math.exp(-((y - 1.0) / 0.17) ** 2)
    w = {n: v * (1 - kb) for n, v in w.items()}
    w['belly'] = kb
    return w


def w_arm(s):
    js = [(n + s, J[n + s]) for n in ('arm', 'fore', 'hand')]
    return lambda co: chain(co, 'chest', js, (0.1, 0.075, 0.04))


def w_leg(s):
    js = [(n + s, J[n + s]) for n in ('leg', 'shin', 'foot')]
    return lambda co: chain(co, 'hips', js, (0.07, 0.06, 0.03))


def w_head(co):
    k = ramp(co.z, 1.43, 1.52)
    return {'chest': 1 - k, 'head': k}


def w_hat(co):
    x, y = co.x, co.z
    if (Vector(co) - PV((0.326, 1.815, -0.09))).length < 0.125:
        k = ramp((Vector(co) - PV((0.326, 1.815, -0.09))).length, 0.125, 0.09)
        return {'pom': k, 'hat2': 1 - k}
    if x < 0.05 and y < 1.9:
        k = ramp(y, 1.83, 1.92)
        return {'head': 1 - k, 'hat1': k}
    if x < 0.2:
        k = ramp(x, 0.03, 0.19)
        return {'hat1': 1 - k, 'hat2': k}
    k = 1 - ramp(y, 1.87, 1.97)
    return {'hat2': 1 - k, 'pom': k}


def w_beard(co):
    k = 1 - ramp(co.z, 1.27, 1.5)
    return {'head': 1 - k, 'beard': k}


def w_side(a, b, soft=0.0):
    def f(co):
        n = a if co.x > 0 else b
        if not soft:
            return {n: 1.0}
        k = ramp(abs(co.x), 0.0, soft)
        return {n: k, 'head': 1 - k}
    return f


weights(L['torso'], w_torso)
weights(L['belt'], w_torso)
bw = w_torso(Vector(P(0, BUCKLE_Y, BUCKLE_Z)))
weights(L['buckle'], lambda co: bw)
weights(L['legL'], w_leg('L'))
weights(L['armL'], w_arm('L'))
weights(L['armR'], w_arm('R'))
weights(L['head'], w_head)
weights(L['eyes'], 'head')
weights(L['lids'], w_side('lidL', 'lidR'))
weights(L['beard'], w_beard)
weights(L['stache'], w_side('stacheL', 'stacheR', 0.05))
weights(L['brows'], w_side('browL', 'browR'))
weights(L['hair'], 'head')
weights(L['hat'], w_hat)
legR_low = mirror(L['legL'])
legR_low.name = 'legR'
for g in list(legR_low.vertex_groups):
    g.name = g.name[:-1] + 'R' if g.name.endswith('L') else g.name
body = join([L[n] for n in names[:14]] + [legR_low], 'body')
wear(body, mat_good)
skin(body, rig)
weights(L['shades'], 'head')
weights(L['cigar'], 'cigar')
weights(L['chain'], 'chest')
gear = join([L['shades'], L['cigar'], L['chain']], 'gear')
wear(gear, mat_bad)
skin(gear, rig)
paint(ember, mat('T_glow3'), 0xff6a1e)
weights(ember, 'cigar')
skin(ember, rig)
carrier = raw([(0, 0, 0), (0.001, 0, 0), (0, 0, 0.001)], [(0, 1, 2)], 'tex_bad')
carrier.data.uv_layers.new(name='UVMap')
wear(carrier, mat_bad)
weights(carrier, 'root')
skin(carrier, rig)

for o in HIGH + legR_hi + gear_hi:
    o.hide_render = True
    o.hide_set(True)
gear.hide_render = ember.hide_render = True
preview('hero_santa', [body], views=((-25, 8), (60, 8), (180, 12), (0, 40)), res=720, samples=32)
preview('hero_santa_low_face', [body], views=((0, 2), (-40, 4)), res=900, samples=32, focus=P(0, 1.6, 0.1), dist=0.3)
preview('hero_santa_low_belt', [body], views=((0, 5), (150, 20)), res=900, samples=32, focus=P(0, 0.95, 0.2), dist=0.35)
gear.hide_render = ember.hide_render = False
wear(body, mat_bad)
preview('hero_santa_bad', [gear, body, ember], views=((-25, 8), (0, 3)), res=720, samples=32)
wear(body, mat_good)
for o in HIGH + legR_hi + gear_hi:
    bpy.data.objects.remove(o)
export_hero('hero_santa', [rig])
