"""Era 4, The World: the island is the world. Santa's orbit runs into a customs barrier."""
from erakit import *

_r = Vector((math.cos(math.radians(CAM_AZ)), math.sin(math.radians(CAM_AZ)), 0))
start(4, TARGET + _r * 0.2 + Vector((0, 0, 0.72)), 20.3)
C = Vector((0, 0, 0.7))
RG = 6.15
bpy.context.view_layer.update()


_dir = cam_dir()
_right = Vector((math.cos(math.radians(CAM_AZ)), math.sin(math.radians(CAM_AZ)), 0))
_up = _right.cross(_dir) * -1
_up = _up if _up.z > 0 else -_up


def axis(clock, near):
    """A direction from the middle of the ball: clock = degrees from the top of the picture, + to the right; near = degrees tipped toward us."""
    a, b = math.radians(clock), math.radians(near)
    return (_right * math.sin(a) + _up * math.cos(a)) * math.cos(b) + _dir * math.sin(b)


def put(ob, clock, near, up=0.0, spin=0.0, s=1.0, lean=1.1):
    """Stand a model on the ball with its front to us."""
    n0 = axis(clock, near)
    n = (n0 + _up * lean).normalized()             # they stand up for the picture, whatever the globe says
    front = (_dir - n * _dir.dot(n)).normalized()
    m = Matrix((n.cross(front) * -1, -front, n)).transposed()
    if m.determinant() < 0:
        m = Matrix((n.cross(front), -front, n)).transposed()
    bpy.context.view_layer.update()
    ob.matrix_world = Matrix.Translation(C + n0 * (RG + up)) @ m.to_4x4() @ Matrix.Rotation(math.radians(spin), 4, 'Z') @ Matrix.Scale(s, 4) @ ob.matrix_world
    return ob


# the ball: sea, land in slabs, ice on top
sites = [(-46, 14, 24), (44, 12, 27), (88, 14, 24), (-92, 14, 22), (-128, 24, 20), (30, 58, 21), (-62, 52, 17), (150, 40, 20), (120, 66, 12), (-160, 60, 13)]
pole = axis(0, 20)


def smooth01(x):
    x = max(0, min(1, x))
    return x * x * (3 - 2 * x)


g = ball(1, sub=8)
SEA, SEA2, GRASS, SAND, SNOW = (np.array(lin(c)) for c in (0x2f86e2, 0x5cbcf6, 0x55b85e, 0xeec46a, 0xf3f7ff))
places = [(axis(c_, q_), w) for c_, q_, w in sites]


def land(n):
    k = max(1 - math.degrees(math.acos(max(-1, min(1, n.dot(a_))))) / w for a_, w in places)
    return k + 0.40 * noise.noise(n * 2.6 + Vector((3, 1, 0))) + 0.17 * noise.noise(n * 6) - 0.045


def ice(n):
    return (math.degrees(math.asin(max(-1, min(1, n.dot(pole))))) + 9 * noise.noise(n * 3.1) + 3 * noise.noise(n * 8) - 60.5) / 30


def snap(n, f, edge=0.0105):
    """Points close to a border move onto it, so the coast is a line and not a saw."""
    v0 = f(n)
    if abs(v0) > 0.12:
        return n
    e1 = n.orthogonal().normalized()
    e2 = n.cross(e1)
    h = 1e-3
    g1, g2 = (f((n + e1 * h).normalized()) - v0) / h, (f((n + e2 * h).normalized()) - v0) / h
    q = g1 * g1 + g2 * g2
    if q < 1e-6 or abs(v0) / math.sqrt(q) > edge:
        return n
    return (n - (e1 * g1 + e2 * g2) * (v0 / q)).normalized()


