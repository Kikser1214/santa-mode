"""
Santa's dog: a copper husky with something else in the family. One ear up, one ear that gave up, one blue eye and
one brown one that do not look at the same thing, a tongue that never fits, a tail like a feather duster.

    node tools/art.mjs life_dog          build, bake, export
    node tools/art.mjs life_dog fast     shape and paint of the high model only (shots/art/life_dog_high.png)

Nodes: rig (skeleton), dog (skinned, one baked 512 atlas). Shoulder height 0.66 m, front +Z in the game.
"""
from life import *

reset()
FAST = 'fast' in args()

# ================================================================== skeleton (game space)
J = {
    'hips': (0, 0.56, -0.27), 'chest': (0, 0.57, -0.02), 'neck': (0, 0.68, 0.22), 'head': (0, 0.86, 0.34),
    'jaw': (0, 0.835, 0.42), 'tongue': (0.012, 0.822, 0.55), 'tongue2': (0.03, 0.812, 0.64),
    'earL': (0.105, 1.02, 0.31), 'earL2': (0.128, 1.13, 0.30), 'earR': (-0.105, 1.02, 0.31), 'earR2': (-0.150, 1.10, 0.31),
    'lidL': (0.078, 0.985, 0.468), 'lidR': (-0.078, 0.985, 0.468),
    'tail1': (0, 0.66, -0.40), 'tail2': (0, 0.79, -0.50), 'tail3': (0, 0.94, -0.50), 'tail4': (0, 1.04, -0.40),
}
PAR = {'hips': 'root', 'chest': 'hips', 'neck': 'chest', 'head': 'neck', 'jaw': 'head', 'tongue': 'jaw', 'tongue2': 'tongue',
       'earL': 'head', 'earL2': 'earL', 'earR': 'head', 'earR2': 'earR', 'lidL': 'head', 'lidR': 'head',
       'tail1': 'hips', 'tail2': 'tail1', 'tail3': 'tail2', 'tail4': 'tail3'}
for S, s in (('L', 1), ('R', -1)):
    J.update({'arm' + S: (s * 0.125, 0.50, 0.15), 'fore' + S: (s * 0.135, 0.32, 0.105), 'paw' + S: (s * 0.135, 0.075, 0.135),
              'thigh' + S: (s * 0.115, 0.50, -0.29), 'shin' + S: (s * 0.14, 0.33, -0.19), 'hock' + S: (s * 0.135, 0.19, -0.355), 'foot' + S: (s * 0.135, 0.06, -0.325)})
    PAR.update({'arm' + S: 'chest', 'fore' + S: 'arm' + S, 'paw' + S: 'fore' + S, 'thigh' + S: 'hips', 'shin' + S: 'thigh' + S, 'hock' + S: 'shin' + S, 'foot' + S: 'hock' + S})
J['toy'] = (0, 0.822, 0.60)
PAR['toy'] = 'jaw'
BONES = [('root', None, (0, 0, 0))]
todo = list(PAR)
while todo:
    for n in list(todo):
        if any(b[0] == PAR[n] for b in BONES):
            BONES.append((n, PAR[n], J[n]))
            todo.remove(n)

# ================================================================== materials of the high model
M_FUR = hmat('fur', 0.95, bump=0.0022, scale=300, stretch=(1, 1, 1), mottle=0.14, mottle_scale=11)
M_NOSE = hmat('nose', 0.28, bump=0.0012, scale=420, kind='voronoi')
M_WET = hmat('wet', 0.22)
M_EYE = hmat('eye', 0.06)
M_KNIT = hmat('collar', 0.75, bump=0.002, scale=260)
M_BELL = hmat('bell', 0.24, metal=1.0)

COPPER, DARK, CREAM, PALE = 0xd0722c, 0x7c3a1c, 0xf8ead0, 0xffffff
PINK = 0xf0768c


# ================================================================== body, fused
def leg_front(s):
    x = s * 0.135
    return [B(0.108, (s * 0.12, 0.50, 0.13), (0.72, 1.25, 1.0)),
            TB([(s * 0.125, 0.50, 0.15), (x, 0.32, 0.105), (x, 0.19, 0.12), (x, 0.06, 0.135)], lambda u: 0.082 - 0.030 * u + 0.012 * max(0, u - 0.8) * 5),
            B(0.068, (x, 0.05, 0.165), (1.05, 0.78, 1.25))] + [B(0.032, (x + i * 0.036, 0.036, 0.235 - abs(i) * 0.012), (0.95, 1, 1.25), sub=2) for i in (-1, 0, 1)]


