"""
City kit helpers: Trenchtown prefabs for instancing.

A prefab is built twice from the same recipe, once near (about 3k triangles) and once far
(`<name>_lod`, about 350). `Build` is the recipe book: walls, roofs, windows, chimneys, strings of
bulbs, garden things. Everything is laid out in Blender space: X right, front toward -Y, Z up.

Materials (see src/models/materials.ts and src/assets/city/materials.ts):
  tiles            brick plank shingle plaster stone metal bark plain snow ...
  window           lit glass (vertex colour = light colour)      \
  bulb             fat twinkling bulbs                            >  the "lights" of a prefab: the
  glow1/3/8        signs, embers, lamps                           |  game multiplies them per instance
  spill            additive light pools on snow and walls        /
  window_off       glass that stays dark
  paint            vehicle paint, tinted per instance
"""
import contextlib
import json

import kit as _kit
from kit import *

_kit.SHOTS = os.path.join(ROOT, 'shots', 'city', 'art')
DATA = os.path.join(ROOT, 'src', 'assets', 'city', 'data')

TEXTURED = ('brick', 'plank', 'shingle', 'plaster', 'stone', 'metal', 'bark', 'ice', 'knit', 'felt', 'leather')
# mean albedo of each tile texture (linear): paint is divided by it, so `c` is the colour you see
TEX_MEAN = {'brick': 0.62, 'plank': 0.48, 'shingle': 0.67, 'plaster': 0.84, 'stone': 0.54, 'metal': 0.82, 'bark': 0.44, 'ice': 0.74, 'knit': 0.65, 'felt': 0.78, 'leather': 0.8}
EMISSIVE = {'window': 2.4, 'bulb': 6.0, 'glow1': 1.5, 'glow3': 3.0, 'glow8': 8.0, 'spill': 1.0}

# festive palettes for bulbs
PAL = {
    'multi': (0xff3344, 0x35e07a, 0xffc233, 0x3df2ff, 0xff3d81),
    'warm': (0xffd08a, 0xffc070),
    'icy': (0xbfe8ff, 0x3df2ff),
    'candy': (0xff3344, 0xfff2e0),
    'trench': (0x35e07a, 0xff4d5a),
    'gold': (0xffc233, 0xffe9a8),
    'neon': (0xff3d81, 0x3df2ff),
    'green': (0x35e07a, 0x9dffb0),
}
WARM = (0xffb04e, 0xffc068, 0xffa23e, 0xffd088, 0xffb860, 0xff9a3c)
TV = (0x6fb4ff, 0x8f9cff, 0x58d6ff)


