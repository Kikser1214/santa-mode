"""
Building and prop helpers on top of kit.py, for art/bld_*.py.

A build goes:   begin()  ...make parts, each call adds itself...  root = finish('workshop_3', ...)
Parts are painted objects in world space (front = -Y). finish() drapes snow over the catchers, bakes
occlusion, joins everything static into ONE object (one draw per T_ material) and parents the moving
parts to it. What the game needs to know rides along as custom properties (glTF extras):

    root:    door [x,y,z]  size [w,d,h]  pools [x,y,r,k,rgbhex]*  smoke [x,y,z,size,rise]*
    moving:  anim 'spin'|'swing'|'slide'|'blink'|'flicker'|'bob'|'rise'|'path'|'pulse' + its numbers,
             all in Blender axes; src/assets/northpole/bld.ts converts and plays them.
"""
import os

from kit import *
import kit as _kit

# light colours (sRGB hex): vertex colour of T_window / T_glow / T_bulb
WARM, AMBER, GOLDL, CREAM = 0xffc46b, 0xff9a3c, 0xffcf5a, 0xfff0d0
RED, MAGENTA, CYAN, GREEN, VIOLET, BLUE, WHITE = 0xff3b30, 0xff3d81, 0x3df2ff, 0x35e07a, 0x9b6bff, 0x5aa0ff, 0xffffff
XMAS = (0xff3b30, 0xffc46b, 0x35e07a, 0x5aa0ff, 0xffe9b0)
TRIM = 0xf1e3c4
DARK = 0x2b2d38

GLOW = {'window': 2.4, 'glow1': 1.5, 'glow3': 3.0, 'glow8': 8.0, 'bulb': 6.0}
TEXTURED = ('brick', 'plank', 'plaster', 'stone', 'knit', 'felt', 'leather', 'metal', 'bark', 'ice')

FONT = next((f for f in ('C:/Windows/Fonts/ariblk.ttf', 'C:/Windows/Fonts/impact.ttf', 'C:/Windows/Fonts/arialbd.ttf') if os.path.exists(f)), None)


# ------------------------------------------------------------------ materials

def _vcol_mat(key, rough=0.6, metal=0.0, emit=0.0, coat=0.0, base=None):
    """A material whose colour (and glow, if any) comes from the paint."""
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
    p.inputs['Coat Roughness'].default_value = 0.08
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
    """Material by short name: a tile, 'gold', a glow ('window', 'glow3', 'bulb'...), or a custom 'S_*' / 'M_*'."""
    if name in GLOW:
        return _vcol_mat('T_' + name, emit=GLOW[name], base=0x000000)
    if name == 'gold':
        return mat('T_gold', 0xf2b441, 0.24, 1.0)
    if name == 'self':  # hero props: painted, and half lit from within so it reads at night (tycoon/kit.ts)
        return _vcol_mat('S_self', rough=0.6, emit=0.45)
    if name == 'goldlit':  # hero props: gold that keeps a warm glow of its own when the sky it mirrors is dark
        return mat('M_goldlit', 0xf2b441, rough=0.3, metal=0.75, emit=0.3, emit_color=0xf29a28)
    if name == 'lacquer':
        return _vcol_mat('M_lacquer', rough=0.28, coat=1.0)
    return tile(name)


def P(ob, m, color=None, uv=2.0, **kw):
    """Paint with a material by short name; textured tiles get their UVs."""
    if m in TEXTURED:
        uv_box(ob, uv)
    elif m == 'shingle':
        uv_slope(ob, uv)
    if m == 'goldlit' and color is None:
        color = 0xffffff
    return paint(ob, M(m), color, **kw)


def is_glow(ob):
    return bool(ob.data.materials) and ob.data.materials[0] is not None and ob.data.materials[0].name[2:] in GLOW


# ------------------------------------------------------------------ the current build

class _Build:
    def __init__(self):
        self.parts, self.catch, self.moving, self.pools, self.smoke, self.temp = [], [], [], [], [], []


cur = _Build()


def begin():
    cur.__init__()   # in place: scripts hold the same object through `from bld import *`
    return cur


def add(ob, catch=False):
    """Register a static part. catch: snow may settle on it."""
    if isinstance(ob, (list, tuple)):
        for o in ob:
            add(o, catch)
        return ob
    if ob is None:
        return None
    cur.parts.append(ob)
    if catch:
        cur.catch.append(ob)
    return ob


def catcher(ob):
    """An invisible surface for snow to settle on (removed at the end)."""
    cur.catch.append(ob)
    cur.temp.append(ob)
    return ob


def pool(x, y, r, color=WARM, k=0.35):
    """Additive pool of light on the ground."""
    cur.pools += [x, y, r, k, float(color)]


def smoke(x, y, z, size=0.5, rise=5.0):
    cur.smoke += [x, y, z, size, rise]


def origin(ob, p):
    """Move the object's pivot to world point p without moving the geometry."""
    apply(ob)
    p = Vector(p)
    ob.data.transform(Matrix.Translation(-p))
    ob.location = p
    return ob


def moving(ob, pivot, kind, **kw):
    """Register a moving part. Its pivot is `pivot` (world); kind + numbers tell the game how to play it."""
    if isinstance(ob, (list, tuple)):
        ob = join(list(ob))
    origin(ob, pivot)
    ob['anim'] = kind
    for k, v in kw.items():
        ob[k] = [float(q) for q in v] if isinstance(v, (list, tuple, Vector)) else v
    cur.moving.append(ob)
    return ob


# ------------------------------------------------------------------ basic shapes (z = the BOTTOM)

def bx(w, d, h, x=0.0, y=0.0, z=0.0, rot=(0, 0, 0), bevel=0.04, seg=1, name='bx'):
    return box(w, d, h, (x, y, z + h / 2), rot, bevel, seg, name)


def cy(r, h, x=0.0, y=0.0, z=0.0, r2=None, seg=10, bevel=0.0, rot=(0, 0, 0), name='cy'):
    return cyl(r, h, (x, y, z + h / 2), rot, r2, seg, bevel, name)


def rod(a, b, r=0.05, seg=5, name='rod'):
    """Straight cylinder between two points."""
    a, b = Vector(a), Vector(b)
    d = b - a
    ob = cyl(r, d.length, (0, 0, 0), seg=seg, bevel=0, name=name)
    ob.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    ob.location = (a + b) / 2
    return ob


