"""
Baba Mrazica: the grandmother of winter and the real head of operations. Built like a tiled stove, dressed for a
wedding, armed with a rolling pin. Her look ends arguments; the pin ends the rest.

    node tools/art.mjs cast_baba shape [face]    quick look at the clay
    node tools/art.mjs cast_baba draft | (none)  bake

Nodes: baba_rig, baba, baba_lod.
"""
from cast import *

A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
DRAFT = 'draft' in A
SHAPE = 'shape' in A
reset()
rng = random.Random(3)

# ------------------------------------------------------------------ skeleton (old joints, wider shoulders, a face)
SX = 0.205
EYE = (0.06, 1.548, 0.105)
ER = 0.036
BONES = [
    ('root', None, G(0, 0, 0)), ('hips', 'root', G(0, 0.92, 0)), ('skirt', 'hips', G(0, 0.95, 0)), ('chest', 'hips', G(0, 0.98, 0)),
    ('bust', 'chest', G(0, 1.13, 0.06)), ('head', 'chest', G(0, 1.375, 0)), ('blink', 'head', G(0, 1.548, 0.09)), ('mouth', 'head', G(0, 1.445, 0.1)),
    ('nose', 'head', G(0, 1.53, 0.13)), ('bun', 'head', G(0, 1.5, -0.12)), ('knot', 'head', G(0, 1.4, 0.115)),
]
for S, s in (('L', 1), ('R', -1)):
    BONES += [
        ('eye' + S, 'head', G(s * EYE[0], EYE[1], EYE[2])), ('brow' + S, 'head', G(s * 0.06, 1.6, 0.13)),
        ('arm' + S, 'chest', G(s * SX, 1.285, 0)), ('fore' + S, 'arm' + S, G(s * SX, 1.025, 0)), ('hand' + S, 'fore' + S, G(s * SX, 0.8, 0)),
        ('prop' + S, 'hand' + S, G(s * SX, 0.765, 0)), ('foot' + S, 'hips', G(s * 0.095, 0.1, 0)),
    ]
P = Puppet('cast_baba', BONES, size=512 if DRAFT else 1024, spacing=2.2)

SKINM = sculpt_mat('skin', 'skin', 0.55)
WOOL = sculpt_mat('wool', 'weave', 0.95)
FELT = sculpt_mat('felt', 'felt', 0.98)
SATIN = sculpt_mat('satin', 'weave', 0.7, scale=0.7, strength=0.7)
SUEDE = sculpt_mat('suede', 'felt', 0.9, strength=0.7)
LEATH = sculpt_mat('leather', 'leather', 0.5)
WOOD = sculpt_mat('wood', 'wood', 0.65)
FUR = sculpt_mat('fur', 'fur', 1.0)
WETM = sculpt_mat('wet', 'smooth', 0.1)
PLAS = sculpt_mat('plastic', 'smooth', 0.35)
PAPER = sculpt_mat('paper', 'smooth', 0.85)
METAL = sculpt_mat('metal', 'smooth', 0.3, 0.65)
HAIR = H.hmat('hair', rough=0.75, bump=0.0012, scale=260, detail=2, stretch=(1, 1, 0.12))
RED, WINE, CREAM, GOLD, INK, LEAF, BLUE = 0xdc2c40, 0xb42448, 0xf6ecd4, 0xf2b63c, 0x443f5c, 0x2f8a55, 0x3a6ad0
SILVER = 0xe4e8f0


def arr(c):
    return np.array(lin(c))


def frac(x, m):
    return np.mod(x + 1000 * m, m) / m


def stitched(rgb, u, v, size, ink, on=None, kind='diamond'):
    """Cross-stitch: u along the band, v across (0..1), in cells, so that it reads as thread and not as a decal."""
    n = 10.0
    a = np.floor(frac(u, size) * n) / n + 0.5 / n
    b = np.floor(np.clip(v, 0, 0.999) * n) / n + 0.5 / n
    d = np.abs(a - 0.5) + np.abs(b - 0.5)
    if kind == 'diamond':
        k = ((d < 0.46) & (d > 0.3)) | (d < 0.14)
    elif kind == 'zig':
        k = np.abs(b - (0.2 + 0.6 * np.abs(2 * a - 1))) < 0.13
    elif kind == 'cross':
        k = (np.abs(np.abs(a - 0.5) - np.abs(b - 0.5)) < 0.07) & (d < 0.8)
    else:
        k = np.hypot(a - 0.5, b - 0.5) < 0.28
    k = k & (v >= 0) & (v <= 1)
    if on is not None:
        k = k & on
    rgb = rgb.copy()
    rgb[k] = arr(ink)
    return rgb


def band(rgb, v, col, on=None):
    k = (v >= 0) & (v <= 1)
    if on is not None:
        k = k & on
    rgb = rgb.copy()
    rgb[k] = arr(col)
    return rgb


def roses(rgb, co, seeds, r, cols, on=None):
    """Big fat scarf roses with leaves, painted on whatever is near."""
    for i, c in enumerate(seeds):
        d = co - np.array(tuple(c))
        q = np.linalg.norm(d, axis=1)
        n = Vector(c) - Vector((0, 0, 1.53))
        n.normalize()
        t = n.orthogonal().normalized()
        b = n.cross(t)
        ang = np.arctan2(d @ np.array(b), d @ np.array(t))
        rr = r * (0.82 + 0.18 * np.cos(ang * 5 + i))
        leaf = r * 1.75 * np.maximum(0, np.cos(ang * 1.5 + i * 0.9)) ** 3
        rgb = blend(rgb, LEAF, (q < leaf).astype(float))
        rgb = blend(rgb, cols[i % len(cols)], (q < rr).astype(float))
        swirl = np.abs(np.sin(q / r * 7 + ang)) < 0.25
        rgb = blend(rgb, CREAM, ((q < rr * 0.92) & swirl).astype(float) * 0.55)
        rgb = blend(rgb, GOLD, (q < r * 0.2).astype(float))
    return rgb