def M(key):
    """Material by short name."""
    if key in _kit._TILE_LOOK:
        return tile(key)
    if key in EMISSIVE:
        name = 'C_spill' if key == 'spill' else 'T_' + key
        if name in _kit._mats:
            return _kit._mats[name]
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        a = nt.nodes.new('ShaderNodeVertexColor')
        a.layer_name = 'Col'
        p.inputs['Base Color'].default_value = (0, 0, 0, 1)
        nt.links.new(a.outputs['Color'], p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = EMISSIVE[key] * (0.6 if key == 'spill' else 1)
        if key == 'spill':
            p.inputs['Alpha'].default_value = 0.35
            m.surface_render_method = 'BLENDED'
        m['color'] = 0xffffff
        _kit._mats[name] = m
        return m
    if key == 'window_off':
        return mat('T_window_off', 0x0d1424, 0.18, 0.2, vcol=False)
    if key == 'gold':
        return mat('T_gold', 0xf2b441, 0.24, 1.0)
    if key == 'paint':
        return mat('C_paint', 0xffffff, 0.35, 0.0, coat=0.6)
    if key == 'ad':
        return mat('C_ad', 0xffffff, 0.6, vcol=False)
    raise KeyError(key)


def rawk(verts, faces, name='part', angle=40):
    """Mesh with the winding as given (counter-clockwise seen from outside)."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.update()
    return smooth(obj(me, name), angle)


def vcols(ob, cols):
    """Per-vertex linear colours (list of rgb) into "Col"."""
    me = ob.data
    a = _kit._col(me)
    arr = np.ones((len(me.loops), 4), np.float32)
    idx = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', idx)
    arr[:, :3] = np.array(cols, np.float32)[idx]
    a.data.foreach_set('color', arr.ravel())
    return ob


def scale_c(c, k):
    c = lin(c) if isinstance(c, int) else c
    return (c[0] * k, c[1] * k, c[2] * k)


def blanket(obs, extras=(), thick=0.2, voxel=0.1, slope=0.5, relax=5, tris=900, lump=0.03, seed=0, clear=1.0, color=0xeef4fc, name='snow'):
    """
    kit.snow() with extra lumps: `extras` are closed meshes (drifts against walls, heaps, lips over
    eaves) fused into the blanket. Undersides and anything below the ground are thrown away.
    """
    obs = [o for o in obs if o is not None]
    src = join([copy(o) for o in obs], 'snowsrc') if obs else None
    if src is not None:
        densify(src, max(voxel * 5, thick * 3))
        bm = bmesh.new()
        bm.from_mesh(src.data)
        from mathutils.bvhtree import BVHTree
        tree = BVHTree.FromBMesh(bm)
        keep = set()
        for f in bm.faces:
            if f.normal.z < slope or f.calc_area() < 1e-5:
                continue
            hit = tree.ray_cast(f.calc_center_median() + Vector((0, 0, 0.02)), Vector((0, 0, 1)), clear)
            if hit[0] is None:
                keep.add(f)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in keep], context='FACES')
        if bm.faces:
            top = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
            bmesh.ops.translate(bm, vec=(0, 0, thick), verts=[v for v in top['geom'] if isinstance(v, bmesh.types.BMVert)])
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(src.data)
        bm.free()
        src.data.materials.clear()
    parts = ([src] if src is not None and len(src.data.polygons) else []) + [e for e in extras if e is not None]
    if src is not None and not len(src.data.polygons):
        bpy.data.objects.remove(src)
    if not parts:
        return None
    for p in parts:
        p.data.materials.clear()
    ob = join(parts, 'snowsrc')
    ob = mod(ob, 'REMESH', mode='VOXEL', voxel_size=voxel, use_smooth_shade=True)
    ob = mod(ob, 'SMOOTH', iterations=relax, factor=0.6)
    if lump:
        rough_up(ob, lump, 1.6, seed)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.normal_update()
    dead = [f for f in bm.faces if f.normal.z < -0.45 or all(v.co.z < 0.01 for v in f.verts)]
    bmesh.ops.delete(bm, geom=dead, context='FACES')
    bm.to_mesh(ob.data)
    bm.free()
    if tris:
        ob = decimate(ob, tris)
    ob.name = ob.data.name = name
    paint(ob, tile('snow'), color)
    return smooth(ob, 180)


class Build:
    """One prefab, near or far. All coordinates are Blender space inside the current `at()` frame."""

    def __init__(self, name, lod=False, seed=1, mats=('brick', 'stone')):
        # textured surfaces this prefab may use (each one is a draw call); the rest become paint
        self.mats = mats
        self.name = name + ('_lod' if lod else '')
        self.base = name
        self.lod = lod
        self.seed = seed
        self.rng = random.Random(seed)
        self.stack = [Matrix.Identity(4)]
        self.body = []
        self.solids = []
        self.lit = []
        self.extras = []
        self.chimneys = []
        self.bulbs = []       # (world pos, linear colour, size)
        self.strips = []      # lod: (a, b, colours, out)
        self.moving = []      # separate nodes (wheel of a ferris wheel, ...)
        self.later = []       # recipes of those nodes, run when the still parts are finished
        self.lean = False     # a moving part: snow is paint, because each material is a draw at every distance
        self.vents = []       # places that steam or smoke: [x, y, z (game space), size, rate, warm]
        self.foot = None
        self.info = {}
        self.n = 0

    # ---------------------------------------------------------------- frames

    @contextlib.contextmanager
    def at(self, x=0.0, y=0.0, z=0.0, rz=0.0):
        """Local frame. rz in degrees."""
        m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(rz), 4, 'Z')
        self.stack.append(self.stack[-1] @ m)
        try:
            yield self
        finally:
            self.stack.pop()

    def wall(self, x, y, z, face):
        """Frame on a wall: X along it, -Y out of it. face: 'f' 'b' 'l' 'r' or degrees."""
        rz = {'f': 0, 'r': 90, 'b': 180, 'l': -90}.get(face, face)
        return self.at(x, y, z, rz)

    def world(self, p):
        return self.stack[-1] @ Vector(p)

    def _bake(self, ob):
        m = self.stack[-1] @ ob.matrix_basis
        ob.data.transform(m)
        if m.determinant() < 0:
            ob.data.flip_normals()
        ob.matrix_basis = Matrix.Identity(4)
        ob.data.update()
        return ob

    def reg(self, ob, m='plain', c=0xffffff, snow=True, uv=2.0, dens=None, top=None, bottom=None, jitter=0.0, painted=False, slope_uv=False):
        """Bake the frame into the mesh, paint it and file it."""
        self._bake(ob)
        self.n += 1
        if m == 'shingle' and 'shingle' not in self.mats:
            m = 'stone'
        if self.lean and m == 'snow' and not painted:
            m = 'plain'
        if m in TEXTURED and (self.lod or m not in self.mats):
            m = 'plain'
        if m in ('glow1', 'glow8', 'window_off'):
            # fewer draw calls: one glow strength, and dark glass is a window with the light off
            k = {'glow1': 0.5, 'glow8': 1.0, 'window_off': 0.0}[m]
            m = 'window' if m == 'window_off' else 'glow3'
            if painted:
                a = ob.data.color_attributes['Col']
                arr = np.empty(len(a.data) * 4, np.float32)
                a.data.foreach_get('color', arr)
                arr = arr.reshape(-1, 4)
                arr[:, :3] *= k
                a.data.foreach_set('color', arr.ravel())
                ob.data.materials.clear()
                ob.data.materials.append(M(m))
            else:
                c = scale_c(c, k)
        ob.name = f'{m}{self.n}'
        if not painted:
            if m in TEXTURED:
                c = tuple(min(1.0, v / TEX_MEAN[m]) for v in (lin(c) if isinstance(c, int) else c))
                top = top and tuple(min(1.0, v / TEX_MEAN[m]) for v in lin(top))
                bottom = bottom and tuple(min(1.0, v / TEX_MEAN[m]) for v in lin(bottom))
            paint(ob, M(m), c, jitter=jitter, seed=self.n, top=top, bottom=bottom)
        if m in TEXTURED:
            (uv_slope if slope_uv else uv_box)(ob, uv)
        if dens and not self.lod:
            densify(ob, dens)
        if m in EMISSIVE:
            self.lit.append(ob)
        else:
            self.body.append(ob)
            if snow:
                self.solids.append(ob)
        return ob

    # ---------------------------------------------------------------- primitives

    def box(self, w, d, h, x=0.0, y=0.0, z=0.0, m='plain', c=0xffffff, bevel=0.05, rz=0.0, detail=False, rot=None, **kw):
        """Box standing on z. detail=True: near version only."""
        if self.lod and detail:
            return None
        ob = box(w, d, h, (x, y, z + h / 2), rot if rot else (0, 0, math.radians(rz)), bevel=0 if self.lod else bevel, seg=1)
        return self.reg(ob, m, c, **kw)

    def cyl(self, r, h, x=0.0, y=0.0, z=0.0, m='plain', c=0xffffff, r2=None, seg=10, bevel=0.0, detail=False, rot=(0, 0, 0), **kw):
        if self.lod and detail:
            return None
        ob = cyl(r, h, (x, y, z + h / 2), rot, r2=r2, seg=max(5, seg // 2) if self.lod else seg, bevel=0 if self.lod else bevel)
        return self.reg(ob, m, c, **kw)

    def ball(self, r, x=0.0, y=0.0, z=0.0, m='plain', c=0xffffff, scale=(1, 1, 1), sub=2, detail=False, **kw):
        if self.lod and detail:
            return None
        ob = ball(r, (x, y, z), scale, sub=1 if self.lod else sub)
        return self.reg(ob, m, c, **kw)

    def mesh(self, verts, faces, m='plain', c=0xffffff, cols=None, fix=False, angle=40, detail=False, uv01=False, **kw):
        if self.lod and detail:
            return None
        ob = raw(verts, faces, angle=angle) if fix else rawk(verts, faces, angle=angle)
        if uv01:
            # one pane = UV 0..1 (T_window draws a room behind it)
            lay = ob.data.uv_layers.new(name='UVMap')
            for p in ob.data.polygons:
                for li, q in zip(p.loop_indices, ((0, 0), (1, 0), (1, 1), (0, 1))):
                    lay.data[li].uv = q
        if cols is not None:
            ob.data.materials.append(M(m))
            vcols(ob, cols)
            return self.reg(ob, m, painted=True, **kw)
        return self.reg(ob, m, c, **kw)

    def plate(self, w, h, depth=0.08, x=0.0, z=0.0, y=0.0, m='plain', c=0xffffff, detail=False, **kw):
        """Wall-mounted panel centred at (x, z) on the wall plane: a front face and four sides."""
        if self.lod and detail:
            return None
        x0, x1, z0, z1, yf = x - w / 2, x + w / 2, z - h / 2, z + h / 2, y - depth
        v = [(x0, yf, z0), (x1, yf, z0), (x1, yf, z1), (x0, yf, z1), (x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]
        f = [(0, 1, 2, 3)] if self.lod else [(0, 1, 2, 3), (4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3)]
        return self.mesh(v, f, m, c, **kw)

    def quad(self, w, h, x=0.0, z=0.0, y=0.0, m='plain', c=0xffffff, cols=None, **kw):
        """Flat panel on a wall, facing out (-Y)."""
        x0, x1, z0, z1 = x - w / 2, x + w / 2, z - h / 2, z + h / 2
        return self.mesh([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], [(0, 1, 2, 3)], m, c, cols=cols, uv01=(m in ('window', 'window_off')), **kw)

    def flat(self, w, d, x=0.0, y=0.0, z=0.02, m='plain', c=0xffffff, cols=None, rz=0.0, **kw):
        """Flat panel on the ground, facing up."""
        with self.at(x, y, 0, rz):
            return self.mesh([(-w / 2, -d / 2, z), (w / 2, -d / 2, z), (w / 2, d / 2, z), (-w / 2, d / 2, z)], [(0, 1, 2, 3)], m, c, cols=cols, **kw)

    def ground(self, w, d, x=0.0, y=0.0, m='stone', c=0x6f7686, rz=0.0, uv=1.5, h=0.05):
        """Cleared ground (drive, path, yard): a thin slab near, a single quad far away. Never holds snow."""
        if self.lod:
            return self.flat(w, d, x, y, z=0.09, m=m, c=c, rz=rz, snow=False)
        return self.box(w, d, h, x, y, 0, m=m, c=c, bevel=0, rz=rz, snow=False, uv=uv)

    # ---------------------------------------------------------------- light

    def pool(self, r, x=0.0, y=0.0, z=0.06, c=0xffa850, k=0.6, sx=1.0, sy=1.0, seg=10):
        """Round additive pool of light on the ground (or on a roof deck at z)."""
        if self.lod:
            seg = 6
        col = scale_c(c, k)
        v = [(x, y, z)]
        cols = [col]
        if self.lod:
            for i in range(seg):
                a = i / seg * math.tau
                v.append((x + math.cos(a) * r * sx, y + math.sin(a) * r * sy, z))
                cols.append((0, 0, 0))
            return self.mesh(v, [(0, 1 + i, 1 + (i + 1) % seg) for i in range(seg)], 'spill', cols=cols, angle=180)
        for ring, kk in ((0.45, 0.55), (1.0, 0.0)):
            for i in range(seg):
                a = i / seg * math.tau
                v.append((x + math.cos(a) * r * ring * sx, y + math.sin(a) * r * ring * sy, z))
                cols.append(scale_c(col, kk))
        f = []
        for i in range(seg):
            j = (i + 1) % seg
            f.append((0, 1 + i, 1 + j))
            if not self.lod or True:
                f.append((1 + i, 1 + seg + i, 1 + seg + j, 1 + j))
        return self.mesh(v, f, 'spill', cols=cols, angle=180)

    def wash(self, w, h, x=0.0, z=0.0, y=-0.03, c=0xffa850, k=0.5):
        """Soft glow on a wall around a lamp (frame of the wall)."""
        if self.lod:
            return None
        col = scale_c(c, k)
        v = [(x, y, z)]
        cols = [col]
        n = 8
        for i in range(n):
            a = i / n * math.tau
            v.append((x + math.cos(a) * w / 2, y, z + math.sin(a) * h / 2))
            cols.append((0, 0, 0))
        return self.mesh(v, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], 'spill', cols=cols, angle=180)

    def beam(self, w0, w1, length, x=0.0, ground=0.0, c=0xffa850, k=0.55, lift=0.06):
        """Light falling out of a window or door onto the ground (world height `ground`): starts at the wall, fans out along -Y."""
        col = scale_c(c, k)
        zz = ground + lift - self.world((0, 0, 0)).z
        m = length * 0.35
        wm = w0 + (w1 - w0) * 0.4
        v = [(x - w0 / 2, -0.1, zz), (x + w0 / 2, -0.1, zz), (x - wm / 2, -m, zz), (x + wm / 2, -m, zz), (x - w1 / 2, -length, zz), (x + w1 / 2, -length, zz)]
        cols = [col, col, scale_c(col, 0.5), scale_c(col, 0.5), (0, 0, 0), (0, 0, 0)]
        f = [(0, 2, 3, 1), (2, 4, 5, 3)] if not self.lod else [(0, 4, 5, 1)]
        return self.mesh(v, f, 'spill', cols=cols, angle=180)

    def lights(self, a, b, pal='multi', spacing=0.7, sag=0.0, size=0.13, out=(0, 0, 1), k=1.0):
        """A strand of fat bulbs from a to b."""
        cols = PAL[pal] if isinstance(pal, str) else pal
        a, b = Vector(a), Vector(b)
        n = max(2, round((b - a).length / spacing))
        if self.lod:
            self.strips.append((self.world(a), self.world(b), [scale_c(c, 0.42 * k) for c in cols], (self.stack[-1].to_3x3() @ Vector(out)).normalized(), sag))
            return
        for i in range(n + 1):
            t = i / n
            p = a.lerp(b, t)
            p.z -= sag * 4 * t * (1 - t)
            self.bulbs.append((self.world(p), scale_c(cols[i % len(cols)], k), size * self.rng.uniform(0.9, 1.15)))

    def bulb(self, p, c, size=0.14, k=1.0):
        if not self.lod:
            self.bulbs.append((self.world(p), scale_c(c, k), size))

    def _flush_bulbs(self):
        if self.lod:
            # far away a strand is a dotted line of colour: short quads, every other one in the next colour
            v, f, cols = [], [], []
            for a, b, cs, out, sag in self.strips:
                d = (b - a)
                L = d.length
                if L < 1e-3:
                    continue
                n = max(1, round(L / 1.6))
                side = d.normalized().cross(out)
                if side.length < 1e-3:
                    side = Vector((0, 0, 1))
                up = side.normalized() * 0.11
                for i in range(n):
                    t0, t1 = (i + 0.12) / n, (i + 0.88) / n
                    p0, p1 = a.lerp(b, t0), a.lerp(b, t1)
                    p0.z -= sag * 4 * t0 * (1 - t0)
                    p1.z -= sag * 4 * t1 * (1 - t1)
                    k = len(v)
                    v += [p0 - up, p1 - up, p1 + up, p0 + up]
                    cols += [cs[i % len(cs)]] * 4
                    f.append((k, k + 1, k + 2, k + 3) if (p1 - p0).cross(up).dot(out) > 0 else (k + 3, k + 2, k + 1, k))
            if v:
                ob = rawk(v, f, angle=180)
                ob.data.materials.append(M('bulb'))
                vcols(ob, cols)
                self.lit.append(ob)
            return
        if not self.bulbs:
            return
        v, f, cols = [], [], []
        for p, c, s in self.bulbs:
            k = len(v)
            a0 = self.rng.uniform(0, 6.28)
            v += [p + Vector((math.cos(a0 + i * 2.094) * s * 0.8, math.sin(a0 + i * 2.094) * s * 0.8, 0)) for i in range(3)]
            v += [p + Vector((0, 0, s * 0.9)), p - Vector((0, 0, s * 1.25))]
            cols += [c] * 5
            f += [(k, k + 1, k + 3), (k + 1, k + 2, k + 3), (k + 2, k, k + 3), (k + 1, k, k + 4), (k + 2, k + 1, k + 4), (k, k + 2, k + 4)]
        ob = rawk(v, f, angle=180)
        ob.data.materials.append(M('bulb'))
        vcols(ob, cols)
        self.lit.append(ob)

    def vent(self, x, y, z, size=2.0, rate=1.2, warm=0.2):
        """Steam comes out here (the game draws it): pools, kitchens, engines. Chimneys need none."""
        p = self.world((x, y, z))
        self.vents.append([round(p.x, 2), round(p.z, 2), round(-p.y, 2), round(size, 2), round(rate, 2), warm])

    def spinner(self, node, recipe, axis, speed, pivot):
        """
        A part that turns for ever (the game draws it at full brightness at every distance: keep it light, leave it out of the far
        version). recipe(kit) builds it in place, in Blender space; pivot (Blender space) and axis ('x' 'y' 'z', game space).
        """
        if not self.lod:
            self.later.append((f'{self.base}_{node}', recipe, axis, speed, [round(pivot[0], 3), round(pivot[2], 3), round(-pivot[1], 3)]))

    # ---------------------------------------------------------------- snow helpers

    def drift(self, x, y, rx=1.2, ry=0.8, h=0.45, z=0.0):
        """A heap of snow for the blanket: against a wall, round a tree, beside a path."""
        if self.lod:
            return
        ob = ball(1, (x, y, z), (rx, ry, h), sub=2)
        self._bake(ob)
        self.extras.append(ob)

    def lip(self, a, b, r=0.16):
        """A roll of snow hanging over an edge (eaves)."""
        if self.lod:
            return
        ob = tube([a, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 - 0.03), b], lambda u: r * (0.75 + 0.5 * math.sin(u * 9.0 + a[0]) ** 2), seg=6, steps=10)
        self._bake(ob)
        self.extras.append(ob)

    def icicles(self, a, b, n=8, length=(0.25, 0.8), r=0.07):
        """Chunky icicles under an edge: three-sided, cheap, readable."""
        if self.lod:
            return
        a, b = Vector(a), Vector(b)
        v, f = [], []
        for i in range(n):
            p = a.lerp(b, (i + self.rng.random() * 0.8) / n)
            L = self.rng.uniform(*length)
            k = len(v)
            rr = r * (0.7 + L)
            for j in range(3):
                an = j / 3 * math.tau + i
                v.append((p.x + math.cos(an) * rr, p.y + math.sin(an) * rr, p.z))
            v.append((p.x, p.y, p.z - L))
            f += [(k, k + 3, k + 1), (k + 1, k + 3, k + 2), (k + 2, k + 3, k)]
        self.mesh(v, f, 'snow', 0xbfe2f6, snow=False, angle=180)

    # ---------------------------------------------------------------- building parts

    def gable(self, L, S, z, rise, over=0.45, over_end=0.4, m='shingle', c=0x49546b, wall=('plaster', 0xe6d9c4), t=0.17, lip=True, attic=True, x=0.0, y=0.0, axis='x'):
        """Gable roof, eaves at z. axis 'x': ridge along X (slopes face front and back)."""
        with self.at(x, y, 0, 90 if axis == 'x' else 0):
            hs, s = S / 2, rise / (S / 2)
            ey, ze, zr = hs + over, z - over * s, z + rise
            tv = t / math.cos(math.atan(s))
            out = [(-ey, ze), (0, zr), (ey, ze), (ey, ze - tv), (0, zr - tv - 0.02), (-ey, ze - tv)]
            if self.lod:
                snow_t = 0.3 / math.cos(math.atan(s))
                out = [(-ey, ze + snow_t), (0, zr + snow_t), (ey, ze + snow_t), (ey, ze - tv), (0, zr - tv), (-ey, ze - tv)]
                ob = slab(out, L + over_end * 2, bevel=0)
                self.reg(ob, 'snow', 0xeef4fc, snow=False)
            else:
                ob = slab(out, L + over_end * 2, bevel=0.03, seg=1)
                self.reg(ob, m, c, uv=2.0, slope_uv=True)
                if lip:
                    for sg in (-1, 1):
                        self.lip((sg * (ey + 0.02), -L / 2 - over_end, ze + 0.02), (sg * (ey + 0.02), L / 2 + over_end, ze + 0.02))
            if attic:
                hl = L / 2
                v = [(-hs, -hl, z - 0.02), (hs, -hl, z - 0.02), (0, -hl, zr - 0.02), (-hs, hl, z - 0.02), (hs, hl, z - 0.02), (0, hl, zr - 0.02)]
                f = [(0, 1, 2), (4, 3, 5), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]
                self.mesh(v, f, wall[0], wall[1], snow=False)
        return {'ridge': z + rise + t, 'eave_z': z - over * (rise / (S / 2)), 'eave': S / 2 + over, 'end': L / 2 + over_end, 'slope': rise / (S / 2), 'tv': tv}

    def hip(self, L, S, z, rise, over=0.5, m='shingle', c=0x49546b, x=0.0, y=0.0, t=0.18):
        """Hip roof over an L (X) by S (Y) box."""
        with self.at(x, y, 0, 0):
            hl, hs = L / 2 + over, S / 2 + over
            s = rise / (S / 2)
            ze, zr = z - over * s, z + rise
            rl = max(0.05, hl - hs)
            lift = 0.3 if self.lod else 0.0
            v = [(-hl, -hs, ze + lift), (hl, -hs, ze + lift), (hl, hs, ze + lift), (-hl, hs, ze + lift), (-rl, 0, zr + lift), (rl, 0, zr + lift),
                 (-hl, -hs, ze - t), (hl, -hs, ze - t), (hl, hs, ze - t), (-hl, hs, ze - t)]
            f = [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4), (6, 7, 1, 0), (7, 8, 2, 1), (8, 9, 3, 2), (9, 6, 0, 3), (9, 8, 7, 6)]
            if self.lod:
                self.mesh(v, f, 'snow', 0xeef4fc, snow=False)
            else:
                self.mesh(v, f, m, c, slope_uv=True)
                self.lip((-hl, -hs - 0.02, ze), (hl, -hs - 0.02, ze))
                self.lip((-hl, hs + 0.02, ze), (hl, hs + 0.02, ze))
        return {'ridge': z + rise, 'eave_z': ze, 'hl': hl, 'hs': hs, 'rl': rl, 'slope': s}

    def window(self, w=1.2, h=1.4, x=0.0, z=0.0, lit=True, c=None, trim=0xf1e8d8, shutters=None, sill=True, spill=None, bars=(1, 1), kid=False, ground=None, depth=0.1, k=1.0):
        """
        A window in the current wall frame, centred at (x, z). lit: True, False (dark for good) or
        'tv'. spill: light on the ground in front (default: when the sill is below 3 m).
        """
        r = self.rng
        col = c if c is not None else (r.choice(TV) if lit == 'tv' else r.choice(WARM))
        zw = self.world((x, 0, z)).z
        if not self.lod:
            self.plate(w + 0.26, h + 0.26, depth, x, z, m='plain', c=trim, snow=False)
        if lit:
            lc = lin(col)
            top, bot = scale_c(lc, 0.72 * k), scale_c(lc, 1.0 * k)
            self.quad(w, h, x, z, y=-depth - 0.035, m='window', cols=[bot, bot, top, top])
        else:
            self.quad(w, h, x, z, y=-depth - 0.035, m='window_off', c=0x1a2540, snow=False)
        if not self.lod:
            yb = -depth - 0.075
            for i in range(bars[0]):
                bx = x - w / 2 + w * (i + 1) / (bars[0] + 1)
                self.quad(0.07, h, bx, z, y=yb, c=trim, snow=False)
            for i in range(bars[1]):
                bz = z - h / 2 + h * (i + 1) / (bars[1] + 1)
                self.quad(w, 0.07, x, bz, y=yb, c=trim, snow=False)
            if sill:
                self.box(w + 0.44, 0.3, 0.1, x, -0.12, z - h / 2 - 0.2, c=trim, bevel=0, snow=True)
            if shutters is not None:
                for sg in (-1, 1):
                    self.plate(0.42, h + 0.1, 0.07, x + sg * (w / 2 + 0.36), z, c=shutters, snow=False)
        if lit and (spill if spill is not None else zw - h / 2 - (ground or 0.0) < 2.6):
            self.beam(w + 0.3, w + 3.2, 5.0, x, ground or 0.0, c=col, k=0.5 * k)
        return col

    def door(self, w=1.15, h=2.2, x=0.0, z=0.0, c=0xc2182b, trim=0xf1e8d8, wreath=True, lamp=True, pal='multi', glass=True, ground=0.0):
        """Front door in the current wall frame; z = threshold height."""
        r = self.rng
        self.plate(w + 0.34, h + 0.2, 0.12, x, z + h / 2 + 0.04, c=trim, snow=False, detail=True)
        self.quad(w, h, x, z + h / 2, y=-0.15 if not self.lod else -0.02, c=c, snow=False)
        if glass:
            g = lin(0xffc070)
            self.quad(w * 0.6, h * 0.24, x, z + h * 0.76, y=-0.19 if not self.lod else -0.06, m='window', cols=[g, g, scale_c(g, 0.7), scale_c(g, 0.7)])
        if self.lod:
            return
        if wreath:
            ob = torus(0.27, 0.085, (x, -0.2, z + h * 0.5), (math.pi / 2, 0, 0), seg=8, ring=4)
            self.reg(ob, 'plain', 0x2a7a4a, snow=False)
            for i in range(4):
                a = i / 4 * math.tau + 0.5
                self.bulb((x + math.cos(a) * 0.27, -0.3, z + h * 0.5 + math.sin(a) * 0.27), PAL[pal][i % len(PAL[pal])], 0.09)
        if lamp:
            lx = x + w / 2 + 0.45
            lz = z + h * 0.84
            self.box(0.2, 0.2, 0.3, lx, -0.16, lz, m='glow3', c=0xffc070, bevel=0)
            self.box(0.28, 0.28, 0.07, lx, -0.16, lz + 0.3, c=0x3a3f4a, bevel=0)
            self.wash(3.2, 3.6, lx * 0.6 + x * 0.4, lz - 0.5, c=0xffa850, k=0.45)
        self.beam(w + 1.2, w + 4.5, 5.5, x, ground, c=0xffa850, k=0.6)

    def chimney(self, x, y, z0, z1, w=1.3, d=1.3, m='brick', c=0x9a4a3a, crown=0xc9c3bc, lights='gold'):
        """Fat stack with a crown and a glowing flue. Records the opening (top centre) for deliveries."""
        self.box(w, d, z1 - z0, x, y, z0, m=m, c=c, bevel=0.06, uv=1.4)
        t = 0.3
        ring = 0.28
        ow, od = w + 0.36, d + 0.36
        if self.lod:
            self.box(ow, od, t, x, y, z1 - 0.02, m='snow', c=0xeef4fc, snow=False)
            g = lin(0xff8a3a)
            with self.at(x, y, z1 + t):
                self.flat(w - ring, d - ring, z=0.0, m='glow1', cols=[g] * 4)
        else:
            # crown as a ring, so the flue stays open under the snow
            for sx, sy, bw, bd in ((0, -1, ow, ring), (0, 1, ow, ring), (-1, 0, ring, od - 2 * ring), (1, 0, ring, od - 2 * ring)):
                self.box(bw, bd, t, x + sx * (ow - ring) / 2, y + sy * (od - ring) / 2, z1 - 0.02, m='stone', c=crown, bevel=0, uv=1.0)
            iw, idp = (ow - 2 * ring) / 2, (od - 2 * ring) / 2
            zt, zb = z1 + t - 0.03, z1 - 0.5
            hot, cool = lin(0xff7a2a), scale_c(0xff7a2a, 0.25)
            v = [(x - iw, y - idp, zt), (x + iw, y - idp, zt), (x + iw, y + idp, zt), (x - iw, y + idp, zt),
                 (x - iw, y - idp, zb), (x + iw, y - idp, zb), (x + iw, y + idp, zb), (x - iw, y + idp, zb)]
            f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]
            self.mesh(v, f, 'glow1', cols=[cool] * 4 + [hot] * 4)
        if lights:
            zl = z1 - 0.22
            hw, hd = w / 2 + 0.07, d / 2 + 0.07
            for a, b2, out in (((-hw, -hd), (hw, -hd), (0, -1, 0)), ((hw, -hd), (hw, hd), (1, 0, 0)), ((hw, hd), (-hw, hd), (0, 1, 0)), ((-hw, hd), (-hw, -hd), (-1, 0, 0))):
                self.lights((x + a[0], y + a[1], zl), (x + b2[0], y + b2[1], zl), lights, spacing=0.5, size=0.12, out=out)
        p = self.world((x, y, z1 + t))
        self.chimneys.append(p)
        return p

    def stovepipe(self, x, y, z0, z1, r=0.42, c=0xa9b2bd):
        """Galvanised flue with a collar: the trailer's chimney."""
        self.cyl(r, z1 - z0, x, y, z0, m='metal', c=c, seg=10, uv=1.0)
        self.cyl(r + 0.16, 0.34, x, y, z1 - 0.3, m='metal', c=scale_c(c, 0.8), seg=10, uv=1.0, snow=False)
        if not self.lod:
            ob = torus(r + 0.06, 0.13, (x, y, z1 + 0.06), seg=10, ring=4)
            self._bake(ob)
            self.extras.append(ob)
        g = lin(0xff8a3a)
        with self.at(x, y, z1 + 0.05):
            self.mesh([(math.cos(i / 8 * math.tau) * (r - 0.06), math.sin(i / 8 * math.tau) * (r - 0.06), 0) for i in range(8)], [tuple(range(8))], 'glow1', cols=[g] * 8)
        p = self.world((x, y, z1 + 0.12))
        self.chimneys.append(p)
        return p

    def hedge(self, a, b, h=1.1, w=0.85, c=0x2c6a48, pal=None):
        """Clipped hedge between two ground points."""
        a, b = Vector((a[0], a[1], 0)), Vector((b[0], b[1], 0))
        d = b - a
        L = d.length
        ang = math.degrees(math.atan2(d.y, d.x))
        mid = (a + b) / 2
        with self.at(mid.x, mid.y, 0, ang):
            self.box(L, w, h, 0, 0, 0, m='plain', c=c, bevel=0.16, top=0x3a8a5a, bottom=0x1c4a36)
            if pal:
                for sg in (-1, 1):
                    self.lights((-L / 2 + 0.3, sg * (w / 2 + 0.04), h * 0.62), (L / 2 - 0.3, sg * (w / 2 + 0.04), h * 0.62), pal, spacing=0.8, out=(0, 0, 1))

    def fence(self, pts, h=1.0, c=0xf1e8d8, m='plank', closed=False, pal=None):
        """Fence along ground points: posts, a panel of boards, snow caps."""
        pts = [Vector((p[0], p[1], 0)) for p in pts]
        if closed:
            pts.append(pts[0])
        for i in range(len(pts) - 1):
            a, b = pts[i], pts[i + 1]
            d = b - a
            L = d.length
            ang = math.degrees(math.atan2(d.y, d.x))
            n = max(1, round(L / 2.0))
            with self.at(a.x, a.y, 0, ang):
                if self.lod:
                    z0, z1 = h * 0.15, h * 0.95
                    self.mesh([(0, 0, z0), (L, 0, z0), (L, 0, z1), (0, 0, z1)], [(0, 1, 2, 3), (3, 2, 1, 0)], 'plain', c, snow=False)
                    continue
                self.box(L, 0.06, h * 0.62, L / 2, 0, h * 0.2, m=m, c=c, bevel=0, uv=1.0, snow=False)
                for j in range(n + 1):
                    px = L * j / n
                    self.box(0.16, 0.16, h, px, 0, 0, m=m, c=scale_c(c, 0.9), bevel=0, uv=1.0, snow=False)
                    cap = ball(0.17, (px, 0, h + 0.03), (1, 1, 0.75), sub=1)
                    self._bake(cap)
                    self.extras.append(cap)
                if pal:
                    self.lights((0.2, -0.06, h * 0.9), (L - 0.2, -0.06, h * 0.9), pal, spacing=0.8, sag=0.08)

    def tree(self, x, y, h=4.0, r=1.4, pal=None, c=0x2a6a4c, star=False):
        """Garden conifer: stacked skirts with snow on each."""
        tiers = 2 if self.lod else 3
        self.cyl(r * 0.12, h * 0.3, x, y, 0, m='bark', c=0x6a4a36, seg=6, uv=1.0, snow=False, detail=True)
        for i in range(tiers):
            k = i / tiers
            rr = r * (1 - k * 0.72)
            z0 = h * (0.16 + 0.8 * k * 0.9)
            ch = h * (0.84 / tiers) * 1.55
            self.cyl(rr, ch, x, y, z0, m='plain', c=c, r2=0.02, seg=8, snow=False, top=0x3f8f60, bottom=0x1c4a36)
            self.cyl(rr * 0.74, ch * 0.8, x, y, z0 + ch * 0.22, m='snow', c=0xeef4fc, r2=0.02, seg=8, snow=False)
        if pal and not self.lod:
            n = int(h * 5)
            for i in range(n):
                t = i / (n - 1)
                a = t * math.tau * 3.2
                rr = r * (1 - t * 0.9) * 0.82 + 0.08
                self.bulb((x + math.cos(a) * rr, y + math.sin(a) * rr, h * (0.2 + 0.74 * t)), PAL[pal][i % len(PAL[pal])], 0.13)
        if pal and self.lod:
            self.lights((x - r * 0.5, y, h * 0.3), (x + r * 0.2, y, h * 0.85), pal, out=(0, -1, 0.3))
        if star:
            self.star(x, y, h + 0.25, 0.42)
        self.drift(x, y, r * 0.9, r * 0.9, 0.3)

    def star(self, x, y, z, r=0.4, c=0xffd040):
        """Five-pointed glowing star standing up, facing front."""
        v = [(x, y - 0.06, z), (x, y + 0.06, z)]
        for i in range(10):
            a = i / 10 * math.tau + math.pi / 2
            rr = r if i % 2 == 0 else r * 0.45
            v.append((x + math.cos(a) * rr, y, z + math.sin(a) * rr))
        f = []
        for i in range(10):
            j = (i + 1) % 10
            f += [(0, 2 + i, 2 + j), (1, 2 + j, 2 + i)]
        g = lin(c)
        self.mesh(v, f, 'glow3', cols=[g] * len(v), angle=20)

    def snowman(self, x, y, rz=0.0, s=1.0, hat=0x2a3350, scarf=0xd2232f):
        with self.at(x, y, 0, rz):
            if self.lod:
                self.cyl(0.55 * s, 1.9 * s, 0, 0, 0, m='snow', c=0xf4f8fd, r2=0.25 * s, seg=6, snow=False)
                return
            for r, z in ((0.62, 0.5), (0.45, 1.25), (0.32, 1.85)):
                self.ball(r * s, 0, 0, z * s, m='snow', c=0xf7fafe, sub=2, snow=False, scale=(1, 1, 0.92))
            self.cyl(0.07 * s, 0.4 * s, 0, -0.42 * s, 1.83 * s - 0.2 * s, c=0xff7a1a, r2=0.01, seg=5, rot=(math.pi / 2, 0, 0), snow=False)
            ob = torus(0.34 * s, 0.1 * s, (0, 0, 1.56 * s), seg=8, ring=4)
            self.reg(ob, 'plain', scarf, snow=False)
            self.box(0.14 * s, 0.1 * s, 0.5 * s, 0.22 * s, -0.36 * s, 1.1 * s, c=scarf, bevel=0, snow=False)
            self.cyl(0.4 * s, 0.06 * s, 0, 0, 2.08 * s, c=hat, seg=8, snow=False)
            self.cyl(0.26 * s, 0.4 * s, 0, 0, 2.12 * s, c=hat, seg=8, snow=True)
            for sg in (-1, 1):
                self.box(0.07, 0.07, 0.07, sg * 0.12 * s, -0.3 * s, 1.92 * s, c=0x23242c, bevel=0, snow=False)
                ob = tube([(sg * 0.4 * s, 0, 1.3 * s), (sg * 0.8 * s, -0.05, 1.55 * s), (sg * 1.05 * s, -0.1, 1.5 * s + sg * 0.2)], 0.04 * s, seg=4, steps=4)
                self.reg(ob, 'plain', 0x6a4a36, snow=False)
            self.drift(0, 0, 0.9 * s, 0.9 * s, 0.22)

    def car(self, x, y, rz=0.0, c=0xc2182b, L=4.3, kind='sedan', tarp=False):
        """A parked car that the blanket will bury."""
        with self.at(x, y, 0, rz):
            cabL = {'sedan': 2.2, 'hatch': 2.4, 'suv': 3.0, 'pickup': 1.7}[kind]
            cabY = {'sedan': 0.2, 'hatch': 0.5, 'suv': 0.45, 'pickup': -0.5}[kind]
            cabH = 0.78 if kind in ('suv', 'pickup') else 0.6
            bh = 0.72 if kind in ('suv', 'pickup') else 0.6
            self.box(1.86, L, bh, 0, 0, 0.3, c=c, bevel=0.16, m='plain')
            if self.lod:
                self.box(1.6, cabL, cabH + 0.2, 0, cabY, 0.3 + bh - 0.04, m='snow', c=0xeef4fc, snow=False)
                return
            self.box(1.64, cabL, cabH, 0, cabY, 0.3 + bh - 0.04, c=scale_c(c, 0.92), bevel=0.2)
            self.box(1.68, cabL - 0.5, cabH * 0.55, 0, cabY, 0.3 + bh + 0.08, c=0x2a3a5c, bevel=0, snow=False)
            self.box(1.5, cabL + 0.04, cabH * 0.55, 0, cabY, 0.3 + bh + 0.08, c=0x2a3a5c, bevel=0, snow=False)
            for yy in (-L * 0.31, L * 0.31):
                self.box(1.94, 0.72, 0.66, 0, yy, 0, c=0x23242c, bevel=0.1, snow=False)
            for sg in (-1, 1):
                self.quad(0.36, 0.14, sg * 0.62, 0.72, y=-L / 2 - 0.01, c=0xe8ecf4, snow=False)

    def person(self, x, y, rz=0.0, coat=0xd2232f, hat=0xf2b441, h=1.75, z=0.0, arm=None):
        """Chunky bystander: boots, coat, scarf, big head, bobble hat. arm='wave' raises one."""
        s = h / 1.75
        with self.at(x, y, z, rz):
            if self.lod:
                self.box(0.5 * s, 0.34 * s, 1.75 * s, 0, 0, 0, c=coat, snow=False)
                return
            for sg in (-1, 1):
                self.box(0.2 * s, 0.24 * s, 0.62 * s, sg * 0.13 * s, 0, 0, c=0x34405e, bevel=0.03, snow=False)
            self.box(0.56 * s, 0.38 * s, 0.72 * s, 0, 0, 0.55 * s, c=coat, bevel=0.1, snow=False)
            self.ball(0.24 * s, 0, 0, 1.5 * s, c=0xf0c8a8, sub=1, snow=False)
            self.cyl(0.25 * s, 0.2 * s, 0, 0, 1.56 * s, c=hat, r2=0.16 * s, seg=7, snow=False)
            self.ball(0.08 * s, 0, 0, 1.82 * s, c=0xffffff, sub=1, snow=False)
            self.box(0.5 * s, 0.42 * s, 0.12 * s, 0, 0, 1.24 * s, c=hat, bevel=0.03, snow=False)
            for sg in (-1, 1):
                up = arm == 'wave' and sg == 1
                rot = (0, math.radians(sg * (150 if up else 12)), 0)
                self.box(0.17 * s, 0.2 * s, 0.6 * s, sg * (0.36 if not up else 0.5) * s, 0, (0.64 if not up else 1.2) * s, c=scale_c(coat, 0.9), bevel=0.03, snow=False, rot=rot)

    # ---------------------------------------------------------------- finishing

    def footprint(self, w, d):
        """The solid building, centred on the origin: what the game collides with."""
        self.foot = (round(w, 1), round(d, 1))

    def finish(self, snow_tris=900, thick=0.2, voxel=0.1, ao_dist=1.6, ao_strength=0.8, slope=0.5, lump=0.03):
        """Snow, occlusion, join. Returns the object (named after the prefab)."""
        self._flush_bulbs()
        snow = None
        if not self.lod:
            snow = blanket(self.solids, self.extras, thick=thick, voxel=voxel, tris=snow_tris, seed=self.seed, slope=slope, lump=lump) if (self.solids or self.extras) else None
        body = join(self.body, 'body') if self.body else None
        if not self.lod:
            for o in self.lit:
                o.hide_render = True
            if body is not None or snow is not None:      # a lighthouse beam is nothing but light
                ao([o for o in (body, snow) if o is not None], distance=ao_dist, strength=ao_strength)
            for o in self.lit:
                o.hide_render = False
        else:
            for e in self.extras:
                bpy.data.objects.remove(e)
            if body is not None:
                shade(body, lambda co, no, col: tuple(v * (0.72 + 0.2 * max(0.0, no.z)) for v in col))
        parts = [o for o in [body, snow] + self.lit if o is not None]
        ob = join(parts, self.name)
        if not ob.data.uv_layers:
            ob.data.uv_layers.new(name='UVMap')
        self.ob = ob
        self.tris = tri_count(ob)
        by = {}
        for p in ob.data.polygons:
            n = ob.data.materials[p.material_index].name
            by[n] = by.get(n, 0) + len(p.vertices) - 2
        self.by = by
        return ob

    def meta(self, kind, style, flat_roof=False, deck=None, extra=None):
        """Measurements for the game, in game space (Y up, front +Z)."""
        me = self.ob.data
        n = len(me.vertices)
        co = np.empty(n * 3, np.float32)
        me.vertices.foreach_get('co', co)
        co = co.reshape(n, 3)
        w, d = self.foot if self.foot else (float(co[:, 0].max() - co[:, 0].min()), float(co[:, 1].max() - co[:, 1].min()))
        # light is not solid: beams and glows count for nothing (a searchlight is no 35 m wall)
        solid = np.zeros(n, bool)
        skip = {i for i, m in enumerate(me.materials) if m.name == 'C_spill'}
        for p in me.polygons:
            if p.material_index not in skip:
                solid[list(p.vertices)] = True
        inside = solid & (np.abs(co[:, 0]) <= w / 2 + 0.05) & (np.abs(co[:, 1]) <= d / 2 + 0.05)
        peak = float(co[inside, 2].max()) if inside.any() else float(co[:, 2].max())
        out = {
            'name': self.base, 'kind': kind, 'style': style,
            'footprint': [round(w, 2), round(d, 2)],
            'lot': [round(float(co[:, 0].min()), 2), round(float(-co[:, 1].max()), 2), round(float(co[:, 0].max()), 2), round(float(-co[:, 1].min()), 2)],
            'height': round(deck if deck is not None else peak, 2),
            'peak': round(peak, 2),
            'chimneys': [[round(p.x, 3), round(p.z, 3), round(-p.y, 3)] for p in self.chimneys],
            'flatRoof': bool(flat_roof),
            'tris': [self.tris, 0],
        }
        if self.vents:
            out['vents'] = self.vents
        if extra:
            out.update(extra)
        return out


def build_pair(name, recipe, seed=1, kind='house', style='cottage', flat_roof=False, deck=None, finish=None, extra=None, mats=('brick', 'stone')):
    """Run a recipe for the near and far versions. recipe(b) builds; returns (near, far, meta)."""
    near = Build(name, False, seed, mats)
    recipe(near)
    a = near.finish(**(finish or {}))
    meta = near.meta(kind, style, flat_roof, deck, extra)
    far = Build(name, True, seed, mats)
    recipe(far)
    b = far.finish()
    meta['tris'][1] = far.tris
    for ob in (a, b):
        ob.hide_render = True
    for node, rec, axis, speed, pivot in near.later:
        m = Build(node, False, seed, ())
        m.lean = True
        t = Kit(m)
        rec(t)
        t.done()
        near.moving.append({'node': node, 'axis': axis, 'speed': speed, 'pivot': pivot, 'ob': m.finish(ao_dist=1.0, ao_strength=0.4)})
        print(f'NOTE {node}: moving, {m.tris} tris')
    for ob in (a, b):
        ob.hide_render = False
    moving = []
    for mv in near.moving:
        moving.append(mv)
    if moving:
        meta['moving'] = [{'node': m['node'], 'axis': m['axis'], 'speed': m['speed'], 'pivot': m.get('pivot', [0, 0, 0])} for m in moving]
    print(f'NOTE {name}: {near.tris} / {far.tris} tris, footprint {meta["footprint"]}, height {meta["height"]}, chimneys {len(meta["chimneys"])}')
    print('NOTE   near ' + ' '.join(f'{k[2:]}:{v}' for k, v in sorted(near.by.items(), key=lambda x: -x[1])))
    print('NOTE   far  ' + ' '.join(f'{k[2:]}:{v}' for k, v in sorted(far.by.items(), key=lambda x: -x[1])))
    return a, b, meta, near, far


def write_data(file, metas):
    """src/assets/city/data/<file>.json: what the game needs to know without opening the model."""
    os.makedirs(DATA, exist_ok=True)
    with open(os.path.join(DATA, file + '.json'), 'w', encoding='utf8') as f:
        json.dump({'file': file, 'prefabs': metas}, f, indent=1)
    print(f'NOTE wrote data/{file}.json ({len(metas)} prefabs)')


def sheet(name, obs, spacing=None, **kw):
    """Preview several prefabs in a row."""
    x = 0.0
    for o in obs:
        w = o.dimensions.x
        o.location.x = x + w / 2
        x += w + (spacing or 3.0)
    for o in obs:
        o.location.x -= x / 2
    preview(name, obs, **kw)
    for o in obs:
        o.location.x = 0


# ================================================================== big buildings: panes by the hundred, neon, strings

SNOW = 0xeef4fc
OFFICE = (0xdfeaff, 0xcfe0ff, 0xfff0d0, 0xe8f4ff)
GREEN, RED = 0x35e07a, 0xff4d5a
IRON = 0x3c465e
GOLD = 0xe3b04a


def L(c):
    return lin(c) if isinstance(c, int) else tuple(c)


def avgc(cols):
    ls = [L(c) for c in cols]
    return tuple(sum(c[i] for c in ls) / len(ls) for i in range(3))


def far_uv(w, h):
    """UVs for a far-away sheet of glass: so many panes per pixel that T_window shows its calm average."""
    return [(0, 0), (w * 20, 0), (w * 20, h * 20), (0, h * 20)]


def faces(w, d, cx=0.0, cy=0.0):
    """The four walls of a box: (face, frame x, frame y, width)."""
    return (('f', cx, cy - d / 2, w), ('r', cx + w / 2, cy, d), ('b', cx, cy + d / 2, w), ('l', cx - w / 2, cy, d))


def litgrid(seed, floors, n, p=0.15, p_tv=0.0, cols=WARM, rows=None, row_cols=OFFICE):
    """Which panes are lit: grid[floor][column] = colour or None. rows = {floor: share lit} for whole floors."""
    r = random.Random(seed)
    g = []
    for i in range(floors):
        row = []
        for j in range(n):
            u, v = r.random(), r.random()
            if rows and i in rows:
                row.append(r.choice(row_cols) if v < rows[i] else None)
            elif u < p:
                row.append(r.choice(cols))
            elif u < p + p_tv:
                row.append(r.choice(TV))
            else:
                row.append(None)
        g.append(row)
    return g


class Batch:
    """Many flat polygons as one mesh: a tower has hundreds of panes, they should not be hundreds of objects."""

    def __init__(self, b, m, uv=False):
        self.b, self.m, self.uv = b, m, uv
        self.v, self.f, self.c, self.uvs = [], [], [], []

    def quad(self, pts, col, uv=None, two=False):
        """pts in the current frame, counter-clockwise seen from outside."""
        k, n = len(self.v), len(pts)
        self.v += [tuple(self.b.world(p)) for p in pts]
        self.c += list(col) if isinstance(col, list) else [col] * n
        self.uvs += uv or [(0, 0), (1, 0), (1, 1), (0, 1)][:n]
        self.f.append(tuple(range(k, k + n)))
        if two:
            self.f.append(tuple(range(k + n - 1, k - 1, -1)))

    def wallq(self, w, h, x, z, y, col, uv=None, two=False):
        """A panel on the current wall frame, facing out (-Y), centred at (x, z)."""
        x0, x1, z0, z1 = x - w / 2, x + w / 2, z - h / 2, z + h / 2
        self.quad([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], col, uv, two)

    def flush(self):
        if not self.v:
            return None
        ob = rawk(self.v, self.f, angle=40)
        if self.uv:
            lay = ob.data.uv_layers.new(name='UVMap')
            vi = np.empty(len(ob.data.loops), np.int32)
            ob.data.loops.foreach_get('vertex_index', vi)
            lay.data.foreach_set('uv', np.array(self.uvs, np.float32)[vi].ravel())
        ob.data.materials.append(M(self.m))
        vcols(ob, self.c)
        keep = self.b.stack
        self.b.stack = [Matrix.Identity(4)]
        self.b.reg(ob, self.m, painted=True, snow=False)
        self.b.stack = keep
        return ob


class Kit:
    """Tower parts on top of Build."""

    def __init__(self, b):
        self.b = b
        self.lod = b.lod
        self.win = Batch(b, 'window', True)
        self.glow = Batch(b, 'glow3')
        self.plain = Batch(b, 'plain')
        self.spill = Batch(b, 'spill')

    def done(self):
        for q in (self.plain, self.win, self.glow, self.spill):
            q.flush()

    def solid(self, w, d, h, x=0.0, y=0.0, z=0.0, m='plain', c=0xffffff, snow=False, **kw):
        kw.setdefault('bevel', 0)
        return self.b.box(w, d, h, x, y, z, m=m, c=c, snow=snow, **kw)

    def gold(self, w, d, h, x=0.0, y=0.0, z=0.0, **kw):
        """Gilding as paint: metallic gold only mirrors the night sky and goes black."""
        return self.solid(w, d, h, x, y, z, c=GOLD, **kw)

    def cap(self, w, d, x, y, z):
        """Far version of a snowed-in roof."""
        if self.lod:
            self.b.flat(w, d, x, y, z=z + 0.4, m='snow', c=SNOW, snow=False)

    def parapet(self, w, d, z, h=0.9, th=0.45, m='plain', c=0xffffff, x=0.0, y=0.0, **kw):
        self.cap(w, d, x, y, z)
        if self.lod:
            return
        for sx, sy, bw, bd in ((0, -1, w, th), (0, 1, w, th), (-1, 0, th, d - 2 * th), (1, 0, th, d - 2 * th)):
            self.solid(bw, bd, h, x + sx * (w - th) / 2, y + sy * (d - th) / 2, z, m=m, c=c, snow=True, **kw)

    def panes(self, face, fx, fy, width, z0, fh, n, pw, ph, grid, sill=0.6, frame=None, glass=False, strip=False, off=0.08, back=None):
        """
        A grid of panes on a wall. grid[floor][column] = light colour or None (dark glass).
        Far away: lit runs only; `glass` = one dark sheet behind them, `strip` = a dark ribbon per floor.
        back = colour of one tall panel behind each column (vertical emphasis).
        """
        b = self.b
        cell = width / n
        floors = len(grid)
        gap = (cell - pw) / 2
        with b.wall(fx, fy, 0, face):
            if self.lod and glass:
                h = (floors - 1) * fh + ph
                self.win.wallq(width - 2 * gap, h, 0, z0 + sill + h / 2, -0.15, (0, 0, 0), uv=far_uv(width, h))
            if back is not None:
                h = (floors - 1) * fh + ph + 1.2
                for j in range(n):
                    self.plain.wallq(pw + 0.5, h, -width / 2 + (j + 0.5) * cell, z0 + sill - 0.6 + h / 2, -0.07 if not self.lod else -0.12, L(back))
            for i, row in enumerate(grid):
                zc = z0 + i * fh + sill + ph / 2
                if self.lod:
                    if strip:
                        self.win.wallq(width - 2 * gap, ph, 0, zc, -0.15, (0, 0, 0), uv=far_uv(width, ph))
                    j = 0
                    while j < n:
                        if row[j] is None:
                            j += 1
                            continue
                        k = j
                        while k + 1 < n and row[k + 1] is not None:
                            k += 1
                        x0, x1 = -width / 2 + j * cell + gap, -width / 2 + (k + 1) * cell - gap
                        self.win.wallq(x1 - x0, ph, (x0 + x1) / 2, zc, -0.32, scale_c(avgc(row[j:k + 1]), 0.9), uv=far_uv(x1 - x0, ph))
                        j = k + 1
                    continue
                for j, c in enumerate(row):
                    x = -width / 2 + (j + 0.5) * cell
                    if frame is not None:
                        self.plain.wallq(pw + 0.36, ph + 0.36, x, zc, -off, L(frame))
                    y = -off - (0.07 if frame is not None else 0.0)
                    if c is None:
                        self.win.wallq(pw, ph, x, zc, y, (0, 0, 0))
                    else:
                        c = L(c)
                        top = scale_c(c, 0.75)
                        self.win.wallq(pw, ph, x, zc, y, [c, c, top, top])

    def neon(self, s, size, x=0.0, z=0.0, y=-0.2, c=0xff3d81, k=0.8, two=False):
        """Flat glowing lettering on the current wall frame, centred at (x, z). Returns its width."""
        b = self.b
        est = len(s) * size * 0.6
        if self.lod:
            self.glow.wallq(est, size * 0.5, x, z, y, scale_c(c, 0.4 * k), two=two)
            return est
        ob = text(s, size=size, depth=0.02, loc=(x, y, z), bevel=0, res=2)
        rot = ob.matrix_basis.to_3x3()
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bm.normal_update()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if (rot @ f.normal).y > -0.5], context='FACES')
        bmesh.ops.dissolve_limit(bm, angle_limit=0.02, verts=bm.verts[:], edges=bm.edges[:])
        if two:
            d = bmesh.ops.duplicate(bm, geom=bm.faces[:])
            bmesh.ops.reverse_faces(bm, faces=[e for e in d['geom'] if isinstance(e, bmesh.types.BMFace)])
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bm.to_mesh(ob.data)
        bm.free()
        w = ob.dimensions.x
        ob.data.materials.clear()
        ob.data.materials.append(M('glow3'))
        vcols(ob, [scale_c(c, k)] * len(ob.data.vertices))
        b.reg(ob, 'glow3', painted=True, snow=False)
        return w

    def string(self, a, b2, pal='gold', spacing=1.4, size=0.26, out=(0, 0, 1), k=1.0, sag=0.0):
        """A strand of big bulbs; far away one glowing line."""
        if not self.lod:
            self.b.lights(a, b2, pal, spacing=spacing, size=size, out=out, k=k, sag=sag)
            return
        cols = PAL[pal] if isinstance(pal, str) else pal
        a, b2, o = Vector(a), Vector(b2), Vector(out).normalized()
        side = (b2 - a).normalized().cross(o)
        if side.length < 1e-3:
            side = Vector((0, 0, 1))
        side = side.normalized() * max(0.18, size * 0.7)
        mid = Vector((0, 0, -sag * 0.6))
        pts = [a - side + mid, b2 - side + mid, b2 + side + mid, a + side + mid]
        if (pts[1] - pts[0]).cross(pts[3] - pts[0]).dot(o) < 0:
            pts.reverse()
        self.glow.quad(pts, scale_c(avgc(cols), 0.45 * k))

    def uplight(self, w, h, x, z, c=0xffb04e, k=0.5, y=-0.14, spread=1.5):
        """Light washing up a wall from a setback (current wall frame)."""
        col = scale_c(c, k)
        self.spill.quad([(x - w / 2, y, z), (x + w / 2, y, z), (x + w / 2 * spread, y, z + h), (x - w / 2 * spread, y, z + h)], [col, col, (0, 0, 0), (0, 0, 0)])

    def band(self, w, d, z, h=0.4, c=0xff3d81, k=0.5, x=0.0, y=0.0, off=0.1):
        """A line of neon round a box."""
        for face, fx, fy, wd in faces(w, d, x, y):
            with self.b.wall(fx, fy, 0, face):
                self.glow.wallq(wd + 2 * off, h, 0, z, -off, scale_c(c, k))

    def beacon(self, p, c=0xff3030, size=0.45):
        """Red obstruction light; far away a small glowing diamond."""
        if not self.lod:
            self.b.bulb(p, c, size)
            return
        x, y, z = p
        s = size * 1.3
        self.glow.quad([(x - s, y, z), (x, y, z - s), (x + s, y, z), (x, y, z + s)], scale_c(c, 0.9), two=True)
        self.glow.quad([(x, y - s, z), (x, y, z - s), (x, y + s, z), (x, y, z + s)], scale_c(c, 0.9), two=True)