def leg_back(s):
    x = s * 0.135
    return [B(0.145, (s * 0.115, 0.46, -0.27), (0.72, 1.25, 1.0)),
            TB([(s * 0.13, 0.45, -0.25), (s * 0.14, 0.33, -0.21), (x, 0.24, -0.30), (x, 0.19, -0.35)], lambda u: 0.098 - 0.048 * u),
            TB([(x, 0.20, -0.355), (x, 0.13, -0.345), (x, 0.055, -0.325)], lambda u: 0.047 - 0.004 * u),
            B(0.064, (x, 0.047, -0.295), (1.05, 0.76, 1.35))] + [B(0.031, (x + i * 0.035, 0.034, -0.222 - abs(i) * 0.012), (0.95, 1, 1.25), sub=2) for i in (-1, 0, 1)]


torso = [
    TB([(0, 0.58, -0.40), (0, 0.585, -0.30), (0, 0.575, -0.12), (0, 0.575, 0.06), (0, 0.60, 0.20), (0, 0.68, 0.27)],
       lambda u: 0.125 + 0.055 * math.sin(min(1, u * 1.15) * math.pi * 0.62), seg=20, steps=24),
    B(0.19, (0, 0.555, 0.10), (0.98, 1.08, 1.05)), B(0.15, (0, 0.57, -0.29), (1.1, 1.05, 1.1)),
    TB([(0, 0.62, 0.16), (0, 0.74, 0.25), (0, 0.87, 0.31)], lambda u: 0.165 - 0.035 * u),
    B(0.125, (0, 0.60, 0.27), (0.95, 1.2, 0.8)),                     # the chest he is so proud of
]
for s in (1, -1):
    torso += leg_front(s) + leg_back(s)

# head: broad skull, short happy muzzle, cheeks
skull = [
    B(0.17, (0, 0.945, 0.345), (1.06, 0.95, 0.98)),
    B(0.10, (0, 1.0, 0.40), (1.25, 0.8, 0.9)),
    B(0.075, (0.105, 0.875, 0.37), (0.9, 1.1, 1.0)), B(0.075, (-0.105, 0.875, 0.37), (0.9, 1.1, 1.0)),
    TB([(0, 0.915, 0.44), (0, 0.90, 0.54), (0, 0.895, 0.615)], lambda u: 0.092 - 0.026 * u, seg=18),
    B(0.052, (0.036, 0.872, 0.605), (1, 0.85, 1.0)), B(0.052, (-0.036, 0.872, 0.605), (1, 0.85, 1.0)),
]
base = remesh(join(torso + skull, 'body'), 0.010, 5, 0.6)

TAIL = [(0, 0.63, -0.38), (0, 0.76, -0.50), (0, 0.92, -0.53), (0, 1.05, -0.43), (0.01, 1.07, -0.30)]
tail = TB(TAIL, lambda u: 0.052 + 0.058 * math.sin(min(1, u * 1.05) * math.pi * 0.85), seg=16, steps=24)
base = remesh(join([base, tail], 'body'), 0.010, 2, 0.5)


def zones(x, y, z):
    """Soft masks for the parts of him that have their own fur."""
    head = sstep(0.80, 0.88, y) * sstep(0.12, 0.22, z)
    muzzle = sstep(0.42, 0.50, z) * sstep(0.78, 0.82, y)
    legs = 1 - sstep(0.30, 0.42, y)
    tl = sstep(-0.36, -0.43, z) * sstep(0.58, 0.66, y)
    tl = np.maximum(tl, sstep(0.80, 0.88, y) * (1 - sstep(-0.12, 0.0, z)))
    ruff = np.exp(-(((y - 0.68) / 0.13) ** 2 + ((z - 0.24) / 0.15) ** 2))
    return head, muzzle, legs, tl, ruff


def flow(x, y, z):
    head, muzzle, legs, tl, ruff = zones(x, y, z)
    f = np.stack([x * 0.6, np.full_like(x, -0.45), np.full_like(x, -1.0)], -1)
    f = f * (1 - legs[:, None]) + np.stack([x * 0, np.full_like(x, -1.0), np.full_like(x, -0.15)], -1) * legs[:, None]
    r = np.stack([np.sign(x) * 0.35, np.full_like(x, -1.0), sstep(0.2, 0.3, z) * 0.5 - 0.3], -1)
    f = f * (1 - ruff[:, None]) + r * ruff[:, None]
    h = np.stack([x * 3.0, (y - 0.93) * 1.2 - 0.1, np.full_like(x, -1.0)], -1)
    f = f * (1 - head[:, None]) + h * head[:, None]
    # along the tail: tangent of its circle
    cy, cz = 0.90, -0.36
    t = np.stack([x * 4, -(z - cz), (y - cy)], -1)
    return f * (1 - tl[:, None]) + t * tl[:, None] * 4


