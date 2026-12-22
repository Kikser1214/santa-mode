"""
The Humbug: 2.1 m of moss-green spite. A goblin miser with a vulture's back, a jaw full of tombstones, a cracked
monocle, a stovepipe hat that lost an argument, and a coat held together by moths. He is ours and nobody else's.

    node tools/art.mjs cast_humbug shape [face] [+sack]    quick look at the clay
    node tools/art.mjs cast_humbug draft                   512 atlas
    node tools/art.mjs cast_humbug                         the real thing

Nodes: humbug_rig, humbug, humbug_lod, humbug_glow (staff arrow, dizzy stars).
"""
from cast import *

A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
DRAFT = 'draft' in A
SHAPE = 'shape' in A
reset()
rng = random.Random(11)

# ------------------------------------------------------------------ skeleton (joints of the old puppet, plus a face)
SX = 0.1665
EYE = (0.066, 1.592, 0.112)
ER = (0.047, 0.036)               # his left eye sits behind the monocle and looks huge
BONES = [
    ('root', None, G(0, 0, 0)), ('hips', 'root', G(0, 0.864, 0)), ('chest', 'hips', G(0, 0.9, 0)), ('neck', 'chest', G(0, 1.35, 0)),
    ('head', 'neck', G(0, 1.44, 0.0135)), ('jaw', 'head', G(0, 1.5, 0.03)), ('blink', 'head', G(0, 1.592, 0.1)), ('nose', 'head', G(0, 1.575, 0.14)),
    ('hat', 'head', G(0, 1.7, -0.02)), ('hat2', 'hat', G(0, 1.86, -0.03)), ('tag', 'hat', G(0.17, 1.735, 0.03)),
    ('tailL', 'chest', G(0.063, 0.9, -0.0765)), ('tailR', 'chest', G(-0.063, 0.9, -0.0765)),
    ('sack', 'chest', G(-0.153, 1.323, -0.018)), ('stars', 'head', G(0, 1.924, 0)),
]
for S, s in (('L', 1), ('R', -1)):
    BONES += [
        ('eye' + S, 'head', G(s * EYE[0], EYE[1], EYE[2])), ('brow' + S, 'head', G(s * 0.066, 1.66, 0.14)), ('ear' + S, 'head', G(s * 0.142, 1.575, -0.01)),
        ('arm' + S, 'chest', G(s * SX, 1.296, 0)), ('fore' + S, 'arm' + S, G(s * SX, 0.99, 0)), ('hand' + S, 'fore' + S, G(s * SX, 0.711, 0)),
        ('leg' + S, 'hips', G(s * 0.0675, 0.864, 0)), ('shin' + S, 'leg' + S, G(s * 0.0675, 0.4815, 0)), ('foot' + S, 'shin' + S, G(s * 0.0675, 0.09, 0)),
    ]
BONES += [('fing', 'handR', G(-SX, 0.625, -0.01)), ('idx', 'handR', G(-SX, 0.625, 0.035)), ('propL', 'handL', G(0.1431, 0.6467, 0))]
P = Puppet('cast_humbug', BONES, size=512 if DRAFT else 1024, spacing=2.4)

SKINM = sculpt_mat('skin', 'skin', 0.45, strength=1.3)
CLOTH = sculpt_mat('cloth', 'weave', 0.92)
FELT = sculpt_mat('felt', 'felt', 0.95)
SATIN = sculpt_mat('satin', 'weave', 0.6, scale=0.8)
LEATH = sculpt_mat('leather', 'leather', 0.45)
WOOD = sculpt_mat('wood', 'wood', 0.7)
BURLAP = sculpt_mat('burlap', 'weave', 1.0, strength=2.0, scale=1.4)
WETM = sculpt_mat('wet', 'smooth', 0.08)
PLAS = sculpt_mat('plastic', 'smooth', 0.35)
PAPER = sculpt_mat('paper', 'smooth', 0.85)
METAL = sculpt_mat('metal', 'smooth', 0.32, 0.65)
HAIR = H.hmat('hair', rough=0.8, bump=0.0012, scale=260, detail=2, stretch=(1, 1, 0.12))
MOSS, MOSS_D, MOSS_L = 0x8aa83e, 0x5c7a34, 0xb2c65a
COAT, COATL, VEST, HAT = 0x66708a, 0x8591a8, 0xc83044, 0x5f6580
LINEN, WISP, BRASS, BONE = 0xe0d8bc, 0xe8e6dc, 0xf0b545, 0xf0e4b8


def moss(ob, blush=(), dark=(), k=1.0):
    """Mottled goblin skin: paler where it is stretched, brown spots, warm where it is sore."""
    def fn(co, no, c):
        n1, n2 = H.fbm(co, 9, 3, 2), H.fbm(co, 38, 3, 5)
        c = blend(c, MOSS_L, H.sstep(0.05, 0.45, n1) * 0.6)
        c = blend(c, MOSS_D, H.sstep(0.05, 0.45, -n1) * 0.6)
        c = blend(c, 0x6a5a2a, H.sstep(0.34, 0.5, n2) * 0.55)
        for at, r, col, q in blush:
            c = blend(c, col, spot(co, at, r, 0.9) * q)
        for at, r, col, q in dark:
            c = blend(c, col, spot(co, at, r, 0.7) * q)
        return c * k
    return tone_np(ob, fn)


# ================================================================== head
base = [B((0, 1.625, -0.028), 0.142, (0.98, 1.02, 1.12), sub=4), B((0, 1.56, 0.03), 0.112, (1.12, 0.92, 1.0), sub=4), B((0, 1.672, 0.055), 0.095, (1.12, 0.8, 0.8))]
for s in (1, -1):
    base += [B((s * 0.093, 1.547, 0.078), 0.036, (1.05, 0.8, 1.0)), T([(s * 0.03, 1.36, -0.01), (s * 0.035, 1.42, 0.0), (s * 0.055, 1.5, 0.0)], 0.022, 10, 10)]
base += [B((0, 1.502, 0.105), 0.05, (1.35, 0.6, 0.8)), C(0.045, 0.2, (0, 1.41, -0.008), (-0.1, 0, 0), r2=0.06)]
skull = fuse(base, 0.005, 5, 'skull')
tree = bvh(skull)


def on(x, y, lift=0.0):
    p, _ = front(tree, x, y, lift)
    return (p.x, p.z, -p.y)


parts = [pt(skull, SKINM, MOSS)]
# a brow like a balcony, slammed down in the middle
parts.append(pt(T([on(x, y) for x, y in ((-0.125, 1.672), (-0.07, 1.662), (0, 1.63), (0.07, 1.668), (0.125, 1.684))], lambda u: 0.021 + 0.006 * math.sin(u * math.pi), 10, 24), SKINM, MOSS))
for k, (y, dip) in enumerate(((1.695, 0.012), (1.715, 0.008))):       # forehead creases
    parts.append(pt(T([on(x, y - dip * math.cos(x * 20) + 0.004 * k) for x in np.linspace(-0.095, 0.095, 7)], 0.0075, 8, 20), SKINM, MOSS_L))
