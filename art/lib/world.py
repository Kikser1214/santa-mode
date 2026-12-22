"""
World kit: helpers for the land (art/world_*.py, art/pine.py), on top of kit.py.

A script makes props around the origin (front = -Y, z up, on the ground), wraps each one with
`prop('name', parts, ...)`, and ends with `ship('world_props')`: occlusion is baked for all of them
in one go, each becomes ONE object (one draw per T_ material) and the lot goes into one .glb.
What the game needs to know rides along as custom properties (glTF extras, see src/assets/northpole/world.ts):

    pools  [x, y, r, k, rgbhex]*      additive pools of light on the ground (Blender x, y)
    smoke  [x, y, z, size, rise]*     where steam or smoke comes out
    pts    anything else, documented where it is written

The town map (plots, roads) is mirrored here from src/assets/northpole/base.ts: `plot(i)`, `G(x, z)`.
"""
import os

from kit import *
import kit as _kit

TAU = math.tau
# node tools/art.mjs <script> nosheet | only=a,b   (after the script name)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

# light colours (sRGB hex): vertex colour of T_window / T_glow / T_bulb
WARM, AMBER, GOLDL, CREAM = 0xffc46b, 0xff9a3c, 0xffcf5a, 0xfff0d0
RED, MAGENTA, CYAN, GREEN, VIOLET, BLUE, WHITE = 0xff3b30, 0xff3d81, 0x3df2ff, 0x35e07a, 0x9b6bff, 0x5aa0ff, 0xffffff
XMAS = (0xff3b30, 0xffc46b, 0x35e07a, 0x5aa0ff, 0xffe9b0, 0xff3d81)

# paint
SNOW, SNOW_SHADE = 0xeef4fc, 0xb9cbe6
WOOD, WOOD_D, WOOD_L, WOOD_GREY = 0xa06a40, 0x6e4a30, 0xc89258, 0x8f8478
SANTA_RED, GOLD, PINE, CREAMP, IRON, STEEL = 0xc2182b, 0xf2b441, 0x1f5a41, 0xf1e3c4, 0x3a4152, 0x8a95a8
STONE, STONE_D = 0x9aa3b8, 0x6f7890

GLOW = {'window': 2.4, 'glow1': 1.5, 'glow3': 3.0, 'glow8': 8.0, 'bulb': 6.0}
TEXTURED = ('brick', 'plank', 'plaster', 'stone', 'knit', 'felt', 'leather', 'metal', 'bark', 'ice')
FONT = next((f for f in ('C:/Windows/Fonts/impact.ttf', 'C:/Windows/Fonts/ariblk.ttf', 'C:/Windows/Fonts/arialbd.ttf') if os.path.exists(f)), None)

# ------------------------------------------------------------------ the town map (mirror of base.ts)

PLAZA_R, RING_R, INNER_R, OUTER_R = 17, 49, 35, 63


def plot(i):
    """Game (x, z) of build plot i."""
    a = i / 12 * TAU
    r = INNER_R if i % 2 == 0 else OUTER_R
    return (round(math.cos(a) * r * 10) / 10, round(math.sin(a) * r * 10) / 10)


def G(x, z, y=0.0):
    """Game (x, z[, y]) -> Blender (x, y, z)."""
    return (x, -z, y)


# ------------------------------------------------------------------ materials