def candles(t, face, fx, fy, wd, z0, z1, data, bw=1.5):
    """A candle chart standing off a wall: data = [(open, close, low, high)] as shares of z0..z1."""
    b = t.b
    n = len(data)
    with b.wall(fx, fy, 0, face):
        for i, (o, c, lo, hi) in enumerate(data):
            x = -wd / 2 + (i + 0.5) * wd / n
            col = scale_c(GREEN if c >= o else RED, 0.5)
            a, bb = sorted((o, c))
            za, zb, zl, zh = (z0 + v * (z1 - z0) for v in (a, bb, lo, hi))
            y0, y1 = -0.25, -0.85
            t.glow.wallq(bw, zb - za, x, (za + zb) / 2, y1, col)
            if t.lod:
                continue
            dim = scale_c(col, 0.55)
            x0, x1 = x - bw / 2, x + bw / 2
            t.glow.quad([(x0, y0, za), (x0, y1, za), (x0, y1, zb), (x0, y0, zb)], dim)
            t.glow.quad([(x1, y1, za), (x1, y0, za), (x1, y0, zb), (x1, y1, zb)], dim)
            t.glow.quad([(x0, y1, zb), (x1, y1, zb), (x1, y0, zb), (x0, y0, zb)], dim)
            t.glow.wallq(0.26, zh - zl, x, (zl + zh) / 2, -0.55, scale_c(col, 0.8), two=True)


