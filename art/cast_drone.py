"""
N.P.P.D. searchlight drone, about 1.5 m across the rotor guards: an angry little police quadcopter with one
red eye, a megaphone, a searchlight far too big for it and a doughnut it is saving for later.
Origin at its centre, nose to the front (-Y).

Nodes:  body       hull, arms, motors, guards, skids, searchlight
        rotor      one propeller, hub at its origin (the game spins four of them)
        bar_red    the two lenses of the light bar, in place (the game strobes them)
        bar_blue
"""
import math

from kit import *

reset()
TAU = math.tau

NAVY = 0x1b2744
NAVY_D = 0x111828
WHITE = 0xe9edf4
STEEL = 0xaab3c2
BLACK = 0x12151c
FONT = 'C:/Windows/Fonts/impact.ttf'
if not os.path.exists(FONT):
    FONT = None
PLAIN = tile('plain')
GLOW = mat('T_glow8')


def plain(ob, color):
    return paint(ob, PLAIN, color)


def metal(ob, color=STEEL):
    return paint(uv_box(ob, 0.6), tile('metal'), color)


def glow(ob, color, k=1.0):
    c = lin(color)
    return paint(ob, GLOW, (c[0] * k, c[1] * k, c[2] * k))


def flat_text(s, size):
    """Lettering as a flat sheet in the XY plane, facing +Z."""
    t = apply(text(s, size, 0.004, (0, 0, 0), (0, 0, 0), bevel=0, font=FONT, res=1))
    bm = bmesh.new()
    bm.from_mesh(t.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < 0.5], context='FACES')
    bmesh.ops.dissolve_limit(bm, angle_limit=0.02, verts=bm.verts, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(t.data)
    bm.free()
    return t


body = []
# ------------------------------------------------------------------ fuselage
hull = box(0.42, 0.7, 0.18, (0, 0, 0), bevel=0.075, seg=2)
warp(hull, lambda co: Vector((co.x * (1 - 0.22 * ramp(-co.y, 0.1, 0.35)), co.y, co.z + 0.02 * ramp(co.y, 0.0, 0.35))))   # narrower nose, tail up
body.append(plain(hull, NAVY))
body.append(plain(box(0.28, 0.5, 0.05, (0, 0.03, 0.082), bevel=0.02, seg=1), WHITE))          # roof
for s in (1, -1):
    body.append(plain(box(0.012, 0.44, 0.1, (s * 0.209, 0.03, 0.004), bevel=0.003, seg=1), WHITE))   # side plate
    t = flat_text('N.P.P.D.', 0.082)
    t.data.transform(Matrix.Translation((s * 0.2162, 0.03, 0.012)) @ Matrix.Rotation(s * math.pi / 2, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    body.append(plain(smooth(t, 20), NAVY_D))
    for i in range(8):                                                                          # checker band
        q = box(0.004, 0.0275, 0.022, (s * 0.2165, 0.03 - 0.193 + i * 0.055 + (0.0275 if s > 0 else 0), -0.034), bevel=0, seg=1)
        body.append(plain(q, 0x2a55d8))
# the eye: black glass, a red pupil, eyebrows
body.append(metal(ball(0.088, (0, -0.325, -0.012), sub=2), 0x20242e))
body.append(plain(torus(0.086, 0.014, (0, -0.345, -0.012), (math.pi / 2, 0, 0), seg=14, ring=4), WHITE))
body.append(glow(ball(0.036, (0, -0.398, -0.012), (1, 0.5, 1), sub=2), 0xff3030, 0.4))
for s in (1, -1):
    body.append(plain(box(0.13, 0.05, 0.026, (s * 0.062, -0.372, 0.072), (0.5, s * 0.42, 0), bevel=0.008, seg=1), NAVY_D))
# megaphone under the chin
horn = lathe([(0.0, 0.0), (0.022, 0.0), (0.026, 0.06), (0.05, 0.12), (0.082, 0.15), (0.086, 0.158), (0.07, 0.15), (0.03, 0.09), (0.0, 0.08)], 12, (0.115, -0.2, -0.105), (math.pi / 2 + 0.12, 0, 0.15), angle=35)
body.append(plain(horn, 0xd8dde6))
body.append(plain(box(0.03, 0.05, 0.05, (0.115, -0.2, -0.085), bevel=0.006, seg=1), BLACK))

# ------------------------------------------------------------------ arms, motors, guards
for sx in (1, -1):
    for sy in (1, -1):
        x, y = sx * 0.5, sy * 0.5
        body.append(plain(tube([(sx * 0.14, sy * 0.24, 0.0), (sx * 0.3, sy * 0.36, 0.035), (x, y, 0.02)], lambda u: 0.034 - 0.008 * u, seg=6, steps=4), 0x2a3144))
        body.append(metal(cyl(0.06, 0.12, (x, y, 0.025), seg=10, r2=0.07)))
        body.append(plain(cyl(0.045, 0.03, (x, y, -0.045), seg=8), BLACK))
        ring = torus(0.25, 0.018, (x, y, 0.085), seg=16, ring=4)
        body.append(plain(ring, WHITE if sx * sy > 0 else NAVY))
        d = Vector((sx, sy, 0)).normalized()
        for a in (1.3, -1.3):                                                             # guard stays
            e = Matrix.Rotation(a, 3, 'Z') @ d
            body.append(plain(tube([(x + e.x * 0.06, y + e.y * 0.06, 0.03), (x + e.x * 0.25, y + e.y * 0.25, 0.085)], 0.009, seg=4, steps=2), BLACK))
        body.append(glow(ball(0.024, (x + d.x * 0.268, y + d.y * 0.268, 0.085), sub=1), 0x35e07a if sx > 0 else 0xff4d5a, 0.4))

# ------------------------------------------------------------------ skids, and the doughnut
for s in (1, -1):
    body.append(metal(tube([(s * 0.21, -0.33, -0.215), (s * 0.21, -0.27, -0.262), (s * 0.21, 0.0, -0.265), (s * 0.21, 0.27, -0.262), (s * 0.21, 0.32, -0.23)], 0.016, seg=5, steps=6)))
    for y in (-0.17, 0.17):
        body.append(metal(tube([(s * 0.16, y, -0.07), (s * 0.205, y, -0.26)], 0.013, seg=5, steps=2)))
dn = torus(0.042, 0.021, (-0.21, -0.345, -0.2), (0.9, 0, 0), seg=12, ring=6)
plain(apply(dn), 0xc98a4a)
shade(dn, lambda co, no, c: lin(0xff7ab8) if no.y * -0.78 + no.z * 0.62 > 0.25 else c)
body.append(dn)

# ------------------------------------------------------------------ searchlight: far too big, hung from a fork
LY = -0.02
body.append(metal(cyl(0.035, 0.07, (0, LY, -0.115), seg=8)))
body.append(plain(box(0.37, 0.05, 0.022, (0, LY, -0.15), bevel=0.006, seg=1), BLACK))
for s in (1, -1):
    body.append(plain(box(0.022, 0.05, 0.12, (s * 0.176, LY, -0.2), bevel=0.006, seg=1), BLACK))
    body.append(metal(cyl(0.028, 0.03, (s * 0.19, LY, -0.24), (0, math.pi / 2, 0), seg=8)))
can = lathe([(0.0, -0.165), (0.07, -0.168), (0.125, -0.195), (0.15, -0.245), (0.152, -0.325), (0.166, -0.34), (0.166, -0.352), (0.15, -0.352), (0.128, -0.338), (0.0, -0.338)], 16, (0, LY, 0), angle=35)
body.append(plain(can, NAVY_D))
for z in (-0.24, -0.285):
    body.append(metal(torus(0.154, 0.011, (0, LY, z), seg=14, ring=3)))
lens = glow(cyl(0.128, 0.012, (0, LY, -0.343), seg=16, bevel=0), 0xe6f1ff, 0.75)
for i in range(4):                                                                              # barn doors
    a = i / 4 * TAU + TAU / 8
    d = box(0.17, 0.006, 0.085, (0, -0.2, -0.378), (0.62, 0, 0), bevel=0, seg=1)
    apply(d)
    d.data.transform(Matrix.Translation((0, LY, 0)) @ Matrix.Rotation(a, 4, 'Z'))
    body.append(plain(d, BLACK))

# ------------------------------------------------------------------ roof: light bar housing, aerial, puck
body.append(plain(box(0.38, 0.12, 0.04, (0, -0.12, 0.122), bevel=0.012, seg=1), BLACK))
body.append(plain(tube([(0.09, 0.26, 0.1), (0.095, 0.29, 0.27), (0.1, 0.34, 0.42)], 0.006, seg=4, steps=4), BLACK))
tip = glow(ball(0.014, (0.1, 0.34, 0.425), sub=1), 0xff3030, 0.4)
body.append(plain(cyl(0.055, 0.03, (-0.06, 0.2, 0.118), seg=10), WHITE))

leds = [o for o in body if o.data.materials[0] == GLOW] + [lens, tip]
solid = [o for o in body if o not in leds]
ao(solid, distance=0.35, samples=24, strength=0.8, floor=False)
body_n = join(solid + leds, 'body')

# ------------------------------------------------------------------ the moving bits
blade = box(0.47, 0.058, 0.01, (0, 0, 0.012), bevel=0.003, seg=1)
bm = bmesh.new()
bm.from_mesh(blade.data)
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(1, 0, 0))
bm.to_mesh(blade.data)
bm.free()
warp(blade, lambda co: Vector((co.x, co.y, co.z + co.y * 0.3 * (1 if co.x > 0.01 else -1 if co.x < -0.01 else 0))))
rotor = [plain(blade, BLACK), metal(cyl(0.032, 0.05, (0, 0, 0.008), seg=8, r2=0.026), WHITE)]
for s in (1, -1):
    rotor.append(plain(box(0.05, 0.06, 0.012, (s * 0.212, 0, 0.012 ), (s * 0.3, 0, 0), bevel=0, seg=1), 0xf2c21c))
rotor_n = join(rotor, 'rotor')

bars = {}
for name, x, col in (('bar_red', -0.09, 0xff2030), ('bar_blue', 0.09, 0x2060ff)):
    b = box(0.165, 0.095, 0.062, (x, -0.12, 0.158), bevel=0.024, seg=2, name=name)
    bars[name] = glow(apply(b), col, 0.5)
    bars[name].name = name

print('NOTE body', tri_count(body_n), 'rotor', tri_count(rotor_n))
# preview with the rotors in place
shown = [body_n] + list(bars.values())
for sx in (1, -1):
    for sy in (1, -1):
        shown.append(copy(rotor_n, loc=(sx * 0.5, sy * 0.5, 0.095), rot=(0, 0, sx * 0.7 + sy)))
body_n.location.z = 0
preview('cast_drone', shown, views=((-30, 12), (60, 30), (160, 20), (-20, -8)), res=600, focus=(0, 0, 0))
export('cast_drone', [body_n, rotor_n, bars['bar_red'], bars['bar_blue']])
