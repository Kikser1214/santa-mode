"""
The giant Christmas tree on the plaza, built so the game can dress it step by step.
Nodes are named <what>_s<step>: the game shows every node whose step <= round(k * 8).
  step 0 is the sad tree (trunk, bare branches, under half of the boughs); step 8 is everything.
Bulbs and baubles are only positions (custom properties on `trunk_s0`): the game instances them.
  bulbs    [x, y, z, colour index] * n   sorted by step      bulb_steps    [count with step <= s] * 9
  baubles  [x, y, z, radius, rgb]  * n   sorted by step      bauble_steps  [count with step <= s] * 9
  star_at  [x, y, z] of the star's centre (the node `star_s0` is modelled round its own centre)
"""
from world import *

reset()
R = random.Random(2412)

N = 10                       # tiers
STEPS = 8
LOBES = 11


def tier(j):
    zt = 4.3 + j * 1.76                      # where the skirt leaves the trunk
    rad = 6.0 * (1 - j / 10.7) + 0.4          # reach of its tips
    drop = 3.0 - j * 0.11
    return zt, rad, drop


def top(j, a, t, wob=1.0):
    """Point on the upper surface of tier j: angle a, 0 at the trunk .. 1 at the tips."""
    zt, rad, drop = tier(j)
    lobe = math.cos(LOBES * a + j * 1.7)
    n = noise.noise(Vector((math.cos(a) * 2.1 + j * 3.3, math.sin(a) * 2.1, j * 1.3)))
    r = rad * t * (1 + (0.17 * lobe + 0.10 * n) * t * wob)
    z = zt - drop * t ** 1.3 - 0.55 * t * t * (0.5 + 0.5 * lobe) + 0.25 * n * t
    return Vector((math.cos(a) * r, math.sin(a) * r, z))


def under(j, a, t):
    p = top(j, a, t)
    _, _, drop = tier(j)
    p.z -= (0.25 + 0.95 * drop / 3.0) * (1 - t) ** 0.8 + 0.02
    return p


TS = (0.07, 0.3, 0.55, 0.78, 0.92, 1.0)
DARK, MID, LIGHT, TIP = 0x174a35, 0x24704a, 0x38955c, 0x57b673


def sector(j, a0, a1, seed):
    """A wedge of boughs: upper and lower skin meeting at the tips, closed at both ends."""
    na = max(3, round((a1 - a0) / (TAU / 44)))
    vs, fs, cols = [], [], []
    rr = random.Random(seed)
    tone = rr.uniform(-0.05, 0.07)
    g = lambda i, k, lower: (i * len(TS) + k) * 2 + (1 if lower else 0)
    for i in range(na + 1):
        a = a0 + (a1 - a0) * i / na
        for k, t in enumerate(TS):
            vs.append(tuple(top(j, a, t)))
            vs.append(tuple(under(j, a, t)))
            c = mixc(mixc(lin(DARK), lin(MID), ramp(t, 0.1, 0.6)), lin(LIGHT if k < len(TS) - 1 else TIP), ramp(t, 0.55, 1.0))
            c = tuple(min(1, v * (1 + tone + rr.uniform(-0.06, 0.06))) for v in c)
            cols.append(c)
            cols.append(tuple(v * 0.42 for v in lin(DARK)))
    for i in range(na):
        for k in range(len(TS) - 1):
            fs.append((g(i, k, 0), g(i, k + 1, 0), g(i + 1, k + 1, 0), g(i + 1, k, 0)))
            fs.append((g(i, k, 1), g(i + 1, k, 1), g(i + 1, k + 1, 1), g(i, k + 1, 1)))
    for i in (0, na):  # end walls
        for k in range(len(TS) - 1):
            q = (g(i, k, 0), g(i, k, 1), g(i, k + 1, 1), g(i, k + 1, 0))
            fs.append(q if i == 0 else q[::-1])
    for i in range(na):  # the inner lip, at the trunk
        fs.append((g(i, 0, 0), g(i + 1, 0, 0), g(i + 1, 0, 1), g(i, 0, 1)))
    ob = raw(vs, fs, 'bough', angle=60)
    paint(ob, M('felt'), 0xffffff)
    table = {tuple(round(c, 3) for c in v): col for v, col in zip(vs, cols)}
    shade(ob, lambda co, no, col: table.get(tuple(round(c, 3) for c in co), col))
    uv_box(ob, 1.6)
    # snow lying on it: the upper skin again, lifted, with a ragged edge short of the tips
    svs, sfs = [], []
    ST = (0.1, 0.34, 0.58, 0.8)
    for i in range(na + 1):
        a = a0 + (a1 - a0) * i / na
        edge = 0.8 + 0.12 * noise.noise(Vector((a * 3.1, j * 2.7, seed * 0.01)))
        for k, t in enumerate(ST):
            tt = t if k < len(ST) - 1 else edge
            p = top(j, a, tt, wob=0.6)
            p.z += 0.11 * (1 - 0.85 * (k == len(ST) - 1)) + 0.05
            svs.append(tuple(p))
    for i in range(na):
        for k in range(len(ST) - 1):
            b = i * len(ST) + k
            sfs.append((b, b + 1, b + len(ST) + 1, b + len(ST)))
    sn = raw(svs, sfs, 'boughsnow', angle=180)
    paint(sn, M('snow'), SNOW)
    zt, rad, _ = tier(j)
    c0, c1 = lin(0x9fb6e2), lin(0xffffff)
    shade(sn, lambda co, no, col: mixc(c0, c1, ramp(math.hypot(co.x, co.y) / rad, 0.3, 0.62)))
    return [ob, sn]