# ================================================================== head
base = [B((0, 1.545, -0.012), 0.142, (1.02, 0.96, 1.05), sub=4), B((0, 1.47, 0.018), 0.115, (1.22, 0.8, 1.0), sub=4), B((0, 1.418, 0.055), 0.062, (1.3, 0.7, 0.9)), C(0.06, 0.12, (0, 1.38, 0))]
for s in (1, -1):
    base += [B((s * 0.075, 1.492, 0.08), 0.047, (1.05, 0.95, 0.95)), B((s * 0.064, 1.432, 0.06), 0.041)]
base.append(B((0, 1.428, 0.11), 0.034, (1.3, 0.9, 0.85)))
skull = fuse(base, 0.0048, 6, 'skull')
tree = bvh(skull)


def on(x, y, lift=0.0):
    p, _ = front(tree, x, y, lift)
    return (p.x, p.z, -p.y)


SK, DK = 0xf4c8a6, 0xd9a088
parts = [pt(skull, SKINM, SK)]
parts.append(pt(T([on(x, y) for x, y in ((-0.11, 1.602), (-0.06, 1.598), (0, 1.582), (0.06, 1.61), (0.11, 1.618))], 0.0165, 10, 20), SKINM, SK))
LID = ((24, -6), (12, 6))
for i, s in enumerate((1, -1)):
    e = Vector(G(s * EYE[0], EYE[1], EYE[2]))
    parts.append(pt(H.lune(e, ER * 1.17, LID[i][0], 120, half=0.97, thick=0.0085), SKINM, DK))
    parts.append(pt(H.lune(e, ER * 1.14, -118, -30, half=0.95, thick=0.0085), SKINM, DK))
    for dy, r, w in ((0.048, 0.0085, 1), (0.063, 0.0075, 0.9)):
        pts = [on(s * (EYE[0] + dx * w), EYE[1] - dy - 0.01 * (1 - (dx / 0.044) ** 2), 0.002) for dx in (-0.032, -0.014, 0.006, 0.026, 0.04)]
        parts.append(pt(T(pts, r, 8, 12), SKINM, DK))
    for k in range(3):       # crow's feet with a whole crow behind them
        a = -0.35 + k * 0.36
        parts.append(pt(T([on(s * 0.1, 1.546 + 0.012 * a, 0.0), on(s * (0.118 + 0.006 * math.cos(a)), 1.546 + 0.036 * a, 0.0)], 0.0045, 6, 6), SKINM, SK))
LINE = [(-0.05, 1.446), (-0.028, 1.456), (0.0, 1.459), (0.028, 1.457), (0.05, 1.449)]
parts.append(pt(T([on(x * 0.85, y - 0.0115, 0.001) for x, y in LINE], lambda u: 0.004 + 0.0065 * math.sin(u * math.pi), 8, 14), SKINM, 0xd8606a))
parts.append(pt(T([on(x * 0.9, y + 0.0075, 0.001) for x, y in LINE], lambda u: 0.004 + 0.0045 * math.sin(u * math.pi), 8, 14), SKINM, 0xd8606a))
for s in (1, -1):
    parts.append(pt(T([on(s * 0.042, 1.512), on(s * 0.066, 1.492), on(s * 0.074, 1.462), on(s * 0.064, 1.436, -0.002)], lambda u: 0.0095 - 0.003 * u, 8, 14), SKINM, SK))
    parts.append(pt(T([on(s * 0.05, 1.436, -0.001), on(s * 0.052, 1.418, -0.002)], 0.006, 6, 6), SKINM, SK))
parts.append(pt(B(on(-0.05, 1.428, 0.002), 0.0085), SKINM, 0x8a5a44))
hi = sculpt(parts, 0.0033, 2, 'head')
seam = np.array([[p.x, p.z] for p in kit._catmull([Vector(G(*on(x, y))) for x, y in LINE], 40)])


def face(co, no, c):
    x, y, z = co[:, 0], co[:, 2], -co[:, 1]
    c = c * (1 + 0.05 * H.fbm(co, 34, 3, 3))[:, None]
    for s in (1, -1):
        c = blend(c, 0xe8605a, spot(co, (s * 0.09, 1.488, 0.11), 0.055, 0.85) * 0.75)
        vein = 1 - H.sstep(0.0, 0.1, np.abs(H.fbm(co, 55, 2, 8)))
        c = blend(c, 0xc83a44, spot(co, (s * 0.09, 1.488, 0.11), 0.045, 0.9) * vein * 0.6)
        c = blend(c, 0x9a7088, spot(co, (s * 0.06, 1.505, 0.13), 0.04, 0.8) * 0.35)
    # a shadow on the upper lip that nobody mentions
    c = blend(c, 0x8a7a80, spot(co, (0.0, 1.475, 0.13), 0.045, 0.8) * H.sstep(0.3, 0.55, H.vnoise(co * 330, 2)) * 0.5)
    f = (z > 0.05) & (np.abs(y - 1.45) < 0.03)
    d = np.full(len(co), 1.0)
    d[f] = np.min(np.hypot(x[f][:, None] - seam[None, :, 0], y[f][:, None] - seam[None, :, 1]), axis=1)
    return blend(c, 0x6a2028, 1 - H.sstep(0.003, 0.0065, d))


