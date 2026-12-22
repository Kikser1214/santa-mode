"""Era 6, Space: the moon has a workshop, a rocket made of leftovers and a planet that is already gift-wrapped.
The reindeer's helmet has holes for the antlers."""
from erakit import *

start(6)
rng = random.Random(8)
craters = [(*scr(-5.6, -5.2), 1.5, 0.55), (*scr(1.0, -8.0), 1.0, 0.4), (*scr(7.9, -2.4), 0.95, 0.38), (*scr(-8.6, -1.4), 0.8, 0.3), (*scr(3.2, -5.8), 0.6, 0.25), (*scr(-2.4, -7.6), 0.5, 0.2), (*scr(-7.6, -3.0), 0.4, 0.16), (*scr(8.4, 1.6), 0.7, 0.3), (*scr(5.4, -7.0), 0.45, 0.18)]
craters += [(*scr(rng.uniform(-9, 9), rng.uniform(-8.5, 3)), rng.uniform(0.16, 0.3), 0.1) for _ in range(26)]
island(snowcol=0xb2b6cb, rock=0x8f93b4, rock2=0xa99ab8, deep=0x6a6ea6, ice=False, dents=craters + steps([scr(2.4, -7.2), scr(0.4, -5.6), scr(-0.6, -4.4)], 0.7, 0.24, 0.16, 0.12))
WHITE, GOLD, RED = 0xf3f5fb, 0xf5b83a, 0xd8263a


def dome(sx, sd, r, name, ribs=6, tall=1.0):
    """Glass on a white collar with ribs. The ribs are real, the glass is only for the colour picture."""
    x, y = scr(sx, sd)
    z = ground(x, y) + 0.35
    g = ball(r, (0, 0, 0), (1, 1, tall), sub=6)
    bm = bmesh.new()
    bm.from_mesh(g.data)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(0, 0, 1), clear_inner=True)
    bm.to_mesh(g.data)
    bm.free()
    smooth(g, 180)
    g.location = (x, y, z)
    g.data.materials.clear()
    g.data.materials.append(clear('glass ' + name, 0xbfe6ff, 0.08, 0.0, 0.03))
    g.visible_shadow = False
    ghost(g)
    p = [P(cyl(r + 0.28, 0.75, (0, 0, -0.2), seg=72, bevel=0.14), WHITE), P(torus(r + 0.12, 0.13, (0, 0, 0.2), seg=80, ring=10), GOLD, 'gold')]
    for i in range(ribs):
        a = i / ribs * math.tau + 0.35
        p.append(P(tube([(math.cos(a) * math.cos(t) * r, math.sin(a) * math.cos(t) * r, math.sin(t) * r * tall) for t in [j / 10 * math.pi / 2 for j in range(11)]], 0.07, 8, 30), WHITE))
    p.append(P(torus(r * math.cos(0.75), 0.06, (0, 0, r * tall * math.sin(0.75)), seg=64, ring=8), WHITE))
    p.append(P(ball(0.3, (0, 0, r * tall + 0.05), (1, 1, 0.8)), GOLD, 'gold'))
    for i in range(12):                         # bulbs round the collar
        a = i / 12 * math.tau
        p.append(P(ball(0.12, (math.cos(a) * (r + 0.3), math.sin(a) * (r + 0.3), -0.12), sub=2), (0xff5a4a, 0xffd24a, 0x5adf7a, 0x5ab4ff)[i % 4], 'glow3'))
    o = join(p, name)
    o.location = (x, y, z)
    return x, y, z


