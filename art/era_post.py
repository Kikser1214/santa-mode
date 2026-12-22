"""
Ink. Turns the raw renders of art/lib/erakit.py into the website's pictures (plain Python, run by tools/era.mjs):

    python art/era_post.py <n> [--final]

  shots/era/raw/era-<n>.png            -> era-<n>.webp        colour
  shots/era/raw/era-<n>.npz + .json    -> era-<n>-blue.webp   the same scene as a pen drawing in ice white

Lines are found on a buffer twice the size, one clean sample per pixel, so there is no noise to clean away:
  heavy   where the object meets nothing (silhouette)
  medium  where one object ends in front of another
  fine    creases (normals), another material, another paint colour
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
RAW = os.path.join(ROOT, 'shots', 'era', 'raw')
FINAL = '--final' in sys.argv
DST = os.path.join(ROOT, 'public', 'site') if FINAL else os.path.join(ROOT, 'shots', 'era')
INK = np.array([0xdc, 0xeb, 0xff], np.float32)
PAGE = np.array([0x1f, 0x45, 0xb5], np.float32)


def save(im, path, cap, q=88, flat=False):
    if flat:                                    # one colour and a dozen alphas: lossless is smallest
        px = np.asarray(im).copy()
        a = px[..., 3] / 255.0
        for lv in ([0, .045, .08, .3, .55, .8, 1], [0, .06, .3, .55, .8, 1], [0, .06, .35, .7, 1], [0, .06, .5, 1]):
            lv = np.array(lv)
            px[..., 3] = np.round(lv[np.abs(a[..., None] - lv).argmin(-1)] * 255)
            Image.fromarray(px).save(path, 'WEBP', lossless=True, quality=100, method=6, exact=True)
            kb = os.path.getsize(path) // 1000
            if kb <= cap:
                break
        return len(lv), kb
    for quality in range(q, 30, -4):
        im.save(path, 'WEBP', quality=quality, alpha_quality=max(60, quality), method=6)
        if os.path.getsize(path) <= cap * 1000:
            break
    return quality, os.path.getsize(path) // 1000


def step(a, t):
    """True where neighbours (right, below) differ by more than t; marks both sides thinly on the first pixel."""
    out = np.zeros(a.shape[:2], bool)
    dx = np.abs(a[:, 1:] - a[:, :-1])
    dy = np.abs(a[1:] - a[:-1])
    if a.ndim == 3:
        dx, dy = dx.sum(2), dy.sum(2)
    out[:, :-1] |= dx > t
    out[:-1] |= dy > t
    return out


def noise(shape, cell, seed):
    rng = np.random.default_rng(seed)
    h, w = shape
    g = rng.normal(size=(h // cell + 3, w // cell + 3)).astype(np.float32)
    n = cv2.resize(g, (w + 2 * cell, h + 2 * cell), interpolation=cv2.INTER_CUBIC)[cell:cell + h, cell:cell + w]
    return n


def stroke(mask, width, k):
    """A pen stroke of about `width` final pixels along a one-pixel mask: soft edge, pressure that varies a little."""
    d = ndi.distance_transform_edt(~mask).astype(np.float32)
    w = width * k / 2 * k_press[:mask.shape[0], :mask.shape[1]]
    return np.clip(w - d + 0.8, 0, 1)


def drop(mask, n):
    """Remove specks shorter than n pixels."""
    lab, c = ndi.label(mask, np.ones((3, 3)))
    if not c:
        return mask
    size = np.bincount(lab.ravel())
    keep = size >= n
    keep[0] = False
    return keep[lab]


def blueprint(n):
    global k_press
    g = np.load(f'{RAW}/era-{n}.npz')
    meta = json.load(open(f'{RAW}/era-{n}.json'))
    H, W = g['z'].shape
    S = H // 2                                 # final size
    u = S / 1200                               # everything below is meant for 1200 px
    k = 2
    k_press = 1 + 0.17 * noise((H, W), int(90 * u * k) + 8, n + 1)
    hit = g['a'] > 0.5
    z = np.where(hit, g['z'], 1e4)
    ob = np.where(hit, np.round(g['ob']), 0).astype(np.int32)
    ma = np.where(hit, np.round(g['mat']), 0).astype(np.int32)
    N = np.dstack([g['nx'], g['ny'], g['nz']])
    N = np.where(hit[..., None], N, 0)
    col = np.dstack([g['cr'] + g['er'], g['cg'] + g['eg'], g['cb'] + g['eb']])
    col = np.clip(col, 0, 1.2) ** (1 / 2.2)
    soft = np.isin(ob, meta['soft'])
    rock = np.isin(ob, meta['rock'])

    # view vector, to know how fast depth may change on a slanted face
    cam = np.array(meta['cam'], np.float32)
    toward = cam[:, 2]
    facing = np.clip(np.abs(N @ toward), 0.08, 1)

    outer = step(hit.astype(np.float32), 0.5)
    obj = step(ob.astype(np.float32), 0.5) & ~outer
    # depth: a jump much bigger than the slope explains
    zz = np.where(hit, z, 0)
    lap = np.zeros_like(z)
    for ax in (0, 1):
        a, b = np.roll(zz, 1, ax), np.roll(zz, -1, ax)
        ok = np.roll(hit, 1, ax) & np.roll(hit, -1, ax) & hit
        lap = np.maximum(lap, np.where(ok, np.abs(a + b - 2 * zz), 0))
    texel = 22.3 / H
    jump = (lap > (texel * 9 / facing + 0.07)) & hit
    jump_big = (lap > 0.55) & hit
    crease = step(N.astype(np.float32), 0.62) & hit
    crease &= ~(soft & ~jump)
    mat = step(ma.astype(np.float32), 0.5) & hit
    # paint: compare over a short distance, so a gradient of baked shade is nothing and a stripe is a line
    cs = cv2.bilateralFilter(col.astype(np.float32), 0, 0.12, 2.2 * u * k)
    same = ~ndi.binary_dilation(obj | outer | jump, iterations=2)
    r = max(1, int(round(1.5 * u * k)))
    gx = np.abs(np.roll(cs, -r, 1) - np.roll(cs, r, 1)).sum(2)
    gy = np.abs(np.roll(cs, -r, 0) - np.roll(cs, r, 0)).sum(2)
    gm = np.hypot(gx, gy)
    peak = (gm >= ndi.maximum_filter(gm, size=2 * r + 1) - 1e-6)
    strong = gm > 0.42
    paint = strong & (ndi.gaussian_filter(gm, 0.8) > 0.36)
    # thin the band down to its ridge
    try:
        paint = cv2.ximgproc.thinning(paint.astype(np.uint8) * 255) > 0
    except AttributeError:
        paint = strong & (((gx >= np.maximum(np.roll(gx, 1, 1), np.roll(gx, -1, 1))) & (gx >= gy)) | ((gy >= np.maximum(np.roll(gy, 1, 0), np.roll(gy, -1, 0))) & (gy > gx)))
    paint &= same & hit & ~soft

    near = lambda m, i: ndi.binary_dilation(m, iterations=i)
    long = lambda px: max(3, int(px * u * k))
    obj = drop(obj, long(7))
    jump = drop(jump & ~near(obj | outer, 2), long(9))
    crease = drop(crease & ~near(obj | outer | jump, 2), long(12))
    mat = drop(mat & ~near(obj | outer | jump | crease, 2), long(10))
    paint = drop(paint & ~near(obj | outer | jump | crease | mat, int(2 * u * k)), long(16))

    # where everything is a line nothing is: thin the fine ink in crowded places
    fine_all = (crease | mat | paint | jump).astype(np.float32)
    crowd = ndi.gaussian_filter(fine_all, 9 * u * k)
    ease = np.clip(1.25 - crowd * 5.5, 0.38, 1)

    ink = np.zeros((H, W), np.float32)
    big = obj | (jump & jump_big)
    ink = np.maximum(ink, stroke(outer, 5.2 * u, k))
    ink = np.maximum(ink, stroke(big, 2.7 * u, k) * 0.96)
    ink = np.maximum(ink, stroke(jump & ~jump_big, 1.9 * u, k) * 0.85 * np.maximum(ease, 0.6))
    ink = np.maximum(ink, stroke(crease, 1.7 * u, k) * 0.86 * np.where(rock, 0.72, 1) * ease)
    ink = np.maximum(ink, stroke(mat, 1.7 * u, k) * 0.86 * ease)
    ink = np.maximum(ink, stroke(paint, 1.5 * u, k) * 0.76 * ease)

    # a hand, not a plotter: the whole drawing wanders by well under a pixel
    ax = np.arange(W, dtype=np.float32)[None].repeat(H, 0)
    ay = np.arange(H, dtype=np.float32)[:, None].repeat(W, 1)
    ink = cv2.remap(ink, ax + noise((H, W), int(46 * u * k) + 6, 31) * 0.55 * u * k, ay + noise((H, W), int(46 * u * k) + 6, 32) * 0.55 * u * k, cv2.INTER_LINEAR)

    # faint fill, a little stronger where the sun would fall, plus hatching in the shade of the rock
    sun = np.array([-0.55, -0.35, 0.75], np.float32)
    lit = np.clip(N @ sun, 0, 1)
    tone = np.where(soft | rock, 0.035, 0.075)
    fill = np.where(hit, tone + 0.045 * (ndi.gaussian_filter(lit, 1.5 * u * k) > 0.62), 0).astype(np.float32)
    shade = np.clip((0.42 - lit) * 2.2, 0, 1) * hit * rock
    ph = (ax + ay * 0.9 + noise((H, W), int(60 * u * k) + 6, 5) * 2.2 * u * k) / (9.5 * u * k)
    hatch = np.clip(1.2 - np.abs((ph % 1) - 0.5) * 9.5 * 1.5, 0, 1) * shade
    ink = np.maximum(ink, hatch * 0.24)

    alpha = 1 - (1 - fill) * (1 - np.clip(ink, 0, 1))
    alpha = cv2.resize(alpha, (S, S), interpolation=cv2.INTER_AREA)
    body = cv2.resize(hit.astype(np.float32), (S, S), interpolation=cv2.INTER_AREA)
    alpha = np.maximum(alpha, marks(meta['marks'], S, u, body))
    rgb = np.broadcast_to(INK, (S, S, 3)).copy()
    rgb[alpha < 0.004] = INK
    # few steps of ink: smaller file, and it looks more like a print
    lv = np.array([0, 0.035, 0.055, 0.08, 0.12, 0.2, 0.32, 0.46, 0.62, 0.8, 1.0], np.float32)
    alpha = np.clip(alpha, 0, 1)
    alpha = lv[np.abs(alpha[..., None] - lv).argmin(-1)]
    out = np.dstack([rgb, np.clip(alpha, 0, 1) * 255]).round().astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def marks(ms, S, u, body):
    """Dimension lines and construction lines, drawn at 4x."""
    q = 4
    a = np.zeros((S * q, S * q), np.uint8)
    back = np.zeros_like(a)

    def line(p0, p1, w, v, img=a):
        cv2.line(img, tuple(int(round(c * 16)) for c in p0), tuple(int(round(c * 16)) for c in p1), int(v * 255), max(1, int(round(w * u * q))), cv2.LINE_AA, 4)

    def walk(pts, style, w, v, img):
        P = np.array(pts, np.float64) * S * q
        seg = np.hypot(*(P[1:] - P[:-1]).T)
        cum = np.r_[0, np.cumsum(seg)]
        L = cum[-1]
        pat = {'line': [(1e9, 0)], 'thin': [(1e9, 0)], 'dash': [(13, 9)], 'center': [(30, 7), (5, 7)]}[style]
        at = lambda s: (np.interp(s, cum, P[:, 0]), np.interp(s, cum, P[:, 1]))
        s, i = 0.0, 0
        while s < L:
            on, off = pat[i % len(pat)]
            on, off = on * u * q, off * u * q
            e = min(L, s + on)
            ts = np.unique(np.r_[s, cum[(cum > s) & (cum < e)], e])
            for t0, t1 in zip(ts[:-1], ts[1:]):
                line(at(t0), at(t1), w, v, img)
            s = e + off
            i += 1

    for m in ms:
        if m['kind'] == 'path':
            walk(m['pts'], m['style'], 1.5 if m['style'] != 'thin' else 1.1, 0.8, a)
        else:
            A, B, A1, B1 = (np.array(m[c]) * S * q for c in ('a', 'b', 'a1', 'b1'))
            d = (B1 - A1) / max(1e-6, np.hypot(*(B1 - A1)))
            for p, p1 in ((A, A1), (B, B1)):
                e = (p1 - p) / max(1e-6, np.hypot(*(p1 - p)))
                line(p + e * 12 * u * q, p1 + e * 9 * u * q, 1.2, 0.6, back)
            line(A1, B1, 1.4, 0.85)
            for p, s in ((A1, 1), (B1, -1)):
                nrm = np.array([-d[1], d[0]])
                tip = [p, p + d * s * 17 * u * q + nrm * 4.6 * u * q, p + d * s * 17 * u * q - nrm * 4.6 * u * q]
                cv2.fillPoly(a, [np.round(np.array(tip) * 16).astype(np.int32)], 235, cv2.LINE_AA, 4)
    f = lambda x: cv2.resize(x, (S, S), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    return np.maximum(f(a), f(back) * (1 - body))


def colour(n):
    im = Image.open(f'{RAW}/era-{n}.png')
    a = np.asarray(im).astype(np.float32)
    if a.max() > 255:
        a = a / 257
    al = a[..., 3:4] / 255
    # paint under the soft edge: keep the colour of the nearest solid pixel, so no dark fringe on any page
    solid = al[..., 0] > 0.6
    idx = ndi.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    rgb = np.where(solid[..., None], a[..., :3], a[..., :3][idx[0], idx[1]])
    rgb = np.where(ndi.binary_dilation(al[..., 0] > 0, iterations=3)[..., None], rgb, 0)
    # a last grade: a little more colour, a little more snap
    x = rgb / 255
    l = x.mean(2, keepdims=True)
    x = np.clip(l + (x - l) * 1.07, 0, 1)
    x = np.clip(x + 0.05 * (x - 0.5) * (1 - np.abs(2 * x - 1)), 0, 1)
    out = np.dstack([x * 255, al[..., 0] * 255]).round().astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def over(im, page):
    b = Image.new('RGBA', im.size, tuple(int(c) for c in page) + (255,))
    b.alpha_composite(im)
    return b.convert('RGB')


def sheet():
    c = 420
    w = Image.new('RGB', (c * 4, c * 4), (31, 69, 181))
    for i in range(8):
        for j, s in enumerate(('', '-blue')):
            for d in (os.path.join(ROOT, 'public', 'site'),):
                f = f'{d}/era-{i}{s}.webp'
                if os.path.exists(f):
                    im = Image.open(f).convert('RGBA').resize((c, c), Image.LANCZOS)
                    w.paste(over(im, PAGE if j else (238, 243, 252)), ((i % 4) * c, (i // 4 * 2 + j) * c))
    w.save(os.path.join(ROOT, 'shots', 'era', 'sheet.jpg'), quality=88)


if __name__ == '__main__':
    os.makedirs(DST, exist_ok=True)
    if sys.argv[1] == 'sheet':
        sheet()
        sys.exit()
    n = int(sys.argv[1])
    c, b = colour(n), blueprint(n)
    qc = save(c, f'{DST}/era-{n}.webp', 128)
    qb = save(b, f'{DST}/era-{n}-blue.webp', 69, flat=True)
    al = np.asarray(c)[..., 3]
    ys, xs = np.nonzero(al > 20)
    S = al.shape[0]
    m = [xs.min() / S, ys.min() / S, 1 - (xs.max() + 1) / S, 1 - (ys.max() + 1) / S]
    print(f'NOTE era {n}: colour q{qc[0]} {qc[1]} KB, blue q{qb[0]} {qb[1]} KB, margins left {m[0]:.3f} top {m[1]:.3f} right {m[2]:.3f} bottom {m[3]:.3f}')
    # for looking at: both on their pages
    s = Image.new('RGB', (S * 2, S))
    s.paste(over(c, (238, 243, 252)), (0, 0))
    s.paste(over(b, PAGE), (S, 0))
    s.save(os.path.join(ROOT, 'shots', 'era', f'look-{n}.png'))
