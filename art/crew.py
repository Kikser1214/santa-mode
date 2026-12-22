"""Five small portraits for the site: who builds this game. Same light and models as the eras, no island.

  blender -b --factory-startup --python-use-system-env --python art/crew.py -- --size 720 --samples 96 [--who lead]   (PYTHONPATH=art/lib)
  python art/crew.py                          crop, 480x480, public/site/crew-<who>.webp, shots/era/crew.png
"""
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WHO = ('boss', 'lead', 'maker', 'coder', 'tester')

try:
    import bpy  # noqa: F401
except ImportError:
    sys.path.insert(0, os.path.join(ROOT, 'art'))
    import numpy as np
    from PIL import Image
    from era_post import PAGE, colour, over, save
    W = Image.new('RGB', (480 * 5, 480 + 190))
    for i, w in enumerate(WHO):
        im = colour('crew-' + w)
        al = np.asarray(im)[..., 3]
        ys, xs = np.nonzero(al > 12)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        edge = [n for n, v in (('left', x0), ('top', y0), ('right', im.size[0] - x1), ('bottom', im.size[1] - y1)) if v == 0]
        s = round(max(x1 - x0, y1 - y0) * 1.05)
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        sq = Image.new('RGBA', (s, s))
        sq.paste(im.crop((x0, y0, x1, y1)), (s // 2 - (x1 - x0) // 2, s // 2 - (y1 - y0) // 2))
        sq = sq.resize((480, 480), Image.LANCZOS)
        q, kb = save(sq, f'{ROOT}/public/site/crew-{w}.webp', 39, 92)
        print(f'crew {w}: q{q} {kb} KB, crop {s} px' + (' CUT ' + ' '.join(edge) if edge else ''))
        W.paste(over(sq, PAGE), (i * 480, 0))
        W.paste(over(sq.resize((190, 190), Image.LANCZOS), PAGE), (i * 480 + 145, 480))
    W.save(f'{ROOT}/shots/era/crew.png')
    sys.exit()

import erakit
from erakit import *

erakit.CAM_EL = 13.0
A = math.radians(CAM_AZ)
SK, GOLD, RED, WHITE = 0xf2b48c, 0xf5b83a, 0xd8263a, 0xf3f5fb
S = 4.0
NO = dict(s=0.001)
HANDS = {'propL': NO, 'propR': NO}


def begin(who, z=2.1, frame=6.4, x=0.0):
    start('crew-' + who, (math.cos(A) * x, math.sin(A) * x, z), frame)


def stage(ob, loc=(0, 0, 0), tilt=0.0):
    """x right, z up, -y toward us, whatever the camera thinks."""
    bpy.context.view_layer.update()
    ob.matrix_world = Matrix.Rotation(A, 4, 'Z') @ Matrix.Translation(loc) @ Matrix.Rotation(math.radians(tilt), 4, 'Y') @ ob.matrix_world
    return ob


def st(x, y, z):
    return Matrix.Rotation(A, 4, 'Z') @ Vector((x, y, z))


def flame(h, r, seed=0):
    """Three licks, one inside the other."""
    out = []
    for k, (s, c) in enumerate(((1.0, 0xf0400c), (0.72, 0xff8a14), (0.44, 0xffd84a))):
        o = lathe([(0.0, 0), (r * 0.7 * s, h * 0.06 * s), (r * s, h * 0.25 * s), (r * 0.72 * s, h * 0.52 * s), (r * 0.28 * s, h * 0.8 * s), (0.0, h * s)], 24, (0, -r * 0.5 * k, 0), smooth_profile=24)
        warp(o, lambda co: Vector((co.x + 0.24 * r * math.sin(co.z / h * 5 + seed) * co.z / h * 2, co.y, co.z)))
        m = clear(f'fire{k}', 0x000000, 1.0, 1.0, 1.0)
        q = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        q.inputs['Emission Color'].default_value = (*lin(c), 1)
        q.inputs['Specular IOR Level'].default_value = 0
        o.data.materials.clear()
        o.data.materials.append(m)
        out.append(o)
    return join(out, 'flame')


def boss():
    begin('boss', 0, 7.4)
    b = [ball(0.62, (0, 0, -0.05), (1.0, 0.62, 0.92)), ball(0.5, (0.45, 0, -0.02), (1.1, 0.68, 0.86)), cyl(0.4, 1.3, (0.95, 0, 0), (0, math.pi / 2, 0), bevel=0.05)]
    b += [ball(0.42, (-0.28, 0.02, 0.2), (0.9, 0.66, 0.7))]
    b += [tube([(-0.3, 0.0, 0.28), (-0.95, -0.02, 0.33), (-1.5, -0.02, 0.34), (-2.05, -0.02, 0.33)], lambda u: 0.235 - 0.05 * u + 0.012 * math.cos(u * 12.6), 18, 40), ball(0.187, (-2.05, -0.02, 0.33))]
    for i, (z, L, r) in enumerate(((-0.03, 1.0, 0.195), (-0.34, 0.95, 0.185), (-0.61, 0.8, 0.165))):
        b.append(tube([(-0.2, 0.05, z), (-0.35 - 0.42 * L, 0.0, z), (-0.42 - 0.46 * L, -0.27, z), (-0.2 - 0.40 * L, -0.5, z - 0.01), (0.0 - 0.1 * L, -0.5, z - 0.02)], r, 18, 40))
        b.append(ball(r, (-0.1 * L, -0.5, z - 0.02)))
    b += [tube([(0.35, -0.25, 0.2), (0.05, -0.38, 0.52), (-0.32, -0.36, 0.72), (-0.72, -0.26, 0.74)], lambda u: 0.225 - 0.05 * u, 18, 30), ball(0.172, (-0.72, -0.26, 0.74)), ball(0.34, (0.3, -0.2, 0.12), (1.1, 0.8, 0.9))]
    h = remesh(join(b, 'hand'), 0.03, 5)
    smooth(h, 180)
    P(h, SK)
    shade(h, lambda co, no, col: tuple(c * (1 - 0.0 * i) for i, c in enumerate(mixc_(SK, 0xe8866a, max(0, min(1, 0.55 * max(0, 1 - (co - Vector((-2.15, 0, 0.33))).length / 0.5) + 0.35 * max(0, 1 - abs(co.x + 0.75) / 0.3) * (co.z < 0.1)))))))
    parts = [h, P(ball(0.12, (-2.1, -0.15, 0.39), (1.25, 0.45, 0.8)), 0xffd9c4), P(ball(0.11, (-0.76, -0.40, 0.80), (1.2, 0.45, 0.8)), 0xffd9c4)]
    rng = random.Random(2)
    fur = [torus(0.62, 0.27, (1.35, 0, 0), (0, math.pi / 2, 0), 48, 16)]
    for i in range(130):
        a, t = rng.random() * math.tau, rng.random() * math.tau
        rr = 0.62 + math.cos(t) * 0.27
        fur.append(ball(rng.uniform(0.1, 0.17), (1.35 + math.sin(t) * 0.28, math.cos(a) * rr, math.sin(a) * rr), sub=2))
    f = remesh(join(fur, 'cuff'), 0.035, 3)
    smooth(f, 180)
    parts.append(P(f, 0xf8f4ee, 'snow'))
    sl = lathe([(0.0, 1.3), (0.66, 1.3), (0.8, 1.6), (0.84, 1.9), (0.95, 2.25), (0.94, 2.5), (1.02, 2.8), (0.98, 3.02), (0.84, 3.12), (0.0, 3.12)], 64, smooth_profile=50)
    densify(sl, 0.12)
    warp(sl, lambda co: co * (1 + 0.035 * noise.noise(co * 2.2)) if co.z > 1.5 else co)
    sl.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Y'))
    parts.append(P(sl, RED, 'felt'))
    parts += [P(ball(0.11, (1.85 + 0.38 * i, -0.86 - 0.055 * i, 0.1), (1, 0.5, 1)), GOLD, 'gold') for i in range(3)]
    stage(join(parts, 'order'), (-0.55, 0, -0.35), -33)


def mixc_(a, b, k):
    a, b = lin(a), lin(b)
    return tuple(a[i] + (b[i] - a[i]) * k for i in range(3))


def lead():
    begin('lead', 2.4, 6.6)
    a = elf('crafter', {**HANDS, 'armL': (-0.95, 0, -0.25), 'foreL': (-1.0, 0, 0.1), 'armR': (-0.5, 0, -1.5), 'foreR': (-0.4, 0, -1.15), 'head': dict(r=(0, 0.12, 0.05), s=1.22), 'mouth': dict(s=1.1), 'legL': (0, 0, 0.08), 'legR': (0, 0, -0.08)}, yaw=CAM_AZ + 8, scale=S, seed=2, skin=0xf0b088, hair=0x8a4a22, hat=0xd8263a, accent=0xf2b441, opts=[])
    hs = [P(tube([(math.sin(t) * 0.185, 0.03, math.cos(t) * 0.2) for t in [math.radians(q) for q in range(-88, 89, 11)]], 0.02, 10, 40), 0x3a3d52)]
    for sx in (-1, 1):
        hs += [P(cyl(0.075, 0.06, (sx * 0.185, 0.0, 0), (0, math.pi / 2, 0), seg=28, bevel=0.02), 0x3a6ad8), P(cyl(0.05, 0.075, (sx * 0.19, 0.0, 0), (0, math.pi / 2, 0), seg=28, bevel=0.01), 0xffd34d)]
    hs += [P(tube([(-0.19, -0.03, -0.04), (-0.18, -0.12, -0.1), (-0.09, -0.21, -0.12)], 0.011, 8, 20), 0x3a3d52), P(ball(0.028, (-0.08, -0.215, -0.12), (1.4, 1, 1), sub=3), 0x23242c)]
    wear(a, 'head', join(hs, 'headset'), (0, 0, 0.17))
    h = a.at('handL')
    cb = [P(box(1.0, 0.09, 1.3, bevel=0.04), 0xb0703c, 'plank'), P(box(0.86, 0.04, 1.08, (0, -0.06, -0.04), bevel=0.01), 0xffffff), P(box(0.42, 0.12, 0.16, (0, -0.07, 0.6), bevel=0.04), 0xc8d0dc, 'metal')]
    for i in range(4):
        z = 0.32 - 0.23 * i
        cb += [P(box(0.13, 0.03, 0.13, (-0.29, -0.09, z), bevel=0.01), 0x2f9a5c if i < 3 else 0xd8263a), P(box(0.44, 0.03, 0.06, (0.08, -0.09, z), bevel=0.01), 0x6a7088)]
    c = join(cb, 'clipboard')
    c.matrix_world = Matrix.Translation(h + st(0.42, -0.30, 0.12)) @ Matrix.Rotation(A, 4, 'Z') @ Matrix.Rotation(math.radians(-16), 4, 'X') @ Matrix.Rotation(math.radians(9), 4, 'Y')
    h = a.at('handR')
    pe = [P(cyl(0.055, 0.8, seg=6, bevel=0.01), 0xffc42e), P(cyl(0.056, 0.14, (0, 0, 0.46), seg=6, r2=0.012, bevel=0), 0xf3d6a8), P(cyl(0.058, 0.1, (0, 0, -0.42), seg=12), 0xff7a9a)]
    place(join(pe, 'pencil'), tuple(h + st(-0.03, -0.12, 0.18)), 0, 1.15, (0, -24, CAM_AZ))


def maker():
    begin('maker', 2.3, 6.6)
    a = elf('crafter', {**HANDS, 'armR': (-1.55, 0, -0.25), 'foreR': (-0.45, 0, 0.1), 'armL': (-0.45, 0, 0.75), 'foreL': (-1.25, 0, 0.1), 'head': dict(r=(0.1, -0.30, -0.12), s=1.15), 'chest': (0.08, -0.1, 0), 'mouth': dict(s=0.8), 'tongue': dict(s=1)}, tuple(st(0.95, 0.2, 0)), CAM_AZ - 14, S, seed=1, skin=0xb87850, hair=0xe4ded2, hat=0x2f9a5c, accent=0xff4d8c, opts=[])
    # the stand and a very small house
    tb = [P(cyl(1.0, 0.16, (0, 0, 1.05), seg=48, bevel=0.05), 0xc98850, 'plank'), P(cyl(0.12, 0.9, (0, 0, 0.55), seg=20), 0x8d97ab, 'metal'), P(cyl(0.55, 0.14, (0, 0, 0.07), seg=40, bevel=0.05), 0x8d97ab, 'metal'), P(cyl(0.9, 0.1, (0, 0, 1.17), seg=48, bevel=0.04), WHITE, 'snow')]
    stage(join(tb, 'stand'), (-1.05, -0.75, 0))
    c = use('city_cottages', 'cottage_a', tuple(st(-0.98, -0.75, 1.2)), CAM_AZ + 28, 0.185)
    h = a.at('handR')
    tip = h + st(-0.72, -0.3, -0.12)
    d = (tip - h).normalized()
    P(tube([tuple(h - d * 0.55), tuple(h), tuple(tip - d * 0.28)], 0.045, 10, 8), 0xe8b46a)
    P(tube([tuple(tip - d * 0.36), tuple(tip - d * 0.2)], 0.065, 12, 4), 0xc8d0dc, 'metal')
    P(tube([tuple(tip - d * 0.22), tuple(tip - d * 0.08), tuple(tip + d * 0.04)], lambda u: 0.085 * (1 - u) + 0.015, 12, 10), 0xff3f6a)
    h = a.at('handL')
    pl = [P(ball(0.55, (0, 0, 0), (1.15, 0.1, 0.85), sub=4), 0xd8a060)]
    for i, col in enumerate((0xff3f6a, 0xffc42e, 0x3aa84a, 0x3a6ad8, 0xf3f5fb)):
        t = math.radians(150 - i * 40)
        pl.append(P(ball(0.13, (math.cos(t) * 0.4, -0.06, math.sin(t) * 0.27), (1, 0.45, 0.85), sub=3), col))
    o = join(pl, 'palette')
    o.matrix_world = Matrix.Translation(h + st(0.15, -0.18, 0.12)) @ Matrix.Rotation(A, 4, 'Z') @ Matrix.Rotation(math.radians(-30), 4, 'X') @ Matrix.Rotation(math.radians(-8), 4, 'Y')
    for i, (x, z, c_) in enumerate(((0.10, 0.5, 0xff3f6a), (0.02, 0.44, 0xffc42e))):    # paint on himself, of course
        wear(a, 'chest', P(ball(0.028, sub=2), c_), (-0.05 + 0.1 * i, -0.13, 0.12 - 0.06 * i))


def coder():
    begin('coder', 2.2)
    a = elf('quant', {**HANDS, 'armL': (-0.75, 0, -0.1), 'foreL': (-1.35, 0, -0.1), 'armR': (-1.15, 0, 0.1), 'foreR': (-0.35, 0, 0.1), 'head': dict(r=(0.12, -0.2, 0.2), s=1.12), 'chest': (0.16, 0, 0), 'mouth': dict(s=0.8), 'browL': (0, 0, -0.35), 'browR': (0, 0, 0.35)}, tuple(st(0.85, 0.75, 0.35)), CAM_AZ - 6, S, seed=4, skin=0xf0b088, hair=0xc8702a, hat=0x3a6ad8, accent=0x1fb0b6, opts=[])
    dk = [P(box(4.6, 1.9, 0.22, (0, 0, 1.28), bevel=0.06), 0xc07c48, 'plank'), P(box(4.3, 0.16, 1.1, (0, -0.72, 0.62), bevel=0.05), 0xa8683c, 'plank')]
    dk += [P(box(0.24, 1.6, 1.2, (sx * 2.05, 0, 0.6), bevel=0.05), 0x8d5a38, 'plank') for sx in (-1, 1)]
    stage(join(dk, 'desk'), (0, -0.65, 0))
    # the machine: older than the elf, and it is the one doing the work
    cs = [P(box(1.95, 1.5, 1.6, (0, 0, 0.95), bevel=0.14, seg=3), 0xe8dcc0), P(box(1.4, 0.9, 1.1, (0, 0.95, 0.95), bevel=0.2, seg=3), 0xd8caa8), P(box(1.66, 0.12, 1.22, (0, -0.74, 1.05), bevel=0.08), 0xc8b890), P(box(1.42, 0.14, 1.0, (0, -0.76, 1.06), bevel=0.07), 0x1c4a3c, 'glow1')]
    rng = random.Random(5)
    for i in range(6):
        x = -0.58 + 0.1 * (i in (1, 2, 4))
        for k in range(rng.choice((2, 3))):
            w = rng.uniform(0.14, 0.36)
            if x + w > 0.6:
                break
            cs.append(P(box(w, 0.04, 0.07, (x + w / 2, -0.84, 1.44 - i * 0.15), bevel=0.01), rng.choice((0x7affa0, 0x7affa0, 0xffd86a, 0xff8ab0, 0x8adfff)), 'glow1'))
            x += w + 0.07
    cs += [P(ball(0.05, (0.78, -0.77, 0.3), sub=2), 0xff4a3a, 'glow3'), P(box(0.6, 0.05, 0.08, (-0.35, -0.76, 0.3), bevel=0.01), 0x8a7d60), P(box(1.7, 1.2, 0.2, (0, 0, 0.1), bevel=0.05), 0xc8b890)]
    o = join(cs, 'computer')
    place(o, tuple(st(-1.15, -0.45, 1.38)), 0, 1.0, (0, 0, CAM_AZ + 26))
    lamp(tuple(st(-0.2, -0.9, 2.6)), 0x8affb0, 24, 0.5)
    kb = [P(box(1.25, 0.46, 0.12, bevel=0.04), 0xe8dcc0)] + [P(box(0.1, 0.1, 0.07, (-0.5 + 0.125 * i, 0.13 - 0.13 * j, 0.08), bevel=0.02), 0xffffff if (i + j) % 5 else 0xff8a4a) for i in range(9) for j in range(3)]
    place(join(kb, 'keyboard'), tuple(st(0.72, -1.0, 1.47)), 0, 1.0, (8, 0, CAM_AZ + 4))
    h = a.at('handL')
    mg = [P(lathe([(0.0, 0), (0.24, 0), (0.27, 0.05), (0.27, 0.55), (0.23, 0.55), (0.22, 0.46), (0.0, 0.46)], 32), RED), P(torus(0.16, 0.05, (0.3, 0, 0.28), (math.pi / 2, 0, 0), 24, 10), RED), P(cyl(0.22, 0.02, (0, 0, 0.47), seg=28), 0x5a3524), P(ball(0.11, (0, -0.255, 0.28), (1, 0.25, 1)), WHITE)]
    place(join(mg, 'mug'), tuple(h + st(0.05, -0.28, -0.1)), 0, 1.15, (0, 4, CAM_AZ))
    for i in range(3):                          # the mugs before this one
        place(P(join([lathe([(0.0, 0), (0.2, 0), (0.22, 0.4), (0.18, 0.4), (0.17, 0.05), (0, 0.05)], 24), torus(0.12, 0.04, (0.23, 0, 0.2), (math.pi / 2, 0, 0), 20, 8)]), (0xf2b441, 0x3a9ad8, 0xffffff)[i]), tuple(st(1.95 - 0.05 * i, -0.9, 1.39 + 0.36 * i)), 0, 1, (0, 0, CAM_AZ + 60 * i))
    bg = [P(tube([(sx * 0.07 - 0.035, 0, 0), (sx * 0.07, -0.004, -0.016), (sx * 0.07 + 0.035, 0, 0)], 0.008, 8, 10), 0x8a5a78) for sx in (-1, 1)]
    wear(a, 'head', join(bg, 'bags'), (0, -0.155, 0.135))


def tester():
    begin('tester', 2.4, 6.6)
    a = elf('crafter', {**HANDS, 'armL': (-0.75, 0, -0.12), 'foreL': (-0.95, 0, -0.5), 'armR': (-0.75, 0, 0.12), 'foreR': (-0.95, 0, 0.5), 'head': dict(r=(0.02, 0.1, -0.06), s=1.22), 'mouth': dict(s=1.25), 'hat1': NO, 'hat2': NO, 'legL': (0, 0, 0.12), 'legR': (0, 0, -0.12)}, yaw=CAM_AZ + 4, scale=S, seed=3, skin=0xf0b088, hair=0x5a3a26, accent=0xf2b441, opts=[])
    hm = ball(0.25, sub=6)
    bm = bmesh.new()
    bm.from_mesh(hm.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < 0.045 and v.co.y < 0.03 or v.co.z < -0.10], context='VERTS')
    bm.to_mesh(hm.data)
    bm.free()
    m = hm.modifiers.new('t', 'SOLIDIFY')
    m.thickness = 0.022
    bake_mods(hm)
    smooth(hm, 40)
    P(hm, 0xffc42e)
    shade(hm, lambda co, no, col: lin(0xe02a3c) if abs(co.x) < 0.055 else lin(WHITE) if abs(co.x) < 0.075 else col)
    hp = [hm, P(tube([(-0.225, 0.02, 0.045), (-0.17, -0.155, 0.045), (0, -0.236, 0.045), (0.17, -0.155, 0.045), (0.225, 0.02, 0.045)], 0.018, 10, 40), 0x3a3d52)]
    hp += [P(tube([(sx * 0.215, 0.0, 0.0), (sx * 0.17, -0.09, -0.12), (0, -0.12, -0.185)], 0.012, 8, 20), 0x3a3d52) for sx in (-1, 1)]
    hp += [P(box(0.085, 0.012, 0.026, (0.11, -0.187, 0.115), (0, 0, 0.53), bevel=0.004), 0xf6d9b8), P(box(0.026, 0.012, 0.085, (0.11, -0.19, 0.115), (0, 0, 0.53), bevel=0.004), 0xf6d9b8)]
    wear(a, 'head', join(hp, 'helmet'), (0, 0.0, 0.2))
    h = (a.at('handL') + a.at('handR')) / 2
    gp = [P(remesh(join([box(0.95, 0.24, 0.44, bevel=0.1), ball(0.27, (-0.48, 0, -0.1), (0.9, 0.62, 1.15)), ball(0.27, (0.48, 0, -0.1), (0.9, 0.62, 1.15))]), 0.03, 6), 0x3a6ad8)]
    gp += [P(box(0.24, 0.06, 0.08, (-0.36, -0.15, 0.04), bevel=0.02), WHITE), P(box(0.08, 0.06, 0.24, (-0.36, -0.15, 0.04), bevel=0.02), WHITE)]
    gp += [P(ball(0.058, (0.36 + dx, -0.15, 0.04 + dz), (1, 0.6, 1), sub=3), c) for dx, dz, c in ((0.1, 0, 0xff4a5a), (-0.1, 0, 0x5adf7a), (0, 0.1, 0xffd34d), (0, -0.1, 0xff8ae0))]
    gp += [P(tube([(0, 0, 0.2), (0.05, 0.1, 0.5), (0.3, 0.1, 0.5), (0.62, 0.2, 0.1), (0.66, 0.2, -0.5), (0.95, 0.2, -0.95), (1.2, 0.2, -0.9)], 0.03, 8, 40), 0x3a3d52)]
    o = join(gp, 'gamepad')
    o.matrix_world = Matrix.Translation(h + st(0, -0.24, 0.06)) @ Matrix.Rotation(A, 4, 'Z') @ Matrix.Rotation(math.radians(-24), 4, 'X') @ Matrix.Rotation(math.radians(7), 4, 'Y') @ Matrix.Scale(1.15, 4)
    top = a.at('head', (0, 0.03, 0.42))
    for dx, dz, k, r in ((0.02, -0.05, 1.15, 0.40), (-0.46, -0.24, 0.8, 0.27), (0.5, -0.28, 0.9, 0.29)):
        f = flame(k, r, dx * 7)
        f.matrix_world = Matrix.Translation(top + st(dx, 0, dz)) @ Matrix.Rotation(A, 4, 'Z') @ Matrix.Rotation(dx * 0.7, 4, 'Y')
    f = flame(0.6, 0.18, 3)
    e_ = a.at('armL')
    f.matrix_world = Matrix.Translation(e_ + st(0.12, 0, 0.1)) @ Matrix.Rotation(A, 4, 'Z') @ Matrix.Rotation(0.25, 4, 'Y')
    lamp(tuple(top + st(0, -0.9, 0.7)), 0xff9a3a, 60, 0.4)


who = _argv[_argv.index('--who') + 1].split(',') if '--who' in (_argv := erakit._argv) else WHO
for w in who:
    globals()[w]()
    finish(lines=False)