# the workshop under glass, with the last tree in 380 000 kilometres
x, y, z = dome(-3.2, 2.4, 4.3, 'big dome', 8, 1.12)
P(cyl(4.2, 0.12, (x, y, z), seg=64, bevel=0), 0xf3f7ff)
use('bld_workshop', 'workshop_1', (x + scr(-0.9, 0.5)[0], y + scr(-0.9, 0.5)[1], z + 0.05), CAM_AZ - 8, 0.5)
tx, ty = scr(2.3, -0.6)
tree((x + tx, y + ty, z), 3.2, 'pine_a', 3)
bulbs([(x + tx + math.cos(t * 1.9) * (1.05 - t * 0.075), y + ty + math.sin(t * 1.9) * (1.05 - t * 0.075), z + 0.75 + t * 0.19) for t in range(12)])
lamp((x + scr(0.6, -2.6)[0], y + scr(0.6, -2.6)[1], z + 1.6), 0xffb866, 160, 0.6)
gift_pile((x + scr(1.1, -2.4)[0], y + scr(1.1, -2.4)[1]), 3, 0.8, 4, (0.45, 0.6))
# a small dome joined by a tunnel: an elf who came for the quiet
x2, y2, z2 = dome(-8.0, -2.2 + 1.6, 1.55, 'small dome', 5)
P(cyl(1.5, 0.1, (x2, y2, z2), seg=48, bevel=0), 0xf3f7ff)
elf('snitch', 'idle', (x2, y2, z2 + 0.05), CAM_AZ + 10, 1.35, seed=5)

# the rocket: baubles, candy canes and optimism
RX, RY = scr(5.0, 1.2)
rz = ground(RX, RY)


prof = [(0.0, 1.5), (0.6, 1.5), (0.95, 1.6), (1.2, 2.1), (1.38, 3.0), (1.41, 3.8), (1.38, 4.6), (1.24, 5.6), (1.05, 6.4), (0.9, 6.62), (0.0, 6.62)]
body = lathe(prof, 160, smooth_profile=64)
P(body, WHITE)
shade(body, lambda co, no, col: lin(RED) if (math.atan2(co.y, co.x) / math.tau * 4 + 0.013) % 1 < 0.5 else lin(WHITE))
warp(body, lambda co: Matrix.Rotation(co.z * 1.15, 3, 'Z') @ co)
rk = [body]
rk += [P(ball(1.12, (0, 0, 7.35), (1, 1, 1.05), sub=5), RED), P(torus(1.02, 0.15, (0, 0, 6.72), seg=48, ring=12), GOLD, 'gold'), P(cyl(0.36, 0.42, (0, 0, 8.55), seg=24, bevel=0.06), GOLD, 'gold'), P(torus(0.27, 0.07, (0, 0, 8.98), (math.pi / 2, 0, math.radians(CAM_AZ)), 28, 8), GOLD, 'gold')]
for i in range(8):                              # a painted band of stars on the bauble
    a = i / 8 * math.tau
    rk.append(P(ball(0.13, (math.cos(a) * 1.1, math.sin(a) * 1.1, 7.35), sub=2), GOLD, 'gold'))
rk += [P(lathe([(0.55, 1.6), (0.95, 0.75), (0.85, 0.75), (0.45, 1.55)], 40), 0x8d97ab, 'metal'), P(torus(1.2, 0.12, (0, 0, 1.95), seg=48, ring=10), GOLD, 'gold')]
fx = Vector((*scr(0, -1), 0))
q = fx * 1.42 + Vector((0, 0, 4.5))
rk += [P(place(torus(0.62, 0.14, seg=36, ring=10), tuple(q), 0, 1, (90, 0, CAM_AZ)), GOLD, 'gold'), P(place(cyl(0.58, 0.12, seg=36), tuple(q - fx * 0.02), 0, 1, (90, 0, CAM_AZ)), 0xffcf6a, 'glow1')]
for i in range(3):                              # candy cane legs
    a = math.radians(CAM_AZ - 90 + 60 + i * 120)
    c, s_ = math.cos(a), math.sin(a)
    path = [(c * 1.25, s_ * 1.25, 3.0), (c * 1.9, s_ * 1.9, 3.15), (c * 2.35, s_ * 2.35, 2.6), (c * 2.5, s_ * 2.5, 1.4), (c * 2.6, s_ * 2.6, 0.1)]
    fine = [tuple(v_) for v_ in __import__('kit')._catmull([Vector(v_) for v_ in path], 91)]
    t = join([P(tube(fine[j * 6:j * 6 + 7], 0.24, 18, 9, caps=False), (RED, WHITE)[j % 2]) for j in range(15)], 'cane leg')
    rk += [t, P(cyl(0.42, 0.16, (c * 2.6, s_ * 2.6, 0.08), seg=24, bevel=0.05), GOLD, 'gold')]