def size(x, y, z):
    head, muzzle, legs, tl, ruff = zones(x, y, z)
    return 0.021 + 0.010 * ruff + 0.012 * tl - 0.009 * legs - 0.006 * head - 0.004 * muzzle


def keep(x, y, z):
    head, muzzle, legs, tl, ruff = zones(x, y, z)
    k = np.ones_like(x)
    k *= 1 - sstep(0.44, 0.50, z) * sstep(0.79, 0.83, y)                       # short hair on the muzzle
    k *= sstep(0.10, 0.17, y)                                                 # and on the paws
    k *= 1 - 0.9 * np.exp(-((np.abs(x) - 0.078) ** 2 + (y - 0.965) ** 2) / 0.0035) * (z > 0.40)
    return k


body_hi = fur(base, 2900, size, flow, keep, seed=3, voxel=0.0058, relax=2, stretch=2.7, stand=0.42)

# a few big locks that show against the sky: cheeks, chest, elbows, breeches, tail
rng = random.Random(4)
locks = []


def lock(a, d, L, r, curl=(0, -0.3, 0)):
    a, d, c = Vector(a), Vector(d).normalized(), Vector(curl)
    pts = [a - d * L * 0.25, a + d * L * 0.4 + c * L * 0.05, a + d * L * 0.8 + c * L * 0.25, a + d * L + c * L * 0.45]
    locks.append(dict(points=[P(*p) for p in pts], radius=lambda u, r=r: r * (1 - u) ** 0.7 + 0.001, flat=0.75))


for s in (1, -1):
    for i, (y, z, dy) in enumerate(((0.92, 0.36, 0.05), (0.87, 0.37, -0.25), (0.82, 0.355, -0.6))):
        lock((s * 0.145, y, z), (s * 1.0, dy, -0.55), 0.115 - 0.012 * i, 0.036)
    for i in range(4):
        lock((s * 0.15, 0.40 - i * 0.035, -0.335 - i * 0.005), (s * 0.2, -0.75, -0.8), 0.085, 0.026)
    lock((s * 0.14, 0.33, 0.055), (s * 0.15, -0.5, -1), 0.08, 0.022)
for i in range(9):
    a = (i - 4) / 4
    lock((a * 0.11, 0.60 - 0.05 * (1 - abs(a)) + rng.uniform(-0.02, 0.02), 0.345 - abs(a) * 0.07), (a * 0.5, -1.0, 0.45), 0.12, 0.034)
for i in range(5):
    lock((rng.uniform(-0.04, 0.04), 1.075 + rng.uniform(-0.01, 0.02), 0.36 - i * 0.03), (rng.uniform(-0.5, 0.5), 0.9, -0.5), 0.085, 0.024, (0, 0.1, -0.5))
for i in range(16):
    k = i / 15
    q = kit._catmull([Vector(p) for p in TAIL], 16)[i]
    ang = 2.4 * i
    out = Vector((math.sin(ang), math.cos(ang) * 0.7, math.cos(ang) * -0.7))
    fwd = (Vector(TAIL[min(4, int(k * 4) + 1)]) - Vector(TAIL[min(3, int(k * 4))])).normalized()
    lock(q + out * 0.06, out * 0.75 + fwd * 1.0, 0.13, 0.036, fwd * 0.4)
lock((0.0, 1.07, -0.28), (0.1, -0.35, 1), 0.13, 0.05)
body_hi = remesh(join([body_hi, strands(locks, seg=9, steps=8)], 'body_hi'), 0.0052, 2, 0.5)

# the eye sockets and the mouth line, pressed in
EYE = {1: (0.078, 0.965, 0.478), -1: (-0.078, 0.965, 0.478)}


def press(co, no):
    x, y, z = game(co)
    d = np.zeros(len(x))
    for s in (1, -1):
        ex, ey, ez = EYE[s]
        d -= 0.016 * np.exp(-(((x - ex) / 0.036) ** 2 + ((y - ey) / 0.036) ** 2 + ((z - ez) / 0.06) ** 2))
    d -= 0.007 * np.exp(-((x / 0.008) ** 2)) * sstep(0.56, 0.60, z) * sstep(0.83, 0.85, y) * (1 - sstep(0.885, 0.90, y))
    return d