me = g.data
N = [snap(snap(v.co.normalized(), land), ice) for v in me.vertices]
LA, IC = np.array([land(n) for n in N]), np.array([ice(n) for n in N])
warm = np.array([smooth01(0.5 + 2.4 * noise.noise(n * 1.5 + Vector((5, 5, 1)))) for n in N])
wave = np.array([smooth01(0.5 + noise.noise(n * 4)) * 0.4 for n in N])
for v, n, l_, i_ in zip(me.vertices, N, LA, IC):
    v.co = n * (RG + max(0.24 * smooth01(l_ / 0.06), 0.5 * smooth01(i_ / 0.05)) + 0.05 * noise.noise(n * 5))
tri = np.array([p.vertices[:] for p in me.polygons])
kind = np.where(IC[tri].mean(1) > 0, 2, np.where(LA[tri].mean(1) > 0, 1, 0))


def sm(x):
    x = np.clip(x, 0, 1)
    return (x * x * (3 - 2 * x))[..., None]


vt = tri.ravel()
kl = np.repeat(kind, 3)[:, None]
sea = SEA + (SEA2 - SEA) * np.maximum(wave[vt][:, None], sm((LA[vt] + 0.13) / 0.12))
grass = GRASS + (SAND - GRASS) * warm[vt][:, None]
grass = SAND * 1.08 + (grass - SAND * 1.08) * sm((LA[vt] - 0.05) / 0.03)
col3 = np.where(kl == 2, SNOW, np.where(kl == 1, grass, sea))
me.update()
g.location = C
smooth(g, 180)
paint(g, surface('T_plain'), 0x3f9bea)
g.data.color_attributes['Col'].data.foreach_set('color', np.hstack([col3, np.ones((len(col3), 1))]).astype(np.float32).ravel())
for nm in ('T_land', 'T_ice_cap'):               # own numbers for the pen: coast and snow line
    g.data.materials.append(surface(nm))
me.polygons.foreach_set('material_index', kind.astype(np.int32))
g.name = 'globe'
# ice that hangs off the cap
rng = random.Random(3)
ic = []
e1 = pole.cross(_dir).normalized()
e2 = pole.cross(e1)
for i in range(120):
    a = rng.random() * math.tau
    n = None
    for lat in range(75, 45, -1):               # walk down to the edge of the snow
        q = pole * math.sin(math.radians(lat)) + (e1 * math.cos(a) + e2 * math.sin(a)) * math.cos(math.radians(lat))
        if lat + 9 * noise.noise(q * 3.1) + 3 * noise.noise(q * 8) < 60.6:
            break
        n = q
    if n is None or n.dot(_dir) < 0.05:
        continue
    L = rng.uniform(0.3, 1.0)
    ic.append(lathe([(0.0, -L), (0.05, -L * 0.6), (0.11, 0), (0.0, 0.2)], 8, tuple(C + n * (RG + 0.36)), name='icicle'))
P(join(ic, 'icicles'), 0xbfe4ff, 'ice')


# landmarks ----------------------------------------------------------------
def pagoda():
    b = [P(box(2.3, 2.3, 0.3, (0, 0, 0.15), bevel=0.05), 0xcfc7bd)]
    z = 0.3
    for i in range(4):
        w = 1.7 - 0.3 * i
        b.append(P(box(w, w, 0.75, (0, 0, z + 0.37), bevel=0.03), 0xe04a3a))
        b.append(P(box(w * 0.42, w + 0.05, 0.42, (0, 0, z + 0.36), bevel=0.02), 0xffd98a, 'glow1'))
        rw = w * 0.98
        n = 4
        prof = [(rw * 1.12, 0.0), (rw * 0.8, 0.1), (rw * 0.55, 0.32), (rw * 0.4, 0.5)]
        vs, fs = [], []
        for r_, zz in prof:
            for k in range(4):
                for t in range(6):
                    a0, a1 = math.pi / 4 + k * math.pi / 2, math.pi / 4 + (k + 1) * math.pi / 2
                    p0, p1 = Vector((math.cos(a0), math.sin(a0), 0)), Vector((math.cos(a1), math.sin(a1), 0))
                    q = p0.lerp(p1, t / 6) * r_
                    lift = (abs(t / 6 - 0.5) * 2) ** 3 * 0.22 if zz < 0.2 else 0
                    vs.append((q.x, q.y, z + 0.72 + zz + lift))
        m = 24
        for j in range(len(prof) - 1):
            for k in range(m):
                fs.append((j * m + k, j * m + (k + 1) % m, (j + 1) * m + (k + 1) % m, (j + 1) * m + k))
        fs.append(tuple(range((len(prof) - 1) * m, len(prof) * m)))
        roof = mod(raw(vs, fs, 'r', angle=30), 'SOLIDIFY', thickness=0.09, offset=-1)
        b.append(P(roof, 0x2a8f8a))
        z += 1.02
    b.append(P(lathe([(0.12, 0), (0.05, 0.3), (0.12, 0.45), (0.02, 0.95)], 12, (0, 0, z + 0.1)), 0xf5b83a, 'gold'))
    return join(b, 'pagoda')


