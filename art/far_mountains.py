"""
The mountains round the town as one eroded landscape: foothills that carry on from the edge of the town's terrain,
a middle range of proper little peaks (their tops sit just under the eye line of the title screen) and big hazy ones behind.
A noise landscape is worn down by running water (fastscape style stream power), so ridges branch and gullies drain.

Vertex colour is data for the game's shader (src/assets/northpole/far.ts): R how much snow lies, G hollow (0) .. open ridge (1), B tint.
Custom property `trees`: [x, y, z, ...] spots for the far forest (game axes), `lamps`: spots with a view for cabins.
"""
from far import *

ARGS = sys.argv[sys.argv.index('--') + 1:]
reset()
N = 600
SPAN = 470.0
dx = 2 * SPAN / (N - 1)
ax = np.linspace(-SPAN, SPAN, N)
X, Z = np.meshgrid(ax, ax)          # game x, z; index [iz, ix]
R = np.hypot(X, Z)
PHI = np.arctan2(X, -Z)             # 0 = over the runway, + to the right

# ---------------------------------------------------------------- the raw shape
wx = X + 34 * (fbm(X / 90, Z / 90, 3) - 0.5) + 10 * (fbm(X / 30, Z / 30, 5) - 0.5)
wz = Z + 34 * (fbm(X / 90, Z / 90, 9) - 0.5) + 10 * (fbm(X / 30, Z / 30, 11) - 0.5)
Rw = np.hypot(wx, wz)


def peaks(ring, seed, n, wob):
    """Cones on a ring: list of (x, z, height factor, radius factor)."""
    rr = random.Random(seed)
    return [((i + rr.uniform(-0.3, 0.3)) / n * math.tau, ring * rr.uniform(1 - wob, 1 + wob), rr.uniform(0.62, 1.0), rr.uniform(0.8, 1.25)) for i in range(n)]


def cones(ps, rad, sharp):
    out = np.zeros_like(X)
    for a, r, h, w in ps:
        d = np.hypot(wx - math.sin(a) * r, wz + math.cos(a) * r) / (rad * w)
        c = np.clip(1 - d, 0, None) ** sharp * h
        out = np.maximum(out, c)
    return out


pas = np.exp(-(PHI / 0.17) ** 2)                                # the launch pass stays open
floor_ = 19 + 4 * fbm(X / 60, Z / 60, 21) - 9 * sstep(178, 210, R)
mid = cones(peaks(252, 4, 22, 0.09), 52, 1.12) * (36 + 0 * X) * (1 - 0.8 * pas)
mid += cones(peaks(205, 14, 21, 0.05), 30, 1.2) * 13 * (1 - pas)
big = cones(peaks(385, 8, 13, 0.07), 125, 1.18) * 138 * (1 - 0.62 * pas)
big += cones(peaks(318, 5, 15, 0.05), 62, 1.15) * 50 * (1 - 0.75 * pas)
mask = sstep(176, 235, Rw)
rough = ridged(wx / 62, wz / 62, 41, 5)
# big ones get buttresses: ridges running down from the top, broken by noise
butt = ridged(wx / 40, wz / 40, 47, 4)
h = floor_ + np.maximum(mid * (0.62 + 0.6 * rough), big * (0.42 + 0.5 * rough + 0.5 * butt)) + (mid + big) * 0.12
h = np.where(R < 172, floor_, floor_ + (h - floor_) * sstep(172, 215, R)) + mask * (6 * (fbm(X / 22, Z / 22, 51) - 0.5) + 7 * (ridged(wx / 27, wz / 27, 57, 3) - 0.4))

# ---------------------------------------------------------------- running water
fixed = (R < 176) | (np.abs(X) > SPAN - 3) | (np.abs(Z) > SPAN - 3)
nb = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]
flat = np.arange(N * N).reshape(N, N)


def erode(h, k, m=0.45):
    best = np.zeros_like(h)
    rec = flat.copy()
    ln = np.ones_like(h) * dx
    for dz, dxx in nb:
        s = np.full_like(h, -1e9)
        a = h[max(0, -dz):N - max(0, dz), max(0, -dxx):N - max(0, dxx)]
        b = h[max(0, dz):N - max(0, -dz), max(0, dxx):N - max(0, -dxx)]
        L = dx * math.hypot(dz, dxx)
        s[max(0, -dz):N - max(0, dz), max(0, -dxx):N - max(0, dxx)] = (a - b) / L
        up = s > best
        best = np.where(up, s, best)
        rec = np.where(up, flat + dz * N + dxx, rec)
        ln = np.where(up, L, ln)
    order = np.argsort(h.ravel(), kind='stable')[::-1].tolist()
    r = rec.ravel().tolist()
    area = [1.0] * (N * N)
    for i in order:
        j = r[i]
        if j != i:
            area[j] += area[i]
    f = (k * (np.array(area) * dx * dx) ** m / ln.ravel()).tolist()
    fx = fixed.ravel().tolist()
    v = h.ravel().tolist()
    for i in reversed(order):
        j = r[i]
        if j != i and not fx[i] and v[j] < v[i]:
            v[i] = (v[i] + f[i] * v[j]) / (1 + f[i])
    return np.array(v).reshape(N, N), np.array(area).reshape(N, N)


