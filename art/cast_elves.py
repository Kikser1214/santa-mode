"""
The workshop elves: 1 m of attitude each. Six roles that share one skeleton, one 1024 atlas and most of their
limbs, but not their heads, hats, bellies or morals.

    node tools/art.mjs cast_elves shape crafter quant     quick look at the clay of some roles (no bake)
    node tools/art.mjs cast_elves draft                   512 atlas, few samples, exported
    node tools/art.mjs cast_elves                         the real thing

Nodes: elves_rig, elves (every piece of every role once), elves_lod (for the town camera), elf_<role>_glow (T_glow3).
Second UV = piece number, `pieces` in the extras = who wears it and in what colour (src/assets/cast/puppet.ts). Options per seed:
  1..4 picket sign slogans, 5 full beard, 6 moustache and goatee, 7 cigarette behind the ear, 8 plaster on the nose
"""
from cast import *

A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
DRAFT = 'draft' in A
SHAPE = A[A.index('shape') + 1:] if 'shape' in A else None
reset()
rng = random.Random(5)

ROLES = ['crafter', 'quant', 'snitch', 'handler', 'fixer', 'accountant']
WANT = SHAPE if SHAPE else ROLES


def need(*roles):
    return any(r in WANT for r in roles)


# ------------------------------------------------------------------ skeleton (the old joints; new ones only add life)
SX = 0.135
EYE = (0.067, 0.772, 0.118)
ER = 0.049
BONES = [
    ('root', None, G(0, 0, 0)), ('hips', 'root', G(0, 0.3, 0)), ('chest', 'hips', G(0, 0.33, 0)), ('belly', 'chest', G(0, 0.36, 0.08)),
    ('head', 'chest', G(0, 0.585, 0)), ('blink', 'head', G(0, 0.77, 0.1)), ('mouth', 'head', G(0, 0.656, 0.12)), ('nose', 'head', G(0, 0.722, 0.14)),
    ('hat1', 'head', G(0, 0.93, -0.012)), ('hat2', 'hat1', G(0, 1.02, -0.012)),
]
for S, s in (('L', 1), ('R', -1)):
    BONES += [
        ('eye' + S, 'head', G(s * EYE[0], EYE[1], EYE[2])), ('brow' + S, 'head', G(s * 0.07, 0.835, 0.14)), ('ear' + S, 'head', G(s * 0.148, 0.752, -0.01)),
        ('arm' + S, 'chest', G(s * SX, 0.535, 0)), ('fore' + S, 'arm' + S, G(s * SX, 0.425, 0)), ('hand' + S, 'fore' + S, G(s * SX, 0.325, 0)),
        ('prop' + S, 'hand' + S, G(s * SX, 0.312, 0)),
        ('leg' + S, 'hips', G(s * 0.066, 0.3, 0)), ('shin' + S, 'leg' + S, G(s * 0.066, 0.18, 0)), ('foot' + S, 'shin' + S, G(s * 0.066, 0.065, 0)),
    ]
BONES.append(('sign', 'handR', G(-SX, 0.312, 0)))

P = Puppet('cast_elves', BONES, size=512 if DRAFT else 1024, palette={'skin': 0xf0c39c, 'hair': 0x8a4a22, 'hat': 0x2f8a55, 'accent': 0xd8263a, 'extra': 0x3a6a9a})

# ------------------------------------------------------------------ materials of the sculpt
SKINM = sculpt_mat('skin', 'skin', 0.5)
FELT = sculpt_mat('felt', 'felt', 0.95)
KNIT = sculpt_mat('knit', 'knit', 0.95, scale=0.8)
CLOTH = sculpt_mat('cloth', 'weave', 0.9)
DENIM = sculpt_mat('denim', 'weave', 0.9, strength=1.6, scale=0.8)
LEATH = sculpt_mat('leather', 'leather', 0.5)
WOOD = sculpt_mat('wood', 'wood', 0.7)
FUR = sculpt_mat('fur', 'fur', 1.0)
PLAS = sculpt_mat('plastic', 'smooth', 0.35)
WETM = sculpt_mat('wet', 'smooth', 0.08)
PAPER = sculpt_mat('paper', 'smooth', 0.85)
METAL = sculpt_mat('metal', 'smooth', 0.32, 0.65)
HAIR = H.hmat('hair', rough=0.8, bump=0.0012, scale=260, detail=2, stretch=(1, 1, 0.12))
BRASS, STEEL = 0xf0b545, 0xaab4c4


def wrinkle(ob, amp=0.004, freq=16, seed=0, where=None, stretch=(1, 1, 0.3)):
    return folds(ob, amp, freq, stretch, seed, where)


# ================================================================== heads
MOUTH = {}


def head(kind):
    c = 0xffffff
    base = []
    if kind == 'round':          # hungover, jowly, pleased with himself for no reason
        base = [B((0, 0.768, -0.008), 0.158, (1.07, 0.96, 1.0), sub=4), B((0, 0.678, 0.02), 0.118, (1.26, 0.78, 1.0), sub=4), B((0, 0.625, 0.045), 0.085, (1.25, 0.5, 1.0))]
        for s in (1, -1):
            base.append(B((s * 0.085, 0.683, 0.08), 0.052))
        base.append(B((0, 0.637, 0.103), 0.034, (1.35, 0.85, 0.9)))
    elif kind == 'gaunt':        # has not slept since the last bull market
        base = [B((0, 0.775, -0.01), 0.152, (1.03, 0.98, 1.0), sub=4), B((0, 0.685, 0.016), 0.1, (1.0, 1.0, 1.05), sub=4)]
        for s in (1, -1):
            base.append(B((s * 0.09, 0.712, 0.075), 0.037, (1.15, 0.8, 1)))
        base.append(B((0, 0.612, 0.082), 0.037, (1.0, 1.15, 1.0)))
    else:                        # brute: more jaw than head
        base = [B((0, 0.77, -0.008), 0.152, (1.08, 0.95, 1.0), sub=4), B((0, 0.664, 0.02), 0.122, (1.27, 0.72, 1.0), sub=4)]
        for s in (1, -1):
            base += [B((s * 0.1, 0.65, 0.03), 0.052), B((s * 0.026, 0.618, 0.118), 0.034, (1, 0.9, 0.8))]
        base.append(B((0, 0.63, 0.1), 0.045, (1.7, 0.75, 0.9)))
    base.append(C(0.052, 0.09, (0, 0.585, 0.0)))
    skull = fuse(base, 0.005, 6, 'skull')
    tree = bvh(skull)

    def on(x, y, lift=0.0):
        p, _ = front(tree, x, y, lift)
        return (p.x, p.z, -p.y)
    parts = [pt(skull, SKINM, c)]
    heavy = {'round': 0.017, 'gaunt': 0.015, 'brute': 0.024}[kind]
    up = {'round': 0.0, 'gaunt': 0.004, 'brute': -0.012}[kind]
    ridge = [on(x, y + up, 0.0) for x, y in ((-0.13, 0.812), (-0.07, 0.832), (0, 0.812), (0.07, 0.832), (0.13, 0.812))]
    parts.append(pt(T(ridge, heavy), SKINM, c))
    lid0 = {'round': (18, 9), 'gaunt': (24, 28), 'brute': (12, 12)}[kind]     # lower edge of the upper lids (his left, his right), degrees
    dark = {'round': 0xd9a79c, 'gaunt': 0xb99aa8, 'brute': 0xe0b0a0}[kind]
    for i, s in enumerate((1, -1)):
        e = Vector(G(s * EYE[0], EYE[1], EYE[2]))
        parts.append(pt(H.lune(e, ER * 1.16, lid0[i], 118, half=0.97, thick=0.0085), SKINM, dark))
        parts.append(pt(H.lune(e, ER * 1.12, -118, -36, half=0.95, thick=0.0085), SKINM, dark))
        # the bags: one per bad decision
        for k, (dy, r) in enumerate(((0.052, 0.0095), (0.069, 0.008))[:2 if kind != 'brute' else 1]):
            pts = [on(s * (EYE[0] + dx), EYE[1] - dy - 0.012 * (1 - (dx / 0.044) ** 2), 0.004) for dx in (-0.038, -0.018, 0.004, 0.026, 0.042)]
            parts.append(pt(T(pts, r, 8, 12), SKINM, dark))
    # mouth line, lips, folds
    if kind == 'round':
        line = [(-0.052, 0.671), (-0.03, 0.655), (0, 0.65), (0.034, 0.657), (0.062, 0.683)]
    elif kind == 'gaunt':
        line = [(-0.042, 0.641), (-0.022, 0.651), (0.002, 0.653), (0.024, 0.65), (0.04, 0.638)]
    else:
        line = [(-0.058, 0.648), (-0.03, 0.654), (0, 0.654), (0.03, 0.655), (0.058, 0.65)]
    lip = 0xe89a90
    parts.append(pt(T([on(x * 0.8, y - 0.013, 0.001) for x, y in line], lambda u: 0.004 + 0.0075 * math.sin(u * math.pi), 8, 14), SKINM, lip))
    parts.append(pt(T([on(x * 0.85, y + 0.008, 0.0) for x, y in line], lambda u: 0.004 + 0.005 * math.sin(u * math.pi), 8, 14), SKINM, 0xf0b0a4))
    for s in (1, -1):
        cx, cy = line[-1] if s > 0 else line[0]
        parts.append(pt(T([on(s * 0.046, 0.716, 0), on(s * 0.068, 0.7, 0.0), on(cx + s * 0.02, cy + 0.004, 0.0), on(cx + s * 0.016, cy - 0.018, -0.003)], lambda u: 0.009 - 0.003 * u, 8, 12), SKINM, c))
    hi = sculpt(parts, 0.0034, 2, 'head_' + kind)
    ln = [Vector(G(*on(x, y, 0.0))) for x, y in line]
    seam = np.array([[p.x, p.z] for p in kit._catmull(ln, 40)])

    def col(co, no, rgb):
        x, y, z = co[:, 0], co[:, 2], -co[:, 1]
        n1 = H.fbm(co, 34, 3, 3)
        rgb = rgb * (1 + 0.05 * n1)[:, None]
        for s in (1, -1):
            rgb = blend(rgb, 0xf08a74, spot(co, (s * 0.092, 0.695, 0.1), 0.062, 0.9) * (0.75 if kind == 'round' else 0.4))
            rgb = blend(rgb, 0x9a6f86, spot(co, (s * 0.067, 0.722, 0.14), 0.05, 0.8) * (0.42 if kind != 'brute' else 0.2))
            rgb = blend(rgb, 0xf0a08e, spot(co, (s * 0.15, 0.755, 0), 0.05, 0.8) * 0.6)
        rgb = blend(rgb, 0xe0705c, spot(co, (0, 0.72, 0.16), 0.06, 0.9) * 0.7)
        # the slit of the mouth
        f = (z > 0.05) & (np.abs(y - 0.66) < 0.05)
        d = np.full(len(co), 1.0)
        d[f] = np.min(np.hypot(x[f][:, None] - seam[None, :, 0], y[f][:, None] - seam[None, :, 1]), axis=1)
        rgb = blend(rgb, 0x5a2622, 1 - H.sstep(0.0035, 0.0075, d))
        # stubble
        if kind != 'gaunt':
            low = (1 - H.sstep(0.665, 0.71, y + 0.25 * np.maximum(0, 0.05 - np.abs(x)))) * H.sstep(-0.02, 0.05, z)
            sp = H.sstep(0.35, 0.62, H.vnoise(co * 330, 2))
            rgb = blend(rgb, 0x8d8791, low * (0.22 + 0.4 * sp))
        # a few pimples and liver spots
        rgb = blend(rgb, 0xc98a6a, H.sstep(0.5, 0.62, H.fbm(co, 46, 2, 11)) * 0.5)
        return rgb
    tone_np(hi, col)
    if kind == 'brute':
        # a scar through the left brow, and stitches he did himself
        cut_ = [on(0.05, 0.87, 0.001), on(0.058, 0.845, 0.002), on(0.056, 0.822, 0.004)]
        det = [pt(T(cut_, 0.004, 6, 8), SKINM, 0xd98a80)]
        for k in range(3):
            y = 0.866 - k * 0.016
            det.append(pt(T([on(0.042, y, 0.002), on(0.055, y + 0.002, 0.006), on(0.068, y, 0.002)], 0.0018, 5, 6), SKINM, 0x5a4a52))
    else:
        det = []
    return hi, det