LIDA = ((30, -20), (14, -44))
for i, s in enumerate((1, -1)):
    e = Vector(G(s * EYE[0], EYE[1], EYE[2]))
    parts.append(pt(H.lune(e, ER[i] * 1.17, LIDA[i][0], 120, half=0.97, thick=0.009), SKINM, MOSS_D))
    parts.append(pt(H.lune(e, ER[i] * 1.14, -118, LIDA[i][1] - 14, half=0.95, thick=0.009), SKINM, MOSS_D))
    for k, (dy, r) in enumerate(((0.05, 0.0095), (0.067, 0.0085), (0.083, 0.0075))):
        pts = [on(s * (EYE[0] + dx), EYE[1] - dy - 0.013 * (1 - (dx / 0.046) ** 2), 0.003) for dx in (-0.034, -0.016, 0.006, 0.028, 0.044)]
        parts.append(pt(T(pts, r, 8, 12), SKINM, 0x8a8250 if k else 0x92705c))
# the sneer: an upper lip that pulls up on his left
LIPU = [(-0.078, 1.482), (-0.045, 1.497), (-0.01, 1.499), (0.03, 1.505), (0.062, 1.516), (0.088, 1.507)]
parts.append(pt(T([on(x, y, 0.001) for x, y in LIPU], lambda u: 0.005 + 0.008 * math.sin(u * math.pi), 8, 20), SKINM, 0x7a6a3e))
for s in (1, -1):
    up = 0.012 if s > 0 else 0.0
    parts.append(pt(T([on(s * 0.045, 1.572 + up, 0.0), on(s * 0.076, 1.552 + up, 0.0), on(s * 0.097, 1.515 + up, 0.0), on(s * 0.096, 1.485 + up, -0.004)], lambda u: 0.0105 - 0.004 * u, 8, 14), SKINM, MOSS))
for x, y, r in ((0.105, 1.6, 0.0085), (-0.108, 1.53, 0.0115), (-0.092, 1.516, 0.0065), (0.05, 1.725, 0.0095), (-0.04, 1.705, 0.007)):
    parts.append(pt(B(on(x, y, 0.001), r), SKINM, 0x7a6a34))
hi = sculpt(parts, 0.0034, 2, 'head')
moss(hi, blush=[((0, 1.6, 0.16), 0.07, 0xb08a5a, 0.4), ((0.1, 1.55, 0.09), 0.05, 0xc07a5a, 0.35), ((-0.1, 1.55, 0.09), 0.05, 0xc07a5a, 0.35)],
     dark=[((0.066, 1.565, 0.15), 0.05, 0x5a4a5a, 0.55), ((-0.066, 1.565, 0.15), 0.05, 0x5a4a5a, 0.55), ((0, 1.36, 0.0), 0.09, 0x4a5a34, 0.6)])
gum = pt(B((0, 1.482, 0.075), 0.078, (1.1, 0.55, 0.85), sub=4), WETM, 0x5a2230)
P.piece('head', hi, 1300, lambda co, S: {'neck': 1 - ramp(co.z, 1.4, 1.48), 'head': ramp(co.z, 1.4, 1.48)}, share=1.45, lod=0.3)
# upper teeth and the dark behind them stay with the head
up_t = [gum]
for i, (x, w, hh) in enumerate(((-0.05, 0.017, 0.026), (-0.03, 0.019, 0.018), (-0.008, 0.021, 0.033), (0.018, 0.02, 0.022), (0.042, 0.018, 0.028), (0.062, 0.014, 0.018))):
    z = 0.135 - 7.0 * x * x
    up_t.append(pt(put(cyl(w * 0.52, hh, r2=w * 0.36, seg=12, bevel=0.003), (x, 1.497 - hh / 2 + abs(x) * 0.1, z), (math.pi + rng.uniform(-0.1, 0.1), 0, rng.uniform(-0.12, 0.12))), WETM, BRASS if i == 4 else BONE))
P.piece('teethup', sculpt(up_t, 0.0026, 1), 230, 'head', share=1.2, lod=0.25)

# ---- the jaw: a drawer of bad teeth that does not close
j = [B((0, 1.452, 0.062), 0.082, (1.16, 0.55, 1.0), sub=4), B((0, 1.428, 0.122), 0.043, (1.2, 0.95, 0.95)), B((0.016, 1.415, 0.15), 0.022), B((-0.016, 1.415, 0.15), 0.022)]
for s in (1, -1):
    j += [T([(s * 0.1, 1.53, 0.0), (s * 0.102, 1.485, 0.03), (s * 0.075, 1.447, 0.085)], lambda u: 0.028, 10, 12)]
jaw = fuse(j, 0.0045, 4, 'jaw')
jt = bvh(jaw)
lip = [(-0.082, 1.478, 0.086), (-0.055, 1.47, 0.132), (-0.02, 1.467, 0.158), (0.02, 1.468, 0.158), (0.055, 1.473, 0.133), (0.084, 1.486, 0.086)]
jp = [pt(jaw, SKINM, MOSS), pt(T(lip, lambda u: 0.007 + 0.0085 * math.sin(u * math.pi), 10, 26), SKINM, 0x857044)]
for x, y, z, r in ((0.05, 1.42, 0.13, 0.009), (-0.034, 1.4, 0.142, 0.007)):
    jp.append(pt(B((x, y, z), r), SKINM, 0x7a6a34))
bristle = []
for k in range(5):       # chin bristles, white and few
    x = (k - 2) * 0.012
    bristle.append(pt(T([(x, 1.402, 0.142), (x * 1.3, 1.38, 0.156), (x * 1.6 + 0.006, 1.352 - 0.008 * (k % 2), 0.152)], lambda u: 0.004 * (1 - u * 0.7), 5, 6), HAIR, WISP))
jh = sculpt(jp, 0.0032, 1)
moss(jh, blush=[((0, 1.425, 0.16), 0.05, 0xb08a5a, 0.4)], dark=[((0, 1.4, 0.04), 0.07, 0x4a5a34, 0.6)])
P.piece('jaw', jh, 620, 'jaw', share=1.35, lod=0.3)
P.piece('bristle', join(bristle), 0, 'jaw', share=0.5, lod=0, low=join([T([(x * 0.012, 1.402, 0.142), (x * 0.0156, 1.38, 0.156), (x * 0.0192 + 0.006, 1.352, 0.152)], lambda u: 0.0046 * (1 - u * 0.8), 3, 2) for x in range(-2, 3)]))
lw = [pt(B((0, 1.468, 0.07), 0.066, (1.1, 0.3, 0.95)), WETM, 0x9a3a4a), pt(B((0.008, 1.484, 0.07), 0.034, (1.0, 0.4, 1.25)), WETM, 0xd0606a)]
for i, (x, w, hh, lean) in enumerate(((-0.066, 0.016, 0.022, 0.2), (-0.047, 0.023, 0.048, 0.14), (-0.022, 0.02, 0.026, -0.05), (0.0, 0.022, 0.032, 0.06), (0.024, 0.017, 0.02, -0.1), (0.049, 0.025, 0.055, -0.16), (0.071, 0.014, 0.02, -0.25))):
    z = 0.15 - 8.0 * x * x
    lw.append(pt(put(cyl(w * 0.54, hh + 0.02, r2=w * 0.3, seg=12, bevel=0.004), (x, 1.465 + hh / 2, z), (0.12, 0, lean)), WETM, (BONE, 0xdcc684, 0xe8d69a)[i % 3]))
