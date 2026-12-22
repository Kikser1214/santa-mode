"""
The other animals of the town, all in one file with one atlas: a lost tour group of penguins, a cat with opinions,
crows, a snow owl, a fox with somebody's present, a hare, a seal. The game merges as many copies as it wants into
one skinned mesh (src/assets/life/critters.ts), so the whole zoo is one draw.

    node tools/art.mjs life_critters         build, bake, export
    node tools/art.mjs life_critters fast    high models only (shots/art/life_critters_high.png)

Nodes: rig, and one skinned mesh per species: penguin, paddle, cat, crow, owl, fox, loot, hare, seal; plus the static ice hole
(hole, T_ materials). Every species stands on its own origin, front +Z in the game. Bones are prefixed.
"""
from life import *

reset()
FAST = 'fast' in args()
SIZE = 768

M_FUR = hmat('fur', 0.92, bump=0.0022, scale=280, mottle=0.12, mottle_scale=11)
M_SLEEK = hmat('sleek', 0.42, bump=0.0008, scale=300, mottle=0.08, mottle_scale=8)
M_WET = hmat('wet', 0.18)
M_HARD = hmat('hard', 0.5, bump=0.001, scale=200)

SPEC = {}          # species -> list of (part, low, [highs], cage, texel, bone or segs)
BONES = [('root', None, (0, 0, 0))]


def bones(*list_):
    for n, par, p in list_:
        BONES.append((n, par or 'root', p))


def col(c):
    return np.array(lin(c))


def lay(c, k, colour):
    """Paint `colour` over c where k = 1."""
    k = np.clip(np.asarray(k, np.float64), 0, 1)[:, None]
    return c * (1 - k) + (col(colour) if isinstance(colour, int) else colour) * k


def spot(x, y, a, b, r, soft=0.25):
    d = np.hypot(x - a, y - b) / r
    return 1 - sstep(1 - soft, 1 + soft, d)


def eyes(c, x, y, z, ex, ey, r, front, iris=None, rim=None, half=0.0, look=(0, 0)):
    """Two painted eyes on whatever is there: rim, white or iris, pupil, a glint. half: how far the upper lid is down."""
    ax = np.abs(x)
    f = z > front
    if rim is not None:
        c = lay(c, spot(ax, y, ex, ey, r * 1.28) * f, rim)
    ball = spot(ax, y, ex, ey, r, 0.08) * f
    c = lay(c, ball, iris if iris is not None else 0x1c1a22)
    if iris is not None:
        c = lay(c, spot(x, y, np.sign(x) * ex + look[0], ey + look[1], r * 0.52, 0.12) * f * ball, 0x1c1a22)
    c = lay(c, spot(x, y, np.sign(x) * ex + look[0] + r * 0.28, ey + look[1] + r * 0.34, r * 0.24, 0.2) * f * ball, 0xffffff)
    if half:
        c = lay(c, ball * sstep(-0.06, 0.06, (y - ey) / r - (1 - 2 * half)), rim if rim is not None else 0x333333)
    return c


def part(sp, name, high, paint_fn, bone, low, cage=0.012, texel=1.0, material=None):
    """low = triangle count (decimate a relaxed copy), or a ready object."""
    dress(high, material or M_FUR, paint_fn)
    high.name = f'{sp}_{name}_hi'
    lo = None
    if not FAST:
        if isinstance(low, tuple):
            lo = low_of([high], low[1], low[0], relax=2, name=f'{sp}_{name}')
        elif isinstance(low, int):
            lo = decimate(copy(high), low)
        else:
            lo = low
        lo.name = lo.data.name = f'{sp}_{name}'
    SPEC.setdefault(sp, []).append((lo, [high], cage, texel, bone))


def flat(c):
    return lambda co, no: np.tile(col(c), (len(co), 1))


# ================================================================== penguin: 0.62 m of misplaced confidence
bones(('p_root', None, (0, 0, 0)), ('p_body', 'p_root', (0, 0.07, 0)), ('p_head', 'p_body', (0, 0.42, 0.01)),
      ('p_wingL', 'p_body', (0.135, 0.38, 0.0)), ('p_wingR', 'p_body', (-0.135, 0.38, 0.0)),
      ('p_footL', 'p_root', (0.065, 0.06, 0.0)), ('p_footR', 'p_root', (-0.065, 0.06, 0.0)), ('p_paddle', 'p_wingR', (-0.225, 0.24, 0.05)))
hi = remesh(join([B(0.165, (0, 0.215, 0.0), (1.05, 1.12, 1.0)), B(0.135, (0, 0.345, 0.0), (1.05, 1.1, 0.98)), B(0.125, (0, 0.50, 0.018), (1.06, 0.98, 1.0)),
                  B(0.05, (0, 0.10, -0.15), (1.2, 0.6, 1.4)), B(0.05, (0.055, 0.485, 0.095), (1, 0.9, 0.8)), B(0.05, (-0.055, 0.485, 0.095), (1, 0.9, 0.8))]), 0.006, 6)