def blur(a, n=1):
    for _ in range(n):
        p = np.pad(a, 1, mode='edge')
        a = (p[1:-1, 1:-1] * 4 + (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) * 2 + p[:-2, :-2] + p[2:, 2:] + p[:-2, 2:] + p[2:, :-2]) / 16
    return a


for it in range(16):
    h, area = erode(h, 0.05)
    # screes: too steep slides down, the rest keeps its edges
    b = blur(h)
    gz, gx = np.gradient(b, dx)
    st = sstep(1.1, 2.4, np.hypot(gx, gz))
    h = np.where(fixed, h, h + (b - h) * (0.05 + 0.3 * st))
h = blur(h, 1)
print('NOTE heights', [round(float(h[(R > a) & (R < a + 30)].max()), 1) for a in range(180, 440, 30)])

# ---------------------------------------------------------------- what lies where
gz, gx = np.gradient(h, dx)
slope = np.hypot(gx, gz)
wide = blur(h, 30) - h                      # > 0 in hollows
fine = blur(h, 5) - h
snow_ = 1.0 - sstep(0.7, 1.7, slope) * 0.95 + np.clip(fine, -1.0, 1.0) * 0.3 + (fbm(X / 26, Z / 26, 61) - 0.5) * 0.35
snow_ += 0.12 * sstep(40, 110, h)
snow_ = np.clip(snow_, 0, 1)
openk = np.clip(0.62 - wide * 0.055 - fine * 0.16, 0, 1)
tintk = fbm(X / 70, Z / 70, 71)

# ---------------------------------------------------------------- mesh
rr = random.Random(5)
verts = np.stack([X.ravel(), -Z.ravel(), h.ravel()], 1)
q = flat[:-1, :-1].ravel()
faces = np.stack([q, q + 1, q + N + 1, q + N], 1)
cx, cz, ch = X.ravel()[faces].mean(1), Z.ravel()[faces].mean(1), h.ravel()[faces].mean(1)
keep = (np.maximum(np.abs(cx), np.abs(cz)) > 143) & (np.hypot(cx, cz) < SPAN - 6)
# nobody ever stands behind them: drop what faces away from every camera in town
p0, p1, p3 = verts[faces[:, 0]], verts[faces[:, 1]], verts[faces[:, 3]]
nr = np.cross(p1 - p0, p3 - p0)
nr *= np.sign(nr[:, 2:3])
seen = np.zeros(len(faces), bool)
c3 = np.stack([cx, -cz, ch], 1)
for a in range(16):
    for zc in (70, 130):
        cam = np.array([math.cos(a / 16 * math.tau) * 115, math.sin(a / 16 * math.tau) * 115, zc])
        seen |= ((cam - c3) * nr).sum(1) > -0.02 * np.linalg.norm(nr, axis=1) * np.linalg.norm(cam - c3, axis=1)
sq = np.zeros((N + 1, N + 1), bool)
sq[1:N, 1:N] = seen.reshape(N - 1, N - 1)
for _ in range(3):  # a rim behind every crest, or the skyline frays
    sq[1:-1, 1:-1] = sq[1:-1, 1:-1] | sq[:-2, 1:-1] | sq[2:, 1:-1] | sq[1:-1, :-2] | sq[1:-1, 2:]
keep &= sq[1:N, 1:N].ravel()
faces = faces[keep]
used = np.unique(faces)
back = np.full(N * N, -1)
back[used] = np.arange(len(used))
me = bpy.data.meshes.new('range')
me.from_pydata(verts[used].tolist(), [], back[faces][:, ::-1].tolist())
me.update()
ob = obj(me, 'range')
if ob.data.polygons[0].normal.z < 0:
    ob.data.flip_normals()
# the part behind the runway carries the title screen: it keeps more detail
vg = ob.vertex_groups.new(name='w')
ph = np.abs(np.arctan2(verts[used][:, 0], verts[used][:, 1]))
rad_ = np.hypot(verts[used][:, 0], verts[used][:, 1])
wgt = np.clip(0.02 + 0.4 * sstep(0.75, 1.3, ph) + 0.25 * sstep(330, 460, rad_), 0, 1)
lv = np.round(wgt * 10).astype(int)
for L in range(11):
    ids = np.nonzero(lv == L)[0].tolist()
    if ids and L:
        vg.add(ids, L / 10, 'REPLACE')