# ---------------------------------------------------------------- which wedge appears at which step
sets = {s: [] for s in range(STEPS + 1)}
wedges = []   # (j, a0, a1, step)
for j in range(N):
    n = 6 if j < 4 else 5 if j < 7 else 4 if j < 9 else 1
    off = R.uniform(0, TAU)
    for s in range(n):
        a0, a1 = off + s * TAU / n, off + (s + 1) * TAU / n
        mid = (a0 + a1) / 2
        # the sad tree keeps its top and loses most of one flank (the one facing the street, -Y)
        bare = 0.5 + 0.5 * math.cos(mid + math.pi / 2 - 0.5)
        h = R.random()
        if j >= 8 or h > 0.36 + 0.5 * bare:
            step = 0
        else:
            step = 1 + int(R.random() * 2.99) + int(3.0 * bare * R.random()) + (1 if j < 3 and R.random() < 0.5 else 0)
            step = min(STEPS - 2, step)
        wedges.append((j, a0, a1, step))
        sets[step] += sector(j, a0, a1, j * 100 + s)

for s, parts_ in sets.items():
    if parts_:
        prop(f'boughs_s{s}', parts_, ao=False)


def step_at(j, a):
    for (jj, a0, a1, st) in wedges:
        if jj == j and (a - a0) % TAU <= (a1 - a0) + 1e-6:
            return st
    return 0


# ---------------------------------------------------------------- trunk, bare branches, planter, tip
trunk = [P(lathe([(0.0, 0.0), (0.95, 0.0), (0.8, 1.2), (0.62, 6), (0.42, 13), (0.2, 19.5), (0.06, 21.2), (0, 21.3)], seg=10), 'bark', 0x8a6a52, uv=1.4)]
for i in range(46):
    j = R.randrange(0, 9)
    a = R.uniform(0, TAU)
    zt, rad, drop = tier(j)
    z0 = zt - R.uniform(0.1, 1.2)
    L = rad * R.uniform(0.45, 0.8)
    tip = Vector((math.cos(a) * L, math.sin(a) * L, z0 - drop * 0.42 * R.uniform(0.6, 1.0)))
    br = rod((math.cos(a) * 0.2, math.sin(a) * 0.2, z0), tip, 0.1, 5, r2=0.03)
    trunk.append(P(br, 'bark', 0x7a5c48, uv=1.0))
    if R.random() < 0.6:  # a few brown needles that did not get the memo
        tw = rod(tip, tip + Vector((math.cos(a + 0.6) * 0.7, math.sin(a + 0.6) * 0.7, -0.25)), 0.035, 4, r2=0.01)
        trunk.append(P(tw, 'bark', 0x8a6a40, uv=1.0))