P.piece('teethdown', sculpt(lw, 0.0026, 1), 270, 'jaw', share=1.2, lod=0.3)

# ---- the nose: a hook with a history
n = [T([(0, 1.632, 0.128), (0, 1.625, 0.185), (0.003, 1.595, 0.238), (0.002, 1.552, 0.262), (0.0, 1.517, 0.247)], lambda u: 0.024 + 0.014 * math.sin(min(1, u * 1.25) * math.pi) - 0.006 * u, 16, 30), B((0.002, 1.548, 0.255), 0.032, (1, 1.05, 0.9))]
for s in (1, -1):
    n += [B((s * 0.026, 1.567, 0.205), 0.02, (0.85, 0.8, 1.4))]
n += [B((0.022, 1.612, 0.232), 0.0125), B((-0.018, 1.585, 0.262), 0.008)]
n = sculpt([pt(o, SKINM, MOSS) for o in n], 0.003, 2)
moss(n, blush=[((0, 1.53, 0.26), 0.075, 0xc05a62, 0.9), ((0.022, 1.612, 0.24), 0.018, 0x7a5a34, 0.9)], dark=[((0.022, 1.545, 0.195), 0.014, 0x3a2a24, 1.0), ((-0.022, 1.545, 0.195), 0.014, 0x3a2a24, 1.0)])
det = [pt(T([(0.022, 1.622, 0.24), (0.028, 1.636, 0.256), (0.036, 1.638, 0.268)], 0.0016, 5, 6), HAIR, 0x3a3a34), pt(T([(0.024, 1.622, 0.238), (0.036, 1.632, 0.25)], 0.0014, 5, 5), HAIR, 0x3a3a34)]
for s in (1, -1):
    det += [pt(T([(s * 0.026, 1.552, 0.196), (s * (0.028 + 0.004 * k), 1.532, 0.2 + 0.006 * k)], 0.0017, 5, 5), HAIR, WISP) for k in range(3)]
P.piece('nose', n, 380, 'nose', share=1.4, lod=0.35, details=det)


# ---- eyes: jaundiced pink, one enormous behind the glass
def eye_paint(at, r, pupil):
    def f(co, no, c):
        d = co - np.array(G(*at))
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        q = Vector(G(-0.12 * (1 if at[0] > 0 else -1), -0.12, 1)).normalized()
        a = np.arccos(np.clip(d @ np.array(q), -1, 1))
        ang = np.arctan2(d[:, 2], d[:, 0])
        out = np.tile(np.array(lin(0xf8ecd8)), (len(co), 1))
        out = blend(out, 0xe0584e, (1 - H.sstep(0.0, 0.2, np.abs(np.sin(ang * 8 + 3 * H.fbm(co, 60, 2, 5))))) * H.sstep(0.55, 1.0, a) * 0.85)
        out = blend(out, 0xe89a88, H.sstep(0.85, 1.3, a) * 0.8)
        k = np.clip((a - pupil) / 0.2, 0, 1)[:, None]
        iris = k * np.array(lin(0x8a2a1a)) + (1 - k) * np.array(lin(0xf0803a))
        w = (1 - H.sstep(0.42, 0.46, a))[:, None]
        out = out * (1 - w) + iris * w
        out = blend(out, 0x1c1a1e, 1 - H.sstep(pupil - 0.02, pupil + 0.01, a))
        g = Vector(G(0.16, 0.22, 1)).normalized()
        return blend(out, 0xffffff, 1 - H.sstep(0.08, 0.11, np.arccos(np.clip(d @ np.array(g), -1, 1))))
    return f


for i, (S, s) in enumerate((('L', 1), ('R', -1))):
    at = (s * EYE[0], EYE[1], EYE[2])
    e = pt(B(at, ER[i], sub=5), WETM, 0xffffff)
    tone_np(e, eye_paint(at, ER[i], (0.17, 0.12)[i]))
    P.piece('eye' + S, e, 0, 'eye' + S, share=1.8, lod=0.45, low=put(uvball(ER[i], u=14, v=10, rot=(math.pi / 2, 0, 0)), at))
    e = pt(B(at, ER[i] * 1.13, sub=4), SKINM, MOSS_D)
    moss(e, dark=[((s * EYE[0], EYE[1] - 0.02, EYE[2] + ER[i]), 0.02, 0x3a4a24, 0.8)])
    P.piece('lid' + S, e, 0, 'blink', share=0.8, lod=0, low=put(uvball(ER[i] * 1.13, u=12, v=8, rot=(math.pi / 2, 0, 0)), at))

# ---- eyebrows: two dead ermines
for i, (S, s) in enumerate((('L', 1), ('R', -1))):
    st = []
    for k in range(9):
        u = k / 8
        x0 = 0.012 + u * 0.1
        y0 = 1.648 + 0.03 * u + (0.012 if s > 0 else 0) * math.sin(u * 3)
        z0 = 0.168 - 0.05 * u ** 1.7
        l = 0.045 + 0.05 * u + rng.uniform(-0.01, 0.018)
        st.append(dict(points=[G(s * x0, y0 - 0.006, z0), G(s * (x0 + l * 0.35), y0 + 0.014, z0 + 0.018), G(s * (x0 + l * 0.9), y0 + 0.012 + l * (0.1 + 0.62 * u) + 0.012 * (k % 2), z0 + 0.004 + 0.02 * u)], radius=lambda v: 0.0105 * (1 - v) ** 0.7 + 0.002))
    o = remesh(H.strands(st, 'brow', seg=8, steps=9), 0.0028, 1)
    pt(o, HAIR, WISP)
    P.piece('brow' + S, o, 380, 'brow' + S, share=1.0, lod=0.35)