def pyramid():
    b = []
    for i in range(7):
        w = 3.4 - i * 0.48
        b.append(P(box(w, w, 0.36, (0, 0, 0.17 + i * 0.34), bevel=0.05), 0xf0c878 if i % 2 else 0xe5b862))
    b.append(P(lathe([(0.35, 0), (0.0, 0.42)], 4, (0, 0, 2.5), (0, 0, math.pi / 4)), 0xf5b83a, 'gold'))
    b.append(P(box(0.5, 0.2, 0.62, (0, -1.68, 0.4), bevel=0.04), 0x7a5636))
    return join(b, 'pyramid')


def windmill():
    b = [P(lathe([(0.95, 0), (0.7, 1.4), (0.58, 2.3), (0.66, 2.35), (0.6, 2.5)], 10), 0xfaf3e6), P(ball(0.62, (0, 0, 2.5), (1, 1, 0.85)), 0xc8503a), P(box(0.45, 0.3, 0.75, (0, -0.86, 0.4), bevel=0.05), 0x3a6ad8), P(torus(0.78, 0.07, (0, 0, 1.2), seg=24, ring=8), 0xc8503a)]
    hub = Vector((0, -0.75, 2.45))
    b.append(P(cyl(0.12, 0.5, tuple(hub + Vector((0, 0.1, 0))), (math.pi / 2, 0, 0), seg=12), 0x8a5a38))
    for k in range(4):
        a = math.radians(24 + 90 * k)
        s = [P(box(0.09, 0.08, 1.9, (0, 0, 0.95), bevel=0.02), 0x8a5a38), P(box(0.5, 0.05, 1.35, (0.28, 0, 1.15), bevel=0.02), 0xfff6e6)] + [P(box(0.52, 0.09, 0.05, (0.28, 0, 0.55 + 0.3 * i), bevel=0.01), 0x8a5a38) for i in range(5)]
        s = join(s, 'sail')
        s.data.transform(Matrix.Translation(hub + Vector((0, -0.12, 0))) @ Matrix.Rotation(a, 4, 'Y'))
        b.append(s)
    return join(b, 'windmill')


