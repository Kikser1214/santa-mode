"""
The shared tileable surfaces: public/tex/<tile>_c.webp (detail colour, multiplies the vertex tint),
_n.webp (normal) and _r.webp (roughness in G). All periodic, all made here from noise and maths.
"""
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'lib'))
from kit import ROOT  # noqa: E402

N = 512
DIR = os.path.join(ROOT, 'public', 'tex')
os.makedirs(DIR, exist_ok=True)
Y, X = np.mgrid[0:N, 0:N] / N


def fbm(seed, power=1.8, lo=1, hi=200, sx=1.0, sy=1.0):
    """Periodic noise by shaping random phases. sx / sy stretch it. Returns 0..1, mean 0.5."""
    r = np.random.default_rng(seed)
    fy, fx = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N, indexing='ij')
    f = np.sqrt((fx * sx) ** 2 + (fy * sy) ** 2)
    amp = np.where((f >= lo) & (f <= hi), np.maximum(f, 1e-6) ** -power, 0)
    n = np.real(np.fft.ifft2(np.fft.fft2(r.standard_normal((N, N))) * amp))
    n = (n - n.mean()) / (n.std() + 1e-9)
    return np.clip(0.5 + n * 0.18, 0, 1)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rand(ix, iy, seed=0):
    return np.modf(np.abs(np.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453))[0]