def hang_tree(t, h=4.5, r=1.6, pal='multi'):
    """A Christmas tree with no ground under it (frame = its foot)."""
    b = t.b
    tiers = 2 if b.lod else 3
    for i in range(tiers):
        k = i / tiers
        rr, z0, ch = r * (1 - k * 0.72), h * (0.05 + 0.72 * k), h * (0.84 / tiers) * 1.55
        b.cyl(rr, ch, 0, 0, z0, c=0x2a6a4c, r2=0.02, seg=8, snow=False, top=0x3f8f60, bottom=0x1c4a36)
        if not b.lod:
            b.cyl(rr * 0.74, ch * 0.8, 0, 0, z0 + ch * 0.22, m='snow', c=SNOW, r2=0.02, seg=8, snow=False)
    if b.lod:
        t.glow.quad([(-r * 0.5, 0, h * 0.3), (r * 0.5, 0, h * 0.3), (0.1, 0, h * 0.95), (-0.1, 0, h * 0.95)], scale_c(avgc(PAL[pal]), 0.3), two=True)
        return
    n = int(h * 5)
    for i in range(n):
        u = i / (n - 1)
        a = u * math.tau * 3.2
        rr = r * (1 - u * 0.9) * 0.82 + 0.08
        b.bulb((math.cos(a) * rr, math.sin(a) * rr, h * (0.14 + 0.78 * u)), PAL[pal][i % len(PAL[pal])], 0.2)
    b.star(0, 0, h + 0.35, 0.55)