def towers():
    b = []
    for x, y, w, h, c, k in ((0, 0.1, 0.95, 3.9, 0x4a78c8, 0), (1.0, 0.25, 0.85, 2.7, 0xd88a5a, 1), (-0.98, 0.15, 0.8, 3.1, 0x6a5ab8, 2), (0.55, -0.85, 0.8, 1.7, 0x3aa89a, 3), (-0.55, -0.85, 0.75, 2.1, 0xe0b050, 4)):
        b.append(P(box(w, w, h, (x, y, h / 2), bevel=0.05), c))
        for i in range(int(h / 0.36) - 1):
            for sx in (-0.26, 0, 0.26):
                if (i * 7 + int(sx * 10) + k * 3) % 5 != 1:
                    b.append(P(box(w * 0.18, w + 0.03, 0.17, (x + sx * w, y, 0.36 + i * 0.36), bevel=0.01, seg=1), 0xffe29a, 'glow1'))
                    b.append(P(box(w + 0.03, w * 0.18, 0.17, (x, y + sx * w, 0.36 + i * 0.36), bevel=0.01, seg=1), 0xffe29a, 'glow1'))
        b.append(P(box(w * 1.04, w * 1.04, 0.14, (x, y, h + 0.03), bevel=0.06), 0xf3f7ff))
    b.append(P(box(0.6, 0.6, 0.5, (0, 0.1, 4.15), bevel=0.05), 0x5a88d8))
    b.append(P(cyl(0.05, 1.3, (0, 0.1, 5.0), r2=0.015, seg=8), 0xd9dfe8))
    b.append(P(ball(0.09, (0, 0.1, 5.65), sub=2), 0xff4a3a, 'glow3'))
    return join(b, 'towers')


def palms():
    b = [P(ball(1.55, (0, 0, -0.1), (1.15, 1, 0.24)), 0xf6d88a)]
    r_ = random.Random(2)
    for x, y, h, lean in ((-0.45, 0.1, 2.3, -0.6), (0.4, 0.3, 2.9, 0.55)):
        top = Vector((x + lean, y, h))
        b.append(P(tube([(x, y, 0.1), (x + lean * 0.25, y, h * 0.5), tuple(top)], lambda u: 0.15 - 0.05 * u, 10, 16), 0xb07a48))
        for k in range(8):
            a = k / 8 * math.tau + 0.2
            d_ = Vector((math.cos(a), math.sin(a), 0))
            f = tube([tuple(top), tuple(top + d_ * 0.55 + Vector((0, 0, 0.28))), tuple(top + d_ * 1.15 + Vector((0, 0, -0.25)))], lambda u: (0.26 * math.sin(math.pi * min(1, u * 0.9 + 0.1)) + 0.01, 0.035), 8, 12)
            b.append(P(f, 0x35a552 if k % 2 else 0x2c9148))
        for k in range(3):
            b.append(P(ball(0.13, tuple(top + Vector((math.cos(k * 2.1) * 0.16, math.sin(k * 2.1) * 0.16, -0.12))), sub=2), (0xd8263a, 0xf5b83a, 0x3a6ad8)[k]))
    b.append(P(cyl(0.05, 1.3, (0.05, -0.75, 0.75), seg=8), 0xfff6ee))
    um = lathe([(0.85, 0), (0.5, 0.26), (0, 0.38)], 16, (0.05, -0.75, 1.25))
    P(um, 0xff5a6a)
    shade(um, lambda co, no, col: lin(0xff5a6a) if int((math.atan2(co.y, co.x) + math.pi) / math.tau * 8) % 2 else lin(0xfff6ee))
    b.append(um)
    return join(b, 'palms')