sculpt(body_hi, press)


# ------------------------------------------------------------------ his coat
def coat(co, no):
    x, y, z = game(co)
    n1 = fbm(co, 9, 3, 1)
    n2 = fbm(co * np.array([1, 0.35, 0.6]), 34, 2, 7)
    ax = np.abs(x)
    c = cmix(COPPER, DARK, np.clip(sstep(0.60, 0.74, y + n1 * 0.05) * 0.85 * (1 - sstep(0.80, 0.86, y) * sstep(0.1, 0.2, z)), 0, 1))
    head = sstep(0.80, 0.87, y) * sstep(0.10, 0.20, z)
    # dark cap and a stripe down the nose, copper round it
    capk = head * sstep(0.985, 1.05, y + n1 * 0.02 - ax * 0.25)
    c = c * (1 - capk[:, None]) + cmix(DARK, COPPER, np.full(len(x), 0.12)) * capk[:, None]
    # cream: mask, brows, chest, belly, legs, underside of the tail
    cream = head * sstep(0.35, 0.42, z) * (1 - sstep(0.90, 0.935, y - ax * 0.55 + n1 * 0.01))
    cream = np.maximum(cream, head * np.exp(-(((ax - 0.062) / 0.034) ** 2 + ((y - 1.022) / 0.021) ** 2) ** 1.5) * (z > 0.38))
    cream = np.maximum(cream, sstep(0.42, 0.48, z) * sstep(0.80, 0.83, y) * (1 - sstep(0.012, 0.03, -ax + 0.030 + (y - 0.945) * 0.45)))
    cream = np.maximum(cream, sstep(0.24, 0.30, z + n1 * 0.05 - ax * 0.35) * (1 - sstep(0.78, 0.84, y)))
    cream = np.maximum(cream, 1 - sstep(0.40, 0.50, y + n1 * 0.06 + ax * 0.15))
    legs = 1 - sstep(0.24, 0.34, y + n1 * 0.05)
    cream = np.maximum(cream, legs)
    tl = np.maximum(sstep(-0.36, -0.43, z) * sstep(0.58, 0.66, y), sstep(0.80, 0.88, y) * (1 - sstep(-0.12, 0.0, z)))
    rad = np.hypot(y - 0.86, z + 0.34)
    cream_t = np.maximum(1 - sstep(0.12, 0.17, rad + n1 * 0.02), sstep(-0.40, -0.33, z) * sstep(0.9, 0.95, y))
    cream = cream * (1 - tl) + cream_t * tl
    cream = np.clip(cream, 0, 1)
    c = c * (1 - cream[:, None]) + np.array(lin(CREAM)) * cream[:, None]
    # one front sock is copper: he stepped out of the pattern
    sock = (x > 0.05) * (z > 0) * sstep(0.11, 0.15, y + n1 * 0.03) * (1 - sstep(0.30, 0.4, y))
    c = c * (1 - 0.9 * sock[:, None]) + np.array(lin(COPPER)) * 0.9 * sock[:, None]
    # streaks, and eye liner
    c *= (1 + 0.20 * n2 + 0.10 * n1)[:, None]
    for s in (1, -1):
        ex, ey, ez = EYE[s]
        k = np.exp(-(((x - ex) / 0.042) ** 2 + ((y - ey) / 0.040) ** 2) ** 2) * (z > 0.40)
        c = c * (1 - 0.92 * k[:, None]) + np.array(lin(0x3a2320)) * 0.92 * k[:, None]
    # lips, and grubby paws
    lip = sstep(0.44, 0.48, z) * (1 - sstep(0.838, 0.852, y)) * sstep(0.80, 0.82, y)
    c = c * (1 - lip[:, None]) + np.array(lin(0x4a2630)) * lip[:, None]
    return c


dress(body_hi, M_FUR, coat)

# ================================================================== loose parts
# nose
nose = remesh(join([B(0.035, (0, 0.924, 0.642), (1.25, 0.85, 0.85)), B(0.022, (0, 0.903, 0.645), (0.8, 1.1, 0.8)), B(0.03, (0, 0.918, 0.622), (1.0, 0.8, 0.9))]), 0.0035, 3)
sculpt(nose, lambda co, no: -0.010 * sum(np.exp(-((game(co)[0] - s * 0.020) ** 2 + (game(co)[1] - 0.918) ** 2) / 0.00010) for s in (1, -1)) * (game(co)[2] > 0.642))
dress(nose, M_NOSE, 0x2c2830)