target = 90000
m = ob.modifiers.new('d', 'DECIMATE')
m.ratio = target / tri_count(ob)
m.vertex_group = 'w'
m.vertex_group_factor = 0.06
m.use_collapse_triangulate = True
bake_mods(ob)
ob.vertex_groups.clear()
ob = decimate(ob, 34000)


def at(a, x, z):
    fx, fz = np.clip((x + SPAN) / dx, 0, N - 1.001), np.clip((z + SPAN) / dx, 0, N - 1.001)
    i, j = fx.astype(int), fz.astype(int)
    u, v = fx - i, fz - j
    return (a[j, i] * (1 - u) + a[j, i + 1] * u) * (1 - v) + (a[j + 1, i] * (1 - u) + a[j + 1, i + 1] * u) * v


me = ob.data
co = np.empty(len(me.vertices) * 3, np.float32)
me.vertices.foreach_get('co', co)
co = co.reshape(-1, 3)
li = np.empty(len(me.loops), np.int32)
me.loops.foreach_get('vertex_index', li)
col = np.stack([at(snow_, co[:, 0], -co[:, 1]), at(openk, co[:, 0], -co[:, 1]), at(tintk, co[:, 0], -co[:, 1]), np.ones(len(co))], 1).astype(np.float32)
paint(ob, tile('plain'), 0xffffff)
me.color_attributes['Col'].data.foreach_set('color', col[li].ravel())
smooth(ob, 180)

# ---------------------------------------------------------------- where the far trees stand: gentle ground, in drifts of forest
trees = []
rng = random.Random(77)
tries = 0
while len(trees) < 400 * 3 and tries < 60000:
    tries += 1
    a = rng.uniform(-math.pi, math.pi)
    if abs(a) > 1.1 and rng.random() < 0.72:
        continue
    r = 152 + 150 * rng.random() ** 1.5
    x, z = math.sin(a) * r, -math.cos(a) * r
    if max(abs(x), abs(z)) < 153:
        continue
    if abs(x) < 17 and z < 0:
        continue
    X1, Z1 = np.array([x]), np.array([z])
    y, s = float(at(h, X1, Z1)[0]), float(at(slope, X1, Z1)[0])
    if s > 0.72 or y > 52:
        continue
    if float(fbm(X1 / 38, Z1 / 38, 91, 3)[0]) < 0.47 + 0.1 * (y - 20) / 30:
        continue
    if any((trees[k] - x) ** 2 + (trees[k + 2] - z) ** 2 < 4.4 ** 2 for k in range(0, len(trees), 3)):
        continue
    trees += [round(x, 1), round(y, 1), round(z, 1)]
print('NOTE trees', len(trees) // 3)
ob['trees'] = trees
np.save(os.path.join(ROOT, 'shots', 'far', 'height.npy'), h.astype(np.float32))
lean_export('far_mountains', [ob], 1 / 8, normals=False, uvs=False)

if 'nosheet' not in ARGS:
    c2 = ob.copy()
    c2.data = ob.data.copy()
    link(c2)
    ob.hide_render = True
    rock, sn = np.array(lin(0x51618f)), np.array(lin(0xe9f1fb))
    kk = sstep(0.35, 0.6, col[:, :1])
    cc = (rock * (1 - kk) + sn * kk) * (0.45 + 0.55 * col[:, 1:2])
    a4 = np.ones((len(co), 4), np.float32)
    a4[:, :3] = cc
    c2.data.color_attributes['Col'].data.foreach_set('color', a4[li].ravel())
    # as the title camera sees it, a bit higher so the sky shows
    sc = bpy.context.scene
    cd = bpy.data.cameras.new('c')
    cam = link(bpy.data.objects.new('c', cd))
    sc.camera = cam
    cd.sensor_fit = 'VERTICAL'
    cd.angle = math.radians(24)
    cd.clip_end = 3000
    sc.world.use_nodes = True
    s1 = bpy.data.lights.new('s', 'SUN')
    s1.energy = 3.5
    s1.color = lin(0xdce8ff)
    so = link(bpy.data.objects.new('s', s1))
    so.rotation_euler = deg(50, 0, 66)
    bg = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (*lin(0x3a62a8), 1)
    bg.inputs[1].default_value = 0.6
    sc.render.resolution_x, sc.render.resolution_y = 1400, 500
    sc.cycles.samples = 32
    for i, yaw in enumerate((0, 180)):
        cam.location = (0, -93 if i == 0 else 93, 49.5)
        cam.rotation_euler = deg(90 - 4, 0, yaw)
        sc.render.filepath = os.path.join(ROOT, 'shots', 'far', f'range_{i}.png')
        bpy.ops.render.render(write_still=True)