def normal(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength * N / 512
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength * N / 512
    n = np.stack([-dx, -dy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5


def save(name, a, srgb=False):
    if a.ndim == 2:
        a = np.repeat(a[..., None], 3, -1)
    im = bpy.data.images.new(name, N, N, alpha=False)
    im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    px = np.ones((N, N, 4), np.float32)
    px[..., :3] = np.clip(a, 0, 1)
    im.pixels.foreach_set(px.ravel())
    im.filepath_raw = os.path.join(DIR, name + '.webp')
    im.file_format = 'WEBP'
    im.save()


def tile(name, col, h, rough, strength):
    """col: greyscale or rgb detail around 0.8..1 (it multiplies the tint)."""
    save(name + '_c', col, True)
    save(name + '_n', normal(h, strength))
    save(name + '_r', np.stack([np.ones_like(h), np.broadcast_to(rough, h.shape), np.zeros_like(h)], -1))
    print('TEX', name)


grain = fbm(1, 1.2, 8)
soft = fbm(2, 2.2, 2, 40)

# ---- brick: 8 rows, 4 long per row (2 m tile: bricks 0.5 x 0.25, chunky on purpose)
rows, cols = 8, 4
v = Y * rows
row = np.floor(v)
u = X * cols + (row % 2) * 0.5
cx, cy = np.floor(u) % cols, row
fx, fy = u - np.floor(u), v - row
edge = np.minimum(np.minimum(fx, 1 - fx) * 2.0, np.minimum(fy, 1 - fy)) + (grain - 0.5) * 0.05
b = ss(0.05, 0.15, edge)
tone = 0.74 + 0.3 * rand(cx, cy, 1)
col = b * tone * (0.9 + 0.2 * soft) + (1 - b) * 0.62
tile('brick', np.stack([col, col * (0.97 + 0.03 * b), col * (0.95 + 0.05 * b)], -1), b * (0.8 + 0.2 * rand(cx, cy, 5)) + grain * 0.12, 0.92 - 0.1 * b, 5)

# ---- plank: 8 boards running along U, long grain, nails at the joints
rows = 8
v = Y * rows
row = np.floor(v)
fy = v - row
off = rand(row, 0, 3)
u = np.modf(X + off)[0]
g = fbm(5, 1.1, 4, 250, 0.18, 1.0)
wav = np.sin((fy + (fbm(6, 2, 2, 30, 0.3, 1) - 0.5) * 1.6) * 26 + row * 9) * 0.5 + 0.5
gap = ss(0.0, 0.06, np.minimum(fy, 1 - fy)) * ss(0.0, 0.006, np.minimum(u, 1 - u))
nail = np.minimum(np.hypot((u - 0.02) * 8, fy - 0.25), np.hypot((u - 0.02) * 8, fy - 0.75))
nl = ss(0.05, 0.03, nail)
col = (0.7 + 0.24 * rand(row, 1, 7)) * (0.82 + 0.26 * g) * (0.9 + 0.12 * wav) * (0.35 + 0.65 * gap) * (1 - 0.5 * nl)
tile('plank', np.stack([col, col * 0.985, col * 0.96], -1), gap * 0.8 + g * 0.35 + wav * 0.08 + nl * 0.2, 0.78 + 0.15 * (1 - g), 3.4)

# ---- shingle: 8 rows of round-nosed shingles, each row overlapping the one below
rows, cols = 8, 8
h = np.zeros((N, N))
c = np.full((N, N), 0.35)
for k in range(2):
    v = Y * rows + k
    row = np.floor(v) % rows
    fy = v - np.floor(v)
    u = X * cols + (np.floor(v) % 2) * 0.5
    fx = u - np.floor(u)
    ix = np.floor(u) % cols
    nose = 0.16 * (1 - np.sqrt(np.clip(1 - ((fx - 0.5) * 2) ** 2, 0, 1)))
    d = np.minimum(np.minimum(fx, 1 - fx) * 1.4, fy - nose)
    m = ss(0.0, 0.05, d)
    if k == 0:
        h = m * (1 - fy * 0.62) * 0.9
        c = np.where(m > 0, 0.3 + m * (0.42 + 0.3 * rand(ix, row, 2)), c)
        c *= 1 - 0.35 * ss(0.75, 1.0, fy)
c = c * (0.86 + 0.28 * fbm(8, 1.3, 6, 200, 1, 0.35))
tile('shingle', c + 0.05, h + grain * 0.06, 0.82, 6)

# ---- plaster: trowelled, with hairline cracks
t = fbm(11, 1.7, 3)
cr = np.abs(fbm(12, 1.9, 2, 60) - 0.5)
crack = ss(0.006, 0.0, cr) * ss(0.55, 0.7, fbm(13, 2.2, 1, 12))
tile('plaster', 0.86 + 0.13 * t - 0.25 * crack, t * 0.5 + grain * 0.12 - crack * 0.3, 0.9, 2.2)

# ---- stone: irregular cobbles (periodic Voronoi)
r = np.random.default_rng(4)
k = 7
pts = [((i + 0.18 + 0.64 * r.random()) / k, (j + 0.18 + 0.64 * r.random()) / k, r.random()) for i in range(k) for j in range(k)]
d1 = np.full((N, N), 9.0)
d2 = np.full((N, N), 9.0)
idv = np.zeros((N, N))
for px, py, q in pts:
    dx = np.abs(X - px)
    dy = np.abs(Y - py)
    d = np.hypot(np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy))
    near = d < d1
    d2 = np.where(near, d1, np.minimum(d2, d))
    idv = np.where(near, q, idv)
    d1 = np.where(near, d, d1)
e = (d2 - d1) * k
b = ss(0.06, 0.3, e + (grain - 0.5) * 0.1)
tile('stone', (0.5 + 0.5 * b) * (0.76 + 0.24 * idv) * (0.88 + 0.2 * soft), b ** 0.6 * 0.9 + grain * 0.12 + soft * 0.15, 0.86, 6)

# ---- knit: stocking stitch, 20 columns
n = 20
u = X * n
fx = u - np.floor(u)
side = np.abs(fx - 0.5) * 2
v = Y * n * 1.25 + side * 0.75
fv = v - np.floor(v)
lobe = np.sqrt(np.clip(1 - ((fv - 0.5) * 2) ** 2, 0, 1)) * np.sqrt(np.clip(1 - ((side - 0.52) * 1.9) ** 2, 0, 1))
fib = fbm(21, 0.8, 30, 256)
tile('knit', 0.55 + 0.42 * lobe + 0.08 * (fib - 0.5), lobe * 0.9 + fib * 0.15, 0.98, 4.5)

# ---- felt: short tangled fibres
a = fbm(31, 0.7, 20, 256, 1, 0.25) + fbm(32, 0.7, 20, 256, 0.25, 1)
a = (a - a.min()) / (a.max() - a.min())
tile('felt', 0.82 + 0.2 * a - 0.05 * (1 - soft), a * 0.6 + soft * 0.25, 0.96, 2.2)

# ---- leather: pebbled, worn
r = np.random.default_rng(9)
k = 26
d1 = np.full((N, N), 9.0)
d2 = np.full((N, N), 9.0)
gx, gy = np.floor(X * k), np.floor(Y * k)
for ox in (-1, 0, 1):
    for oy in (-1, 0, 1):
        cx, cy = (gx + ox) % k, (gy + oy) % k
        px, py = gx + ox + rand(cx, cy, 1), gy + oy + rand(cx, cy, 2)
        d = np.hypot(X * k - px, Y * k - py)
        d2 = np.where(d < d1, d1, np.minimum(d2, d))
        d1 = np.minimum(d1, d)
b = ss(0.0, 0.35, d2 - d1)
tile('leather', 0.72 + 0.2 * b + 0.12 * soft, b * 0.6 + soft * 0.3, 0.52 - 0.14 * soft, 2.2)

# ---- metal: brushed with scratches and dents
br = fbm(41, 0.6, 10, 256, 0.04, 1)
sc = ss(0.72, 0.8, fbm(42, 0.7, 6, 200, 0.05, 1.2))
tile('metal', 0.84 + 0.12 * br - 0.12 * sc + 0.05 * soft, br * 0.12 + soft * 0.4 - sc * 0.1, 0.34 + 0.16 * br + 0.2 * sc, 1.4)

# ---- bark: deep vertical ridges
w = fbm(51, 1.5, 3, 60, 1.0, 0.22)
rd = 1 - np.abs(fbm(52, 1.4, 5, 120, 1.0, 0.18) - 0.5) * 5
rd = np.clip(rd, 0, 1)
tile('bark', 0.5 + 0.45 * rd * (0.7 + 0.5 * w), rd * 0.9 + w * 0.3 + grain * 0.1, 0.95, 5)

# ---- ice: smooth with trapped cracks
cr = ss(0.012, 0.0, np.abs(fbm(61, 1.8, 2, 40) - 0.5)) + 0.5 * ss(0.008, 0.0, np.abs(fbm(62, 1.6, 4, 80) - 0.5))
tile('ice', 0.82 + 0.1 * soft + 0.2 * cr, soft * 0.3 + cr * 0.15, 0.1 + 0.2 * soft + 0.2 * np.clip(cr, 0, 1), 1.2)
