"""
Everything that leaves the sleigh: eight gifts, three lumps of coal, one money bag.
  node tools/art.mjs hero_gift  ->  public/models/hero_gift.glb  (nodes gift0..7, coal0..2, bag0)

Low poly on purpose (up to about 1.4k): they are seen for two seconds, falling, from far above. The joke is the
outline, so most of the gifts are wrapped things you can still recognise. No textures: vertex colours, and material
names that src/assets/hero/gift.ts turns into the one shared hero material (one draw call per payload):
  paper, ribbon, foil (gold), cloth, rock, ember.
Centred on the origin, about 0.6 m across. Blender axes: x left, -y front, z up.
"""
import math
import random
import sys

import bpy
import numpy as np
from mathutils import Vector

from kit import *
from hero import *

reset()


def reshape(ob, fn):
    """fn(co, normal) -> new positions."""
    return sculpt(ob, lambda co, no: fn(co, no) - co)


PAPER = lambda: mat('paper', rough=0.4)
RIBBON = lambda: mat('ribbon', rough=0.4)
FOIL = lambda: mat('foil', rough=0.28, metal=1.0)
CLOTH = lambda: mat('cloth', rough=0.95)
ROCK = lambda: mat('rock', rough=0.4)
EMBER = lambda: mat('ember', emit=3.0, color=0xff6a1a)
GOLD = 0xf2b441
INK = 0x23242c


def ribbon_of(c):
    return (FOIL() if c == GOLD else RIBBON()), c


def strap(w, d, h, c, t=0.2, z=0.0, cross=True):
    """Ribbon both ways round a w x d x h box."""
    obs = [box(w + 0.016, d * t, h + 0.016, (0, 0, z), bevel=0, name='rib')]
    if cross:
        obs.append(box(w * t, d + 0.016, h + 0.016, (0, 0, z), bevel=0, name='rib'))
    return [paint(o, *ribbon_of(c)) for o in obs]


def bow(x, y, z, s, c, rot=0.0, tails=True):
    """Two fat loops, a knot and two tails: big enough to read from a hundred metres."""
    out = []
    R = lambda px, py, pz: (x + px * math.cos(rot) - py * math.sin(rot), y + px * math.sin(rot) + py * math.cos(rot), z + pz)
    for k in (-1, 1):
        loop = [R(0, 0, 0.01 * s), R(k * 0.09 * s, -0.03 * s, 0.11 * s), R(k * 0.18 * s, -0.01 * s, 0.155 * s), R(k * 0.245 * s, 0.01 * s, 0.1 * s), R(k * 0.2 * s, 0.03 * s, 0.03 * s), R(k * 0.1 * s, 0.03 * s, 0.01 * s)]
        out.append(tube(loop, 0.04 * s, seg=4, steps=15, closed=True, name='loop'))
        if tails:
            out.append(tube([R(0, 0, 0.02 * s), R(k * 0.08 * s, -0.1 * s, 0.03 * s), R(k * 0.13 * s, -0.2 * s, 0.0)], lambda u: 0.032 * s * (1 - 0.35 * u), seg=4, steps=4, name='tail'))
    out.append(uvball(0.055 * s, R(0, 0, 0.035 * s), u=8, v=5))
    return paint(join(out, 'bow'), *ribbon_of(c))


def tag(lines, x, y, z, w, h, rot, ink=INK, paper=0xfff6e0, size=0.05):
    """A card with something on it. Faces its local -y."""
    c = paint(box(w, 0.008, h, bevel=0, name='tag'), PAPER(), paper)
    obs = [c]
    for s, dz in lines:
        obs.append(paint(text(s, size=size, depth=0.004, loc=(0, -0.006, dz), bevel=0, res=1), PAPER(), ink))
    for o in obs:
        o.location = (o.location.x, o.location.y, o.location.z)
        apply(o)
    t = join(obs, 'tag')
    t.rotation_euler = rot
    t.location = (x, y, z)
    return apply(t)