# eyes: big, wet, not quite agreeing on a direction
def eyeball(s):
    ex, ey, ez = EYE[s]
    ob = B(0.037, (ex, ey, ez - 0.004), (1, 1.08, 0.8), sub=5)
    apply(ob)
    gx, gy = (0.010, 0.004) if s > 0 else (0.007, -0.005)               # where it looks: his left one wanders out
    iris = 0x5fc8ff if s > 0 else 0x8a4a1c

    def col(co, no):
        x, y, z = game(co)
        d = np.hypot(x - ex - gx, y - ey - gy)
        c = np.tile(np.array(lin(0xfffaf0)), (len(x), 1))
        k = 1 - sstep(0.0200, 0.0215, d)
        c = c * (1 - k[:, None]) + np.array(lin(iris)) * k[:, None] * (0.55 + 0.75 * sstep(0.004, 0.02, d))[:, None]
        k = 1 - sstep(0.0105, 0.0118, d)
        c = c * (1 - k[:, None]) + np.array(lin(0x14121a)) * k[:, None]
        k = 1 - sstep(0.0052, 0.0062, np.hypot(x - ex - gx + 0.008, y - ey - gy - 0.010))
        return c * (1 - k[:, None]) + k[:, None]
    return dress(ob, M_EYE, col)


eyes_hi = [eyeball(s) for s in (1, -1)]


def lid(s, sub):
    ex, ey, ez = EYE[s]
    ob = B(0.0405, (ex, ey, ez - 0.004), (1.02, 1.08, 0.88), sub=sub)
    return apply(ob)


lids_hi = [dress(lid(s, 4), M_FUR, lambda co, no: np.tile(np.array(lin(0x9a5226)), (len(co), 1))) for s in (1, -1)]


# ears: L stands, R folds over and has a bite out of it
def ear(pts, w, name, notch=False, voxel=0.005):
    n = 14
    q = kit._catmull([Vector(p) for p in pts], n)
    obs = []
    for i, p in enumerate(q):
        u = i / (n - 1)
        obs.append(B(max(0.012, w * (1 - u) ** 0.62), p, (1.0, 0.8, 0.34), sub=3))
    ob = remesh(join(obs, name), voxel, 3)
    if notch:
        c = B(0.026, (pts[-1][0] - 0.03, pts[-1][1] + 0.03, pts[-1][2]), sub=2)
        ob = remesh(cut(ob, c), voxel, 2)
    return ob


earL = ear([(0.098, 0.985, 0.31), (0.115, 1.06, 0.305), (0.128, 1.14, 0.30), (0.132, 1.225, 0.305)], 0.075, 'earL_hi')
earR = ear([(-0.098, 0.985, 0.31), (-0.125, 1.065, 0.305), (-0.158, 1.115, 0.325), (-0.198, 1.075, 0.375), (-0.212, 1.01, 0.405)], 0.074, 'earR_hi', True)


def ear_flow(x, y, z):
    s = np.sign(x)
    up = (x > 0) | (z < 0.33)
    return np.stack([s * 0.3, np.where(up, 1.0, -1.0), np.where(up, 0.0, 0.3)], -1)


ears_hi = []
for ob in (earL, earR):
    ob = fur(ob, 420, 0.012, ear_flow, seed=9, voxel=0.0045, relax=1, stretch=2.4, stand=0.25)
    # hollow of the ear: pink inside, only on the front of the standing one, on the back of the folded one

    def col(co, no, ob=ob):
        x, y, z = game(co)
        nz = -no[:, 1]
        c = cmix(DARK, 0x5a2a18, 0.5 + 0.5 * fbm(co, 30, 2, 3))
        if x.mean() > 0:
            u = (y - 0.99) / 0.2
            k = sstep(0.1, 0.5, nz) * (1 - sstep(0.030, 0.045, np.abs(x - (0.105 + 0.025 * u)) / np.clip(1.1 - u, 0.15, 1.2))) * sstep(0.0, 0.1, u) * (1 - sstep(0.75, 0.9, u))
            c = c * (1 - k[:, None]) + np.array(lin(0xe8a48a)) * k[:, None]
        return c
    ears_hi.append(dress(ob, M_FUR, col))

