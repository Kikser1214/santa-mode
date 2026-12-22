"""
The Christmas dock: Santa's sleigh parked side-on on a snowy plank dock, under a gold arch wound
with garland and warm bulbs, XMAS in lit gold letters on top and a star that turns. A red carpet
runs down to the snow on the loading side. The honourable opposite of the van: red lacquer, gold,
warm light, everything in the open.
Nodes: dock (static), dock_star (spin), dock_bell_l / dock_bell_r (swing).
Blender: sleigh nose +X, loading side -Y. The game heaps gifts in the sleigh itself.
"""
from bld import *

reset()
begin()

DECK, HX, HY = 0.3, 2.25, 1.3
BODY, SW = DECK + 0.3, 0.62
AX, AYB, AZ, ARISE = 2.0, 1.08, 2.3, 1.0
LACQ, LACQ_D, PINE, CREAMP = 0xf22a40, 0xb8162c, 0x237a52, 0xf4f1ea


def quad(p0, c, p1, n=5):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]) for t in [i / n for i in range(1, n + 1)]]


# ------------------------------------------------------------------ dock
deck = bx(HX * 2, HY * 2, 0.16, 0, 0, DECK - 0.16, bevel=0.03)
add(P(deck, 'plank', 0xfff0d8, 1.6))
add(P(bx(HX * 2 + 0.08, 0.1, 0.2, 0, -HY, DECK - 0.22, bevel=0.02), 'plank', 0x9c6a37, 1.2))
add(P(bx(HX * 2 + 0.08, 0.1, 0.2, 0, HY, DECK - 0.22, bevel=0.02), 'plank', 0x9c6a37, 1.2))
for sx in (-1, 0, 1):
    for sy in (-1, 1):
        post = cy(0.16, DECK + 0.02, sx * (HX - 0.2), sy * (HY - 0.12), 0, seg=7)
        add(P(post, 'bark', 0x8a6a4a, 1.0))
# the red carpet, down to the snow
carpet = raw([(-0.75, -HY + 0.5, DECK + 0.012), (0.75, -HY + 0.5, DECK + 0.012), (0.75, -HY - 0.02, DECK + 0.012), (-0.75, -HY - 0.02, DECK + 0.012),
              (0.75, -HY - 0.75, 0.04), (-0.75, -HY - 0.75, 0.04), (0.8, -HY - 1.25, 0.03), (-0.8, -HY - 1.25, 0.03)],
             [(0, 1, 2, 3), (3, 2, 4, 5), (5, 4, 6, 7)], 'carpet', angle=30)
add(P(carpet, 'felt', 0xd6243c, 1.0))
for s in (-1, 1):
    edge = tube([(s * 0.77, -HY + 0.5, DECK + 0.03), (s * 0.77, -HY - 0.02, DECK + 0.03), (s * 0.77, -HY - 0.75, 0.06), (s * 0.82, -HY - 1.25, 0.05)], 0.03, seg=4, steps=6)
    add(P(edge, 'goldlit'))