def dots(w, d, h, c, r=0.032, seed=0, n=7):
    """Flat stickers scattered over the visible sides of a box."""
    rr = random.Random(seed)
    out = []
    for side in range(4):
        L = w if side % 2 == 0 else d
        for k in range(n):
            u, v = rr.uniform(-0.42, 0.42) * L, rr.uniform(-0.4, 0.4) * h
            if abs(u) < 0.14 * L:
                continue
            a = side * math.pi / 2
            off = (d if side % 2 == 0 else w) / 2 + 0.001
            p = (u * math.cos(a) + off * math.sin(a), u * math.sin(a) - off * math.cos(a), v)
            out.append(cyl(r * rr.uniform(0.7, 1.2), 0.004, p, rot=(math.pi / 2, 0, a), seg=7, bevel=0))
    return paint(join(out, 'dots'), PAPER(), c)


def crumple(ob, amp, seed):
    """Wrapped by somebody in a hurry."""
    reshape(ob, lambda co, no: co + no * ((fbm(co, 7, 2, seed) - 0.5) * 2 * amp)[:, None])
    return smooth(ob, 28)


# ------------------------------------------------------------------ gifts
def gift0():
    """The classic. The tag says who it is really for."""
    w, d, h = 0.52, 0.5, 0.4
    b = paint(box(w, d, h, bevel=0.022, seg=1), PAPER(), 0xe0203c)
    return [b, dots(w, d, h, 0xff8a7a, seed=2)] + strap(w, d, h, GOLD) + [
        bow(0, 0, h / 2, 1.15, GOLD), tag([('SORRY', 0)], 0.16, -0.262, 0.1, 0.2, 0.085, (0, -0.25, 0), size=0.058)]


def gift1():
    """A hat box in candy stripes."""
    b = cyl(0.27, 0.3, (0, 0, -0.04), seg=24, bevel=0.0)
    paint(b, PAPER(), 0xf8f4ec)
    out = [b]
    for k in range(12):
        a = k / 12 * math.tau
        if k % 2:
            continue
        p = [(math.cos(a + t) * 0.274, math.sin(a + t) * 0.274, z) for t in (0, 0.26, 0.5236) for z in (-0.188, 0.11)]
        out.append(paint(raw(p, [(0, 2, 3, 1), (2, 4, 5, 3)]), PAPER(), 0xe0203c))
    lid = paint(cyl(0.295, 0.09, (0, 0, 0.145), seg=24, bevel=0.012), PAPER(), 0xe0203c)
    band = paint(cyl(0.301, 0.035, (0, 0, 0.13), seg=24, bevel=0), PAPER(), 0xf8f4ec)
    return out + [lid, band, bow(0, 0, 0.185, 1.15, 0xfff6ee)]


def gift2():
    """It is obviously a bone. Somebody down there has a dog, or a doctor."""
    obs = [tube([(-0.2, 0, 0), (0, 0, 0.012), (0.2, 0, 0)], lambda u: 0.085 + 0.03 * (2 * u - 1) ** 2, seg=10, steps=8)]
    for s in (-1, 1):
        for t in (-1, 1):
            obs.append(uvball(0.115, (s * 0.24, 0, t * 0.085), scale=(1, 0.85, 1), u=12, v=8))
    b = remesh(join(obs, 'bone'), 0.02, 3)
    crumple(decimate(b, 460), 0.008, 3)
    paint(b, PAPER(), 0x1f8a55)
    vpaint(b, lambda co, no: cmix(0x2a9c60, 0x5ad896, sstep(-0.4, 0.7, no[:, 2] + 0.4 * (fbm(co, 9, 2, 4) - 0.5))))
    ring = paint(torus(0.098, 0.022, (0, 0, 0.01), rot=(0, math.pi / 2, 0), seg=14, ring=5), *ribbon_of(GOLD))
    return [b, ring, bow(0, 0, 0.1, 1.0, GOLD, rot=0.0)]