def igloo():
    """Blocks of snow, a tunnel, a light inside."""
    b = [P(ball(1.18, (0, 0, 0), sub=3), 0xcfe6fb)]
    for j in range(5):
        th0, th1 = j / 5 * math.pi / 2, (j + 1) / 5 * math.pi / 2
        n = max(4, int(15 * math.cos((th0 + th1) / 2)))
        for i in range(n):
            a = (i + 0.5 * (j % 2)) / n * math.tau
            t = (th0 + th1) / 2
            w = 1.25 * math.cos(t) * math.tau / n * 0.94
            o = box(w, 0.3, 0.36, bevel=0.07, seg=3)
            o.matrix_world = Matrix.Translation((math.cos(a) * math.cos(t) * 1.2, math.sin(a) * math.cos(t) * 1.2, math.sin(t) * 1.2)) @ Matrix.Rotation(a + math.pi / 2, 4, 'Z') @ Matrix.Rotation(t, 4, 'X')
            b.append(P(o, (0xf6faff, 0xe4f0fd, 0xffffff)[(i + j) % 3]))
    b.append(P(cyl(0.36, 0.3, (0, 0, 1.2), seg=20, bevel=0.1), 0xf6faff))
    for i in range(7):
        a = math.pi * (i + 0.5) / 7
        o = box(0.36, 0.95, 0.27, bevel=0.07, seg=3)
        o.matrix_world = Matrix.Translation((math.cos(a) * 0.62, -1.45, math.sin(a) * 0.68)) @ Matrix.Rotation(math.pi / 2 - a, 4, 'Y')
        b.append(P(o, (0xf6faff, 0xe4f0fd)[i % 2]))
    b.append(P(cyl(0.56, 0.5, (0, -1.55, 0), (math.pi / 2, 0, 0), seg=24, bevel=0.02), 0xffb04a, 'glow3'))
    return join(b, 'igloo')


put(towers(), 33, 10, 0.05, 14, 0.95)
put(pagoda(), 63, 12, 0.0, 20, 0.92, 1.6)
put(windmill(), -35, 11, 0.05, 14, 1.12)
put(pyramid(), -66, 16, -0.1, -24, 1.0, 1.6)
put(palms(), 80, 34, 0.0, 0, 0.75, 1.6)
put(igloo(), -3, 16, 0.42, 14, 1.15)
for c_, q_, h_, k_ in ((-19, 12, 2.0, 'pine_a'), (13, 24, 1.6, 'pine_b'), (16, 8, 2.1, 'pine_a'), (-15, 32, 1.4, 'pine_b')):
    put(tree((0, 0, 0), h_, k_, int(c_ + 40)), c_, q_, 0.36)
for c_, q_ in ((50, 36), (42, 46), (-50, 40), (-60, 44), (-116, 26), (-122, 34)):
    put(P(ball(0.34, (0, 0, 0.3), (1, 1, 1.25), sub=3), 0x3c9a4c), c_, q_, 0.18)
# national airspace has opinions
rd = [P(cyl(0.3, 0.9, (0, 0, 0.45), r2=0.2, seg=16), 0x8d97ab), P(lathe([(0.0, 0), (0.45, 0.1), (0.85, 0.42), (0.8, 0.44), (0.4, 0.16), (0, 0.07)], 28, (0, -0.1, 1.15), (0.9, 0.5, 0)), 0xf0f2f6), P(ball(0.12, (0.3, -0.62, 1.62), sub=2), 0xff4a3a, 'glow3')]
put(join(rd, 'radar'), -20, 40, 0.3, 0, 0.7)
# somebody in the sea who was not consulted
wh = [P(ball(0.8, (0, 0, 0), (1.5, 0.9, 0.62)), 0x4a62b8), P(tube([(-0.9, 0, 0.1), (-1.5, 0, 0.35), (-1.7, 0, 0.75)], lambda u: 0.34 - 0.2 * u, 12, 12), 0x4a62b8), P(ball(0.42, (-1.72, 0, 0.85), (0.5, 1.3, 0.22)), 0x4a62b8), P(ball(0.07, (0.85, -0.55, 0.2), sub=2), 0x23242c),
      P(tube([(0.35, 0, 0.4), (0.35, 0, 0.9), (0.62, 0, 1.12), (0.8, 0, 0.9)], 0.06, 8, 12), 0xdff2ff), P(tube([(0.35, 0, 0.4), (0.35, 0, 0.9), (0.08, 0, 1.12), (-0.1, 0, 0.9)], 0.06, 8, 12), 0xdff2ff)]
put(join(wh, 'whale'), 10, 80, -0.1, -10, 0.8, 1.3)

# the route: a ring of lights round the world, and a customs barrier across it
RT = 9.0
ta = Matrix.Rotation(math.radians(CAM_AZ), 3, 'Z') @ Matrix.Rotation(math.radians(-14), 3, 'Y') @ Matrix.Rotation(math.radians(6), 3, 'X')