# ---- ears: long, torn, hairy, one with a tag from the shelter
for i, (S, s) in enumerate((('L', 1), ('R', -1))):
    ear = tube([G(s * x, y, z) for x, y, z in ((0.115, 1.56, 0.0), (0.16, 1.578, -0.002), (0.225, 1.58, -0.025), (0.29, 1.555, -0.055), (0.345, 1.51, -0.08))],
               lambda u: (0.015 * (1 - u * 0.6), 0.06 * math.sin(math.pi * (0.2 + 0.8 * u ** 0.8)) ** 0.85 * (1 - 0.25 * u) + 0.007 - 0.003 * u), seg=20, steps=34)
    ear = join([ear, B((s * 0.138, 1.53, 0.004), 0.025, (0.8, 1.2, 0.7)), B((s * 0.138, 1.565, 0.0), 0.036, (0.8, 1, 0.55))])
    ear = remesh(ear, 0.0032, 3)
    bites = ((0.235, 1.632, -0.03, 0.02), (0.3, 1.518, -0.06, 0.012)) if s > 0 else ((0.21, 1.525, -0.02, 0.016), (0.27, 1.615, -0.05, 0.013))
    for x, y, z, r in bites:
        ear = cut(ear, B((s * x, y, z), r, (1, 1, 3)))
    ear = remesh(ear, 0.0032, 1)
    pt(ear, SKINM, MOSS)
    mid = np.array([tuple(q) for q in kit._catmull([Vector(G(s * x, y, z)) for x, y, z in ((0.142, 1.565, 0.0), (0.2, 1.575, -0.015), (0.265, 1.56, -0.042), (0.318, 1.53, -0.067))], 30)])

    def inside(co, no):
        d = np.linalg.norm(co[:, None, :] - mid[None], axis=2)
        jx = d.argmin(axis=1) / 29
        w = 0.036 * np.sin(np.pi * np.clip(jx * 0.9 + 0.25, 0, 1)) + 0.004
        f = np.array(Vector(G(s * 0.35, 0, 1)).normalized())
        return H.sstep(0.1, 0.6, no @ f) * (1 - H.sstep(0.5, 1.0, d.min(axis=1) / w))
    hol = inside(H.vco(ear), H.vno(ear))
    H.sculpt(ear, lambda co, no: -0.013 * inside(co, no))
    moss(ear, blush=[((s * 0.34, 1.51, -0.08), 0.1, 0xb07a52, 0.8)])
    tone_np(ear, lambda co, no, c: blend(c, 0x9a5a4a, hol * 0.8))
    det = []
    for k in range(9):       # the hair grows where it is still allowed to
        a = k * 0.7
        x0, y0 = s * (0.152 + 0.016 * math.cos(a)), 1.562 + 0.018 * math.sin(a)
        det.append(pt(T([(x0, y0, 0.004), (x0 + s * 0.012, y0 + 0.004 * math.sin(a), 0.03), (x0 + s * (0.02 + 0.01 * math.cos(a)), y0 - 0.006 + 0.016 * math.sin(a), 0.05)], lambda u: 0.0042 * (1 - u * 0.8), 5, 7), HAIR, WISP))
    ear = sculpt([ear, *det], 0.003, 0)
    P.piece('ear' + S, ear, 330, (lambda S, s: lambda co, _: {'ear' + S: ramp(abs(co.x), 0.125, 0.16), 'head': 1 - ramp(abs(co.x), 0.125, 0.16)})(S, s), share=1.0, lod=0.3)
tg = join([pt(BX(0.04, 0.052, 0.006, (-0.252, 1.507, -0.02), (0.1, 0.1, 0.1)), PLAS, 0xf5c542), pt(put(text('37', 0.03, 0.003, bevel=0), (-0.252, 1.507, -0.0155), (0.1, -0.1, -0.1)), PLAS, 0x23242c)])
P.piece('eartag', tg, 0, 'earR', share=0.9, lod=0, low=BX(0.04, 0.052, 0.006, (-0.252, 1.507, -0.02), (0.1, 0.1, 0.1), bevel=0))

# ---- what is left of the hair, combed down by rain
st = []
for i in range(15):
    a = math.radians(74 + i * 15.2)
    l = rng.uniform(0.17, 0.27)
    r0 = 0.142
    st.append(dict(points=[G(math.sin(a) * r0, 1.655, math.cos(a) * r0 - 0.025), G(math.sin(a) * (r0 + 0.026), 1.6, math.cos(a) * (r0 + 0.02) - 0.03), G(math.sin(a + 0.1) * (r0 + 0.02), 1.655 - l * 0.7, math.cos(a + 0.1) * (r0 + 0.016) - 0.03),
                           G(math.sin(a + rng.uniform(-0.2, 0.2)) * (r0 + 0.045), 1.655 - l, math.cos(a) * (r0 + 0.04) - 0.03)], radius=lambda v: 0.021 * (1 - v) ** 0.6 + 0.0025))
o = remesh(H.strands(st, 'wisps', seg=8, steps=14, ridges=3, ridge=0.16), 0.0036, 1)
P.piece('wisps', pt(o, HAIR, WISP), 420, 'head', share=0.8, lod=0.22)
st = []
for s in (1, -1):          # mutton chops
    for k in range(4):
        y = 1.572 - k * 0.018
        st.append(dict(points=[G(s * 0.118, y, 0.045 - k * 0.004), G(s * 0.133, y - 0.02, 0.064), G(s * (0.128 + 0.006 * (k % 2)), y - 0.045, 0.078 + 0.004 * k)], radius=lambda v: 0.0165 * (1 - v) ** 0.55 + 0.002))
o = remesh(H.strands(st, 'chops', seg=8, steps=9), 0.0032, 1)
P.piece('chops', pt(o, HAIR, WISP), 280, 'head', share=0.8, lod=0.25)

# ---- the monocle, cracked, on a cord
mz = EYE[2] + 0.05
g = [pt(R(0.056, 0.0075, (EYE[0] + 0.002, EYE[1] - 0.004, mz), (math.pi / 2 - 0.1, 0, -0.16), seg=40), METAL, BRASS)]
g.append(pt(T([(0.122, 1.585, 0.16), (0.152, 1.53, 0.13), (0.142, 1.44, 0.12), (0.1, 1.36, 0.15)], 0.0032, 6, 20), LEATH, 0x5a3a2a))
for a, l in ((0.5, 0.05), (1.4, 0.04), (2.4, 0.05), (3.6, 0.034)):
    c0 = Vector((EYE[0] + 0.02, EYE[1] + 0.016, mz + 0.002))
    g.append(pt(T([tuple(c0), (c0.x + math.cos(a) * l * 0.5 + 0.004, c0.y + math.sin(a) * l * 0.5, c0.z), (c0.x + math.cos(a + 0.2) * l * 0.8, c0.y + math.sin(a + 0.2) * l * 0.8, c0.z - 0.002)], 0.0013, 4, 6), PLAS, 0xf4faff))
P.piece('monocle', join(g), 330, 'head', share=0.9, lod=0.4)

# ================================================================== the hat
HT = lambda ob: (ob.data.transform(Matrix.Translation(GV(0, 1.7, -0.02)) @ rot3((-0.16, 0, 0.1)) @ Matrix.Translation(-GV(0, 1.7, -0.02))), ob)[1]
br = L([(0.0, 1.7), (0.15, 1.698), (0.21, 1.688), (0.262, 1.694), (0.27, 1.704), (0.258, 1.712), (0.2, 1.706), (0.15, 1.716), (0.0, 1.72)], (0, 0, -0.02), n=0, seg=64)
cr = L([(0.156, 1.705), (0.154, 1.76), (0.15, 1.83), (0.163, 1.9), (0.176, 1.975), (0.184, 2.02), (0.18, 2.032), (0.165, 2.026), (0.14, 1.99), (0.0, 1.985)], (0, 0, -0.02), n=0, seg=64)
h = remesh(join([br, cr]), 0.0048, 2)