# lower jaw with teeth, and the tongue
jaw_hi = remesh(join([TB([(0, 0.838, 0.42), (0, 0.822, 0.52), (0, 0.825, 0.605)], lambda u: (0.062 - 0.018 * u, 0.030 - 0.004 * u), seg=16),
                      B(0.034, (0, 0.826, 0.60), (1.2, 0.7, 0.9))]), 0.0045, 3)


def jaw_col(co, no):
    x, y, z = game(co)
    top = sstep(0.3, 0.7, no[:, 2])
    c = cmix(CREAM, 0xb8505f, top)
    rim = np.exp(-((np.hypot(x / 1.0, 0) - 0.040) / 0.006) ** 2) * top
    return c * (1 - 0.8 * rim[:, None]) + np.array(lin(0x4a2630)) * 0.8 * rim[:, None]


dress(jaw_hi, M_WET, jaw_col)
tongue_hi = TB([(0.0, 0.846, 0.46), (0.006, 0.852, 0.54), (0.016, 0.846, 0.61), (0.036, 0.815, 0.655), (0.044, 0.765, 0.668), (0.046, 0.725, 0.664)],
               lambda u: (0.030 + 0.010 * math.sin(u * 2.6), 0.0095), seg=18, steps=28)
sculpt(tongue_hi, lambda co, no: -0.004 * np.exp(-(((game(co)[0] - np.interp(game(co)[2], (0.46, 0.61, 0.66), (0, 0.016, 0.04))) / 0.006) ** 2)))
dress(tongue_hi, M_WET, lambda co, no: cmix(PINK, 0xd8506c, 0.5 + 0.5 * fbm(co, 50, 2, 2)))

# collar: red knit with a gold bell and a chewed end
collar_hi = []
for seg, ring, dest in ((64, 14, collar_hi),):
    t = torus(0.158, 0.026, P(0, 0.755, 0.262), seg=seg, ring=ring)
    t.rotation_euler = (0.72, 0, 0)
    t.scale = (1.06, 1.0, 1.25)
    apply(t)
    sculpt(t, lambda co, no: 0.003 * np.sin(np.arctan2(co[:, 0], co[:, 1] + 0.262) * 46))
    dest.append(dress(t, M_KNIT, lambda co, no: cmix(0xe0202e, 0xffffff, 1.0 * (np.sin(np.arctan2(co[:, 0], co[:, 1] + 0.262) * 6) > 0.72))))
BELL = (0, 0.605, 0.425)
bell_hi = join([B(0.046, BELL, sub=4), P and torus(0.046, 0.007, P(*BELL), seg=32, ring=8), torus(0.014, 0.005, P(0, BELL[1] + 0.05, BELL[2] - 0.004), (math.pi / 2, 0, 0), seg=14, ring=6)])
dress(bell_hi, M_BELL, lambda co, no: cmix(0xf6b838, 0x2a2026, ((np.abs(game(co)[0]) < 0.006) & (game(co)[1] < BELL[1] - 0.008) & (game(co)[2] > BELL[2])) * 1.0))

# the thing he carries: somebody's candy cane, crossways
toy_pts = [(-0.17, 0.822, 0.60), (0.0, 0.822, 0.605), (0.13, 0.822, 0.60), (0.185, 0.822, 0.625), (0.19, 0.822, 0.68), (0.145, 0.822, 0.70)]
toy_hi = TB(toy_pts, 0.021, seg=16, steps=60)
dress(toy_hi, M_WET, lambda co, no: cmix(0xfff6ee, 0xe0202e, (np.sin((game(co)[0] + game(co)[1] * 1.0 - game(co)[2] * 0.6) * 92) > 0.0) * 1.0))

if FAST:
    preview('life_dog_high', [body_hi, nose, jaw_hi, tongue_hi, toy_hi, bell_hi] + eyes_hi + ears_hi + collar_hi, views=((-32, 12), (75, 10), (180, 14), (0, 8), (-25, 38), (-32, 12)), res=520)
    sys.exit(0)