def orbit(deg_, r_=RT):
    a = math.radians(deg_ - 90)
    return C + Vector((0, 0, 0.4)) + ta @ Vector((math.cos(a) * r_, math.sin(a) * r_, 0))


beads = []
for i in range(0, 360, 5):
    if 0 < (i + 34) % 360 < 86:
        continue
    beads.append(P(ball(0.13, tuple(orbit(i)), sub=2), 0xffd34d, 'glow3'))
join(beads, 'route')
trace([orbit(a) for a in range(-180, 181, 3)], 'center')


def on_orbit(deg_, up=0.0, side=1):
    p, q = orbit(deg_), orbit(deg_ + 1)
    f = (q - p).normalized()
    u = (ta @ Vector((0, 0, 1))).normalized()
    s_ = f.cross(u).normalized()
    u = s_.cross(f)
    # model front is -Y: -Y = f
    return Matrix.Translation(p + u * up) @ Matrix((f.cross(u) * -side, -f, u)).transposed().to_4x4()


def ride(a, deg_, up=0.0, s=1.0, side=1):
    ob = a.ob if isinstance(a, Actor) else a
    bpy.context.view_layer.update()
    ob.matrix_world = on_orbit(deg_, up, side) @ Matrix.Scale(s, 4) @ ob.matrix_world
    return ob


ride(sleigh(scale=1.0), -23, -0.9, 1.85)
ride(santa('sit', scale=1.0, loc=(0, 0.15, 0.42), more={'armL': (-1.9, 0, 0.5), 'foreL': (-0.9, 0, 0), 'head': (-0.1, 0.3, 0)}), -23, -0.9, 1.85)
ride(deer('lead', {'f1L': (-0.2, 0, 0), 'neck': (0, 0.2, 0), 'lidL': (0.4, 0, 0)}, scale=1.0), 6, -0.9, 1.75)
# barrier
b = [P(box(1.1, 1.1, 0.24, (1.9, 0, -0.1), bevel=0.05), 0xd9dfe8), P(box(0.95, 0.95, 1.7, (1.9, 0, 0.85), bevel=0.06), 0x3a6ad8), P(box(0.6, 1.0, 0.65, (1.9, 0, 1.15), bevel=0.03), 0xffe29a, 'glow1'), P(box(1.25, 1.25, 0.2, (1.9, 0, 1.8), bevel=0.08), 0xf3f7ff),
     P(cyl(0.12, 1.1, (1.15, 0, 0.45), seg=14), 0xd8dde6)]
arm = box(3.4, 0.17, 0.24, bevel=0.04)
densify(arm, 0.14)
P(arm, 0xffffff)
stripes(arm, 0xe02a3c, 0xffffff, 6, axis=0)
arm.location = (-0.5, 0, 0.95)
b.append(arm)
b.append(P(cyl(0.42, 0.1, (-0.5, -0.0, 1.35), (math.pi / 2, 0, 0), seg=8, bevel=0.02), 0xe02a3c))
b.append(P(box(0.52, 0.16, 0.14, (-0.5, 0, 1.35), bevel=0.02), 0xffffff))
ride(join(b, 'customs'), 38, -0.5, 1.2, -1)
trace([C - _up * 8.3, C + _up * 9.6], 'center')
trace([C - _right * 9.1, C + _right * 9.3], 'center')
for q_ in (-30, 0, 30):
    ring(C + _up * RG * math.sin(math.radians(q_)), RG * math.cos(math.radians(q_)), tuple(_up + _dir * 0.35), 'thin', 0, 360)
_a = Vector((math.cos(math.radians(CAM_AZ)), math.sin(math.radians(CAM_AZ)), 0))
dim(C - _a * RG, C + _a * RG, Vector((0, 0, -8.6)))
finish()