def _vcol_mat(key, rough=0.6, metal=0.0, emit=0.0, coat=0.0, base=None):
    if key in _kit._mats:
        return _kit._mats[key]
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    a = nt.nodes.new('ShaderNodeVertexColor')
    a.layer_name = 'Col'
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    p.inputs['Coat Weight'].default_value = coat
    if base is None:
        nt.links.new(a.outputs['Color'], p.inputs['Base Color'])
    else:
        p.inputs['Base Color'].default_value = (*lin(base), 1)
    if emit:
        nt.links.new(a.outputs['Color'], p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = emit
    m['color'] = 0xffffff
    _kit._mats[key] = m
    return m


def M(name):
    """Material by short name: a tile, 'gold', or a glow ('window', 'glow1', 'glow3', 'glow8', 'bulb')."""
    if name in GLOW:
        return _vcol_mat('T_' + name, emit=GLOW[name], base=0x000000)
    if name == 'gold':
        return mat('T_gold', 0xf2b441, 0.24, 1.0)
    return tile(name)


def P(ob, m, color=None, uv=1.0, **kw):
    """Bake the transform, paint with a material by short name; textured tiles get box UVs in this pose."""
    apply(ob)
    if m in TEXTURED:
        uv_box(ob, uv)
    return paint(ob, M(m), color, **kw)


def is_glow(ob):
    return any(s is not None and s.name[2:] in GLOW for s in ob.data.materials)


# ------------------------------------------------------------------ shapes (z = the BOTTOM)

EDGE = 0.029  # the camera is 36 m away: a chamfer narrower than this is triangles nobody sees


def bx(w, d, h, x=0.0, y=0.0, z=0.0, rot=(0, 0, 0), bevel=0.03, seg=1, name='bx'):
    if bevel < EDGE:
        bevel = 0
    return box(w, d, h, (x, y, z + h / 2), rot, bevel, seg, name)


def cy(r, h, x=0.0, y=0.0, z=0.0, r2=None, seg=10, bevel=0.0, rot=(0, 0, 0), name='cy'):
    return cyl(r, h, (x, y, z + h / 2), rot, r2, seg, bevel, name)


def rod(a, b, r=0.05, seg=5, r2=None, name='rod'):
    """Straight cylinder between two points."""
    a, b = Vector(a), Vector(b)
    d = b - a
    ob = cyl(r, d.length, (0, 0, 0), r2=r2, seg=seg, bevel=0, name=name)
    ob.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    ob.location = (a + b) / 2
    return apply(ob)


def beam(a, b, w=0.12, h=0.12, bevel=0.015, name='beam'):
    """A square timber between two points (its grain runs along it: paint with 'plank' BEFORE placing? no: UVs follow it)."""
    a, b = Vector(a), Vector(b)
    d = b - a
    ob = box(d.length, w, h, (0, 0, 0), bevel=bevel if bevel >= EDGE else 0, seg=1, name=name)
    ob.rotation_euler = d.to_track_quat('X', 'Z').to_euler()
    ob.location = (a + b) / 2
    return ob


def place(obs, x=0.0, y=0.0, z=0.0, yaw=0.0, scale=1.0):
    """Rotate about Z (degrees), scale and move parts built around the origin."""
    s = Matrix.Diagonal((*scale, 1)) if hasattr(scale, '__len__') else Matrix.Scale(scale, 4)
    m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ s
    for o in obs if isinstance(obs, (list, tuple)) else [obs]:
        if o is None:
            continue
        apply(o)
        o.data.transform(m)
        o.data.update()
    return obs


def tilt(obs, rx=0.0, ry=0.0, pivot=(0, 0, 0)):
    """Rotate about X then Y (degrees) around a pivot."""
    p = Vector(pivot)
    m = Matrix.Translation(p) @ Matrix.Rotation(math.radians(ry), 4, 'Y') @ Matrix.Rotation(math.radians(rx), 4, 'X') @ Matrix.Translation(-p)
    for o in obs if isinstance(obs, (list, tuple)) else [obs]:
        if o is None:
            continue
        apply(o)
        o.data.transform(m)
        o.data.update()
    return obs


def wobble(ob, amp=0.05, freq=0.35, seed=0, z=False):
    """Low, slow noise: nothing in this town was built with a ruler."""
    off = Vector((seed * 17.3, seed * 5.1, seed * 9.7))

    def f(co):
        p = co * freq + off
        co.x += noise.noise(p) * amp
        co.y += noise.noise(p + Vector((31.4, 0, 0))) * amp
        if z:
            co.z += noise.noise(p + Vector((0, 47.1, 0))) * amp
        return co
    return warp(ob, f)


def mound(rx, ry, h, x=0.0, y=0.0, z=0.0, seed=0, seg=12, rings=4, lump=0.14, color=SNOW, shade=0xc9d8f0, yaw=0.0, skew=0.0, power=1.5):
    """A soft heap of snow: lumpy on top, a skirt that melts into the ground, bluer at the foot. skew pushes the crest off centre (wind)."""
    rr = random.Random(seed * 31 + 7)
    vs, fs = [(skew * rx, 0, h)], []
    for j in range(1, rings + 1):
        t = j / rings
        zz = h * math.cos(t * math.pi / 2) ** power if j < rings else -0.03
        for i in range(seg):
            a = (i + 0.5 * (j % 2)) / seg * TAU
            wob = 1 + 0.16 * noise.noise(Vector((math.cos(a) * 1.3 + seed * 3.7, math.sin(a) * 1.3, seed * 1.9)))
            k = t * wob * (1.0 if j < rings else 1.06)
            vs.append((math.cos(a) * rx * k + skew * rx * (1 - t), math.sin(a) * ry * k, zz + (rr.uniform(-1, 1) * lump * h * (1 - t) if j < rings else 0)))
    for i in range(seg):
        fs.append((0, 1 + i, 1 + (i + 1) % seg))
    for j in range(1, rings):
        for i in range(seg):
            a, b = 1 + (j - 1) * seg + i, 1 + (j - 1) * seg + (i + 1) % seg
            c, d = a + seg, b + seg
            fs.append((a, c, d, b))
    ob = raw(vs, fs, 'mound', angle=180)
    ob.rotation_euler = (0, 0, math.radians(yaw))
    ob.location = (x, y, z)
    apply(ob)
    paint(ob, M('snow'), color)
    c0, c1 = lin(shade), lin(color)
    return smooth(shade_z(ob, c0, c1, z, z + h * 0.55), 180)


def shade_z(ob, c0, c1, z0, z1):
    """Blend the paint from c0 at z0 to c1 at z1 (multiplies nothing: replaces)."""
    c0 = lin(c0) if isinstance(c0, int) else c0
    c1 = lin(c1) if isinstance(c1, int) else c1
    return shade(ob, lambda co, no, col: tuple(c0[i] + (c1[i] - c0[i]) * ramp(co.z, z0, z1) for i in range(3)))


def lump(parts, voxel=0.06, relax=5, tris=None, color=SNOW, m='snow', name='lump', rough=0.0, seed=0):
    """Fuse a few shapes into one soft skin (snowmen, drifts round a post). Painted afterwards."""
    ob = remesh(join(parts), voxel, relax)
    if rough:
        rough_up(ob, rough, 1.4, seed, 2)
    if tris:
        ob = decimate(ob, tris)
    ob.name = name
    return smooth(paint(ob, M(m), color), 180)


def letters(s, size=0.3, depth=0.03, x=0.0, y=0.0, z=0.0, color=0x2b2d38, m='plain', yaw=0.0, lean=0.0, res=1, font=None, squeeze=1.0):
    """Lettering standing up, facing the front (-Y), centred on (x, z), its back at y."""
    ob = text(s, size, 0.0, (0, 0, 0), bevel=0.0, font=font or FONT, res=res)  # flat: a third of the triangles
    apply(ob)
    if squeeze != 1.0:
        ob.data.transform(Matrix.Diagonal((squeeze, 1, 1, 1)))
    ob.data.transform(Matrix.Translation((x, y - 0.014, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(lean), 4, 'Y'))
    return paint(ob, M(m), color)


def board(w, h, lines, x=0.0, y=0.0, z=0.0, color=CREAMP, ink=0x2b2d38, th=0.07, size=None, m='plank', frame=None, lean=0.0, inks=None):
    """A sign board (bottom edge at z) with lines of lettering on its front. Returns a list of parts."""
    out = [P(bx(w, th, h, 0, 0, 0, bevel=0.02), m, color, uv=1.0)]
    if frame is not None:
        for sx in (-1, 1):
            out.append(P(bx(0.06, th + 0.03, h + 0.04, sx * (w / 2), 0, -0.02, bevel=0.015), 'plain', frame))
        for sz in (0, 1):
            out.append(P(bx(w + 0.1, th + 0.03, 0.06, 0, 0, sz * h - 0.03, bevel=0.015), 'plain', frame))
    n = len(lines)
    longest = max(len(s) for s in lines)
    sz = size or min(h * 0.72 / n, w * 1.75 / max(1, longest))
    for i, s in enumerate(lines):
        zc = h * (1 - (i + 0.5) / n) + (0.02 if n == 1 else 0)
        out.append(letters(s, sz if not isinstance(sz, (list, tuple)) else sz[i], 0.03, 0, -th / 2, zc, (inks[i] if inks else ink)))
    if lean:
        tilt(out, ry=lean, pivot=(0, 0, h / 2))
    return place(out, x, y, z)


def plank(L, w=0.18, th=0.04, x=0.0, y=0.0, z=0.0, yaw=0.0, color=WOOD, rx=0.0, ry=0.0, jitter=0.06, seed=0):
    """A board lying along X at (x, y), its underside at z; grain runs along it."""
    ob = P(bx(L, w, th, 0, 0, 0, bevel=0.012), 'plank', color, uv=1.0, jitter=jitter, seed=seed)
    if rx or ry:
        tilt(ob, rx, ry)
    return place(ob, x, y, z, yaw)


def log(L, r=0.16, x=0.0, y=0.0, z=0.0, yaw=0.0, color=0x9a7250, end=0xe0bb86, seg=9, r2=None):
    """A log lying along X, centred on (x, y), resting on z. Bark round it, pale rings on the cut ends."""
    side = cyl(r, L, (0, 0, 0), rot=(0, math.pi / 2, 0), r2=r2 or r * 0.92, seg=seg, bevel=0)
    P(side, 'bark', color, uv=0.8)
    ends = []
    for sx, rr in ((-1, r2 or r * 0.92), (1, r)):
        e = cyl(rr * 0.86, 0.02, (sx * (L / 2 + 0.005), 0, 0), rot=(0, math.pi / 2, 0), seg=seg, bevel=0)
        ends.append(P(e, 'plain', end))
    return place([side] + ends, x, y, z + r, yaw)


def bulbs(points, r=0.07, colors=XMAS, m='bulb', seed=0, sub=1):
    """One object of little glowing balls at the given points."""
    rr = random.Random(seed)
    out = []
    for i, p in enumerate(points):
        b = ball(r * rr.uniform(0.85, 1.15), tuple(p), sub=sub)
        out.append(paint(b, M(m), colors[i % len(colors)] if isinstance(colors, (list, tuple)) else colors))
    return join(out, 'bulbs')


def sag(a, b, n, drop=0.3):
    """n + 1 points on a hanging line from a to b."""
    a, b = Vector(a), Vector(b)
    return [a.lerp(b, i / n) - Vector((0, 0, drop * 4 * (i / n) * (1 - i / n))) for i in range(n + 1)]


def cord(points, r=0.02, color=0x2b2d38, seg=4):
    t = tube(points, r, seg=seg, steps=max(4, len(points) * 2), caps=False)
    return paint(t, M('plain'), color)


def snow_on(obs, thick=0.1, voxel=0.06, tris=300, seed=0, slope=0.5, clear=0.6, lump=0.02, relax=5):
    """Kit snow with prop-sized defaults. None if nothing catches."""
    return snow(obs, thick=thick, voxel=voxel, slope=slope, relax=relax, tris=tris, lump=lump, seed=seed, clear=clear)


# ------------------------------------------------------------------ little people (art/place_*.py): all T_plain, so they move as one mesh

SKIN = 0xf0c09a


def awning(w, d, z, c0, c1=0xfff3df, n=6, drop=0.55, y=0.0, thick=0.05):
    """A striped canvas roof, high at the back (+Y), its scalloped front edge at y - d/2."""
    out = []
    for i in range(n):
        x0, x1 = -w / 2 + w * i / n, -w / 2 + w * (i + 1) / n
        xm = (x0 + x1) / 2
        vs, fs = [], []
        prof = [(y + d / 2, z), (y, z - drop * 0.42), (y - d / 2, z - drop), (y - d / 2 - 0.02, z - drop - 0.3)]
        for yy, zz in prof:
            for xx in (x0, x1):
                vs.append((xx, yy, zz))
        for k in range(3):
            fs.append((k * 2, k * 2 + 1, k * 2 + 3, k * 2 + 2))
        vs.append((xm, y - d / 2 - 0.02, z - drop - 0.44))
        fs.append((6, 7, 8))
        m = len(vs)
        vs += [(a, b, c - thick) for a, b, c in vs]
        fs += [tuple(v + m for v in f[::-1]) for f in fs]
        me = bpy.data.meshes.new('awning')
        me.from_pydata(vs, [], fs)
        me.update()
        ob = smooth(obj(me, 'awning'), 50)
        # upper skin must face up
        if ob.data.polygons[0].normal.z < 0:
            ob.data.flip_normals()
        out.append(P(ob, 'plain', c0 if i % 2 == 0 else c1))
    return out


def elf(coat=0x2f8f5b, hat=0xd8283c, trim=0xfff3df, skin=SKIN, s=1.0, beard=None):
    """
    A chunky elf, about 2.3 m to the tip of the hat (characters in the town are drawn 2.1 times life size).
    Returns {'body': parts, 'arm': one arm hanging down from the origin (the shoulder), 'shoulder': (x, y, z)}.
    """
    b = []
    for sx in (-1, 1):
        b.append(P(cy(0.13, 0.42, sx * 0.17, 0, 0.12, seg=7), 'plain', trim))
        b.append(P(ball(0.2, (sx * 0.17, -0.08, 0.14), scale=(0.85, 1.35, 0.7), sub=1), 'plain', 0x6e4a30))
    b.append(P(lathe([(0, 0.4), (0.44, 0.4), (0.46, 0.5), (0.36, 0.8), (0.25, 1.16), (0, 1.22)], 10, angle=60), 'plain', coat))
    b.append(P(torus(0.44, 0.07, (0, 0, 0.44), seg=10, ring=5), 'plain', trim))
    b.append(P(torus(0.36, 0.05, (0, 0, 0.8), seg=10, ring=4), 'plain', 0x3a2a24))
    b.append(P(bx(0.16, 0.05, 0.13, 0, -0.38, 0.735, bevel=0), 'plain', GOLD))
    b.append(P(ball(0.34, (0, 0, 1.46), scale=(1, 0.95, 0.92), sub=2), 'plain', skin))
    b.append(P(ball(0.09, (0, -0.35, 1.44), sub=1), 'plain', mixc(skin, 0xe04030, 0.35)))
    for sx in (-1, 1):
        b.append(P(ball(0.05, (sx * 0.13, -0.3, 1.54), sub=1), 'plain', 0x23242c))
        ear = cyl(0.1, 0.32, (sx * 0.44, 0.02, 1.52), rot=(0, sx * 1.15, 0), r2=0.01, seg=5, bevel=0)
        b.append(P(ear, 'plain', skin))
    if beard is not None:
        b.append(P(ball(0.27, (0, -0.16, 1.24), scale=(1, 0.7, 1.05), sub=1), 'plain', beard))
    h = tube([(0, 0, 1.6), (0, 0.02, 1.86), (0.05, 0.1, 2.08), (0.2, 0.2, 2.2), (0.36, 0.26, 2.08)], lambda u: 0.33 * (1 - u) ** 0.8 + 0.03, seg=8, steps=8, caps=False)
    b.append(P(h, 'plain', hat))
    b.append(P(torus(0.32, 0.075, (0, 0, 1.63), seg=10, ring=5), 'plain', trim))
    b.append(P(ball(0.1, (0.37, 0.27, 2.02), sub=1), 'plain', trim))
    a = [P(tube([(0, 0, 0.02), (0.02, -0.02, -0.22), (0.02, -0.06, -0.44)], lambda u: 0.115 - 0.02 * u, seg=6, steps=4), 'plain', coat),
         P(torus(0.095, 0.035, (0.02, -0.06, -0.44), seg=7, ring=4), 'plain', trim),
         P(ball(0.105, (0.02, -0.08, -0.55), sub=1), 'plain', 0x7a3b2a)]
    if s != 1.0:
        place(b, scale=s)
        place(a, scale=s)
    return {'body': b, 'arm': a, 'shoulder': (0.33 * s, 0.0, 1.08 * s)}


def penguin(s=1.0, belly=0xfaf6ee, coat=0x2b3350, scarf=SANTA_RED):
    """Standing, 1.5 m, wings held a little out. One list of parts."""
    b = [P(lathe([(0, 0.06), (0.36, 0.08), (0.46, 0.36), (0.42, 0.75), (0.3, 1.06), (0, 1.1)], 10, angle=180), 'plain', coat)]
    b.append(P(ball(0.42, (0, -0.1, 0.52), scale=(0.88, 0.92, 1.05), sub=2), 'plain', belly))
    b.append(P(ball(0.31, (0, 0, 1.22), sub=2), 'plain', coat))
    b.append(P(ball(0.23, (0, -0.1, 1.2), scale=(0.95, 1, 0.9), sub=1), 'plain', belly))
    b.append(P(cyl(0.085, 0.26, (0, -0.42, 1.2), rot=(math.pi / 2, 0, 0), r2=0.01, seg=6, bevel=0), 'plain', 0xf2a03a))
    for sx in (-1, 1):
        b.append(P(ball(0.045, (sx * 0.12, -0.27, 1.32), sub=1), 'plain', 0x23242c))
        b.append(P(ball(0.17, (sx * 0.17, -0.18, 0.06), scale=(0.9, 1.5, 0.35), sub=1), 'plain', 0xf2a03a))
        w = ball(0.3, (sx * 0.5, 0, 0.72), scale=(0.24, 0.6, 1.1), rot=(0, sx * -0.35, 0), sub=1)
        b.append(P(w, 'plain', coat))
    b.append(P(torus(0.3, 0.075, (0, 0, 1.0), seg=10, ring=5), 'plain', scarf))
    b.append(P(bx(0.14, 0.05, 0.4, 0.16, -0.34, 0.62, rot=(0.15, 0.12, 0), bevel=0), 'plain', scarf))
    return place(b, scale=s)


def snowbody(s=1.0, hat='bowler', scarf=0x2f6fd0, tint=0xf4f8ff):
    """A snowman in T_plain: 2.2 m, coal, carrot, hat. One list of parts."""
    b = [P(ball(0.56, (0, 0, 0.48), scale=(1, 1, 0.88), sub=2), 'plain', tint),
         P(ball(0.42, (0, 0, 1.16), scale=(1, 1, 0.92), sub=2), 'plain', tint),
         P(ball(0.32, (0, 0, 1.72), sub=2), 'plain', tint)]
    for sx in (-1, 1):
        b.append(P(ball(0.05, (sx * 0.12, -0.28, 1.8), sub=1), 'plain', 0x23242c))
    b.append(P(cyl(0.06, 0.4, (0, -0.48, 1.72), rot=(math.pi / 2, 0, 0), r2=0.005, seg=6, bevel=0), 'plain', 0xff7a1f))
    for zz in (1.0, 1.22):
        b.append(P(ball(0.05, (0, -0.41, zz), sub=1), 'plain', 0x23242c))
    b.append(P(torus(0.31, 0.08, (0, 0, 1.46), seg=10, ring=5), 'plain', scarf))
    b.append(P(bx(0.15, 0.05, 0.44, 0.18, -0.38, 1.04, rot=(0.12, 0.12, 0), bevel=0), 'plain', scarf))
    if hat == 'bowler':
        b.append(P(lathe([(0, 1.96), (0.44, 1.96), (0.45, 2.0), (0.27, 2.0), (0.26, 2.16), (0.16, 2.27), (0, 2.3)], 10, angle=60), 'plain', 0x3a3f55))
    elif hat == 'top':
        b.append(P(lathe([(0, 1.96), (0.44, 1.96), (0.45, 2.0), (0.26, 2.01), (0.28, 2.42), (0, 2.42)], 10, angle=50), 'plain', 0x3a3f55))
        b.append(P(cy(0.275, 0.09, 0, 0, 2.02, seg=10), 'plain', SANTA_RED))
    return place(b, scale=s)


def fairy(a, b, n, drop=0.5, r=0.075, colors=XMAS, seed=0):
    """A string of bulbs hanging from a to b: [cord, bulbs]."""
    pts = sag(a, b, n, drop)
    return [cord(pts, 0.018, 0x3a4152, 3), bulbs([p - Vector((0, 0, 0.08)) for p in pts[1:-1]], r, colors, seed=seed)]


def ribbon(pts, w, z, closed=True):
    """A flat painted line along 2D points, facing up. Not painted yet."""
    vs, fs = [], []
    n = len(pts)
    for i, p in enumerate(pts):
        a = pts[i - 1] if (closed or i) else p
        b = pts[(i + 1) % n] if (closed or i < n - 1) else p
        d = Vector((b[0] - a[0], b[1] - a[1])).normalized()
        vs += [(p[0] - d.y * w / 2, p[1] + d.x * w / 2, z), (p[0] + d.y * w / 2, p[1] - d.x * w / 2, z)]
    for i in range(n if closed else n - 1):
        k, m = i * 2, ((i + 1) % n) * 2
        fs.append((k, k + 1, m + 1, m))
    return face_up(raw(vs, fs, 'line', angle=180))


def face_up(ob):
    """Flat things on the ground: every face looks at the sky."""
    for p in ob.data.polygons:
        if p.normal.z < 0:
            p.flip()
    ob.data.update()
    return ob


# ------------------------------------------------------------------ props and shipping

_props = []


def prop(name, parts, pools=None, smoke=None, ao=True, lift=0.0, **extras):
    """
    Register a finished prop: a list of painted parts standing at the origin. Returns the list.
    A part that moves is built round its own pivot: give `at=[x, y, z]` (where the pivot sits, Blender axes; `yaw` in
    degrees) and `lift=9`, which holds it off the floor during the occlusion bake.
    """
    parts = [p for p in (parts if isinstance(parts, (list, tuple)) else [parts]) if p is not None]
    for p in parts:
        apply(p)
    _props.append({'name': name, 'parts': parts, 'pools': pools, 'smoke': smoke, 'ao': ao, 'lift': lift, 'extras': extras})
    return parts


def _spread(i, step):
    n = 13
    return ((i % n - n // 2) * step, (i // n - 3) * step)


def slim(ob, grid=512.0):
    """Round positions to 2 mm, colours to 8 bit and texture places to 1/64: nobody sees it, and the file packs a third smaller."""
    me = ob.data
    a = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', a)
    me.vertices.foreach_set('co', np.round(a * grid) / grid)
    c = me.color_attributes.get('Col')
    if c is not None:
        a = np.empty(len(c.data) * 4, np.float32)
        c.data.foreach_get('color', a)
        c.data.foreach_set('color', np.where(a >= 0.999, 1.0, np.round(np.clip(a, 0, 1) * 65535 / 256) * 256 / 65535))
    for u in me.uv_layers:
        a = np.empty(len(u.data) * 2, np.float32)
        u.data.foreach_get('uv', a)
        u.data.foreach_set('uv', np.round(a * 64) / 64)
    me.update()


def ship(file, step=14.0, ao_distance=1.2, ao_strength=0.8, sheet=True, views=((-25, 22), (155, 30)), per=12, res=560, samples=24, only=None, whole=False):
    """Bake occlusion for every prop (spread out on a grid so they do not shade each other), join, export, preview."""
    sc = bpy.context.scene
    if 'nosheet' in ARGS:
        sheet = False
    for a in ARGS:
        if a.startswith('only='):
            only = a[5:].split(',')
    offs = []
    for i, pr in enumerate(_props):
        ox, oy = _spread(i, step)
        offs.append((ox, oy))
        for p in pr['parts']:
            p.data.transform(Matrix.Translation((ox, oy, pr['lift'])))
    # one object per prop BEFORE the bake (a bake per part takes minutes); glowing parts stay out of it
    bodies = []
    for pr in _props:
        glow = [p for p in pr['parts'] if is_glow(p)]
        rest = [p for p in pr['parts'] if not is_glow(p)]
        body = join(rest, pr['name']) if rest else None
        bodies.append((body, glow))
    solid = [b for (b, g), pr in zip(bodies, _props) if b is not None and pr['ao']]
    if solid:
        ao(solid, distance=ao_distance, strength=ao_strength)
    outs = []
    for pr, (ox, oy), (body, glow) in zip(_props, offs, bodies):
        ob = join(([body] if body else []) + glow, pr['name'])
        ob.data.transform(Matrix.Translation((-ox, -oy, -pr['lift'])))
        slim(ob)
        if pr['pools']:
            ob['pools'] = [float(v) for v in pr['pools']]
        if pr['smoke']:
            ob['smoke'] = [float(v) for v in pr['smoke']]
        for k, v in pr['extras'].items():
            ob[k] = [float(q) for q in v] if isinstance(v, (list, tuple)) else v
        outs.append(ob)
    for o in outs:
        print(f'NOTE {o.name}: {tri_count(o)} tris, {len(o.data.materials)} mats')
    if sheet:
        show = [o for o in outs if only is None or o.name in only]
        for k in range(0, len(show), per):
            chunk = show[k:k + per]
            # pack in rows by each prop's own width
            total = sum(max(o.dimensions.x, 0.6) + 0.5 for o in chunk)
            roww = max(total / max(1, round(math.sqrt(len(chunk) / 2.2))), max(o.dimensions.x for o in chunk) + 0.5)
            cx, cy_, rowd = 0.0, 0.0, 0.0
            for o in chunk:
                w = max(o.dimensions.x, 0.6) + 0.5
                if cx + w > roww + 1e-3 and cx > 0:
                    cx, cy_, rowd = 0.0, cy_ - rowd - 0.5, 0.0
                if not whole:  # whole=True: the props are pieces of one thing, leave them where they are
                    o.location = (cx + w / 2, cy_ - max(o.dimensions.y, 0.6) / 2, 0)
                elif 'at' in o:  # moving pieces: where they start
                    o.location = tuple(o['at'])
                    o.rotation_euler = (0, 0, math.radians(o.get('yaw', 0.0)))
                cx += w
                rowd = max(rowd, max(o.dimensions.y, 0.6))
            for o in outs:
                o.hide_render = o not in chunk
            preview(file + (f'_{k // per + 1}' if len(show) > per else ''), chunk, views=views, res=res, samples=samples)
            for o in chunk:
                o.location = (0, 0, 0)
                o.rotation_euler = (0, 0, 0)
        for o in outs:
            o.hide_render = False
    export(file, outs)
    return outs
