"""
Four people who turn up with an offer (src/assets/tycoon/visitors.ts):
  suit    the auditor: grey, damp, one festive sock he hopes nobody notices
  kol     the influencer: pale under a spray tan that stopped at the jaw, puffer jacket, ring light, a smirk for himself
  lawyer  somebody's last working day in a good coat; the papers are already filled in
  hoodie  the dev: a hood with two lit lenses in it, pyjama trousers, socks in slides, in the snow

  node tools/art.mjs cast_visitors shape suit kol [face] | draft | (nothing = 1024)

Nodes: visitors_rig, visitors (every piece once), visitors_lod, visitor_<kind>_glow (T_glow3).
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from cast import *

A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
DRAFT = 'draft' in A
SHAPE = [a for a in A[A.index('shape') + 1:]] if 'shape' in A else None
reset()
rng = random.Random(11)
KINDS = ['suit', 'kol', 'lawyer', 'hoodie']
WANT = [k for k in KINDS if k in SHAPE] or KINDS if SHAPE is not None else KINDS
need = lambda *r: any(k in WANT for k in r)

SX, SHY, ELY, WRY = 0.2, 1.37, 1.1, 0.85
EYE, ER = (0.06, 1.672, 0.118), 0.037
BONES = [
    ('root', None, G(0, 0, 0)), ('hips', 'root', G(0, 0.9, 0)), ('skirt', 'hips', G(0, 0.92, 0)), ('chest', 'hips', G(0, 0.98, 0)),
    ('dangle', 'chest', G(0, 1.38, 0.12)), ('neck', 'chest', G(0, 1.43, 0)), ('head', 'neck', G(0, 1.5, 0.01)),
    ('blink', 'head', G(0, 1.672, 0.09)), ('mouth', 'head', G(0, 1.56, 0.13)),
]
for S, s in (('L', 1), ('R', -1)):
    BONES += [('eye' + S, 'head', G(s * EYE[0], EYE[1], EYE[2])), ('brow' + S, 'head', G(s * 0.062, 1.73, 0.14)),
              ('arm' + S, 'chest', G(s * SX, SHY, 0)), ('fore' + S, 'arm' + S, G(s * SX, ELY, 0)), ('hand' + S, 'fore' + S, G(s * SX, WRY, 0)),
              ('prop' + S, 'hand' + S, G(s * SX, 0.79, 0)),
              ('leg' + S, 'hips', G(s * 0.085, 0.9, 0)), ('shin' + S, 'leg' + S, G(s * 0.085, 0.5, 0)), ('foot' + S, 'shin' + S, G(s * 0.085, 0.09, 0))]
P = Puppet('cast_visitors', BONES, size=512 if DRAFT else 1024, spacing=2.4)

SKINM = sculpt_mat('skin', 'skin', 0.5)
CLOTH = sculpt_mat('cloth', 'weave', 0.9)
WOOL = sculpt_mat('wool', 'felt', 0.97)
JERSEY = sculpt_mat('jersey', 'felt', 0.95, strength=0.7)
KNIT = sculpt_mat('knit', 'knit', 0.95, scale=0.8)
NYLON = sculpt_mat('nylon', 'smooth', 0.3)
LEATH = sculpt_mat('leather', 'leather', 0.45)
WETM = sculpt_mat('wet', 'smooth', 0.08)
PLAS = sculpt_mat('plastic', 'smooth', 0.35)
PAPER = sculpt_mat('paper', 'smooth', 0.85)
METAL = sculpt_mat('metal', 'smooth', 0.3, 0.65)
HAIR = H.hmat('hair', rough=0.7, bump=0.0012, scale=260, detail=2, stretch=(1, 1, 0.12))
INK, GOLD, STEEL, CREAM = 0x34364a, 0xf2b63c, 0xb4bccb, 0xf6f0e2
SKIN = {'suit': 0xf0cdb8, 'kol': 0xffdccf, 'lawyer': 0xecbfa6, 'hoodie': 0xe8b998}
GREY, PINK, NAVY, GREEN, CYAN = 0x8f97a8, 0xff3f94, 0x3c5088, 0x3f8a64, 0x36d6ee


# ================================================================== heads
def noggin(kind):
    c = SKIN[kind]
    if kind == 'suit':         # an egg that files things
        base = [B((0, 1.7, -0.012), 0.142, (0.98, 1.12, 1.03), sub=4), B((0, 1.59, 0.012), 0.104, (0.98, 1.02, 1.05), sub=4), B((0, 1.512, 0.062), 0.034, (1.2, 0.85, 1))]
    elif kind == 'kol':        # a chin with a person attached
        base = [B((0, 1.69, -0.012), 0.142, (1.02, 1.02, 1.03), sub=4), B((0, 1.575, 0.015), 0.112, (1.13, 0.85, 1.05), sub=4), B((0, 1.492, 0.082), 0.048, (1.5, 0.85, 0.85))]
        for s in (1, -1):
            base += [B((s * 0.093, 1.63, 0.07), 0.034, (1, 0.7, 1)), B((s * 0.024, 1.482, 0.108), 0.027)]
    else:                      # a long lunch, every day, for thirty years
        base = [B((0, 1.7, -0.012), 0.146, (1.02, 1.02, 1.05), sub=4), B((0, 1.575, 0.012), 0.112, (1.15, 0.9, 1.0), sub=4), B((0, 1.51, 0.066), 0.044, (1.15, 0.8, 1)), B((0, 1.47, 0.045), 0.06, (1.25, 0.7, 0.9))]
        for s in (1, -1):
            base.append(B((s * 0.092, 1.535, 0.058), 0.043, (0.9, 1.25, 0.95)))
    base.append(C(0.062, 0.12, (0, 1.46, 0.0)))
    skull = fuse(base, 0.005, 6, 'skull')
    tree = bvh(skull)
    on = lambda x, y, lift=0.0: (lambda p: (p.x, p.z, -p.y))(front(tree, x, y, lift)[0])
    parts = [pt(skull, SKINM, c)]
    dk = mix3(lin(c), lin(0xa0607a), 0.35)
    parts.append(pt(T([on(x, y) for x, y in ((-0.115, 1.722), (-0.06, 1.735), (0, 1.715), (0.06, 1.735), (0.115, 1.722))], {'suit': 0.012, 'kol': 0.018, 'lawyer': 0.022}[kind]), SKINM, c))
    if kind != 'kol':
        for s, l0 in ((1, 20), (-1, 14)):
            e = Vector(G(s * EYE[0], EYE[1], EYE[2]))
            parts.append(pt(H.lune(e, ER * 1.17, l0 + (6 if kind == 'lawyer' else 0), 118, half=0.97, thick=0.0075), SKINM, dk))
            parts.append(pt(H.lune(e, ER * 1.13, -118, -34, half=0.95, thick=0.0075), SKINM, dk))
            for dy, r in ((0.042, 0.008), (0.056, 0.0065)):
                parts.append(pt(T([on(s * (EYE[0] + dx), EYE[1] - dy - 0.01 * (1 - (dx / 0.036) ** 2), 0.003) for dx in (-0.03, -0.012, 0.01, 0.034)], r, 8, 10), SKINM, dk))
    # noses
    if kind == 'suit':
        nz = [T([(0, 1.69, 0.13), (0, 1.655, 0.168), (0, 1.625, 0.19)], lambda u: 0.015 + 0.007 * u), B((0, 1.622, 0.186), 0.024)]
    elif kind == 'kol':        # bought, and paid for twice
        nz = [T([(0, 1.7, 0.13), (0, 1.66, 0.165), (0, 1.635, 0.184)], lambda u: 0.014 + 0.004 * u), B((0, 1.633, 0.178), 0.021, (1.1, 0.85, 1))]
    else:
        nz = [T([(0, 1.705, 0.13), (0, 1.672, 0.168), (0, 1.645, 0.19)], lambda u: 0.016 + 0.005 * u), B((0, 1.643, 0.186), 0.0235, (1.08, 0.92, 0.95))]
    for s in (1, -1):
        nz.append(B((s * (0.022 if kind != 'kol' else 0.017), 1.62 + {'suit': 0, 'kol': 0.01, 'lawyer': 0.016}[kind], 0.163), 0.0155 if kind != 'kol' else 0.013))
    parts += [pt(o, SKINM, c) for o in nz]
    line = {'suit': [(-0.036, 1.566), (-0.015, 1.572), (0.012, 1.571), (0.034, 1.562)], 'kol': [(-0.036, 1.556), (-0.012, 1.553), (0.014, 1.558), (0.034, 1.57), (0.046, 1.583)], 'lawyer': [(-0.052, 1.546), (-0.025, 1.562), (0.0, 1.566), (0.025, 1.561), (0.05, 1.54)]}[kind]
    if True:
        parts.append(pt(T([on(x * 0.9, y - 0.0105, 0.0) for x, y in line], lambda u: 0.0035 + 0.0045 * math.sin(u * math.pi), 8, 12), SKINM, 0xd98a84))
        parts.append(pt(T([on(x * 0.9, y + 0.0065, 0.0) for x, y in line], lambda u: 0.003 + 0.0035 * math.sin(u * math.pi), 8, 12), SKINM, 0xd98a84))
    for s in (1, -1):
        r0 = 0.0085 if kind != 'kol' else 0.0055
        parts.append(pt(T([on(s * 0.036, 1.622), on(s * 0.062, 1.6), on(s * 0.072, 1.565), on(s * 0.066, 1.535, -0.002)], lambda u: r0 - 0.003 * u, 8, 12), SKINM, c))
        if kind == 'lawyer':
            parts.append(pt(T([on(s * 0.05, 1.776), on(s * 0.02, 1.768), on(0, 1.77)], 0.0055, 6, 8), SKINM, c))
    hi = sculpt(parts, 0.0036, 2, 'head_' + kind)
    seam = np.array([[p.x, p.z] for p in kit._catmull([Vector(G(*on(x, y))) for x, y in line], 40)])

    def col(co, no, rgb):
        x, y, z = co[:, 0], co[:, 2], -co[:, 1]
        rgb = rgb * (1 + 0.05 * H.fbm(co, 34, 3, 3))[:, None]
        for s in (1, -1):
            rgb = blend(rgb, 0xee7a66, spot(co, (s * 0.085, 1.61, 0.1), 0.055, 0.9) * {'suit': 0.35, 'kol': 0.4}.get(kind, 0.6))
            rgb = blend(rgb, 0x94708c, spot(co, (s * 0.06, 1.625, 0.13), 0.042, 0.8) * (0.45 if kind != 'kol' else 0))
        rgb = blend(rgb, 0xe06a5e, spot(co, (0, 1.625, 0.2), 0.045, 0.9) * (0.75 if kind != 'kol' else 0.2))
        if kind == 'kol':      # the tan comes from a can: it misses the goggles, streaks down the cheeks and stops at the jaw
            ang = np.arctan2(x, z)
            streak = H.vnoise(np.stack([ang * 16, y * 5, np.zeros(len(co))], axis=1), 5)
            edge = 1.484 + 0.62 * np.abs(x) + 0.007 * np.sin(ang * 9) * np.sin(ang * 23 + 1) - 0.022 * H.sstep(0.6, 0.8, streak) * H.sstep(0.03, 0.06, np.abs(x))
            tan = H.sstep(-0.003, 0.004, y - edge) * H.sstep(-0.075, -0.03, z)
            line = tan * (1 - H.sstep(0.008, 0.034, y - edge))
            gog = 1 - H.sstep(0.94, 1.0, np.sqrt((x / 0.13) ** 2 + ((y - 1.684) / 0.068) ** 2))
            rgb = blend(rgb, 0xffb070, tan * (0.3 + 0.35 * H.sstep(0.35, 0.7, streak)) * (1 - gog * (z > 0)))
            rgb = blend(rgb, 0xf58a34, line * 0.75)
            rgb = blend(rgb, 0xfff0ea, gog * (z > 0) * 0.9)
            rgb = blend(rgb, 0xffa898, spot(co, (0, 1.634, 0.19), 0.034, 0.8) * 0.7)
        if True:
            f = (z > 0.05) & (np.abs(y - 1.56) < 0.04)
            d = np.full(len(co), 1.0)
            d[f] = np.min(np.hypot(x[f][:, None] - seam[None, :, 0], y[f][:, None] - seam[None, :, 1]), axis=1)
            rgb = blend(rgb, 0x6a2a2c, 1 - H.sstep(0.0028, 0.006, d))
        if kind == 'lawyer':
            rgb = blend(rgb, 0xb87a5c, H.sstep(0.42, 0.55, H.fbm(co, 40, 2, 11)) * H.sstep(1.7, 1.78, y) * 0.7)
            rgb = blend(rgb, 0x8d8791, (1 - H.sstep(1.55, 1.59, y)) * H.sstep(0, 0.05, z) * 0.28)
        return rgb
    tone_np(hi, col)
    det = [pt(B(on(0.062, 1.592, 0.003), 0.008), SKINM, 0x8a5644)] if kind == 'lawyer' else []
    P.piece('head_' + kind, hi, 860 if kind == 'lawyer' else 820, lambda co, S: {'neck': 1 - ramp(co.z, 1.44, 1.51), 'head': ramp(co.z, 1.44, 1.51)}, share=1.4, roles=kind, lod=0.27, details=det)


for k in ('suit', 'kol', 'lawyer'):
    if need(k):
        noggin(k)

if need('suit', 'kol', 'lawyer'):
    e = [B((0.147, 1.655, -0.008), 0.042, (0.45, 1.05, 0.8)), B((0.143, 1.622, 0.0), 0.021, (0.6, 1, 0.8))]
    e = remesh(join(e), 0.003, 2)
    pt(e, SKINM, 0xffffff)
    H.sculpt(e, lambda co, no: -0.012 * (1 - H.sstep(0.45, 0.95, np.linalg.norm((co - np.array(G(0.165, 1.66, 0.008))) * np.array([0.6, 1.25, 0.95]), axis=1) / 0.03)) * H.sstep(0.0, 0.4, no[:, 0]))
    tone_np(e, lambda co, no, c: blend(c, 0xe08a78, 0.35 + 0.35 * spot(co, (0.165, 1.66, 0.008), 0.028)))
    P.piece('ear', e, 100, 'head', tint={k: SKIN[k] for k in KINDS}, roles=['suit', 'kol', 'lawyer'], mirror=True, lod=0.4)


def eye_paint(co, no, c):
    d = co - np.array(G(*EYE))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    a = np.arccos(np.clip(d @ np.array(Vector(G(-0.08, -0.06, 1)).normalized()), -1, 1))
    out = np.tile(np.array(lin(0xfbf4e6)), (len(co), 1))
    out = blend(out, 0xf0b0a0, H.sstep(0.85, 1.25, a) * 0.7)
    out = blend(out, 0x6f93b8, 1 - H.sstep(0.46, 0.5, a))
    out = blend(out, 0x23242c, 1 - H.sstep(0.22, 0.26, a))
    return blend(out, 0xffffff, 1 - H.sstep(0.09, 0.13, np.arccos(np.clip(d @ np.array(Vector(G(0.14, 0.2, 1)).normalized()), -1, 1))))


if need('suit', 'lawyer'):
    e = tone_np(pt(B(EYE, ER, sub=5), WETM), eye_paint)
    P.piece('eye', e, 0, lambda co, S: {'eye' + S: 1}, share=1.8, mirror=True, lod=0.45, roles=['suit', 'lawyer'], low=put(uvball(ER, u=11, v=7, rot=(math.pi / 2, 0, 0)), EYE))
    e = pt(B(EYE, ER * 1.13, sub=4), SKINM, 0xdda898)
    tone_np(e, lambda co, no, c: blend(c, 0x9a6878, 1 - H.sstep(0.0, 0.005, np.abs(co[:, 2] - 1.657))))
    P.piece('lid', e, 0, 'blink', share=0.8, mirror=True, lod=0, roles=['suit', 'lawyer'], low=put(uvball(ER * 1.13, u=10, v=6, rot=(math.pi / 2, 0, 0)), EYE))
    m = sculpt([pt(B((0, 1.555, 0.132), 0.034, (1.05, 1, 0.7)), WETM, 0x6a1c22), pt(R(0.031, 0.0085, (0, 1.555, 0.146), (math.pi / 2, 0, 0), (1.1, 1, 1)), SKINM, 0xd0786c),
                pt(BX(0.044, 0.013, 0.012, (0, 1.574, 0.15), bevel=0.004), WETM, 0xf4e8c4), pt(B((0, 1.54, 0.146), 0.018, (1.1, 0.6, 0.7)), WETM, 0xe8707a)], 0.0022, 1)
    P.piece('mouth', m, 130, 'mouth', share=1.2, lod=0, roles=['suit', 'lawyer'])


def brow(name, kinds, n, thick, rise, tris, **kw):
    st = []
    for i in range(n):
        u = i / (n - 1)
        x, y, z = 0.018 + u * 0.08, 1.728 + 0.012 * math.sin(u * 2.6), 0.16 - 0.042 * u ** 1.7
        st.append(dict(points=[G(x - 0.012, y - 0.007, z), G(x + 0.006, y + 0.005, z + 0.008), G(x + 0.032, y + 0.006 + rise * u, z - 0.006)], radius=lambda v: thick * (1 - v) ** 0.6 + 0.002))
    P.piece(name, pt(remesh(H.strands(st, name, seg=8, steps=8), 0.0026, 1), HAIR, 0xffffff), tris, lambda co, S: {'brow' + S: 1}, mirror=True, lod=0.4, roles=kinds, **kw)


if need('suit', 'kol'):
    brow('brow', ['suit', 'kol'], 7, 0.0085, -0.004, 60, tint={'suit': 0x5a4a44, 'kol': 0xb98a52})
if need('lawyer'):
    brow('brow_law', ['lawyer'], 9, 0.0135, 0.026, 110, tint=0xe4e6ee)

# ---- hair and hats
if need('suit'):               # licked into place
    st = []
    for k in range(20):
        a = math.radians(-112 + k * 11.8)
        st.append(dict(points=[G(0.05, 1.862 - 0.002 * abs(k - 10), 0.03 - 0.004 * k), G(0.05 + math.sin(a) * 0.075, 1.858, math.cos(a) * 0.085 - 0.012), G(math.sin(a) * 0.142, 1.8, math.cos(a) * 0.145 - 0.014),
                               G(math.sin(a) * 0.15, 1.745 - 0.095 * ramp(abs(a), 1.2, 1.7), math.cos(a) * 0.148 - 0.014)], radius=lambda v: 0.021 * (1 - v ** 4) + 0.003))
    st += [dict(points=[G(math.sin(a) * 0.075, 1.85, math.cos(a) * 0.075 - 0.012), G(math.sin(a) * 0.13, 1.79, math.cos(a) * 0.12 - 0.01), G(math.sin(a) * 0.152, 1.7, math.cos(a) * 0.152 - 0.012), G(math.sin(a) * 0.13, 1.575, math.cos(a) * 0.125 - 0.01)], radius=lambda v: 0.026 * (1 - v) ** 0.5 + 0.003) for a in [math.radians(110 + k * 14) for k in range(11)]]
    P.piece('hair_suit', pt(remesh(H.strands(st, 'hs', seg=8, steps=12, ridges=3, ridge=0.14), 0.0038, 1), HAIR, 0x6a4c40), 420, 'head', roles='suit', lod=0.25)
if need('lawyer'):
    st = []
    for k in range(17):
        a = math.radians(64 + k * 14.5)
        side = min(k, 16 - k) < 4
        st.append(dict(points=[G(math.sin(a) * 0.138, 1.735, math.cos(a) * 0.14 - 0.01), G(math.sin(a) * (0.19 if side else 0.165), 1.7, math.cos(a) * 0.165 - 0.015), G(math.sin(a) * (0.225 if side else 0.17), (1.715 if side else 1.62) + rng.uniform(-0.02, 0.02), math.cos(a) * 0.17 - 0.03)], radius=lambda v: 0.027 * (1 - v) ** 0.55 + 0.003))
    P.piece('hair_law', pt(remesh(H.strands(st, 'hl', seg=8, steps=10, ridges=3, ridge=0.14), 0.0038, 1), HAIR, 0xe4e6ee), 280, 'head', roles='lawyer', lod=0.25)
if need('kol'):
    cp = L([(0.156, 1.725), (0.158, 1.76), (0.142, 1.81), (0.1, 1.85), (0.04, 1.866), (0, 1.868)], (0, 0, -0.012), (1.0, 1, 1.03), n=30)
    cp = remesh(mod(cp, 'SOLIDIFY', thickness=0.012, offset=-1.0), 0.0042, 1)
    bill = slab([(math.sin(t) * 0.1, -math.cos(t) * 0.125) for t in np.linspace(-1.5, 1.5, 18)], 0.012, bevel=0.004)      # made in XZ, laid flat, pointing back
    apply(bill)
    bill.data.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
    warp(bill, lambda c: Vector((c.x, c.y, c.z - 2.2 * c.x * c.x)))
    lo_, hi_ = min(v.co.y for v in bill.data.vertices), max(v.co.y for v in bill.data.vertices)
    if abs(lo_) > abs(hi_):
        bill.data.transform(Matrix.Rotation(math.pi, 4, 'Z'))
    bill.data.transform(Matrix.Translation(GV(0, 1.742, -0.14)) @ Matrix.Rotation(-0.22, 4, 'X'))
    hi = sculpt([pt(cp, CLOTH, CYAN), pt(bill, CLOTH, PINK), pt(B((0, 1.87, -0.012), 0.012), CLOTH, PINK)], 0.004, 1)
    tr = bvh(hi)
    seams = [pt(T([(math.sin(a) * 0.159, 1.73, math.cos(a) * 0.163 - 0.012), (math.sin(a) * 0.145, 1.812, math.cos(a) * 0.149 - 0.012), (math.sin(a) * 0.1, 1.853, math.cos(a) * 0.103 - 0.012), (0, 1.87, -0.012)], 0.0025, 5, 16), CLOTH, 0x2a9ab8) for a in [math.radians(30 + 60 * k) for k in range(6)]]
    P.piece('cap', hi, 380, 'head', roles='kol', lod=0.3, details=seams)
    st = [dict(points=[G(-0.075 + k * 0.024, 1.738, 0.13 - abs(k - 3) * 0.004), G(-0.07 + k * 0.027, 1.768, 0.186 - abs(k - 3) * 0.006), G(-0.045 + k * 0.03, 1.738 - 0.004 * k, 0.203 - abs(k - 3) * 0.009)], radius=lambda v: 0.02 * (1 - v) ** 0.5 + 0.003) for k in range(7)]
    st += [dict(points=[G(s * 0.135, 1.735, 0.03 - j * 0.035), G(s * 0.153, 1.69, 0.03 - j * 0.04), G(s * 0.14, 1.64, 0.02 - j * 0.045)], radius=lambda v: 0.02 * (1 - v) ** 0.5 + 0.003) for s in (1, -1) for j in range(2, 4)]
    P.piece('fringe', pt(remesh(H.strands(st, 'fr', seg=8, steps=10), 0.0034, 1), HAIR, 0xfff0a4), 230, 'head', roles='kol', lod=0.3)
    # half a smile, for the lens: a few teeth in the corner that went up
    m = lambda u: (0.004 + 0.04 * u, 1.558 + 0.02 * u ** 1.4)
    g = [pt(T([(m(u)[0], m(u)[1], 0.142 - 0.012 * u) for u in np.linspace(0, 1, 6)], lambda u: 0.0035 + 0.0055 * math.sin(min(1, u * 1.15) * math.pi) ** 0.7, 8, 16), WETM, 0x7a2430)]
    for i in range(4):
        x, y = m(0.2 + i * 0.19)
        g.append(pt(BX(0.0072, 0.0085, 0.006, (x, y + 0.001, 0.1485 - 0.011 * (0.2 + i * 0.19)), (0, 0.25, 0.3), 0.002), WETM, 0xffffff))
    for s, r in ((1, 0.0036), (-1, 0.0046)):
        g.append(pt(T([(m(u)[0], m(u)[1] + s * (0.0015 + 0.0065 * math.sin(u * math.pi)), 0.1475 - 0.012 * u) for u in np.linspace(0, 1, 7)], lambda u: r * (0.55 + 0.45 * math.sin(u * math.pi)), 8, 20), SKINM, 0xe59a90))
    P.piece('grin', sculpt(g, 0.0015, 0), 240, 'mouth', share=1.3, roles='kol', lod=0.3)
    P.glow('shades', warp(join([BX(0.029, 0.062 - 0.014 * abs(k) / 3.5 - (0.012 if k in (-0.5, 0.5) else 0), 0.012, (k * 0.0285, 1.677 + (0.008 if k in (-0.5, 0.5) else 0), 0.184), bevel=0) for k in (-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5)]), lambda c: Vector((c.x, c.y + 4.6 * c.x * c.x, c.z))), 'head', 0x2fd8ff, 0.32, roles='kol')
    fr = [T([(-0.118, 1.71, 0.122), (-0.06, 1.713, 0.17), (0, 1.71, 0.187), (0.06, 1.713, 0.17), (0.118, 1.71, 0.122)], 0.0085, 6, 14)] + [T([(s * 0.118, 1.705, 0.122), (s * 0.146, 1.69, 0.03), (s * 0.15, 1.675, -0.02)], 0.007, 5, 6) for s in (1, -1)]
    P.piece('frame', pt(join(fr), PLAS, 0xfafafa), 170, 'head', share=0.6, roles='kol', lod=0.4)

if need('suit'):
    g = []
    for s in (1, -1):
        g += [R(0.044, 0.0048, (s * 0.06, 1.672, 0.164), (math.pi / 2, 0, -s * 0.16), seg=22, ring=5), T([(s * 0.102, 1.68, 0.152), (s * 0.14, 1.685, 0.06), (s * 0.15, 1.68, 0.0)], 0.0035, 5, 6)]
    g.append(T([(-0.016, 1.68, 0.17), (0, 1.686, 0.174), (0.016, 1.68, 0.17)], 0.004, 5, 5))
    P.piece('glasses', pt(join(g), METAL, 0x4a4e60), 260, 'head', share=0.7, roles='suit', lod=0.35)
if need('lawyer'):
    g = []
    for s in (1, -1):
        g += [T([(s * 0.012 + s * 0.076 * (0.5 - 0.5 * math.cos(u * math.pi)), 1.648 - 0.032 * math.sin(u * math.pi), 0.196 - 0.012 * u) for u in np.linspace(0, 1, 9)], 0.0042, 5, 14), T([(s * 0.012, 1.648, 0.196), (s * 0.088, 1.65, 0.184)], 0.0042, 5, 3),
              T([(s * 0.088, 1.65, 0.184), (s * 0.135, 1.672, 0.08), (s * 0.15, 1.68, 0.0)], 0.0035, 5, 6)]
    P.piece('halfmoons', pt(join(g), METAL, 0x6a7084), 220, 'head', share=0.7, roles='lawyer', lod=0.4)

if need('hoodie'):             # nobody has seen the rest of the face, including his mother
    hd = L([(0.1, 1.45), (0.142, 1.51), (0.172, 1.6), (0.182, 1.69), (0.168, 1.785), (0.12, 1.86), (0.05, 1.895), (0, 1.9)], (0, 0, -0.02), (0.98, 1, 1.05), n=36)
    hd = remesh(hd, 0.005, 0)
    hd = cut(hd, remesh(join([B((0, 1.675, 0.17), 0.125, (0.95, 1.12, 1.0), sub=4)]), 0.006, 1))
    hd = cut(hd, B((0, 1.665, -0.01), 0.15, (0.98, 1.12, 1.0), sub=4))
    rim = [(math.sin(a) * 0.121, 1.672 + math.cos(a) * 0.138, 0.112 - 0.045 * abs(math.sin(a)) ** 2 - 0.03 * max(0, math.cos(a)) + 0.012 * max(0, -math.cos(a))) for a in np.linspace(0, math.tau, 41)]
    hd = remesh(join([hd, T(rim, 0.017, 10, 90), T([(0, 1.86, -0.09), (0, 1.86, -0.17), (0.01, 1.81, -0.23)], lambda u: 0.06 * (1 - u) + 0.012, 10, 12)]), 0.0046, 2)
    folds(hd, 0.007, 12, (1, 1, 0.5), 5)
    pt(hd, JERSEY, GREEN)
    P.piece('hood', hd, 900, lambda co, S: {'neck': 1 - ramp(co.z, 1.46, 1.54), 'head': ramp(co.z, 1.46, 1.54)}, share=1.0, roles='hoodie', lod=0.28)
    fc = [pt(B((0, 1.67, 0.01), 0.118, (0.98, 1.1, 1.0), sub=4), SKINM, SKIN['hoodie']), pt(B((0, 1.575, 0.072), 0.05, (1.15, 0.8, 0.9)), SKINM, SKIN['hoodie']), pt(T([(0, 1.68, 0.12), (0, 1.645, 0.158)], 0.02), SKINM, SKIN['hoodie']), pt(B((0, 1.64, 0.155), 0.0235), SKINM, SKIN['hoodie'])]
    fc = sculpt(fc, 0.0036, 3)

    def dim(co, no, c):
        y = co[:, 2]
        c = blend(c, 0xe07a68, spot(co, (0, 1.64, 0.17), 0.03) * 0.7)
        c = blend(c, 0x4a3a38, (1 - H.sstep(1.575, 1.61, y)) * H.sstep(0.2, 0.5, H.vnoise(co * 210, 4)) * 0.75)       # a beard in instalments
        c = blend(c, 0x5a2a30, ((np.abs(y - 1.588) < 0.004) & (np.abs(co[:, 0]) < 0.024) & (co[:, 1] < -0.05)).astype(float))
        return blend(c, 0x2a2c40, H.sstep(1.625, 1.7, y) * 0.94)
    tone_np(fc, dim)
    P.piece('face', fc, 340, 'head', share=1.0, roles='hoodie', lod=0.35)
    g = [T([(s * 0.012, 1.69, 0.147), (s * 0.02, 1.712, 0.147), (s * 0.088, 1.714, 0.128), (s * 0.094, 1.688, 0.124), (s * 0.08, 1.662, 0.13), (s * 0.026, 1.662, 0.147), (s * 0.012, 1.69, 0.147)], 0.0055, 5, 18) for s in (1, -1)]
    P.piece('specs', pt(join(g + [T([(-0.014, 1.692, 0.148), (0.014, 1.692, 0.148)], 0.005, 5, 2)]), PLAS, 0x3a3c50), 190, 'head', share=0.6, roles='hoodie', lod=0.4)
    for s in (1, -1):
        P.glow('lens%d' % s, BX(0.07, 0.044, 0.006, (s * 0.053, 1.688, 0.137), (0, s * 0.27, 0), 0.0), 'head', 0x3cf08a, 0.8, roles='hoodie')


# ================================================================== torsos
def w_torso(co, S):
    up = ramp(co.z, 0.92, 1.02)
    nk = ramp(co.z, 1.42, 1.48) * 0.5
    return {'hips': 1 - up, 'chest': up * (1 - nk), 'neck': up * nk}


def button(tr, x, y, r=0.014, c=INK, m=PLAS):
    return stick(pt(put(cyl(r, 0.008, seg=16, bevel=0.003), rot=(math.pi / 2, 0, 0)), m, c), tr, x, y, 0.001)


def lapels(tr, y, c, k=1.0, lift=0.008):
    q = [(0.03, 0.08), (0.112, 0.03), (0.122, -0.012), (0.095, -0.02), (0.102, -0.036), (0.006, -0.17)]
    return [stick(pt(slab([(s * x * k, z * k) for x, z in q][::s], 0.016, bevel=0.005), CLOTH, c), tr, 0, y, lift) for s in (1, -1)]


if need('suit'):
    t = L([(0.0, 0.83), (0.13, 0.835), (0.165, 0.86), (0.162, 0.95), (0.156, 1.06), (0.17, 1.2), (0.182, 1.32), (0.15, 1.39), (0.07, 1.44), (0.0, 1.45)], (0, 0, 0), (1, 1, 0.74), n=50)
    t = remesh(join([t, B((0, 1.0, 0.045), 0.115, (1.15, 0.95, 0.8), sub=4)]), 0.0055, 3)
    folds(t, 0.006, 9, (1, 1, 0.3), 2)
    pt(t, CLOTH, GREY)
    tr = bvh(copy(t))
    v = slab([(-0.062, 0.1), (0.062, 0.1), (0.0, -0.15)], 0.014, bevel=0.004)
    parts = [t, stick(pt(v, CLOTH, CREAM), tr, 0, 1.33, 0.002)] + lapels(tr, 1.315, 0xa3abbd) + [pt(R(0.073, 0.016, (0, 1.442, 0.004), (0.14, 0, 0), (1, 1.4, 1)), CLOTH, CREAM)]
    hi = sculpt(parts, 0.0046, 1)
    tone_np(hi, lambda co, no, c: blend(c, 0xc4cad8, (np.mod(np.arctan2(co[:, 0], -co[:, 1]) * 0.16 + 10, 0.026) < 0.0032) * (c[:, 0] < 0.45) * 0.45))
    tr = bvh(hi)
    det = [button(tr, 0.01, 1.105), button(tr, 0.01, 1.02)]
    det.append(stick(pt(join([box(0.07, 0.007, 0.05, bevel=0.003)]), PLAS, 0xffffff), tr, 0.112, 1.225, 0.002, 0.08))
    det.append(stick(pt(text('AUDIT', 0.02, 0.004, (0, 0, 0), bevel=0), PLAS, 0xc01a2a), tr, 0.112, 1.225, 0.006, 0.08))
    det.append(pt(T([front(tr, x, y, 0.003)[0][0:1] and tuple(front(tr, x, y, 0.003)[0][i] * (1 if i != 1 else -1) for i in (0, 2, 1)) for x, y in ((0.112, 1.25), (0.1, 1.33), (0.075, 1.4))], 0.0035, 5, 12), CLOTH, 0x3a7ad0))
    for s in (1, -1):
        det.append(stick(pt(box(0.08, 0.008, 0.02, bevel=0.003), CLOTH, 0x7a8294), tr, s * 0.112, 1.0, 0.002, s * 0.1))
    P.piece('body_suit', hi, 760, w_torso, roles='suit', lod=0.28, details=det)
    tie = join([slab([(-0.02, 0.07), (0.02, 0.07), (0.013, 0.036), (0.032, -0.13), (0.0, -0.165), (-0.032, -0.13), (-0.013, 0.036)], 0.014, bevel=0.005), box(0.044, 0.02, 0.034, (0, -0.005, 0.055), bevel=0.008)])
    tie = pt(stick(tie, tr, 0, 1.335, 0.01), WOOL, 0xc8283a)
    tone_np(tie, lambda co, no, c: blend(c, CREAM, (np.mod(co[:, 2] + 0.6 * co[:, 0] + 1, 0.03) < 0.006) * 0.8))
    P.piece('tie', tie, 70, lambda co, S: {'dangle': 1}, share=0.9, roles='suit', lod=0.7)

if need('kol'):                # a jacket made of other jackets
    pr = [(0.0, 0.87), (0.12, 0.875)]
    pts = []
    for i in range(6):
        y = 0.93 + i * 0.088
        r = (0.2, 0.215, 0.222, 0.23, 0.225, 0.185)[i]
        pts += [(r - 0.032, y - 0.044), (r - 0.006, y - 0.03), (r, y), (r - 0.006, y + 0.03)]
    t = L([(0.0, 0.88), (0.15, 0.88)] + pts + [(0.12, 1.42), (0.0, 1.43)], (0, 0, 0), (1, 1, 0.84), n=110, seg=60)
    t = remesh(t, 0.0052, 1)
    folds(t, 0.008, 15, (1, 1, 0.8), 4)
    pt(t, NYLON, PINK)
    tone_np(t, lambda co, no, c: blend(c, 0xc02070, H.sstep(0.25, 0.7, np.abs(np.mod((co[:, 2] - 0.93) / 0.088 + 0.5, 1) - 0.5) * 2) ** 2 * 0.35))
    col_ = remesh(join([R(0.098, 0.044, (0, 1.425, -0.004), (0.1, 0, 0), (1, 1.05, 0.98))]), 0.005, 1)
    back = stick(pt(warp(join([box(0.034, 0.05, 0.2, ((i - 4.5) * 0.033, 0, 0), bevel=0) for i in range(10)]), lambda c: Vector((c.x, c.y + 1.5 * c.x * c.x, c.z))), CLOTH, 0x4c3a78), bvh(copy(t)), 0, 1.19, 0.0, 0.0, -1.0)
    hi = sculpt([t, pt(col_, NYLON, 0xff64aa), back], 0.005, 1)
    tr = bvh(hi)
    zs = [front(tr, 0, y, 0.002)[0] for y in np.linspace(0.9, 1.4, 24)]
    det = [pt(tube(zs, 0.0065, seg=6, steps=60), METAL, 0xe8ecf4)]
    det.append(lay(pt(text('FOLLOW', 0.078, 0.009, bevel=0), PLAS, 0xffffff), tr, 0, 1.235, 0.001, -1.0))
    det.append(lay(pt(text('ME', 0.1, 0.009, bevel=0), PLAS, 0x6af0ff), tr, 0, 1.148, 0.001, -1.0))
    P.piece('body_kol', hi, 800, w_torso, roles='kol', lod=0.28, details=det)
    ch = []
    cv = [tuple(front(tr, x, y, 0.012)[0]) for x, y in ((-0.1, 1.4), (-0.082, 1.32), (-0.045, 1.262), (0, 1.24), (0.045, 1.262), (0.082, 1.32), (0.1, 1.4))]
    chain = pt(tube(cv, 0.0105, seg=6, steps=26), METAL, GOLD)
    p, _m = front(tr, 0, 1.2, 0.02)
    coin = [pt(put(cyl(0.052, 0.016, seg=22, bevel=0.004), rot=(math.pi / 2, 0, 0)), METAL, GOLD), pt(put(torus(0.044, 0.005, seg=24, ring=6), (0, 0, 0.008), (math.pi / 2, 0, 0)), METAL, 0xd8902a), pt(text('ME', 0.045, 0.006, (0, -0.008, 0), bevel=0), METAL, 0xa8661a)]
    lo = [copy(chain), put(cyl(0.052, 0.018, seg=14, bevel=0), rot=(math.pi / 2, 0, 0))]
    lo[0] = tube(cv, 0.0105, seg=4, steps=12)
    for o in coin + lo[1:]:
        apply(o)
        o.data.transform(Matrix.Translation(p))
    P.piece('chain', join([chain] + coin), 0, 'dangle', share=1.1, roles='kol', lod=0.6, low=join(lo))

if need('lawyer'):
    t = L([(0.0, 0.88), (0.15, 0.885), (0.172, 0.91), (0.168, 1.0), (0.17, 1.12), (0.186, 1.26), (0.192, 1.34), (0.15, 1.405), (0.07, 1.45), (0.0, 1.46)], (0, 0, 0), (1, 1, 0.78), n=50)
    t = remesh(join([t, B((0, 1.35, -0.06), 0.13, (1.3, 0.75, 0.75), sub=4)]), 0.0055, 3)
    folds(t, 0.005, 9, (1, 1, 0.3), 7)
    pt(t, WOOL, NAVY)
    tr = bvh(copy(t))
    hi = sculpt([t] + lapels(tr, 1.27, 0x5a72b4, 1.15), 0.0046, 1)
    tr = bvh(hi)
    det = [button(tr, sx * 0.055, y, 0.016, GOLD, METAL) for sx in (1, -1) for y in (1.04, 0.95)]
    P.piece('body_law', hi, 540, w_torso, roles='lawyer', lod=0.28, details=det)
    sk = L([(0.0, 0.95), (0.16, 0.94), (0.178, 0.86), (0.2, 0.68), (0.235, 0.48), (0.258, 0.34), (0.24, 0.336), (0.0, 0.42)], (0, 0, 0), (1, 1, 0.84), n=50)
    sk = remesh(sk, 0.0062, 1)
    folds(sk, 0.014, 9, (1, 1, 0.08), 3, lambda c: 1 - ramp(c.z, 0.5, 0.92))
    pt(sk, WOOL, NAVY)
    tone_np(sk, lambda co, no, c: blend(blend(c, 0x2a3866, ((np.abs(co[:, 0] - 0.012) < 0.0045) & (co[:, 1] < 0)).astype(float) * 0.9), 0xf4f6ff, H.sstep(0.42, 0.35, co[:, 2]) * H.sstep(0.05, 0.35, H.fbm(co, 20, 3, 8)) * 0.75))
    
    def w_coat(co, S):       # the thighs push the cloth, or the knees come through it
        k = (1 - ramp(co.z, 0.52, 0.88)) * 0.8
        l = ramp(co.x, -0.13, 0.13)
        return {'skirt': 1 - k, 'legL': k * l, 'legR': k * (1 - l)}
    P.piece('skirt', sk, 420, w_coat, share=0.75, roles='lawyer', lod=0.28)
    s_ = [R(0.09, 0.034, (0, 1.448, 0.006), (0.16, 0, 0), (1, 1.05, 0.98)), T([(-0.05, 1.43, 0.115), (-0.075, 1.34, 0.17), (-0.082, 1.2, 0.17), (-0.085, 1.07, 0.165)], lambda u: (0.034 + 0.008 * u, 0.013), 12, 18)]
    s_ = remesh(join(s_), 0.0045, 1)
    folds(s_, 0.005, 18, (1, 1, 0.5), 2)
    pt(s_, KNIT, 0xb8283f)
    tone_np(s_, lambda co, no, c: blend(c, GOLD, ((np.abs(co[:, 2] - 1.11) < 0.008) | (np.abs(co[:, 2] - 1.14) < 0.004)).astype(float)))
    P.piece('scarf', s_, 300, lambda co, S: {'dangle': 1 - ramp(co.z, 1.33, 1.42), 'chest': ramp(co.z, 1.33, 1.42)}, share=0.9, roles='lawyer', lod=0.3)

if need('hoodie'):
    t = L([(0.0, 0.8), (0.14, 0.805), (0.168, 0.82), (0.17, 0.865), (0.205, 0.885), (0.208, 0.97), (0.192, 1.12), (0.196, 1.27), (0.19, 1.34), (0.15, 1.41), (0.09, 1.46), (0.0, 1.47)], (0, 0, 0), (1, 1, 0.8), n=60)
    t = remesh(join([t, B((0, 1.0, 0.06), 0.13, (1.15, 0.95, 0.85), sub=4)]), 0.0055, 2)
    folds(t, 0.011, 9, (1, 1, 0.6), 9)
    pt(t, JERSEY, GREEN)
    tone_np(t, lambda co, no, c: blend(c, 0x2f6a4c, (1 - H.sstep(0.868, 0.876, co[:, 2])) * 0.9))
    tr = bvh(copy(t))
    pk = stick(pt(slab([(-0.13, -0.065), (0.13, -0.065), (0.13, 0.0), (0.085, 0.07), (-0.085, 0.07), (-0.13, 0.0)], 0.03, bevel=0.01), JERSEY, 0x367a58), tr, 0, 0.985, 0.0)
    hi = sculpt([t, pk], 0.0048, 1)
    tr = bvh(hi)
    det = [lay(pt(text('gm', 0.17, 0.008, bevel=0), PLAS, CREAM), tr, 0, 1.2, 0.0), stick(pt(box(0.05, 0.005, 0.03, bevel=0.002), sculpt_mat('stain', 'smooth', 0.4), 0x8a5a3a), tr, -0.1, 1.12, 0.0, 0.5), stick(pt(ball(0.017, sub=2), sculpt_mat('stain', 'smooth', 0.4), 0xd86a3a), tr, 0.11, 1.3, -0.008)]
    P.piece('body_hood', hi, 800, w_torso, roles='hoodie', lod=0.28, details=det)
    ds = []
    for s, l in ((1, 0.2), (-1, 0.13)):
        p0 = [tuple(front(tr, s * 0.05, y, 0.006)[0]) for y in np.linspace(1.42, 1.42 - l, 5)]
        ds += [tube(p0, 0.0065, seg=5, steps=8), ball(0.0095, p0[-1], sub=1)]
    P.piece('strings', pt(join(ds), CLOTH, CREAM), 90, 'dangle', share=0.6, roles='hoodie', lod=0.6)


# ================================================================== arms
def w_arm(co, S):
    f = 1 - ramp(co.z, 1.04, 1.16)
    return {'arm' + S: 1 - f, 'fore' + S: f}


if need('suit', 'lawyer', 'hoodie'):
    o = remesh(join([T([(SX - 0.022, 1.362, 0), (SX + 0.002, 1.25, 0), (SX + 0.003, 1.1, -0.004), (SX + 0.001, 0.97, 0), (SX, 0.862, 0)], lambda u: 0.071 - 0.014 * u + 0.004 * math.sin(u * 9), 18, 40), B((SX - 0.028, 1.352, 0), 0.071)]), 0.005, 2)
    folds(o, 0.009, 13, (0.6, 0.6, 1.3), 4, lambda c: 0.4 + 0.6 * max(0, 1 - abs(c.z - 1.1) / 0.09) + 0.4 * (1 - ramp(c.z, 0.87, 0.95)))
    o = sculpt([pt(o, CLOTH, 0xffffff), pt(R(0.05, 0.0135, (SX, 0.868, 0), s=(1, 1.7, 1)), CLOTH, 0xd8dade)], 0.0046, 1)
    P.piece('sleeve', o, 200, w_arm, tint={'suit': GREY, 'lawyer': NAVY, 'hoodie': GREEN}, mirror=True, lod=0.3, roles=['suit', 'lawyer', 'hoodie'],
            fit={'hoodie': lambda c: Vector((SX + 0.008 + (c.x - SX) * 1.18, c.y * 1.2, c.z))})
if need('kol'):
    pr = []
    for i in range(6):
        y = 0.885 + i * 0.09
        r = 0.083 + 0.004 * i
        pr += [(r - 0.022, y - 0.045), (r - 0.004, y - 0.03), (r, y), (r - 0.004, y + 0.03)]
    o = remesh(join([L([(0.0, 0.845), (0.045, 0.846)] + pr[:-4] + [(0.092, 1.3), (0.086, 1.345), (0.06, 1.385), (0.0, 1.4)], (SX + 0.004, 0, 0), n=90, seg=32)]), 0.005, 1)
    folds(o, 0.007, 17, (1, 1, 0.9), 6)
    pt(o, NYLON, PINK)
    tone_np(o, lambda co, no, c: blend(c, 0xc02070, H.sstep(0.25, 0.7, np.abs(np.mod((co[:, 2] - 0.885) / 0.09 + 0.5, 1) - 0.5) * 2) ** 2 * 0.35))
    P.piece('sleeve_kol', o, 250, w_arm, share=0.9, roles='kol', mirror=True, lod=0.3)

HS = 1.62
hd = [B((SX + 0.014, 0.783, 0.0), 0.0385, (0.72, 1.1, 1.08)), T([(SX, 0.84, 0), (SX + 0.004, 0.805, 0)], 0.026, 12, 6)]
for i, z in enumerate((0.03, 0.01, -0.01, -0.03)):
    r = (0.0112, 0.0118, 0.0114, 0.01)[i]
    hd += [T([(SX + 0.022, 0.772, z), (SX + 0.014, 0.749, z), (SX - 0.011, 0.747, z), (SX - 0.026, 0.765, z), (SX - 0.02, 0.784, z)], r, 10, 14), B((SX + 0.016, 0.753, z), r * 1.14, sub=2)]
hd.append(T([(SX + 0.008, 0.804, 0.032), (SX - 0.01, 0.8, 0.049), (SX - 0.028, 0.784, 0.041)], lambda u: 0.0135 - 0.002 * u, 10, 12))
o = remesh(join(hd), 0.0024, 2)
o.data.transform(Matrix.Translation(GV(SX, 0.79, 0)) @ Matrix.Scale(HS, 4) @ Matrix.Translation(-GV(SX, 0.79, 0)))
pt(o, SKINM, 0xffffff)
tone_np(o, lambda co, no, c: blend(blend(c, 0xf0907c, H.sstep(0.765, 0.72, co[:, 2]) * 0.5), 0xc0705e, H.sstep(0.15, 0.4, -H.fbm(co, 50, 2, 3)) * 0.2))
k_ = copy(o)                   # the palms gave it away: they held the can
tone_np(k_, lambda co, no, c: blend(blend(c * np.array(lin(SKIN['kol']))[:3], 0xf58a34, H.sstep(SX + 0.012, SX - 0.006, co[:, 0] + 0.012 * H.fbm(co, 40, 2, 6)) * 0.85),
                                    0xf5a050, (1 - H.sstep(0.0, 0.006, np.abs(co[:, 2] - 0.838 - 0.006 * np.sin(co[:, 1] * 160)))) * 0.7))
P.piece('hand_kol', k_, 210, lambda co, S: {'hand' + S: ramp(0.88 - co.z, 0, 0.03), 'fore' + S: 1 - ramp(0.88 - co.z, 0, 0.03)}, share=0.95, roles='kol', mirror=True, lod=0.25)
P.piece('hand', o, 210, lambda co, S: {'hand' + S: ramp(0.88 - co.z, 0, 0.03), 'fore' + S: 1 - ramp(0.88 - co.z, 0, 0.03)}, share=0.95, tint={'lawyer': 0x4a4456, '*': 0xffffff, 'suit': SKIN['suit'], 'hoodie': SKIN['hoodie']}, roles=['suit', 'lawyer', 'hoodie'], mirror=True, lod=0.25)


# ================================================================== legs and feet
def w_leg(co, S):
    top = ramp(co.z, 0.84, 0.93)
    sh = 1 - ramp(co.z, 0.44, 0.56)
    return {'hips': top, 'leg' + S: (1 - top) * (1 - sh), 'shin' + S: sh}


def legs(name, kinds, hem, r, seed, tris, fn=None, **kw):
    o = remesh(join([T([(0.082, 0.94, 0.0), (0.087, 0.72, 0.004), (0.086, 0.5, 0.006), (0.085, 0.3, 0.0), (0.085, hem, 0.0)], r, 18, 50)]), 0.0052, 2)
    folds(o, 0.009, 13, (0.5, 0.5, 1.3), seed, lambda c: 0.3 + 0.5 * max(0, 1 - abs(c.z - 0.5) / 0.1) + 0.7 * (1 - ramp(c.z, hem, hem + 0.12)))
    pt(o, CLOTH, 0xffffff)
    if fn:
        tone_np(o, fn)
    P.piece(name, o, tris, w_leg, mirror=True, lod=0.32, roles=kinds, **kw)


if need('suit', 'kol'):
    legs('leg', ['suit', 'kol'], 0.17, lambda u: 0.087 - 0.027 * u, 6, 180, tint={'suit': 0x7b8395, 'kol': 0x4c4f70})
if need('hoodie'):
    def plaid(co, no, c):
        a = np.arctan2(co[:, 1], co[:, 0] - 0.085) * 0.075
        out = np.tile(np.array(lin(0xc83a48)), (len(co), 1))
        out = blend(out, 0x34406a, ((np.mod(a + 1, 0.05) < 0.02).astype(float) + (np.mod(co[:, 2], 0.05) < 0.02).astype(float)) * 0.45)
        return blend(out, 0xf2e2b0, ((np.abs(np.mod(a + 1, 0.05) - 0.034) < 0.0022) | (np.abs(np.mod(co[:, 2], 0.05) - 0.034) < 0.0022)).astype(float) * 0.8)
    legs('leg_pj', ['hoodie'], 0.12, lambda u: 0.092 - 0.012 * u, 9, 230, plaid)
if need('lawyer'):
    legs('leg_law', ['lawyer'], 0.11, lambda u: 0.08 - 0.02 * u, 3, 120, tint=0x4e5470)
WF = lambda co, S: {'foot' + S: 1}
SNOW = lambda co, no, c: blend(c, 0xf4f6ff, H.sstep(0.055, 0.02, co[:, 2]) * H.sstep(0.05, 0.35, H.fbm(co, 24, 3, 8)) * 0.8)
if need('suit', 'lawyer'):
    b = [B((0.088, 0.05, 0.075), 0.056, (0.9, 0.72, 1.75), sub=4), C(0.047, 0.06, (0.085, 0.085, -0.02), r2=0.054, bevel=0.012), B((0.086, 0.045, -0.025), 0.054, (0.95, 0.85, 1.05))]
    b = remesh(join(b), 0.004, 3)
    warp(b, lambda c: Vector((c.x, c.y, max(0.014, c.z))))
    pt(b, LEATH, 0xffffff)
    so = remesh(join([put(cyl(0.05, 0.022, bevel=0.005), (0.088, 0.011, 0.11)), put(cyl(0.047, 0.03, bevel=0.005), (0.086, 0.014, -0.03)), BX(0.084, 0.02, 0.12, (0.087, 0.012, 0.045))]), 0.004, 1)
    b = tone_np(sculpt([b, pt(so, PLAS, 0x8a7a76)], 0.0038, 1), SNOW)
    P.piece('oxford', b, 190, WF, tint={'suit': 0x7a5648, 'lawyer': 0x4a4858}, roles=['suit', 'lawyer'], mirror=True, lod=0.3)
if need('suit'):               # odd socks: one for the office, one for December
    for S, s in (('L', 1), ('R', -1)):
        o = remesh(T([(s * 0.085, 0.2, 0.0), (s * 0.085, 0.09, -0.008)], 0.041, 16, 14), 0.0036, 1)
        pt(o, KNIT, 0xd8283c if s > 0 else 0x5a6072)
        if s > 0:
            tone_np(o, lambda co, no, c: blend(c, 0xf8f4ea, (np.mod(co[:, 2] + 0.1, 0.034) < 0.013).astype(float)))
        P.piece('sock' + S, o, 60, 'shin' + S, share=0.8, roles='suit', lod=0.4)
if need('kol'):                # trainers the size of the ego
    b = [pt(remesh(join([B((0.09, 0.085, 0.07), 0.068, (0.95, 0.75, 1.7), sub=4), C(0.058, 0.1, (0.086, 0.13, -0.02), r2=0.066, bevel=0.02), BX(0.05, 0.09, 0.03, (0.088, 0.165, 0.045), (-0.35, 0, 0), 0.01)]), 0.0042, 3), NYLON, 0xfafafa),
         pt(remesh(join([put(cyl(0.074, 0.055, bevel=0.018), (0.091, 0.03, 0.115)), put(cyl(0.07, 0.06, bevel=0.018), (0.088, 0.033, -0.03)), BX(0.135, 0.05, 0.14, (0.09, 0.03, 0.045), bevel=0.016)]), 0.0042, 1), PLAS, CYAN)]
    b = sculpt(b, 0.004, 1)
    tr = bvh(copy(b))
    det = [pt(T([(0.09 - s * 0.03, 0.128 + i * 0.013, 0.098 - i * 0.017), (0.09, 0.138 + i * 0.013, 0.104 - i * 0.017), (0.09 + s * 0.03, 0.14 + i * 0.013, 0.092 - i * 0.017)], 0.0048, 6, 8), CLOTH, PINK) for i in range(3) for s in (1, -1)]
    det += [pt(T([(0.156, 0.075, 0.03), (0.158, 0.1, 0.05), (0.15, 0.085, 0.1)], (0.004, 0.012), 8, 8), PLAS, PINK)]
    P.piece('trainer', b, 260, WF, roles='kol', mirror=True, lod=0.3, details=det)
if need('hoodie'):
    b = [pt(remesh(join([B((0.088, 0.06, 0.07), 0.05, (0.95, 0.72, 1.7), sub=4), T([(0.085, 0.19, -0.005), (0.085, 0.1, -0.01), (0.086, 0.065, 0.0)], 0.047, 14, 12), B((0.128, 0.052, 0.13), 0.015)]), 0.004, 2), KNIT, 0xf6f2e8),
         pt(remesh(join([put(cyl(0.066, 0.034, bevel=0.01), (0.09, 0.017, 0.105)), put(cyl(0.058, 0.034, bevel=0.01), (0.087, 0.017, -0.03)), BX(0.115, 0.032, 0.13, (0.089, 0.017, 0.04), bevel=0.01)]), 0.004, 1), PLAS, 0x4a6ad0),
         pt(T([(0.03, 0.03, 0.085), (0.045, 0.085, 0.082), (0.089, 0.106, 0.08), (0.133, 0.085, 0.082), (0.148, 0.03, 0.085)], (0.0095, 0.036), 10, 18), PLAS, 0x4a6ad0)]
    b = tone_np(sculpt(b, 0.004, 1), lambda co, no, c: blend(c, 0xd8283c, ((np.abs(co[:, 2] - 0.165) < 0.006) | (np.abs(co[:, 2] - 0.145) < 0.004)).astype(float)))
    P.piece('slide', b, 250, WF, roles='hoodie', mirror=True, lod=0.3)

# ================================================================== props
HL = (SX, 0.79, 0)
AT = lambda o: (apply(o), o.data.transform(Matrix.Translation(GV(*HL))), o)[2]
if need('suit'):               # a case with one form in it, in triplicate
    c = [pt(BX(0.12, 0.31, 0.44, (0, -0.25, 0), bevel=0.02), LEATH, 0x9a6238), pt(BX(0.126, 0.018, 0.446, (0, -0.17, 0), bevel=0.004), LEATH, 0x6a4228), pt(T([(0, -0.1, 0.075), (0, -0.01, 0.06), (0, 0.0, 0.0), (0, -0.01, -0.06), (0, -0.1, -0.075)], 0.0135, 8, 16), LEATH, 0x6a4228)]
    c += [pt(BX(0.03, 0.05, 0.045, (0.055, -0.165, z), bevel=0.005), METAL, GOLD) for z in (-0.13, 0.13)]
    c += [pt(BX(0.13, 0.035, 0.035, (0, -0.39, z), bevel=0.008), METAL, GOLD) for z in (-0.205, 0.205)]
    stp = pt(box(0.2, 0.005, 0.075, bevel=0.002), PAPER, CREAM)
    stp = join([stp, pt(text('OVERDUE', 0.038, 0.004, (0, -0.003, 0), bevel=0), PAPER, 0xc01a2a)])
    c.append(put(stp, (0.062, -0.285, 0.0), (0, math.pi / 2, 0.0)))
    P.piece('case', AT(join(c)), 0, 'propL', share=0.85, roles='suit', lod=1,
            low=AT(join([BX(0.124, 0.31, 0.445, (0, -0.25, 0), bevel=0.012, seg=1), T([(0, -0.1, 0.075), (0, 0.0, 0.05), (0, 0.0, -0.05), (0, -0.1, -0.075)], 0.0135, 5, 6)])))
if need('kol'):                # stick along Z, screen back at him: he is the audience
    s_ = [pt(C(0.011, 0.44, (0, 0, 0.2), (math.pi / 2, 0, 0), seg=10), METAL, STEEL), pt(C(0.02, 0.17, (0, 0, 0.0), (math.pi / 2, 0, 0), seg=14, bevel=0.006), PLAS, 0x4c4f70),
          pt(BX(0.115, 0.018, 0.215, (0, 0, 0.56), bevel=0.007), PLAS, PINK), pt(BX(0.05, 0.012, 0.05, (-0.025, -0.012, 0.635), bevel=0.005), PLAS, 0x3a3c50)]
    s_ += [pt(put(cyl(0.0105, 0.012, seg=14, bevel=0.002), (-0.036 + i * 0.022, -0.02, 0.645 - j * 0.02)), METAL, STEEL) for i, j in ((0, 0), (1, 0), (0, 1))]
    s_ += [pt(T([(0, 0, 0.4), (0, 0, 0.44)], 0.014, 8, 3), PLAS, 0x4c4f70)]
    x = apply(text('LIVE', 0.036, 0.003, bevel=0))
    x.data.transform(Matrix.Translation(GV(0.0, -0.0095, 0.53)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    s_.append(pt(x, PLAS, 0xffffff))
    P.piece('stick', AT(join(s_)), 0, 'propL', share=1.0, roles='kol', lod=1,
            low=AT(join([C(0.011, 0.44, (0, 0, 0.2), (math.pi / 2, 0, 0), seg=5, bevel=0), C(0.02, 0.17, (0, 0, 0), (math.pi / 2, 0, 0), seg=7, bevel=0), BX(0.115, 0.018, 0.215, (0, 0, 0.56), bevel=0), BX(0.05, 0.02, 0.05, (-0.025, -0.012, 0.635), bevel=0)])))
    P.glow('ring', AT(R(0.165, 0.0175, (0, -0.004, 0.56), seg=22, ring=5)), 'propL', 0xfff2d8, 1.0, roles='kol')
    P.glow('screen', AT(BX(0.1, 0.004, 0.195, (0, 0.0105, 0.56), bevel=0)), 'propL', 0xa8dcff, 0.7, roles='kol')
if need('lawyer'):             # already filled in; sign where the cross is
    PP = lambda o: put(o, (0.085, 1.12, 0.232), (-0.1, -0.12, 0.1))
    c = [pt(BX(0.29, 0.35, 0.02, (0, 0, -0.02), bevel=0.004), LEATH, 0x8a2a3a)]
    for i in range(7):
        c.append(pt(BX(0.262, 0.325, 0.009, (rng.uniform(-0.008, 0.008), rng.uniform(-0.006, 0.01), -0.006 + i * 0.0095), (0, 0, rng.uniform(-0.05, 0.05)), 0.0015), PAPER, CREAM if i % 2 else 0xe4dcc6))
    c.append(pt(BX(0.262, 0.325, 0.006, (0, 0, 0.063), bevel=0.001), PAPER, 0xfdfaf0))
    c = [PP(o) for o in c]
    for w, y, sz, cc in (('CEASE', 0.1, 0.066, 0xc01a2a), ('& DESIST', 0.042, 0.047, 0xc01a2a)):
        c.append(PP(apply(pt(text(w, sz, 0.004, (0, 0, 0), bevel=0), PAPER, cc)))) if False else None
        x = apply(pt(text(w, sz, 0.004, bevel=0), PAPER, cc))
        x.data.transform(Matrix.Translation(GV(0, y, 0.066)))
        c.append(PP(x))
    for i in range(3):
        c.append(PP(pt(BX(0.2 - 0.03 * i, 0.006, 0.003, (-0.01 * i, -0.01 - i * 0.022, 0.0665), bevel=0), PAPER, 0x6a6e80)))
    x = apply(pt(text('X', 0.05, 0.004, bevel=0), PAPER, 0x2a56c0))
    x.data.transform(Matrix.Translation(GV(-0.07, -0.115, 0.066)))
    c += [PP(x), PP(pt(BX(0.13, 0.005, 0.003, (0.03, -0.128, 0.0665), bevel=0), PAPER, 0x2a56c0))]
    c = [q for q in c if q is not None]
    P.piece('papers', join(c), 0, 'chest', share=1.25, roles='lawyer', lod=1, low=join([PP(BX(0.29, 0.35, 0.02, (0, 0, -0.02), bevel=0)), PP(BX(0.264, 0.327, 0.078, (0, 0, 0.0275), bevel=0))]))
if need('hoodie'):
    LP = lambda o: put(o, (0.238, 1.09, 0.04), (0.2, 0, -0.05))
    c = [LP(pt(BX(0.026, 0.28, 0.39, (0, 0, 0), bevel=0.008), METAL, STEEL)), LP(pt(BX(0.028, 0.004, 0.392, (-0.0, 0, 0), bevel=0), PLAS, 0x4c4f70)) if False else None]
    for w, y, z, sz, cc, bg, a in (('404', 0.08, 0.1, 0.05, 0xffffff, 0xff4f8a, 0.2), ('IT WORKS', -0.09, 0.075, 0.03, 0x34364a, 0xffd04a, -0.15), ('ON MINE', -0.09, -0.1, 0.03, 0x34364a, 0xffd04a, 0.1), ('BUG', 0.085, -0.11, 0.045, 0xffffff, 0x3a7ad0, -0.2)):
        o = join([pt(box(len(w) * sz * 0.62 + 0.02, 0.003, sz * 1.4, bevel=0.001), PAPER, bg), pt(text(w, sz, 0.003, (0, -0.002, 0), bevel=0), PAPER, cc)])
        o = put(o, (0, 0, 0), (0, 0, a))
        c.append(LP(put(o, (0.014, y, z), (0, math.pi / 2, 0))))
    P.piece('laptop', join([q for q in c if q is not None]), 0, 'chest', share=1.0, roles='hoodie', lod=1, low=LP(BX(0.028, 0.28, 0.39, (0, 0, 0), bevel=0)))
    P.glow('logo', LP(C(0.026, 0.006, (0.014, 0.0, 0.0), (0, 0, math.pi / 2), seg=14, bevel=0)), 'chest', 0x3cf08a, 0.8, roles='hoodie')

# ================================================================== out
P.hidden = {'lid', 'mouth'}
if SHAPE is not None:
    if 'face' in A:
        P.look(WANT, '_shape', gap=0.62, views=((-20, 4), (34, 2)), res=1300, dist=0.42, focus=(0, 0, 1.62))
    else:
        P.look(WANT, '_shape', gap=0.9, views=((-20, 6), (150, 8)), res=1200)
else:
    P.build({'visitor_' + k: k for k in KINDS}, samples=8 if DRAFT else 24, occlusion=0.42, views=((-20, 8), (150, 10)), res=1200)
    P.export()
    P.save_atlas()
