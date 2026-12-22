"""
Trenchtown streets: a 12 m wide right of way as tiles that the game lays end to end.
  street_seg   12 m of street running front to back: road 7.4 m, kerbs, pavements 2.3 m, ploughed banks
  street_x     a crossing of two such streets, with zebra crossings and corner heaps
  street_rails 12 m of tram track for the avenues (laid over street_seg)
The road surface is painted here, pixel by pixel, from a height field (snow depth, tyre tracks, slush
ridges, footprints, kerb stones, a manhole) and comes out as colour + normal + roughness in one atlas
(left half the segment, right half the crossing). Material C_street.
"""
from city import *

reset()
rs = np.random.RandomState(7)
N = 1024
HALF = 6.0
ROAD = 3.7
xs = (np.arange(N) + 0.5) / N * 12 - 6
X, Y = np.meshgrid(xs, xs)          # row = y (Blender image rows go bottom to top), column = x


def smooth01(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def waves(n=48, lo=1, hi=24, power=1.3, seed=0):
    """Seamless noise on the 12 m tile: a sum of sines with whole numbers of periods. -1..1 or so."""
    r = np.random.RandomState(seed)
    out = np.zeros_like(X)
    tot = 0
    for _ in range(n):
        kx, ky = r.randint(-hi, hi + 1), r.randint(-hi, hi + 1)
        k = math.hypot(kx, ky)
        if k < lo:
            continue
        a = 1 / k ** power
        out += a * np.sin((kx * X + ky * Y) * math.tau / 12 + r.uniform(0, math.tau))
        tot += a * a
    return out / math.sqrt(tot / 2 + 1e-9) * 0.5


def grain(seed, blur=1):
    r = np.random.RandomState(seed)
    g = r.rand(N, N).astype(np.float32)
    for _ in range(blur):
        g = (g + np.roll(g, 1, 0) + np.roll(g, -1, 0) + np.roll(g, 1, 1) + np.roll(g, -1, 1)) / 5
    g -= g.mean()
    return g / (g.std() + 1e-9)


def stamp(h, cx, cy, ang, a=0.14, b=0.055, depth=1.0):
    """Press an oval into `h` (wraps round the tile)."""
    r = 0.4
    i0, i1 = int((cy - r + 6) / 12 * N), int((cy + r + 6) / 12 * N) + 1
    j0, j1 = int((cx - r + 6) / 12 * N), int((cx + r + 6) / 12 * N) + 1
    ii = np.arange(i0, i1) % N
    jj = np.arange(j0, j1) % N
    yy = (np.arange(i0, i1) + 0.5) / N * 12 - 6 - cy
    xx = (np.arange(j0, j1) + 0.5) / N * 12 - 6 - cx
    XX, YY = np.meshgrid(xx, yy)
    ca, sa = math.cos(ang), math.sin(ang)
    u, v = XX * ca + YY * sa, -XX * sa + YY * ca
    d = (u / a) ** 2 + (v / b) ** 2
    h[np.ix_(ii, jj)] += depth * np.exp(-d * 1.4)


n_big, n_mid, n_fine = waves(40, 1, 6, 1.0, 1), waves(60, 5, 22, 1.2, 2), grain(3, 2)
n_b2, n_m2 = waves(40, 1, 6, 1.0, 11), waves(60, 5, 22, 1.2, 12)

SNOW = np.array(lin(0xdde8f8))
PACK = np.array(lin(0xb4c3dc))
SLUSH = np.array(lin(0x8e9099))
TAR = np.array(lin(0x39404f))
STONE = np.array(lin(0x7c8494))
PAINT = np.array(lin(0xe8e2c8))
IRON = np.array(lin(0x4a4f5c))


def lanes(P, Q, wander=1.0):
    """Tyre tracks of a street running along Q: 0..1.5. P = distance across."""
    t = np.zeros_like(P)
    for i, x0 in enumerate((-2.72, -1.12, 1.12, 2.72)):
        w = wander * (0.14 * np.sin((Q + 6) * math.tau / 12 + i * 1.7) + 0.07 * np.sin((Q + 6) * math.tau / 6 + i * 2.9))
        t += np.exp(-((P - x0 - w) / 0.3) ** 2)
        t += 0.35 * np.exp(-((P - x0 * 0.93 + w * 1.6) / 0.36) ** 2)   # somebody drove a little to the side
    return t


def paint_tile(tracks, road, walk_path, extra=None, kerb=None):
    """Compose one tile. tracks: wheel pressure 0..; road: 1 on the carriageway; walk_path: 0..1 trodden strip."""
    # ---- how deep the snow lies
    depth = 0.085 + 0.02 * n_big + 0.008 * n_mid
    wear = np.clip(tracks + 0.22 * n_mid + 0.1 * n_fine, 0, 2)
    bare = smooth01(0.72, 1.12, wear) * road                # asphalt shows
    packed = smooth01(0.18, 0.6, wear) * road               # snow pressed flat by wheels
    ridge = np.clip(smooth01(0.1, 0.42, tracks) * (1 - smooth01(0.42, 0.9, tracks)), 0, 1) * road
    h = depth * (1 - 0.85 * packed) + 0.03 * ridge * (0.6 + 0.4 * n_mid)
    h = h * road + (1 - road) * (0.2 + 0.11 + 0.025 * n_b2 + 0.008 * n_m2)   # pavements stand a kerb higher, with fresh snow
    # the trodden strip on the pavement and the feet that made it
    trod = walk_path * (1 - road)
    h -= 0.06 * trod * (0.8 + 0.2 * n_m2)
    if extra is not None:
        h += extra.get('h', 0)
    tread = np.sin((X * 0.5 + Y) * 46) * np.sin((X - Y * 0.5) * 46) * 0.004 * packed * (1 - bare)
    h += tread
    # ---- colour
    col = np.broadcast_to(SNOW, (N, N, 3)).copy()
    col *= (1 + 0.035 * n_big[..., None] + 0.02 * n_fine[..., None])
    k = (packed * 0.85)[..., None]
    col = col * (1 - k) + PACK * k
    k = (ridge * 0.55 + smooth01(0.5, 0.9, wear) * road * 0.5)[..., None]
    col = col * (1 - k) + SLUSH * (1 + 0.08 * n_mid[..., None]) * k
    k = (trod * 0.6)[..., None]
    col = col * (1 - k) + PACK * 1.02 * k
    tar = TAR * (1 + 0.12 * n_fine[..., None] + 0.08 * n_mid[..., None])
    if extra is not None and 'paint' in extra:
        pk = (extra['paint'] * (0.75 + 0.25 * n_fine))[..., None]
        tar = tar * (1 - pk) + PAINT * pk
        thin = (extra['paint'] * 0.22 * road * (1 - bare))[..., None]      # paint ghosting through thin snow
        col = col * (1 - thin) + PAINT * 0.8 * thin
    k = bare[..., None]
    col = col * (1 - k) + tar * k
    rough = 0.93 - 0.2 * packed - 0.42 * bare + 0.05 * n_fine
    metal = np.zeros_like(h)
    if kerb is not None:
        # granite kerb stones show where the plough scraped them
        show = (kerb * smooth01(-0.15, 0.5, n_b2 + 0.4 * n_mid))[..., None]
        joints = (np.abs(((kerb_run + 6) % 1.0) - 0.5) > 0.47)[..., None]
        col = col * (1 - show) + STONE * (1 + 0.1 * n_fine[..., None]) * (1 - 0.35 * joints) * show
        h -= 0.05 * show[..., 0]
        rough = rough * (1 - show[..., 0]) + 0.7 * show[..., 0]
    if extra is not None and 'iron' in extra:
        k = extra['iron'][..., None]
        col = col * (1 - k) + IRON * (1 + 0.25 * np.sin(X * 60)[..., None] * np.sin(Y * 60)[..., None]) * k
        rough = rough * (1 - k[..., 0]) + 0.4 * k[..., 0]
        metal = k[..., 0] * 0.8
    # ---- cavities darken, crests catch light
    lap = (np.roll(h, 1, 0) + np.roll(h, -1, 0) + np.roll(h, 1, 1) + np.roll(h, -1, 1) - 4 * h) * (N / 12) ** 2
    lap = np.clip(lap * 0.004, -0.25, 0.25)
    col *= (1 + lap[..., None] * 0.5)
    # ---- normal from the height field (X right, Y up, the same as the UVs)
    s = N / 12
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s / 2
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * s / 2
    nz = 1 / np.sqrt(dx * dx + dy * dy + 1)
    nor = np.stack([-dx * nz, -dy * nz, nz], -1) * 0.5 + 0.5
    return np.clip(col, 0, 1), nor, np.clip(rough, 0.08, 1), metal


def footsteps(h, path_x, y0, y1, n, side_jit=0.0, seed=0, vertical=True):
    r = np.random.RandomState(seed)
    for i in range(n):
        t = (i + 0.5) / n
        q = y0 + (y1 - y0) * t
        off = (0.1 if i % 2 else -0.1) + r.uniform(-0.03, 0.03) + side_jit * math.sin(t * 6.3)
        ang = math.pi / 2 + r.uniform(-0.15, 0.15)
        if vertical:
            stamp(h, path_x + off, q, ang, depth=-0.035)
        else:
            stamp(h, q, path_x + off, ang - math.pi / 2, depth=-0.035)


# ------------------------------------------------------------------ the segment
road = 1 - smooth01(ROAD - 0.02, ROAD + 0.02, np.abs(X))
tr = lanes(X, Y)
walk = np.exp(-((np.abs(X) - 4.95 - 0.1 * np.sin((Y + 6) * math.tau / 12)) / 0.42) ** 2)
kerb = np.exp(-((np.abs(X) - ROAD - 0.14) / 0.1) ** 4)
kerb_run = Y
feet = np.zeros_like(X)
for sx in (-1, 1):
    footsteps(feet, sx * 4.95, -6, 6, 17, seed=3 + sx)
    footsteps(feet, sx * 4.7, -6, 6, 15, seed=8 + sx, side_jit=0.25)
# a few people cut across the fresh snow to their doors
footsteps(feet, 2.1, 4.9, 6.0, 3, seed=21, vertical=False)
footsteps(feet, -3.1, -6.0, -5.0, 3, seed=22, vertical=False)
seg = paint_tile(tr, road, walk, extra={'h': feet * (1 - road)}, kerb=kerb)

# ------------------------------------------------------------------ the crossing
ax, ay = np.abs(X), np.abs(Y)
road = 1 - smooth01(ROAD - 0.02, ROAD + 0.02, np.minimum(ax, ay))
tr = lanes(X, Y, 0.0) * smooth01(3.0, 4.6, ay) + lanes(Y, X, 0.0) * smooth01(3.0, 4.6, ax)
tr += (lanes(X, Y, 0.0) + lanes(Y, X, 0.0)) * 0.55 * (1 - smooth01(3.0, 4.6, np.maximum(ax, ay)))
for cx in (-ROAD, ROAD):
    for cy in (-ROAD, ROAD):
        d = np.hypot(X - cx, Y - cy)
        inside = (np.sign(cx) * X < ROAD + 0.3) & (np.sign(cy) * Y < ROAD + 0.3)
        for r0, kk in ((0.98, 0.9), (2.58, 0.9), (4.82, 0.6), (6.42, 0.6)):
            tr += kk * np.exp(-((d - r0) / 0.3) ** 2) * inside
tr += 0.35 * np.exp(-(np.hypot(X, Y) / 3.2) ** 2)          # the middle is churned up
# zebra crossings on all four arms
zeb = np.zeros_like(X)
band_y = smooth01(4.05, 4.15, ay) * (1 - smooth01(5.55, 5.65, ay)) * (ax < ROAD - 0.25)
band_x = smooth01(4.05, 4.15, ax) * (1 - smooth01(5.55, 5.65, ax)) * (ay < ROAD - 0.25)
zeb += band_y * (((X + 20) % 1.0) < 0.5)
zeb += band_x * (((Y + 20) % 1.0) < 0.5)
# stop lines
zeb += smooth01(3.72, 3.78, ay) * (1 - smooth01(3.94, 4.0, ay)) * (ax < ROAD - 0.25) * (np.sign(Y) * X < -0.1)
zeb += smooth01(3.72, 3.78, ax) * (1 - smooth01(3.94, 4.0, ax)) * (ay < ROAD - 0.25) * (np.sign(X) * Y > 0.1)
tr += 0.25 * np.clip(band_y + band_x, 0, 1)                 # feet keep the crossings worn
# pavements at the corners: people walk round them and step off at the zebras
walk = np.zeros_like(X)
for cx in (-1, 1):
    for cy in (-1, 1):
        d = np.hypot(X - cx * 6.0, Y - cy * 6.0)
        walk = np.maximum(walk, np.exp(-((d - 1.15) / 0.5) ** 2))
walk = np.maximum(walk, np.exp(-((ax - 4.9) / 0.5) ** 2) * (ay > 4.6))
walk = np.maximum(walk, np.exp(-((ay - 4.9) / 0.5) ** 2) * (ax > 4.6))
kerb = np.exp(-((np.minimum(ax, ay) - ROAD - 0.14) / 0.1) ** 4) * (np.minimum(ax, ay) > ROAD - 0.1)
kerb_run = np.where(ax > ay, Y, X)
man = np.hypot(X - 0.95, Y + 1.3)
iron = 1 - smooth01(0.33, 0.36, man)
feet = np.zeros_like(X)
for sx in (-1, 1):
    for sy in (-1, 1):
        footsteps(feet, sx * 4.9, sy * 4.4, sy * 6.0, 3, seed=31 + sx + 3 * sy)
        footsteps(feet, sy * 4.9, sx * 4.4, sx * 6.0, 3, seed=41 + sx + 3 * sy, vertical=False)
crs = paint_tile(tr + 1.2 * np.exp(-(man / 0.75) ** 2), road, walk, extra={'h': feet * (1 - road) - 0.02 * iron, 'paint': np.clip(zeb, 0, 1), 'iron': iron}, kerb=kerb)

# ------------------------------------------------------------------ atlas and material


def image(name, a, b, srgb, scale=1):
    """Two tiles side by side. Arrays are linear; colour is stored sRGB."""
    arr = np.concatenate([a, b], 1).astype(np.float32)
    if arr.ndim == 2:
        arr = np.repeat(arr[..., None], 3, -1)
    if scale != 1:
        arr = arr.reshape(N // scale, scale, 2 * N // scale, scale, 3).mean((1, 3))
    hh, ww = arr.shape[:2]
    im = bpy.data.images.new(name, ww, hh, alpha=False, float_buffer=False)
    im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    px = np.ones((hh, ww, 4), np.float32)
    if srgb:                   # byte images hold display values
        arr = np.where(arr <= 0.0031308, arr * 12.92, 1.055 * np.power(np.clip(arr, 1e-9, 1), 1 / 2.4) - 0.055)
    px[..., :3] = arr
    im.pixels.foreach_set(px.ravel())
    im.pack()
    return im


col = image('street_c', seg[0], crs[0], True)
nor = image('street_n', seg[1], crs[1], False)
orm = image('street_orm', np.stack([np.ones_like(seg[2]), seg[2], seg[3]], -1), np.stack([np.ones_like(crs[2]), crs[2], crs[3]], -1), False, scale=2)

m = bpy.data.materials.new('C_street')
m.use_nodes = True
nt = m.node_tree
p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')


def tex(im):
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = im
    return t


nt.links.new(tex(col).outputs['Color'], p.inputs['Base Color'])
nm = nt.nodes.new('ShaderNodeNormalMap')
nt.links.new(tex(nor).outputs['Color'], nm.inputs['Color'])
nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])
sep = nt.nodes.new('ShaderNodeSeparateColor')
nt.links.new(tex(orm).outputs['Color'], sep.inputs['Color'])
nt.links.new(sep.outputs['Green'], p.inputs['Roughness'])
nt.links.new(sep.outputs['Blue'], p.inputs['Metallic'])