def turn(ob, yaw, at=(0, 0, 0)):
    """Rotate about the world Z axis through the origin by yaw degrees, then move to `at`. For parts built facing -Y."""
    apply(ob)
    ob.data.transform(Matrix.Translation(Vector(at)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z'))
    return ob


def place(obs, x=0.0, y=0.0, z=0.0, yaw=0.0, scale=1.0):
    """Rotate about Z, scale and move a group of parts built around the origin."""
    m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Scale(scale, 4)
    for o in obs if isinstance(obs, (list, tuple)) else [obs]:
        apply(o)
        o.data.transform(m)
    return obs


def tilt(obs, rx=0.0, ry=0.0, pivot=(0, 0, 0)):
    """Rotate about X then Y (degrees) around a pivot. For a part facing -Y, rx < 0 tips its top BACK (it looks up)."""
    p = Vector(pivot)
    m = Matrix.Translation(p) @ Matrix.Rotation(math.radians(ry), 4, 'Y') @ Matrix.Rotation(math.radians(rx), 4, 'X') @ Matrix.Translation(-p)
    for o in obs if isinstance(obs, (list, tuple)) else [obs]:
        apply(o)
        o.data.transform(m)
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


def walls(w, d, h, x=0.0, y=0.0, z=0.0, taper=0.0, lean=(0.0, 0.0), wob=0.06, seed=0, edge=1.5, bevel=0.12, flare=0.0, name='walls'):
    """A wall block with a hand-built wobble. taper > 0 leans the walls out toward the top, flare widens the foot."""
    ob = box(w, d, h, (0, 0, h / 2), bevel=bevel, seg=1, name=name)
    densify(ob, edge)

    def f(co):
        k = co.z / h
        s = 1 + taper * k + flare * (1 - k) ** 3
        co.x = co.x * s + lean[0] * k
        co.y = co.y * s + lean[1] * k
        return co
    warp(ob, f)
    if wob:
        wobble(ob, wob, 0.3, seed)
    ob.location = (x, y, z)
    return apply(ob)


def drum(r, h, x=0.0, y=0.0, z=0.0, r2=None, seg=16, rings=3, bulge=0.0, name='drum'):
    """Round tower / tank wall with a few rings of vertices for occlusion to live on."""
    pr = []
    for i in range(rings + 1):
        k = i / rings
        rr = r + ((r2 if r2 is not None else r) - r) * k + bulge * math.sin(k * math.pi)
        pr.append((rr, h * k))
    ob = lathe([(0.001, 0)] + pr + [(0.001, h)], seg, (x, y, z), name=name)
    return ob


def mound(r, h, x=0.0, y=0.0, z=0.0, sx=1.0, sy=1.0, seed=0, seg=8, color=0xe9f1fb):
    """A lump of snow on the ground or on a flat top."""
    ob = lathe([(r, -0.03), (r * 0.82, h * 0.3), (r * 0.58, h * 0.68), (r * 0.28, h * 0.93), (0.001, h)], max(seg, 9), name='mound', angle=180)
    ob.scale = (sx, sy, 1)
    apply(ob)
    rough_up(ob, min(0.12, r * 0.12), 1.3, seed, 2)
    ob.location = (x, y, z)
    return paint(apply(ob), M('snow'), color)


# ------------------------------------------------------------------ roofs

def _resample(profile, n):
    pts = [Vector((a, b)) for a, b in profile]
    seglen = [(pts[i + 1] - pts[i]).length for i in range(len(pts) - 1)]
    total = sum(seglen)
    out = []
    for i in range(n):
        d = total * i / (n - 1)
        k = 0
        while k < len(seglen) - 1 and d > seglen[k]:
            d -= seglen[k]
            k += 1
        t = min(1, d / max(1e-9, seglen[k]))
        p = pts[k].lerp(pts[k + 1], t)
        out.append((p.x, p.y))
    return out


def gable(span, rise, over=0.6, e=1.3, n=5, droop=0.35):
    """Roof section, eave to eave: a bell-shaped gable with a kick at the eaves. [(across, height)]"""
    half = span / 2
    pts = [(-half - over, -over * droop)]
    for i in range(-n, n + 1):
        u = i / n
        pts.append((half * u, rise * (1 - abs(u)) ** e))
    pts.append((half + over, -over * droop))
    return pts


def gambrel(span, rise, over=0.5, knee=0.6, kneeh=0.66, droop=0.9):
    half = span / 2
    p = [(-half - over, -over * droop), (-half, 0.0), (-half * (knee + 1) / 2, rise * kneeh * 0.55), (-half * knee, rise * kneeh), (-half * knee * 0.5, rise * (kneeh + 1) / 2 + rise * 0.03), (0.0, rise)]
    return p + [(-a, b) for a, b in reversed(p[:-1])]


def shed(span, rise, over=0.5):
    """Single slope: low at the front (-across), high at the back."""
    half = span / 2
    return [(-half - over, -over * rise / span), (-half, 0), (0, rise / 2), (half, rise), (half + over, rise + over * rise / span)]


def _grid(profile, length, axis, sag, nu, dz=0.0, hump=0.0, seed=0):
    vs = []
    zmax = max(p[1] for p in profile) or 1
    for i in range(nu + 1):
        t = i / nu
        along = -length / 2 + length * t
        k = 1 - sag * math.sin(math.pi * t)
        for a, zz in profile:
            zz2 = (zz * k if zz > 0 else zz) + dz
            if hump:
                zz2 += hump * noise.noise(Vector((along * 0.5 + seed, a * 0.5, 0))) * max(0, zz / zmax)
            vs.append((along, a, zz2) if axis == 'x' else (a, along, zz2))
    return vs


def sweep(profile, length, axis='x', sag=0.0, th=0.22, nu=6, x=0.0, y=0.0, z=0.0, hump=0.0, seed=0, name='roof'):
    """
    A thick roof sheet: `profile` [(across, height)] swept along the ridge (`axis`), sagging in the
    middle by the fraction `sag`. For axis 'x' the profile's first point is the FRONT eave.
    """
    top = _grid(profile, length, axis, sag, nu, 0, hump, seed)
    n = len(profile)
    vs = top + [(a, b, c - th) for a, b, c in top]
    N = len(top)
    fs = []
    for i in range(nu):
        for j in range(n - 1):
            a, b = i * n + j, (i + 1) * n + j
            fs.append((a, b, b + 1, a + 1))
            fs.append((N + a, N + a + 1, N + b + 1, N + b))
    for i in range(nu):  # the two eaves
        for j in (0, n - 1):
            a, b = i * n + j, (i + 1) * n + j
            fs.append((a, b, N + b, N + a))
    for i in (0, nu):  # the two ends
        for j in range(n - 1):
            a = i * n + j
            fs.append((a, a + 1, N + a + 1, N + a))
    ob = raw(vs, fs, name, (x, y, z), angle=50)
    return apply(ob)


def snowcap(profile, length, axis='x', sag=0.0, frac=0.62, x=0.0, y=0.0, z=0.0, seed=0, nu=14, across=17, edge=0.14, lift=0.03):
    """
    Where snow lies on a swept roof: the part nearest the ridge, with a wandering lower edge, so the
    roof's own colour shows along the eaves. Returns a catcher (already registered).
    """
    prof = _resample(profile, across)
    top = _grid(prof, length, axis, sag, nu, lift)
    ridge = max(range(across), key=lambda j: prof[j][1])
    fs = []
    for i in range(nu):
        t = (i + 0.5) / nu
        for j in range(across - 1):
            side = -1 if j < ridge else 1
            span = ridge if side < 0 else (across - 1 - ridge)
            dist = (abs(j + 0.5 - ridge)) / max(1, span)
            lim = frac + edge * noise.noise(Vector((t * 4.3 + seed * 3.1, side * 5.0, seed))) + 0.1 * math.sin(t * math.pi)
            if dist < lim:
                a, b = i * across + j, (i + 1) * across + j
                fs.append((a, b, b + 1, a + 1))
    if not fs:
        return None
    ob = raw(top, fs, 'snowcap', (x, y, z), angle=180)
    weld(ob)
    return catcher(apply(ob))


def gable_end(profile, span, at, axis='x', th=0.3, z=0.0, x=0.0, y=0.0, drop=0.06, name='gable'):
    """The wall under the roof at one end. `at` = position along the ridge axis."""
    half = span / 2
    inside = [(a, b - drop) for a, b in profile if abs(a) <= half + 1e-6 and b >= 0]
    outline = [(-half, -0.3)] + inside + [(half, -0.3)]
    ob = slab(outline, th, bevel=0.0, name=name)
    if axis == 'x':
        ob.rotation_euler = (0, 0, math.pi / 2)
        ob.location = (x + at, y, z)
    else:
        ob.location = (x, y + at, z)
    return apply(ob)


def barge(profile, length, axis='x', sag=0.0, x=0.0, y=0.0, z=0.0, w=0.24, th=0.1, out=0.04):
    """Trim boards along both end edges of a swept roof."""
    obs = []
    for sgn in (-1, 1):
        vs, fs = [], []
        n = len(profile)
        for a, zz in profile:
            for dz, dd in ((0.05, 0), (-w, 0), (-w, th), (0.05, th)):
                along = sgn * (length / 2 + out - dd)
                vs.append((along, a, zz + dz) if axis == 'x' else (a, along, zz + dz))
        for j in range(n - 1):
            for k in range(4):
                a0, a1 = j * 4 + k, j * 4 + (k + 1) % 4
                fs.append((a0, a1, a1 + 4, a0 + 4))
        fs.append((0, 1, 2, 3))
        fs.append(tuple((n - 1) * 4 + k for k in range(4)))
        obs.append(apply(raw(vs, fs, 'barge', (x, y, z), angle=50)))
    return join(obs, 'barge')


def hat(r, h, x=0.0, y=0.0, z=0.0, seg=10, e=1.7, over=0.35, tip=(0.0, 0.0), rings=6, droop=0.5, name='hat'):
    """A witch-hat roof for towers: concave cone with a kicked brim and a crooked tip. seg=4 makes a pyramid."""
    pr = [(r + over, -over * droop)]
    for i in range(rings + 1):
        k = i / rings
        pr.append((max(0.001, r * (1 - k) ** e), h * k))
    ob = lathe([(r + over - 0.12, -over * droop - 0.12)] + pr, seg, name=name, angle=50)
    if seg == 4:
        ob.rotation_euler = (0, 0, math.pi / 4)
        apply(ob)

    def f(co):
        k = max(0, co.z / h)
        co.x += tip[0] * k * k
        co.y += tip[1] * k * k
        return co
    warp(ob, f)
    ob.location = (x, y, z)
    return apply(ob)


def hatcap(r, h, x=0.0, y=0.0, z=0.0, seg=10, e=1.7, tip=(0.0, 0.0), frac=0.42, rings=6):
    """Snow catcher for a hat roof: its upper part."""
    pr = []
    for i in range(rings + 1):
        k = 1 - frac + frac * i / rings
        pr.append((max(0.001, r * (1 - k) ** e) + 0.03, h * k + 0.03))
    ob = lathe(pr, max(seg, 8), name='hatcap', angle=180)

    def f(co):
        k = max(0, co.z / h)
        co.x += tip[0] * k * k
        co.y += tip[1] * k * k
        return co
    warp(ob, f)
    ob.location = (x, y, z)
    return catcher(apply(ob))


def dome(r, x=0.0, y=0.0, z=0.0, sz=1.0, seg=16, rings=6, name='dome'):
    pr = [(r * math.cos(i / rings * math.pi / 2), r * sz * math.sin(i / rings * math.pi / 2)) for i in range(rings)] + [(0.001, r * sz)]
    return lathe(pr, seg, (x, y, z), name=name, angle=180)


# ------------------------------------------------------------------ openings

def _pane(w, h, color, color2=None, name='pane'):
    """A lit pane facing -Y, centred, UV 0..1. Brighter at the top."""
    hw, hh = w / 2, h / 2
    me = bpy.data.meshes.new(name)
    me.from_pydata([(-hw, 0, -hh), (hw, 0, -hh), (hw, 0, hh), (-hw, 0, hh)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name='UVMap')
    for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[i].uv = c
    ob = obj(me, name)
    paint(ob, M('window'), color)
    a = ob.data.color_attributes['Col']
    lo = mixc(color, color2 if color2 is not None else AMBER, 0.55)
    for i in (0, 1):
        a.data[i].color = (lo[0] * 0.8, lo[1] * 0.8, lo[2] * 0.8, 1)
    return ob


def _fan(pts, color, name='pane', mat_name='window'):
    """A flat lit shape facing -Y from an outline [(x, z)]; UV = bounding box 0..1."""
    xs, zs = [p[0] for p in pts], [p[1] for p in pts]
    me = bpy.data.meshes.new(name)
    me.from_pydata([(p[0], 0, p[1]) for p in pts], [], [tuple(range(len(pts)))])
    uv = me.uv_layers.new(name='UVMap')
    for i, p in enumerate(pts):
        uv.data[i].uv = ((p[0] - min(xs)) / max(1e-6, max(xs) - min(xs)), (p[1] - min(zs)) / max(1e-6, max(zs) - min(zs)))
    ob = obj(me, name)
    fix_normals(ob)
    if ob.data.polygons[0].normal.y > 0:
        ob.data.flip_normals()
    return paint(ob, M(mat_name), color)


def _arch(w, h, n=8):
    """Outline of a round-topped opening, centred on x, z from 0 to h."""
    r = w / 2
    pts = [(-r, 0), (r, 0)]
    for i in range(n + 1):
        a = i / n * math.pi
        pts.append((r * math.cos(a), h - r + r * math.sin(a)))
    return pts


def window(w, h, x, y, z, yaw=0.0, color=WARM, frame=TRIM, bars=(2, 2), arch=False, sill=True, shutters=None, depth=0.14, border=0.14, color2=None, lean=0.0):
    """
    A lit window. (x, y, z) = centre of the pane on the wall surface; yaw = which way the wall faces
    (0 front, 90 right side (+X), 180 back, -90 left). Adds frame, pane, glazing bars, sill, shutters.
    """
    out = []
    if arch:
        fr = slab([(a * (1 + 2 * border / w), b * (1 + border / h) - h / 2 - border / 2) for a, b in _arch(w, h + border)], depth, bevel=0.0)
        pane = _fan([(a, b - h / 2) for a, b in _arch(w, h)], color)
    else:
        fr = bx(w + border * 2, depth, h + border * 2, 0, 0, -h / 2 - border, bevel=0)
        pane = _pane(w, h, color, color2)
    pane.location.y = -depth / 2 - 0.012
    out += [P(fr, 'plain', frame), pane]
    bt = 0.07
    for i in range(1, bars[0]):
        out.append(P(bx(bt, 0.05, h, -w / 2 + w * i / bars[0], -depth / 2 - 0.03, -h / 2, bevel=0), 'plain', frame))
    for j in range(1, bars[1]):
        out.append(P(bx(w, 0.05, bt, 0, -depth / 2 - 0.03, -h / 2 + h * j / bars[1] - bt / 2, bevel=0), 'plain', frame))
    if sill:
        s = P(bx(w + border * 2 + 0.24, 0.34, 0.12, 0, -depth / 2 - 0.08, -h / 2 - border - 0.1, bevel=0), 'plain', frame)
        out.append(s)
        cur.catch.append(s)
    if shutters is not None:
        for sgn in (-1, 1):
            sh = bx(w * 0.46, 0.07, h + border, sgn * (w / 2 + border + w * 0.23), -depth / 2 + 0.02, -h / 2 - border / 2, bevel=0.02)
            sh.rotation_euler.z = sgn * -0.22
            out.append(P(sh, 'plain', shutters))
    if lean:
        for o in out:
            o.rotation_euler.y += math.radians(lean)
    place(out, x, y, z, yaw)
    return add(out)


def porthole(r, x, y, z, yaw=0.0, color=WARM, frame=TRIM, mat_frame='plain', seg=12, depth=0.14, cross=True):
    pts = [(r * math.cos(i / seg * math.tau), r * math.sin(i / seg * math.tau)) for i in range(seg)]
    pane = _fan(pts, color)
    pane.location.y = -depth / 2 - 0.012
    ring = torus(r + 0.06, 0.1, (0, -depth / 2, 0), (math.pi / 2, 0, 0), seg, 5)
    out = [pane, P(ring, mat_frame, frame, 1)]
    if cross:
        out.append(P(bx(0.07, 0.06, r * 2, 0, -depth / 2 - 0.03, -r, bevel=0), mat_frame, frame, 1))
        out.append(P(bx(r * 2, 0.06, 0.07, 0, -depth / 2 - 0.03, -0.035, bevel=0), mat_frame, frame, 1))
    place(out, x, y, z, yaw)
    return add(out)


def door(w, h, x, y, z, yaw=0.0, color=0x1f5a43, frame=TRIM, arch=True, double=False, glow=WARM, step=True, lamp=True, mat_door='plank', depth=0.2, hinge=False, lit=0.35):
    """
    An oversized door, bottom centre at (x, y, z) on the wall surface. Returns the leaf (or leaves)
    separately when hinge=True (not registered: make them moving parts), else everything is added.
    """
    out, leaves = [], []
    b = 0.2
    if arch:
        fr = slab([(a * (1 + 2 * b / w), bb * (1 + b / h)) for a, bb in _arch(w, h)], depth, bevel=0.0)
        leaf = slab(_arch(w, h), 0.14, bevel=0.03, seg=1)
    else:
        fr = bx(w + b * 2, depth, h + b, 0, 0, 0, bevel=0.03)
        leaf = bx(w, 0.14, h, 0, 0, 0, bevel=0.03)
    leaf.location.y = -depth / 2 - 0.03
    out.append(P(fr, 'plain', frame))
    apply(leaf)
    P(leaf, mat_door, color, 1.6)
    if double:
        seam = P(bx(0.07, 0.05, h * (0.8 if arch else 1), 0, -depth / 2 - 0.12, 0, bevel=0), 'plain', DARK)
        leaves.append(seam)
    leaves.append(leaf)
    # little lit window and a fat brass knob
    if glow is not None:
        r = min(w * 0.2, 0.34)
        pts = [(r * math.cos(i / 8 * math.tau), h * 0.68 + r * math.sin(i / 8 * math.tau)) for i in range(8)]
        gl = _fan(pts, glow)
        gl.location.y = -depth / 2 - 0.115
        leaves.append(gl)
    kn = P(ball(0.09, (w * 0.3, -depth / 2 - 0.14, h * 0.42), sub=1), 'plain', 0xffc83d)
    leaves.append(kn)
    if step:
        s = P(bx(w + 0.9, 0.9, 0.18, 0, -depth / 2 - 0.4, -0.02, bevel=0.05), 'stone', 0x8d93a0)
        out.append(s)
    if lamp:
        out.append(P(bx(0.12, 0.5, 0.08, 0, -depth / 2 - 0.2, h + b + 0.42, bevel=0), 'plain', 0x5b6477))
        out.append(P(ball(0.17, (0, -depth / 2 - 0.42, h + b + 0.3), sub=1), 'glow3', glow or WARM))
        v = Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Vector((0, -1.7, 0))
        pool(x + v.x, y + v.y, 2.6, glow or WARM, lit)
    place(out + leaves, x, y, z, yaw)
    add(out)
    if hinge:
        return leaves
    add(leaves)
    return leaves


# ------------------------------------------------------------------ lettering and signs

def letters(s, size, depth=0.08, color=GOLDL, mat_name='glow3', font=None, res=2, bevel=0.0, name='text'):
    """Fat 3D letters facing -Y, centred on the origin (x, z). The back faces are dropped."""
    ob = text(s, size, depth, bevel=bevel, font=font or FONT, res=res, name=name)
    apply(ob)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y > 0.9], context='FACES')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(ob.data)
    bm.free()
    xs = [v.co.x for v in ob.data.vertices]
    zs = [v.co.z for v in ob.data.vertices]
    cx, cz = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2
    ob.data.transform(Matrix.Translation((-cx, 0, -cz)))
    ob['w'] = max(xs) - min(xs)
    ob['h'] = max(zs) - min(zs)
    smooth(ob, 30)
    return P(ob, mat_name, color)


def sign(s, size, x, y, z, yaw=0.0, rx=0.0, color=GOLDL, mat_name='glow3', board=0x2b2d38, border=None, pad=0.22, depth=0.14, font=None, mat_board='plain', register=True, wonky=0.0, seed=0, res=2):
    """A board with fat letters on it, centre at (x, y, z). rx > 0 tips the top back (so it reads from above)."""
    t = letters(s, size, 0.1, color, mat_name, font, res)
    w, h = t['w'] + pad * 2, t['h'] + pad * 2
    t.location.y = -depth / 2 - 0.05
    out = [t]
    if board is not None:
        out.append(P(bx(w, depth, h, 0, 0, -h / 2, bevel=0.04), mat_board, board))
    if border is not None:
        for sgn in (-1, 1):
            out.append(P(bx(w + 0.16, depth + 0.06, 0.1, 0, 0, sgn * h / 2 - 0.05, bevel=0.02), 'plain', border))
            out.append(P(bx(0.1, depth + 0.06, h + 0.16, sgn * (w / 2), 0, -h / 2 - 0.08, bevel=0.02), 'plain', border))
    if wonky:
        for o in out:
            o.rotation_euler.y = wonky
    tilt(out, -rx)
    place(out, x, y, z, yaw)
    if register:
        add(out)
    return out


# ------------------------------------------------------------------ dressing

def lights(a, b, n, colors=XMAS, sag=0.5, r=0.13, cable=0x2b2d38, wire=True):
    """A string of fat bulbs between two points."""
    a, b = Vector(a), Vector(b)
    out = []
    pt = lambda k: a.lerp(b, k) + Vector((0, 0, -math.sin(k * math.pi) * sag))
    if wire:
        out.append(P(tube([pt(i / 6) for i in range(7)], 0.025, seg=3, steps=10, caps=False), 'plain', cable))
    by = {}
    for i in range(n):
        p = pt((i + 0.5) / n)
        by.setdefault(colors[i % len(colors)], []).append(ball(r, (p.x, p.y, p.z - r * 0.7), scale=(1, 1, 1.25), sub=1))
    for c, obs in by.items():
        out.append(P(join(obs, 'bulbs'), 'bulb', c))
    return add(out)


def icicle_row(a, b, n, length=(0.35, 0.9), r=0.07, seed=0):
    rng = random.Random(seed)
    a, b = Vector(a), Vector(b)
    parts = []
    for i in range(n):
        p = a.lerp(b, (i + rng.random() * 0.8) / n)
        L = rng.uniform(*length)
        k = r * (0.7 + L / length[1] * 0.6)
        parts.append(lathe([(0.0, -L), (k * 0.45, -L * 0.5), (k, 0.02)], 4, tuple(p)))
    return add(paint(join(parts, 'icicles'), M('ice'), 0xcfe6ff))


def chimney(w, h, x, y, z, lean=(0.12, 0.0), color=0xa85540, mat_name='brick', pots=1, smoke_size=0.6, seg=4, flare=0.25, cap=0x8d93a0, bend=0.1, seed=0, rise=6.0):
    """A fat crooked stack with a flared top. (x, y, z) = centre of its foot (sink it into the roof)."""
    rr = w / 2 * (1.414 if seg == 4 else 1)
    pr = [(rr * 1.08, 0), (rr * 1.0, h * 0.25), (rr * 0.9, h * 0.6), (rr * 0.88, h * 0.82), (rr * (0.88 + flare), h * 0.9), (rr * (0.9 + flare), h)]
    st = lathe(pr, seg, name='chimney', angle=50)
    if seg == 4:
        st.rotation_euler = (0, 0, math.pi / 4)
        apply(st)
    top = P(bx(w * (0.9 + flare) + 0.22, w * (0.9 + flare) + 0.22, 0.2, 0, 0, h - 0.02, bevel=0.05), 'stone', cap)
    out = [P(st, mat_name, color, 1.6), top]
    px = []
    for i in range(pots):
        ox = (i - (pots - 1) / 2) * w * 0.5
        pot = lathe([(w * 0.2, 0), (w * 0.17, 0.3), (w * 0.24, 0.42), (w * 0.2, 0.5), (w * 0.12, 0.5)], 7, (ox, 0, h + 0.15))
        out.append(P(pot, 'plain', 0xc46a3e))
        px.append(ox)

    def f(co):
        k = co.z / h
        co.x += lean[0] * h * k + bend * math.sin(k * math.pi) * (1 if seed % 2 == 0 else -1)
        co.y += lean[1] * h * k
        return co
    for o in out:
        warp(apply(o), f)
    place(out, x, y, z)
    cur.catch.append(top)
    add(out)
    tx, ty = x + lean[0] * h, y + lean[1] * h
    if smoke_size:
        smoke(tx, ty, z + h + 1.0, smoke_size, rise)
    return (tx, ty, z + h + 0.65)


def crate(s, x, y, z=0.0, yaw=0.0, color=0xb07a42, band=0x6a4526):
    out = [P(bx(s, s, s, 0, 0, 0, bevel=0.03), 'plank', color, 1.0)]
    for zz in (0.02, s - 0.14):
        out.append(P(bx(s + 0.06, s + 0.06, 0.12, 0, 0, zz, bevel=0), 'plain', band))
    place(out, x, y, z, yaw)
    cur.catch.append(out[0])
    return add(out)


def barrel(r, h, x, y, z=0.0, color=0x9a6a3c, hoop=0x5b6477):
    b = lathe([(r * 0.8, 0), (r, h * 0.3), (r, h * 0.7), (r * 0.8, h), (0.001, h)], 9, (x, y, z), angle=50)
    hs = [P(cy(r * 0.98, 0.07, x, y, z + h * k, seg=9), 'plain', hoop) for k in (0.22, 0.72)]
    cur.catch.append(b)
    return add([P(b, 'plank', color, 1.0)] + hs)


def gift(w, h, d, x, y, z=0.0, yaw=0.0, color=0xd81e3a, ribbon=0xf2c84a, bow=True):
    out = [P(bx(w, d, h, 0, 0, 0, bevel=min(w, d, h) * 0.12, seg=1), 'plain', color)]
    out.append(P(bx(w * 0.2, d + 0.03, h + 0.03, 0, 0, -0.01, bevel=0), 'plain', ribbon))
    out.append(P(bx(w + 0.03, d * 0.2, h + 0.03, 0, 0, -0.01, bevel=0), 'plain', ribbon))
    if bow:
        for sgn in (-1, 1):
            out.append(P(ball(min(w, d) * 0.2, (sgn * w * 0.14, 0, h + 0.05), scale=(1.2, 0.7, 0.7), sub=1), 'plain', ribbon))
    place(out, x, y, z, yaw)
    return add(out)


def sack(r, x, y, z=0.0, color=0xd8bf8e, tie=0xc2182b, seed=0):
    b = lathe([(r * 0.7, 0), (r, r * 0.5), (r * 0.95, r * 1.1), (r * 0.45, r * 1.7), (r * 0.5, r * 1.95), (0.001, r * 1.9)], 8, angle=180)
    rough_up(b, r * 0.08, 2.0, seed, 2)
    t = P(cy(r * 0.48, 0.08, 0, 0, r * 1.68, seg=8), 'plain', tie)
    place([b, t], x, y, z)
    return add([P(b, 'plain', color), t])


def lantern(x, y, z, color=WARM, r=0.2, k=0.3, post=0.0, post_color=0x5b6477):
    """A fat glowing lantern; with post > 0 it stands on a pole of that height."""
    out = []
    if post:
        out.append(P(cy(0.07, post, x, y, z, r2=0.05, seg=6), 'plain', post_color))
        z += post
    out.append(P(ball(r, (x, y, z + r), scale=(1, 1, 1.2), sub=1), 'glow3', color))
    out.append(P(cyl(r * 1.25, 0.1, (x, y, z + r * 2.3), r2=r * 0.3, seg=6, bevel=0), 'plain', post_color))
    if k:
        pool(x, y, 3.0, color, k)
    return add(out)


def fence(pts, h=1.1, color=0xa8763f, post=0.2):
    out = []
    for i, (x, y) in enumerate(pts):
        p = bx(post, post, h + 0.15, x, y, 0, bevel=0.02)
        out.append(p)
        if i < len(pts) - 1:
            x1, y1 = pts[i + 1]
            for zz in (h * 0.45, h * 0.85):
                out.append(rod((x, y, zz), (x1, y1, zz), 0.06, 4))
    return add(P(join(out, 'fence'), 'plain', color), catch=True)


def ladder(x, y, z0, z1, yaw=0.0, lean=0.14, color=0x8a5a38, w=0.6):
    h = z1 - z0
    out = [bx(0.08, 0.08, h + 0.4, sgn * w / 2, 0, 0, bevel=0) for sgn in (-1, 1)]
    out += [bx(w, 0.06, 0.06, 0, 0, 0.3 + k * 0.42, bevel=0) for k in range(int(h / 0.42))]
    ob = join(out, 'ladder')
    ob.rotation_euler.x = lean
    place([ob], x, y, z0, yaw)
    return add(P(ob, 'plank', color, 1.0))


def gear(R, teeth=12, th=0.3, tooth=None, hole=0.55, spokes=4, color=0xc9963a, mat_name='metal', hub=0x8a5a2a):
    """A fat toy gear in the XZ plane (axle along Y), centred on the origin. Returns one object."""
    tooth = tooth or R * 0.2
    n = teeth * 4
    prof = []
    for i in range(n):
        a = (i + 0.5) / n * math.tau
        r = R if (i % 4) in (1, 2) else R - tooth
        prof.append((r, a))
    ri = R * hole
    vs, fs = [], []
    for r, a in prof:
        c, s = math.cos(a), math.sin(a)
        vs += [(r * c, -th / 2, r * s), (r * c, th / 2, r * s), (ri * c, -th / 2, ri * s), (ri * c, th / 2, ri * s)]
    for i in range(n):
        a, b = i * 4, ((i + 1) % n) * 4
        fs += [(a, b, b + 1, a + 1), (a, a + 2, b + 2, b), (a + 1, b + 1, b + 3, a + 3), (a + 2, a + 3, b + 3, b + 2)]
    ring_ = raw(vs, fs, 'gear', angle=40)
    parts = [P(ring_, mat_name, color, 1)]
    for i in range(spokes):
        sp = bx(R * hole * 2.05, th * 0.6, R * 0.2, 0, 0, -R * 0.1, bevel=0)
        sp.rotation_euler.y = i / spokes * math.pi
        parts.append(P(apply(sp), mat_name, color, 1))
    parts.append(P(cyl(R * 0.2, th * 1.5, rot=(math.pi / 2, 0, 0), seg=8, bevel=0), mat_name, hub, 1))
    return join(parts, 'gear')


# ------------------------------------------------------------------ assembling

def soften(ob):
    """One colour per vertex (the mean of its corners): occlusion stays, the file shrinks by half."""
    me = ob.data
    a = me.color_attributes.get('Col')
    if a is None or not len(me.loops):
        return ob
    n = len(me.loops)
    col = np.empty(n * 4, np.float32)
    a.data.foreach_get('color', col)
    col = col.reshape(n, 4)
    vi = np.empty(n, np.int32)
    me.loops.foreach_get('vertex_index', vi)
    mi = np.zeros(len(me.polygons), np.int32)
    me.polygons.foreach_get('material_index', mi)
    ls = np.empty(len(me.polygons), np.int32)
    lt = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_start', ls)
    me.polygons.foreach_get('loop_total', lt)
    lm = np.repeat(mi, lt)
    key = vi.astype(np.int64) * 64 + lm
    _, inv = np.unique(key, return_inverse=True)
    cnt = np.bincount(inv).astype(np.float32)
    out = np.empty_like(col)
    for c in range(4):
        out[:, c] = (np.bincount(inv, weights=col[:, c]) / cnt)[inv]
    a.data.foreach_set('color', out.ravel())
    return ob


def bake(obs, distance=2.0, strength=0.8, samples=24):
    """Occlusion into the paint of every non-glowing object, then soften."""
    lit = [o for o in obs if o is not None and not is_glow(o)]
    if lit:
        ao(lit, distance=distance, samples=samples, strength=strength)
        for o in lit:
            soften(o)
    return obs


def finish(name, door=(0, -8, 0), size=None, snow_tris=1200, snow_thick=0.3, snow_voxel=0.16, snow_slope=0.3, ao_dist=2.2, extra_snow=(), seed=0, snow_clear=1.0, lump=0.05):
    """
    Close the current build: snow, occlusion, one static object called `name` with the moving parts
    as children. door = where a visitor stands, in front of the entrance. extra_snow = mounds and
    drifts (not shaded: snow lying on snow has no contact shadow). Returns the root.
    """
    b = cur
    blanket = None
    if b.catch and snow_tris:
        blanket = snow(b.catch, thick=snow_thick, voxel=snow_voxel, slope=snow_slope, relax=6, tris=snow_tris, lump=lump, seed=seed, clear=snow_clear)
    for o in b.temp:
        bpy.data.objects.remove(o)
    parts = [o for o in b.parts if o is not None]
    glow = [o for o in parts if is_glow(o)]
    solid = [o for o in parts if not is_glow(o)]
    body = join(solid, 'body')
    bake([body, blanket, *b.moving], distance=ao_dist)
    root = join([o for o in [body, blanket, *extra_snow, *glow] if o is not None], name)
    weld(root, 1e-5)
    lo = Vector((1e9,) * 3)
    hi = -lo
    for o in [root, *b.moving]:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    root['door'] = [float(v) for v in door]
    root['size'] = [float(v) for v in (size or (hi.x - lo.x, hi.y - lo.y, hi.z))]
    root['box'] = [lo.x, lo.y, hi.x, hi.y]
    if b.pools:
        root['pools'] = [float(v) for v in b.pools]
    if b.smoke:
        root['smoke'] = [float(v) for v in b.smoke]
    for m in b.moving:
        mw = m.matrix_world.copy()
        m.parent = root
        m.matrix_parent_inverse = Matrix.Identity(4)
        m.matrix_world = mw
    tris = tri_count(root) + sum(tri_count(m) for m in b.moving)
    draws = len(root.data.materials) + sum(max(1, len(m.data.materials)) for m in b.moving)
    print(f'NOTE {name}: {tris} tris, {draws} draws ({len(root.data.materials)} static + {len(b.moving)} moving), box {hi.x - lo.x:.1f} x {hi.y - lo.y:.1f} x {hi.z:.1f}')
    if max(abs(lo.x), abs(hi.x), abs(lo.y), abs(hi.y)) > 8.01:
        print(f'NOTE {name}: OUTSIDE THE 16 m PLOT x {lo.x:.2f}..{hi.x:.2f} y {lo.y:.2f}..{hi.y:.2f}')
    return root


def row(roots, gap=18.0):
    """Line the roots up for a preview sheet; returns a function that puts them back on the origin."""
    for i, r in enumerate(roots):
        r.location.x = (i - (len(roots) - 1) / 2) * gap

    def home():
        for r in roots:
            r.location = (0, 0, 0)
    return home


# ------------------------------------------------------------------ skinned props

def skin(ob, weights):
    """Vertex groups only (join the parts afterwards, then attach()). weights: bone name or fn(co) -> {bone: w}."""
    apply(ob)
    for v in ob.data.vertices:
        w = {weights: 1.0} if isinstance(weights, str) else weights(v.co)
        tot = sum(w.values()) or 1
        for n, k in w.items():
            if k <= 1e-4:
                continue
            g = ob.vertex_groups.get(n) or ob.vertex_groups.new(name=n)
            g.add([v.index], k / tot, 'REPLACE')
    return ob


def attach(ob, rig):
    ob.parent = rig
    m = ob.modifiers.new('rig', 'ARMATURE')
    m.object = rig
    return ob


# ------------------------------------------------------------------ whole pieces of building

def hall(w, d, h, rise, x=0.0, y=0.0, z=0.0, axis='x', wall='brick', wall_color=0xd96a52, roof_color=0x2aa6a0, gable_mat='plank', gable_color=0xe8c088,
         over=0.6, sag=0.08, th=0.26, e=1.3, trim=TRIM, seed=0, snow_frac=0.46, style='gable', wob=0.04, taper=0.0, foot=0xc8ced8, uv=2.0, ends=(True, True), profile=None, roof_mat='shingle'):
    """
    Wonky walls under a sagging roof with thick eaves, gable ends, trim boards and a snow catcher.
    axis = which way the ridge runs. Returns {'ridge': z of the ridge at mid-span, 'eave': z, ...}.
    """
    add(P(walls(w, d, h, x, y, z, taper=taper, wob=wob, seed=seed), wall, wall_color, uv))
    if foot is not None:
        add(P(bx(w + 0.24, d + 0.24, 0.45, x, y, z - 0.05, bevel=0.06), 'stone', foot))
    span, length = (d, w) if axis == 'x' else (w, d)
    span *= 1 + taper
    prof = profile or (gambrel(span, rise, over) if style == 'gambrel' else shed(span, rise, over) if style == 'shed' else gable(span, rise, over, e))
    L = length * (1 + taper) + over * 1.5
    roof = sweep(prof, L, axis, sag, th, x=x, y=y, z=z + h, hump=0.06, seed=seed)
    add(P(roof, roof_mat, roof_color, uv))
    snowcap(prof, L, axis, sag, snow_frac, x, y, z + h, seed)
    if style != 'shed':
        for i, sgn in enumerate((-1, 1)):
            if ends[i]:
                g = gable_end(prof, span, sgn * (length * (1 + taper) / 2 - 0.16), axis, 0.3, z + h, x, y)
                add(P(g, gable_mat, gable_color, uv))
        add(P(barge(prof, L, axis, sag, x, y, z + h), 'plain', trim))
    return {'ridge': z + h + rise * (1 - sag), 'eave': z + h, 'x': x, 'y': y, 'w': w, 'd': d, 'h': h, 'rise': rise, 'over': over}


def tower(r, h, x, y, z=0.0, hat_h=2.6, wall='brick', wall_color=0xd96a52, roof_color=0x2aa6a0, seg=10, tip=(0.3, -0.2), over=0.45, uv=2.0, band=TRIM, r2=None, e=1.7):
    """A round tower under a crooked witch hat. Returns the z of the hat's brim."""
    add(P(drum(r, h, x, y, z, r2=r2 if r2 is not None else r * 1.06, seg=seg, bulge=-r * 0.03), wall, wall_color, uv))
    top = r2 if r2 is not None else r * 1.06
    if band is not None:
        add(P(cy(top + 0.1, 0.22, x, y, z + h - 0.2, seg=seg), 'plain', band))
    add(P(hat(top, hat_h, x, y, z + h, seg=seg, tip=tip, over=over, e=e), 'shingle', roof_color, uv))
    hatcap(top, hat_h, x, y, z + h, seg=seg, tip=tip, e=e)
    return z + h


def parcel(s=0.5, color=0xffffff, ribbon=0xffe9a0):
    """One small wrapped box (one material), for belts and tubes: tint its copies with `tints`."""
    out = [P(bx(s, s, s * 0.8, 0, 0, 0, bevel=s * 0.1, seg=1), 'plain', color)]
    out.append(P(bx(s * 0.2, s + 0.02, s * 0.8 + 0.02, 0, 0, 0, bevel=0), 'plain', ribbon))
    out.append(P(bx(s + 0.02, s * 0.2, s * 0.8 + 0.02, 0, 0, 0, bevel=0), 'plain', ribbon))
    for sgn in (-1, 1):
        out.append(P(ball(s * 0.16, (sgn * s * 0.14, 0, s * 0.86), scale=(1.2, 0.7, 0.7), sub=1), 'plain', ribbon))
    return join(out, 'parcel')


GIFT_TINTS = (0xd81e3a, 0x1f8a55, 0x2b55b8, 0xf4f1ea, 0xff3d81, 0x3dc8e0, 0x7b45b8, 0xff8a2a)


def spinner(ob, at, rx=0.0, speed=1.0, name='gear', phase=0.0, rz=0.0):
    """Place a part built in the XZ plane (axle along Y) at `at`, tipped back by rx degrees, and make it spin on its axle."""
    tilt([ob], rx=-rx)
    place([ob], *at, yaw=rz)
    a, b = math.radians(-rx), math.radians(rz)
    axis = (-math.sin(b) * math.cos(a), math.cos(b) * math.cos(a), math.sin(a))
    m = moving(ob, at, 'spin', axis=axis, speed=speed, phase=phase)
    m.name = name
    return m


def conveyor(a, b, w=0.9, n=5, period=7.0, name='belt', color=0xd6243c, legs=True, size=0.55, belt=0x3a3f52):
    """A belt on trestles from a to b with parcels riding it."""
    a, b = Vector(a), Vector(b)
    d = b - a
    flat = Vector((d.x, d.y, 0))
    side = Vector((-flat.y, flat.x, 0)).normalized() * (w / 2)
    up = Vector((0, 0, 1))
    vs = [a - side, a + side, b + side, b - side]
    belt_ob = raw([tuple(v) for v in vs] + [tuple(v - up * 0.14) for v in vs], [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (2, 6, 7, 3), (0, 3, 7, 4), (1, 5, 6, 2)], 'belt', angle=30)
    add(P(belt_ob, 'plain', belt))
    for sgn in (-1, 1):
        add(P(rod(a + side * sgn * 1.12 + up * 0.08, b + side * sgn * 1.12 + up * 0.08, 0.09, 5), 'plain', color))
    for p in (a, b):
        add(P(rod(p - side * 1.15 - up * 0.07, p + side * 1.15 - up * 0.07, 0.13, 7), 'plain', 0xc9d0da))
    if legs:
        for k in (0.3, 0.75) if d.length > 4 else (0.6,):
            p = a + d * k
            if p.z > 0.8:
                for sgn in (-1, 1):
                    add(P(rod(p + side * sgn - up * 0.1, (p.x + side.x * sgn * 1.5, p.y + side.y * sgn * 1.5, 0), 0.07, 4), 'plank', 0xb07a42, 1))
    pc = parcel(size)
    place([pc], a.x, a.y, a.z + 0.02, yaw=math.degrees(math.atan2(d.y, d.x)))
    m = moving(pc, a + up * 0.02, 'slide', to=tuple(d), period=period, count=n, pop=0.1, tints=[float(t) for t in GIFT_TINTS])
    m.name = name
    return m


def yard_snow(pts, seed=0):
    """Mounds of snow: [(x, y, r, h)]."""
    return [mound(r, h, x, y, -0.02, 1, 1, seed + i, 8) for i, (x, y, r, h) in enumerate(pts)]


class group:
    """
    Build a piece around the origin, then put it somewhere:
        with group() as g:
            ...parts...
        g.place(x, y, z, yaw=20, rx=3)
    Moves everything registered inside: parts, snow catchers, moving parts, pools, smoke.
    """

    def __enter__(self):
        self.n = (len(cur.parts), len(cur.catch), len(cur.moving), len(cur.pools), len(cur.smoke))
        return self

    def __exit__(self, *a):
        return False

    def place(self, x=0.0, y=0.0, z=0.0, yaw=0.0, scale=1.0, rx=0.0, ry=0.0):
        n = self.n
        M_ = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(ry), 4, 'Y') @ Matrix.Rotation(math.radians(rx), 4, 'X') @ Matrix.Scale(scale, 4)
        seen = set()
        for o in cur.parts[n[0]:] + cur.catch[n[1]:]:
            if o is None or id(o) in seen:
                continue
            seen.add(id(o))
            apply(o)
            o.data.transform(M_)
        R = M_.to_3x3()
        for o in cur.moving[n[2]:]:
            o.data.transform(R.to_4x4())
            o.location = M_ @ o.location
            for k in ('axis', 'to'):
                if k in o.keys():
                    o[k] = [float(v) for v in (R @ Vector(o[k]))]
        P_ = cur.pools
        for i in range(n[3], len(P_), 5):
            v = M_ @ Vector((P_[i], P_[i + 1], 0))
            P_[i], P_[i + 1], P_[i + 2] = v.x, v.y, P_[i + 2] * scale
        S_ = cur.smoke
        for i in range(n[4], len(S_), 5):
            v = M_ @ Vector((S_[i], S_[i + 1], S_[i + 2]))
            S_[i], S_[i + 1], S_[i + 2] = v.x, v.y, v.z
        return self