HEADK = {'crafter': 'round', 'accountant': 'round', 'quant': 'gaunt', 'snitch': 'gaunt', 'handler': 'brute', 'fixer': 'brute'}
for kind in ('round', 'gaunt', 'brute'):
    rs = [r for r in ROLES if HEADK[r] == kind]
    if need(*rs):
        h, det = head(kind)
        P.piece('head_' + kind, h, 950, 'head', share=1.35, tint='skin', roles=rs, lod=0.24, details=det)

# ---- noses
if need('crafter', 'accountant'):
    n = [B((0, 0.72, 0.176), 0.05, (1.08, 0.94, 1.0), sub=4), B((0, 0.757, 0.15), 0.026, (1, 1.4, 1))]
    for s in (1, -1):
        n.append(B((s * 0.037, 0.709, 0.165), 0.026, (1, 0.9, 1)))
    n = sculpt([pt(o, SKINM, 0xffffff) for o in n], 0.003, 3)
    tone_np(n, lambda co, no, c: blend(blend(blend(c, 0xec8672, H.sstep(0.755, 0.72, co[:, 2]) * 0.85), 0xcf4a48, H.sstep(0.35, 0.6, H.fbm(co, 90, 2, 4)) * 0.5),
                                       0x6a2a2a, np.maximum(spot(co, (0.02, 0.676, 0.185), 0.011), spot(co, (-0.02, 0.676, 0.185), 0.011))))
    P.piece('nose_round', n, 170, 'nose', share=1.4, tint='skin', roles=['crafter', 'accountant'], lod=0.35)
if need('quant', 'snitch'):
    n = [T([(0, 0.772, 0.138), (0, 0.742, 0.176), (0, 0.726, 0.208), (0, 0.727, 0.23)], lambda u: 0.02 + 0.006 * u), B((0, 0.731, 0.228), 0.028, sub=4)]      # straight, and turned up at everybody
    for s in (1, -1):
        n.append(B((s * 0.025, 0.714, 0.188), 0.018, (0.9, 0.85, 1.1)))
    n = sculpt([pt(o, SKINM, 0xffffff) for o in n], 0.003, 3)
    tone_np(n, lambda co, no, c: blend(blend(c, 0xf0907c, H.sstep(0.18, 0.25, -co[:, 1]) * 0.8), 0x6a2a2a, np.maximum(spot(co, (0.014, 0.698, 0.202), 0.009), spot(co, (-0.014, 0.698, 0.202), 0.009))))
    P.piece('nose_long', n, 170, 'nose', share=1.4, tint='skin', roles=['quant', 'snitch'], lod=0.35)
if need('handler', 'fixer'):
    n = [T([(0, 0.785, 0.14), (0.01, 0.752, 0.172), (-0.004, 0.72, 0.186)], lambda u: 0.021 + 0.012 * u), B((-0.002, 0.712, 0.18), 0.036, (1.35, 0.85, 0.95), sub=4)]
    for s in (1, -1):
        n.append(B((s * 0.038, 0.706, 0.162), 0.024))
    n = sculpt([pt(o, SKINM, 0xffffff) for o in n], 0.003, 3)
    tone_np(n, lambda co, no, c: blend(blend(c, 0xec8a78, H.sstep(0.74, 0.7, co[:, 2]) * 0.7), 0x6a2a2a, np.maximum(spot(co, (0.018, 0.682, 0.185), 0.011), spot(co, (-0.02, 0.682, 0.185), 0.011))))
    P.piece('nose_flat', n, 170, 'nose', share=1.4, tint='skin', roles=['handler', 'fixer'], lod=0.35)

# the plaster across the nose (some seeds)
pl = [T([(-0.05, 0.742, 0.158), (-0.022, 0.752, 0.187), (0, 0.754, 0.196), (0.022, 0.752, 0.187), (0.05, 0.742, 0.158)], (0.004, 0.0135), 8, 16)]
pl = pt(join(pl), CLOTH, 0xf0c890)
tone_np(pl, lambda co, no, c: blend(c, 0xd89a62, H.sstep(0.02, 0.018, np.abs(co[:, 0])) * 0.8))
P.piece('plaster', pl, 60, 'nose', share=1.2, roles=['crafter', 'handler', 'fixer', 'accountant'], lod=0, opt=8)

# ---- eyes: red-rimmed, not quite pointing the same way
def eye_paint(co, no, c):
    d = co - np.array(G(*EYE))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    f = Vector(G(-0.1, -0.1, 1)).normalized()
    a = np.arccos(np.clip(d @ np.array(f), -1, 1))
    ang = np.arctan2(d[:, 2], d[:, 0])
    out = np.tile(np.array(lin(0xfbf4e6)), (len(co), 1))
    vein = np.abs(np.sin(ang * 7 + 3 * H.fbm(co, 60, 2, 5)))
    out = blend(out, 0xe0584e, (1 - H.sstep(0.0, 0.16, vein)) * H.sstep(0.65, 1.0, a) * 0.8)
    out = blend(out, 0xf0b0a0, H.sstep(0.9, 1.3, a) * 0.7)
    iris = np.clip((a - 0.24) / 0.25, 0, 1)[:, None] * np.array(lin(0x2f6a58)) + (1 - np.clip((a - 0.24) / 0.25, 0, 1)[:, None]) * np.array(lin(0x8cc06a))
    k = (1 - H.sstep(0.47, 0.51, a))[:, None]
    out = out * (1 - k) + iris * k
    out = blend(out, 0x1c1a1e, 1 - H.sstep(0.23, 0.26, a))
    g = Vector(G(0.14, 0.2, 1)).normalized()
    return blend(out, 0xffffff, 1 - H.sstep(0.09, 0.12, np.arccos(np.clip(d @ np.array(g), -1, 1))))


e = pt(B(EYE, ER, sub=5), WETM, 0xffffff)
tone_np(e, eye_paint)
P.piece('eye', e, 0, lambda co, S: {'eye' + S: 1}, share=2.0, mirror=True, lod=0.45, low=put(uvball(ER, u=12, v=8, rot=(math.pi / 2, 0, 0)), EYE),
        roles=['crafter', 'snitch', 'handler', 'accountant'])
e = pt(B(EYE, ER * 1.13, (1, 1, 1.02), sub=4), SKINM, 0xdba69c)
tone_np(e, lambda co, no, c: blend(blend(c, 0x9a6878, 1 - H.sstep(0.0, 0.006, np.abs(co[:, 2] - 0.752))), 0xb98aa0, H.sstep(0.76, 0.8, co[:, 2]) * 0.4))
P.piece('lid', e, 0, 'blink', share=1.0, tint='skin', mirror=True, lod=0, low=put(uvball(ER * 1.13, u=10, v=7, rot=(math.pi / 2, 0, 0)), EYE),
        roles=['crafter', 'snitch', 'handler', 'accountant'])

# ---- brows
bw = []
for i in range(8):
    u = i / 7
    x0 = 0.018 + u * 0.095
    y0 = 0.836 + 0.013 * math.sin(u * 2.6)
    z0 = 0.168 - 0.045 * u ** 1.7
    bw.append(dict(points=[(G(x0 - 0.012, y0 - 0.008, z0)), G(x0 + 0.006, y0 + 0.006, z0 + 0.008), G(x0 + 0.034, y0 + 0.008 - 0.006 * u, z0 - 0.012)], radius=lambda v: 0.0125 * (1 - v) ** 0.6 + 0.002))
bw = remesh(H.strands(bw, 'brow', seg=8, steps=8), 0.0028, 1)
P.piece('brow', pt(bw, HAIR, 0xffffff), 80, lambda co, S: {'brow' + S: 1}, tint='hair', mirror=True, lod=0.4)

# ---- the ear: a proper one
EARF = -1
ear = tube([G(0.128, 0.735, 0.0), G(0.17, 0.75, 0.0), G(0.225, 0.775, -0.018), G(0.285, 0.8, -0.05), G(0.335, 0.812, -0.085)],
           lambda u: (0.056 * math.sin(math.pi * (0.22 + 0.78 * u ** 0.85)) ** 0.85 * (1 - 0.35 * u) + 0.007 - 0.003 * u, 0.015 * (1 - u * 0.6))[::EARF], seg=20, steps=34)
ear = join([ear, B((0.15, 0.71, 0.004), 0.021, (0.8, 1, 0.7)), B((0.15, 0.745, 0.0), 0.034, (0.8, 1, 0.55))])
ear = remesh(pt(ear, SKINM, 0xffffff), 0.003, 3)
pt(ear, SKINM, 0xffffff)
MID = kit._catmull([Vector(G(0.15, 0.742, 0.0)), Vector(G(0.2, 0.765, -0.01)), Vector(G(0.255, 0.79, -0.035)), Vector(G(0.3, 0.805, -0.062))], 30)
MIDA = np.array([tuple(q) for q in MID])


def ear_in(co):
    d = np.linalg.norm(co[:, None, :] - MIDA[None], axis=2)
    j = d.argmin(axis=1)
    u = j / 29
    return d.min(axis=1), 0.031 * np.sin(np.pi * np.clip(u * 0.9 + 0.25, 0, 1)) + 0.004


def ear_sculpt(co, no):
    d, w = ear_in(co)
    f = np.array(Vector(G(0.35, 0, 1)).normalized())
    k = H.sstep(0.1, 0.6, no @ f)
    return -0.013 * k * (1 - H.sstep(0.55, 1.05, d / w))


co0, no0 = H.vco(ear), H.vno(ear)
d0, w0 = ear_in(co0)
hol = H.sstep(0.1, 0.6, no0 @ np.array(Vector(G(0.35, 0, 1)).normalized())) * (1 - H.sstep(0.5, 1.0, d0 / w0))
H.sculpt(ear, ear_sculpt)
tone_np(ear, lambda co, no, c: blend(blend(blend(c, 0xf09a86, H.sstep(0.2, 0.33, co[:, 0]) * 0.75), 0xc0645e, hol * 0.85), 0xe8877a, spot(co, (0.15, 0.708, 0), 0.03) * 0.5))
P.piece('ear', ear, 160, lambda co, S: {'ear' + S: ramp(co.x, 0.135, 0.165), 'head': 1 - ramp(co.x, 0.135, 0.165)}, share=1.1, tint='skin', mirror=True, lod=0.3)

# ---- a mouth for shouting: teeth like a row of bad tenants
m = [pt(B((0, 0.655, 0.128), 0.05, (1.1, 1.0, 0.7), sub=4), WETM, 0x6a1c22),
     pt(B((0.004, 0.632, 0.15), 0.028, (1.1, 0.55, 0.7)), WETM, 0xe8707a)]
for i, (x, w, hh, dy) in enumerate(((-0.031, 0.015, 0.017, 0.0), (-0.0155, 0.016, 0.024, -0.002), (0.002, 0.017, 0.021, 0.001), (0.019, 0.013, 0.016, 0.003), (0.034, 0.012, 0.02, -0.004))):
    m.append(pt(BX(w, hh, 0.012, (x, 0.683 - hh / 2 + dy - 6 * x * x, 0.158), (0, 0, x * 5), 0.004), WETM, 0xf0b545 if i == 3 else 0xf6ecc8))
for i, x in enumerate((-0.02, 0.012, 0.027)):
    m.append(pt(BX(0.013, 0.014, 0.011, (x, 0.624 + 5 * x * x, 0.156), (0, 0, -x * 6), 0.004), WETM, 0xe9dcae))
m = sculpt(m, 0.0022, 1)
P.piece('mouth', m, 118, 'mouth', share=1.5, lod=0.3)
# lips are skin, whatever the skin is
P.piece('lips', pt(R(0.047, 0.0095, (0, 0.655, 0.146), (math.pi / 2, 0, 0), (1.12, 1.0, 1.0)), SKINM, 0xe08c80), 72, 'mouth', share=0.7, tint='skin', lod=0.3)