# ------------------------------------------------------------------ geometry
WALK_Z, ROAD_Z = 0.2, 0.05


def surface(name, quads, u0):
    """Top-down mapped pieces: quads are lists of (x, y, z). u0 = which half of the atlas."""
    v, f = [], []
    for q in quads:
        k = len(v)
        v += q
        f.append(tuple(range(k, k + len(q))))
    ob = rawk(v, f, name, angle=30)
    lay = ob.data.uv_layers.new(name='UVMap')
    for poly in ob.data.polygons:
        for li in poly.loop_indices:
            c = ob.data.vertices[ob.data.loops[li].vertex_index].co
            lay.data[li].uv = (u0 + (min(6, max(-6, c.x)) + 6) / 12 * 0.5, (min(6, max(-6, c.y)) + 6) / 12)
    ob.data.materials.append(m)
    fill(ob, (1, 1, 1))
    return ob


def skirt(pts, out):
    """The pavement's outer edge sinks into the lawn's snow. pts along the edge; out = outward (x, y)."""
    v, f = [], []
    for i, (x, y) in enumerate(pts):
        v += [(x, y, WALK_Z + 0.11), (x + out[0] * 0.9, y + out[1] * 0.9, -0.03)]
        if i:
            k = 2 * i
            f.append((k - 2, k - 1, k + 1, k))
    return v, f


