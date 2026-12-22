"""
The gift every stack, belt and heap is made of, and the piles of cash.
bld_gift.glb: gift_body (colour it per instance) + gift_ribbon. Unit footprint 1 x 1, 0.8 high, sitting on the ground.
bld_cash.glb: cash_1, cash_2, cash_3.
"""
from bld import *

reset()


# ------------------------------------------------------------------ gift

def gift_body():
    def f(bm):
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True)
    ob = obj(kit_bm(f), 'gift_body')
    # the middle strips are the ribbon's bed: a fifth of the box wide
    def strip(co):
        return Vector(tuple(math.copysign(0.1, c) if abs(abs(c) - 1 / 6) < 1e-3 else c for c in co))
    warp(ob, strip)
    # a stuffed box: rounded corners, faces that belly out, a pinch along the wrapping seams
    n = 6.0

    def puff(co):
        d = (abs(co.x * 2) ** n + abs(co.y * 2) ** n + abs(co.z * 2) ** n) ** (1 / n)
        p = co / d
        face = max(abs(p.x), abs(p.y), abs(p.z)) * 2
        others = sorted((abs(p.x), abs(p.y), abs(p.z)))[:2]
        belly = (1 - (others[0] * 2) ** 2) * (1 - (others[1] * 2) ** 2)
        p *= 1 + 0.07 * belly * face
        return Vector((p.x, p.y, (p.z + 0.5) * 0.8))
    warp(ob, puff)
    smooth(ob, 180)
    paint(ob, M('plain'), 0xffffff)
    # paper: every facet a slightly different white, a lighter fold across both ends
    rng = random.Random(4)
    lay = ob.data.color_attributes['Col'].data
    for p in ob.data.polygons:
        k = 0.9 + rng.random() * 0.1
        c = p.center
        if abs(p.normal.x) > 0.7 and abs(c.z - 0.4) < 0.14:
            k = 1.0
        for li in p.loop_indices:
            lay[li].color = (k, k, k, 1)
    return ob


def kit_bm(fn):
    bm = bmesh.new()
    fn(bm)
    me = bpy.data.meshes.new('m')
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    return me


def gift_ribbon():
    global body
    parts = []
    # bands hug the box: the middle strips of the body itself, lifted off the paper
    for ax in (0, 1):
        b = copy(body)
        bm = bmesh.new()
        bm.from_mesh(b.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.calc_center_median()[ax]) > 0.09 or f.normal.z < -0.5], context='FACES')
        for v in bm.verts:
            v.co += v.normal * 0.022
        bm.to_mesh(b.data)
        bm.free()
        parts.append(b)
    top = 0.86
    for s in (-1, 1):
        loop = [(0, 0, top - 0.02), (s * 0.2, 0.1, top + 0.2), (s * 0.44, 0.02, top + 0.22), (s * 0.4, -0.1, top + 0.03), (s * 0.12, -0.03, top - 0.02)]
        parts.append(tube(loop, lambda u: (0.11, 0.045), seg=4, steps=6, caps=True))
        tail = [(s * 0.04, 0.0, top), (s * 0.2, -0.3, top - 0.01), (s * 0.3, -0.54, top - 0.2)]
        parts.append(tube(tail, lambda u: (0.085, 0.02), seg=4, steps=3, caps=True))
    parts.append(ball(0.1, (0, 0, top + 0.04), scale=(1, 1, 0.8), sub=1))
    ob = join(parts, 'gift_ribbon')
    smooth(ob, 60)
    return paint(ob, M('plain'), 0xffffff)


body = gift_body()
ribbon = gift_ribbon()
bake([body, ribbon], distance=0.5, strength=0.7)
# the game multiplies by the wrapping colour: keep the paint near white, only the creases and the contact shadow
for o in (body, ribbon):
    a = o.data.color_attributes['Col']
    n = len(a.data)
    col = np.empty(n * 4, np.float32)
    a.data.foreach_get('color', col)
    col = col.reshape(n, 4)
    g = col[:, :3].mean(1, keepdims=True)
    col[:, :3] = np.clip(0.55 + 0.6 * g, 0, 1)
    a.data.foreach_set('color', col.ravel())

# a row in wrapping colours for the preview
shown = []
for i, c in enumerate((0xd81e3a, 0x1f8a55, 0x2b55b8, 0xf4f1ea, 0xff3d81)):
    b2, r2 = copy(body), copy(ribbon)
    for o, tint in ((b2, lin(c)), (r2, lin(0xf2b441))):
        shade(o, lambda co, no, col, t=tint: (col[0] * t[0], col[1] * t[1], col[2] * t[2]))
        o.location = ((i - 2) * 1.3, 0, 0)
        o.rotation_euler.z = i * 0.4
    shown += [b2, r2]