# ================================================================== the light model
low = low_of([body_hi], 0.0095, 3300, relax=1, name='body', inflate=0.001)
low['texel'] = 1.0
earLlo = decimate(copy(ears_hi[0]), 130)
earRlo = decimate(copy(ears_hi[1]), 170)
nose_lo = decimate(copy(nose), 70)
eyes_lo = [B(0.037, (EYE[s][0], EYE[s][1], EYE[s][2] - 0.004), (1, 1.08, 0.8), sub=2) for s in (1, -1)]
lids_lo = [lid(s, 2) for s in (1, -1)]
jaw_lo = decimate(copy(jaw_hi), 110)
tongue_lo = TB([(0.0, 0.846, 0.46), (0.006, 0.852, 0.54), (0.016, 0.846, 0.61), (0.036, 0.815, 0.655), (0.044, 0.765, 0.668), (0.046, 0.725, 0.664)],
               lambda u: (0.030 + 0.010 * math.sin(u * 2.6), 0.0095), seg=6, steps=9)
collar_lo = torus(0.158, 0.027, P(0, 0.755, 0.262), seg=16, ring=5)
collar_lo.rotation_euler = (0.72, 0, 0)
collar_lo.scale = (1.06, 1.0, 1.25)
bell_lo = B(0.048, BELL, sub=2)
toy_lo = TB(toy_pts, 0.021, seg=6, steps=11)


def half(ob):
    """Only the front of an eyeball or lid is ever seen."""
    bm = bmesh.new()
    apply(ob)
    bm.from_mesh(ob.data)
    zc = sum(v.co.y for v in bm.verts) / len(bm.verts)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().y > zc + 0.012], context='FACES')
    bm.to_mesh(ob.data)
    bm.free()
    return ob


eyes_lo = [half(o) for o in eyes_lo]
lids_lo = [half(o) for o in lids_lo]

parts_ = [('body', low, [body_hi], 0.014, 1.0), ('earL', earLlo, [ears_hi[0]], 0.010, 0.8), ('earR', earRlo, [ears_hi[1]], 0.010, 0.8), ('nose', nose_lo, [nose], 0.006, 1.6),
          ('eyeL', eyes_lo[0], [eyes_hi[0]], 0.006, 3.0), ('eyeR', eyes_lo[1], [eyes_hi[1]], 0.006, 3.0), ('lidL', lids_lo[0], [lids_hi[0]], 0.006, 0.6), ('lidR', lids_lo[1], [lids_hi[1]], 0.006, 0.6),
          ('jaw', jaw_lo, [jaw_hi], 0.008, 0.9), ('tongue', tongue_lo, [tongue_hi], 0.008, 1.2), ('collar', collar_lo, collar_hi, 0.012, 0.9), ('bell', bell_lo, [bell_hi], 0.012, 1.2), ('toy', toy_lo, [toy_hi], 0.008, 0.9)]
lows = []
for n, lo, hi, cage, k in parts_:
    lo.name = lo.data.name = n
    lo['texel'] = k
    fill(lo, (1, 1, 1))
    smooth(lo, 180)
    lows.append(lo)
lows = unwrap_parts(lows, 0.005)
baked = bake_apart([(lo, hi, cage) for lo, (n, _, hi, cage, k) in zip(lows, parts_)], ('lidL', 'lidR', 'toy'), size=512, samples=24, ao_dist=0.16)
for n, _, hi, cage, k in parts_:
    for o in hi:
        bpy.data.objects.remove(o)
M = atlas_material('dog', baked, 512, occlusion=0.55, occ_tint=(0.60, 0.46, 0.52), margin=8, dump=os.path.join(kit.SHOTS, 'life_dog_atlas.png'))
for o in lows:
    wear(o, M)

# ================================================================== skin
rig = rig_from(BONES)
g = J
SEGS = [
    ('hips', (0, 0.58, -0.38), (0, 0.58, -0.16), 0.175), ('chest', (0, 0.57, 0.02), (0, 0.60, 0.20), 0.18),
    ('neck', (0, 0.70, 0.23), (0, 0.80, 0.30), 0.15), ('head', (0, 0.93, 0.33), (0, 0.90, 0.60), 0.155),
    ('tail1', (0, 0.67, -0.42), (0, 0.76, -0.49), 0.085), ('tail2', (0, 0.80, -0.51), (0, 0.90, -0.53), 0.105),
    ('tail3', (0, 0.96, -0.50), (0, 1.03, -0.44), 0.115), ('tail4', (0, 1.06, -0.38), (0, 1.05, -0.24), 0.115),
]
for S, s in (('L', 1), ('R', -1)):
    SEGS += [
        ('arm' + S, (s * 0.125, 0.47, 0.145), (s * 0.135, 0.36, 0.115), 0.085), ('fore' + S, (s * 0.135, 0.29, 0.105), (s * 0.135, 0.12, 0.13), 0.062),
        ('paw' + S, (s * 0.135, 0.05, 0.145), (s * 0.135, 0.04, 0.22), 0.065),
        ('thigh' + S, (s * 0.12, 0.46, -0.27), (s * 0.135, 0.37, -0.21), 0.10), ('shin' + S, (s * 0.14, 0.31, -0.21), (s * 0.135, 0.22, -0.32), 0.068),
        ('hock' + S, (s * 0.135, 0.18, -0.355), (s * 0.135, 0.10, -0.34), 0.05), ('foot' + S, (s * 0.135, 0.045, -0.31), (s * 0.135, 0.035, -0.22), 0.062),
    ]