def bank_blobs(b, x0, y0, y1, n, seed, sx=1):
    r = random.Random(seed)
    for i in range(n):
        y = y0 + (y1 - y0) * (i + 0.5) / n
        end = min(i, n - 1 - i)
        hgt = (0.3 if end == 0 else r.uniform(0.42, 0.62))
        b.drift(sx * (x0 + r.uniform(-0.1, 0.1)), y + r.uniform(-0.2, 0.2), r.uniform(0.5, 0.72), (y1 - y0) / n * 0.8, hgt, z=0.12)


# segment
quads = [[(-ROAD, -6, ROAD_Z), (ROAD, -6, ROAD_Z), (ROAD, 6, ROAD_Z), (-ROAD, 6, ROAD_Z)]]
for s in (-1, 1):
    a, c = (ROAD, 6.0) if s > 0 else (-6.0, -ROAD)
    quads.append([(a, -6, WALK_Z), (c, -6, WALK_Z), (c, 6, WALK_Z), (a, 6, WALK_Z)])
    k = s * ROAD
    quads.append([(k, -6, ROAD_Z), (k, 6, ROAD_Z), (k, 6, WALK_Z), (k, -6, WALK_Z)] if s < 0 else [(k, 6, ROAD_Z), (k, -6, ROAD_Z), (k, -6, WALK_Z), (k, 6, WALK_Z)])