def roof_sign(t, s, size, y, z, c, w, k=0.8):
    """Lettering standing on a frame at the roof edge, readable from both sides."""
    b = t.b
    with b.at(0, y, 0):
        t.neon(s, size, 0, z + 0.9 + size / 2, 0, c=c, k=k, two=True)
        if not t.lod:
            t.solid(w, 0.22, 0.22, 0, 0.15, z + 0.55, c=IRON)
            t.solid(w, 0.22, 0.22, 0, 0.15, z + 1.0 + size, c=IRON)
            n = max(2, round(w / 4.5))
            for i in range(n + 1):
                t.solid(0.22, 0.22, size + 1.2, -w / 2 + w * i / n, 0.15, z, c=IRON)


def built_lot(ob):
    """The lot without the light that falls on the ground in front: pools and beams may cross a pavement."""
    me = ob.data
    skip = {i for i, m in enumerate(me.materials) if m.name == 'C_spill'}
    xs, ys = [], []
    for p in me.polygons:
        if p.material_index not in skip:
            for vi in p.vertices:
                co = me.vertices[vi].co
                xs.append(co.x)
                ys.append(co.y)
    return [round(min(xs), 2), round(-max(ys), 2), round(max(xs), 2), round(-min(ys), 2)]


# ================================================================== things the rich and the roofs have in common
# All of them take a Kit `t` and work in the current frame of its Build.