hi = fur(hi, 700, 0.010, lambda x, y, z: np.stack([x * 0, -np.ones_like(x), -0.3 * np.ones_like(x)], -1), lambda x, y, z: 0.8 * (z < 0.09), seed=2, voxel=0.005, stand=0.12)


def pg(co, no):
    x, y, z = game(co)
    n = fbm(co, 14, 2, 1)
    c = np.tile(col(0x39415c), (len(x), 1))
    c = lay(c, sstep(0.02, 0.05, z - np.abs(x) * 0.42 + n * 0.012) * (1 - sstep(0.395, 0.42, y + np.abs(x) * 0.3)), 0xfdf6e8)
    c = lay(c, np.exp(-(((y - 0.405) / 0.035) ** 2)) * sstep(0.05, 0.09, z), 0xffb52e)                          # a yellow bib
    face = np.maximum(spot(x, y, 0.052, 0.505, 0.062, 0.12), spot(x, y, -0.052, 0.505, 0.062, 0.12)) * (z > 0.05)
    c = lay(c, face, 0xfdf6e8)
    c = lay(c, spot(np.abs(x), y, 0.088, 0.45, 0.030, 0.4) * (z > 0.03), 0xff9a2a)
    return eyes(c, x, y, z, 0.047, 0.518, 0.027, 0.07, look=(0, 0))


part('penguin', 'body', hi, pg, [('p_body', (0, 0.16, 0), (0, 0.33, 0), 0.17), ('p_head', (0, 0.49, 0.01), (0, 0.53, 0.02), 0.125)], (330, 0.012), 0.014, 1.0)
part('penguin', 'beak', join([B(0.030, (0, 0.480, 0.150), (1.0, 0.62, 1.7)), B(0.022, (0, 0.462, 0.140), (1.0, 0.5, 1.5))]), flat(0xff8a1f), 'p_head', None if FAST else B(0.031, (0, 0.475, 0.150), (1.0, 0.8, 1.7), sub=1), 0.008, 0.9, M_HARD)
for S, s in (('L', 1), ('R', -1)):
    r = (0, s * -0.30, 0)
    part('penguin', 'wing' + S, B(0.13, (s * 0.178, 0.285, 0.0), (0.22, 1.0, 0.50), r), lambda co, no, s=s: lay(np.tile(col(0x39415c), (len(co), 1)), sstep(0.2, 0.6, -s * no[:, 0]), 0xf3ead8), 'p_wing' + S,
         None if FAST else B(0.132, (s * 0.178, 0.285, 0.0), (0.22, 1.0, 0.50), r, sub=1), 0.012, 0.8, M_SLEEK)
    foot = remesh(join([B(0.036, (s * 0.065, 0.022, 0.03), (1.1, 0.6, 1.4))] + [B(0.018, (s * 0.065 + i * 0.030, 0.014, 0.085 - abs(i) * 0.012), (0.9, 0.7, 1.7)) for i in (-1, 0, 1)]), 0.005, 2)
    part('penguin', 'foot' + S, foot, flat(0xff8a1f), 'p_foot' + S, 26, 0.01, 0.6, M_HARD)

# the guide's paddle: the tour was sold as Antarctica
px, pz = -0.225, 0.05
board = box(0.44, 0.03, 0.25, P(px, 0.80, pz), bevel=0.012)
stick = cyl(0.012, 0.52, P(px, 0.46, pz), seg=12, bevel=0)
words = text('SOUTH?', 0.115, 0.012, P(px, 0.80, pz + 0.019), bevel=0.0)
dress(words, M_HARD, 0x1c2a4a)
words2 = text('SOUTH?', 0.115, 0.012, P(px, 0.80, pz - 0.019), (math.pi / 2, 0, math.pi), bevel=0.0)
dress(words2, M_HARD, 0x1c2a4a)
hi = join([dress(board, M_HARD, 0xffd23a), dress(stick, M_HARD, 0xc08a50), words, words2])
hi.name = 'paddle_hi'
if not FAST:
    lo = join([box(0.44, 0.03, 0.25, P(px, 0.80, pz), bevel=0), cyl(0.013, 0.52, P(px, 0.46, pz), seg=5, bevel=0)], 'paddle_all')
    SPEC['paddle'] = [(lo, [hi], 0.02, 0.8, 'p_paddle')]
else:
    SPEC['paddle'] = [(None, [hi], 0, 1, '')]

# ================================================================== cat: a loaf
bones(('c_body', None, (0, 0, 0)), ('c_head', 'c_body', (0, 0.27, 0.17)), ('c_earL', 'c_head', (0.07, 0.47, 0.215)), ('c_earR', 'c_head', (-0.07, 0.47, 0.215)),
      ('c_tail1', 'c_body', (0.10, 0.07, -0.30)), ('c_tail2', 'c_tail1', (0.245, 0.065, -0.10)), ('c_tail3', 'c_tail2', (0.255, 0.06, 0.10)))