def crumple(c):
    if c.z < 1.725:       # a brim that has been sat on
        r = math.hypot(c.x, c.y)
        return Vector((c.x, c.y, c.z + 0.05 * ramp(abs(c.x), 0.17, 0.27) - 0.045 * ramp(-c.y, 0.16, 0.28) + 0.012 * math.sin(math.atan2(c.y, c.x) * 5) * ramp(r, 0.18, 0.26)))
    t = c.z - 1.83
    x, y, z = c.x, c.y, c.z
    if t > 0:             # the top half leans away from the rest of him
        x += 0.42 * t - 0.6 * t * t
        y += 0.28 * t
        z -= 0.35 * t * (c.x + 0.05) * 3
    q = math.exp(-((c.z - 1.845) / 0.028) ** 2)
    return Vector((x * (1 - 0.1 * q), y * (1 - 0.1 * q), z - 0.018 * q * (1 + c.x * 6)))


warp(h, crumple)
folds(h, 0.007, 11, (0.7, 0.7, 1.6), 3, lambda c: ramp(c.z, 1.73, 1.8))
tr = bvh(h)
h = colour(h, FELT, None, HAT)
tone_np(h, lambda co, no, c: blend(blend(c * (1 + 0.2 * H.fbm(co, 8, 3, 3))[:, None], 0x7a7488, H.sstep(0.2, 0.5, H.fbm(co, 14, 3, 8)) * 0.5), 0x8a8a9a, H.sstep(2.0, 2.02, co[:, 2]) * 0.4))
HT(h)
tr = bvh(h)
det = []
for x, y, w, hh, c, sp in ((0.075, 1.945, 0.09, 0.075, 0x7a5a8a, 0.14), (-0.06, 1.835, 0.06, 0.065, 0x9a7a3a, -0.2)):
    o = [pt(box(w, 0.006, hh, bevel=0.003), CLOTH, c)]
    for a_, b_ in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
        o.append(stitches([(a_[0] * w * 0.46, -0.004, a_[1] * hh * 0.46), (b_[0] * w * 0.46, -0.004, b_[1] * hh * 0.46)], 0.0022, 0.013, 0xe8dcc0))
    det.append(stick(join(o), tr, x, y, 0.001, sp))
P.piece('hat', h, 860, lambda co, S: {'hat2': ramp(co.z, 1.84, 1.93), 'hat': ramp(co.z, 1.68, 1.72) * (1 - ramp(co.z, 1.84, 1.93)) + (1 - ramp(co.z, 1.68, 1.72))}, share=0.95, lod=0.28, details=det)
bd = HT(warp(C(0.16, 0.05, (0, 1.752, -0.02), seg=48, bevel=0.005), lambda c: Vector((c.x, c.y, c.z + 0.008 * math.sin(c.x * 20)))))
bd = colour(remesh(bd, 0.004, 0), SATIN, None, VEST)
P.piece('hatband', bd, 130, 'hat', share=0.7, lod=0.5)
# the reduced ticket, still on
tk = [pt(BX(0.072, 0.094, 0.005, (0.17, 1.672, 0.045), (0, 0.5, 0.12), 0.002), PAPER, 0xf6efd8)]
for w, dy, sz, c in (('WAS £9', 0.022, 0.0175, 0x4a4a5a), ('NOW', 0.002, 0.018, 0xc01a2a), ('£2', -0.026, 0.034, 0xc01a2a)):
    tk.append(pt(put(text(w.replace('£', ''), sz, 0.002, bevel=0), (0.17 + 0.0016, 1.672 + dy, 0.0486), (0, 0.5, 0.12)), PAPER, c))
tk.append(pt(T([(0.165, 1.745, 0.04), (0.172, 1.73, 0.045), (0.172, 1.715, 0.046)], 0.002, 5, 6), CLOTH, 0xf6efd8))
P.piece('ticket', join(tk), 0, 'tag', share=1.1, lod=1, low=BX(0.072, 0.094, 0.005, (0.17, 1.672, 0.045), (0, 0.5, 0.12), 0))

# ================================================================== body
HUNCH = lambda ob: ob
prof = [(0.0, 0.8), (0.08, 0.805), (0.112, 0.84), (0.112, 0.9), (0.118, 0.96), (0.13, 1.04), (0.142, 1.14), (0.142, 1.22), (0.115, 1.295), (0.062, 1.345), (0.045, 1.38), (0.0, 1.385)]
v = L(prof, (0, 0, 0.002), (1, 1, 0.84), n=50, seg=60)
v = remesh(join([v, B((0, 0.965, 0.045), 0.085, (1.05, 0.85, 0.85))]), 0.0045, 3)      # a small pot of gruel
folds(v, 0.004, 14, (1, 1, 0.3), 1)
pt(v, SATIN, VEST)
tone_np(v, lambda co, no, c: blend(c, 0xd86a5a, (np.mod(np.arctan2(co[:, 0], -co[:, 1]) * 0.13 + 10, 0.021) < 0.004) * 0.5))
tv = bvh(copy(v))
# the coat: a ragged shell, open at the front, with a hump
cp = [(0.178, 0.8), (0.158, 0.86), (0.142, 0.94), (0.15, 1.04), (0.168, 1.14), (0.172, 1.22), (0.14, 1.3), (0.078, 1.352)]
co_ = join([panel(cp, a0, a1, 0.016, 60, scale=(1, 0.9, 1), smooth_profile=30) for a0, a1 in ((30, 180.5), (-180.5, -30))])
co_ = join([co_, B((0, 1.235, -0.105), 0.115, (1.3, 1.05, 0.85), sub=4)])
for s in (1, -1):
    co_ = join([co_, B((s * 0.146, 1.3, -0.006), 0.06, (1.2, 0.8, 1.05))])
co_ = remesh(co_, 0.0048, 2)
folds(co_, 0.0065, 11, (1, 1, 0.3), 5)
pt(co_, CLOTH, COAT)


def moth(co, no, c):
    n1, n2 = H.fbm(co, 7, 3, 3), H.fbm(co, 19, 3, 9)
    c = blend(c, COATL, H.sstep(0.05, 0.5, n1) * 0.7)
    c = blend(c, 0x454d62, H.sstep(0.1, 0.5, -n1) * 0.6)
    return blend(c, 0x8a7a5a, H.sstep(0.36, 0.46, n2) * 0.6)


tone_np(co_, moth)
parts = [v, co_]
tc = bvh(copy(co_))
for s in (1, -1):          # lapels, wide and curling
    q = [(0.0, 0.1), (0.05, 0.095), (0.082, 0.045), (0.06, 0.036), (0.066, 0.02), (0.012, -0.12), (-0.004, -0.13)]
    lp = pt(slab([(s * x, z) for x, z in q][::s], 0.013, bevel=0.004), CLOTH, COATL)
    parts.append(stick(lp, bvh(join([copy(v), copy(co_)])), s * 0.05, 1.215, 0.006))