o = join(rk, 'rocket')
o.matrix_world = Matrix.Translation((RX, RY, rz)) @ Matrix.Rotation(math.radians(2.5), 4, 'Y')
elf('crafter', {'head': (0, 0.2, 0)}, tuple(Vector((RX, RY, rz + 3.72)) + fx * 0.95), CAM_AZ, 1.35, seed=12)
smoke((RX, RY, rz + 0.45), 0.75, 4, 0.1, (0.6, 0.25), seed=3)
smoke((RX + scr(-1, -0.8)[0], RY + scr(-1, -0.8)[1], rz + 0.35), 0.5, 3, 0.05, (-0.5, -0.1), seed=6)

# the pilot
dr = deer('lead', {'neck': (-0.06, 0.0, 0), 'head': (0.05, -0.35, 0.0), 'tongue': dict(s=1.0)}, on(*scr(0.9, -4.6), -0.05), CAM_AZ + 48, 2.55)
HR = 0.47
hc = (0.0, -0.16, 0.1)
gl = ball(HR, sub=5)
smooth(gl, 180)
gl.data.materials.clear()
gl.data.materials.append(clear('helmet', 0xc8ecff, 0.16, 0.03, 0.02))
gl.visible_shadow = False
ghost(wear(dr, 'head', gl, hc))
hp_ = [P(torus(HR * 0.74, 0.055, (0, 0.10, -0.33), (math.radians(-18), 0, 0), 40, 10), GOLD, 'gold')]
for sx in (-1, 1):                              # neat gaskets where the antlers come out
    hp_.append(P(torus(0.1, 0.035, (sx * 0.13, 0.13, 0.42), (math.radians(-18), math.radians(18 * sx), 0), 24, 8), RED))
hp_.append(P(tube([(0.3, -0.18, 0.3), (0.2, -0.28, 0.33), (0.08, -0.33, 0.34)], 0.022, 8, 10), 0xffffff, 'glow1'))
wear(dr, 'head', join(hp_, 'helmet ring'), hc)
wc = dr.at('head', hc)
ring(tuple(wc), HR * 2.55, tuple(cam_dir()), 'line')
tank = [P(cyl(0.13, 0.5, (sx * 0.15, 0, 0), seg=20, bevel=0.06), (RED, 0x3aa84a)[sx > 0]) for sx in (-1, 1)] + [P(ball(0.13, (sx * 0.15, 0, 0.25), sub=3), WHITE) for sx in (-1, 1)] + [P(tube([(0.15, 0, 0.36), (0.1, -0.2, 0.52), (0.0, -0.42, 0.42)], 0.03, 8, 14), 0x5a6070)]
wear(dr, 'body', join(tank, 'air'), (0, 0.12, 0.62), (62, 0, 0))

# first contact: he has been good, he says
al = actor('cast_alien', {'armR': (-1.7, 0, 0.1), 'foreR': (-0.4, 0, 0), 'armL': (-0.1, 0, 0.5), 'head': (-0.15, 0, 0.08)}, on(*scr(6.3, -5.2)), CAM_AZ - 38, 2.9, nodes=['alien', 'alien_glow'])
h = al.at('handR')
letter(0.95, (h.x, h.y, h.z + 0.28), (74, 8, CAM_AZ - 30))
use('world_props', 'mailbox', on(*scr(4.1, -6.0)), CAM_AZ - 6, 1.5)
hat = [P(lathe([(0.17, 0), (0.15, 0.1), (0.09, 0.2), (0.03, 0.3), (0.0, 0.31)], 24, smooth_profile=20), RED), P(torus(0.165, 0.045, seg=28, ring=8), WHITE), P(ball(0.06, (0, 0, 0.32), sub=2), WHITE)]
wear(al, 'head', join(hat, 'hat'), (0, 0.0, 0.33), (6, 10, 0))

# a flag, because somebody always has to
fp = scr(-6.3, -4.6)
flag(on(*fp, 0.0), 1.9, 1.2, 0xffffff, 4.2, CAM_AZ, 0.12, lambda u, v: RED if int(u * 5) % 2 == 0 else 0xffffff)

