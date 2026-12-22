"""Conifers with drooping boughs and real clumps of snow. Nodes: pine_a (tall), pine_b (fat), pine_c (young)."""
import math
import random

from kit import *

reset()


def bough(L, w, droop, seed):
    """One flat, drooping branch: a leaf-shaped fan with a ragged edge."""
    rng = random.Random(seed)
    n = 7
    vs, fs = [], []
    for i in range(n + 1):
        u = i / n
        half = w * math.sin(math.pi * min(1, u * 0.86 + 0.1)) ** 0.7 * (1 - u * 0.35)
        z = -droop * u * u * L + 0.05 * L * math.sin(u * 3.1)
        jag = (0.82 if i % 2 else 1.12) * rng.uniform(0.92, 1.08)
        vs += [(-half * jag, -u * L, z - half * 0.42), (0, -u * L, z), (half * jag, -u * L, z - half * 0.42)]
    for i in range(n):
        a = i * 3
        fs += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
    return raw(vs, fs, 'bough', angle=180)


def pine(name, h, r, tiers, seed, tris):
    rng = random.Random(seed)
    greens = (0x1f5a41, 0x1a4d3b, 0x276a4a, 0x2f7450)
    parts = []
    for t in range(tiers):
        k = t / (tiers - 1)
        z = h * (0.16 + 0.76 * k)
        L = r * (1 - k) ** 0.85 + 0.22
        n = max(5, round(11 - 5 * k))
        for i in range(n):
            a = (i + 0.5 * (t % 2) + rng.uniform(-0.12, 0.12)) / n * math.tau
            b = bough(L * rng.uniform(0.9, 1.1), L * 0.34 + 0.08, 0.34 + 0.2 * (1 - k), seed * 100 + t * 20 + i)
            b.location = (0, 0, z)
            b.rotation_euler = (rng.uniform(-0.05, 0.1) + 0.25 * k, 0, a)
            parts.append(paint(b, tile('plain'), rng.choice(greens), top=0x3f8f60, bottom=0x123a2c))
    top = cyl(0.1, h * 0.16, (0, 0, h * 0.95), r2=0.0, seg=7, bevel=0)
    parts.append(paint(top, tile('plain'), 0x2f7450))
    leaves = join(parts, 'leaves')
    trunk = paint(uv_box(cyl(r * 0.13, h * 0.5, (0, 0, h * 0.25), r2=r * 0.05, seg=9, bevel=0), 1), tile('bark'), 0x5a4030)
    cap = snow(leaves, thick=0.16, voxel=0.12, slope=0.35, relax=4, tris=tris, lump=0.05, seed=seed, clear=0.55)
    ao([leaves, trunk, cap], distance=1.6, strength=0.9)
    return join([leaves, trunk, cap], name)


a = pine('pine_a', 8.5, 2.5, 9, 1, 1100)
b = pine('pine_b', 6.2, 2.6, 7, 2, 900)
c = pine('pine_c', 3.4, 1.35, 5, 3, 420)
b.location.x, c.location.x = 6, 10
preview('pine', [a, b, c], views=((-20, 10), (30, 45)))
for o in (a, b, c):
    o.location = (0, 0, 0)
export('pine', [a, b, c])