def arc_roof(span, rise, over=0.35, n=6, droop=0.5):
    """Barrel roof section (caravans, sheds, hangars)."""
    half = span / 2
    pts = [(-half - over, -over * droop)]
    for i in range(-n, n + 1):
        a = i / n * math.pi / 2
        pts.append((half * math.sin(a), rise * math.cos(a)))
    pts.append((half + over, -over * droop))
    return pts


def stovepipe(x, y, z, h=1.6, r=0.16, color=0x7c8799, lean=(0.15, 0.0), smoke_size=0.4, rise=4.0):
    top = (x + lean[0], y + lean[1], z + h)
    add(P(tube([(x, y, z), (x, y, z + h * 0.5), top], r, seg=6, steps=5), 'plain', color))
    cap = cyl(r * 1.9, r * 1.1, (top[0], top[1], top[2] + r * 1.3), r2=r * 0.4, seg=6, bevel=0)
    add(P(cap, 'plain', color), catch=True)
    add(P(cy(r * 0.5, r * 1.2, top[0], top[1], top[2], seg=4), 'plain', color))
    if smoke_size:
        smoke(top[0], top[1], top[2] + 0.7, smoke_size, rise)
    return top


def washing(a, b, n=6, sag=0.5, seed=0, name='washing', amp=0.22, speed=2.2):
    """A line of washing between two points that flaps in the wind (one moving part)."""
    rng = random.Random(seed)
    a, b = Vector(a), Vector(b)
    d = b - a
    pt = lambda k: a.lerp(b, k) + Vector((0, 0, -math.sin(k * math.pi) * sag))
    flat = Vector((d.x, d.y, 0)).normalized()
    out = [P(tube([pt(i / 6) for i in range(7)], 0.022, seg=3, steps=8, caps=False), 'plain', 0xe8e0d0)]
    cols = (0xd6243c, 0xf4f1ea, 0x35b070, 0xffc83d, 0x3a8ee0, 0xff8a2a, 0xf4f1ea, 0xff5fa2)
    for i in range(n):
        p = pt((i + 0.6) / (n + 0.2))
        kind = rng.choice(('sock', 'shirt', 'johns', 'sock', 'hat'))
        c = cols[(i + seed) % len(cols)]
        if kind == 'sock':
            sh = [(-0.1, 0), (0.1, 0), (0.1, -0.42), (0.3, -0.46), (0.3, -0.62), (-0.1, -0.62)]
        elif kind == 'shirt':
            sh = [(-0.28, 0), (0.28, 0), (0.56, -0.2), (0.46, -0.38), (0.28, -0.26), (0.28, -0.74), (-0.28, -0.74), (-0.28, -0.26), (-0.46, -0.38), (-0.56, -0.2)]
        elif kind == 'johns':
            sh = [(-0.26, 0), (0.26, 0), (0.28, -0.95), (0.06, -0.95), (0.0, -0.4), (-0.06, -0.95), (-0.28, -0.95)]
        else:
            sh = [(-0.24, -0.5), (0.0, 0.0), (0.1, 0.0), (0.24, -0.5)]
        me = bpy.data.meshes.new('cloth')
        me.from_pydata([(flat.x * u, flat.y * u, v) for u, v in sh], [], [tuple(range(len(sh)))])
        ob = obj(me, 'cloth')
        ob.location = p
        apply(ob)
        mod(ob, 'SOLIDIFY', thickness=0.03, offset=0)
        out.append(P(ob, 'plain', c))
    m = moving(out, tuple(a), 'swing', axis=tuple(d.normalized()), amp=amp, speed=speed, phase=seed * 1.3)
    m.name = name
    return m


def flag(x, y, z, h=1.8, w=1.1, color=0xd6243c, name='flag', pole=0xe8e0d0, yaw=0.0):
    """A pennant on a pole; the cloth swings about the pole."""
    add(P(cy(0.045, h, x, y, z, seg=5), 'plain', pole))
    add(P(ball(0.09, (x, y, z + h + 0.05), sub=1), 'plain', 0xffc83d))
    me = bpy.data.meshes.new('flag')
    me.from_pydata([(0, 0, h), (0, 0, h - 0.6), (w, 0, h - 0.3)], [], [(0, 1, 2)])
    ob = obj(me, 'flag')
    mod(ob, 'SOLIDIFY', thickness=0.03, offset=0)
    place([ob], x, y, z, yaw)
    P(ob, 'plain', color)
    m = moving(ob, (x, y, z), 'swing', axis=(0, 0, 1), amp=0.35, speed=2.6, phase=x)
    m.name = name
    return m


def facet(ob):
    """Give every face its own vertices, so painted stripes stay crisp through bake() and soften()."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.split_edges(bm, edges=bm.edges[:])
    bm.to_mesh(ob.data)
    bm.free()
    return ob