POOL = 0x35dcff


def disc(q, r, x, y, z, col, seg=16, sx=1.0, sy=1.0, r0=0.0, rim=None):
    """Flat disc (or ring) into a Batch, facing up. rim = colour at the edge."""
    rim = rim if rim is not None else col
    for i in range(seg):
        a0, a1 = i / seg * math.tau, (i + 1) / seg * math.tau
        p = lambda a, rr: (x + math.cos(a) * rr * sx, y + math.sin(a) * rr * sy, z)
        if r0 > 0:
            q.quad([p(a0, r0), p(a0, r), p(a1, r), p(a1, r0)], [col, rim, rim, col])
        else:
            q.quad([(x, y, z), p(a0, r), p(a1, r)], [col, rim, rim])


def flatq(q, w, d, x, y, z, col):
    q.quad([(x - w / 2, y - d / 2, z), (x + w / 2, y - d / 2, z), (x + w / 2, y + d / 2, z), (x - w / 2, y + d / 2, z)], col)


def billboard(t, lines, w, h, x=0.0, z=0.0, y=0.0, bg=0x1b2a66, bk=0.3, frame=IRON, border=None, lamps=True, legs=0.0, two=False):
    """
    Framed sign on the current wall frame, centred at (x, z), face toward -Y at y. lines = [(text, size, colour, dz)].
    legs = height of a steel frame under it (stands free on a roof). two = the same again on the back.
    """
    b = t.b
    if legs:
        for sx in (-1, 1):
            t.solid(0.3, 0.3, legs + h * 0.6, x + sx * w * 0.36, y + 0.4, z - h / 2 - legs, c=frame)
    t.solid(w + 0.5, 0.36, h + 0.5, x, y + 0.2, z - h / 2 - 0.25, c=frame, snow=True)
    for turn in ((0, 180) if two else (0,)):
        with b.at(x, y if turn == 0 else y + 0.4, 0, turn):
            t.glow.wallq(w, h, 0, z, -0.03, [scale_c(bg, bk), scale_c(bg, bk), scale_c(bg, bk * 0.6), scale_c(bg, bk * 0.6)])
            if border is not None:
                e = 0.22
                for bw, bh, bx, bz in ((w, e, 0, z - h / 2 + e), (w, e, 0, z + h / 2 - e), (e, h, -w / 2 + e, z), (e, h, w / 2 - e, z)):
                    if not t.lod or bw > bh:
                        t.glow.wallq(bw - e, bh - e if bh > bw else bh, bx, bz, -0.06, scale_c(border, 0.55))
            for s, size, c, dz in lines:
                t.neon(s, size, 0, z + dz, -0.08, c=c, k=0.75)
            if lamps and not t.lod:
                n = max(2, round(w / 3.5))
                for i in range(n):
                    t.solid(0.16, 0.9, 0.12, -w / 2 + w * (i + 0.5) / n, -0.5, z + h / 2 + 0.3, c=frame)