# ================================================================== hair
def locks(spec, name, tris, roles, **kw):
    """spec: (angle in degrees, 0 = front, y start, y end, radius start, radius end, thickness)"""
    st = []
    for a, y0, y1, r0, r1, th in spec:
        t = math.radians(a)
        j = rng.uniform(-0.12, 0.12)
        pts = []
        for u in (0, 0.35, 0.7, 1.0):
            r = r0 + (r1 - r0) * u + 0.016 * math.sin(u * math.pi)
            pts.append(G(math.sin(t + j * u) * r * 1.05, y0 + (y1 - y0) * u, math.cos(t + j * u) * r - 0.01))
        st.append(dict(points=pts, radius=(lambda k: lambda v: k * (1 - v) ** 0.55 + 0.0025)(th)))
    o = H.strands(st, name, seg=8, steps=10, ridges=3, ridge=0.14)
    o = remesh(o, 0.0036, 1)
    P.piece(name, pt(o, HAIR, 0xffffff), tris, kw.pop('weight', 'head'), tint='hair', roles=roles, lod=0.25, **kw)


if need('crafter', 'snitch', 'handler', 'fixer'):
    sp = []
    for i in range(17):
        a = 68 + i * 14
        side = min(abs(a - 68), abs(292 - a)) < 25
        sp.append((a, 0.85, (0.735 if side else 0.655) + rng.uniform(-0.02, 0.015), 0.148, 0.165 if side else 0.158, 0.027))
    locks(sp, 'hair_nape', 230, ['crafter', 'snitch', 'handler', 'fixer'])
if need('quant'):
    sp = []
    for i in range(22):
        a = 40 + i * 11.4
        sp.append((a, 0.875, rng.uniform(0.66, 0.77), 0.152, rng.uniform(0.18, 0.225), 0.027))
    sp += [(18, 0.89, 0.845, 0.158, 0.2, 0.017), (-6, 0.89, 0.84, 0.158, 0.205, 0.018), (-24, 0.89, 0.838, 0.158, 0.2, 0.018)]
    locks(sp, 'hair_mess', 340, ['quant'])
if need('accountant'):
    sp = []
    for i in range(19):
        a = 62 + i * 13.2
        side = min(abs(a - 62), abs(298 - a)) < 50
        sp.append((a, 0.82, 0.72 + rng.uniform(-0.03, 0.03), 0.145, 0.212 if side else 0.178, 0.03))
    for k in (-1, 0, 1):          # three hairs he still combs
        pass
    locks(sp, 'hair_tufts', 280, ['accountant'])
    st = [dict(points=[G(0.118, 0.875, -0.05 + k * 0.03), G(0.06, 0.914, -0.03 + k * 0.034), G(-0.03, 0.925, -0.02 + k * 0.036), G(-0.122, 0.872, -0.02 + k * 0.03)], radius=0.0055) for k in (-1, 0, 1)]
    P.piece('combover', pt(H.strands(st, 'comb', seg=6, steps=14), HAIR, 0xffffff), 70, 'head', share=0.7, tint='hair', roles=['accountant'], lod=0)

# beards
st = []
for i in range(15):
    a = -78 + i * 11.2
    t = math.radians(a)
    L0 = 0.075 + 0.05 * math.cos(t) ** 2 + rng.uniform(-0.012, 0.012)
    r = 0.118 + 0.012 * abs(math.sin(t))
    y0 = 0.655 + 0.062 * abs(math.sin(t)) ** 1.6 - 0.012 * math.cos(t)
    st.append(dict(points=[G(math.sin(t) * r * 1.02, y0, math.cos(t) * r + 0.008), G(math.sin(t) * (r + 0.02), y0 - L0 * 0.5, math.cos(t) * (r + 0.024) + 0.01), G(math.sin(t) * (r - 0.012), y0 - L0, math.cos(t) * r + 0.012)],
                   radius=lambda v: 0.027 * (1 - v) ** 0.5 + 0.003))
o = remesh(H.strands(st, 'beard', seg=8, steps=9, ridges=3, ridge=0.15), 0.0036, 1)
P.piece('beard', pt(o, HAIR, 0xffffff), 300, 'head', tint='hair', roles=['crafter', 'snitch', 'accountant'], lod=0.25, opt=5)


def tache(name, drop, thick, roles, opt=0, z=0.166, tris=150, goatee=False):
    st = []
    for s in (1, -1):
        for k in range(4):
            st.append(dict(points=[G(s * 0.004, 0.69 - k * 0.006, z + 0.004), G(s * 0.036, 0.686 - k * 0.007, z + 0.004), G(s * 0.072, 0.672 - drop * 0.4 - k * 0.006, z - 0.03), G(s * (0.094 - k * 0.007), 0.672 - drop, z - 0.056)],
                           radius=(lambda q: lambda v: q * (0.6 + 0.9 * v) * (1 - v) ** 0.5 + 0.003)(thick)))
    if goatee:
        for k in range(5):
            x = (k - 2) * 0.013
            st.append(dict(points=[G(x, 0.638, 0.128), G(x * 1.1, 0.612, 0.15), G(x * 0.4, 0.565 + abs(x), 0.142)], radius=lambda v: 0.014 * (1 - v) ** 0.5 + 0.003))
    o = remesh(H.strands(st, name, seg=8, steps=10), 0.003, 1)
    P.piece(name, pt(o, HAIR, 0xffffff), tris, 'head', tint='hair', roles=roles, lod=0.35, opt=opt)


tache('goatee', -0.012, 0.012, ['crafter', 'accountant', 'quant', 'snitch'], opt=6, goatee=True)
if need('handler'):
    tache('tache', 0.062, 0.017, ['handler'], z=0.168, tris=170)

# the cigarette behind the ear (his left)
cg = join([pt(T([(0.183, 0.79, 0.105), (0.186, 0.806, -0.01)], 0.0085, 10, 6), PAPER, 0xf8f4ea), pt(T([(0.186, 0.806, -0.01), (0.187, 0.811, -0.045)], 0.0088, 10, 4), PAPER, 0xe8a04a)])
P.piece('ciggy', cg, 44, 'head', roles=['crafter', 'handler', 'accountant', 'fixer'], lod=0, opt=7)

# ================================================================== hats
TILT = -0.13


def tilt(ob, a=TILT, z=0.0, piv=(0, 0.87, -0.01)):
    ob.data.transform(Matrix.Translation(GV(*piv)) @ rot3((a, 0, z)) @ Matrix.Translation(-GV(*piv)))
    return ob


def flop(ob, z0=1.03, x0=0.0, k=8.5):
    """Bend everything above z0 over to his left, like a hat that gave up."""
    def f(c):
        if c.z <= z0:
            return c
        a = (c.z - z0) * k
        r = 1 / k
        return Vector((r * (1 - math.cos(a)) + c.x * math.cos(a), c.y - 0.02 * a, z0 + r * math.sin(a) - c.x * math.sin(a) * 0.9))
    return warp(ob, f)


def w_hat(co, S):
    y = co.z
    h2 = max(ramp(y, 0.985, 1.06), ramp(co.x, 0.1, 0.14) * ramp(y, 0.955, 0.985))
    h1 = ramp(y, 0.9, 0.965)
    return {'hat2': h2, 'hat1': h1 - h2 if h1 > h2 else 0, 'head': 1 - h1}


_p = tilt(flop(apply(ball(0.001, (0, 0.01, 1.262), sub=0))))
_c = sum((v.co for v in _p.data.vertices), Vector()) / len(_p.data.vertices)
POM = (_c.x, _c.z, -_c.y)
bpy.data.objects.remove(_p)
SQUASH = lambda c: Vector((c.x, c.y, 0.87 + (c.z - 0.87) * 0.84))
if need('crafter', 'fixer'):
    h = L([(0.15, 0.852), (0.171, 0.875), (0.163, 0.925), (0.138, 0.98), (0.108, 1.04), (0.077, 1.11), (0.047, 1.18), (0.022, 1.235), (0.0, 1.25)], (0, 0, -0.01), n=60)
    h = remesh(h, 0.005, 0)
    wrinkle(h, 0.008, 15, 3, lambda c: ramp(c.z, 0.9, 1.0) * (1 - 0.6 * ramp(c.z, 1.12, 1.2)), (0.45, 0.45, 1.3))
    tilt(flop(h))
    h = colour(h, FELT, None, (1, 1, 1))
    tone_np(h, lambda co, no, c: c * (0.86 + 0.14 * H.sstep(0.86, 1.05, co[:, 2]) + 0.06 * H.fbm(co, 14, 3, 1))[:, None])
    tr = bvh(h)
    seam = stitches([front(tr, 0.05 - 0.02 * k, 0.925 + k * 0.03, 0.001)[0] for k in range(5)], 0.0028, 0.016, 0xf2e2b0)
    P.piece('hat_elf', h, 380, w_hat, tint={'crafter': 'hat', 'fixer': 0x3a3f50}, roles=['crafter', 'fixer'], lod=0.3, details=[seam],
            fit={'fixer': SQUASH})
    f = tilt(H.fleece(R(0.158, 0.03, (0, 0.878, -0.01), s=(1.06, 1, 1.03)), 420, 0.0125, 4, voxel=0.0042))
    f = colour(f, FUR, None, (1, 1, 1))
    P.piece('trim', f, 0, 'head', tint={'crafter': 0xfaf3e4, 'fixer': 0xd8263a}, roles=['crafter', 'fixer'], lod=0.3, low=soft(f, 220, 0.009, 4))
    f = H.fleece(B(POM, 0.043), 160, 0.013, 5, voxel=0.0042)
    P.piece('pompom', colour(f, FUR, None, (1, 1, 1)), 0, 'hat2', share=0.8, tint={'crafter': 0xfaf3e4, 'fixer': 0xd8263a}, roles=['crafter', 'fixer'], lod=0.4, low=soft(f, 90, 0.009, 4),
            fit={'fixer': SQUASH})
if need('crafter'):
    g = [pt(T([(s * 0.165 * math.sin(a), 0.905 + 0.004 * math.cos(a), 0.175 * math.cos(a) - 0.01) for a in (1.6, 1.2, 0.8, 0.42)], (0.005, 0.014), 8, 12), LEATH, 0x7a4a2a) for s in (1, -1)]
    for s in (1, -1):
        at = (s * 0.049, 0.913, 0.186)
        g += [pt(C(0.047, 0.044, at, (math.pi / 2 - 0.25, 0, -s * 0.22), r2=0.043), METAL, BRASS), pt(C(0.036, 0.05, (at[0], at[1] + 0.001, at[2] + 0.002), (math.pi / 2 - 0.25, 0, -s * 0.22), bevel=0.012), WETM, 0x7fe0ee)]
    g.append(pt(BX(0.03, 0.014, 0.014, (0, 0.915, 0.2)), LEATH, 0x7a4a2a))
    g = join(g)
    P.piece('goggles', g, 220, 'head', roles='crafter', lod=0.4)

if need('quant'):
    h = L([(0.15, 0.856), (0.176, 0.862), (0.18, 0.89), (0.173, 0.905), (0.18, 0.93), (0.17, 0.975), (0.128, 1.02), (0.06, 1.045), (0.0, 1.05)], (0, 0, -0.01), n=60)
    h = remesh(h, 0.004, 0)
    warp(h, lambda c: Vector((c.x + 0.03 * ramp(c.z, 0.93, 1.05), c.y + 0.085 * ramp(c.z, 0.91, 1.05), c.z - 0.035 * ramp(c.y, 0.02, 0.2) * ramp(c.z, 0.92, 1.0))))
    wrinkle(h, 0.007, 13, 8, lambda c: ramp(c.z, 0.91, 0.97), (0.5, 0.5, 1.4))
    tilt(h, -0.16)
    h = colour(h, sculpt_mat('knit_hat', 'knit', 0.95, scale=0.75, strength=1.6), None, 0x7a4fc0)
    tone_np(h, lambda co, no, c: blend(c * (1 + 0.1 * H.fbm(co, 12, 3, 2))[:, None], 0x4a2f8a, (1 - H.sstep(0.9, 0.912, co[:, 2] - 0.16 * co[:, 1] * -1 * 0)) * 0.35))
    tr = bvh(h)
    pat = stick(pt(box(0.06, 0.006, 0.036, bevel=0.004), CLOTH, 0xf0c040), tr, -0.03, 0.895, 0.001)
    P.piece('beanie', h, 460, lambda co, S: {'hat1': ramp(co.z, 0.92, 1.0), 'head': 1 - ramp(co.z, 0.92, 1.0)}, roles='quant', lod=0.3, details=[pat])
    hp = [pt(tube([G(0.178 * math.cos(a), 0.80 + 0.246 * math.sin(a), -0.012) for a in np.linspace(0.05, math.pi - 0.05, 9)], (0.02, 0.0095), 10, 30), PLAS, 0x3a3f50)]
    hp.append(pt(tube([G(0.172 * math.cos(a), 0.80 + 0.234 * math.sin(a), -0.012) for a in np.linspace(0.9, math.pi - 0.9, 7)], (0.022, 0.013), 10, 20), LEATH, 0x5a5f78))
    for s in (1, -1):
        hp += [pt(C(0.062, 0.05, (s * 0.186, 0.768, -0.004), (0, 0, math.pi / 2), bevel=0.014), PLAS, 0x3a3f50), pt(R(0.045, 0.02, (s * 0.165, 0.768, -0.004), (0, 0, math.pi / 2)), LEATH, 0x5a5f78)]
    hp.append(pt(T([(0.186, 0.72, 0.03), (0.16, 0.665, 0.11), (0.085, 0.64, 0.175)], 0.006, 8, 12), PLAS, 0x3a3f50))
    hp.append(pt(B((0.075, 0.639, 0.18), 0.016), FUR, 0x4a4f62))
    P.piece('headset', join(hp), 360, 'head', roles='quant', lod=0.3)
    P.glow('cans', R(0.05, 0.007, (0.212, 0.768, -0.004), (0, 0, math.pi / 2), seg=16, ring=5), 'head', 0x3df2ff, 0.9, roles='quant', mirror=True)