def gift3():
    """An alarm clock taped to it, for effect. The card is not reassuring."""
    w, d, h = 0.5, 0.44, 0.36
    b = paint(box(w, d, h, bevel=0.022, seg=1), PAPER(), 0x35d8ea)
    out = [b] + strap(w, d, h, 0xff3d81)
    out.append(bow(-0.06, 0.05, h / 2, 1.0, 0xff3d81))
    out.append(tag([('NOT', 0.03), ('A BOMB', -0.03)], 0.0, -d / 2 - 0.022, 0.02, 0.23, 0.14, (0, 0.12, 0), size=0.052))
    c = (0.17, -0.09, h / 2 + 0.075)
    out.append(paint(cyl(0.075, 0.05, c, rot=(math.pi / 2, 0, 0), seg=14, bevel=0.0), FOIL(), GOLD))
    out.append(paint(cyl(0.062, 0.054, c, rot=(math.pi / 2, 0, 0), seg=14, bevel=0.0), PAPER(), 0xfff6e0))
    for s in (-1, 1):
        out.append(paint(uvball(0.03, (c[0] + s * 0.048, c[1], c[2] + 0.075), scale=(1, 1, 0.7), u=7, v=4), FOIL(), GOLD))
    out.append(paint(box(0.009, 0.004, 0.045, (c[0], c[1] - 0.029, c[2] + 0.018), bevel=0), PAPER(), INK))
    out.append(paint(box(0.036, 0.004, 0.009, (c[0] + 0.015, c[1] - 0.029, c[2]), bevel=0), PAPER(), INK))
    return out


def gift4():
    """Express delivery: squashed, taped up, with a boot print."""
    w, d, h = 0.52, 0.48, 0.38
    b = densify(box(w, d, h, bevel=0.02, seg=1), 0.12)
    def crush(co, no):
        q = co.copy()
        dent = gauss(np.hypot(co[:, 0] - 0.12, co[:, 1] + 0.1), 0, 0.17) * sstep(0.0, 0.19, co[:, 2])
        q[:, 2] -= 0.13 * dent
        q[:, 0] += 0.05 * co[:, 2] / h + 0.02 * np.sin(co[:, 2] * 22) * np.abs(co[:, 0]) / w
        q[:, 1] += 0.015 * np.sin(co[:, 2] * 25 + 1)
        return q
    rb = [densify(o, 0.12) for o in strap(w, d, h, 0x3df2ff)]
    for o in [b] + rb:
        reshape(o, crush)
    smooth(b, 25)
    paint(b, PAPER(), 0xff4f8f)
    vpaint(b, lambda co, no: cmix(0xff4f8f, 0xc92f68, gauss(np.hypot(co[:, 0] - 0.12, co[:, 1] + 0.1), 0, 0.13) * sstep(0.0, 0.1, co[:, 2])))
    tape = []
    for r, y in ((0.5, -0.02), (-0.35, 0.08)):
        tape.append(box(0.3, 0.05, 0.004, (-0.12, y, h / 2 + 0.012), rot=(0, 0.04, r), bevel=0))
    tape.append(box(0.24, 0.004, 0.05, (0.1, -d / 2 - 0.022, 0.03), rot=(0, 0.6, 0), bevel=0))
    tape = paint(join(tape, 'tape'), PAPER(), 0xd8c9a0)
    sole = [cyl(0.055, 0.006, (0, 0.06, 0), seg=10, bevel=0), cyl(0.04, 0.006, (0, -0.07, 0), seg=10, bevel=0)]
    sole += [box(0.09, 0.016, 0.006, (0, y, 0.002), bevel=0) for y in (-0.01, 0.02)]
    sole = apply(join(sole, 'sole'))
    sole.location = (0.13, -d / 2 - 0.012, -0.06)
    sole.rotation_euler = (math.pi / 2, 0.5, 0)
    apply(sole)
    paint(sole, PAPER(), 0x5a4038)
    return [b] + rb + [tape, sole, bow(-0.08, 0.06, h / 2 - 0.01, 0.95, 0x3df2ff, rot=0.5)]