hi = remesh(join([B(0.20, (0, 0.165, -0.10), (1.0, 0.86, 1.15)), B(0.165, (0, 0.18, 0.08), (0.98, 0.98, 1.05)), B(0.12, (0, 0.25, 0.15), (1, 1, 0.9)),
                  B(0.06, (0.065, 0.045, 0.24), (1, 0.75, 1.3)), B(0.06, (-0.065, 0.045, 0.24), (1, 0.75, 1.3)),
                  B(0.125, (0, 0.385, 0.215), (1.12, 0.90, 0.92)), B(0.05, (0.034, 0.352, 0.315), (1, 0.8, 0.8)), B(0.05, (-0.034, 0.352, 0.315), (1, 0.8, 0.8)), B(0.05, (0, 0.33, 0.30), (0.9, 0.6, 0.8))]), 0.007, 3)
hi = fur(hi, 1100, 0.013, lambda x, y, z: np.stack([x * 1.5, -0.3 * np.ones_like(x), -np.ones_like(x)], -1), lambda x, y, z: 1.0 * (1 - (z > 0.26) * (y > 0.3)), seed=5, voxel=0.0055, stand=0.25)
CATG, CATD = 0xf6e4c4, 0xe08a3c


def tabby(co, no):
    x, y, z = game(co)
    n = fbm(co, 12, 2, 4)
    c = np.tile(col(CATG), (len(x), 1))
    c = lay(c, sstep(0.25, 0.65, np.sin(z * 52 + np.abs(x) * 10 + n * 2.6)) * (z < 0.10) * sstep(0.09, 0.15, y) * 0.9, CATD)
    c = lay(c, sstep(0.3, 0.6, np.sin(x * 95)) * (np.abs(x) < 0.075) * sstep(0.44, 0.455, y) * (z > 0.14), CATD)        # the M on the forehead
    c = lay(c, sstep(0.3, 0.6, np.sin(y * 120)) * (np.abs(x) > 0.095) * (y > 0.32) * (z > 0.13), CATD)
    c = lay(c, np.maximum(spot(x, y, 0.036, 0.350, 0.050), spot(x, y, -0.036, 0.350, 0.050)) * (z > 0.27), 0xfdf6ee)
    c = lay(c, (1 - sstep(0.24, 0.31, y)) * sstep(0.18, 0.23, z), 0xfdf6ee)
    c = eyes(c, x, y, z, 0.056, 0.408, 0.030, 0.24, iris=0xffd23c, rim=0x3c4258, half=0.42, look=(0, -0.002))
    c = lay(c, spot(x, y * 1.2, 0, 0.373 * 1.2, 0.014) * (z > 0.3), 0xf08a94)
    c = lay(c, (np.abs(y - (0.345 - np.abs(np.abs(x) - 0.018) * -0.5)) < 0.003) * (np.abs(x) < 0.036) * (z > 0.3), 0x4a3440)
    return c


part('cat', 'body', hi, tabby, [('c_body', (0, 0.15, -0.16), (0, 0.18, 0.10), 0.19), ('c_head', (0, 0.385, 0.20), (0, 0.37, 0.27), 0.12)], (560, 0.013), 0.016, 1.25)
for S, s in (('L', 1), ('R', -1)):
    e = remesh(join([B(0.050 * (1 - i / 7) + 0.006, (s * (0.070 + i * 0.006), 0.455 + i * 0.016, 0.215), (1, 0.8, 0.42)) for i in range(7)]), 0.005, 2)
    part('cat', 'ear' + S, e, lambda co, no: lay(np.tile(col(CATD), (len(co), 1)), sstep(0.5, 0.8, -no[:, 1]) * (game(co)[1] > 0.47), 0xf0a0a4), 'c_ear' + S, 28, 0.01, 1.0)
TL = [(0.02, 0.08, -0.29), (0.17, 0.075, -0.24), (0.245, 0.065, -0.10), (0.255, 0.06, 0.06), (0.235, 0.055, 0.20), (0.19, 0.05, 0.29)]
part('cat', 'tail', TB(TL, lambda u: 0.040 + 0.006 * math.sin(u * 9), 16, 40), lambda co, no: lay(np.tile(col(CATG), (len(co), 1)), sstep(-0.1, 0.3, np.sin(game(co)[2] * 60)), CATD),
     [('c_tail1', (0.10, 0.08, -0.27), (0.23, 0.065, -0.14), 0.05), ('c_tail2', (0.245, 0.065, -0.08), (0.255, 0.06, 0.08), 0.05), ('c_tail3', (0.25, 0.06, 0.12), (0.19, 0.05, 0.29), 0.05)],
     None if FAST else TB(TL, lambda u: 0.042, 6, 10), 0.012, 0.8)

# ================================================================== crow
bones(('w_body', None, (0, 0.17, 0)), ('w_head', 'w_body', (0, 0.245, 0.09)), ('w_legs', 'w_body', (0, 0.12, 0)), ('w_tail', 'w_body', (0, 0.17, -0.13)))
for S, s in (('L', 1), ('R', -1)):
    bones(('w_wing' + S, 'w_body', (s * 0.05, 0.215, 0.03)), ('w_tip' + S, 'w_wing' + S, (s * 0.25, 0.215, 0.03)))