if need('snitch'):
    fc = 0x8a6f58
    br = L([(0.0, 0.868), (0.15, 0.868), (0.215, 0.863), (0.262, 0.872), (0.27, 0.882), (0.255, 0.886), (0.21, 0.876), (0.15, 0.882), (0.0, 0.884)], (0, 0, -0.008), n=0)
    cr = L([(0.16, 0.87), (0.164, 0.9), (0.158, 0.95), (0.142, 1.005), (0.118, 1.03), (0.07, 1.022), (0.0, 1.012)], (0, 0, -0.01), n=40)
    h = remesh(join([br, cr]), 0.004, 2)
    # snapped down in front, up at the back, pinched on top
    warp(h, lambda c: Vector((c.x, c.y, c.z - 0.055 * ramp(-c.y, 0.13, 0.28) + 0.04 * ramp(c.y, 0.14, 0.28))) if c.z < 0.9 else
         Vector((c.x * (1 - 0.32 * ramp(-c.y, 0.03, 0.14) * ramp(c.z, 0.92, 1.01)), c.y, c.z - 0.035 * (1 - ramp(abs(c.x), 0.0, 0.055)) * ramp(c.z, 0.97, 1.01))))
    rough_up(h, 0.004, 9, 2)
    h = colour(h, FELT, None, fc)
    tone_np(h, lambda co, no, c: blend(c * (0.95 + 0.12 * H.fbm(co, 11, 3, 6))[:, None], 0x4a3a34, H.sstep(0.93, 0.925, co[:, 2]) * H.sstep(0.878, 0.889, co[:, 2]) * (np.hypot(co[:, 0], co[:, 1]) < 0.18) * 0.0))
    tilt(h, 0.02, 0.09)
    P.piece('fedora', h, 480, 'head', roles='snitch', lod=0.35)
    b = tilt(C(0.169, 0.036, (0, 0.906, -0.01), seg=48, bevel=0.004), 0.02, 0.09)
    b = join([b, tilt(BX(0.012, 0.05, 0.05, (0.17, 0.908, 0.01), (0, 0, 0.1), 0.004), 0.02, 0.09)])
    P.piece('hatband', pt(b, CLOTH, 0xffffff), 80, 'head', share=0.7, tint='accent', roles='snitch', lod=0.6)
    card = pt(box(0.05, 0.004, 0.034, bevel=0.002), PAPER, 0xf6efd8)
    card = join([card, pt(text('PRESS', 0.0165, 0.002, (0, -0.0025, 0), bevel=0), PAPER, 0x3a2a26)])
    put(card, (0.1, 0.925, 0.139), (-0.05, 0.62, 0.25))
    P.piece('press', card, 12, 'head', share=1.2, roles='snitch', lod=0, low=put(box(0.05, 0.004, 0.034, bevel=0), (0.1, 0.925, 0.139), (-0.05, 0.62, 0.25)))

if need('handler'):
    hc = 0xa06a3c
    br = L([(0.0, 0.868), (0.15, 0.868), (0.22, 0.865), (0.285, 0.872), (0.295, 0.88), (0.283, 0.888), (0.21, 0.88), (0.15, 0.884), (0.0, 0.886)], (0, 0, -0.008), n=0)
    cr = L([(0.158, 0.87), (0.162, 0.91), (0.156, 0.97), (0.142, 1.04), (0.12, 1.075), (0.07, 1.075), (0.0, 1.06)], (0, 0, -0.01), n=40)
    h = remesh(join([br, cr]), 0.0042, 2)
    warp(h, lambda c: Vector((c.x * (1 - 0.1 * ramp(abs(c.x), 0.17, 0.29)), c.y * 1.05, c.z + 0.105 * ramp(abs(c.x), 0.15, 0.3) ** 1.3 - 0.035 * ramp(abs(c.y), 0.14, 0.3) * (1 - ramp(abs(c.x), 0.1, 0.2)))) if c.z < 0.9 else
         Vector((c.x * (1 - 0.25 * ramp(-c.y, 0.0, 0.14) * ramp(c.z, 0.95, 1.05)), c.y, c.z - 0.055 * (1 - ramp(abs(c.x), 0.0, 0.06)) * ramp(c.z, 0.99, 1.05))))
    rough_up(h, 0.005, 8, 5)
    h = colour(h, LEATH, None, hc)
    tone_np(h, lambda co, no, c: blend(blend(c * (0.96 + 0.16 * H.fbm(co, 10, 3, 6))[:, None], 0x6a4024, H.sstep(0.2, 0.5, H.fbm(co, 7, 2, 9)) * 0.45), 0xd0a070, H.sstep(0.27, 0.285, np.hypot(co[:, 0], co[:, 1])) * 0.6))
    tilt(h, -0.14, -0.05)
    band = tilt(C(0.168, 0.03, (0, 0.906, -0.01), seg=48, bevel=0.004), -0.14, -0.05)
    det = [pt(band, LEATH, 0x5a3420)]
    for a in np.linspace(-1.4, 1.4, 9):
        det.append(tilt(pt(B((0.169 * math.sin(a), 0.906, 0.169 * math.cos(a) - 0.01), 0.0085, sub=2), METAL, STEEL), -0.14, -0.05))
    P.piece('cowboy', h, 500, 'head', roles='handler', lod=0.35, details=det)
    fe = pt(tube([G(-0.166, 0.9, 0.0), G(-0.185, 0.97, -0.03), G(-0.175, 1.06, -0.075), G(-0.155, 1.12, -0.12)], lambda u: (0.026 * math.sin(math.pi * min(1, u * 0.9 + 0.08)) + 0.002, 0.004), 10, 16), HAIR, 0xffffff)
    tone_np(fe, lambda co, no, c: blend(c, 0x5a5a6a, H.sstep(0.03, 0.05, np.mod(co[:, 2] * 1.0, 0.07)) * 0.6))
    P.piece('feather', fe, 60, 'head', share=0.8, tint='accent', roles='handler', lod=0.6)

if need('accountant'):
    b = pt(tilt(R(0.166, 0.016, (0, 0.868, -0.008), s=(1.03, 1.5, 1.0)), -0.06), FELT, 0x1f6a48)
    P.piece('visorband', b, 200, 'head', share=0.8, roles='accountant', lod=0.4)
    bill = lathe([(0.16, 0.0), (0.2, 0.0), (0.245, -0.008), (0.288, -0.024), (0.291, -0.018), (0.245, 0.0), (0.2, 0.01), (0.16, 0.01)], 40)
    sector(bill, -72, 72)
    warp(bill, lambda c: Vector((c.x * (1 - 0.18 * ramp(-c.y, 0.16, 0.32)), c.y, c.z - 0.35 * c.x * c.x)))
    put(bill, (0, 0.878, -0.012), (-0.07, 0, 0))
    P.glow('visor', bill, 'head', 0x1fe07a, 0.24, roles='accountant')
    shade(P.glows[-1]['ob'], lambda co, no, c: tuple(q * (0.55 + 0.9 * ramp(math.hypot(co.x, co.y), 0.2, 0.33)) for q in c))

# ================================================================== eyewear
if need('fixer'):
    g = []
    for s in (1, -1):
        g.append(pt(BX(0.108, 0.062, 0.022, (s * 0.061, 0.776, 0.169), (-0.05, s * 0.24, -s * 0.1), 0.012, 3), WETM, 0x262830))
        g.append(pt(BX(0.012, 0.022, 0.15, (s * 0.147, 0.785, 0.085), (0, s * 0.18, 0), 0.004), PLAS, 0x262830))
        g.append(pt(BX(0.05, 0.006, 0.004, (s * 0.061 - 0.012, 0.795, 0.181), (-0.05, s * 0.24, 0.5), 0.0015), PLAS, 0x9ab0d8))
    g.append(pt(BX(0.03, 0.016, 0.014, (0, 0.795, 0.183)), PLAS, 0x262830))
    P.piece('shades', join(g), 170, 'head', roles='fixer', lod=0.5)
    st = [pt(B((-0.164, 0.735, 0.035), 0.017), PLAS, 0xf4f2ec)]
    st.append(pt(tube([G(-0.166 + 0.012 * math.cos(k * 1.9), 0.728 - k * 0.0095, 0.02 - k * 0.003 + 0.012 * math.sin(k * 1.9)) for k in range(16)], 0.0042, 6, 60), PLAS, 0xf4f2ec))
    P.piece('earpiece', join(st), 130, 'head', share=0.6, roles='fixer', lod=0)
if need('quant'):
    g = []
    for s in (1, -1):
        g.append(pt(R(0.056, 0.0085, (s * 0.068, 0.77, 0.168), (math.pi / 2 - 0.05, 0, -s * 0.18)), PLAS, 0x2a2c36))
        g.append(pt(BX(0.009, 0.014, 0.13, (s * 0.137, 0.778, 0.1), (0, s * 0.1, 0), 0.003), PLAS, 0x2a2c36))
        P.glow('lens', put(cyl(0.051, 0.008, seg=20, bevel=0), (s * 0.068, 0.77, 0.168), (math.pi / 2 - 0.05, 0, -s * 0.18)), 'head', 0x3df2ff, 0.3, roles='quant')
        for k, (dx, y0, hh, c) in enumerate(((-0.027, -0.018, 0.02, 0xff4d5a), (-0.009, -0.012, 0.03, 0x35e07a), (0.009, 0.0, 0.026, 0x35e07a), (0.027, 0.008, 0.02, 0x35e07a))):
            P.glow('tick', BX(0.01, hh, 0.004, (s * 0.068 + dx, 0.77 + y0, 0.1765 - abs(dx * 0.18) - s * dx * 0.18 + abs(dx * 0.18)), (-0.05, s * 0.18, 0), 0), 'head', c, 0.8, roles='quant')
    g.append(pt(BX(0.03, 0.008, 0.01, (0, 0.782, 0.176)), PLAS, 0x2a2c36))
    g.append(pt(BX(0.026, 0.02, 0.013, (0.0, 0.782, 0.178), (0, 0, 0.2)), CLOTH, 0xf4f1e4))          # tape: he sat on them
    P.piece('glasses', join(g), 260, 'head', roles='quant', lod=0.4)
if need('accountant'):
    g = []
    for s in (1, -1):
        g.append(pt(R(0.034, 0.005, (s * 0.043, 0.738, 0.212), (math.pi / 2 - 0.25, 0, -s * 0.12), (1.1, 1, 0.85)), METAL, BRASS))
        g.append(pt(T([(s * 0.08, 0.745, 0.205), (s * 0.13, 0.765, 0.12), (s * 0.15, 0.775, 0.03)], 0.004, 6, 8), METAL, BRASS))
    P.piece('halfmoons', join(g), 170, 'head', share=0.8, roles='accountant', lod=0)


# ================================================================== bodies
def w_body(lo=0.275, hi=0.36, belly=(0, 0.37, 0.12), br=0.13, bk=0.65):
    bc = GV(*belly)

    def f(co, S):
        up = ramp(co.z, lo, hi)
        b = max(0.0, 1 - (co - bc).length / br) ** 1.2 * bk
        return {'hips': 1 - up, 'chest': up * (1 - b), 'belly': up * b}
    return f