# ------------------------------------------------------------------ sleigh
side = [(-0.95, 0), (1.05, 0)]
side += quad((1.05, 0), (1.52, 0.04), (1.62, 0.5))
side += quad((1.62, 0.5), (1.72, 1.02), (1.42, 1.08))
side += quad((1.42, 1.08), (1.26, 1.06), (1.3, 0.88), 3)
side += quad((1.3, 0.88), (1.28, 0.56), (0.95, 0.5))
side += [(-0.3, 0.45)]
side += quad((-0.3, 0.45), (-0.85, 0.5), (-1.03, 0.98))
side += quad((-1.03, 0.98), (-1.1, 1.28), (-1.36, 1.3))
side += quad((-1.36, 1.3), (-1.54, 1.28), (-1.48, 1.08), 3)
side += quad((-1.48, 1.08), (-1.22, 0.9), (-1.15, 0.4))
side += quad((-1.15, 0.4), (-1.12, 0.04), (-0.95, 0))[:-1]
for s in (-1, 1):
    pan = slab(side, 0.1, bevel=0.03, seg=2)
    pan.location = (0, s * SW, BODY)
    apply(pan)
    # the panels belly out like a boat
    warp(pan, lambda co, s=s: Vector((co.x, co.y + s * 0.1 * math.sin(min(1, max(0, (co.z - BODY) / 0.5)) * math.pi) * (1 - (co.x / 1.7) ** 2), co.z)))
    P(pan, 'lacquer', LACQ, top=0xff3a4c, bottom=LACQ_D)
    add(pan)
    # gold edge along the top
    top = [(x, s * SW, BODY + z + 0.015) for x, z in side[2:-6]]
    add(P(tube(top, 0.045, seg=5, steps=len(top) * 2, caps=True), 'goldlit'))
    # a gold scroll on the flank
    scroll = [(-0.7 + 0.5 * math.cos(a) * (1 - a / 9), s * (SW + 0.09), BODY + 0.24 + 0.14 * math.sin(a) * (1 - a / 9)) for a in [i * 0.5 for i in range(13)]]
    add(P(tube(scroll, 0.022, seg=4, steps=24), 'goldlit'))
    scroll2 = [(0.55 - 0.42 * math.cos(a) * (1 - a / 9), s * (SW + 0.09), BODY + 0.24 + 0.12 * math.sin(a) * (1 - a / 9)) for a in [i * 0.5 for i in range(13)]]
    add(P(tube(scroll2, 0.022, seg=4, steps=24), 'goldlit'))
    # runner with a curl, and its struts
    run = [(-1.62, s * (SW + 0.14), 0.52 + DECK), (-1.4, s * (SW + 0.14), 0.07 + DECK), (0, s * (SW + 0.14), 0.05 + DECK), (1.35, s * (SW + 0.14), 0.07 + DECK), (1.86, s * (SW + 0.14), 0.3 + DECK),
           (2.04, s * (SW + 0.14), 0.7 + DECK), (1.9, s * (SW + 0.14), 1.0 + DECK), (1.68, s * (SW + 0.14), 0.98 + DECK), (1.66, s * (SW + 0.14), 0.8 + DECK)]
    add(P(tube(run, 0.05, seg=5, steps=22), 'goldlit'))
    for x in (-0.8, 0.1, 0.95):
        add(P(rod((x, s * (SW + 0.14), DECK + 0.07), (x * 0.92, s * (SW - 0.02), BODY + 0.05), 0.035, 5), 'goldlit'))
add(P(bx(2.2, SW * 2, 0.08, 0.1, 0, BODY - 0.02, bevel=0.01), 'lacquer', LACQ_D))
# dash and back
dash = bx(0.1, SW * 2, 0.5, 1.28, 0, BODY + 0.04, bevel=0.03)
dash.rotation_euler.y = -0.25
add(P(dash, 'lacquer', LACQ))
back = bx(0.1, SW * 2, 0.86, -1.12, 0, BODY + 0.04, bevel=0.03)
back.rotation_euler.y = 0.16
add(P(back, 'lacquer', LACQ))
# driver's seat: a tufted green cushion with gold buttons
add(P(bx(0.5, SW * 2 - 0.1, 0.34, 0.98, 0, BODY + 0.06, bevel=0.03), 'lacquer', LACQ_D))
cush = bx(0.52, SW * 2 - 0.12, 0.14, 0.98, 0, BODY + 0.4, bevel=0.06, seg=2)
add(P(cush, 'felt', PINE, 1.0), catch=False)
for y in (-0.3, 0, 0.3):
    add(P(ball(0.035, (0.98, y, BODY + 0.545), sub=1), 'goldlit'))
# a brass lamp on the nose, harness bells along the dash
add(P(rod((1.5, 0, BODY + 0.95), (1.72, 0, BODY + 1.3), 0.025, 4), 'goldlit'))
add(P(ball(0.11, (1.74, 0, BODY + 1.38), sub=1), 'glow8', WARM))
add(P(cyl(0.13, 0.08, (1.74, 0, BODY + 1.52), r2=0.03, seg=6, bevel=0), 'goldlit'))
for i in range(5):
    add(P(ball(0.055, (1.36, -0.44 + i * 0.22, BODY + 0.6), sub=1), 'goldlit'))