# the tip of the tree (always there: the star needs something to stand on)
tipc = lathe([(0, 21.3), (0.3, 20.6), (0.62, 20.0), (0.4, 19.9), (0, 20.0)], seg=9)
trunk.append(P(tipc, 'felt', LIGHT, uv=1.6))
# planter: an octagon of dressed stone with a gold band and a heap of snow inside
pl = [P(cy(3.35, 0.85, 0, 0, 0, r2=3.15, seg=8, bevel=0.06), 'stone', 0xa9b3c9, uv=2.0),
      P(cy(3.5, 0.2, 0, 0, 0, seg=8, bevel=0.04), 'stone', 0x8b96b0, uv=2.0),
      P(cy(3.42, 0.16, 0, 0, 0.6, r2=3.36, seg=8, bevel=0.03), 'gold', 0xf2b441),
      mound(3.0, 3.0, 0.55, 0, 0, 0.8, seed=5, seg=14, rings=3)]
sg = board(2.3, 0.62, ['DO NOT CLIMB', '(AGAIN)'], 0, 0, 0, CREAMP, SANTA_RED, 0.06, (0.2, 0.15), m='plain', frame=WOOD_D)
tilt(sg, rx=-8)
pl += place(sg, 0.0, -3.42, 0.14, 0)


# ---------------------------------------------------------------- tinsel and ribbon, in turns
def spiral(turns, z0, z1, phase, sign, out=0.28, n=26):
    pts = []
    for i in range(turns * n + 1):
        u = i / (turns * n)
        z = z0 + (z1 - z0) * u
        a = phase + sign * u * turns * TAU
        rs = (6.0 * (1 - (z - 1.4) / 19.4) + 0.4) * (0.93 + 0.05 * math.cos(LOBES * a)) + out
        pts.append(Vector((math.cos(a) * rs, math.sin(a) * rs, z + 0.22 * math.sin(i * 0.9))))
    return pts


# ---------------------------------------------------------------- bulbs and baubles: positions only
bulbs_, baubles_ = [], []
# strings of lights: spirals hugging the boughs, plus loose ones everywhere
for sidx, (turns, ph, sg_) in enumerate(((9, 0.0, 1), (9, 3.1, 1), (6, 1.2, -1))):
    pts = spiral(turns, 19.6, 1.9, ph, sg_, out=0.1, n=22)
    for i, p in enumerate(pts):
        a = math.atan2(p.y, p.x)
        j = max(0, min(N - 1, round((p.z - 1.6) / 1.76 - 0.2)))
        bulbs_.append([min(STEPS, step_at(j, a) + (1 if sidx else 0) + (2 if sidx == 2 else 0)), p.x, p.y, p.z, (i + sidx) % 6])
for i in range(260):
    j = min(N - 1, int(abs(R.gauss(0, 0.45)) * N)) if R.random() < 0.5 else R.randrange(N)
    a = R.uniform(0, TAU)
    p = top(j, a, R.uniform(0.5, 1.0))
    bulbs_.append([min(STEPS, step_at(j, a) + R.randrange(0, 5)), p.x, p.y, p.z + 0.14, R.randrange(6)])
BAUBLE = (0xe0283c, 0xf2b441, 0x2f7de0, 0x1fb6a0, 0xe04f9a, 0xe8eef8, 0xe0283c, 0xf2b441)
for j in range(N - 1):
    zt, rad, drop = tier(j)
    n = max(4, round(rad * 2.4))
    off = R.uniform(0, TAU)
    for i in range(n):
        a = off + (i + R.uniform(-0.25, 0.25)) / n * TAU
        p = top(j, a, R.uniform(0.9, 1.0))
        r = R.uniform(0.3, 0.52) * (1.0 - j * 0.035)
        baubles_.append([min(STEPS, max(1, step_at(j, a) + R.randrange(1, 5))), p.x, p.y, p.z - r - 0.12, r, BAUBLE[R.randrange(len(BAUBLE))]])
# the sad tree keeps a couple of dozen bulbs that still work, and three lonely baubles
keep = [b for b in bulbs_ if b[0] == 0]
R.shuffle(keep)
for b in keep[26:]:
    b[0] = 2
for i in range(3):
    baubles_[i * 7][0] = 0
bulbs_.sort(key=lambda b: b[0])
baubles_.sort(key=lambda b: b[0])
flat_b = [v for b in bulbs_ for v in (round(b[1], 3), round(b[2], 3), round(b[3], 3), b[4])]
flat_o = [v for b in baubles_ for v in (round(b[1], 3), round(b[2], 3), round(b[3], 3), round(b[4], 3), b[5])]
print(f'NOTE bulbs {len(bulbs_)} baubles {len(baubles_)}')