def patch(tree, x, y, w, h, material, col, spin=0.0, thread=0xf2e2b0, letters=None, ink=0x23242c, size=0.02):
    """A sewn-on patch with stitches and maybe a word."""
    o = [pt(box(w, 0.005, h, bevel=0.003), material, col)]
    for a, b in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
        o.append(stitches([(a[0] * w * 0.44, -0.003, a[1] * h * 0.42), (b[0] * w * 0.44, -0.003, b[1] * h * 0.42)], 0.0014, 0.008, thread))
    if letters:
        o.append(pt(text(letters, size, 0.002, (0, -0.0032, 0), bevel=0.0002), PAPER, ink))
    return stick(join(o), tree, x, y, 0.0015, spin)


if need('crafter'):
    # a barrel in a green tunic, leather apron, tool belt
    prof = [(0.0, 0.25), (0.15, 0.247), (0.192, 0.232), (0.185, 0.27), (0.176, 0.32), (0.178, 0.38), (0.162, 0.46), (0.12, 0.54), (0.066, 0.592), (0.0, 0.6)]
    t = L(prof, (0, 0, 0.006), (1, 1, 0.95), n=50)
    warp(t, lambda c: Vector((c.x, c.y, c.z - 0.034 * ramp(-c.z, -0.262, -0.235) * abs(math.sin(math.atan2(c.x, -c.y) * 4)))))
    t = remesh(join([t, B((0, 0.355, 0.055), 0.14, (1.05, 0.85, 0.95), sub=4)]), 0.0045, 3)
    wrinkle(t, 0.005, 14, 1)
    pt(t, FELT, 0x36905c)
    tr = bvh(t)
    ap = copy(t)
    ap = sector(ap, -62, 62, 0.268, 0.53)
    bmx = lambda c: abs(c.x) < 0.075 + 0.1 * (1 - ramp(c.z, 0.41, 0.45))
    bm = bmesh.new()
    bm.from_mesh(ap.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not bmx(f.calc_center_median())], context='FACES')
    bm.to_mesh(ap.data)
    bm.free()
    ap = mod(ap, 'SOLIDIFY', thickness=0.014, offset=1.0)
    ap = colour(remesh(ap, 0.0038, 2), LEATH, None, 0xb87a42)
    tone_np(ap, lambda co, no, c: blend(blend(c * (1 + 0.14 * H.fbm(co, 16, 3, 1))[:, None], 0x6a4024, H.sstep(0.15, 0.5, H.fbm(co, 11, 3, 7)) * 0.6), 0xe0a868, H.sstep(0.3, 0.6, H.fbm(co, 30, 2, 9)) * 0.25))
    belt = remesh(join([R(0.182, 0.012, (0, 0.352, 0.012), s=(1.02, 1.5, 1.06), seg=60)]), 0.004, 1)
    ta = bvh(join([copy(ap), copy(t)]))
    parts = [t, ap, pt(belt, LEATH, 0x5a3a26)]
    for s in (1, -1):       # pouches on the hips and apron straps
        parts.append(pt(BX(0.05, 0.075, 0.08, (s * 0.192, 0.325, 0.03), (0, 0, s * 0.1), 0.012), LEATH, 0x8a5a34))
        parts.append(pt(BX(0.056, 0.026, 0.086, (s * 0.194, 0.358, 0.03), (0, 0, s * 0.1), 0.008), LEATH, 0x6a4226))
        parts.append(pt(T([(s * 0.066, 0.52, 0.112), (s * 0.075, 0.572, 0.045), (s * 0.05, 0.585, -0.05)], (0.013, 0.006), 8, 12), LEATH, 0x6a4226))
    for x, y, z, r, c, k in ((0.19, 0.39, 0.055, 0.007, 0xd8263a, 0.05), (0.2, 0.385, 0.02, 0.008, 0xf0c040, -0.06), (-0.2, 0.39, 0.045, 0.008, 0x3a7ad0, 0.05), (-0.195, 0.385, 0.01, 0.0065, 0xb0bac8, -0.03)):
        parts.append(pt(C(r, 0.085, (x, y, z), (0, 0, k)), PLAS, c))
    hi = sculpt(parts, 0.0038, 1)
    tr = bvh(hi)
    det = [patch(tr, 0.0, 0.462, 0.1, 0.05, CLOTH, 0xf5c542, 0.07, 0x7a4a12, 'WAGMI', 0x23242c, 0.0235), stick(pt(join([box(0.058, 0.014, 0.05, bevel=0.008)]), METAL, BRASS), tr, 0, 0.352, 0.002),
           stick(pt(box(0.03, 0.017, 0.024, bevel=0.004), LEATH, 0x5a3a26), tr, 0, 0.352, 0.004), patch(tr, 0.075, 0.3, 0.05, 0.042, FELT, 0xd8263a, -0.2)]
    P.piece('body_crafter', hi, 800, w_body(), roles='crafter', lod=0.28, details=det)

if need('quant'):
    prof = [(0.0, 0.248), (0.12, 0.246), (0.138, 0.262), (0.15, 0.3), (0.145, 0.36), (0.138, 0.44), (0.122, 0.52), (0.085, 0.58), (0.05, 0.6), (0.0, 0.605)]
    t = L(prof, (0, 0, -0.002), (1.04, 1, 0.92), n=50)
    t = remesh(join([t, B((0, 0.55, -0.035), 0.075, (1.3, 0.7, 0.9))]), 0.0042, 4)
    wrinkle(t, 0.007, 13, 4)
    pt(t, KNIT, 0x8658d0)
    tone_np(t, lambda co, no, c: blend(c * (1 + 0.08 * H.fbm(co, 12, 3, 1))[:, None], 0x4a2f8a, (1 - H.sstep(0.268, 0.274, co[:, 2]))))
    neck = pt(R(0.064, 0.017, (0, 0.59, 0.004), (0.15, 0, 0)), KNIT, 0x4a2f8a)
    hi = sculpt([t, neck], 0.0036, 1)
    tr = bvh(hi)
    det = []
    p0 = 0.33
    for i, (o, c) in enumerate(((0.35, 0.33), (0.33, 0.37), (0.37, 0.355), (0.355, 0.40), (0.4, 0.385), (0.385, 0.45), (0.45, 0.30))):
        a = (i - 3) * 0.036
        up = c > o
        kc = 0x4af08a if up else 0xff5a5a
        det.append(stick(pt(box(0.021, 0.008, abs(c - o) + 0.006, bevel=0.003), KNIT, kc), tr, a, (o + c) / 2 + 0.03, 0.0005))
        det.append(stick(pt(box(0.0055, 0.007, abs(c - o) + 0.045, bevel=0.002), KNIT, kc), tr, a, (o + c) / 2 + 0.03, 0.0))
    det.append(stick(pt(box(0.045, 0.004, 0.03, bevel=0.002), sculpt_mat('stain', 'smooth', 0.4), 0x8a5a3a), tr, 0.085, 0.545, 0.0, 0.4))      # soup
    P.piece('body_quant', hi, 640, w_body(), roles='quant', lod=0.28, share=1.1, details=det)
    can = [pt(C(0.026, 0.085, (0.155, 0.33, 0.055), (0.1, 0, -0.14), bevel=0.008), METAL, 0xb8f03a), pt(C(0.0265, 0.034, (0.155, 0.33, 0.055), (0.1, 0, -0.14), bevel=0.001), PLAS, 0x3a3f50),
           pt(R(0.022, 0.003, (0.161, 0.374, 0.058), (0.1, 0, -0.14)), METAL, STEEL)]
    P.piece('can', join(can), 90, 'hips', share=0.8, roles='quant', lod=0.4)

if need('snitch'):
    prof = [(0.0, 0.12), (0.17, 0.112), (0.196, 0.118), (0.186, 0.2), (0.166, 0.3), (0.142, 0.378), (0.142, 0.42), (0.144, 0.48), (0.122, 0.54), (0.075, 0.59), (0.0, 0.6)]
    t = L(prof, (0, 0, 0.004), (1, 1, 0.92), n=60)
    t = remesh(t, 0.0045, 2)
    wrinkle(t, 0.007, 12, 7, lambda c: 1 - 0.5 * ramp(c.z, 0.4, 0.5), (1, 1, 0.12))
    pt(t, CLOTH, 0xd8b078)
    tone_np(t, lambda co, no, c: blend(c * (1 + 0.07 * H.fbm(co, 9, 3, 1))[:, None], 0x8a6a48, (1 - H.sstep(0.12, 0.2, co[:, 2])) * 0.6))
    ov = pt(panel([(r + 0.004, z) for r, z in prof[2:9]], -36, 14, 0.01, 60, 0.12, 0.56, (1, 0.92, 1), 40), CLOTH, 0xe2bc84)
    parts = [t, ov, pt(R(0.144, 0.011, (0, 0.39, 0.004), s=(1.02, 1.7, 0.96), seg=60), LEATH, 0x8a5a34)]
    for s in (1, -1):
        parts.append(pt(T([(s * 0.062, 0.575, 0.03), (s * 0.115, 0.56, 0.006), (s * 0.15, 0.535, -0.002)], (0.007, 0.02), 8, 10), CLOTH, 0xe2bc84))
        lap = pt(slab([(0.0, 0.0), (0.066, 0.03), (0.076, -0.03), (0.02, -0.1)] if s > 0 else [(0.0, 0.0), (-0.066, 0.03), (-0.076, -0.03), (-0.02, -0.1)], 0.012, bevel=0.004), CLOTH, 0xe8c48c)
        parts.append(stick(lap, bvh(copy(t)), s * 0.012, 0.548, 0.008))
    # the collar, up round his ears
    cl = panel([(0.082, 0.545), (0.108, 0.6), (0.138, 0.655), (0.148, 0.675)], 38, 180, 0.012, 60, smooth_profile=14)
    cl = join([cl, panel([(0.082, 0.545), (0.108, 0.6), (0.138, 0.655), (0.148, 0.675)], -180, -38, 0.012, 60, smooth_profile=14)])
    parts.append(pt(cl, CLOTH, 0xd0a870))
    hi = sculpt(parts, 0.0038, 1)
    tr = bvh(hi)
    det = [stick(pt(R(0.022, 0.005, (0, 0, 0), (math.pi / 2, 0, 0), (1, 1, 1.1)), METAL, BRASS), tr, 0.02, 0.39, 0.003)]
    for y in (0.34, 0.27, 0.2, 0.45):
        for x in (-0.055, 0.035):
            det.append(stick(pt(put(cyl(0.012, 0.007, seg=16, bevel=0.002), (0, 0, 0), (math.pi / 2, 0, 0)), PLAS, 0x5a3a26), tr, x, y, 0.001))
    det.append(stick(pt(box(0.06, 0.006, 0.014, bevel=0.003), CLOTH, 0xb88f5c), tr, 0.1, 0.32, 0.002, 0.25))
    det.append(stick(pt(join([box(0.05, 0.006, 0.05, bevel=0.002)]), PAPER, 0xf6f0dc), tr, 0.1, 0.34, 0.0, 0.2))
    det.append(patch(tr, -0.11, 0.18, 0.05, 0.05, CLOTH, 0x9a7048, 0.2))

    def w_coat(co, S):
        up = ramp(co.z, 0.3, 0.4)
        leg = (1 - ramp(co.z, 0.12, 0.3)) * 0.55
        L_ = ramp(co.x, -0.08, 0.08)
        return {'chest': up, 'hips': (1 - up) * (1 - leg), 'legL': (1 - up) * leg * L_, 'legR': (1 - up) * leg * (1 - L_)}
    P.piece('body_snitch', hi, 840, w_coat, roles='snitch', lod=0.3, details=det)