tone_np(hi, face)
det = [pt(T([on(-0.05, 1.426, 0.008), (-0.056, 1.42, 0.16), (-0.066, 1.421, 0.17)], 0.0014, 5, 6), HAIR, INK) for _ in range(1)]
P.piece('head', hi, 1500, 'head', share=1.55, lod=0.28, details=det)

n = [T([(0, 1.592, 0.118), (0, 1.572, 0.158), (0.002, 1.54, 0.19), (0, 1.512, 0.195)], lambda u: 0.017 + 0.014 * u, 14, 22), B((0, 1.516, 0.187), 0.033, (1.1, 0.9, 0.95), sub=4)]
for s in (1, -1):
    n.append(B((s * 0.03, 1.51, 0.165), 0.0205, (1, 0.9, 1.1)))
n += [B((0.021, 1.53, 0.21), 0.008)]
n = sculpt([pt(o, SKINM, SK) for o in n], 0.003, 2)
tone_np(n, lambda co, no, c: blend(blend(blend(c, 0xf0705e, H.sstep(1.56, 1.51, co[:, 2]) * 0.75), 0x7a4a3a, spot(co, (0.021, 1.53, 0.212), 0.012) * 0.9), 0x6a2a2a, np.maximum(spot(co, (0.015, 1.488, 0.182), 0.0105), spot(co, (-0.015, 1.488, 0.182), 0.0105))))
P.piece('nose', n, 260, 'nose', share=1.4, lod=0.35)


def eye_paint(co, no, c):
    d = co - np.array(G(*EYE))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    a = np.arccos(np.clip(d @ np.array(Vector(G(-0.1, -0.05, 1)).normalized()), -1, 1))
    ang = np.arctan2(d[:, 2], d[:, 0])
    out = np.tile(np.array(lin(0xfaf6ee)), (len(co), 1))
    out = blend(out, 0xe89a90, H.sstep(0.85, 1.3, a) * 0.6)
    k = np.clip((a - 0.2) / 0.28, 0, 1)[:, None]
    ir = k * arr(0x1f5a9a) + (1 - k) * arr(0x9ad8ff)
    ir = ir * (1 - 0.25 * (np.abs(np.sin(ang * 9)) < 0.3))[:, None]
    w = (1 - H.sstep(0.48, 0.52, a))[:, None]
    out = out * (1 - w) + ir * w
    out = blend(out, 0x1c1a1e, 1 - H.sstep(0.18, 0.21, a))
    return blend(out, 0xffffff, 1 - H.sstep(0.09, 0.12, np.arccos(np.clip(d @ np.array(Vector(G(0.15, 0.2, 1)).normalized()), -1, 1))))


e = pt(B(EYE, ER, sub=5), WETM, 0xffffff)
tone_np(e, eye_paint)
P.piece('eye', e, 0, lambda co, S: {'eye' + S: 1}, share=1.9, mirror=True, lod=0.45, low=put(uvball(ER, u=14, v=9, rot=(math.pi / 2, 0, 0)), EYE))
e = pt(B(EYE, ER * 1.13, sub=4), SKINM, DK)
tone_np(e, lambda co, no, c: blend(c, 0x8a5a60, 1 - H.sstep(0.0, 0.005, np.abs(co[:, 2] - 1.533))))
P.piece('lid', e, 0, 'blink', share=0.8, mirror=True, lod=0, low=put(uvball(ER * 1.13, u=12, v=8, rot=(math.pi / 2, 0, 0)), EYE))
st = []
for k in range(11):
    u = k / 10
    st.append(dict(points=[G(0.014 + u * 0.082 - 0.01, 1.59 + 0.014 * math.sin(u * 2.6) - 0.006, 0.152 - 0.04 * u ** 1.7), G(0.014 + u * 0.082 + 0.01, 1.602 + 0.014 * math.sin(u * 2.6), 0.158 - 0.04 * u ** 1.7), G(0.014 + u * 0.082 + 0.036, 1.604 + 0.006 * math.sin(u * 2.6) - 0.004 * u, 0.142 - 0.045 * u ** 1.6)], radius=lambda v: 0.0098 * (1 - v) ** 0.6 + 0.002))
P.piece('brow', pt(remesh(H.strands(st, 'brow', seg=8, steps=8), 0.0026, 1), HAIR, 0x8a8a98), 150, lambda co, S: {'brow' + S: 1}, mirror=True, lod=0.4)

m = [pt(B((0, 1.445, 0.108), 0.047, (1.1, 0.95, 0.7), sub=4), WETM, 0x5a1420), pt(R(0.045, 0.0105, (0, 1.445, 0.128), (math.pi / 2, 0, 0), (1.12, 1, 1)), SKINM, 0xd8505c), pt(B((0.002, 1.423, 0.128), 0.026, (1.1, 0.5, 0.7)), WETM, 0xe8707a)]
for i in range(5):
    x = -0.028 + i * 0.014
    m.append(pt(BX(0.0135, 0.02, 0.011, (x, 1.464 - 6 * x * x, 0.139), (0, 0, x * 4), 0.004), WETM, GOLD if i in (1, 4) else 0xf6ecd0))