hi = remesh(join([B(0.092, (0, 0.175, -0.01), (0.95, 0.95, 1.5), (0.35, 0, 0)), B(0.066, (0, 0.285, 0.105), (0.98, 0.98, 1.08)), B(0.062, (0, 0.235, 0.075)),
                  B(0.075, (0.052, 0.185, -0.045), (0.45, 0.72, 1.7), (0.30, 0, 0)), B(0.075, (-0.052, 0.185, -0.045), (0.45, 0.72, 1.7), (0.30, 0, 0))]), 0.005, 3)


def crow_col(co, no):
    x, y, z = game(co)
    c = np.tile(col(0x30344c), (len(x), 1))
    c = lay(c, 0.75 * sstep(0.2, 0.9, np.sin(z * 110 + y * 60)) * (np.abs(x) > 0.05), 0x4c5a86)
    c = lay(c, 0.5 * sstep(0.3, 1, no[:, 2]), 0x53608c)
    return eyes(c, x, y, z, 0.040, 0.300, 0.015, 0.09, iris=0xfff2d8)


part('crow', 'body', hi, crow_col, [('w_body', (0, 0.15, -0.08), (0, 0.2, 0.03), 0.09), ('w_head', (0, 0.28, 0.10), (0, 0.29, 0.12), 0.066)], (150, 0.012), 0.014, 1.0, M_SLEEK)
part('crow', 'beak', B(0.022, (0, 0.275, 0.185), (0.8, 0.85, 2.3), (0.12, 0, 0)), flat(0x6c6f82), 'w_head', None if FAST else B(0.023, (0, 0.275, 0.185), (0.8, 0.85, 2.3), (0.12, 0, 0), sub=1), 0.008, 0.7, M_HARD)
part('crow', 'tail', B(0.075, (0, 0.135, -0.185), (0.55, 0.16, 1.5), (0.25, 0, 0)), crow_col, 'w_tail', None if FAST else B(0.076, (0, 0.135, -0.185), (0.55, 0.16, 1.5), (0.25, 0, 0), sub=1), 0.01, 0.6, M_SLEEK)
legs = lambda n: join([cyl(0.007, 0.10, P(s * 0.032, 0.055, 0.0), seg=n, bevel=0) for s in (1, -1)] + [box(0.035, 0.06, 0.008, P(s * 0.032, 0.005, 0.012), bevel=0) for s in (1, -1)])
part('crow', 'legs', legs(8), flat(0x5a5d70), 'w_legs', None if FAST else legs(3), 0.01, 0.5, M_HARD)
for S, s in (('L', 1), ('R', -1)):
    inner = lambda sub, s=s: B(0.13, (s * 0.155, 0.215, 0.0), (1.0, 0.10, 0.66), sub=sub)
    outer = lambda sub, s=s: B(0.14, (s * 0.355, 0.215, -0.012), (1.0, 0.08, 0.52), (0, 0, s * 0.18), sub=sub)
    feathers = [B(0.05, (s * (0.34 + 0.035 * i), 0.215, -0.09 + 0.02 * i), (0.32, 0.12, 1.4), (0, 0, s * (0.15 + 0.16 * i)), sub=2) for i in range(5)]
    part('crow', 'wing' + S, inner(3), crow_col, 'w_wing' + S, None if FAST else inner(1), 0.02, 0.5, M_SLEEK)
    part('crow', 'tip' + S, join([outer(3)] + feathers), crow_col, 'w_tip' + S, None if FAST else outer(1), 0.03, 0.5, M_SLEEK)

# ================================================================== owl
bones(('o_body', None, (0, 0.04, 0)), ('o_head', 'o_body', (0, 0.40, 0.0)), ('o_wingL', 'o_body', (0.13, 0.36, 0)), ('o_wingR', 'o_body', (-0.13, 0.36, 0)))
hi = remesh(join([B(0.165, (0, 0.215, 0.0), (1.0, 1.22, 0.95)), B(0.145, (0, 0.33, 0.0), (1.0, 1.0, 0.95)), B(0.155, (0, 0.475, 0.015), (1.12, 0.90, 0.95)),
                  B(0.05, (0, 0.06, -0.12), (1.3, 0.6, 1.6)), B(0.075, (0.062, 0.475, 0.085), (1, 1.0, 0.75)), B(0.075, (-0.062, 0.475, 0.085), (1, 1.0, 0.75))]), 0.006, 4)
hi = fur(hi, 900, 0.015, lambda x, y, z: np.stack([x * 0.4, -np.ones_like(x), -0.2 * np.ones_like(x)], -1), lambda x, y, z: 1.0 * (1 - (z > 0.09) * (y > 0.40)), seed=8, voxel=0.0055, stand=0.2, stretch=1.9)