if need('handler'):
    prof = [(0.0, 0.245), (0.135, 0.245), (0.158, 0.275), (0.165, 0.33), (0.168, 0.4), (0.166, 0.47), (0.135, 0.54), (0.075, 0.592), (0.0, 0.6)]
    t = L(prof, (0, 0, 0.004), (1.08, 1, 0.9), n=50)
    t = remesh(t, 0.0045, 3)
    wrinkle(t, 0.004, 15, 11)
    bib = copy(t)
    pt(t, CLOTH, 0xe06038)

    def plaid(co, no, c):
        a = np.arctan2(co[:, 0], -co[:, 1]) * 0.16
        v = (np.mod(a + 10, 0.05) < 0.02).astype(float) + (np.mod(co[:, 2], 0.05) < 0.02)
        return blend(c, 0x7a2420, v * 0.38)
    tone_np(t, plaid)
    den = []
    lo = sector(copy(bib), -181, 181, -1, 0.352)
    fr = sector(copy(bib), -36, 36, 0.33, 0.5)
    bk = copy(bib)
    bm = bmesh.new()
    bm.from_mesh(bk.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not (f.calc_center_median().y > 0.05 and 0.33 < f.calc_center_median().z < 0.52 and abs(f.calc_center_median().x) < 0.2 - 0.3 * (f.calc_center_median().z - 0.33))], context='FACES')
    bm.to_mesh(bk.data)
    bm.free()
    for q in (lo, fr, bk):
        q = remesh(mod(q, 'SOLIDIFY', thickness=0.013, offset=1.0), 0.004, 1)
        den.append(pt(q, DENIM, 0x4a7ac0))
    for s in (1, -1):
        den.append(pt(T([(s * 0.07, 0.49, 0.15), (s * 0.085, 0.555, 0.09), (s * 0.075, 0.592, 0.0), (s * 0.05, 0.55, -0.1), (s * 0.03, 0.5, -0.145)], (0.017, 0.007), 8, 24), DENIM, 0x4a7ac0))
    bpy.data.objects.remove(bib)
    hi = sculpt([t, *den], 0.0038, 1)
    tone_np(hi, lambda co, no, c: c * (1 + 0.1 * H.fbm(co, 14, 3, 1))[:, None])
    tr = bvh(hi)
    det = []
    for s in (1, -1):
        det.append(stick(pt(put(cyl(0.017, 0.008, seg=20, bevel=0.003), rot=(math.pi / 2, 0, 0)), METAL, BRASS), tr, s * 0.07, 0.482, 0.002))
    pk = [pt(box(0.1, 0.006, 0.07, bevel=0.004), DENIM, 0x5a8ad0), stitches([(-0.045, -0.004, 0.028), (-0.045, -0.004, -0.03), (0.045, -0.004, -0.03), (0.045, -0.004, 0.028), (-0.045, -0.004, 0.028)], 0.0015, 0.008, 0xf0b545)]
    det.append(stick(join(pk), tr, 0, 0.42, 0.001))
    det.append(stick(pt(put(cyl(0.02, 0.006, seg=20, bevel=0.002), rot=(math.pi / 2, 0, 0)), METAL, STEEL), tr, 0.03, 0.455, 0.004))      # a tin of something in the pocket
    det.append(stick(stitches([(-0.18, 0, 0), (0.18, 0, 0)], 0.0015, 0.008, 0xf0b545), tr, 0, 0.345, 0.002) if False else patch(tr, -0.1, 0.295, 0.055, 0.045, DENIM, 0x7aa6e0, 0.15))
    P.piece('body_handler', hi, 720, w_body(), roles='handler', lod=0.28, details=det)
    # the lasso, over the left shoulder and round him like a sash
    ro = []
    for i in range(3):
        rr = R(0.188 + i * 0.006, 0.0135, (0.004, 0.452 - i * 0.016, 0.006 + i * 0.004), (0, 0, 0.74 + i * 0.06), (1, 1, 0.92), 70, 10)
        q = pt(rr, WOOD, 0xe6c07a if i != 1 else 0xd0a25c)
        ro.append(q)
    ro = join(ro)
    tone_np(ro, lambda co, no, c: blend(c, 0x8a6030, (np.sin(np.arctan2(co[:, 0], -co[:, 1]) * 70 + co[:, 2] * 420) < -0.35) * 0.6))
    lo = join([R(0.188 + i * 0.006, 0.0135, (0.004, 0.452 - i * 0.016, 0.006 + i * 0.004), (0, 0, 0.74 + i * 0.06), (1, 1, 0.92), 20, 5) for i in range(3)])
    P.piece('lasso', ro, 0, 'chest', share=0.7, roles='handler', lod=0.4, low=lo)

if need('fixer'):
    prof = [(0.0, 0.232), (0.146, 0.23), (0.164, 0.24), (0.158, 0.3), (0.158, 0.36), (0.176, 0.45), (0.176, 0.515), (0.13, 0.565), (0.07, 0.595), (0.0, 0.602)]
    t = L(prof, (0, 0, 0.0), (1.12, 1, 0.88), n=50)
    sh = [B((s * 0.15, 0.532, -0.004), 0.058, (1.15, 0.85, 1.05)) for s in (1, -1)]
    t = remesh(join([t, *sh]), 0.0045, 3)
    wrinkle(t, 0.004, 13, 5, lambda c: 1 - ramp(c.z, 0.36, 0.44))
    pt(t, CLOTH, 0x525a72)
    tone_np(t, lambda co, no, c: blend(c, 0x8a93b0, (np.mod(np.arctan2(co[:, 0], -co[:, 1]) * 0.17 + 10, 0.017) < 0.0026) * 0.55))         # pinstripes
    tr0 = bvh(copy(t))
    parts = [t]
    sv = pt(slab([(-0.052, 0.045), (0.052, 0.045), (0.0, -0.11)], 0.016, bevel=0.004), CLOTH, 0xf6f2ea)
    parts.append(stick(sv, tr0, 0, 0.545, 0.001))
    for s in (1, -1):
        q = [(0.03, 0.055), (0.088, 0.02), (0.098, -0.012), (0.074, -0.02), (0.08, -0.034), (0.0, -0.125)]
        parts.append(stick(pt(slab([(s * x, z) for x, z in (q if s > 0 else q)][::s], 0.015, bevel=0.004), CLOTH, 0x626b86), tr0, 0, 0.54, 0.008))
    parts.append(pt(R(0.06, 0.013, (0, 0.588, 0.0), (0.12, 0, 0), (1, 1.4, 1)), CLOTH, 0xf6f2ea))
    hi = sculpt(parts, 0.0036, 1)
    tr = bvh(hi)
    det = [stick(pt(box(0.044, 0.008, 0.02, bevel=0.003), CLOTH, 0xf6f2ea), tr, 0.112, 0.485, 0.001, -0.1)]
    for y in (0.4, 0.34):
        det.append(stick(pt(put(cyl(0.012, 0.007, seg=16, bevel=0.002), rot=(math.pi / 2, 0, 0)), PLAS, 0x2c303c), tr, 0.008, y, 0.001))
    for s in (1, -1):
        det.append(stick(pt(box(0.06, 0.006, 0.016, bevel=0.003), CLOTH, 0x454c62), tr, s * 0.1, 0.32, 0.002, s * 0.12))
    det.append(stick(pt(box(0.004, 0.004, 0.17, bevel=0.001), CLOTH, 0x363c4e), tr, 0.012, 0.32, 0.001, 0.0))
    P.piece('body_fixer', hi, 760, w_body(0.275, 0.35, br=0.1, bk=0.3), roles='fixer', lod=0.28, details=det)
    tie = slab([(-0.015, 0.05), (0.015, 0.05), (0.011, 0.028), (0.024, -0.07), (0.0, -0.098), (-0.024, -0.07), (-0.011, 0.028)], 0.012, bevel=0.004)
    tie = stick(join([tie, box(0.034, 0.016, 0.026, (0, -0.004, 0.042), bevel=0.007)]), tr, 0.0, 0.53, 0.008)
    P.piece('tie', pt(tie, FELT, 0xffffff), 60, 'chest', share=0.8, tint='accent', roles='fixer', lod=0.7)