for x in (-0.018, 0.0, 0.018):
    m.append(pt(BX(0.014, 0.013, 0.01, (x, 1.417 + 5 * x * x, 0.137), (0, 0, 0), 0.004), WETM, 0xeee0b8))
P.piece('mouth', sculpt(m, 0.0022, 1), 220, 'mouth', share=1.2, lod=0.3)

# ---- silver hair, parted once in 1961
st = []
for s in (1, -1):
    for k in range(7):
        u = k / 6
        st.append(dict(points=[G(s * 0.003, 1.648 - 0.012 * u, 0.112 + 0.01 * u), G(s * 0.05, 1.64 - 0.014 * u, 0.11 + 0.01 * u), G(s * 0.098, 1.606 - 0.014 * u, 0.08 + 0.008 * u), G(s * 0.124, 1.545, 0.045)], radius=lambda v: 0.0125 * (1 - v ** 3) + 0.002))
o = remesh(H.strands(st, 'hair', seg=8, steps=14, ridges=3, ridge=0.16), 0.0032, 1)
P.piece('hair', pt(o, HAIR, SILVER), 330, 'head', share=0.9, lod=0.25)

# ---- the headscarf: red, roses, knotted under the chin like a verdict
sc = L([(0.0, 1.72), (0.07, 1.712), (0.125, 1.68), (0.16, 1.62), (0.172, 1.55), (0.168, 1.48), (0.15, 1.42), (0.115, 1.375), (0.0, 1.36)], (0, 0, -0.022), (1.03, 1, 1.06), n=40, seg=60)
sc = remesh(sc, 0.0045, 0)
hole = remesh(join([B((0, 1.53, 0.19), 0.143, (0.99, 1.06, 1.0), sub=4), B((0, 1.44, 0.17), 0.116, (1.0, 0.9, 1.0), sub=4)]), 0.006, 2)
inner = B((0, 1.53, -0.018), 0.15, (1.0, 1.05, 1.02), sub=4)
sc = cut(sc, hole)
sc = cut(sc, inner)
sc = remesh(sc, 0.0042, 1)
pk = remesh(join([sc, T([(0, 1.6, -0.17), (0, 1.5, -0.215), (0.004, 1.38, -0.225), (0.01, 1.26, -0.205)], lambda u: ((0.13 * (1 - u) ** 0.7 + 0.006), 0.02), 16, 20)]), 0.0044, 2)
folds(pk, 0.006, 13, (0.9, 0.9, 0.5), 6)
rim = []
for i in range(41):         # the hem of the scarf frames the face
    a = math.radians(-150 + i * 7.5)
    rim.append((math.sin(a) * 0.146, 1.522 + math.cos(a) * 0.155 - 0.012, 0.075 - 0.05 * abs(math.sin(a)) ** 2 - 0.02 * max(0, math.cos(a))))
pk = remesh(join([pk, T(rim, 0.0145, 10, 90)]), 0.0042, 1)
pt(pk, SATIN, RED)
seeds = [G(0.0, 1.725, -0.02), G(0.11, 1.68, 0.02), G(-0.11, 1.68, 0.02), G(0.175, 1.56, -0.05), G(-0.175, 1.56, -0.05), G(0.06, 1.66, -0.15), G(-0.075, 1.65, -0.14), G(0.14, 1.45, -0.09), G(-0.14, 1.45, -0.09), G(0.0, 1.53, -0.21), G(0.09, 1.5, -0.18), G(-0.09, 1.49, -0.18), G(0.0, 1.38, -0.24)]
tone_np(pk, lambda co, no, c: roses(c * (1 + 0.06 * H.fbm(co, 12, 3, 2))[:, None], co, seeds, 0.034, (0xf8d8d0, GOLD, 0xff8a9a, 0xf8f0e0)))
P.piece('scarf', pk, 1250, lambda co, S: {'bun': ramp(co.y, 0.17, 0.215) * (1 - ramp(co.z, 1.46, 1.56)), 'head': 1 - ramp(co.y, 0.17, 0.215) * (1 - ramp(co.z, 1.46, 1.56))}, share=1.1, lod=0.28)
kn = [B((0, 1.388, 0.125), 0.036, (1.15, 0.9, 0.85))]
for s in (1, -1):
    kn.append(T([(s * 0.005, 1.39, 0.125), (s * 0.06, 1.372, 0.14), (s * 0.115, 1.325, 0.13), (s * 0.13, 1.27, 0.125)], lambda u: (0.012 + 0.036 * math.sin(min(1, u * 1.1) * math.pi * 0.6), 0.0085), 12, 16))
    kn.append(T([(s * 0.02, 1.392, 0.11), (s * 0.075, 1.4, 0.075), (s * 0.12, 1.43, 0.03)], 0.02, 10, 10))
kn = remesh(join(kn), 0.0038, 1)
folds(kn, 0.004, 26, (1, 1, 0.6), 3)
pt(kn, SATIN, RED)
tone_np(kn, lambda co, no, c: roses(c, co, [G(0.1, 1.335, 0.138), G(-0.1, 1.335, 0.138)], 0.021, (0xf8d8d0, GOLD)))
P.piece('knot', kn, 330, 'knot', share=0.9, lod=0.3)