def owl_col(co, no):
    x, y, z = game(co)
    c = np.tile(col(0xf6f2ea), (len(x), 1))
    n = fbm(co, 20, 2, 5)
    bars = sstep(0.45, 0.75, np.sin(y * 125 + np.sin(np.arctan2(x, z) * 13) * 1.3) + n * 0.4)
    c = lay(c, bars * (1 - (z > 0.02) * sstep(0.36, 0.42, y)) * (0.45 + 0.4 * (z < 0.03)), 0x6a6680)
    c = lay(c, np.maximum(spot(x, y, 0.062, 0.478, 0.072, 0.1), spot(x, y, -0.062, 0.478, 0.072, 0.1)) * (z > 0.06) * 0.55, 0xd8cdbd)
    return eyes(c, x, y, z, 0.060, 0.485, 0.040, 0.08, iris=0xffc81e, rim=0x3a3444, half=0.16)


part('owl', 'body', hi, owl_col, [('o_body', (0, 0.16, 0), (0, 0.31, 0), 0.165), ('o_head', (0, 0.47, 0.01), (0, 0.49, 0.01), 0.145)], (420, 0.013), 0.018, 1.2)
part('owl', 'beak', B(0.021, (0, 0.445, 0.160), (0.9, 1.7, 1.0), (-0.3, 0, 0)), flat(0x4a4656), 'o_head', None if FAST else B(0.022, (0, 0.445, 0.160), (0.9, 1.7, 1.0), (-0.3, 0, 0), sub=1), 0.008, 0.7, M_HARD)
for S, s in (('L', 1), ('R', -1)):
    w = lambda sub, s=s: B(0.16, (s * 0.150, 0.235, -0.025), (0.28, 1.05, 0.62), (0.12, s * -0.10, 0), sub=sub)
    part('owl', 'wing' + S, w(5), owl_col, 'o_wing' + S, None if FAST else w(2), 0.014, 0.9)

# ================================================================== fox: polar blue would vanish at dusk, so he is red and knows it
bones(('f_body', None, (0, 0.30, -0.12)), ('f_chest', 'f_body', (0, 0.31, 0.02)), ('f_head', 'f_chest', (0, 0.40, 0.20)), ('f_loot', 'f_head', (0, 0.37, 0.46)),
      ('f_earL', 'f_head', (0.06, 0.53, 0.235)), ('f_earR', 'f_head', (-0.06, 0.53, 0.235)), ('f_tail1', 'f_body', (0, 0.33, -0.22)), ('f_tail2', 'f_tail1', (0, 0.30, -0.42)),
      ('f_armL', 'f_chest', (0.065, 0.27, 0.13)), ('f_armR', 'f_chest', (-0.065, 0.27, 0.13)), ('f_legL', 'f_body', (0.065, 0.28, -0.17)), ('f_legR', 'f_body', (-0.065, 0.28, -0.17)))
hi = [TB([(0, 0.31, -0.22), (0, 0.30, -0.08), (0, 0.31, 0.08), (0, 0.35, 0.18)], lambda u: 0.088 + 0.018 * math.sin(u * 3.1), 18), TB([(0, 0.34, 0.14), (0, 0.43, 0.22)], 0.080),
      B(0.105, (0, 0.445, 0.245), (1.12, 0.92, 0.95)), TB([(0, 0.425, 0.30), (0, 0.405, 0.40), (0, 0.398, 0.44)], lambda u: 0.058 - 0.034 * u), B(0.05, (0.075, 0.41, 0.25)), B(0.05, (-0.075, 0.41, 0.25))]
for s in (1, -1):
    hi += [TB([(s * 0.062, 0.30, 0.13), (s * 0.065, 0.15, 0.125), (s * 0.065, 0.035, 0.135)], lambda u: 0.042 - 0.017 * u), B(0.030, (s * 0.065, 0.024, 0.155), (1, 0.75, 1.4)),
           TB([(s * 0.065, 0.29, -0.17), (s * 0.068, 0.17, -0.145), (s * 0.066, 0.10, -0.205), (s * 0.066, 0.03, -0.185)], lambda u: 0.062 - 0.038 * min(1, u * 1.4)), B(0.030, (s * 0.066, 0.024, -0.165), (1, 0.75, 1.4))]
FT = [(0, 0.33, -0.21), (0, 0.31, -0.34), (0, 0.29, -0.48), (0, 0.33, -0.62), (0, 0.38, -0.70)]
hi.append(TB(FT, lambda u: 0.030 + 0.072 * math.sin(min(1, u * 0.98) * math.pi) ** 0.8, 18, 30))
hi = remesh(join(hi), 0.007, 3)
hi = fur(hi, 1500, lambda x, y, z: 0.013 + 0.009 * sstep(-0.3, -0.4, z), lambda x, y, z: np.stack([x * 1.5, -0.35 * np.ones_like(x), -np.ones_like(x)], -1),
         lambda x, y, z: sstep(0.10, 0.2, y) * (1 - sstep(0.28, 0.33, z)), seed=12, voxel=0.0055, stand=0.35)