# gravity is a suggestion: an elf and his delivery on the way up
j = elf('crafter', 'cheer', on(*scr(-2.7, -5.6), 1.5), CAM_AZ + 8, 2.8, seed=7, more={'legL': (-0.7, 0, 0.25), 'legR': (0.35, 0, -0.25), 'mouth': dict(s=1.1)})
bl = ball(0.36, sub=5)
smooth(bl, 180)
bl.data.materials.clear()
bl.data.materials.append(clear('bowl', 0xc8ecff, 0.10, 0.0, 0.02))
bl.visible_shadow = False
ghost(wear(j, 'head', bl, (0, 0.0, 0.2)))
wear(j, 'head', P(torus(0.24, 0.035, seg=36, ring=10), GOLD, 'gold'), (0, 0, -0.06))
ring(tuple(j.at('head', (0, 0, 0.2))), 0.36 * 2.8, tuple(cam_dir()), 'line')
for sx, sd, z, s_, k in ((-4.6, -6.4, 2.3, 0.75, 1), (-1.0, -6.6, 1.9, 0.65, 4), (-3.4, -7.4, 0.9, 0.7, 6)):
    gift(s_, *GIFTS[k], (*scr(sx, sd), z), 0, 0.8, (rng.uniform(-35, 35), rng.uniform(-35, 35), rng.uniform(0, 90)))

# the planet behind, already wrapped
PC = Vector((*scr(-7.6, 4.0), 7.9))
pr = 1.85
m_ = ball(pr, sub=6)
P(m_, 0xe0683a)


def mars(co, no, col):
    n_ = co.normalized()
    t = noise.noise(n_ * 1.7) + 0.5 * noise.noise(n_ * 4.1)
    c = lin(0xf08a4c) if t > 0.12 else lin(0xc94f34) if t < -0.22 else lin(0xe26a3c)
    return lin(0xfff0e4) if n_.z > 0.9 + 0.06 * noise.noise(n_ * 5) else c


shade(m_, mars)
pl = [m_, P(torus(pr + 0.02, 0.17, (0, 0, 0), (0, math.pi / 2, 0), 72, 10), 0x5ad0c0), P(torus(pr + 0.02, 0.17, (0, 0, 0), (math.pi / 2, 0, 0), 72, 10), 0x5ad0c0)]
for sx in (-1, 1):
    pl.append(P(place(torus(0.42, 0.14, seg=32, ring=10), (sx * 0.42, 0, pr + 0.42), 0, (1.15, 1, 0.8), (90, sx * -24, 0)), 0x5ad0c0))
    pl.append(P(tube([(0, 0, pr + 0.12), (sx * 0.4, -0.4, pr + 0.15), (sx * 0.75, -0.85, pr - 0.2)], 0.12, 10, 14), 0x5ad0c0))
pl.append(P(ball(0.24, (0, 0, pr + 0.18), sub=3), 0x7ae6d6))
o = join(pl, 'planet')
o.matrix_world = Matrix.Translation(PC) @ Matrix.Rotation(math.radians(CAM_AZ), 4, 'Z') @ Matrix.Rotation(math.radians(24), 4, 'X') @ Matrix.Rotation(math.radians(-14), 4, 'Y') @ Matrix.Rotation(math.radians(30), 4, 'Z')
ring(tuple(PC), pr + 0.75, tuple(cam_dir() + Vector((0, 0, 1.6))), 'dash')
# stars somebody hung up
for sx, sd, z, r in ((0.4, 4, 10.4, 0.3), (8.4, 2.5, 7.6, 0.24), (2.2, 5.0, 8.2, 0.2)):
    pts = [(math.cos(i / 10 * math.tau + math.pi / 2) * (r if i % 2 == 0 else r * 0.45), math.sin(i / 10 * math.tau + math.pi / 2) * (r if i % 2 == 0 else r * 0.45)) for i in range(10)]
    place(P(slab(pts, 0.14, bevel=0.03), 0xffd34d, 'glow1'), (*scr(sx, sd), z), CAM_AZ, 1.5)
for x_, y_, r_, _d in [craters[i] for i in (0, 1, 2, 4, 5, 8)]:
    ring((x_, y_, ground(x_, y_) + 0.05), r_ * 1.32, (0, 0, 1), 'line')
    ring((x_ + 0.05 * r_, y_, ground(x_, y_) - 0.1), r_ * 0.72, (0, 0, 1), 'thin', 200, 340)
standard_marks()
finish()