# ---- half-moon glasses on a chain of beads
g = []
for s in (1, -1):
    g.append(pt(R(0.035, 0.0048, (s * 0.043, 1.522, 0.187), (math.pi / 2 - 0.3, 0, -s * 0.12), (1.12, 1, 0.8)), METAL, GOLD))
    g.append(pt(T([(s * 0.082, 1.53, 0.18), (s * 0.118, 1.545, 0.11), (s * 0.134, 1.55, 0.05)], 0.0038, 6, 8), METAL, GOLD))
g.append(pt(T([(-0.012, 1.524, 0.196), (0, 1.53, 0.2), (0.012, 1.524, 0.196)], 0.0038, 6, 6), METAL, GOLD))
P.piece('glasses', join(g), 300, 'nose', share=0.8, lod=0.3)

# ================================================================== body
# the skirt: a bell with authority
prof = [(0.0, 0.1), (0.36, 0.085), (0.375, 0.1), (0.372, 0.16), (0.352, 0.28), (0.322, 0.44), (0.285, 0.62), (0.25, 0.78), (0.222, 0.9), (0.2, 0.99), (0.0, 1.0)]
sk = L(prof, (0, 0, 0), (1, 1, 0.94), n=60, seg=72)
sk = remesh(sk, 0.0062, 1)


def pleat(c):
    a = math.atan2(c.x, -c.y)
    k = ramp(1.0 - c.z, 0.02, 0.6)
    r = 1 + 0.03 * k * math.sin(a * 15) + 0.012 * k * math.sin(a * 6 + 1)
    return Vector((c.x * r, c.y * r, c.z))


warp(sk, pleat)
pt(sk, WOOL, WINE)


def skirt_paint(co, no, c):
    a = np.arctan2(co[:, 0], -co[:, 1])
    u = a * 0.36
    y = co[:, 2]
    c = c * (1 + 0.08 * H.fbm(co, 7, 3, 3))[:, None]
    c = band(c, (y - 0.185) / 0.13, INK)
    c = stitched(c, u, (y - 0.195) / 0.11, math.tau * 0.36 / 20, GOLD, kind='diamond')
    c = stitched(c, u + 0.0565, (y - 0.225) / 0.05, math.tau * 0.36 / 20, 0xff6a6a, kind='dot')
    c = band(c, (y - 0.318) / 0.008, GOLD)
    c = band(c, (y - 0.174) / 0.008, GOLD)
    return stitched(c, u, (y - 0.335) / 0.045, math.tau * 0.36 / 40, CREAM, kind='zig')


tone_np(sk, skirt_paint)
# the apron: striped, like the ones that come out for weddings and funerals
ap = panel([(r + 0.006, z) for r, z in prof[3:10]], -38, 38, 0.014, 60, 0.2, 0.985, (1, 0.96, 1), 60)
ap = remesh(ap, 0.005, 1)
warp(ap, lambda c: Vector((c.x, c.y - 0.012 * abs(math.sin(math.atan2(c.x, -c.y) * 7)) * ramp(1 - c.z, 0.1, 0.6), c.z)))
pt(ap, WOOL, INK)


def apron_paint(co, no, c):
    a = np.arctan2(co[:, 0], -co[:, 1])
    y = co[:, 2]
    u = a * 0.33
    rows = ((0.22, 0.045, RED, GOLD, 'zig'), (0.275, 0.028, GOLD, INK, 'dot'), (0.315, 0.07, 0x2f7a5a, CREAM, 'diamond'), (0.4, 0.028, GOLD, RED, 'dot'), (0.44, 0.055, RED, CREAM, 'cross'), (0.51, 0.02, CREAM, None, ''),
            (0.545, 0.06, BLUE, GOLD, 'zig'), (0.62, 0.02, GOLD, None, ''), (0.66, 0.06, RED, CREAM, 'diamond'), (0.74, 0.02, CREAM, None, ''), (0.78, 0.045, 0x2f7a5a, GOLD, 'zig'), (0.85, 0.02, GOLD, None, ''))
    for y0, h, col, ink, kind in rows:
        v = (y - y0) / h
        c = band(c, v, col)
        if ink is not None:
            c = stitched(c, u, v, 0.055, ink, kind=kind)
    return band(c, (np.abs(a) - 0.625) / 0.05, GOLD)


tone_np(ap, apron_paint)
hi = sculpt([sk, ap], 0.0056, 0)
P.piece('skirt', hi, 1900, 'skirt', share=0.85, lod=0.28)
f = H.fleece(R(0.366, 0.05, (0, 0.098, 0), s=(1, 1.1, 0.95), seg=80), 900, 0.02, 4, voxel=0.0075)
P.piece('hem', colour(f, FUR, None, CREAM), 0, 'skirt', share=0.55, lod=0.28, low=soft(f, 760, 0.02, 5))

# the bodice: white blouse, black sheepskin vest with everything her mother knew stitched on it
prof = [(0.0, 0.93), (0.2, 0.935), (0.206, 0.97), (0.205, 1.04), (0.22, 1.12), (0.218, 1.2), (0.185, 1.28), (0.11, 1.335), (0.07, 1.37), (0.0, 1.38)]
t = L(prof, (0, 0, 0), (1.03, 1, 0.92), n=50, seg=64)
t = remesh(join([t, B((0, 1.14, 0.075), 0.15, (1.18, 0.85, 0.92), sub=4), *[B((s * 0.17, 1.27, 0), 0.07, (1.1, 0.85, 1)) for s in (1, -1)]]), 0.005, 3)
v = copy(t)
folds(t, 0.004, 14, (1, 1, 0.5), 2)
pt(t, WOOL, CREAM)
tone_np(t, lambda co, no, c: stitched(c, co[:, 2], (co[:, 0] + 0.025) / 0.05, 0.05, RED, on=co[:, 1] < 0, kind='diamond'))
bm = bmesh.new()
bm.from_mesh(v.data)