def fox_col(co, no):
    x, y, z = game(co)
    ax = np.abs(x)
    n = fbm(co, 14, 2, 9)
    c = np.tile(col(0xe8601c), (len(x), 1))
    c = lay(c, 1 - sstep(0.17, 0.215, y + n * 0.02 + 0.0 * z), 0x33303e)
    cream = (z > 0.20) * (1 - sstep(0.395, 0.42, y - ax * 0.55 + (z > 0.33) * -0.012))
    cream = np.maximum(cream, sstep(0.14, 0.19, z) * (1 - sstep(0.36, 0.40, y)) * sstep(0.2, 0.24, y))
    c = lay(c, cream, 0xfdf3e2)
    c = lay(c, sstep(-0.575, -0.61, z + n * 0.03), 0xfdf6ea)
    c = eyes(c, x, y, z, 0.050, 0.462, 0.021, 0.28, iris=0xffc23a, rim=0x3a2230, half=0.35)
    return lay(c, sstep(0.440, 0.452, z), 0x2c2830)


SE = [('f_body', (0, 0.30, -0.20), (0, 0.30, -0.06), 0.09), ('f_chest', (0, 0.31, 0.04), (0, 0.35, 0.16), 0.09), ('f_head', (0, 0.44, 0.24), (0, 0.40, 0.42), 0.095),
      ('f_tail1', (0, 0.32, -0.27), (0, 0.30, -0.38), 0.065), ('f_tail2', (0, 0.30, -0.46), (0, 0.37, -0.68), 0.10)]
for S, s in (('L', 1), ('R', -1)):
    SE += [('f_arm' + S, (s * 0.065, 0.22, 0.13), (s * 0.065, 0.02, 0.15), 0.045), ('f_leg' + S, (s * 0.066, 0.22, -0.16), (s * 0.066, 0.02, -0.18), 0.05)]
part('fox', 'body', hi, fox_col, SE, (820, 0.012), 0.016, 1.1)
for S, s in (('L', 1), ('R', -1)):
    e = remesh(join([B(0.046 * (1 - i / 8) + 0.006, (s * (0.062 + i * 0.005), 0.515 + i * 0.018, 0.235), (1, 0.8, 0.40)) for i in range(8)]), 0.005, 2)
    part('fox', 'ear' + S, e, lambda co, no: lay(lay(np.tile(col(0xe8601c), (len(co), 1)), sstep(0.57, 0.60, game(co)[1]), 0x33303e), sstep(0.5, 0.8, -no[:, 1]) * (game(co)[1] < 0.6), 0xfdf3e2), 'f_ear' + S, 28, 0.01, 0.9)
# what he has in his mouth is not his
gift_hi = join([dress(box(0.20, 0.20, 0.18, P(0, 0.30, 0.49), bevel=0.012), M_HARD, 0x25a8c8), dress(box(0.205, 0.045, 0.185, P(0, 0.30, 0.49), bevel=0.006), M_HARD, 0xffd23a), dress(box(0.045, 0.205, 0.185, P(0, 0.30, 0.49), bevel=0.006), M_HARD, 0xffd23a),
                dress(B(0.035, (0.035, 0.405, 0.49), (1.3, 0.8, 0.6)), M_HARD, 0xffd23a), dress(B(0.035, (-0.035, 0.405, 0.49), (1.3, 0.8, 0.6)), M_HARD, 0xffd23a)])
gift_hi.name = 'loot_hi'
SPEC['loot'] = [(None if FAST else join([box(0.205, 0.205, 0.185, P(0, 0.30, 0.49), bevel=0), B(0.036, (0.035, 0.405, 0.49), (1.3, 0.8, 0.6), sub=1), B(0.036, (-0.035, 0.405, 0.49), (1.3, 0.8, 0.6), sub=1)], 'loot_all'), [gift_hi], 0.012, 0.6, 'f_loot')]

# ================================================================== hare
bones(('h_body', None, (0, 0.12, -0.08)), ('h_head', 'h_body', (0, 0.25, 0.10)), ('h_earL', 'h_head', (0.03, 0.37, 0.115)), ('h_earR', 'h_head', (-0.03, 0.37, 0.115)),
      ('h_front', 'h_body', (0, 0.13, 0.10)), ('h_back', 'h_body', (0, 0.10, -0.10)))
hi = remesh(join([B(0.125, (0, 0.155, -0.07), (0.95, 1.0, 1.15)), B(0.085, (0, 0.18, 0.06), (0.95, 1.05, 1.0)), B(0.080, (0, 0.305, 0.125), (0.98, 0.98, 1.12)), B(0.045, (0, 0.28, 0.185), (1.1, 0.85, 0.8)), B(0.045, (0, 0.17, -0.215))]), 0.006, 3)
hi = fur(hi, 600, 0.013, lambda x, y, z: np.stack([x, -0.4 * np.ones_like(x), -np.ones_like(x)], -1), lambda x, y, z: 1.0 * (z < 0.13), seed=14, voxel=0.0055, stand=0.3)