seg_top = surface('seg_top', quads, 0.0)
b = Build('street_seg', False, 5)
bank_blobs(b, ROAD - 0.25, -5.5, 5.5, 6, 1, 1)
bank_blobs(b, ROAD - 0.25, -5.5, 5.5, 6, 2, -1)
banks = blanket([], b.extras, voxel=0.12, tris=260, seed=3, lump=0.04)
for s in (-1, 1):
    v, f = skirt([(s * 6.0, -6), (s * 6.0, 6)], (s, 0))
    sk = rawk(v, f if s > 0 else [tuple(reversed(q)) for q in f])
    paint(sk, tile('snow'), 0xeef4fc)
    banks = join([banks, sk])
ao([banks], distance=1.0, strength=0.6)
street_seg = join([seg_top, banks], 'street_seg')

# crossing
quads = [[(-ROAD, -6, ROAD_Z), (ROAD, -6, ROAD_Z), (ROAD, 6, ROAD_Z), (-ROAD, 6, ROAD_Z)]]
for s in (-1, 1):
    a, c = (ROAD, 6.0) if s > 0 else (-6.0, -ROAD)
    quads.append([(a, -ROAD, ROAD_Z), (c, -ROAD, ROAD_Z), (c, ROAD, ROAD_Z), (a, ROAD, ROAD_Z)])