def isvest(f):
    c = f.calc_center_median()
    if c.z > 1.325:
        return False
    return c.y > 0 or abs(c.x) > 0.045 + 0.35 * max(0, c.z - 1.16)


bmesh.ops.delete(bm, geom=[f for f in bm.faces if not isvest(f)], context='FACES')
bm.to_mesh(v.data)
bm.free()
v = pt(remesh(mod(v, 'SOLIDIFY', thickness=0.02, offset=1.0), 0.0046, 1), SUEDE, 0x4a4450)


def vest_paint(co, no, c):
    y, x = co[:, 2], np.abs(co[:, 0])
    a = np.arctan2(co[:, 0], -co[:, 1])
    u = a * 0.21
    c = band(c, (y - 0.945) / 0.055, RED)
    c = stitched(c, u, (y - 0.95) / 0.045, math.tau * 0.21 / 24, GOLD, kind='diamond')
    edge = 0.045 + 0.35 * np.maximum(0, y - 1.16)
    c = band(c, (x - edge - 0.012) / 0.042, RED, (co[:, 1] < 0) & (y > 1.0))
    c = stitched(c, y, (x - edge - 0.016) / 0.034, 0.042, GOLD, on=(co[:, 1] < 0) & (y > 1.0), kind='zig')
    for s in (1, -1):
        for at, r, col in (((s * 0.15, 1.12, 0.17), 0.04, RED), ((s * 0.14, 1.215, 0.13), 0.026, GOLD), ((s * 0.19, 1.04, 0.1), 0.026, 0x5ab0f0)):
            d = co - np.array(G(*at))
            q = np.linalg.norm(d, axis=1)
            an = np.arctan2(d[:, 2], d[:, 0])
            c = blend(c, 0x4ab06a, (q < r * 1.8 * np.maximum(0, np.cos(an * 2 + s)) ** 2).astype(float))
            c = blend(c, col, (q < r * (0.75 + 0.25 * np.cos(an * 6))).astype(float))
            c = blend(c, CREAM, (q < r * 0.28).astype(float))
    # and one enormous rose on the back
    d = co - np.array(G(0, 1.13, -0.2))
    q = np.linalg.norm(d, axis=1)
    an = np.arctan2(d[:, 2], d[:, 0])
    bk = co[:, 1] > 0
    c = blend(c, 0x4ab06a, ((q < 0.15 * np.maximum(0, np.cos(an * 2)) ** 1.5) & bk).astype(float))
    c = blend(c, RED, ((q < 0.082 * (0.8 + 0.2 * np.cos(an * 8))) & bk).astype(float))
    c = blend(c, 0xff8a8a, ((q < 0.06 * (0.8 + 0.2 * np.cos(an * 8 + 3))) & bk).astype(float))
    return blend(c, GOLD, ((q < 0.022) & bk).astype(float))


tone_np(v, vest_paint)
hi = sculpt([t, v], 0.0044, 0)
tr = bvh(hi)
det = []
for k in range(3):       # a necklace of gold coins: her pension, visible
    for i in range(7 + k):
        a = (i / (6 + k) - 0.5)
        x = a * (0.13 + 0.03 * k)
        y = 1.262 - 0.034 * k - 0.05 * (1 - (2 * a) ** 2)
        det.append(stick(pt(put(cyl(0.0135 + 0.002 * k, 0.005, seg=14, bevel=0.0015), rot=(math.pi / 2, 0, 0)), METAL, GOLD), tr, x, y, 0.003 + 0.002 * k))
det.append(stick(pt(join([box(0.085, 0.012, 0.06, bevel=0.006), put(cyl(0.024, 0.02, seg=20, bevel=0.005), rot=(math.pi / 2, 0, 0))]), METAL, GOLD), tr, 0.0, 0.972, 0.004))
det.append(stick(pt(put(ball(0.012, sub=2), rot=(0, 0, 0)), WETM, RED), tr, 0.0, 0.972, 0.014))


def w_body(co, S):
    up = ramp(co.z, 0.93, 1.02)
    b = max(0.0, 1 - (co - GV(0, 1.13, 0.17)).length / 0.17) * 0.8
    return {'hips': 1 - up, 'chest': up * (1 - b), 'bust': up * b}


P.piece('body', hi, 1500, w_body, share=1.05, lod=0.28, details=det)
f = []
for s in (1, -1):
    f.append(T([front(tr, s * (0.047 + 0.35 * max(0, y - 1.16)), y, 0.002)[0] for y in (0.955, 1.02, 1.1, 1.17, 1.24, 1.3)], 0.011, 8, 24) if False else
             tube([front(tr, s * (0.047 + 0.35 * max(0, y - 1.16)), y, 0.002)[0] for y in (0.955, 1.02, 1.1, 1.17, 1.24, 1.3)] + [G(s * 0.105, 1.335, 0.02), G(s * 0.05, 1.35, -0.09), G(0, 1.35, -0.105)], 0.013, 8, 40))
f = H.fleece(join(f), 460, 0.0125, 7, voxel=0.0048)
P.piece('trim', colour(f, FUR, None, CREAM), 0, 'chest', share=0.7, lod=0.28, low=soft(f, 460, 0.0105, 4))