prop('trunk_s0', trunk + pl, ao=True, bulbs=flat_b, baubles=flat_o,
     bulb_steps=[sum(1 for b in bulbs_ if b[0] <= s) for s in range(STEPS + 1)],
     bauble_steps=[sum(1 for b in baubles_ if b[0] <= s) for s in range(STEPS + 1)],
     star_at=[0, 0, 21.45])

TURNS = 7
tin = spiral(TURNS, 19.0, 2.0, 0.3, 1)
for k in range(TURNS):
    t = tube(tin[k * 26:(k + 1) * 26 + 1], 0.13, seg=5, steps=27, caps=False)
    rough_up(t, 0.035, 5.0, k)
    prop(f'tinsel{k}_s{min(STEPS, 2 + k)}', [P(t, 'glow3', 0x7c5c20)], ao=False)  # glowing, dimly: gold metal is black at night
rib = spiral(5, 18.2, 2.6, 2.2, -1, out=0.2)
for k in range(5):
    t = tube(rib[k * 26:(k + 1) * 26 + 1], 0.17, seg=4, steps=27, caps=False)
    prop(f'ribbon{k}_s{min(STEPS, 4 + k)}', [P(t, 'felt', SANTA_RED, uv=1.0)], ao=False)


# ---------------------------------------------------------------- the star
def star3(ro, ri, th, n=5):
    """A faceted star: a ridge from the centre to every point."""
    out = [(math.sin(i * math.pi / n) * (ro if i % 2 == 0 else ri), math.cos(i * math.pi / n) * (ro if i % 2 == 0 else ri)) for i in range(n * 2)]
    vs = [(x, 0, z) for x, z in out] + [(0, -th, 0), (0, th, 0)]
    m = len(out)
    fs = []
    for i in range(m):
        fs.append((i, (i + 1) % m, m))
        fs.append(((i + 1) % m, i, m + 1))
    return fix_normals(raw(vs, fs, 'star', angle=20))


st = [P(star3(1.5, 0.62, 0.42), 'gold', 0xffd45a)]
for sy in (-1, 1):
    g = star3(0.8, 0.34, 0.12)
    g.location = (0, sy * 0.36, 0)
    st.append(P(g, 'glow3', 0xffe9a8))
st.append(P(cy(0.16, 0.7, 0, 0, -1.75, r2=0.1, seg=6), 'gold', 0xffd45a))
prop('star_s0', st, ao=False)


# ---------------------------------------------------------------- presents under it
def gift(w, d, h, color, ribbon, x, y, yaw):
    b = [P(bx(w, d, h, 0, 0, 0, bevel=0.03), 'plain', color),
         P(bx(w + 0.02, d * 0.16, h + 0.02, 0, 0, 0, bevel=0), 'plain', ribbon),
         P(bx(w * 0.16, d + 0.02, h + 0.02, 0, 0, 0, bevel=0), 'plain', ribbon)]
    for sx in (-1, 1):
        b.append(P(bx(0.2, 0.09, 0.14, sx * 0.13, 0, h + 0.02, rot=(0, sx * 0.5, 0), bevel=0), 'plain', ribbon))
    return place(b, x, y, 0, yaw)


GC = ((0xd8283c, 0xffd45a), (0x2f8f5b, 0xe8eef8), (0x2f6fd0, 0xffd45a), (0xe8eef8, 0xd8283c), (0xb040c0, 0xffe9a8), (0xf2a03a, 0x2f8f5b), (0x1fb6a0, 0xd8283c))
for grp, (step, n, r0, r1) in enumerate(((2, 5, 5.0, 5.9), (4, 8, 5.2, 6.2), (6, 10, 5.3, 6.4), (8, 13, 5.2, 6.5))):
    gs = []
    for i in range(n):
        a = -math.pi / 2 + R.uniform(-1.5, 1.5) * (1 if i % 5 else 2)  # where the street sees them, just clear of the boughs
        rr_ = R.uniform(r0, r1)
        c, rb = GC[R.randrange(len(GC))]
        w = R.uniform(0.75, 1.5)
        gs += gift(w, w * R.uniform(0.7, 1.2), R.uniform(0.5, 1.25), c, rb, math.cos(a) * rr_, math.sin(a) * rr_, R.uniform(0, 90))
    gs.append(snow_on(gs, 0.07, 0.08, 120, seed=grp))
    prop(f'gifts{grp}_s{step}', gs, ao=True)

ship('world_tree', step=20, views=((-20, 20), (160, 34)), per=40, res=900, ao_distance=1.5, whole=True)