def tank(t, x, y, z, r=1.7, h=2.8, leg=2.4, c=0xa27050):
    """Rooftop water tank on legs."""
    b = t.b
    for sx in (-1, 1):
        for sy in (-1, 1):
            t.solid(0.22, 0.22, leg, x + sx * r * 0.62, y + sy * r * 0.62, z, c=IRON, detail=True)
    b.cyl(r, h, x, y, z + leg, m='plank', c=c, seg=10, uv=1.5, snow=False)
    b.cyl(r + 0.28, 1.2, x, y, z + leg + h, c=0x6f7b92, r2=0.08, seg=10, snow=True)
    if not t.lod:
        for dz in (0.4, h - 0.5):
            b.cyl(r + 0.05, 0.14, x, y, z + leg + dz, c=IRON, seg=10, snow=False)


def helipad(t, x, y, z, r=4.75, c=0x5f6c86):
    """Deck kept clear of snow, a glowing H in a ring, green edge lights. Its top is z + 0.6."""
    b = t.b
    k = r / 4.75
    b.cyl(r + 0.8 * k, 0.6, x, y, z, c=c, seg=16, snow=False)
    hc = scale_c(0xf4f6ff, 0.55)
    zz = z + 0.64
    for dx, dy, w_, d_ in ((-1.4, 0, 0.75, 4.2), (1.4, 0, 0.75, 4.2), (0, 0, 2.1, 0.75)):
        flatq(t.glow, w_ * k, d_ * k, x + dx * k, y + dy * k, zz, hc)
    disc(t.glow, r, x, y, zz, scale_c(0xffc233, 0.4), 8 if t.lod else 16, r0=r - 0.4 * k)
    for i in range(10):
        a = (i + 0.5) / 10 * math.tau
        b.bulb((x + math.cos(a) * (r + 0.5 * k), y + math.sin(a) * (r + 0.5 * k), zz + 0.1), GREEN, 0.28)


def water(t, w, d, x, y, z, c=POOL, k=0.34, rim=0xe9eef6, round_=False, spill=True):
    """
    A heated pool: marble rim, bright painted water (it must read while the house sleeps), light from below as spill, steam.
    z = top of the ground.
    """
    b = t.b
    c = L(c)
    deep = scale_c(c, 0.55)
    if round_:
        b.cyl(w / 2 + 0.45, 0.5, x, y, z, c=rim, seg=14, snow=False)
        disc(t.plain, w / 2, x, y, z + 0.52, c, 8 if t.lod else 14, rim=deep)
    else:
        t.solid(w + 1.1, d + 1.1, 0.45, x, y, z, c=rim, snow=False)
        zz = z + 0.48
        nx, ny = (1, 1) if t.lod else (4, 2)
        r = random.Random(int(w * 100 + d))
        g = [[scale_c(c, 0.6 + 0.5 * r.random()) for _ in range(ny + 1)] for _ in range(nx + 1)]
        for i in range(nx):
            for j in range(ny):
                x0, x1 = x - w / 2 + w * i / nx, x - w / 2 + w * (i + 1) / nx
                y0, y1 = y - d / 2 + d * j / ny, y - d / 2 + d * (j + 1) / ny
                t.plain.quad([(x0, y0, zz), (x1, y0, zz), (x1, y1, zz), (x0, y1, zz)], [g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]])
        if not t.lod:
            for i in range(3):          # lane lights under water
                flatq(t.glow, 0.5, 0.5, x - w / 2 + w * (i + 0.5) / 3, y, zz + 0.02, scale_c(0xeaffff, 0.6))
    if spill:
        for kk, m in ((0.62, 0.55), (0.42, 0.95)) if not t.lod else ((0.7, 0.9),):
            b.pool(max(w, d) * m, x, y, z + 0.62, c=c, k=kk, sx=min(1, w / d + 0.2), sy=min(1, d / w + 0.2))
    b.vent(x, y, z + 0.6, size=max(w, d) * 0.45, rate=1.6, warm=0.0)


def dome(t, r, x, y, z, c=GOLD, onion=False, seg=14, finial=True, h=None):
    """A gilded dome (or an onion). Nothing says 'I sold you the top' like a dome."""
    b = t.b
    h = h or r * (1.5 if onion else 0.95)
    if onion:
        prof = [(r * 0.8, 0), (r * 1.06, h * 0.2), (r * 0.98, h * 0.42), (r * 0.55, h * 0.7), (r * 0.16, h * 0.9), (0.0, h * 1.08)]
    else:
        prof = [(r, 0), (r * 0.97, h * 0.28), (r * 0.8, h * 0.6), (r * 0.45, h * 0.89), (0.0, h)]
    if t.lod:
        prof = prof[::2] if len(prof) % 2 else [prof[0], prof[1], prof[3], prof[5]]
    ob = lathe(prof, 7 if t.lod else seg, (x, y, z), angle=60)
    b.reg(ob, 'plain', c, snow=False, top=0xffd978, bottom=scale_hex(c, 0.75))
    if finial and not t.lod:
        b.ball(r * 0.12, x, y, z + h * 1.1, c=0xffe08a, sub=1, snow=False)
        t.solid(r * 0.05, r * 0.05, r * 0.6, x, y, z + h * 1.1, c=0xffe08a)


def scale_hex(c, k):
    return (min(255, int(((c >> 16) & 255) * k)) << 16) | (min(255, int(((c >> 8) & 255) * k)) << 8) | min(255, int((c & 255) * k))


def column(t, x, y, z, h, r=0.4, c=0xf4f0e6, cap=GOLD):
    b = t.b
    b.cyl(r, h, x, y, z, c=c, r2=r * 0.85, seg=8, snow=False)
    if not t.lod:
        t.solid(r * 2.5, r * 2.5, 0.35, x, y, z + h - 0.35, c=cap)
        t.solid(r * 2.5, r * 2.5, 0.3, x, y, z, c=cap)


def palm(t, x, y, z, h=3.6, lit=True):
    """A palm tree, in December, on purpose."""
    b = t.b
    b.cyl(0.2, h, x, y, z, c=0xb98a5a, r2=0.13, seg=6, snow=False)
    n = 5 if t.lod else 8
    for i in range(n):
        a = i / n * math.tau + x
        ca, sa = math.cos(a), math.sin(a)
        L1, L2 = h * 0.24, h * 0.44
        px, py = -sa * h * 0.075, ca * h * 0.075
        top = z + h
        c1, c2 = L(0x4fae5a), L(0x2f7f48)
        p1 = (x + ca * L1, y + sa * L1, top + h * 0.07)
        p2 = (x + ca * L2, y + sa * L2, top - h * 0.16)
        t.plain.quad([(x - px * 0.4, y - py * 0.4, top), (x + px * 0.4, y + py * 0.4, top), (p1[0] + px, p1[1] + py, p1[2]), (p1[0] - px, p1[1] - py, p1[2])], [c1, c1, c1, c1], two=True)
        t.plain.quad([(p1[0] - px, p1[1] - py, p1[2]), (p1[0] + px, p1[1] + py, p1[2]), p2], [c1, c1, c2], two=True)
    if lit and not t.lod:
        for i in range(6):
            a = i * 2.1
            b.bulb((x + math.cos(a) * 0.24, y + math.sin(a) * 0.24, z + h * (0.12 + 0.13 * i)), 0xffd070, 0.14)