# a collar like two shovels, up past his jaw
clp = [(0.082, 1.32), (0.112, 1.365), (0.15, 1.412), (0.182, 1.45), (0.188, 1.456)]
for a0, a1 in ((42, 180), (-180, -42)):
    c = panel(clp, a0, a1, 0.013, 50, smooth_profile=16)
    warp(c, lambda q: Vector((q.x, q.y, q.z + (0.035 * ramp(-q.y, 0.0, 0.1) + 0.007 * math.sin(math.atan2(q.x, q.y) * 13)) * ramp(q.z, 1.38, 1.47))))
    parts.append(tone_np(pt(remesh(c, 0.0045, 1), CLOTH, COATL), moth))
# cravat: once white, now a record of lunches
parts += [pt(B((0.0, 1.318, 0.075), 0.04, (1.25, 0.8, 0.7)), SATIN, LINEN), pt(T([(0, 1.315, 0.1), (0.008, 1.275, 0.128), (0.0, 1.225, 0.135)], lambda u: (0.02 + 0.016 * u, 0.01), 10, 12), SATIN, LINEN),
          pt(T([(0, 1.315, 0.1), (-0.022, 1.285, 0.122), (-0.032, 1.25, 0.128)], lambda u: (0.016 + 0.014 * u, 0.009), 10, 12), SATIN, 0xd0c6a4)]
hi = sculpt(parts, 0.0042, 1)
tone_np(hi, lambda co, no, c: blend(c, 0xa8803a, spot(co, (0.008, 1.24, 0.14), 0.016) * 0.8))
tr = bvh(hi)
det = []
for i, y in enumerate((0.905, 0.965, 1.025, 1.085)):
    det.append(stick(pt(put(cyl(0.0125, 0.01, seg=16, bevel=0.004), rot=(math.pi / 2, 0, 0)), METAL, BRASS), tr, 0.004, y, 0.001))
ch = [front(tr, 0.004 + 0.075 * u, 1.025 - 0.055 * math.sin(u * math.pi) - 0.01 * u, 0.004)[0] for u in np.linspace(0, 1, 14)]
det += [pt(ball(0.0058, tuple(q), sub=1), METAL, BRASS) for q in ch] + [pt(ball(0.0058, tuple((a_ + b_) / 2), sub=1), METAL, BRASS) for a_, b_ in zip(ch, ch[1:])]
# the SHORT pin
pin = [pt(put(cyl(0.036, 0.009, seg=28, bevel=0.003), rot=(math.pi / 2, 0, 0)), METAL, BRASS), pt(put(cyl(0.031, 0.011, seg=28, bevel=0.002), rot=(math.pi / 2, 0, 0)), PLAS, 0xf4f0e4),
       pt(slab([(-0.008, 0.02), (0.008, 0.02), (0.008, 0.0), (0.019, 0.0), (0.0, -0.022), (-0.019, 0.0), (-0.008, 0.0)][::-1], 0.016, bevel=0.001), PLAS, 0xe02a3a)]
det.append(stick(join(pin), tr, 0.108, 1.21, 0.004))
for x, y, w, hh, c, sp in ((-0.118, 1.02, 0.07, 0.065, 0x7a6a4a, 0.15), (0.118, 0.93, 0.06, 0.07, 0x5a7a6a, -0.12)):
    o = [pt(box(w, 0.006, hh, bevel=0.003), CLOTH, c)]
    for a_, b_ in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
        o.append(stitches([(a_[0] * w * 0.46, -0.004, a_[1] * hh * 0.46), (b_[0] * w * 0.46, -0.004, b_[1] * hh * 0.46)], 0.0024, 0.014, 0xe8dcc0))
    det.append(stick(join(o), tr, x, y, 0.001, sp))
o = [pt(box(0.11, 0.006, 0.1, bevel=0.003), CLOTH, 0x9a4a4a)]
for a_, b_ in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
    o.append(stitches([(a_[0] * 0.05, -0.004, a_[1] * 0.046), (b_[0] * 0.05, -0.004, b_[1] * 0.046)], 0.0026, 0.016, 0xe8dcc0))
det.append(stick(join(o), tr, 0.05, 1.2, 0.002, 0.3, frm=-1.0))


def w_body(co, S):
    up = ramp(co.z, 0.85, 0.98)
    nk = ramp(co.z, 1.38, 1.46) * 0.35
    return {'hips': 1 - up, 'chest': up * (1 - nk), 'neck': up * nk}


P.piece('body', hi, 1650, w_body, share=1.05, lod=0.28, details=det)

# ---- coat tails: two flags of a country that lost
tail = [(-0.075, 0.96), (0.09, 0.96), (0.115, 0.7), (0.112, 0.56), (0.094, 0.44), (0.082, 0.52), (0.064, 0.37), (0.046, 0.47), (0.03, 0.33), (0.012, 0.44), (-0.008, 0.35), (-0.026, 0.47), (-0.048, 0.4), (-0.068, 0.56)]
for i, (S, s) in enumerate((('L', 1), ('R', -1))):
    o = slab([(s * x, z) for x, z in tail][::s], 0.014, bevel=0.005)
    holes = [put(cyl(r, 0.1, seg=14, bevel=0), (s * x, z, 0), (math.pi / 2, 0, 0)) for x, z, r in ((0.05, 0.6 + 0.03 * i, 0.016), (-0.01, 0.55, 0.011), (0.075, 0.68, 0.009))]
    for q in holes:
        o = cut(o, q)
    o = remesh(o, 0.0045, 1)
    warp(o, (lambda s: lambda c: Vector((c.x + s * 0.068, c.y + 0.098 - 1.6 * (c.x * 1.0) ** 2 * (1 if s * c.x > 0 else 0.2) + 0.016 * math.sin(c.x * 55 + c.z * 6) * ramp(0.96 - c.z, 0, 0.3) + 0.05 * ramp(0.96 - c.z, 0.1, 0.6), c.z)))(s))
    pt(o, CLOTH, COAT)
    tone_np(o, moth)
    tone_np(o, lambda co, no, c: blend(c, 0x9a92a0, (1 - H.sstep(0.36, 0.56, co[:, 2])) * 0.45))
    P.piece('tail' + S, o, 340, 'tail' + S, share=0.75, lod=0.3)

# ================================================================== arms
HI_ = SX


def w_arm(co, S):
    f = 1 - ramp(co.z, 0.93, 1.05)
    return {'arm' + S: 1 - f, 'fore' + S: f}