preview('bld_gift', shown, views=((-25, 22), (30, 50)), res=560)
for o in shown:
    bpy.data.objects.remove(o)
export('bld_gift', [body, ribbon])
reset()


# ------------------------------------------------------------------ cash

NOTE, NOTE_B, BAND, SACK = 0x4fd67a, 0x38b862, 0xfbf3d8, 0xc79a5e
BW, BD, BH = 0.42, 0.21, 0.125


def brick(x, y, z, yaw=0.0, rx=0.0, ry=0.0, c=NOTE):
    b = P(bx(BW, BD, BH, 0, 0, 0, bevel=0.02), 'self', c)
    w = P(bx(0.13, BD + 0.012, BH + 0.012, 0, 0, -0.006, bevel=0), 'self', BAND)
    for o in (b, w):
        o.rotation_euler = (rx, ry, 0)
    place([b, w], x, y, z, yaw)
    return add([b, w])


def coin(x, y, z, r=0.085, h=0.022, rx=0.0, ry=0.0):
    c = cy(r, h, 0, 0, 0, seg=8)
    c.rotation_euler = (rx, ry, 0)
    place([c], x, y, z)
    return add(P(c, 'self', 0xffc83d))


def cash(size):
    begin()
    rng = random.Random(977 * size)
    R = (0, 0.5, 0.72, 0.98)[size]
    layers = {1: [(1, 2), (1, 1)], 2: [(2, 2), (1, 2), (1, 1)], 3: [(3, 3), (2, 2), (2, 1), (1, 1)]}[size]
    n = 0
    for layer, (nx, ny) in enumerate(layers):
        for ix in range(nx):
            for iy in range(ny):
                x = (ix - (nx - 1) / 2) * (BW + 0.02) + rng.uniform(-0.03, 0.03)
                y = (iy - (ny - 1) / 2) * (BD + 0.015) + rng.uniform(-0.02, 0.02)
                brick(x, y, 0.04 + layer * BH, math.degrees(rng.uniform(-0.16, 0.16)), c=NOTE_B if n % 2 else NOTE)
                n += 1
    top = 0.04 + len(layers) * BH
    # bricks that slid off, one standing on its edge against the pile
    brick(R * 0.5, -R * 0.56, 0.03, 40, rx=0.12, ry=0.1)
    if size >= 2:
        brick(-R * 0.62, -R * 0.3, 0.07, -62, rx=1.1)
    # coins: stacks, loose ones, one on edge on top catching the light
    for i in range((2, 4, 6)[size - 1]):
        a = -0.6 + i * 0.62 - (size - 1) * 0.45
        r = R * 0.74
        h = 0.07 + ((i * 7) % 4) * 0.035
        coin(math.sin(a) * r, -math.cos(a) * r * 0.9, 0.02, h=h)
    for i in range((4, 7, 11)[size - 1]):
        a = i / (4, 7, 11)[size - 1] * math.tau + 0.3
        r = R * rng.uniform(0.6, 0.98)
        coin(math.cos(a) * r, math.sin(a) * r, 0.035, rx=rng.uniform(-0.5, 0.5), ry=rng.uniform(-0.5, 0.5))
    coin(0.03, 0, top + 0.1, r=0.11, h=0.026, rx=math.pi / 2)
    if size == 3:
        # the sack that would not close
        sx, sy = -0.52, 0.4
        b = lathe([(0.2, 0), (0.33, 0.14), (0.34, 0.34), (0.24, 0.5), (0.2, 0.56), (0.27, 0.66), (0.22, 0.68), (0.14, 0.58), (0.001, 0.56)], 9, angle=180)
        rough_up(b, 0.025, 3.0, 5, 2)
        place([b], sx, sy, 0.02)
        add(P(b, 'self', SACK))
        add(P(torus(0.21, 0.035, (sx, sy, 0.56), seg=9, ring=4), 'self', 0x7a4a26))
        d = letters('$', 0.3, 0.05, 0xffc83d, 'self', res=1)
        place([d], sx + 0.1, sy - 0.33, 0.3, 18)
        add(d)
        for i in range(3):
            brick(sx + 0.05 + i * 0.06, sy + 0.02, 0.64 + i * 0.02, 30 + i * 40, rx=0.5 + i * 0.3)
    base = mound(R * 1.05, 0.1, 0, 0, -0.02, 1, 0.92, size, 10)
    root = finish(f'cash_{size}', snow_tris=0, extra_snow=[base], ao_dist=0.5)
    return root


piles = [cash(s) for s in (1, 2, 3)]
home = row(piles, 2.4)
preview('bld_cash', piles, views=((-20, 30), (25, 50)), res=560)
home()
export('bld_cash', piles)