def gift5():
    """A bottle. Wrapping it changed nothing."""
    p = [(0.001, -0.33), (0.115, -0.33), (0.135, -0.3), (0.14, -0.05), (0.13, 0.02), (0.07, 0.1), (0.048, 0.15), (0.046, 0.2), (0.075, 0.27), (0.1, 0.32), (0.06, 0.29), (0.001, 0.27)]
    b = lathe(p, seg=16)
    crumple(b, 0.006, 8)
    paint(b, PAPER(), 0xf5b82e)
    vpaint(b, lambda co, no: cmix(0xe89a1c, 0xffd45e, sstep(-0.33, 0.2, co[:, 2]) * (0.6 + 0.8 * fbm(co, 9, 2, 3))))
    return [b, paint(torus(0.053, 0.02, (0, 0, 0.175), seg=12, ring=5), *ribbon_of(0xd81e3a)), bow(0, -0.05, 0.165, 1.0, 0xd81e3a),
            tag([('FOR THE', 0.024), ('NERVES', -0.024)], 0.0, -0.147, -0.1, 0.18, 0.11, (0, 0.1, 0), size=0.042)]


def gift6():
    """Three boxes for one person. Must be nice, being them."""
    out = []
    for w, d, h, z, a, c, r in ((0.5, 0.48, 0.24, -0.17, 0.0, 0x2c44b0, GOLD), (0.37, 0.36, 0.2, 0.05, 0.4, 0x5b7bf0, 0xfff6ee), (0.24, 0.23, 0.15, 0.225, -0.25, 0x2c44b0, GOLD)):
        obs = [paint(box(w, d, h, bevel=0.016, seg=1), PAPER(), c)] + strap(w, d, h, r)
        if z < 0:
            obs.append(dots(w, d, h, 0x7f9cff, r=0.022, seed=5, n=6))
        for o in obs:
            o.location.z = z
            o.rotation_euler.z = a
            apply(o)
        out += obs
    return out + [bow(0, 0, 0.3, 1.0, GOLD, rot=-0.25)]


def gift7():
    """Something in here is awake."""
    w, d, h = 0.5, 0.46, 0.4
    b = paint(box(w, d, h, bevel=0.022, seg=1), PAPER(), 0x3fe08a)
    out = [b] + strap(w, d, h, 0xf4f1ea) + [bow(0, 0, h / 2, 1.05, 0xf4f1ea)]
    n = 11
    rr = random.Random(3)
    ed = [(math.cos(i / n * math.tau) * 0.1 * rr.uniform(0.8, 1.25) , math.sin(i / n * math.tau) * 0.07 * rr.uniform(0.75, 1.3)) for i in range(n)]
    for k, c, off in ((1.25, 0xf7fff9, 0.002), (1.0, INK, 0.004)):
        vs = [(0, 0, 0)] + [(x * k, 0, z * k) for x, z in ed]
        f = raw(vs, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)])
        f.location = (-0.12, -d / 2 - 0.008 - off, 0.05)
        out.append(paint(apply(f), PAPER(), c))
    for s in (-1, 1):
        out.append(paint(uvball(0.025, (-0.12 + s * 0.035, -d / 2 - 0.012, 0.055), scale=(1, 0.5, 1), u=8, v=5), PAPER(), 0xfff27a))
        out.append(paint(uvball(0.01, (-0.115 + s * 0.035, -d / 2 - 0.025, 0.055), scale=(1, 0.5, 1.5), u=5, v=4), PAPER(), INK))
    tail = tube([(w / 2 - 0.01, 0.06, -0.08), (w / 2 + 0.07, 0.03, -0.1), (w / 2 + 0.12, 0, -0.02), (w / 2 + 0.09, -0.01, 0.06)], lambda u: 0.028 * (1 - 0.35 * u), seg=6, steps=9)
    out.append(paint(tail, CLOTH(), 0xf08a3c))
    out.append(tag([('FEED ME', 0)], 0.13, -d / 2 - 0.022, -0.11, 0.2, 0.075, (0, 0.15, 0), size=0.044))
    return out