o = remesh(join([T([(SX - 0.004, 1.325, 0), (SX, 1.2, 0), (SX + 0.002, 1.06, -0.002), (SX + 0.002, 0.98, -0.006), (SX, 0.88, 0), (SX, 0.745, 0)], lambda u: 0.056 - 0.012 * math.sin(u * math.pi) + 0.004 * u, 18, 44), B((SX - 0.006, 1.312, 0), 0.056)]), 0.0044, 2)
folds(o, 0.006, 11, (1, 1, 1.1), 4)
warp(o, lambda c: Vector((c.x, c.y, c.z + 0.02 * math.sin(math.atan2(c.y, c.x - SX) * 6) * (1 - ramp(c.z, 0.74, 0.8)))))
pt(o, CLOTH, COAT)
tone_np(o, moth)
tr = bvh(o)
pch = [pt(box(0.06, 0.006, 0.07, bevel=0.003), CLOTH, 0x7a5a8a)]
for a_, b_ in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
    pch.append(stitches([(a_[0] * 0.027, -0.004, a_[1] * 0.032), (b_[0] * 0.027, -0.004, b_[1] * 0.032)], 0.0024, 0.013, 0xe8dcc0))
elbow = stick(join(pch), tr, SX, 0.99, 0.001, 0.1, frm=-1.0)
P.piece('sleeve', o, 370, w_arm, mirror=True, share=0.85, lod=0.3, details=[elbow])
# fingerless gloves, knitted by someone who also hated him
o = remesh(join([T([(SX, 0.79, 0), (SX, 0.735, 0), (SX + 0.002, 0.7, 0)], lambda u: 0.036 + 0.004 * math.sin(u * 9), 14, 12), B((SX + 0.004, 0.665, 0.0), 0.05, (0.62, 1.0, 1.02))]), 0.0036, 2)
pt(o, sculpt_mat('knit', 'knit', 0.95, scale=0.8, strength=1.5), 0x8a7a92)
P.piece('glove', o, 230, lambda co, S: {'hand' + S: ramp(0.745 - co.z, 0, 0.04), 'fore' + S: 1 - ramp(0.745 - co.z, 0, 0.04)}, mirror=True, share=0.8, lod=0.3)


def fingers(rows, name, bone, tris):
    o = []
    nails = []
    for pts, r in rows:
        o.append(T(pts, lambda u: r * (1.0 + 0.22 * math.exp(-((u - 0.45) / 0.09) ** 2) - 0.25 * u), 10, 20))
        a, b = Vector(pts[-2]), Vector(pts[-1])
        d = (b - a).normalized()
        nails.append(pt(T([tuple(b - d * 0.004), tuple(b + d * 0.014), tuple(b + d * 0.03 + Vector((0, -0.004, 0)))], lambda u: r * 0.72 * (1 - u) ** 0.6 + 0.001, 8, 8), PLAS, 0x9a8a4a))
    o = remesh(join(o), 0.0028, 2)
    pt(o, SKINM, MOSS)
    o = sculpt([o, *nails], 0.0026, 0)
    moss(o, k=1.0)
    P.piece(name, o, tris, bone, share=0.95, lod=0.3)


fl = []       # his left: a fist round the staff (runs along Z at x .143, y .647)
for z in (0.042, 0.016, -0.011, -0.037):
    fl.append(([(SX + 0.018, 0.655, z), (SX + 0.012, 0.612, z), (SX - 0.02, 0.6, z), (SX - 0.052, 0.622, z), (SX - 0.05, 0.655, z)], 0.0135))
fl.append(([(SX + 0.012, 0.69, 0.035), (SX - 0.012, 0.692, 0.068), (SX - 0.042, 0.67, 0.066)], 0.015))
fingers(fl, 'fist', 'handL', 460)
fr = []       # his right: long, spread, made for pointing at what is yours
for k, (z, l) in enumerate(((0.008, 0.155), (-0.02, 0.145), (-0.045, 0.12))):
    fr.append(([(-SX, 0.65, z), (-SX - 0.008, 0.6, z * 1.25), (-SX + 0.002, 0.65 - l * 0.75, z * 1.45), (-SX + 0.034, 0.65 - l, z * 1.5)], 0.0128))
fingers(fr, 'fingers', 'fing', 330)
fingers([([(-SX, 0.65, 0.034), (-SX - 0.006, 0.595, 0.045), (-SX - 0.002, 0.54, 0.052), (-SX + 0.012, 0.485, 0.054)], 0.013)], 'pointer', 'idx', 130)
fingers([([(-SX + 0.006, 0.69, 0.034), (-SX + 0.018, 0.655, 0.07), (-SX + 0.03, 0.615, 0.084)], 0.015)], 'thumb', 'handR', 110)

# ================================================================== legs
o = remesh(join([T([(0.062, 0.89, 0.0), (0.067, 0.76, 0.004), (0.0675, 0.6, 0.002), (0.0675, 0.49, 0.004), (0.0675, 0.36, 0.0), (0.0675, 0.13, 0.0)], lambda u: 0.068 - 0.022 * u + 0.007 * math.exp(-((u - 0.5) / 0.07) ** 2), 16, 44)]), 0.0044, 2)
folds(o, 0.0065, 13, (0.5, 0.5, 1.5), 8)
pt(o, CLOTH, 0x6a5f7a)
tone_np(o, lambda co, no, c: blend(c, 0x463e56, (np.mod(np.arctan2(co[:, 0] - 0.0675, -co[:, 1]) * 0.055 + 10, 0.0432) < 0.017) * 0.75))
tr = bvh(o)
kp = [pt(box(0.056, 0.006, 0.062, bevel=0.003), CLOTH, 0x9a7a3a)]
for a_, b_ in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
    kp.append(stitches([(a_[0] * 0.025, -0.004, a_[1] * 0.028), (b_[0] * 0.025, -0.004, b_[1] * 0.028)], 0.0022, 0.012, 0xe8dcc0))
kp = stick(join(kp), tr, 0.07, 0.49, 0.001, 0.12)


def w_leg(co, S):
    top = ramp(co.z, 0.83, 0.9)
    sh = 1 - ramp(co.z, 0.43, 0.54)
    return {'hips': top, 'leg' + S: (1 - top) * (1 - sh), 'shin' + S: sh}


P.piece('leg', o, 330, w_leg, mirror=True, share=0.8, lod=0.3, details=[kp])
sh = [B((0.0675, 0.04, 0.04), 0.046, (0.95, 0.72, 1.7), sub=4), B((0.0675, 0.05, -0.02), 0.043), T([(0.0675, 0.034, 0.1), (0.069, 0.032, 0.17), (0.071, 0.05, 0.222), (0.071, 0.078, 0.232)], lambda u: 0.03 * (1 - u) ** 0.8 + 0.006, 12, 16)]
sh = remesh(join(sh), 0.0036, 3)
warp(sh, lambda c: Vector((c.x, c.y, max(0.012, c.z))))
pt(sh, LEATH, 0x5a4a52)
sp = remesh(join([C(0.043, 0.085, (0.0675, 0.115, -0.002), r2=0.05, bevel=0.01), B((0.0675, 0.075, 0.035), 0.044, (1.0, 0.62, 1.2))]), 0.0038, 2)
pt(sp, CLOTH, LINEN)
heel = pt(BX(0.07, 0.02, 0.06, (0.0675, 0.01, -0.025), bevel=0.004), PLAS, 0x3a343c)
st = sculpt([sh, sp, heel], 0.0034, 1)
tone_np(st, lambda co, no, c: blend(blend(c, 0x8a7a5a, H.sstep(0.1, 0.4, H.fbm(co, 22, 3, 4)) * 0.45), 0xf4f6ff, H.sstep(0.045, 0.018, co[:, 2]) * H.sstep(0.1, 0.4, H.fbm(co, 26, 3, 8)) * 0.8))
det = [pt(B((0.0675 + 0.049, 0.145 - k * 0.026, 0.006 + k * 0.004), 0.0075), PLAS, 0x3a343c) for k in range(3)]
P.piece('shoe', st, 330, lambda co, S: {'foot' + S: 1}, mirror=True, share=0.85, lod=0.3, details=det)