def hare_col(co, no):
    x, y, z = game(co)
    c = cmix(0xb98f66, 0xd9bd92, 0.5 + 0.8 * fbm(co, 18, 2, 3))
    c = lay(c, sstep(0.3, 0.8, -no[:, 2]), 0xf6ead6)
    c = lay(c, spot(x, y, 0, 0.17, 0.05) * (z < -0.18), 0xffffff)
    c = lay(c, spot(x, y, 0, 0.275, 0.042) * (z > 0.17), 0xf6ead6)
    c = eyes(c, x, y, z, 0.050, 0.322, 0.021, 0.10)
    return lay(c, spot(x, y, 0, 0.297, 0.011) * (z > 0.19), 0xf07a88)


part('hare', 'body', hi, hare_col, [('h_body', (0, 0.15, -0.10), (0, 0.18, 0.05), 0.12), ('h_head', (0, 0.30, 0.12), (0, 0.30, 0.15), 0.08)], (260, 0.012), 0.016, 1.0)
for S, s in (('L', 1), ('R', -1)):
    e = lambda sub, s=s: B(0.085, (s * 0.040, 0.455, 0.10), (0.30, 1.0, 0.20), (0.12, s * 0.10, 0), sub=sub)
    part('hare', 'ear' + S, e(4), lambda co, no: lay(lay(np.tile(col(0xb98f66), (len(co), 1)), sstep(0.3, 0.7, -no[:, 1]), 0xf0a9a0), sstep(0.505, 0.52, game(co)[1]), 0x4a3a40), 'h_ear' + S, None if FAST else e(1), 0.01, 0.8)
fr = lambda sub: join([B(0.030, (s * 0.045, 0.045, 0.115), (0.9, 1.5, 1.2), sub=sub) for s in (1, -1)])
bk = lambda sub: join([B(0.038, (s * 0.085, 0.036, -0.045), (0.85, 0.85, 2.0), sub=sub) for s in (1, -1)])
part('hare', 'front', fr(3), hare_col, 'h_front', None if FAST else fr(1), 0.01, 0.6)
part('hare', 'back', bk(3), hare_col, 'h_back', None if FAST else bk(1), 0.01, 0.6)

# ================================================================== seal: a professional disappointment, seen from the waist up
bones(('s_body', None, (0, 0, 0)), ('s_head', 's_body', (0, 0.36, 0.02)), ('s_flipL', 's_body', (0.17, 0.20, 0.06)), ('s_flipR', 's_body', (-0.17, 0.20, 0.06)))
hi = remesh(join([TB([(0, -0.42, -0.10), (0, -0.10, -0.02), (0, 0.10, 0.0), (0, 0.24, 0.01)], lambda u: 0.235 - 0.05 * max(0, u - 0.35), 22), B(0.215, (0, 0.24, 0.01), (0.98, 0.9, 0.95)), B(0.175, (0, 0.37, 0.025), (1, 1, 1)), B(0.165, (0, 0.51, 0.04), (1.05, 0.94, 1.05)),
                  B(0.066, (0.046, 0.480, 0.185), (1, 0.82, 0.9)), B(0.066, (-0.046, 0.480, 0.185), (1, 0.82, 0.9)), B(0.05, (0, 0.445, 0.17), (1, 0.6, 1))]), 0.008, 14)


def seal_col(co, no):
    x, y, z = game(co)
    n = fbm(co, 13, 2, 6)
    c = np.tile(col(0x94a1b8), (len(x), 1))
    c = lay(c, sstep(0.16, 0.26, n) * (z < 0.12), 0x5e6a84)
    c = lay(c, sstep(0.08, 0.16, z - np.abs(x) * 0.35) * (1 - sstep(0.38, 0.46, y)), 0xd5dbe6)
    c = lay(c, np.maximum(spot(x, y, 0.046, 0.478, 0.060), spot(x, y, -0.046, 0.478, 0.060)) * (z > 0.15), 0xd5dbe6)
    c = lay(c, spot(np.abs(x) % 0.024, y % 0.022, 0.012, 0.011, 0.0042) * (np.abs(np.abs(x) - 0.055) < 0.034) * (np.abs(y - 0.474) < 0.026) * (z > 0.19), 0x3a4054)
    c = eyes(c, x, y, z, 0.082, 0.558, 0.036, 0.11, rim=0x5e6a84)
    return lay(c, spot(x * 0.8, y, 0, 0.520, 0.021) * (z > 0.18), 0x2c2e3a)


part('seal', 'body', hi, seal_col, [('s_body', (0, -0.4, -0.05), (0, 0.24, 0.0), 0.20), ('s_head', (0, 0.51, 0.04), (0, 0.49, 0.17), 0.16)], (440, 0.016), 0.016, 0.95, M_SLEEK)
for S, s in (('L', 1), ('R', -1)):
    fl = lambda sub, s=s: B(0.17, (s * 0.245, 0.085, 0.13), (0.62, 0.95, 0.24), (0.55, s * -0.55, 0), sub=sub)
    part('seal', 'flip' + S, fl(4), seal_col, 's_flip' + S, None if FAST else fl(1), 0.02, 0.6, M_SLEEK)