# ------------------------------------------------------------------ coal
def coal(seed, cracks):
    """Chipped facets, bright edges, and still warm inside."""
    o = ball(0.29, sub=3)
    rr = np.random.default_rng(seed)
    N = rr.normal(size=(17, 3))
    N /= np.linalg.norm(N, axis=1)[:, None]
    D = rr.uniform(0.2, 0.275, 17)

    def chip(co, no):
        q = co * np.array([1.1, 1.0, 0.92])
        for n, dd in zip(N, D):
            over = np.maximum(0, q @ n - dd)
            q = q - over[:, None] * n
        return q
    reshape(o, chip)
    decimate(o, 300)
    smooth(o, 18)
    paint(o, ROCK(), 0x343642)
    rng = random.Random(seed)
    lay = o.data.color_attributes['Col'].data
    for p in o.data.polygons:
        k = 0.8 + 0.55 * max(0, p.normal.z) + rng.uniform(-0.12, 0.2)
        c = [v * k for v in lin(0x3a3d4b)]
        for l in p.loop_indices:
            lay[l].color = (*c, 1)
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons([v.co[:] for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])
    out = [o]
    for line in cracks:
        pts = []
        steps = 5
        for (a0, e0), (a1, e1) in zip(line[:-1], line[1:]):
            for i in range(steps):
                t = i / steps
                a, e = a0 + (a1 - a0) * t, e0 + (e1 - e0) * t
                dd = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
                hit = tree.ray_cast(dd * 2, -dd)[0]
                pts.append(tuple(hit - dd * 0.002))
        out.append(paint(tube(pts, lambda u: 0.004 + 0.0125 * math.sin(math.pi * min(1, max(0, u))), seg=4, steps=len(pts) * 2), EMBER(), 0xff6a1a))
    return out


def coal0():
    return coal(4, [[(-0.7, 0.5), (-0.3, 0.2), (0.1, 0.35), (0.5, 0.0)], [(1.6, 0.6), (2.0, 0.1), (2.6, 0.3)], [(3.4, -0.2), (3.9, 0.3), (4.5, 0.1)], [(-0.3, 0.2), (-0.5, -0.3)]])


def coal1():
    """It is not angry. It is just disappointed."""
    eyes = [[(s * 0.55, 0.38), (s * 0.25, 0.27)] for s in (-1, 1)]
    out = coal(11, eyes + [[(-0.42, -0.32), (-0.2, -0.14), (0.2, -0.14), (0.42, -0.32)], [(2.3, 0.5), (2.8, 0.1), (3.5, 0.35), (4.0, 0.0)]])
    for s in (-1, 1):
        out.append(paint(uvball(0.03, (s * 0.095, -0.243, 0.035), scale=(1, 0.6, 1), u=8, v=5), EMBER(), 0xffa040))
    return out


def coal2():
    """Gift-wrapped, technically."""
    out = coal(23, [[(-1.0, 0.4), (-0.6, 0.0), (-0.75, -0.4)], [(0.7, 0.4), (1.1, 0.1), (1.5, 0.3)], [(3.0, 0.3), (3.6, 0.0)]])
    out.append(paint(torus(0.262, 0.024, (0, 0, 0), rot=(0, math.pi / 2, 0), seg=18, ring=4), *ribbon_of(0xd81e3a)))
    out.append(bow(0, 0, 0.25, 1.1, 0xd81e3a))
    return out + [tag([('SEE YOU', 0.024), ('NEXT YEAR', -0.024)], 0.0, -0.285, -0.02, 0.21, 0.11, (0, -0.1, 0), size=0.036)]


