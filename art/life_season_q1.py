"""
The year's decorations, January to March. Nodes: jan_*, feb_*, mar_* (see MONTHS in src/assets/life/seasons.ts).

    node tools/art.mjs life_season_q1            build all three months and export
    node tools/art.mjs life_season_q1 jan        build one month, preview only (shots/art/life_season_q1_jan.png)
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from life_seasonlib import *

reset()
ONLY = wanted()
MONTHS = {}


def month(name, makers):
    if ONLY is None or name in ONLY:
        MONTHS[name] = [f() for f in makers]


# ================================================================== JANUARY: the morning after
def fir_tier(r, h, col, seed):
    rng = random.Random(seed)
    ob = lathe([(0.0, 0.0), (r, 0.0), (r * 0.48, h * 0.55), (0.03, h)], 9)

    def f(co):
        if co.z < 0.01 and co.length > r * 0.5:
            a = math.atan2(co.y, co.x)
            k = 1.2 if round(a / math.tau * 9) % 2 else 0.8
            return Vector((co.x * k, co.y * k, -h * 0.2 * rng.random()))
    warp(ob, f)
    return P(smooth(ob, 180), col, bottom=mixc(col, 0x9a6a2a, 0.55))


def dead_tree(L=4.0, seed=0, baubles=2):
    """A used Christmas tree. Lies along +X, trunk end at the origin."""
    rng = random.Random(seed)
    ps = [P(cyl(0.13, L * 0.95, (L * 0.47, 0, 0), (0, math.pi / 2, 0), r2=0.04, seg=6, bevel=0), DKWOOD)]
    cols = (0x3f9a4c, 0x4f9440, 0x6a9a3c, 0x5a8a36)
    for i in range(4):
        k = i / 3
        r = L * (0.3 - 0.17 * k)
        t = fir_tier(r, L * 0.36, cols[(i + seed) % 4], seed * 7 + i)
        ps.append(moved(t, (L * (0.16 + 0.2 * i), 0, 0), (0, math.pi / 2, rng.uniform(0, 1))))
    for i in range(baubles):
        a = rng.uniform(0.3, 2.8)
        x = L * rng.uniform(0.3, 0.7)
        ps.append(S(0.17, (x, math.cos(a) * L * 0.17, math.sin(a) * L * 0.17), rng.choice((RED, GOLD, BLUE)), sub=1))
    for rot in (0, math.pi / 2):     # the stand nobody took off
        ps.append(B(0.12, 1.1, 0.12, (0.02, 0, 0), WOOD, (rot, 0, 0), bv=0.02))
    return join(ps)


def jan_trees():
    s = [
        moved(dead_tree(4.2, 1), (-2.3, 0.9, 0.55), (0.2, -0.04, -0.12)),
        moved(dead_tree(3.8, 2), (2.0, -0.2, 0.5), (0.5, -0.05, 3.0)),
        moved(dead_tree(3.6, 3), (-1.9, -0.5, 1.25), (1.2, -0.2, 0.22)),
        moved(dead_tree(4.0, 4, 3), (0.5, 0.9, 0.2), (0.3, -1.25, 1.9)),      # one still stands, more or less
    ]
    s.append(moved(sign(['FREE', ('TREES', 0.4, BLACK)], 0.8, CREAM, RED, edge=DKWOOD, post_h=0.9, tilt=0.07), (1.5, -1.7, 0), (0, 0, -0.1)))
    s.append(S(0.2, (-1.6, -1.7, 0.17), GOLD, sub=1))
    s.append(S(0.18, (0.1, -2.0, 0.15), RED, sub=1))
    s.append(T([(-2.2, -1.2, 0.08), (-1.2, -1.5, 0.5), (-0.4, -1.3, 0.1), (0.4, -1.7, 0.07)], (0.09, 0.03), 0xcfd6e6, seg=4, steps=10))    # tinsel
    tip = (0.5 - 4.0 * 0.3 * 0.36, 0.9 - 4.0 * 0.95 * 0.31, 0.2 + 4.0 * 0.93)
    star = [S(0.36, (0, 0, -0.42), YEL, (1, 0.35, 1), sub=1), string((0, 0, 0), (0, 0, -0.12), 0.025, GOLD)]
    mv = [Mover('star', [moved(join(star), tip)], tip, 'sway', ax='y', amp=0.5, speed=2.3)]
    return group('jan_trees', s, movers=mv, snow_kw=dict(tris=320, thick=0.12, slope=0.62))


def jan_bottles():
    rng = random.Random(5)
    s = [B(1.5, 1.3, 1.5, (0, 0, 0.85), 0x2a9f72, bv=0.1), B(1.62, 1.42, 0.14, (0, 0, 1.6), 0x23805e, bv=0.05)]
    for sx in (-1, 1):
        s.append(P(cyl(0.2, 0.14, (sx * 0.6, 0.55, 0.2), (0, math.pi / 2, 0), seg=8, bevel=0.02), BLACK))
    s.append(TX('GLASS', 0.36, WHITE, (0, -0.65, 0.95)))
    cols = (0x2f9a5a, 0x35b06a, 0xa8642a, 0x3a78c8, 0xe6dcb0)
    for i in range(8):   # the bin is full
        a = rng.uniform(0, math.tau)
        d = rng.uniform(0, 0.45)
        s.append(moved(bottle(rng.uniform(0.85, 1.1), rng.choice(cols)), (math.cos(a) * d, math.sin(a) * d * 0.8, 1.42 + rng.uniform(0, 0.2)),
                       (rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6), 0)))
    for i, (x, y) in enumerate(((-1.45, -0.5), (-1.15, -1.1), (1.35, -0.95), (-1.6, 0.4))):   # and so is the snow
        s.append(moved(bottle(rng.uniform(0.9, 1.15), cols[i % 5]), (x, y, -0.15), (rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5), 0)))
    s.append(moved(bottle(1.05, 0x2f9a5a), (0.1, -1.3, 0.18), (math.pi / 2, 0, 1.2)))
    s.append(moved(crate(1.0, 0.8, 0.5, 0xc0392b, DKRED), (1.45, -0.1, 0), (0, 0, 0.3)))
    for i in range(4):
        s.append(moved(bottle(0.8, cols[i]), (1.25 + 0.3 * (i % 2), -0.25 + 0.3 * (i // 2), 0.2), (0, 0, 0.3)))
    for i, c in enumerate((HOT, YEL, SKY)):   # streamers thrown over it
        a = i * 2.1 + 1.0
        pts = [(math.cos(a) * 0.3, math.sin(a) * 0.3, 1.72), (math.cos(a) * 0.86, math.sin(a) * 0.75, 1.66), (math.cos(a) * 0.95, math.sin(a) * 0.85, 0.9),
               (math.cos(a) * 1.25, math.sin(a) * 1.1, 0.12), (math.cos(a + 0.5) * 1.7, math.sin(a + 0.5) * 1.5, 0.06)]
        s.append(T(pts, (0.07, 0.025), c, seg=4, steps=10))
    lid = [B(1.62, 1.42, 0.12, (0, -0.71, 0.0), 0x23805e, bv=0.05)]
    mv = [Mover('lid', [moved(join(lid), (0, 0.71, 1.7), (-1.9, 0, 0))], (0, 0.71, 1.7), 'sway', ax='x', amp=0.12, speed=1.7)]
    return group('jan_bottles', s, movers=mv, snow_kw=dict(tris=220, thick=0.1), scale=1.3)


def jan_snowman():
    ps, hc, hr = snowman(1.0, 0xeaf0fa, melt=0.12)
    s = list(ps)
    s.append(moved(party_hat(0.36, 0.9), (hc[0] + 0.12, 0.05, hc[2] + hr * 0.72), (0.1, 0.42, 0)))
    # one arm holds the bottle, the other gave up
    s.append(T([(0.6, 0, 1.75), (1.2, -0.25, 2.0), (1.55, -0.4, 2.4)], 0.06, DKWOOD, seg=5, steps=5))
    s.append(moved(bottle(1.0, 0x35b06a), (1.55, -0.45, 2.15), (0.3, 0.5, 0)))
    s.append(T([(-0.6, 0, 1.7), (-1.15, -0.15, 1.35), (-1.5, -0.2, 0.75)], 0.06, DKWOOD, seg=5, steps=5))
    s.append(P(torus(hr * 0.86, 0.15, (hc[0] - 0.03, 0, hc[2] - hr * 0.72), seg=10, ring=5), HOT))
    s.append(B(0.22, 0.09, 0.75, (hc[0] + 0.3, -hr * 0.84, hc[2] - hr * 1.2), HOT, (0.2, 0, 0.1), bv=0.03))
    s.append(B(hr * 1.5, 0.1, hr * 0.36, (hc[0], -hr * 0.92, hc[2] + hr * 0.3), BLACK, bv=0.05))      # shades: the light hurts
    rng = random.Random(3)
    for i in range(12):   # confetti
        a, d = rng.uniform(0, math.tau), rng.uniform(1.2, 1.85)
        s.append(P(cyl(0.13, 0.035, (math.cos(a) * d, math.sin(a) * d, 0.04), (rng.uniform(-0.2, 0.2), 0, 0), seg=5, bevel=0), rng.choice((HOT, YEL, SKY, LIME, ORANGE))))
    s.append(moved(party_hat(0.32, 0.75, (SKY, WHITE), YEL), (-1.45, -1.0, 0.3), (1.4, 0, 0.7)))
    mouth = (hc[0], -hr * 0.95, hc[2] - hr * 0.22)
    blow = [banded(0.08, 1.0, (YEL, HOT), 5, 6, r2=0.05), S(0.16, (0, 0, 1.0), HOT, (1, 1, 0.6), sub=1)]
    mv = [Mover('blower', [moved(join(blow), mouth, (math.pi / 2 + 0.12, 0, 0.25))], mouth, 'grow', ax='y', lo=0.18, speed=0.9)]
    return group('jan_snowman', s, movers=mv, snow_kw=None, scale=1.22)


def jan_gym():
    s = []
    # the treadmill, folded up for good
    deck = [B(1.4, 0.34, 3.0, (0, 0, 1.5), IRON, bv=0.1), B(1.1, 0.08, 2.6, (0, -0.2, 1.5), BLACK, bv=0.02),
            B(1.5, 0.3, 0.5, (0, -0.1, 3.1), 0x39415a, bv=0.1), B(1.0, 0.06, 0.3, (0, -0.27, 3.12), 0x7fe0ff, bv=0.02)]
    s.append(J(deck, (-0.5, 0.75, 0.0), (-0.22, 0, 0.12)))
    for sx in (-1, 1):
        s.append(B(0.16, 1.5, 0.16, (-0.5 + sx * 0.75, 0.3, 0.1), GREY, (0, 0, 0.12), bv=0.05))
    # barbell on its stands, a kettlebell, the mat
    for sx in (-1, 1):
        s.append(post(1.5, 0.08, GREY, (sx * 0.8, -0.7, 0)))
        s.append(B(0.5, 0.5, 0.1, (sx * 0.8, -0.7, 0.05), GREY, bv=0.03))
        for k, (rr, c) in enumerate(((0.55, RED), (0.45, BLUE), (0.34, YEL))):
            s.append(P(cyl(rr, 0.14, (sx * (1.25 + 0.16 * k), -0.7, 1.52), (0, math.pi / 2, 0), seg=12, bevel=0.03), c))
    s.append(P(cyl(0.06, 3.5, (0, -0.7, 1.52), (0, math.pi / 2, 0), seg=6, bevel=0), GREY))
    s.append(S(0.4, (1.55, -1.75, 0.34), 0xe05a20, (1, 1, 0.9), sub=2))
    s.append(P(torus(0.24, 0.07, (1.55, -1.75, 0.76), (math.pi / 2, 0, 0.4), seg=8, ring=5), 0xe05a20))
    s.append(P(cyl(0.26, 1.4, (-1.5, -1.75, 0.26), (math.pi / 2, 0, 1.2), seg=10, bevel=0.03), PURPLE))
    s.append(moved(sign(['USED', 'ONCE'], 0.5, YEL, BLACK, post_h=0.55, tilt=-0.06), (0.05, -1.9, 0), (0, 0, 0.08)))
    tag_at = (0.9, 0.45, 2.95)
    tag = [string((0, 0, 0), (0, 0, -0.3), 0.02), B(0.7, 0.05, 0.5, (0, 0, -0.55), RED, bv=0.04), TX('$0', 0.34, WHITE, (0, -0.025, -0.55))]
    mv = [Mover('tag', [moved(join(tag), tag_at)], tag_at, 'sway', ax='y', amp=0.45, speed=2.0)]
    return group('jan_gym', s, movers=mv, snow_kw=dict(tris=200, thick=0.14))


def jan_returns():
    s = [B(3.2, 1.0, 1.15, (0, 0, 0.575), RED, bv=0.08), B(3.4, 1.2, 0.14, (0, 0, 1.2), CREAM, bv=0.05)]
    for i in range(4):
        s.append(B(0.4, 0.06, 1.0, (-1.2 + i * 0.8, -0.5, 0.56), WHITE, bv=0.02))
    for sx in (-1, 1):
        s.append(post(3.6, 0.12, DKWOOD, (sx * 1.6, 0.35, 0)))
    s.append(moved(board(3.9, 1.05, GREEN, GOLD), (0, 0.3, 3.4)))
    s.append(TX('RETURNS', 0.68, WHITE, (0, 0.25, 3.4)))
    # what came back
    s.append(moved(gift(0.9, 0.8, 0.6, BLUE, YEL, bow=False), (-1.0, -0.05, 1.27), (0, 0, 0.3)))
    s.append(moved(gift(0.6, 0.6, 0.5, PURPLE, LIME), (-0.9, 0.0, 1.87), (0, 0, -0.2)))
    s.append(moved(gift(0.7, 0.6, 0.45, ORANGE, WHITE, bow=False), (0.9, 0.0, 1.27), (0, 0, -0.25)))
    s.append(moved(gift(1.0, 0.9, 0.8, HOT, WHITE), (2.1, -1.0, 0), (0, 0, 0.5)))
    s.append(moved(gift(0.7, 0.7, 0.55, TEAL, RED, bow=False), (2.2, -0.95, 0.8), (0.0, 0.12, -0.3)))
    s.append(moved(gift(0.8, 0.7, 0.5, ORANGE, BLUE), (-2.2, -0.8, 0), (0, 0, -0.4)))
    for sx in (-1, 1):   # the queue nobody joined
        s.append(C(0.07, 1.0, (sx * 1.2, -1.9, 0.5), GOLD, seg=7))
        s.append(C(0.22, 0.08, (sx * 1.2, -1.9, 0.04), GOLD, seg=8))
        s.append(S(0.11, (sx * 1.2, -1.9, 1.04), GOLD, sub=1))
    s.append(T(arc((-1.2, -1.9, 0.95), (1.2, -1.9, 0.95), 5, 0.28), 0.05, CRIMSON, seg=5, steps=8))
    hang = (0, 0.25, 2.85)
    no = [board(2.9, 0.62, YEL, BLACK), TX('NO REFUNDS', 0.38, BLACK, (0, -0.05, 0))]
    no = moved(join(no), (0, 0.25, 2.42))
    ch = [string((sx * 1.2, 0.25, 2.85), (sx * 1.2, 0.25, 2.7), 0.025, GREY) for sx in (-1, 1)]
    mv = [Mover('no', [no] + ch, hang, 'sway', ax='x', amp=0.2, speed=1.9)]
    return group('jan_returns', s, movers=mv, snow_kw=dict(tris=260, thick=0.13))


# ================================================================== FEBRUARY: love is in the air, briefly
def feb_arch():
    s = []
    R = 2.05
    cols = (HOT, RED, PINK, WHITE)
    for i in range(13):
        a = math.pi * i / 12
        r = 0.5 + 0.07 * ((i * 7) % 3)
        s.append(moved(balloon(r, cols[i % 4], heart=(i % 3 == 1)), (math.cos(a) * R, 0.14 * ((i % 2) * 2 - 1), 0.75 + math.sin(a) * 2.9), (0, (math.pi / 2 - a) * 0.7, 0)))
    for sx in (-1, 1):
        s.append(moved(gift(1.0, 1.0, 0.55, RED if sx < 0 else HOT, WHITE, bow=False), (sx * R, 0, 0)))
    mv = []
    top = (0, 0, 4.0)
    big = [moved(balloon(1.05, RED, heart=True), (0, 0, top[2] + 1.75)), string(top, (0, 0, top[2] + 0.75), 0.025)]
    mv.append(Mover('big', big, top, 'bob', amp=0.14, amp2=0.1, speed=1.3))
    for k, sx in enumerate((-1, 1)):
        at = (sx * (R + 0.2), -0.3, 0.55)
        tip = (sx * (R + 0.9), -0.5, 2.6 + 0.5 * k)
        loose = [moved(balloon(0.6, PINK if k else HOT, heart=True), (tip[0], tip[1], tip[2] + 0.62)), string(at, tip, 0.02)]
        mv.append(Mover('loose%d' % k, loose, at, 'bob', amp=0.1, amp2=0.16, speed=1.7 + 0.4 * k))
    return group('feb_arch', s, movers=mv, snow_kw=None)


def feb_table():
    s = [L([(0, 0), (0.98, 0), (0.94, 0.1), (0.82, 0.9), (0.86, 0.98), (0, 0.98)], WHITE, 12, sp=0)]
    s.append(C(0.55, 0.03, (0, 0, 0.995), HOT, seg=12, bv=0))
    s.append(C(0.3, 0.04, (-0.12, -0.42, 1.02), CREAM, seg=10, bv=0.01))                # one plate
    s.append(moved(heart(0.26, 0.08, RED, bv=0.02), (-0.12, -0.42, 1.08), (math.pi / 2, 0, 0)))
    s.append(moved(bottle(0.62, 0x7a1f3a, GOLD), (0.42, 0.05, 0.98)))
    s.append(L([(0, 0), (0.09, 0), (0.02, 0.04), (0.02, 0.2), (0.1, 0.3), (0.09, 0.42), (0, 0.3)], 0xbfe6f5, 6, loc=(0.25, -0.35, 0.99)))
    s.append(C(0.1, 0.1, (-0.4, 0.2, 1.04), GOLD, seg=8))
    s.append(C(0.055, 0.5, (-0.4, 0.2, 1.3), CREAM, seg=6, bv=0.01))
    s.append(L([(0, 0), (0.08, 0), (0.1, 0.2), (0.04, 0.3), (0, 0.3)], SKY, 6, loc=(0.05, 0.4, 0.99)))   # vase, one rose
    s.append(moved(tulip(0.6, RED, 0.08), (0.05, 0.4, 1.2)))
    s.append(moved(chair(0.8, 0.72, 1.7, DKWOOD, RED), (-0.25, -1.3, 0), (0, 0, math.pi + 0.25)))
    s.append(moved(sign(['TABLE', 'FOR 1'], 0.26, CREAM, DKRED, edge=GOLD, post_h=0.75), (1.35, -0.75, 0), (0, 0, -0.3)))
    wick = (-0.4, 0.2, 1.56)
    mv = [Mover('flame', [moved(flame(0.3), wick)], wick, 'flick', amp=0.3, speed=11)]
    at = (0.95, 0.75, 0.05)   # a balloon that has seen better evenings
    sad = [moved(balloon(0.36, HOT, heart=True), (at[0] + 0.35, at[1] + 0.1, at[2] + 1.05), (0, -0.5, 0)), string(at, (at[0] + 0.3, at[1] + 0.1, at[2] + 0.68), 0.015)]
    mv.append(Mover('sad', sad, at, 'bob', amp=0.05, amp2=0.12, speed=1.1))
    return group('feb_table', s, movers=mv, snow_kw=None, scale=1.5)


def feb_cupid():
    s = []
    tg = [heart(2.3, 0.16, WHITE), moved(heart(1.75, 0.16, HOT, 0.04), (0, -0.05, 0.04)), moved(heart(1.15, 0.16, WHITE, 0.04), (0, -0.1, 0.07)),
          moved(heart(0.55, 0.16, RED, 0.03), (0, -0.15, 0.1))]
    s.append(J(tg, (0, 0.15, 2.2), (-0.2, 0, 0)))
    for x, y in ((-0.9, 0.0), (0.9, 0.0), (0, 1.1)):
        s.append(T([(x, y, 0), (x * 0.25, 0.3 + y * 0.1, 2.9)], 0.07, WOOD, seg=5, steps=2))
    rng = random.Random(8)
    spots_ = ((-1.9, -0.6), (-1.3, -1.5), (0.3, -1.7), (1.6, -1.2), (2.0, -0.1), (-0.5, -0.9), (1.0, -0.5))
    for i, (x, y) in enumerate(spots_[1:]):     # everywhere but the target
        L_ = rng.uniform(1.3, 1.6)
        s.append(moved(arrow(L_, feather=(RED, HOT, WHITE)[i % 3]), (x, y, L_ * 0.82), (math.pi + rng.uniform(-0.45, 0.45), rng.uniform(-0.45, 0.45), 0)))
    s.append(moved(arrow(1.4, feather=HOT), (-0.72, 0.3, 1.0), (math.pi / 2 + 0.3, 0, 0.5)))    # in the easel
    sg = sign(['HITS', ('0', 0.8, RED)], 0.4, CREAM, BLACK, edge=RED, post_h=0.8)
    s.append(moved(sg, (2.0, 0.7, 0), (0, 0, -0.35)))
    s.append(moved(arrow(1.4), (2.3, 0.45, 1.75), (math.pi / 2 - 0.2, 0, -0.5)))                 # in the scoreboard
    bow = T([(-0.9, 0, 0.08), (-0.5, 0.35, 0.08), (0, 0.45, 0.08), (0.5, 0.35, 0.08), (0.9, 0, 0.08)], 0.05, GOLD, seg=5, steps=10)
    s.append(moved(bow, (-1.6, -1.9, 0), (0, 0, 0.4)))
    x, y = spots_[0]
    q = [moved(arrow(1.5, feather=RED), (0, 0, 1.2), (math.pi, 0, 0))]
    mv = [Mover('twang', [moved(join(q), (x, y, 0), (0.3, -0.3, 0))], (x, y, 0), 'sway', ax='y', amp=0.07, speed=13)]
    return group('feb_cupid', s, movers=mv, snow_kw=dict(tris=150, thick=0.1, slope=0.75))


def inside(poly, x, z):
    hit = False
    for i in range(len(poly)):
        (x1, z1), (x2, z2) = poly[i], poly[(i + 1) % len(poly)]
        if (z1 > z) != (z2 > z) and x < x1 + (z - z1) / (z2 - z1) * (x2 - x1):
            hit = not hit
    return hit


def feb_chocs():
    box = [heart(3.2, 0.5, HOT, 0.08), moved(heart(2.8, 0.1, DKCHOC, 0.03), (0, -0.26, 0))]
    poly = heart_outline(2.4)
    rng = random.Random(4)
    k = 0
    for iz in range(6):
        for ix in range(7):
            x, z = -1.2 + ix * 0.4 + (0.2 if iz % 2 else 0), -1.05 + iz * 0.4
            if not inside(poly, x, z):
                continue
            k += 1
            if k % 3 == 0:      # somebody has been at these
                box.append(P(cyl(0.16, 0.03, (x, -0.32, z), (math.pi / 2, 0, 0), seg=7, bevel=0), GOLD))
            else:
                c = (CHOC, 0x9a5a30, CREAM, 0x5a2c1a)[k % 4]
                box.append(S(0.17, (x, -0.34, z), c, (1, 0.7, 1), sub=1))
                if k % 4 == 1:
                    box.append(S(0.06, (x, -0.47, z), HOT, sub=1))
    s = [J(box, (0, 0.2, 1.7), (-0.5, 0, 0.06))]
    s.append(B(1.6, 0.9, 0.5, (0, 0.6, 0.25), DKWOOD, bv=0.06))
    lid = [heart(3.2, 0.2, RED, 0.08), B(0.3, 0.1, 2.6, (0, -0.1, 0.1), GOLD, (0, 0.5, 0), bv=0.02), B(0.3, 0.1, 2.6, (0, -0.1, 0.1), GOLD, (0, -0.5, 0), bv=0.02),
           S(0.3, (-0.25, -0.2, 0.25), GOLD, (1, 0.6, 0.7), sub=1), S(0.3, (0.25, -0.2, 0.25), GOLD, (1, 0.6, 0.7), sub=1)]
    s.append(J(lid, (1.3, 1.5, 1.35), (-0.25, 0.1, -0.4)))
    for x, y in ((-1.5, -1.3), (-0.9, -1.6), (0.9, -1.5)):     # the wrappers
        s.append(P(cyl(0.2, 0.05, (x, y, 0.04), (0.2, 0.1, 0), seg=7, bevel=0), GOLD))
    at = (-1.55, -0.25, 2.75)
    tag = [P(cyl(0.62, 0.08, (0, 0, -0.75), (math.pi / 2, 0, 0), seg=12, bevel=0.02), YEL), TX('50%', 0.42, RED, (0, -0.05, -0.62)), TX('OFF', 0.3, RED, (0, -0.05, -0.98)),
           string((0, 0, 0), (0, 0, -0.2), 0.02)]
    mv = [Mover('tag', [moved(join(tag), at)], at, 'sway', ax='y', amp=0.3, speed=1.8)]
    return group('feb_chocs', s, movers=mv, snow_kw=dict(tris=180, thick=0.1, slope=0.7))


def feb_sorry():
    s = [B(2.8, 1.1, 1.0, (0, 0, 0.5), WHITE, bv=0.08)]
    for i in range(4):
        s.append(B(0.35, 0.06, 0.9, (-1.05 + i * 0.7, -0.55, 0.5), PINK, bv=0.02))
    for sx in (-1, 1):
        s.append(post(3.3, 0.1, WHITE, (sx * 1.3, 0.45, 0)))
        s.append(P(cyl(0.34, 0.16, (sx * 0.9, 0.62, 0.3), (0, math.pi / 2, 0), seg=10, bevel=0.03), DKRED))
    aw = sheet(3.2, 1.0, 8, 1, thick=0.05)
    stripes(P(aw, HOT), (HOT, WHITE), 0.4, axis=0, offset=1.6)
    s.append(moved(aw, (0, 0.4, 3.1), (-0.75, 0, 0)))
    s.append(moved(board(3.0, 1.15, CREAM, HOT), (0, 0.45, 3.85)))
    s.append(TX('SORRY', 0.62, HOT, (0, 0.4, 4.02)))
    s.append(TX('BOUQUETS', 0.3, DKRED, (0, 0.4, 3.52)))
    for i, (x, c) in enumerate(((-0.9, RED), (0.0, PINK), (0.9, WHITE))):
        s.append(moved(bucket(0.34, 0.5, (SKY, YEL, TEAL)[i]), (x, -0.2, 1.0)))
        s.append(moved(flower_ball(0.46, c, 10, i), (x, -0.2, 1.62)))
    # the XL, for what you did
    s.append(L([(0.05, 0), (0.75, 1.5), (0.6, 1.5), (0.0, 0.1)], CREAM, 8, loc=(1.7, -1.2, 0), rot=(0, 0.18, 0)))
    s.append(moved(flower_ball(0.8, RED, 16, 9, cols=(RED, RED, HOT, WHITE)), (1.98, -1.2, 1.6)))
    s.append(moved(board(0.6, 0.4, YEL, BLACK), (1.7, -1.75, 0.75), (0, 0, 0.2)))
    s.append(moved(TX('XL', 0.26, BLACK, (0, -0.05, 0)), (1.7, -1.75, 0.75), (0, 0, 0.2)))
    at = (-1.3, -0.2, 2.5)
    hang = [moved(heart(0.8, 0.08, RED, 0.03), (0, 0, -0.75)), TX('OPEN', 0.2, WHITE, (0, -0.05, -0.68)), string((0, 0, 0), (0, 0, -0.42), 0.02, GOLD)]
    mv = [Mover('open', [moved(join(hang), at)], at, 'sway', ax='y', amp=0.3, speed=1.6)]
    return group('feb_sorry', s, movers=mv, snow_kw=dict(tris=200, thick=0.12, slope=0.85))


# ================================================================== MARCH: eggs, whether you like it or not
def mar_eggs():
    s = [egg(2.9, (SKY, HOT, YEL, WHITE), 7, 12, loc=(-1.0, 0.5, -0.12), rot=(0.05, -0.08, 0)),
         egg(1.7, (LIME, PURPLE, YEL), 5, 10, loc=(0.1, -1.5, 0.45), rot=(1.2, 0.0, 0.6))]
    # the one that is hatching something
    h = 2.4
    cols = (ORANGE, PURPLE, YEL, WHITE)
    s.append(egg(h, cols, 6, 10, zig=False, loc=(1.25, 0.1, -0.1), part=(0, 0.67), crack=0.12))
    gl = [G(ball(0.14, (1.25 + sx * 0.24, -0.25, h * 0.67 - 0.08), sub=1), 0xfff06a) for sx in (-1, 1)]
    at = (1.25, 0.55, h * 0.67 - 0.1)
    top = egg(h, cols, 6, 10, zig=False, loc=(1.25, 0.1, -0.1), part=(0.67, 1), crack=0.12)
    mv = [Mover('lid', [top], at, 'peek', ax='x', amp=0.2, amp2=-0.45, speed=0.9)]
    for i, (x, y) in enumerate(((-2.2, -1.0), (2.2, -1.3), (-0.9, -1.9))):
        s.append(egg(0.6, ((HOT, WHITE), (SKY, YEL), (ORANGE, WHITE))[i], 3, 8, loc=(x, y, 0.1), rot=(1.3, 0, i * 1.3)))
    return group('mar_eggs', s, glows=[join(gl)], movers=mv, snow_kw=dict(tris=160, thick=0.1, slope=0.85))


def mar_hunt():
    s = [moved(sign(['EGG', 'HUNT'], 0.6, YEL, PURPLE, edge=PURPLE, post_h=1.5), (-1.2, 0.6, 0), (0, 0, 0.2))]
    arr = slab([(-0.9, -0.16), (0.3, -0.16), (0.3, -0.4), (0.95, 0), (0.3, 0.4), (0.3, 0.16), (-0.9, 0.16)], 0.1, bevel=0.03, seg=1)
    s.append(moved(P(arr, HOT), (-1.2, 0.5, 1.2), (0, 0, 0.2)))
    s.append(moved(basket(0.9, 0.75), (1.1, 0.6, 0)))
    for i, (x, y, z) in enumerate(((0.8, 0.5, 0.55), (1.4, 0.4, 0.6), (1.1, 0.95, 0.6), (1.15, 0.6, 0.95))):
        s.append(egg(0.7, ((HOT, WHITE), (SKY, YEL), (LIME, PURPLE), (ORANGE, WHITE))[i], 3, 8, loc=(x, y, z), rot=(0.4 * i, 0.3, i)))
    # hidden by professionals
    s.append(moved(cone_marker(1.1), (-0.3, -1.3, 0)))
    s.append(egg(0.6, (SKY, WHITE), 3, 8, loc=(-0.3, -1.3, 1.0)))
    s.append(egg(0.7, (HOT, YEL), 3, 8, loc=(1.6, -1.5, 0.0)))
    s.append(T([(1.6, -0.75, 0), (1.6, -1.0, 0.95)], 0.045, PALEWOOD, seg=5, steps=2))
    s.append(T([(1.6, -0.9, 0.5), (0.6, -1.9, 0.05), (-1.9, -2.0, 0.05)], 0.02, WHITE, seg=4, steps=8))
    at = (1.6, -2.15, 0.0)
    trap = [moved(carton(1.6, 1.4, 1.0, CARD), (0, 0.7, 0)), TX('NOT A', 0.3, RED, (0, 0, 0.68)), TX('TRAP', 0.36, RED, (0, 0, 0.3))]
    mv = [Mover('trap', [moved(join(trap), at, (0.62, 0, 0))], at, 'sway', ax='x', amp=0.05, speed=1.4, sh=1)]
    return group('mar_hunt', s, movers=mv, snow_kw=dict(tris=180, thick=0.11))


def mar_hen():
    s = [L([(0, 0), (1.7, 0), (2.0, 0.35), (1.85, 0.8), (1.3, 0.75), (1.0, 0.4), (0, 0.4)], 0xe0b84e, 12, sp=0)]
    stripes(s[0], (0xe0b84e, 0xc9973a), 0.37, axis=0)
    rng = random.Random(2)
    for i in range(10):     # straw
        a = rng.uniform(0, math.tau)
        s.append(B(0.07, 0.9, 0.07, (math.cos(a) * 1.85, math.sin(a) * 1.85, 0.6), 0xf0d070, (rng.uniform(-0.6, 0.6), 0, a + rng.uniform(-0.6, 0.6)), bv=0))
    for i, (x, y) in enumerate(((-1.25, -0.75), (1.3, -0.6), (0.2, -1.4))):
        s.append(egg(0.75, ((SKY, WHITE), (HOT, YEL), (LIME, WHITE))[i], 3, 8, loc=(x, y, 0.5), rot=(0.3, 0.2 * i, i)))
    s.append(S(1.15, (0, 0.1, 1.5), 0xfbf3e0, (1.05, 1.25, 0.9), sub=2))
    for sx in (-1, 1):
        s.append(S(0.75, (sx * 1.0, 0.25, 1.5), 0xe9dcc0, (0.35, 1.0, 0.7), sub=2, rot=(0, 0, sx * 0.2)))
        s.append(S(0.5, (sx * 0.3, 1.5, 2.1), 0xe9dcc0, (0.5, 0.5, 1.2), sub=1, rot=(-0.7, 0, sx * 0.3)))
    s.append(S(0.55, (0, 1.45, 2.3), 0xfbf3e0, (0.5, 0.5, 1.3), sub=1, rot=(-0.7, 0, 0)))
    s.append(moved(sign(['DO NOT', 'DISTURB'], 0.3, CREAM, RED, edge=DKWOOD, post_h=0.9, tilt=0.08), (1.9, -1.5, 0), (0, 0, -0.3)))
    at = (0, -0.75, 2.05)
    hd = [S(0.55, (0, -1.0, 2.55), 0xfbf3e0, sub=2), S(0.4, (0, -0.85, 2.15), 0xfbf3e0, (1, 1, 1.3), sub=1)]
    for i in range(3):
        hd.append(S(0.2, (0, -1.15 + i * 0.22, 3.1 - 0.05 * i * i), RED, (0.5, 1, 1.1), sub=1))
    hd.append(P(cyl(0.2, 0.5, (0, -1.6, 2.5), (math.pi / 2 + 0.2, 0, 0), r2=0.01, seg=6, bevel=0), ORANGE))
    hd.append(S(0.16, (0, -1.42, 2.2), RED, (0.6, 0.8, 1.5), sub=1))
    for sx in (-1, 1):
        hd.append(S(0.09, (sx * 0.3, -1.45, 2.68), BLACK, sub=1))
        hd.append(B(0.34, 0.08, 0.09, (sx * 0.3, -1.48, 2.86), BLACK, (0, sx * 0.45, 0), bv=0.02))    # she is not pleased
    mv = [Mover('head', hd, at, 'nod', ax='x', amp=0.3, speed=9, sh=1)]
    return group('mar_hen', s, movers=mv, snow_kw=dict(tris=140, thick=0.09, slope=0.93))


def mar_paint():
    cols = (HOT, YEL, SKY, PURPLE, LIME, WHITE, WHITE, WHITE)
    s = [egg(3.3, cols, 8, 12, loc=(-0.5, 0.4, -0.12))]
    s.append(moved(ladder(3.4, 0.8), (0.95, -0.55, 0), (-0.33, 0, 0.5)))
    for i, (x, y, c) in enumerate(((-1.9, -1.0, HOT), (-1.3, -1.5, SKY), (1.9, -1.2, YEL))):
        s.append(moved(bucket(0.3, 0.45, GREY), (x, y, 0)))
        s.append(C(0.26, 0.03, (x, y, 0.42), c, seg=8, bv=0))
    s.append(moved(bucket(0.3, 0.45, GREY), (0.3, -1.7, 0.28), (math.pi / 2 + 0.1, 0, 0.8)))      # and one went over
    pud = L([(0, 0), (0.9, 0), (0.85, 0.035), (0, 0.04)], LIME, 9)
    warp(pud, lambda co: Vector((co.x * (1 + 0.3 * math.sin(math.atan2(co.y, co.x) * 3)), co.y * 0.7, co.z)))
    s.append(moved(pud, (0.9, -2.1, 0.0), (0, 0, 0.3)))
    s.append(moved(sign(['WET', 'PAINT'], 0.32, WHITE, HOT, post_h=0.7, tilt=-0.1), (-2.0, 0.3, 0), (0, 0, 0.4)))
    at = (1.42, -0.75, 2.3)
    hang = [moved(bucket(0.28, 0.42, GREY), (0, 0, -0.85)), C(0.24, 0.03, (0, 0, -0.46), SKY, seg=8, bv=0), string((0, 0, 0), (0, 0, -0.42), 0.02, GREY)]
    mv = [Mover('pail', [moved(join(hang), at)], at, 'sway', ax='y', amp=0.25, speed=1.9)]
    return group('mar_paint', s, movers=mv, snow_kw=dict(tris=160, thick=0.1, slope=0.8))


def mar_spring():
    s = []
    rng = random.Random(6)
    for i in range(9):
        a = i / 9 * math.tau
        s.append(S(0.36, (math.cos(a) * 1.75, math.sin(a) * 1.45, 0.1), (GREY, 0xb4bccb)[i % 2], (1, 1, 0.7), sub=1, rot=(0, 0, a)))
    s.append(L([(0, 0), (1.6, 0), (1.4, 0.16), (0, 0.22)], 0x6a4a34, 10))
    for i in range(11):
        a, d = rng.uniform(0, math.tau), rng.uniform(0.1, 1.25)
        s.append(moved(tulip(rng.uniform(0.8, 1.2), rng.choice((RED, YEL, HOT, PURPLE, ORANGE, WHITE)), rng.uniform(-0.15, 0.15)), (math.cos(a) * d, math.sin(a) * d * 0.8, 0.12), (0, 0, a), 1.3))
    sg = [sign('SPRING', 0.75, CREAM, GREEN, edge=GREEN, post_h=1.9)]
    sg.append(moved(join([board(2.9, 0.44, RED), TX('CANCELLED', 0.3, WHITE, (0, -0.05, 0))]), (0.25, -0.14, 2.2), (0, 0.2, 0)))
    s.append(J(sg, (0.3, 0.9, 0), (0, 0, -0.1)))
    mv = []
    for i, (x, y, h) in enumerate(((-1.5, -0.5, 2.4), (1.55, -0.3, 1.9), (-0.5, -1.2, 1.5))):
        s.append(post(h, 0.045, WHITE, (x, y, 0), seg=5))
        mv.append(Mover('wheel%d' % i, [moved(pinwheel(0.55 - 0.06 * i), (x, y - 0.1, h))], (x, y - 0.1, h), 'spin', ax='y', speed=(5.0, -3.6, 6.5)[i]))
    return group('mar_spring', s, movers=mv, snow_kw=dict(tris=160, thick=0.09, slope=0.8))


month('jan', (jan_trees, jan_bottles, jan_snowman, jan_gym, jan_returns))
month('feb', (feb_arch, feb_table, feb_cupid, feb_chocs, feb_sorry))
month('mar', (mar_eggs, mar_hunt, mar_hen, mar_paint, mar_spring))

finish('life_season_q1', MONTHS, only='_'.join(ONLY) if ONLY else None)