# ------------------------------------------------------------------ the arch
N = 22
arc = [(-AX, AYB, 0.0), (-AX, AYB, AZ * 0.6)]
for i in range(N + 1):
    a = math.pi - i / N * math.pi
    arc.append((AX * math.cos(a), AYB, AZ + ARISE * math.sin(a)))
arc += [(AX, AYB, AZ * 0.6), (AX, AYB, 0.0)]
add(P(tube(arc, 0.1, seg=6, steps=40), 'goldlit'), catch=True)
for s in (-1, 1):
    foot = lathe([(0.24, 0), (0.26, 0.12), (0.16, 0.2), (0.14, 0.5), (0.2, 0.56), (0.12, 0.62)], 8, (s * AX, AYB, 0), angle=40)
    add(P(foot, 'goldlit'))
    # candy stripes up the posts
    for i in range(6):
        add(P(cy(0.125, 0.14, s * AX, AYB, 0.7 + i * 0.28, seg=6), 'plain', LACQ if i % 2 else CREAMP))
# garland wound over the top, with red bows
gar = []
for i in range(N * 2 + 1):
    a = math.pi * 0.94 - i / (N * 2) * math.pi * 0.88
    w = 0.1 * math.sin(i * 1.05)
    gar.append((AX * math.cos(a) * 1.0, AYB - 0.1 + w * 0.5, AZ + ARISE * math.sin(a) + 0.06 + w))
g = tube(gar, 0.12, seg=5, steps=44)
rough_up(g, 0.035, 5.0, 4, 2)
add(P(g, 'felt', PINE, 1.0, top=0x2f9a66, bottom=0x175a3c), catch=True)
for a in (0.5, math.pi / 2, math.pi - 0.5):
    cx_, cz_ = AX * math.cos(a), AZ + ARISE * math.sin(a)
    bow = [ball(0.15, (cx_ + s * 0.14, AYB - 0.26, cz_), scale=(1.1, 0.5, 0.8), sub=1) for s in (-1, 1)] + [ball(0.08, (cx_, AYB - 0.28, cz_ - 0.02), sub=1)]
    add(P(join(bow, 'bow'), 'plain', LACQ))
# warm bulbs along it
by = {}
for i in range(19):
    a = math.pi * 0.97 - i / 18 * math.pi * 0.94
    c = (WARM, GOLDL, AMBER, CREAM)[i % 4]
    by.setdefault(c, []).append(ball(0.075, (AX * 0.97 * math.cos(a), AYB - 0.2, AZ + ARISE * 0.95 * math.sin(a) - 0.16), scale=(1, 1, 1.25), sub=1))
for c, obs in by.items():
    add(P(join(obs, 'bulbs'), 'bulb', c))

# XMAS: lit gold letters on a red board over the arch, tipped back to the camera
SZ = AZ + ARISE + 0.5
brd = [P(bx(2.5, 0.12, 0.84, 0, 0, -0.42, bevel=0.05), 'plain', LACQ_D)]
for s in (-1, 1):
    brd.append(P(bx(2.6, 0.17, 0.09, 0, 0, s * 0.42 - 0.045, bevel=0.02), 'goldlit'))
    brd.append(P(bx(0.09, 0.17, 0.93, s * 1.25, 0, -0.465, bevel=0.02), 'goldlit'))
t = letters('XMAS', 0.6, 0.1, GOLDL, 'glow3')
t.location.y = -0.1
brd.append(t)
tilt(brd, rx=-22)
place(brd, 0, AYB - 0.02, SZ)
add(brd)
cur.catch.append(brd[1])
for s in (-1, 1):
    add(P(rod((s * 0.9, AYB, AZ + ARISE * 0.86), (s * 0.95, AYB + 0.1, SZ - 0.3), 0.04, 5), 'goldlit'))