# ------------------------------------------------------------------ the bag
def bag0():
    """Burlap, patched, badly tied, more in it than it can hold."""
    prof = [(0.02, -0.3), (0.19, -0.295), (0.275, -0.22), (0.3, -0.09), (0.265, 0.05), (0.17, 0.15), (0.108, 0.19), (0.104, 0.21), (0.155, 0.265), (0.185, 0.3), (0.15, 0.285), (0.02, 0.26)]
    b = lathe(prof, seg=20)
    def lump(co, no):
        a = np.arctan2(co[:, 1], co[:, 0])
        neck = gauss(co[:, 2], 0.2, 0.09)
        k = 1 + 0.07 * np.sin(a * 7 + 1) * neck + (fbm(co, 5, 2, 6) - 0.5) * 0.16 * sstep(0.18, 0.05, co[:, 2])
        return co * np.stack([k, k * 0.95, np.ones_like(k)], 1)
    reshape(b, lump)
    smooth(b, 60)
    paint(b, CLOTH(), 0xc79a5c)
    vpaint(b, lambda co, no: cmix(0x94683a, 0xd6ab6c, sstep(-0.32, 0.12, co[:, 2]) * (0.75 + 0.5 * fbm(co, 8, 2, 2))))
    out = [b, paint(torus(0.112, 0.024, (0, 0, 0.2), seg=14, ring=5), PAPER(), 0xb01f34)]
    out.append(paint(tube([(0.09, -0.07, 0.2), (0.15, -0.14, 0.15), (0.16, -0.19, 0.06)], 0.014, seg=5, steps=6), PAPER(), 0xb01f34))
    rr = random.Random(5)
    for i in range(9):
        a = i / 9 * math.tau
        r = 0.045 if i % 3 == 0 else 0.1
        out.append(paint(cyl(0.062, 0.016, (math.cos(a) * r, math.sin(a) * r, 0.285 + rr.uniform(-0.005, 0.03)), rot=(rr.uniform(-1.1, 1.1), rr.uniform(-1.1, 1.1), 0), seg=10, bevel=0), FOIL(), GOLD))
    for s in (1, -1):
        t = text('$', size=0.3, depth=0.03, loc=(0, 0, 0), bevel=0, res=3)
        apply(t)
        lo = min(v.co.z for v in t.data.vertices)
        hi = max(v.co.z for v in t.data.vertices)
        def drape(co, no, s=s, m=(lo + hi) / 2):
            q = co.copy()
            z = co[:, 2] - m - 0.09
            rad = np.interp(z, [-0.3, -0.22, -0.09, 0.05, 0.15], [0.2, 0.275, 0.3, 0.265, 0.17]) * 0.97
            y = np.sqrt(np.maximum(0.001, rad ** 2 - co[:, 0] ** 2)) + (0.012 - co[:, 1])
            return np.stack([co[:, 0] * s, -y * s, z], 1)
        reshape(t, drape)
        out.append(paint(t, FOIL(), GOLD))
    patch = box(0.1, 0.012, 0.09, (0.215, -0.185, -0.17), rot=(0.15, 0.2, 0.85), bevel=0)
    out.append(paint(patch, CLOTH(), 0x3a6fb0))
    return out


ALL = {f'gift{i}': globals()[f'gift{i}'] for i in range(8)}
ALL.update({f'coal{i}': globals()[f'coal{i}'] for i in range(3)}, bag0=bag0)
nodes = []
for i, (n, fn) in enumerate(ALL.items()):
    o = join([x for x in fn()], n)
    print(f'NOTE {n}: {tri_count(o)} tris')
    ao([o], distance=0.25, strength=0.45, floor=False)
    nodes.append(o)
export('hero_gift', nodes)
for i, o in enumerate(nodes):
    o.location = ((i % 6 - 2.5) * 0.8, (0.5 - i // 6) * 1.1, 0.33)
    o.rotation_euler.z = 0.35
preview('hero_gift', nodes, views=((0, 32), (180, 32)), res=1100, samples=40, dist=0.62)