# ================================================================== arms
def w_arm(co, S):
    k = 1 - ramp(co.z, 0.97, 1.08)
    return {'arm' + S: 1 - k, 'fore' + S: k}


o = remesh(join([T([(SX - 0.012, 1.315, 0), (SX + 0.008, 1.22, 0), (SX + 0.012, 1.12, 0), (SX + 0.004, 1.02, 0), (SX + 0.004, 0.93, 0), (SX, 0.845, 0)], lambda u: 0.075 + 0.012 * math.sin(u * math.pi) - 0.02 * u, 20, 40), B((SX - 0.012, 1.292, 0), 0.075)]), 0.0046, 2)
folds(o, 0.0065, 13, (1, 1, 1.0), 4)
pt(o, WOOL, CREAM)


def sleeve_paint(co, no, c):
    a = np.arctan2(co[:, 0] - SX, -co[:, 1])
    u, y = a * 0.075, co[:, 2]
    per = math.tau * 0.075 / 9
    c = band(c, (y - 1.13) / 0.075, RED)
    c = stitched(c, u, (y - 1.138) / 0.06, per, CREAM, kind='diamond')
    c = stitched(c, u, (y - 1.215) / 0.03, per, INK, kind='zig')
    c = stitched(c, u, (y - 1.09) / 0.03, per, INK, kind='zig')
    c = band(c, (y - 0.862) / 0.035, RED)
    return stitched(c, u, (y - 0.866) / 0.028, per, GOLD, kind='dot')


tone_np(o, sleeve_paint)
P.piece('sleeve', o, 430, w_arm, mirror=True, share=0.85, lod=0.3)
f = H.fleece(R(0.052, 0.022, (SX, 0.848, 0), s=(1, 1.3, 1)), 130, 0.0125, 3, voxel=0.0046)
P.piece('cuff', colour(f, FUR, None, CREAM), 0, lambda co, S: {'fore' + S: 1}, mirror=True, share=0.6, lod=0.3, low=soft(f, 220, 0.0105, 4))
HS = 1.62                # hands that have wrung the necks of chickens
hd = [B((0.014, 0.302, 0.0), 0.037, (0.8, 1.05, 1.08)), T([(0, 0.345, 0), (0.004, 0.318, 0)], 0.028, 12, 6)]
for i, z in enumerate((0.031, 0.0105, -0.0105, -0.031)):
    r = (0.0128, 0.0135, 0.0132, 0.0118)[i]
    hd += [T([(0.02, 0.29, z), (0.012, 0.268, z), (-0.012, 0.266, z), (-0.028, 0.284, z), (-0.022, 0.303, z)], r, 10, 14), B((0.014, 0.272, z), r * 1.15, sub=2)]
hd.append(T([(0.008, 0.322, 0.03), (-0.01, 0.318, 0.05), (-0.03, 0.302, 0.042)], lambda u: 0.0142 - 0.002 * u, 10, 12))
o = remesh(join(hd), 0.0026, 2)
o.data.transform(Matrix.Translation(GV(SX, 0.765, 0)) @ Matrix.Scale(HS, 4) @ Matrix.Translation(-GV(0, 0.289, 0)))
pt(o, SKINM, SK)
tone_np(o, lambda co, no, c: blend(blend(c, 0xf07a6a, H.sstep(0.77, 0.72, co[:, 2]) * 0.55), 0xb07a6a, H.sstep(0.2, 0.45, H.fbm(co, 45, 2, 3)) * 0.35))
ring = pt(R(0.0245, 0.005, (SX - 0.008, 0.733, 0.017), (0, math.pi / 2, 0)), METAL, GOLD)
P.piece('hand', o, 400, lambda co, S: {'hand' + S: ramp(0.86 - co.z, 0, 0.03), 'fore' + S: 1 - ramp(0.86 - co.z, 0, 0.03)}, mirror=True, share=0.95, lod=0.25, details=[ring])

# ---- felt boots in galoshes
b = [B((0.095, 0.075, 0.055), 0.072, (0.98, 0.85, 1.35), sub=4), C(0.068, 0.2, (0.095, 0.17, -0.012), r2=0.075, bevel=0.015), B((0.095, 0.065, -0.02), 0.07)]
b = remesh(join(b), 0.005, 3)
warp(b, lambda c: Vector((c.x, c.y, max(0.012, c.z))))
folds(b, 0.005, 18, (0.5, 0.5, 1.5), 2)
pt(b, FELT, 0xb8b4bc)
ga = copy(b)
bm = bmesh.new()
bm.from_mesh(ga.data)
bmesh.ops.delete(bm, geom=[q for q in bm.faces if q.calc_center_median().z > 0.062 + 0.02 * ramp(-q.calc_center_median().y, 0.03, 0.12)], context='FACES')
bm.to_mesh(ga.data)
bm.free()
ga = pt(remesh(mod(ga, 'SOLIDIFY', thickness=0.012, offset=1.0), 0.0045, 1), PLAS, 0x4a4652)
warp(ga, lambda c: Vector((c.x, c.y, max(0.0, c.z))))
b = sculpt([b, ga], 0.0044, 0)
tone_np(b, lambda co, no, c: blend(c, 0xf4f6ff, H.sstep(0.06, 0.02, co[:, 2]) * H.sstep(0.1, 0.4, H.fbm(co, 22, 3, 8)) * 0.8))
P.piece('boot', b, 330, lambda co, S: {'foot' + S: 1}, mirror=True, share=0.7, lod=0.3)