# ================================================================== look at them
ORDER = ['penguin', 'cat', 'crow', 'owl', 'fox', 'hare', 'seal']
if FAST:
    for i, sp in enumerate(ORDER):
        extra = {'penguin': 'paddle', 'fox': 'loot'}.get(sp)
        for _, his, *_r in SPEC[sp] + (SPEC[extra] if extra else []):
            for h in his:
                apply(h)
                h.data.transform(Matrix.Translation(((i % 4 - 1.5) * 1.0, (i // 4) * -1.3, 0)))
    preview('life_critters_high', [h for v in SPEC.values() for q in v for h in q[1]], views=((-24, 20), (24, 14)), res=1400, samples=32, dist=0.8)
    sys.exit(0)

# ================================================================== one atlas
flatlist = [(sp, q) for sp, v in SPEC.items() for q in v]
for sp, (lo, his, cage, texel, bone) in flatlist:
    lo['texel'] = texel
    fill(lo, (1, 1, 1))
    smooth(lo, 40 if sp in ('paddle', 'loot') else 180)
lows = unwrap_parts([q[0] for _, q in flatlist], 0.004)
jobs = []
for (sp, (_, his, cage, texel, bone)), lo in zip(flatlist, lows):
    world = [h for q in SPEC[sp] for h in q[1]]
    jobs.append((lo, his, cage, world))
baked = bake_parts(jobs, size=SIZE, samples=20, ao_dist=0.14)
M = atlas_material('critters', baked, SIZE, occlusion=0.55, occ_tint=(0.52, 0.48, 0.60), margin=6, dump=os.path.join(kit.SHOTS, 'life_critters_atlas.png'))
for _, q in flatlist:
    for h in q[1]:
        bpy.data.objects.remove(h)

# ================================================================== skin, one mesh per species
rig = rig_from(BONES)
meshes = {}
for (sp, (_, his, cage, texel, bone)), lo in zip(flatlist, lows):
    wear(lo, M)
    if isinstance(bone, str):
        rigid(lo, bone)
    else:
        def side(b, x, y, z):
            k = np.ones_like(x)
            if b[-1] in 'LR':
                k = sstep(-0.01, 0.03, x * (1 if b[-1] == 'L' else -1))
            return k + 1e-9
        envelope(lo, bone, 5.0, limit=side)
    meshes.setdefault(sp, []).append(lo)
out = []
for sp, obs in meshes.items():
    o = join(obs, sp) if len(obs) > 1 else obs[0]
    o.name = o.data.name = sp
    smooth(o, 40 if sp in ('paddle', 'loot') else 180)
    skin(o, rig)
    print(f'NOTE {sp}: {tri_count(o)} tris', flush=True)
    out.append(o)

# ================================================================== the ice hole, and what the elves put up beside it
rng = random.Random(21)
ring = []
for i in range(13):
    a = i / 13 * math.tau
    r = 0.80 + rng.uniform(-0.03, 0.05)
    ring.append(paint(box(rng.uniform(0.34, 0.44), rng.uniform(0.20, 0.30), rng.uniform(0.12, 0.24), (math.cos(a) * r, math.sin(a) * r, 0.06), (rng.uniform(-0.15, 0.15), rng.uniform(-0.15, 0.15), a + math.pi / 2), bevel=0.04, seg=1), tile('plain'), 0xbfe2f6 if i % 3 else 0xe8f4fc))
sheet_ = paint(cyl(1.02, 0.05, (0, 0, 0.018), seg=28, bevel=0.02), tile('plain'), 0xdcecf8)
water = paint(cyl(0.72, 0.02, (0, 0, 0.045), seg=24, bevel=0), tile('plain'), 0x1f5f8e)
rings = [paint(torus(q, 0.008, (0.05, 0, 0.056), seg=24, ring=4), tile('plain'), 0x6fb4d8) for q in (0.36, 0.56)]
hole = join(ring + [sheet_, water] + rings, 'hole')
ao([hole], distance=0.5, samples=24, strength=0.7, floor=False)
smooth(hole, 40)

pose(rig, {'w_wingL.s': 0.001, 'w_wingR.s': 0.001})
shift = {'penguin': (-1.5, 0), 'paddle': (-1.5, 0), 'cat': (-0.6, 0), 'crow': (0.2, 0), 'owl': (0.8, 0), 'fox': (1.6, 0), 'loot': (1.6, 0), 'hare': (-0.9, -1.0), 'seal': (0.6, -1.4)}
show = []
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
for o in out:
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    q = link(bpy.data.objects.new('show_' + o.name, me))
    q.location = (shift[o.name][0], shift[o.name][1], 0)
    show.append(q)
hq = copy(hole)
hq.location = (0.6, -1.4, 0)
show.append(hq)
for o in out + [hole]:
    o.hide_render = True
preview('life_critters', show, views=((-20, 20), (28, 16)), res=1300, samples=32, dist=0.75)
for o in show:
    bpy.data.objects.remove(o)
for o in out + [hole]:
    o.hide_render = False
pose(rig, {})
export_hero('life_critters', [rig, hole])