# the star turns
pts = []
for i in range(10):
    r = 0.42 if i % 2 == 0 else 0.18
    a = math.pi / 2 + i / 10 * math.tau
    pts.append((r * math.cos(a), r * math.sin(a)))
star = slab(pts, 0.14, bevel=0.04, seg=1)
star.location = (0, AYB + 0.12, SZ + 0.86)
apply(star)
P(star, 'glow3', GOLDL)
add(P(rod((0, AYB + 0.12, SZ + 0.3), (0, AYB + 0.12, SZ + 0.6), 0.03, 4), 'goldlit'))
moving(star, (0, AYB + 0.12, SZ + 0.86), 'spin', axis=(0, 0, 1), speed=0.9).name = 'dock_star'

# two bells under the arch
for name, s in (('dock_bell_l', -1), ('dock_bell_r', 1)):
    hx = s * 1.2
    hz = AZ + ARISE * math.sin(math.acos(hx / AX)) - 0.1
    bell = [lathe([(0.03, 0), (0.1, -0.05), (0.14, -0.2), (0.2, -0.3), (0.21, -0.34), (0.001, -0.3)], 8, (hx, AYB - 0.02, hz - 0.3), angle=50),
            rod((hx, AYB - 0.02, hz), (hx, AYB - 0.02, hz - 0.32), 0.015, 4), ball(0.05, (hx, AYB - 0.02, hz - 0.66), sub=1)]
    for o in bell:
        P(o, 'goldlit')
    moving(bell, (hx, AYB - 0.02, hz), 'swing', axis=(0, 1, 0), amp=0.32, speed=2.4, phase=s * 0.9).name = name

# ------------------------------------------------------------------ lanterns at the front corners, bollards and rope at the back
for s in (-1, 1):
    lx, ly = s * (HX - 0.18), -HY + 0.2
    for i in range(5):
        add(P(cy(0.075, 0.26, lx, ly, DECK + i * 0.26, seg=6), 'plain', LACQ if i % 2 else CREAMP))
    add(P(cy(0.12, 0.06, lx, ly, DECK + 1.3, seg=6), 'goldlit'))
    add(P(ball(0.17, (lx, ly, DECK + 1.52), scale=(1, 1, 1.15), sub=1), 'glow8', WARM))
    cap = cyl(0.22, 0.14, (lx, ly, DECK + 1.76), r2=0.04, seg=6, bevel=0)
    add(P(cap, 'goldlit'), catch=True)
    pool(lx, ly - 0.5, 2.6, WARM, 0.3)
pool(0, -HY - 0.9, 3.6, 0xffb45a, 0.5)

drifts = [mound(0.7, 0.3, -HX - 0.1, -0.5, 0, 0.7, 1.6, 1), mound(0.8, 0.34, HX + 0.15, 0.3, 0, 0.7, 1.7, 2), mound(0.9, 0.3, -0.6, HY + 0.35, 0, 2.0, 0.6, 3),
          mound(0.6, 0.26, 1.5, HY + 0.3, 0, 1.6, 0.6, 4), mound(0.5, 0.2, -1.6, -HY - 0.2, 0, 1.3, 0.6, 5), mound(0.5, 0.2, 1.7, -HY - 0.2, 0, 1.2, 0.6, 6),
          mound(0.5, 0.14, -1.9, 0.75, DECK - 0.03, 0.7, 1.0, 7, 7), mound(0.45, 0.12, 1.95, 0.8, DECK - 0.03, 0.6, 1.0, 8, 7)]
root = finish('dock', door=(0, -2.6, 0), snow_tris=900, snow_thick=0.12, snow_voxel=0.07, snow_slope=0.5, ao_dist=1.2, extra_snow=drifts, lump=0.025, snow_clear=0.8)
preview('bld_dock', [root], views=((-20, 25), (25, 42), (165, 25)), res=640)
export('bld_dock', [root])