if need('accountant'):
    prof = [(0.0, 0.245), (0.14, 0.24), (0.172, 0.262), (0.186, 0.32), (0.176, 0.39), (0.144, 0.46), (0.11, 0.53), (0.066, 0.588), (0.0, 0.6)]
    t = L(prof, (0, 0, 0.006), (1.0, 1, 0.95), n=50)
    t = remesh(join([t, B((0, 0.335, 0.05), 0.145, (1.05, 0.8, 0.95), sub=4)]), 0.0045, 3)
    wrinkle(t, 0.003, 15, 6)
    v = copy(t)
    pt(t, CLOTH, 0xf4eee0)
    bm = bmesh.new()
    bm.from_mesh(v.data)

    def waist(f):
        c = f.calc_center_median()
        if c.z < 0.262 or c.z > 0.575 or (abs(c.x) > 0.105 and c.z > 0.43):
            return False
        if c.y < 0:
            return abs(c.x) > (c.z - 0.42) * 0.52 and c.z > 0.262 + 0.02 * (1 - min(1, abs(abs(c.x) - 0.045) / 0.05))
        return True
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not waist(f)], context='FACES')
    bm.to_mesh(v.data)
    bm.free()
    v = pt(remesh(mod(v, 'SOLIDIFY', thickness=0.013, offset=1.0), 0.0038, 1), CLOTH, 0xa8683a)
    tone_np(v, lambda co, no, c: blend(c, 0x7a4526, (np.mod(co[:, 0] + co[:, 2] + 1, 0.036) < 0.004) * 0.55 + (np.mod(co[:, 0] - co[:, 2] + 1, 0.036) < 0.004) * 0.55))
    hi = sculpt([t, v, pt(R(0.066, 0.014, (0, 0.588, 0.002), (0.12, 0, 0), (1, 1.4, 1)), CLOTH, 0xf8f4ea)], 0.0036, 1)
    tr = bvh(hi)
    det = []
    for i, y in enumerate((0.3, 0.345, 0.39, 0.43)):
        if i != 1:       # one button has already given up
            det.append(stick(pt(put(cyl(0.0125, 0.008, seg=16, bevel=0.003), rot=(math.pi / 2, 0, 0)), METAL, BRASS), tr, 0.0, y, 0.001))
    ch = [front(tr, 0.01 + 0.1 * u, 0.345 - 0.05 * math.sin(u * math.pi) + 0.012 * u, 0.004)[0] for u in np.linspace(0, 1, 12)]
    det += [pt(ball(0.006, tuple(ch[k // 2] if k % 2 == 0 or k // 2 + 1 > 11 else (ch[k // 2] + ch[k // 2 + 1]) / 2), sub=1), METAL, BRASS) for k in range(23)]
    det.append(stick(pt(box(0.05, 0.006, 0.012, bevel=0.003), CLOTH, 0x7a4526), tr, 0.112, 0.35, 0.002, -0.1))
    det.append(stick(pt(box(0.004, 0.004, 0.17, bevel=0.001), CLOTH, 0x7a4526), tr, 0.014, 0.35, 0.001))
    for k, c in enumerate((0xd8263a, 0x3a7ad0, 0x36905c)):
        det.append(stick(pt(put(cyl(0.0055, 0.05, seg=10, bevel=0.002), (0, 0.02, 0)), PLAS, c), tr, -0.072 - k * 0.013, 0.43, 0.004, 0.05 * (k - 1)))
    P.piece('body_accountant', hi, 740, w_body(), roles='accountant', lod=0.28, details=det)
    bow = [B((s * 0.034, 0.553, 0.118), 0.03, (1.15, 0.8, 0.5)) for s in (1, -1)] + [B((0, 0.553, 0.124), 0.014)]
    P.piece('bow', pt(remesh(join(bow), 0.003, 1), FELT, 0xffffff), 90, 'chest', share=0.8, tint='accent', roles='accountant', lod=0.6)
    P.piece('garter', pt(R(0.052, 0.011, (SX, 0.475, 0)), CLOTH, 0xffffff), 70, lambda co, S: {'arm' + S: 1}, share=0.6, tint='accent', roles='accountant', mirror=True, lod=0.6)

# neckerchief: crafter and handler
if need('crafter', 'handler'):
    k = [R(0.082, 0.026, (0, 0.582, 0.004), (0.18, 0, 0), (1.05, 0.95, 1.0))]
    k.append(put(slab([(-0.075, 0.03), (0.075, 0.03), (0.0, -0.085)], 0.02, bevel=0.008), (0, 0.565, 0.112), (-0.42, 0, 0)))
    k += [B((-0.045, 0.59, -0.1), 0.022, (1, 0.8, 1)), T([(-0.045, 0.59, -0.1), (-0.075, 0.56, -0.135), (-0.085, 0.51, -0.14)], (0.022, 0.007), 8, 8), T([(-0.045, 0.59, -0.1), (-0.03, 0.55, -0.14), (-0.035, 0.5, -0.145)], (0.02, 0.007), 8, 8)]
    k = remesh(join(k), 0.0042, 2)
    wrinkle(k, 0.006, 26, 2)
    pt(k, CLOTH, 0xffffff)
    tone_np(k, lambda co, no, c: c * np.where(np.hypot(np.mod(co[:, 0] + 1, 0.032) - 0.016, np.mod(co[:, 2] + 0.4 * co[:, 1] + 1, 0.032) - 0.016) < 0.0065, 1.0, 0.68)[:, None])
    P.piece('kerchief', k, 220, 'chest', tint='accent', roles=['crafter', 'handler'], lod=0.3)

# ================================================================== arms
FATARM = lambda c: Vector((SX + 0.012 + (c.x - SX) * 1.26, c.y * 1.26, c.z))


def w_arm(co, S):
    f = 1 - ramp(co.z, 0.395, 0.455)
    return {'arm' + S: 1 - f, 'fore' + S: f}


if need('quant', 'snitch', 'handler', 'fixer', 'accountant'):
    o = [T([(SX - 0.004, 0.555, 0), (SX + 0.002, 0.5, 0), (SX + 0.003, 0.43, -0.003), (SX + 0.001, 0.37, 0), (SX, 0.338, 0)], lambda u: 0.054 - 0.008 * u + 0.004 * math.sin(u * 9), 18, 30), B((SX - 0.006, 0.548, 0), 0.053)]
    o = remesh(join(o), 0.0038, 2)
    wrinkle(o, 0.006, 19, 4, lambda c: 0.45 + 0.55 * max(0, 1 - abs(c.z - 0.425) / 0.05) + 0.4 * (1 - ramp(c.z, 0.34, 0.38)), (0.5, 0.5, 1.5))
    cuff = R(0.041, 0.0135, (SX, 0.343, 0), s=(1, 1.3, 1))
    o = sculpt([pt(o, CLOTH, 0xffffff), pt(cuff, CLOTH, 0xe4e0dc)], 0.0034, 1)
    P.piece('sleeve', o, 190, w_arm, tint={'quant': 0x8658d0, 'snitch': 0xd8b078, 'handler': 0xd05636, 'fixer': 0x525a72, 'accountant': 0xf4eee0}, mirror=True, lod=0.3,
            roles=['quant', 'snitch', 'handler', 'fixer', 'accountant'], fit={'fixer': FATARM})
if need('crafter'):
    o = remesh(join([T([(SX - 0.004, 0.555, 0), (SX + 0.002, 0.5, 0), (SX + 0.002, 0.445, 0)], lambda u: 0.059 - 0.004 * u, 18, 20), B((SX - 0.006, 0.548, 0), 0.058)]), 0.0038, 2)
    wrinkle(o, 0.005, 18, 9, None, (0.5, 0.5, 1.4))
    o = sculpt([pt(o, FELT, 0x36905c), pt(R(0.047, 0.0155, (SX, 0.446, 0), (0.1, 0, 0.08)), FELT, 0x49a870)], 0.0034, 1)
    P.piece('sleeve_short', o, 170, w_arm, roles='crafter', mirror=True, lod=0.35)
    o = pt(remesh(T([(SX, 0.47, 0), (SX + 0.004, 0.41, -0.002), (SX + 0.002, 0.37, 0), (SX, 0.32, 0)], lambda u: 0.04 - 0.008 * u, 14, 24), 0.0034, 1), SKINM, 0xffffff)
    tone_np(o, lambda co, no, c: blend(blend(c, 0x8a5a44, (H.vnoise(np.stack([co[:, 0] * 420, co[:, 1] * 420, co[:, 2] * 120], 1), 3) > 0.8) * 0.45), 0xf09a86, H.sstep(0.43, 0.41, co[:, 2]) * H.sstep(0.36, 0.4, co[:, 2]) * 0.3))
    tr = bvh(o)
    # the tattoo: a heart, with a word under it he regrets
    pts = [(0.013 * math.sin(a) ** 3 * 1.0, 0.0008 * (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a))) for a in np.linspace(0, math.tau, 26)[:-1]]
    ht = join([pt(slab(pts[::-1], 0.003, bevel=0), SKINM, 0xd86a72), pt(text('HODL', 0.014, 0.003, (0, 0, -0.022), bevel=0), SKINM, 0x4a5a8a)])
    ht.data.transform(Matrix.Rotation(math.radians(55), 4, 'Z'))
    ht.data.transform(Matrix.Translation(Vector((SX + 0.03, -0.021, 0.395))))
    P.piece('forearm', o, 110, w_arm, tint='skin', roles='crafter', mirror=True, lod=0.4, details=[ht])

# ---- hands: a fist round whatever it is holding (props run along Z through the palm)
HS = 1.28


def hand_part(o):
    o.data.transform(Matrix.Translation(GV(SX, 0.316, 0)) @ Matrix.Scale(HS, 4) @ Matrix.Translation(-GV(SX, 0.316, 0)))
    return o


hd = [B((SX + 0.012, 0.302, 0.0), 0.037, (0.72, 1.05, 1.08)), T([(SX, 0.345, 0), (SX + 0.004, 0.318, 0)], 0.026, 12, 6)]
for i, z in enumerate((0.027, 0.0, -0.026)):
    r = (0.0142, 0.0148, 0.0132)[i]
    hd += [T([(SX + 0.02, 0.29, z), (SX + 0.012, 0.268, z), (SX - 0.012, 0.266, z), (SX - 0.026, 0.284, z), (SX - 0.02, 0.303, z)], r, 10, 14), B((SX + 0.014, 0.272, z), r * 1.12, sub=2)]
hd.append(T([(SX + 0.008, 0.322, 0.03), (SX - 0.01, 0.318, 0.047), (SX - 0.028, 0.302, 0.04)], lambda u: 0.0148 - 0.002 * u, 10, 12))
o = hand_part(remesh(join(hd), 0.0027, 2))
pt(o, SKINM, 0xffffff)
tone_np(o, lambda co, no, c: blend(blend(c, 0xf0907c, H.sstep(0.29, 0.262, co[:, 2]) * 0.55), 0xc0705e, H.sstep(0.15, 0.4, -H.fbm(co, 60, 2, 3)) * 0.2))
wh = lambda co, S: {'hand' + S: ramp(0.345 - co.z, 0.0, 0.02), 'fore' + S: 1 - ramp(0.345 - co.z, 0.0, 0.02)}
P.piece('hand', o, 200, wh, share=0.95, tint={'snitch': 0x7a5236, 'handler': 0xe8bc78, 'fixer': 'skin', '*': 'skin'}, mirror=True, lod=0.25)

# ================================================================== legs and feet
o = remesh(join([T([(0.064, 0.33, 0.0), (0.067, 0.25, 0.004), (0.067, 0.18, 0.004), (0.066, 0.1, 0.0)], lambda u: 0.066 - 0.012 * u, 16, 24)]), 0.004, 2)
wrinkle(o, 0.007, 17, 6, lambda c: 0.35 + 0.65 * (1 - ramp(c.z, 0.1, 0.2)), (0.4, 0.4, 1.6))
pt(o, CLOTH, 0xffffff)


def w_leg(co, S):
    top = ramp(co.z, 0.285, 0.34)
    sh = 1 - ramp(co.z, 0.145, 0.215)
    return {'hips': top, 'leg' + S: (1 - top) * (1 - sh), 'shin' + S: sh}


TROUS = {'crafter': 0x9a6a42, 'quant': 0x6a7490, 'snitch': 0x565a70, 'handler': 0x4a7ac0, 'fixer': 0x525a72, 'accountant': 0x6a6470}
P.piece('leg', o, 150, w_leg, tint=TROUS, mirror=True, lod=0.35, fit={'fixer': lambda c: Vector((0.07 + (c.x - 0.066) * 1.12, c.y * 1.1, c.z)), 'quant': lambda c: Vector((0.062 + (c.x - 0.066) * 0.86, c.y * 0.86, c.z)),
                                                                     'handler': lambda c: Vector((c.x + 0.012 * math.sin(max(0, min(1, (0.33 - c.z) / 0.25)) * math.pi), c.y, c.z))})
WF = lambda co, S: {'foot' + S: 1}
if need('crafter', 'handler', 'fixer'):
    b = [pt(B((0.071, 0.05, 0.052), 0.056, (0.98, 0.82, 1.25), sub=4), LEATH, 0xffffff), pt(C(0.05, 0.1, (0.066, 0.092, -0.006), r2=0.056, bevel=0.012), LEATH, 0xffffff), pt(B((0.067, 0.045, -0.02), 0.052, (1, 0.85, 1)), LEATH, 0xffffff)]
    b.append(pt(R(0.053, 0.0095, (0.066, 0.138, -0.006), s=(1, 1.4, 1)), LEATH, 0xcfc6bc))
    b = [remesh(join(b), 0.0036, 3)]
    warp(b[0], lambda c: Vector((c.x, c.y, max(0.012, c.z))))
    wrinkle(b[0], 0.004, 28, 3, lambda c: ramp(c.z, 0.05, 0.09), (0.4, 0.4, 1.4))
    pt(b[0], LEATH, 0xffffff)
    sole = remesh(join([put(cyl(0.057, 0.024, bevel=0.006), (0.07, 0.012, 0.062)), put(cyl(0.05, 0.024, bevel=0.006), (0.067, 0.012, -0.022)), BX(0.1, 0.022, 0.08, (0.069, 0.012, 0.02))]), 0.0036, 1)
    b.append(pt(sole, PLAS, 0x7a6a62))
    b = sculpt(b, 0.0034, 1)
    tone_np(b, lambda co, no, c: blend(c * (1 + 0.1 * H.fbm(co, 24, 3, 1))[:, None], 0xf4f6ff, H.sstep(0.05, 0.02, co[:, 2]) * H.sstep(0.1, 0.4, H.fbm(co, 26, 3, 8)) * 0.8))
    det = []
    for i in range(4):
        y, z = 0.082 + i * 0.016, 0.062 - i * 0.0075
        for s in (1, -1):
            det.append(pt(T([(0.068 - s * 0.02, y - 0.004, z - 0.004), (0.068, y + 0.002, z + 0.004), (0.068 + s * 0.02, y + 0.008, z - 0.006)], 0.0034, 6, 8), CLOTH, 0xe8d8b0))
    P.piece('boot', b, 180, WF, share=0.9, tint={'crafter': 0xb07040, 'handler': 0x9a5a3a, 'fixer': 0x3a3c48}, roles=['crafter', 'handler', 'fixer'], mirror=True, lod=0.3, details=det)
if need('quant', 'snitch', 'accountant'):
    b = [B((0.07, 0.044, 0.035), 0.05, (0.95, 0.8, 1.4), sub=4), B((0.067, 0.05, -0.02), 0.047, (1, 1.0, 1)), C(0.044, 0.06, (0.066, 0.095, -0.012), r2=0.052, bevel=0.012),
         T([(0.07, 0.036, 0.08), (0.071, 0.05, 0.125), (0.072, 0.085, 0.142), (0.072, 0.108, 0.122)], lambda u: 0.032 * (1 - u) ** 0.8 + 0.008, 12, 16)]
    b = remesh(join(b), 0.0036, 3)
    warp(b, lambda c: Vector((c.x, c.y, max(0.008, c.z))))
    wrinkle(b, 0.0025, 30, 2)
    pt(b, FELT, 0xffffff)
    tone_np(b, lambda co, no, c: blend(blend(c, 0x9a8a80, H.sstep(0.022, 0.016, co[:, 2]) * 0.8), 0xf4f6ff, H.sstep(0.05, 0.02, co[:, 2]) * H.sstep(0.1, 0.4, H.fbm(co, 26, 3, 8)) * 0.8))
    det = [pt(B((0.072, 0.115, 0.115), 0.0165), METAL, BRASS)]
    lo = join([decimate(copy(b), 190), uvball(0.0165, G(0.072, 0.115, 0.115), u=7, v=5)])
    P.piece('curlshoe', b, 0, WF, share=0.9, tint={'quant': 0x4a2f8a, 'snitch': 0x8a5a3a, 'accountant': 0x2f8a55}, roles=['quant', 'snitch', 'accountant'], mirror=True, lod=0.35, details=det, low=lo)

# ================================================================== props (gripped along Z)
HR, HL = (-SX, 0.312, 0), (SX, 0.312, 0)


def at(ob, base):
    ob.data.transform(Matrix.Translation(GV(*base)))
    return ob


if need('crafter'):
    h = [pt(C(0.0135, 0.28, (0, 0, 0.09), (math.pi / 2, 0, 0), r2=0.0165), WOOD, 0xd89a58), pt(BX(0.078, 0.1, 0.08, (0, 0.012, 0.215), bevel=0.014), METAL, 0x7f8aa0),
         pt(BX(0.09, 0.034, 0.092, (0, -0.056, 0.215), bevel=0.01), METAL, STEEL), pt(BX(0.066, 0.05, 0.03, (0, 0.075, 0.215), bevel=0.012), METAL, 0x7f8aa0),
         pt(R(0.0165, 0.0055, (0, 0, 0.155), (math.pi / 2, 0, 0)), CLOTH, 0xd8263a), pt(R(0.0165, 0.0055, (0, 0, 0.145), (math.pi / 2, 0, 0)), CLOTH, 0xd8263a)]
    P.piece('hammer', at(join(h), HR), 210, 'propR', roles='crafter', lod=0.5, share=0.9)
if need('quant'):
    ph = [pt(BX(0.135, 0.018, 0.225, (0, 0.012, 0.055), bevel=0.008), PLAS, 0x3a3f50), pt(BX(0.04, 0.008, 0.04, (0.035, 0.001, 0.13), bevel=0.004), METAL, 0x6a7090)]
    P.piece('phone', at(join(ph), HL), 0, lambda co, S: {'prop' + S: 1}, roles='quant', mirror=True, lod=1, share=0.7, low=at(BX(0.135, 0.018, 0.225, (0, 0.012, 0.055), bevel=0.006, seg=1), HL))
    P.glow('screen', at(BX(0.12, 0.002, 0.205, (0, 0.0215, 0.055), bevel=0), HL), 'propL', 0x1a5a9a, 0.35, roles='quant', mirror=True)
    pr = 0.0
    for i, (z0, hh, up) in enumerate(((-0.02, 0.035, 0), (-0.03, 0.04, 1), (-0.01, 0.045, 1), (0.02, 0.03, 0), (0.0, 0.07, 1), (0.05, 0.06, 1), (0.09, 0.05, 1))):
        P.glow('candle', at(BX(0.011, 0.002, hh, (-0.048 + i * 0.016, 0.0232, 0.055 - z0), bevel=0), HL), 'propL', 0x35e07a if up else 0xff4d5a, 1.0, roles='quant', mirror=True)
if need('snitch'):
    g = [pt(C(0.0145, 0.13, (0, 0, 0.04), (math.pi / 2, 0, 0), r2=0.018), WOOD, 0x9a5a34), pt(C(0.0125, 0.02, (0, 0, 0.102), (math.pi / 2, 0, 0)), METAL, BRASS), pt(R(0.085, 0.0115, (0, 0, 0.196), seg=48), METAL, BRASS)]
    lo = at(join([C(0.016, 0.15, (0, 0, 0.045), (math.pi / 2, 0, 0), seg=7, bevel=0), R(0.085, 0.0115, (0, 0, 0.196), seg=18, ring=5)]), HR)
    P.piece('magnifier', at(join(g), HR), 0, 'propR', roles='snitch', lod=0.6, share=0.8, low=lo)
    P.glow('glass', at(C(0.079, 0.006, (0, 0, 0.196), seg=20, bevel=0), HR), 'propR', 0x9fdcff, 0.17, roles='snitch')
if need('handler'):
    c = lathe([(0.004, 0.0), (0.012, 0.02), (0.02, 0.07), (0.028, 0.13), (0.036, 0.19), (0.036, 0.215), (0.02, 0.232), (0.0, 0.236)], 24, smooth_profile=40)
    warp(c, lambda v: Vector((v.x, v.y, v.z)) * 1.0 if False else Vector((v.x * (1 + 0.07 * math.sin(v.z * 260)), v.y * (1 + 0.07 * math.sin(v.z * 260)), v.z)))
    c.data.transform(Matrix.Translation(Vector((0, 0, -0.236))))
    put(c, (0, 0, -0.04), (-math.pi / 2, 0, 0))
    c = [pt(c, PLAS, 0xff8a2a)]
    for i in range(6):
        a = i * 1.05
        c.append(pt(T([(0, 0, -0.03), (0.02 * math.cos(a), 0.02 * math.sin(a), -0.075), (0.05 * math.cos(a), 0.05 * math.sin(a), -0.125)], lambda u: 0.004 + 0.012 * math.sin(u * math.pi) ** 2, 6, 10), FELT, 0x4ab85a))
    P.piece('carrot', at(join(c), HR), 190, 'propR', roles='handler', lod=0.45, share=0.8)
if need('fixer'):
    b = [pt(BX(0.085, 0.185, 0.29, (0, -0.145, 0.01), bevel=0.02, seg=3), METAL, 0xc6cedc)]
    for z in (-0.11, -0.055, 0.0, 0.055, 0.11):
        b.append(pt(BX(0.093, 0.17, 0.012, (0, -0.145, 0.01 + z), bevel=0.004), METAL, 0xb0bacc))
    b.append(pt(BX(0.09, 0.012, 0.296, (0, -0.1, 0.01), bevel=0.003), METAL, 0x7a8498))
    b.append(pt(T([(0, -0.055, -0.05), (0, -0.01, -0.045), (0, 0.0, 0.0), (0, -0.01, 0.065), (0, -0.055, 0.07)], 0.0105, 8, 18), LEATH, 0x3a3f50))
    for z in (-0.075, 0.095):
        b.append(pt(BX(0.1, 0.034, 0.03, (0, -0.1, z), bevel=0.006), METAL, BRASS))
    b.append(pt(BX(0.004, 0.05, 0.075, (0.022, -0.05, -0.105), (0.5, 0.0, 0.1), 0.001), PAPER, 0x8ad08a))        # something is sticking out
    det = [put(pt(box(0.13, 0.005, 0.055, bevel=0.003), PAPER, 0xf6e27a), (0.048, -0.175, 0.012), (0, math.pi / 2, 0.06)), put(pt(text('NOT CASH', 0.0215, 0.003, (0, 0, 0), bevel=0), PAPER, 0x9a1a26), (0.0515, -0.175, 0.012), (0, math.pi / 2, 0.06))]
    P.piece('briefcase', at(join(b), HL), 260, 'propL', roles='fixer', lod=0.45, share=0.9, details=[at(d, HL) for d in det])
if need('accountant'):
    cx, cz = -0.05, 0.06
    W, D = 0.29, 0.2
    fr = [pt(BX(W, 0.026, 0.02, (cx, 0.03, cz + s * D / 2), bevel=0.005), WOOD, 0xc07a40) for s in (1, -1)] + [pt(BX(0.02, 0.026, D, (cx + s * W / 2, 0.03, cz), bevel=0.005), WOOD, 0xc07a40) for s in (1, -1)]
    lo = [BX(W + 0.02, 0.012, D + 0.02, (cx, 0.024, cz), bevel=0)]
    lo += [BX(W + 0.02, 0.026, 0.02, (cx, 0.03, cz + s * D / 2), bevel=0) for s in (1, -1)] + [BX(0.02, 0.026, D, (cx + s * W / 2, 0.03, cz), bevel=0) for s in (1, -1)]
    fr.append(pt(BX(W, 0.004, D, (cx, 0.022, cz), bevel=0), WOOD, 0x7a4a28))
    for j in range(5):
        z = cz - D / 2 + 0.034 + j * 0.033
        n = 0
        cols = (0xd8263a, 0xf0c040, 0x3a9ae0, 0x4ab85a, 0xf4eee0)[j]
        split = (3, 6, 2, 7, 4)[j]
        for k in range(10):
            x = cx - W / 2 + 0.024 + k * 0.0215 + (0.045 if k >= split else 0)
            if x < cx + W / 2 - 0.012:
                fr.append(pt(B((x, 0.036, z), 0.0145, (0.72, 1, 1), sub=2), PLAS, cols))
        for a, b_ in ((0, split), (split, 10)):
            x0, x1 = cx - W / 2 + 0.013 + a * 0.0215 + (0.045 if a else 0), cx - W / 2 + 0.013 + b_ * 0.0215 + (0.045 if a else 0)
            x1 = min(x1, cx + W / 2 - 0.01)
            lo.append(T([(x0, 0.036, z), (x1, 0.036, z)], 0.014, 6, 2))
    P.piece('abacus', at(join(fr), HL), 0, 'propL', roles='accountant', lod=0.6, share=0.9, low=at(join(lo), HL))
    pn = [pt(C(0.01, 0.13, (0, 0, 0.05), (math.pi / 2, 0, 0), seg=6, bevel=0), PLAS, 0xf5c542), pt(C(0.01, 0.028, (0, 0, 0.128), (math.pi / 2, 0, 0), r2=0.001, seg=12, bevel=0), WOOD, 0xe8c090), pt(C(0.0108, 0.024, (0, 0, -0.022), (math.pi / 2, 0, 0), seg=12), PLAS, 0xff7a8a)]
    P.piece('pencil', at(join(pn), HR), 56, 'propR', roles='accountant', lod=0, share=0.7)

# ---- picket signs
po = pt(C(0.0145, 0.615, (0, 0, 0.2725), (math.pi / 2, 0, 0)), WOOD, 0xd89a58)
P.piece('pole', at(po, HR), 0, 'sign', share=0.35, lod=1, low=at(C(0.0145, 0.615, (0, 0, 0.2725), (math.pi / 2, 0, 0), seg=5, bevel=0), HR))
SIGNS = (('NO BAGS', 'NO TOYS', 0xf0e2c0, 0xc01a2a), ('ELVES', 'ON STRIKE', 0xfaf4e4, 0x23242c), ('PAY US', 'IN BAGS', 0xf0e2c0, 0x1d6a44), ('SANTA', 'RUGGED US', 0xf7d99a, 0xc01a2a))
for i, (a, b, bg, ink) in enumerate(SIGNS):
    if SHAPE and i:
        break
    r2 = random.Random(i)
    o = [pt(box(0.5, 0.02, 0.36, bevel=0.006), PAPER, bg)]
    det = []
    for w, z in ((a, 0.075), (b, -0.08)):
        t = text(w, 0.13, 0.004, bevel=0.001)
        k = min(1.35, 0.44 / t.dimensions.x)
        t.scale = (k, 1.45, 1) if t.rotation_euler.x else (k, 1, 1)
        apply(t)
        t.data.transform(Matrix.Translation(Vector((0, -0.0115, z))) @ Matrix.Rotation(r2.uniform(-0.05, 0.05), 4, 'Y'))
        det.append(pt(t, PLAS, ink))
    t = apply(text(('HO HO NO', 'SAY PLEASE', 'STILL HERE', 'HONK')[i], 0.075, 0.004, bevel=0.001))
    t.data.transform(Matrix.Translation(Vector((0, 0.0115, 0.02))) @ Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Rotation(0.12, 4, 'Y'))
    det.append(pt(t, PLAS, 0x4a4a5a))
    fix = lambda q: at(put(q, (0, -0.02, 0.5), (math.pi / 2, 0, 0)), HR)
    P.piece('board%d' % i, fix(join(o)), 0, 'sign', share=0.8, lod=1, opt=i + 1, details=[fix(d) for d in det], low=fix(box(0.5, 0.02, 0.36, bevel=0)))

# ================================================================== out
OPTS = tuple(int(a[1:]) for a in A if a[0] == '+')
P.hidden = {'lid', 'mouth', 'lips', 'pole'} if not OPTS or max(OPTS) > 4 else {'lid', 'mouth', 'lips'}
if 'pack' in A:
    P.bake(samples=1)
elif SHAPE is not None:
    WANT = [w for w in WANT if w in ROLES]
    if 'face' in A:
        P.look(WANT, '_shape', opts=OPTS, views=((-22, 6), (35, 4)), res=1000, dist=0.55, focus=(0, 0, 0.78), gap=0.8)
    else:
        P.look(WANT, '_shape', opts=OPTS, views=((-22, 12), (40, 10)) if len(WANT) < 3 else ((-16, 12), (155, 14)), res=1100, gap=0.62)
else:
    P.build({'elf_' + r: r for r in ROLES}, samples=8 if DRAFT else 24, occlusion=0.42, views=((-14, 14), (160, 14)), res=1000)
    P.export()
    P.save_atlas()