def allow(bone, x, y, z):
    k = np.ones_like(x)
    if bone[-1] in 'LR':
        s = 1 if bone[-1] == 'L' else -1
        k = k * sstep(-0.01, 0.05, x * s)
    if bone.startswith('tail'):
        k = k * (1 - sstep(-0.10, 0.02, z))
    if bone == 'hips':
        k = k * (1 - sstep(0.80, 0.86, y))
    if bone == 'head':
        k = k * sstep(0.78, 0.86, y + (z - 0.34) * 0.3)
    return k + 1e-9


by = {o.name.split('.')[0]: o for o in lows}
envelope(by['body'], SEGS, 6.0, limit=allow)
E = {'earL': (('earL', (0.10, 1.00, 0.31), (0.12, 1.08, 0.30), 0.06), ('earL2', (0.128, 1.15, 0.30), (0.132, 1.22, 0.30), 0.06)),
     'earR': (('earR', (-0.10, 1.00, 0.31), (-0.13, 1.07, 0.305), 0.06), ('earR2', (-0.17, 1.10, 0.34), (-0.21, 1.01, 0.40), 0.06))}
for n, segs in E.items():
    envelope(by[n], segs, 4.0)
envelope(by['tongue'], (('jaw', (0, 0.84, 0.44), (0.0, 0.85, 0.50), 0.03), ('tongue', (0.01, 0.85, 0.56), (0.016, 0.846, 0.61), 0.03), ('tongue2', (0.036, 0.815, 0.655), (0.046, 0.72, 0.664), 0.03)), 4.0)
for n, b in (('nose', 'head'), ('eyeL', 'head'), ('eyeR', 'head'), ('lidL', 'lidL'), ('lidR', 'lidR'), ('jaw', 'jaw'), ('collar', 'neck'), ('bell', 'neck'), ('toy', 'toy')):
    rigid(by[n], b)
dog = join(list(by.values()), 'dog')
smooth(dog, 180)
skin(dog, rig)

shut = {'toy.s': 0.001, 'lidL.s': (1, 0.001, 1), 'lidR.s': (1, 0.001, 1)}
POSES = [
    ('stand', {**shut, 'jaw': (0.28, 0, 0)}),
    ('run', {**shut, 'jaw': (0.45, 0, 0), 'hips': (0.18, 0, 0), 'chest': (-0.3, 0, 0), 'armL': (-0.9, 0, 0), 'foreL': (0.3, 0, 0), 'armR': (-0.7, 0, 0), 'thighL': (0.8, 0, 0), 'thighR': (0.6, 0, 0),
             'shinL': (0.2, 0, 0), 'tail1': (0.9, 0, 0), 'earL': (-0.5, 0, 0), 'head': (0.2, 0, 0)}),
    ('sit', {**shut, 'jaw': (0.2, 0, 0), 'hips.p': (0, -0.27, 0.0), 'hips': (-0.75, 0, 0), 'chest': (0.15, 0, 0), 'neck': (0.35, 0, 0), 'head': (0.2, 0.2, 0.25), 'armL': (0.62, 0, 0), 'armR': (0.62, 0, 0),
             'thighL': (-0.65, 0, 0), 'shinL': (0.75, 0, 0), 'thighR': (-0.65, 0, 0), 'shinR': (0.75, 0, 0), 'hockL': (0.65, 0, 0), 'hockR': (0.65, 0, 0)}),
    ('candy', {'lidL.s': (1, 0.45, 1), 'lidR.s': (1, 0.45, 1), 'jaw': (0.12, 0, 0), 'neck': (-0.3, 0, 0)}),
]
pose(rig, shut)
preview('life_dog', [dog], views=((-32, 12), (75, 10), (180, 14), (0, 8), (-25, 38), (35, 20)), res=520)
poses_sheet('life_dog_poses', rig, [dog], POSES, res=480, cols=2)
export_hero('life_dog', [rig])