# ================================================================== the staff, the sack, the stars
AT = lambda ob: (ob.data.transform(Matrix.Translation(GV(0.1431, 0.6467, 0))), ob)[1]
s_ = [pt(T([(0, 0, 0.17), (0.006, 0.004, 0.0), (-0.005, 0.003, -0.2), (0.004, -0.004, -0.42), (0, 0, -0.64)], lambda u: 0.0165 - 0.003 * u + 0.002 * math.sin(u * 22), 10, 40), WOOD, 0x7a5a42), pt(C(0.0165, 0.045, (0, 0, -0.645), (math.pi / 2, 0, 0), r2=0.02), METAL, BRASS),
      pt(C(0.026, 0.035, (0, 0, 0.165), (math.pi / 2, 0, 0)), METAL, BRASS), pt(B((0.004, 0.012, -0.12), 0.016), WOOD, 0x6a4a34)]
P.piece('staff', AT(join(s_)), 170, 'propL', share=0.6, lod=0.5)
ar = join([put(cyl(0.085, 0.115, r2=0.002, seg=20, bevel=0.004), (0, 0, 0.24), (-math.pi / 2, 0, 0)), C(0.036, 0.1, (0, 0, 0.345), (math.pi / 2, 0, 0), seg=14)])
P.glow('arrow', AT(ar), 'propL', 0xff3040, 1.0)

sk = remesh(join([B((-0.165, 1.06, -0.29), 0.25, (1.0, 1.2, 0.92), sub=4), B((-0.02, 0.96, -0.34), 0.15), B((-0.29, 1.09, -0.36), 0.14),
                  T([(-0.15, 1.28, -0.225), (-0.155, 1.4, -0.115), (-0.162, 1.43, 0.015), (-0.166, 1.38, 0.095)], lambda u: 0.08 - 0.045 * u + 0.012 * math.sin(u * 14), 14, 24)]), 0.0075, 3)
folds(sk, 0.013, 9, (1, 1, 0.5), 3)
pt(sk, BURLAP, 0xc09a5c)
tone_np(sk, lambda co, no, c: blend(c * (1 + 0.15 * H.fbm(co, 6, 3, 1))[:, None], 0x8a6a3a, H.sstep(0.1, 0.5, H.fbm(co, 9, 3, 4)) * 0.5))
tr = bvh(sk)
det = []
o = [pt(box(0.13, 0.008, 0.12, bevel=0.004), CLOTH, 0x5a7a6a)]
for a_, b_ in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
    o.append(stitches([(a_[0] * 0.058, -0.005, a_[1] * 0.054), (b_[0] * 0.058, -0.005, b_[1] * 0.054)], 0.0032, 0.02, 0xe8dcc0))
det.append(stick(join(o), tr, -0.08, 0.89, 0.002, 0.2, frm=-1.0))
det.append(lay(pt(text('NOT', 0.13, 0.012, (0, 0, 0), bevel=0), PAPER, 0x3a2a2c), tr, -0.165, 1.16, 0.001, -1.0))
det.append(lay(pt(text('STOLEN', 0.115, 0.012, (0, 0, 0), bevel=0), PAPER, 0x3a2a2c), tr, -0.165, 1.03, 0.001, -1.0))
det.append(pt(R(0.05, 0.012, (-0.158, 1.42, -0.06), (1.3, 0, 0)), CLOTH, 0xe8d8b0))
P.piece('sack', sk, 520, 'sack', share=0.75, lod=0.35, details=det)
gf, gl_ = [], []
for (x, y, z), w, rot, c, r in (((-0.29, 1.29, -0.38), 0.15, (0.5, 0.6, 0.3), 0xd8263a, 0xf5c542), ((-0.03, 1.32, -0.36), 0.13, (-0.3, 0.2, -0.4), 0x3a6ad8, 0xf8f4ea)):
    for col, dim in ((c, (w, w * 0.85, w)), (r, (w * 0.24, w * 0.88, w * 1.03)), (r, (w * 1.03, w * 0.88, w * 0.24))):
        gf.append(pt(put(box(dim[0], dim[2], dim[1], bevel=0.006), (x, y, z), rot), PAPER if col == c else SATIN, col))
    q = [B((sg * 0.03, w * 0.5, 0), 0.028, (1.2, 0.7, 0.5)) for sg in (1, -1)]
    q = join(q)
    gf.append(pt(put(q, (x, y, z), rot), SATIN, r))
    gl_.append(put(box(w * 1.03, w * 1.03, w * 0.88, bevel=0), (x, y, z), rot))
    gl_.append(put(join([box(0.09, 0.028, 0.03, (0, 0, w * 0.5), bevel=0)]), (x, y, z), rot))
P.piece('loot', join(gf), 0, 'sack', share=0.5, lod=1, low=join(gl_))
star = []
for i in range(10):
    a = i / 10 * math.tau + math.pi / 2
    r = 0.028 if i % 2 else 0.068
    star.append((math.cos(a) * r, math.sin(a) * r))
for i in range(4):
    a = i / 4 * math.tau
    o = slab(star, 0.018, bevel=0.0)
    k = 0.8 if i % 2 else 1.1
    o.data.transform(Matrix.Scale(k, 4))
    P.glow('star%d' % i, put(o, (math.sin(a) * 0.31, 1.924 + (i % 2) * 0.04, math.cos(a) * 0.31), (0, a, i * 0.5)), 'stars', 0xffd84a, 0.9)

# ================================================================== out
P.hidden = {'lidL', 'lidR'} | (set() if '+sack' in A else {'sack', 'loot'})
if SHAPE:
    if 'face' in A:
        P.look(['h'], '_shape', views=((-24, 4), (38, 2)), res=1100, dist=0.42, focus=(0, 0, 1.58))
    else:
        P.look(['h'], '_shape', views=((-24, 8), (150, 10)), res=1100)
else:
    P.build({'humbug': 'h'}, samples=8 if DRAFT else 24, occlusion=0.42, views=((-24, 8), (150, 10)), res=1100)
    P.export()
    P.save_atlas()