for sx in (-1, 1):
    for sy in (-1, 1):
        x0, x1 = (ROAD, 6.0) if sx > 0 else (-6.0, -ROAD)
        y0, y1 = (ROAD, 6.0) if sy > 0 else (-6.0, -ROAD)
        quads.append([(x0, y0, WALK_Z), (x1, y0, WALK_Z), (x1, y1, WALK_Z), (x0, y1, WALK_Z)])
        kx, ky = sx * ROAD, sy * ROAD
        ex, ey = sx * 6.0, sy * 6.0
        # kerb faces toward both roads
        q1 = [(kx, ky, ROAD_Z), (kx, ey, ROAD_Z), (kx, ey, WALK_Z), (kx, ky, WALK_Z)]
        q2 = [(ex, ky, ROAD_Z), (kx, ky, ROAD_Z), (kx, ky, WALK_Z), (ex, ky, WALK_Z)]
        quads.append(q1 if sx * sy < 0 else list(reversed(q1)))
        quads.append(q2 if sx * sy < 0 else list(reversed(q2)))
x_top = surface('x_top', quads, 0.5)
b = Build('street_x', False, 6)
r = random.Random(9)
for sx in (-1, 1):
    for sy in (-1, 1):
        b.drift(sx * 4.25, sy * 4.25, 0.8, 0.8, r.uniform(0.6, 0.9), z=0.15)
        b.drift(sx * 4.0, sy * 5.2, 0.5, 0.6, 0.4, z=0.12)
        b.drift(sx * 5.2, sy * 4.0, 0.6, 0.5, 0.4, z=0.12)
heaps = blanket([], b.extras, voxel=0.12, tris=260, seed=4, lump=0.05)
ao([heaps], distance=1.0, strength=0.6)
street_x = join([x_top, heaps], 'street_x')

# tram rails: two grooved steel rails and the setts between them, proud of the snow by a finger
rb = Build('street_rails', False, 7, mats=('metal',))
for x in (-0.72, 0.72):
    rb.box(0.09, 12, 0.05, x, 0, ROAD_Z + 0.03, m='metal', c=0xaab4c4, bevel=0, snow=False, uv=1.0)
rails = join(rb.body, 'street_rails')

street_x.location.x = 14
rails.location.x = -9
preview('city_streets', [street_seg, street_x, rails], views=((0, 60), (-30, 25)), res=900, samples=24)
street_x.location.x = 0
rails.location.x = 0
export('city_streets', [street_seg, street_x, rails])

# also write the atlas next to the shots, to look at
for im, n in ((col, 'street_c'),):
    im.filepath_raw = os.path.join(ROOT, 'shots', 'city', 'art', n + '.png')
    im.file_format = 'PNG'
    im.save()