# ================================================================== the tools of government
AR = lambda ob: (ob.data.transform(Matrix.Translation(GV(-SX, 0.765, 0))), ob)[1]
AL = lambda ob: (ob.data.transform(Matrix.Translation(GV(SX, 0.765, 0))), ob)[1]
rp = [pt(C(0.047, 0.36, (0, 0, 0.3), (math.pi / 2, 0, 0), seg=32, bevel=0.016), WOOD, 0xe0a868), pt(C(0.017, 0.22, (0, 0, 0.04), (math.pi / 2, 0, 0), r2=0.019, bevel=0.006), WOOD, 0xb87a48), pt(C(0.017, 0.12, (0, 0, 0.53), (math.pi / 2, 0, 0), bevel=0.006), WOOD, 0xb87a48),
      pt(B((0, 0, -0.07), 0.023), WOOD, 0xb87a48), pt(B((0, 0, 0.59), 0.023), WOOD, 0xb87a48)]
rp = join(rp)
tone_np(rp, lambda co, no, c: blend(blend(c, 0xf8f0e0, H.sstep(0.0, 0.4, H.fbm(co, 14, 3, 3)) * 0.55 * (np.hypot(co[:, 0], co[:, 2]) > 0.03)), 0xa03a34, spot(co, (0.02, 0.04, 0.44), 0.035, 0.4) * 0.7))
P.piece('pin', AR(rp), 280, 'propR', share=0.75, lod=0.45)
# the clipboard: face up along +Y like the elves' tablets
cb = [pt(BX(0.25, 0.012, 0.34, (-0.03, 0.03, 0.07), bevel=0.005), WOOD, 0xa8683a), pt(BX(0.22, 0.006, 0.29, (-0.03, 0.038, 0.06), bevel=0.001), PAPER, 0xfaf6ea), pt(BX(0.09, 0.018, 0.035, (-0.03, 0.044, 0.215), bevel=0.006), METAL, 0xb0bacb)]
for w, z, sz, c in (('NAUGHTY', 0.165, 0.036, 0xc01a2a), ('1  THE BOARD', 0.118, 0.023, INK), ('2  THE ELVES', 0.085, 0.023, INK), ('3  HIM', 0.052, 0.023, INK), ('NICE', -0.005, 0.036, 0x1d6a44), ('SOUP', -0.045, 0.023, INK)):
    x = text(w, sz, 0.002, (0, 0, 0), (0, 0, 0), bevel=0)
    x.data.transform(Matrix.Translation(GV(-0.03, 0.0415, z)))
    # lies face up; read from the hand's side
    cb.append(pt(x, PAPER, c))
cb.append(pt(T([(-0.09, 0.0425, 0.045), (0.0, 0.0425, 0.048)], 0.0022, 5, 4), PAPER, 0xc01a2a))
# the back is what everybody else gets to see
UP = Matrix.Rotation(math.pi / 2, 4, 'X')
for w, z, sz in (('YES,', 0.158, 0.05), ('YOU ARE', 0.113, 0.042), ('ON IT', 0.066, 0.05)):
    x = apply(text(w, sz, 0.003, bevel=0))
    x.data.transform(Matrix.Translation(GV(-0.03, 0.0215, z)) @ UP)
    cb.append(pt(x, PAPER, 0xc01a2a))
cb.append(pt(BX(0.205, 0.003, 0.225, (-0.03, 0.0235, 0.075), (0, 0.04, 0), bevel=0), PAPER, 0xf8edc8))
P.piece('board', AL(join(cb)), 0, 'propL', share=0.8, lod=1, low=AL(join([BX(0.25, 0.012, 0.34, (-0.03, 0.03, 0.07), bevel=0), BX(0.22, 0.006, 0.29, (-0.03, 0.038, 0.06), bevel=0), BX(0.09, 0.018, 0.035, (-0.03, 0.044, 0.215), bevel=0)])))

# a bigger head: the look has to reach the back row
HEADS = {'head', 'nose', 'eye', 'lid', 'brow', 'mouth', 'hair', 'scarf', 'knot', 'glasses'}
HK = 1.17
HM = Matrix.Translation(GV(0, 1.375, 0)) @ Matrix.Scale(HK, 4) @ Matrix.Translation(-GV(0, 1.375, 0))
for p in P.pieces:
    if p['name'] in HEADS:
        for o in [*p['hi'], p['low']]:
            if o is not None:
                apply(o)
                carry_coords(o)
                o.data.transform(HM)
        if p['name'] == 'scarf':
            p['weight'] = lambda co, S: (lambda k: {'bun': k, 'head': 1 - k})(ramp(co.y, 0.2, 0.25) * (1 - ramp(co.z, 1.475, 1.59)))
P.bones = [(n, q, tuple(HM @ Vector(c)) if n in ('blink', 'mouth', 'nose', 'bun', 'knot', 'eyeL', 'eyeR', 'browL', 'browR') else c) for n, q, c in P.bones]

# ================================================================== out
P.hidden = {'lid', 'mouth'}
if SHAPE:
    if 'face' in A:
        P.look(['b'], '_shape', views=((-24, 4), (30, 2)), res=1100, dist=0.42, focus=(0, 0, 1.5))
    else:
        P.look(['b'], '_shape', views=((-24, 8), (150, 10)), res=1100)
else:
    P.build({'baba': 'b'}, samples=8 if DRAFT else 24, occlusion=0.42, views=((-24, 8), (150, 10)), res=1100)
    P.export()
    P.save_atlas()