def statue(t, x, y, z, s=1.0, rz=0.0, c=0xf0b83c, pose='rocket'):
    """
    The owner, in gold, by the owner. Suit, chins, one finger up (pose 'moon'), or arms crossed over a coin ('coin').
    Stands on z; about 4.4 m tall at s = 1.
    """
    b = t.b
    dark, lite = scale_c(c, 0.72), scale_c(0xffd878, 1.0)
    kw = dict(snow=False)
    with b.at(x, y, z, rz):
        if t.lod:
            t.solid(1.3 * s, 0.8 * s, 3.4 * s, 0, 0, 0, c=c)
            b.ball(0.62 * s, 0, 0, 3.85 * s, c=c, **kw)
            t.solid(0.36 * s, 0.36 * s, 1.7 * s, 0.85 * s, 0, 2.9 * s, c=c)
            return
        for sx in (-1, 1):
            b.box(0.5 * s, 0.56 * s, 1.35 * s, sx * 0.34 * s, 0, 0, c=dark, bevel=0.1 * s, **kw)
            b.box(0.54 * s, 0.86 * s, 0.28 * s, sx * 0.36 * s, -0.16 * s, 0, c=dark, bevel=0.1 * s, **kw)
        b.ball(0.86 * s, 0, -0.06 * s, 2.1 * s, c=c, scale=(1.0, 0.82, 1.08), sub=2, **kw)
        b.ball(0.56 * s, 0, -0.06 * s, 3.62 * s, c=lite, scale=(1, 0.95, 1.05), sub=2, **kw)
        b.ball(0.5 * s, 0, 0.02 * s, 3.95 * s, c=dark, scale=(1.08, 1.05, 0.5), sub=1, **kw)       # the hair, combed from far away
        b.box(0.26 * s, 0.1 * s, 0.95 * s, 0, -0.78 * s, 1.75 * s, c=0xc2182b, bevel=0.04, **kw)    # tie
        b.box(0.95 * s, 0.2 * s, 0.2 * s, 0, -0.52 * s, 3.62 * s, c=0x23242c, bevel=0.05, **kw)     # sunglasses, at night
        def arm(sg, up):
            pts = [(sg * 0.72 * s, 0, 2.7 * s), (sg * 1.15 * s, -0.12 * s, (3.1 if up else 2.1) * s), (sg * (1.0 if up else 0.55) * s, -0.3 * s if up else -0.86 * s, (4.3 if up else 2.0) * s)]
            b.reg(tube(pts, 0.21 * s, seg=6, steps=5), 'plain', c, **kw)
            return pts[-1]
        h1 = arm(1, True)
        h2 = arm(-1, False)
        if pose == 'coin':
            b.cyl(0.62 * s, 0.16 * s, h1[0], h1[1], h1[2] + 0.35 * s, c=lite, seg=12, rot=(math.pi / 2, 0, 0), **kw)
        elif pose == 'rocket':
            with b.at(h1[0], h1[1], h1[2] + 0.1 * s):
                b.cyl(0.24 * s, 0.9 * s, 0, 0, 0, c=0xf4f6fa, seg=8, **kw)
                b.cyl(0.24 * s, 0.5 * s, 0, 0, 0.9 * s, c=0xd2232f, r2=0.02, seg=8, **kw)
                b.cyl(0.4 * s, 0.3 * s, 0, 0, -0.1 * s, c=0xd2232f, r2=0.2 * s, seg=4, **kw)
        else:
            b.cyl(0.11 * s, 0.6 * s, h1[0], h1[1], h1[2], c=c, seg=5, **kw)


def sportscar(t, x, y, rz=0.0, c=0xd2232f, z=0.0):
    """Low, wide, loud, never driven above 30. Kept clear of snow (somebody is paid for that)."""
    b = t.b
    with b.at(x, y, z, rz):
        if t.lod:
            t.solid(2.0, 4.4, 0.7, 0, 0, 0.15, c=c)
            t.solid(1.5, 1.7, 0.4, 0, 0.35, 0.8, c=0x2a3a5c)
            return
        half = [(-2.25, 0.22), (2.2, 0.22), (2.25, 0.86), (1.5, 0.95), (0.95, 0.98), (-0.9, 0.78), (-2.2, 0.5)]
        ob = slab(half, 1.96, rot=(0, 0, math.pi / 2), bevel=0.1, seg=1)
        b.reg(ob, 'plain', c, snow=False)
        ob = slab([(-0.95, 0.76), (1.6, 0.92), (0.95, 1.24), (0.1, 1.28)], 1.5, rot=(0, 0, math.pi / 2), bevel=0.06, seg=1)
        b.reg(ob, 'plain', 0x2a3a5c, snow=False)
        b.box(0.5, 0.8, 0.06, 0, 0.55, 1.25, c=c, bevel=0, snow=False)
        for yy in (-1.42, 1.4):
            for sx in (-1, 1):
                b.cyl(0.4, 0.26, sx * 0.9, yy, 0.4 - 0.13, c=0x23242c, seg=9, rot=(0, math.pi / 2, 0), snow=False)
        b.box(1.9, 0.34, 0.07, 0, 2.05, 1.18, c=scale_c(c, 0.7), bevel=0, snow=False)
        for sx in (-1, 1):
            b.box(0.08, 0.2, 0.3, sx * 0.7, 2.05, 0.9, c=0x23242c, bevel=0, snow=False)
            t.glow.quad([(sx * 0.66 - 0.26, -2.27, 0.44), (sx * 0.66 + 0.26, -2.27, 0.44), (sx * 0.66 + 0.26, -2.12, 0.6), (sx * 0.66 - 0.26, -2.12, 0.6)], scale_c(0xeaf4ff, 0.6))
            t.glow.quad([(sx * 0.66 + 0.26, 2.27, 0.6), (sx * 0.66 - 0.26, 2.27, 0.6), (sx * 0.66 - 0.26, 2.27, 0.78), (sx * 0.66 + 0.26, 2.27, 0.78)], scale_c(0xff2a20, 0.5))


def guard(t, x, y, z=0.0, rz=0.0):
    """Black suit, no neck, earpiece. Not paid enough to look up."""
    b = t.b
    with b.at(x, y, z, rz):
        if t.lod:
            t.solid(0.8, 0.5, 1.9, 0, 0, 0, c=0x2a3048)
            return
        kw = dict(snow=False)
        for sx in (-1, 1):
            b.box(0.28, 0.32, 0.8, sx * 0.18, 0, 0, c=0x2a3048, bevel=0, **kw)
            b.box(0.24, 0.28, 0.85, sx * 0.52, -0.04, 0.8, c=0x323a56, bevel=0, **kw)
        b.box(0.92, 0.52, 0.95, 0, 0, 0.78, c=0x323a56, bevel=0.12, **kw)
        b.box(0.16, 0.06, 0.6, 0, -0.27, 1.05, c=0xf4f6fa, bevel=0, **kw)
        b.ball(0.27, 0, 0, 1.95, c=0xe8b48c, sub=1, **kw)
        b.box(0.44, 0.12, 0.12, 0, -0.22, 1.96, c=0x23242c, bevel=0, **kw)


def searchlight(t, x, y, z, lean=(0.25, 0.1), length=34.0, r=2.6, c=0xcfe0ff, k=0.2):
    """A lamp drum and its beam (additive, fades to nothing). lean = tan of the tilt along x and y."""
    b = t.b
    b.cyl(0.55, 0.8, x, y, z, c=0x55627c, r2=0.7, seg=8, snow=False)
    if not t.lod:
        disc(t.glow, 0.55, x, y, z + 0.82, scale_c(0xf4f8ff, 1.0), 8)
    seg = 5 if t.lod else 9
    col, mid = scale_c(c, k), scale_c(c, k * 0.4)
    def ring(q, u):
        zz = z + 0.9 + length * u
        rr = 0.5 + (r - 0.5) * u
        return [(x + lean[0] * length * u + math.cos(i / seg * math.tau) * rr, y + lean[1] * length * u + math.sin(i / seg * math.tau) * rr, zz) for i in range(seg)]
    lv = [(0.0, col), (0.35, mid), (1.0, (0, 0, 0))]
    for (u0, c0), (u1, c1) in zip(lv, lv[1:]):
        a, bb = ring(t, u0), ring(t, u1)
        for i in range(seg):
            j = (i + 1) % seg
            t.spill.quad([a[i], a[j], bb[j], bb[i]], [c0, c0, c1, c1])


def ac_units(t, spots, z, c=0x9aa6bc):
    """Plant on a roof: boxes with a fan in each."""
    for x, y in spots:
        t.solid(1.7, 1.3, 1.1, x, y, z, c=c, snow=True, detail=True)
        if not t.lod:
            t.b.cyl(0.45, 0.06, x, y - 0.67, z + 0.55, c=0x4a5570, seg=8, rot=(math.pi / 2, 0, 0), snow=False)


def aerial(t, x, y, z, h=3.0, rz=0.0):
    """Television antenna: a mast and three bars."""
    if t.lod:
        return
    with t.b.at(x, y, z, rz):
        t.solid(0.09, 0.09, h, 0, 0, 0, c=0xb4bfd4)
        for w_, k in ((1.6, 0.94), (1.25, 0.82), (0.9, 0.7)):
            t.solid(w_, 0.07, 0.07, 0, 0, h * k, c=0xb4bfd4)
        t.solid(0.07, 0.9, 0.07, 0, 0, h * 0.82, c=0xb4bfd4)


def dish(t, x, y, z, r=0.7, rz=0.0, c=0xe6eaf2):
    if t.lod:
        return
    with t.b.at(x, y, z, rz):
        t.solid(0.12, 0.12, 0.9, 0, 0, 0, c=0x8a93a8)
        t.b.cyl(r * 0.25, r * 0.4, 0, -0.1, 0.75, c=c, r2=r, seg=9, rot=(math.radians(52), 0, 0), snow=False)
        t.b.box(0.06, 0.06, r * 0.9, 0, -0.42, 1.12, c=0x8a93a8, bevel=0, rot=(math.radians(52), 0, 0), snow=False)


WASH = (0xd2232f, 0xf2b441, 0x5a8fd6, 0x35a06a, 0xff7ab0, 0xf4f6fa, 0x7b4a9a)


def washing(t, a, b2, z, h=2.0, seed=1, posts=True):
    """A line of washing frozen stiff between two points on a roof or in a yard."""
    b = t.b
    if t.lod:
        return
    r = random.Random(seed)
    a, b2 = Vector((*a, z)), Vector((*b2, z))
    d = b2 - a
    n = d.normalized()
    if posts:
        for p in (a, b2):
            t.solid(0.14, 0.14, h + 0.1, p.x, p.y, z, c=0x8a93a8)
    t.plain.quad([(a.x, a.y, z + h - 0.05), (b2.x, b2.y, z + h - 0.05), (b2.x, b2.y, z + h), (a.x, a.y, z + h)], L(0xd8dde8), two=True)
    s = 0.35
    while s < d.length - 1.0:
        w_, h_ = r.uniform(0.6, 1.35), r.uniform(0.8, 1.45)
        p, q = a + n * s, a + n * min(d.length - 0.2, s + w_)
        k = r.uniform(-0.12, 0.12)
        t.plain.quad([(p.x + n.y * k, p.y - n.x * k, z + h - h_), (q.x + n.y * k, q.y - n.x * k, z + h - h_), (q.x, q.y, z + h), (p.x, p.y, z + h)], L(r.choice(WASH)), two=True)
        s += w_ + 0.22


def make(file, recipes, finish=None, gap=30, views=((-28, 20), (150, 36)), res=760):
    """
    Run a file of recipes: name -> dict(fn, seed, mats, kind, style, flat_roof, deck, finish, extra). Names after `--` build
    previews of those only; without names everything is exported and data/<file>.json written.
    """
    only = [a for a in sys.argv[sys.argv.index('--') + 1:]] if '--' in sys.argv else []
    out, metas = [], []
    for n, o in recipes.items():
        if only and n not in only:
            continue
        a, f, meta, near, _ = build_pair(n, o['fn'], o.get('seed', 1), kind=o.get('kind', 'house'), style=o.get('style', n), flat_roof=o.get('flat_roof', False),
                                         deck=o.get('deck'), mats=o.get('mats', ('stone',)), finish={**(finish or {}), **o.get('finish', {})}, extra=o.get('extra'))
        meta['lot'] = built_lot(a)
        out += [a, f] + [m['ob'] for m in near.moving]
        metas.append(meta)
        if '--nopreview' not in only:
            f.location.x = gap
            preview(n, [a, f] + [m['ob'] for m in near.moving], views=views, res=res, samples=20)
            f.location.x = 0
        for ob in out:
            ob.hide_render = True          # or the next one gets this one's shadow baked into its paint
    if not only:
        export(file, out)
        write_data(file, metas)
