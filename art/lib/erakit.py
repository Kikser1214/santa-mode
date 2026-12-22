"""
Era kit: the eight dioramas of the website's roadmap (art/era_0.py ... era_7.py).

    node tools/era.mjs 0 3 --size 400 --samples 24      drafts of two scenes into shots/era/
    node tools/era.mjs all --final                      1200 px, into public/site/

A scene script is:   from erakit import *;  start(n);  ...build...;  finish()
finish() renders the colour picture, then a one-sample "G-buffer" of the same scene from the same camera
(normals, depth, object and material numbers, flat colour); art/era_post.py turns that into the blueprint.

Units: the island is a disc of radius R = 10 whose snow lies at z = 0. The camera looks from the front right,
so -Y and +X face it. People are drawn about 2.4 times life size (MAN), buildings about half.
"""
import json

from kit import *

R = 10.0
MAN = 2.4
SITE = os.path.join(ROOT, 'shots', 'era', 'raw')
MODELS = OUT
TEX = os.path.join(ROOT, 'public', 'tex')
ICE = 0xdcebff

_argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def _arg(name, default):
    return type(default)(_argv[_argv.index(name) + 1]) if name in _argv else default


SIZE = _arg('--size', 400)
SAMPLES = _arg('--samples', 24)
_S = {}
_lib = {}
_marks = []


# ------------------------------------------------------------------ rig

CAM_AZ, CAM_EL, CAM_D = 33.0, 31.0, 74.0
TARGET = Vector((0, 0, 1.5))
FRAME = 22.3                                    # metres seen across the picture at the target


def cam_dir():
    a, e = math.radians(CAM_AZ), math.radians(CAM_EL)
    return Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))


def face_cam(extra=0.0):
    """Yaw (radians) that turns a model's front toward the camera, plus `extra` degrees."""
    return math.radians(CAM_AZ + extra)


def start(n, target=None, frame=None):
    sc = reset()
    _S.update(n=n)
    _lib.clear()
    _marks.clear()
    cam = bpy.data.cameras.new('cam')
    co = link(bpy.data.objects.new('cam', cam))
    t = Vector(target) if target else TARGET
    co.location = t + cam_dir() * CAM_D
    co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    cam.lens_unit = 'FOV'
    cam.angle = 2 * math.atan((frame or FRAME) / 2 / CAM_D)
    cam.clip_start, cam.clip_end = 5, 300
    sc.camera = co
    # key: low warm sun from the upper left of the picture
    right = Vector((math.cos(math.radians(CAM_AZ)), math.sin(math.radians(CAM_AZ)), 0))
    toward = Vector((cam_dir().x, cam_dir().y, 0)).normalized()

    def sun(direction, color, power, angle):
        l = bpy.data.lights.new('sun', 'SUN')
        l.color, l.energy, l.angle = lin(color), power, math.radians(angle)
        o = link(bpy.data.objects.new('sun', l))
        o.rotation_euler = (-direction).to_track_quat('-Z', 'Y').to_euler()
        return l
    _S['key'] = sun(-right * 1.0 + toward * 0.62 + Vector((0, 0, 1.0)), 0xffdcae, 3.9, 5)
    _S['rim'] = sun(right * 0.9 - toward * 1.25 + Vector((0, 0, 0.75)), 0x9cc4ff, 2.3, 12)
    # sky: cool above, a little warm bounce below
    nt = sc.world.node_tree
    sc.world.use_nodes = True
    nt = sc.world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs[1].default_value, mr.inputs[2].default_value = -1, 1
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs[2], mr.inputs[0])
    nt.links.new(mr.outputs[0], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], bg.inputs[0])
    nt.links.new(bg.outputs[0], out.inputs[0])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.0, (*lin(0x5a5f9a), 1)
    e[1].position, e[1].color = 1.0, (*lin(0x7fa8f0), 1)
    m = ramp.color_ramp.elements.new(0.52)
    m.color = (*lin(0xb9cdf6), 1)
    bg.inputs[1].default_value = 0.62
    _S['sky'] = bg
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = SIZE
    sc.view_settings.view_transform = 'Khronos PBR Neutral'
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = 'OPTIX'
    sc.cycles.max_bounces = 6
    sc.cycles.transparent_max_bounces = 12
    sc.cycles.sample_clamp_indirect = 4
    sc.cycles.blur_glossy = 1
    return sc


def lamp(loc, color=0xffb35c, watts=60, size=0.4):
    """A small warm light: the spill of a window, a fire, a sign."""
    l = bpy.data.lights.new('lamp', 'POINT')
    l.color, l.energy, l.shadow_soft_size = lin(color), watts, size
    o = link(bpy.data.objects.new('lamp', l))
    o.location = loc
    return o


# ------------------------------------------------------------------ materials the game would swap in

def _tex(file, srgb):
    k = file + ('_s' if srgb else '')
    im = _lib.get(k)
    if im is None:
        im = bpy.data.images.load(os.path.join(TEX, file + '.webp'), check_existing=True)
        im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
        _lib[k] = im
    return im


_ERA = {}


def _node_mat(name):
    m = bpy.data.materials.new('E_' + name)
    m.use_nodes = True
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    a = nt.nodes.new('ShaderNodeVertexColor')
    a.layer_name = 'Col'
    return m, nt, p, a


def surface(name):
    """The picture's version of a T_* material: painted by the colour attribute, with the game's textures on top."""
    key = name.split('.')[0]
    if key in _ERA:
        try:
            _ERA[key].name
            return _ERA[key]
        except ReferenceError:
            pass
    m, nt, p, a = _node_mat(key)
    t = key[2:]
    col = a.outputs['Color']
    p.inputs['Roughness'].default_value = 0.6
    if t in ('brick', 'plank', 'shingle', 'plaster', 'stone', 'knit', 'felt', 'leather', 'bark', 'metal', 'ice'):
        c = nt.nodes.new('ShaderNodeTexImage')
        c.image = _tex(t + '_c', True)
        mx = nt.nodes.new('ShaderNodeMix')
        mx.data_type, mx.blend_type = 'RGBA', 'MULTIPLY'
        mx.inputs[0].default_value = 0.0 if t in ('metal', 'ice') else 0.9
        br = nt.nodes.new('ShaderNodeVectorMath')
        br.operation = 'SCALE'
        br.inputs[3].default_value = 1.25
        nt.links.new(c.outputs[0], br.inputs[0])
        nt.links.new(col, mx.inputs[6])
        nt.links.new(br.outputs[0], mx.inputs[7])
        nt.links.new(mx.outputs[2], p.inputs['Base Color'])
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = _tex(t + '_n', False)
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs[0].default_value = 0.8
        nt.links.new(n.outputs[0], nm.inputs[1])
        nt.links.new(nm.outputs[0], p.inputs['Normal'])
        p.inputs['Roughness'].default_value = {'metal': 0.32, 'ice': 0.1, 'leather': 0.45, 'plank': 0.7}.get(t, 0.85)
        if t == 'metal':
            p.inputs['Metallic'].default_value = 0.85
        if t == 'ice':
            p.inputs['Transmission Weight'].default_value = 0.35
            p.inputs['Subsurface Weight'].default_value = 0.3
    elif t == 'snow':
        nt.links.new(col, p.inputs['Base Color'])
        p.inputs['Roughness'].default_value = 0.75
        p.inputs['Subsurface Weight'].default_value = 0.22
        p.inputs['Subsurface Radius'].default_value = (0.35, 0.5, 0.8)
        p.inputs['Subsurface Scale'].default_value = 0.35
        nz = nt.nodes.new('ShaderNodeTexNoise')
        nz.inputs['Scale'].default_value = 3.2
        nz.inputs['Detail'].default_value = 5
        bp = nt.nodes.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value = 0.16
        bp.inputs['Distance'].default_value = 0.25
        gm = nt.nodes.new('ShaderNodeNewGeometry')
        nt.links.new(gm.outputs['Position'], nz.inputs['Vector'])
        nt.links.new(nz.outputs[0], bp.inputs['Height'])
        nt.links.new(bp.outputs[0], p.inputs['Normal'])
    elif t == 'rock':
        nt.links.new(col, p.inputs['Base Color'])
        p.inputs['Roughness'].default_value = 0.9
        gm = nt.nodes.new('ShaderNodeNewGeometry')
        nz = nt.nodes.new('ShaderNodeTexNoise')
        nz.inputs['Scale'].default_value = 1.4
        nz.inputs['Detail'].default_value = 7
        bp = nt.nodes.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value = 0.45
        bp.inputs['Distance'].default_value = 0.4
        nt.links.new(gm.outputs['Position'], nz.inputs['Vector'])
        nt.links.new(nz.outputs[0], bp.inputs['Height'])
        nt.links.new(bp.outputs[0], p.inputs['Normal'])
    elif t == 'gold':
        p.inputs['Base Color'].default_value = (*lin(0xf5b83a), 1)
        p.inputs['Metallic'].default_value = 0.9
        p.inputs['Roughness'].default_value = 0.28
    elif t in ('glow1', 'glow3', 'glow8', 'bulb', 'window', 'window_off'):
        nt.links.new(col, p.inputs['Base Color'])
        nt.links.new(col, p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = {'glow1': 1.0, 'glow3': 1.9, 'glow8': 3.2, 'bulb': 3.0, 'window': 2.0, 'window_off': 0.05}[t]
        p.inputs['Roughness'].default_value = 0.25
    else:                                        # T_plain, S_self, C_*, anything painted
        nt.links.new(col, p.inputs['Base Color'])
        p.inputs['Roughness'].default_value = 0.5
        p.inputs['Coat Weight'].default_value = 0.12
        p.inputs['Coat Roughness'].default_value = 0.25
        if t.startswith('spill'):
            p.inputs['Alpha'].default_value = 0.0
    _ERA[key] = m
    return m


def _tint_baked(m):
    """Characters: baked atlas times our tint."""
    if m.get('era'):
        return m
    nt = m.node_tree
    p = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if p is None:
        return m
    s = p.inputs['Base Color']
    if s.is_linked:
        src = s.links[0].from_socket
        a = nt.nodes.new('ShaderNodeVertexColor')
        a.layer_name = 'Tint'
        mx = nt.nodes.new('ShaderNodeVectorMath')
        mx.operation = 'MULTIPLY'
        nt.links.new(src, mx.inputs[0])
        nt.links.new(a.outputs['Color'], mx.inputs[1])
        nt.links.new(mx.outputs[0], s)
    m.use_backface_culling = False
    m['era'] = 1
    return m


# ------------------------------------------------------------------ the game's models

def library(file):
    """Import public/models/<file>.glb once; its objects stay out of the picture until use() copies them."""
    if file in _lib:
        return _lib[file]
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, file + '.glb'))
    new = [o for o in bpy.data.objects if o not in before]
    out = {}
    for o in new:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        if o.name.startswith('Icosphere'):
            continue
        out[o.name] = o
        if o.type != 'MESH':
            continue
        me = o.data
        for i, a in enumerate(me.color_attributes):
            if a.name in ('Color', 'Col', 'COLOR_0'):
                a.name = 'Col'
                break
        for i, m in enumerate(me.materials):
            if m is None:
                continue
            n = m.name.split('.')[0]
            if n.startswith(('T_', 'S_', 'C_')):
                me.materials[i] = surface(n)
            else:
                _tint_baked(m)
    _lib[file] = out
    return out


def _find(lib, name):
    if name in lib:
        return lib[name]
    for k, o in lib.items():
        if k.split('.')[0] == name:
            return o
    raise KeyError(name + ' not in ' + ', '.join(lib))


def _kids(o, lib):
    return [c for c in lib.values() if c.parent == o]


def place(ob, loc=(0, 0, 0), yaw=0.0, scale=1.0, rot=None):
    """Position + yaw in degrees + scale on top of what the object already has baked in."""
    s = scale if hasattr(scale, '__len__') else (scale,) * 3
    e = Matrix.Rotation(math.radians(yaw), 4, 'Z') if rot is None else (Matrix.Rotation(math.radians(rot[2]), 4, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 4, 'Y') @ Matrix.Rotation(math.radians(rot[0]), 4, 'X'))
    ob.matrix_world = Matrix.Translation(loc) @ e @ Matrix.Diagonal((*s, 1))
    return ob


def use(file, node, loc=(0, 0, 0), yaw=0.0, scale=1.0, rot=None, skip=(), move=None):
    """A copy of one model with its loose parts (gears, flags), as one object. move: {part: Matrix} on top of its own place."""
    lib = library(file)
    top = _find(lib, node)
    parts = []

    def walk(o, m):
        base = o.name.split('.')[0]
        if base in skip:
            return
        w = m @ (o.matrix_local if o is not top else Matrix.Identity(4))
        if move and base in move:
            w = w @ move[base]
        if o.type == 'MESH' and len(o.data.polygons):
            c = bpy.data.objects.new(o.name, o.data.copy())
            c.data.transform(w)
            link(c)
            parts.append(c)
        for k in _kids(o, lib):
            walk(k, w)
    walk(top, Matrix.Identity(4))
    ob = parts[0]
    if len(parts) > 1:
        activate(ob, parts[1:])
        bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
    ob.name = node
    return place(ob, loc, yaw, scale, rot)


# ------------------------------------------------------------------ people

HIDE = {
    'cast_elves': {'blink': 0.001, 'mouth': 0.001, 'sign': 0.001},
    'cast_baba': {'blink': 0.001, 'mouth': 0.001},
    'cast_humbug': {'blink': 0.001, 'sack': 0.001, 'stars': 0.001},
    'cast_visitors': {'blink': 0.001, 'mouth': 0.001},
    'cast_alien': {'blink': 0.001, 'drip': 0.001},
}
BODY = {'cast_elves': 'elves', 'cast_baba': 'baba', 'cast_humbug': 'humbug', 'cast_visitors': 'visitors', 'hero_santa': 'body', 'hero_deer': 'coat', 'cast_alien': 'alien', 'hero_sleigh': 'hull'}
SKINS = (0xffd8ba, 0xf0c39c, 0xe0a679, 0xb87a50, 0x8f5a3a)


class Actor:
    """A posed character, frozen into one mesh `ob`. at(bone) is where a hand is, in the world."""

    def __init__(self, ob, mats, scale):
        self.ob, self.mats, self.scale = ob, mats, scale

    def at(self, bone, off=(0, 0, 0)):
        """World place of a joint; off in the character's own metres (x his left, y back, z up) turned with the bone."""
        return self.ob.matrix_world @ self.mats[bone] @ Vector(off)

    def frame(self, bone):
        m = self.ob.matrix_world @ self.mats[bone]
        return m


def actor(file, pose=None, loc=(0, 0, 0), yaw=0.0, scale=MAN, rot=None, role=None, tints=None, opts=(), nodes=None, hide=(), paintjob=None):
    """
    Pose the game's skeleton with the game's own angles (rotations about x = his left, y = up, z = front,
    radians, as in src/assets) and freeze it. pose: {bone: (rx, ry, rz)} or {bone: dict(r=, s=, p=)}.
    role/tints/opts pick a character out of cast_* files. nodes: which meshes (default the body and its glow).
    paintjob: fn(piece name) -> 0xRRGGBB or None, multiplies the baked colour of a piece.
    """
    lib = library(file)
    arm = next(o for o in lib.values() if o.type == 'ARMATURE')
    link(arm)
    full = {k: dict(s=v) for k, v in HIDE.get(file, {}).items()}
    for k, v in (pose or {}).items():
        d = dict(v) if isinstance(v, dict) else dict(r=v)
        full.setdefault(k, {}).update(d)
    G2B = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))          # game axes -> Blender axes
    bones = arm.data.bones
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
        d = full.get(pb.name)
        if not d:
            continue
        rx, ry, rz = d.get('r', (0, 0, 0))
        q = Matrix.Rotation(rx, 3, 'X') @ Matrix.Rotation(ry, 3, 'Y') @ Matrix.Rotation(rz, 3, 'Z')
        q = G2B @ q @ G2B.transposed()
        rest = bones[pb.name].matrix_local.to_3x3()
        s = d.get('s', 1)
        s = s if hasattr(s, '__len__') else (s,) * 3
        sm = G2B @ Matrix.Diagonal(s) @ G2B.transposed()
        px = G2B @ Vector(d.get('p', (0, 0, 0)))
        b = rest.inverted() @ (q @ sm) @ rest
        m = b.to_4x4()
        m.translation = rest.inverted() @ px
        pb.matrix_basis = m
    want = nodes or [BODY[file]] + ([f'elf_{role}_glow'] if file == 'cast_elves' else [f'visitor_{role}_glow'] if file == 'cast_visitors' else ['humbug_glow'] if False else [])
    got = []
    for n in want:
        src = next((o for k, o in lib.items() if k.split('.')[0] == n and o.type == 'MESH'), None)
        if src is None:
            continue
        link(src)
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(src.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        ob = link(bpy.data.objects.new(n, me))
        ob.matrix_world = src.matrix_world.copy()
        apply(ob)
        bpy.context.scene.collection.objects.unlink(src)
        me = ob.data
        nl = len(me.loops)
        tint = np.ones((nl, 4), np.float32)
        if src.get('pieces'):
            table = json.loads(src['pieces'])
            uv = np.zeros(nl * 2, np.float32)
            me.uv_layers[1].data.foreach_get('uv', uv)
            pid = np.round(uv[0::2]).astype(int)
            for i, p in enumerate(table):
                t = p['t'].get(role) if role else None
                if isinstance(t, str):
                    t = (tints or {}).get(t, {'skin': SKINS[1], 'hair': 0x8a4a22, 'hat': 0x2f9a5c, 'accent': 0xd8263a, 'extra': 0x3a6a9a}[t])
                if paintjob:
                    j = paintjob(p['n'])
                    t = j if j is not None else t
                if t is not None:
                    tint[pid == i, :3] = lin(t)
            worn = np.array([(role is None or role in p['r']) and (not p['o'] or p['o'] in opts) and p['n'] not in hide for p in table])
            li = np.zeros(nl, np.int32)
            me.loops.foreach_get('vertex_index', li)
            bad = np.zeros(len(me.vertices), bool)
            bad[li[~worn[pid]]] = True
            a = me.color_attributes.new('Tint', 'FLOAT_COLOR', 'CORNER')
            a.data.foreach_set('color', tint.ravel())
            bm = bmesh.new()
            bm.from_mesh(me)
            bm.verts.ensure_lookup_table()
            bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.nonzero(bad)[0]], context='VERTS')
            bm.to_mesh(me)
            bm.free()
        else:
            a = me.color_attributes.new('Tint', 'FLOAT_COLOR', 'CORNER')
            a.data.foreach_set('color', tint.ravel())
        got.append(ob)
    mats = {pb.name: (arm.matrix_world @ pb.matrix @ bones[pb.name].matrix_local.inverted() @ Matrix.Translation(bones[pb.name].head_local)) for pb in arm.pose.bones}
    ob = got[0]
    if len(got) > 1:
        for o in got:                       # same layers everywhere, or join drops some
            for nm in ('Col', 'Tint'):
                if o.data.color_attributes.get(nm) is None:
                    c = o.data.color_attributes.new(nm, 'FLOAT_COLOR', 'CORNER')
                    c.data.foreach_set('color', np.ones(len(o.data.loops) * 4, np.float32))
        activate(ob, got[1:])
        bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
    bpy.context.scene.collection.objects.unlink(arm)
    ob.name = role or file
    place(ob, loc, yaw, scale, rot)
    return Actor(ob, mats, scale)


STAND = {'legL': (0, 0, 0.07), 'legR': (0, 0, -0.07), 'footL': (0, 0.14, 0), 'footR': (0, -0.14, 0)}
_POSES = {
    'idle': {'armL': (0.05, 0, 0.35), 'foreL': (-0.45, 0, -0.4), 'armR': (0.05, 0, -0.35), 'foreR': (-0.45, 0, 0.4), 'head': (0.05, 0.15, 0.04)},
    # both fists on a pole in front of the chest
    'picket': {'armR': (-2.0, 0, -0.1), 'foreR': (-0.55, 0, 0.1), 'armL': (-2.5, 0, 0.45), 'foreL': (-0.8, 0, 0), 'chest': (-0.1, 0, 0.05), 'head': (-0.18, 0, 0.05),
               'mouth': dict(s=0.9), 'legL': (-0.7, 0, 0.08), 'shinL': (1.0, 0, 0), 'propL': dict(s=0.001), 'propR': dict(s=0.001),
               'browL': dict(p=(0.004, -0.008, 0), r=(0, 0, 0.3)), 'browR': dict(p=(-0.004, -0.008, 0), r=(0, 0, -0.3))},
    'cheer': {'armL': (-2.75, 0, 0.5), 'foreL': (-0.25, 0, 0), 'armR': (-2.75, 0, -0.5), 'foreR': (-0.25, 0, 0), 'head': (-0.3, 0, 0.08), 'chest': (-0.18, 0.08, 0), 'mouth': dict(s=0.95),
              'legL': (-0.5, 0, 0.3), 'shinL': (0.8, 0, 0), 'legR': (0.2, 0, -0.2), 'shinR': (0.4, 0, 0), 'propL': dict(s=0.001), 'propR': dict(s=0.001)},
    'push': {'armL': (-1.45, 0, 0.05), 'foreL': (-0.15, 0, 0), 'armR': (-1.45, 0, -0.05), 'foreR': (-0.15, 0, 0), 'chest': (0.3, 0, 0), 'head': (-0.2, 0, 0),
             'legL': (-0.55, 0, 0.05), 'shinL': (0.5, 0, 0), 'legR': (0.4, 0, -0.05), 'shinR': (0.15, 0, 0), 'propL': dict(s=0.001), 'propR': dict(s=0.001)},
    'carry': {'armL': (-0.95, 0, -0.1), 'foreL': (-0.65, 0, -0.1), 'armR': (-0.95, 0, 0.1), 'foreR': (-0.65, 0, 0.1), 'chest': (-0.12, 0, 0), 'head': (-0.05, 0.2, 0),
              'legL': (-0.4, 0, 0.05), 'shinL': (0.35, 0, 0), 'legR': (0.3, 0, -0.05), 'shinR': (0.3, 0, 0), 'propL': dict(s=0.001), 'propR': dict(s=0.001)},
    'throw': {'armR': (-2.6, 0, -0.3), 'foreR': (-0.7, 0, 0), 'armL': (-1.0, 0, 0.5), 'foreL': (-0.4, 0, 0), 'chest': (-0.15, -0.3, 0), 'head': (-0.15, 0.2, 0), 'mouth': dict(s=0.9),
              'legL': (-0.4, 0, 0.1), 'shinL': (0.3, 0, 0), 'legR': (0.3, 0, -0.1), 'propL': dict(s=0.001), 'propR': dict(s=0.001)},
}


def elf(role='crafter', pose='idle', loc=(0, 0, 0), yaw=0.0, scale=MAN, seed=1, more=None, opts=None, rot=None, **tints):
    """One of the workshop elves. pose: a name from _POSES or a dict; more: extra bones on top."""
    rng = random.Random(seed * 7919 + 13)
    base = dict(STAND)
    base.update(_POSES[pose] if isinstance(pose, str) else pose)
    base.update(more or {})
    base.setdefault('nose', dict(s=0.9 + rng.random() * 0.35))
    base.setdefault('hat1', (-0.05, rng.uniform(-0.3, 1.0), 0.06))
    skin = rng.choice(SKINS[:3] if role == 'fixer' else SKINS)
    t = dict(skin=skin, hair=rng.choice((0x5a3a26, 0x8a4a22, 0xc8702a, 0xe4ded2, 0xd8522e)), accent=rng.choice((0xd8263a, 0x2f9a62, 0xf2b441, 0x3a6ad8, 0xff4d8c, 0x1fb0b6)), hat=rng.choice((0x2f9a5c, 0x3aa84a, 0x1f8a6a, 0xd8263a)))
    t.update(tints)
    if opts is None:
        opts = [5] if rng.random() < 0.35 and role in ('crafter', 'snitch', 'accountant') else [6] if rng.random() < 0.3 and role in ('crafter', 'quant', 'snitch', 'accountant') else []
    return actor('cast_elves', base, loc, yaw, scale, rot, role, t, opts)


SANTA = {
    'idle': {'armL': (-0.06, 0, 0.12), 'armR': (-0.06, 0, -0.12), 'foreL': (-0.22, 0, -0.12), 'foreR': (-0.22, 0, 0.12), 'spine': (0.07, 0, 0), 'chest': (0.05, 0, 0), 'legL': (0, 0, 0.05), 'legR': (0, 0, -0.05)},
    'sit': {'hips': dict(p=(0, -0.33, 0), r=(-0.06, 0, 0)), 'spine': (0.1, 0, 0), 'chest': (0.06, 0, 0), 'head': (-0.1, 0, 0), 'legL': (-1.5, 0, 0.2), 'legR': (-1.5, 0, -0.2), 'shinL': (1.42, 0, 0), 'shinR': (1.42, 0, 0),
            'footL': (0.1, 0, 0), 'footR': (0.1, 0, 0), 'armL': (-0.72, 0, 0.08), 'armR': (-0.72, 0, -0.08), 'foreL': (-0.95, 0, -0.32), 'foreR': (-0.95, 0, 0.32), 'handL': (-0.2, 0, 0), 'handR': (-0.2, 0, 0)},
    'carry': {'armL': (-1.0, 0, -0.4), 'armR': (-1.0, 0, 0.4), 'foreL': (-0.22, 0, -0.04), 'foreR': (-0.22, 0, 0.04), 'spine': (-0.05, 0, 0), 'head': (-0.02, 0.45, 0.06), 'legL': (-0.45, 0, 0.07), 'shinL': (0.3, 0, 0), 'legR': (0.35, 0, -0.07), 'shinR': (0.35, 0, 0)},
    'wave': {'armR': (-0.25, 0, -2.25), 'foreR': (-0.2, 0, -0.35), 'handR': (0, 0, 0.1), 'armL': (-0.06, 0, 0.15), 'foreL': (-0.3, 0, -0.12), 'chest': (0, 0, 0.07), 'head': (-0.06, -0.05, -0.1), 'browL': dict(p=(0, 0.01, 0)), 'browR': dict(p=(0, 0.01, 0)), 'legL': (0, 0, 0.05), 'legR': (0, 0, -0.05)},
}


def santa(pose='idle', loc=(0, 0, 0), yaw=0.0, scale=1.6, more=None, bad=False, rot=None):
    p = dict(SANTA[pose] if isinstance(pose, str) else pose)
    p.update(more or {})
    a = actor('hero_santa', p, loc, yaw, scale, rot, nodes=['body'] + (['gear', 'ember'] if bad else []))
    if bad:
        lib = library('hero_santa')
        m = next(o for k, o in lib.items() if k.startswith('tex_bad')).data.materials[0]
        for i, x in enumerate(a.ob.data.materials):
            if x and x.name.startswith('M_santa'):
                a.ob.data.materials[i] = m
    return a


def deer(kit='a', pose=None, loc=(0, 0, 0), yaw=0.0, scale=1.4, rot=None, nose=None):
    """A reindeer. pose: a dict, or a phase 0..1 of the gallop."""
    if isinstance(pose, (int, float)):
        f = pose * math.tau
        s, c = math.sin(f), math.cos(f)
        pose = {'body': (-0.12 * s, 0, 0), 'neck': (0.35, 0, 0), 'head': (-0.25, 0, 0), 'tail': (0.4, 0, 0), 'ruff': (0.15, 0, 0),
                'earL': (0, 0.5, -0.2), 'earR': (0, -0.5, 0.2)}
        for S, o in (('L', 0.0), ('R', 0.55)):
            q = f + o
            pose['f1' + S] = (-0.75 * math.sin(q) - 0.25, 0, 0)
            pose['f2' + S] = (0.55 + 0.6 * math.cos(q), 0, 0)
            pose['f3' + S] = (0.45 + 0.3 * math.cos(q), 0, 0)
            q += 2.6
            pose['h1' + S] = (-0.7 * math.sin(q) + 0.25, 0, 0)
            pose['h2' + S] = (0.25 + 0.4 * math.cos(q), 0, 0)
            pose['h3' + S] = (-0.1 + 0.4 * math.cos(q), 0, 0)
    a = actor('hero_deer', pose or {}, loc, yaw, scale, rot, nodes=['coat', 'kit_' + kit, 'gold'] + (['bulbs_b'] if kit == 'b' else []))
    if nose or kit == 'lead':
        m = a.frame('head')
        # rest place of the nose, seen from the head joint (game 0,1.45,1.14 against 0,1.46,0.68)
        n = uvball(0.1 * scale, tuple(m @ Vector((0, -0.475, -0.01))), u=20, v=14, name='nose')
        paint(n, surface('T_glow3'), nose or 0xff3a28)
    return a


def sleigh(loc=(0, 0, 0), yaw=0.0, scale=1.4, rot=None, color=None, sack=True):
    """The hero sleigh. color: tint for the red lacquer (hue swapped in the material)."""
    a = actor('hero_sleigh', {}, loc, yaw, scale, rot, nodes=['hull', 'gold', 'lamps', 'bulbs'] + (['cloth', 'toys'] if sack else []))
    if color is not None:
        for i, m in enumerate(a.ob.data.materials):
            if m and m.name.startswith('M_sleigh'):
                m2 = m.copy()
                nt = m2.node_tree
                p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
                s = p.inputs['Base Color']
                src = s.links[0].from_socket
                hs = nt.nodes.new('ShaderNodeHueSaturation')
                hs.inputs['Hue'].default_value, hs.inputs['Saturation'].default_value, hs.inputs['Value'].default_value = color
                nt.links.new(src, hs.inputs['Color'])
                nt.links.new(hs.outputs[0], s)
                a.ob.data.materials[i] = m2
    return a


# ------------------------------------------------------------------ paint helpers for new things

def P(ob, color, kind='plain', **kw):
    """Paint with a picture material: P(box(...), 0xff0000), P(ob, 0x885533, 'plank')."""
    if kind in ('brick', 'plank', 'shingle', 'plaster', 'stone', 'knit', 'felt', 'leather', 'bark', 'metal', 'ice'):
        uv_box(ob, kw.pop('metres', 2.5))
    return paint(ob, surface('T_' + kind), color, **kw)


def clear(name, color, alpha=0.25, emit=0.0, rough=0.05):
    """See-through things: glass domes, light beams. They are left out of the line drawing unless marked."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value = (*lin(color), 1)
    p.inputs['Alpha'].default_value = alpha
    p.inputs['Roughness'].default_value = rough
    p.inputs['Emission Color'].default_value = (*lin(color), 1)
    p.inputs['Emission Strength'].default_value = emit
    return m


def ghost(ob):
    """Not in the line drawing (use trace() to draw its construction lines instead)."""
    ob['ghost'] = 1
    return ob


def beam(top, r0, bottom, r1, color=0x9dffb0, strength=1.2, density=0.5):
    """A cone of light that fades toward the ground."""
    top, bottom = Vector(top), Vector(bottom)
    h = (top - bottom).length
    o = cyl(r1, h, tuple((top + bottom) / 2), r2=r0, seg=64, bevel=0, name='beam')
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if len(f.verts) > 4], context='FACES')
    bm.to_mesh(o.data)
    bm.free()
    smooth(o, 180)
    o.rotation_euler = (top - bottom).to_track_quat('Z', 'Y').to_euler()
    m = bpy.data.materials.new('beam')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs[0].default_value = (*lin(color), 1)
    em.inputs[1].default_value = strength
    lw = nt.nodes.new('ShaderNodeLayerWeight')
    lw.inputs[0].default_value = 0.35
    inv = nt.nodes.new('ShaderNodeMath')
    inv.operation = 'SUBTRACT'
    inv.inputs[0].default_value = 1
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs[1].default_value, mr.inputs[2].default_value = -h / 2, h / 2
    mr.inputs[3].default_value, mr.inputs[4].default_value = density * 0.35, density
    mul = nt.nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    nt.links.new(lw.outputs['Facing'], inv.inputs[1])
    nt.links.new(tc.outputs['Object'], sep.inputs[0])
    nt.links.new(sep.outputs[2], mr.inputs[0])
    nt.links.new(mr.outputs[0], mul.inputs[0])
    nt.links.new(inv.outputs[0], mul.inputs[1])
    nt.links.new(mul.outputs[0], mix.inputs[0])
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs[0])
    o.data.materials.append(m)
    o.visible_shadow = False
    return ghost(o)


# ------------------------------------------------------------------ the island

def ground(x, y):
    """Height of the snow of the standard island."""
    return _S.get('hill', lambda x, y: 0)(x, y) + 0.16 * noise.noise(Vector((x * 0.23, y * 0.23, 4.2))) + 0.05 * noise.noise(Vector((x * 0.8, y * 0.8, 1.2)))


def _coast(a):
    """Radius of the shore in direction a: a circle somebody has bitten."""
    return R * (0.965 + 0.022 * math.sin(3 * a + 1.1) + 0.018 * math.sin(5 * a + 0.4) + 0.014 * math.sin(9 * a + 2.0))


def island(hill=None, snowcol=0xf3f7ff, rock=0x98a4cc, rock2=0xc09a8c, deep=0x6f7cb4, ice=True, seed=1, dents=(), drifts=5):
    """The shared base: thick snow with a rolling lip, layered rock tapering to a crooked root, icicles.
    hill(x, y) -> extra height. Returns (snow, rock)."""
    if hill:
        _S['hill'] = hill
    rng = random.Random(seed)
    # snow: a heightfield disc whose edge rolls over and hangs down
    nr, na = 130, 420
    vs, fs = [(0, 0, ground(0, 0))], []
    lip = [(1.0, 0.0), (1.012, -0.10), (1.018, -0.28), (1.012, -0.5), (0.99, -0.7), (0.95, -0.82)]
    rings = [(i / nr, None) for i in range(1, nr)] + lip
    for k, (u, d) in enumerate(rings):
        for j in range(na):
            a = j / na * math.tau
            c = _coast(a)
            x, y = math.cos(a) * c * u, math.sin(a) * c * u
            z = ground(x, y)
            fall = max(0, (u - 0.9) / 0.1) if d is None else 1
            z -= 0.16 * fall ** 2
            if d is not None:
                drip = 0.6 + 0.5 * noise.noise(Vector((math.cos(a) * 3.1, math.sin(a) * 3.1, 7))) + 0.45 * max(0, noise.noise(Vector((math.cos(a) * 9, math.sin(a) * 9, 2))))
                z += d * (1 + drip)
            vs.append((x, y, z))
    n = len(rings)
    for j in range(na):
        fs.append((0, 1 + j, 1 + (j + 1) % na))
        for k in range(n - 1):
            a, b = 1 + k * na, 1 + (k + 1) * na
            fs.append((a + j, b + j, b + (j + 1) % na, a + (j + 1) % na))
    V = np.array(vs)
    dents = list(dents)
    for i in range(drifts):                     # wind has been here: low soft heaps
        a, d = rng.random() * math.tau, R * rng.uniform(0.3, 0.9)
        dents.append((math.cos(a) * d, math.sin(a) * d, rng.uniform(1.0, 2.0), -rng.uniform(0.1, 0.24)))
    for x, y, r, dep in dents:                  # footprints and tracks: a dip with a little rim
        q = np.hypot(V[:, 0] - x, V[:, 1] - y) / r
        up = V[:, 2] > -0.3
        V[:, 2] -= up * dep * np.exp(-q ** 4 if dep > 0 else -q ** 2)
        if dep > 0:
            V[:, 2] += up * dep * 0.35 * np.exp(-((q - 1.35) / 0.28) ** 2)
    sn = raw(V, fs, 'snow', angle=180)
    paint(sn, surface('T_snow'), snowcol)
    # rock: strata, each ledge with its own radius, facets welcome
    prof = [(0.95, -0.55), (0.97, -1.3), (0.925, -1.55), (0.95, -2.5), (0.885, -2.8), (0.89, -3.9), (0.79, -4.3), (0.76, -5.3), (0.62, -5.8), (0.56, -6.8), (0.40, -7.3), (0.30, -8.3), (0.14, -8.7), (0.03, -9.2)]
    na = 56
    vs, fs = [], []
    for k, (u, z) in enumerate(prof):
        for j in range(na):
            a = j / na * math.tau
            c = _coast(a) * u
            q = Vector((math.cos(a) * 2.2, math.sin(a) * 2.2, z * 0.5))
            w = noise.noise(q * 1.3 + Vector((seed, 0, 0))) * 0.95 + noise.cell(q * 1.9) * 0.8 - 0.35
            c = max(0.05, c + w * (0.55 + 0.5 * min(1, -z / 5)) * min(1, u * 2.5))
            zz = z + noise.noise(q * 1.7 + Vector((0, 9, 0))) * (0.5 if 0 < k else 0) * (1.6 if k > 6 else 1)
            vs.append((math.cos(a) * c + 0.35 * (-z / 9) ** 2, math.sin(a) * c, zz))
    n = len(prof)
    for k in range(n - 1):
        for j in range(na):
            a, b = k * na, (k + 1) * na
            fs.append((a + j, a + (j + 1) % na, b + (j + 1) % na, b + j))
    fs.append(tuple((n - 1) * na + j for j in range(na)))
    rk = raw(vs, fs, 'rock', angle=28)
    paint(rk, surface('T_rock'), rock)
    A, B, C = lin(rock), lin(rock2), lin(deep)

    def strata(co, no, col):
        t = math.sin(co.z * 2.1 + noise.noise(co * 0.35) * 1.6)
        k = max(0, min(1, t * 1.6 - 0.3)) * 0.8
        g = max(0, min(1, (-co.z - 2) / 7))
        c = [A[i] + (B[i] - A[i]) * k for i in range(3)]
        return tuple((c[i] + (C[i] - c[i]) * g) * (1 + 0.22 * noise.noise(co * 1.1) + 0.16 * noise.cell(co * 0.9)) for i in range(3))
    shade(rk, strata)
    parts = [sn, rk]
    if ice:
        ic = []
        for j in range(74):
            a = rng.random() * math.tau
            c = _coast(a) * rng.uniform(0.955, 1.0)
            L = rng.choice((0.5, 0.7, 0.9, 1.3, 1.9)) * rng.uniform(0.7, 1.2)
            r = 0.075 + L * 0.055
            z0 = -1.05
            ic.append(lathe([(0.0, -L), (r * 0.3, -L * 0.66), (r * 0.72, -L * 0.3), (r, 0), (0.0, 0.25)], 8, (math.cos(a) * c, math.sin(a) * c, z0), name='icicle'))
        for j in range(7):                      # a few big ones on the lower ledges
            a = rng.random() * math.tau
            u, z = rng.choice(((0.88, -2.7), (0.78, -4.2)))
            L = rng.uniform(1.2, 2.2)
            ic.append(lathe([(0.0, -L), (0.05, -L * 0.6), (0.13, -L * 0.25), (0.2, 0), (0.0, 0.3)], 8, (math.cos(a) * R * u, math.sin(a) * R * u, z), name='icicle'))
        o = join(ic, 'icicles')
        P(o, 0xbfe4ff, 'ice')
        parts.append(o)
        _S['icicles'] = o
    # things that fell in and were never found
    for k, (a, z, u) in enumerate(((-82, -2.1, 0.965), (-38, -3.4, 0.9), (-104, -4.8, 0.79))):
        a = math.radians(a)
        c = _coast(a) * u
        loc = (math.cos(a) * c, math.sin(a) * c, z)
        rt = (0.3, 0.4 * (k - 1), a + math.pi / 2)
        if (k + seed) % 3 == 0:                 # somebody's Christmas of 1987
            b = [P(box(0.95, 0.95, 0.8, bevel=0.06), 0xd8344a), P(box(0.2, 1.0, 0.86, bevel=0.03), 0xf6c044), P(box(1.0, 0.2, 0.86, bevel=0.03), 0xf6c044)]
            parts.append(_put(join(b, 'fossil gift'), loc, rt))
        elif (k + seed) % 3 == 1:               # a candy cane fossil
            parts.append(_put(candy_cane(1.5, 0.13), loc, (0.5, 1.9, a + math.pi / 2)))
        else:                                   # a bone
            b = [cyl(0.1, 1.0, rot=(0, math.pi / 2, 0), seg=14)] + [ball(0.17, (sx * 0.52, 0, sz * 0.12), sub=2) for sx in (-1, 1) for sz in (-1, 1)]
            parts.append(_put(P(join(b, 'bone'), 0xf4ead4), loc, (0.2, 0.5, a + math.pi / 2)))
    return sn, rk


def _put(ob, loc, rot):
    ob.matrix_world = Matrix.Translation(loc) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X') @ ob.matrix_world
    return ob


def steps(points, gap=0.62, side=0.2, r=0.17, depth=0.13):
    """Footprints along a path, as dents for island()."""
    pts = [Vector((*p, 0)) for p in points]
    out, k, carry_ = [], 0, 0.0
    for a, b in zip(pts[:-1], pts[1:]):
        L = (b - a).length
        d = (b - a) / L
        t = carry_
        while t < L:
            q = a + d * t + Vector((-d.y, d.x, 0)) * (side if k % 2 else -side)
            out.append((q.x, q.y, r, depth))
            k += 1
            t += gap
        carry_ = t - L
    return out


def tracks(points, wide=0.9, r=0.13, depth=0.1):
    """Two runner tracks along a path."""
    return steps(points, 0.12, wide / 2, r, depth)


def scr(sx, sd):
    """Ground position by the picture: sx metres right of the middle, sd metres away from us."""
    a = math.radians(CAM_AZ)
    return (sx * math.cos(a) - sd * math.sin(a), sx * math.sin(a) + sd * math.cos(a))


def on(x, y, up=0.0):
    """A point on the snow."""
    return (x, y, ground(x, y) + up)


# ------------------------------------------------------------------ props every scene wants

def stripes(ob, a, b, n=8, twist=0.0, axis=2):
    """Paint stripes along an axis (object space), with twist for candy."""
    A, B = lin(a), lin(b)
    vs = [v.co[axis] for v in ob.data.vertices]
    z0, z1 = min(vs), max(vs)

    def f(co, no, col):
        o = [i for i in range(3) if i != axis]
        t = (co[axis] - z0) / max(1e-6, z1 - z0) * n + twist * math.atan2(co[o[1]], co[o[0]]) / math.tau
        return A if (t % 1) < 0.5 else B
    return shade(ob, f)


def candy_cane(h=3.0, r=0.2, loc=(0, 0, 0), yaw=0.0, a=0xe02a3c, b=0xfff6ee, turns=6):
    """A standing cane with a real spiral: painted along the sweep."""
    w = h * 0.2
    pts = [(0, 0, 0), (0, 0, h * 0.3), (0, 0, h * 0.62)] + [(w - w * math.cos(t), 0, h * 0.76 + w * 1.15 * math.sin(t)) for t in [i / 6 * math.pi for i in range(0, 7)]] + [(2 * w, 0, h * 0.68)]
    steps, seg = 110, 16
    o = tube(pts, r, seg, steps, name='cane')
    A, B = lin(a), lin(b)
    paint(o, surface('T_plain'), a)
    lay = o.data.color_attributes['Col'].data
    for p in o.data.polygons:
        if len(p.vertices) != 4:
            continue
        k = min(p.vertices[0], p.vertices[1], p.vertices[2], p.vertices[3])
        i = min(v // seg for v in p.vertices)
        js = [v % seg for v in p.vertices]
        j = max(js) if (0 in js and seg - 1 in js) else min(js)
        c = A if ((i / steps * turns * 2 + j / seg) % 1) < 0.5 else B
        for li in p.loop_indices:
            lay[li].color = (*c, 1)
    o.location, o.rotation_euler = loc, (0, 0, math.radians(yaw))
    return o


def gift(size=1.0, color=0xd8344a, ribbon=0xf6c044, loc=(0, 0, 0), yaw=0.0, h=0.8, rot=None, bow=True):
    s = size
    b = [P(box(s, s, s * h, (0, 0, s * h / 2), bevel=0.05 * s, seg=3), color), P(box(s * 1.06, s * 1.06, s * 0.16, (0, 0, s * h - s * 0.08), bevel=0.03 * s), color),
         P(box(s * 0.18, s * 1.09, s * h * 1.01, (0, 0, s * h / 2 + 0.006 * s), bevel=0.02 * s), ribbon), P(box(s * 1.09, s * 0.18, s * h * 1.01, (0, 0, s * h / 2 + 0.006 * s), bevel=0.02 * s), ribbon)]
    if bow:
        for sx in (-1, 1):
            t = torus(0.17 * s, 0.055 * s, (sx * 0.17 * s, 0, s * h + 0.1 * s), (math.pi / 2, 0, 0), 20, 8)
            t.scale = (1.15, 1, 0.72)
            t.rotation_euler = (math.pi / 2, sx * -0.35, 0)
            b.append(P(t, ribbon))
        b.append(P(ball(0.075 * s, (0, 0, s * h + 0.07 * s), sub=2), ribbon))
    return place(join(b, 'gift'), loc, yaw, 1, rot)


GIFTS = ((0xd8344a, 0xf6c044), (0x2f9a62, 0xfff2dc), (0x3a6ad8, 0xffd34d), (0xf2b441, 0xd8263a), (0x8a55c8, 0xffe3f0), (0xff6b9d, 0xfff6ee), (0x1fb0b6, 0xd8263a), (0xfaf3e6, 0xd8263a))


def gift_pile(loc, n, spread, seed=0, size=(0.6, 1.2)):
    rng = random.Random(seed)
    out = []
    spots = []
    for i in range(n):
        s = rng.uniform(*size)
        for _ in range(40):
            a, d = rng.random() * math.tau, spread * math.sqrt(rng.random())
            x, y = loc[0] + math.cos(a) * d, loc[1] + math.sin(a) * d
            hit = [q for q in spots if math.hypot(q[0] - x, q[1] - y) < (q[2] + s) * 0.56]
            if not hit:
                spots.append((x, y, s))
                c, r = GIFTS[rng.randrange(len(GIFTS))]
                out.append(gift(s, c, r, on(x, y, -0.05), rng.uniform(0, 90), rng.uniform(0.55, 1.0)))
                break
    return out


def tree(loc, h=6.0, kind=None, seed=0, yaw=None):
    """A snowy pine from the game."""
    rng = random.Random(seed)
    k = kind or rng.choice(('pine_a', 'pine_b'))
    H = {'pine_a': 8.8, 'pine_b': 6.4, 'pine_c': 3.5}[k]
    return use('pine', k, loc, rng.uniform(0, 360) if yaw is None else yaw, h / H)


def smoke(loc, size=0.8, n=5, rise=0.9, drift=(0.5, 0.2), color=0xf3f1f6, seed=0):
    """A column of cartoon smoke: soft balls fused into one body."""
    rng = random.Random(seed)
    b = []
    p = Vector(loc)
    for i in range(n):
        r = size * (0.42 + 0.17 * i)
        b.append(ball(r, tuple(p), sub=3))
        for _ in range(3):
            b.append(ball(r * rng.uniform(0.45, 0.65), tuple(p + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.6, 0.6))) * r * 0.75), sub=2))
        p += Vector((drift[0] * size * (1 + i * 0.15), drift[1] * size, rise * size * (1 + i * 0.1)))
    o = remesh(join(b, 'smoke'), size * 0.09, 6)
    m = bpy.data.materials.get('E_smoke')
    if m is None:
        m = surface('T_snow').copy()
        m.name = 'E_smoke'
        pr = next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED')
        pr.inputs['Subsurface Weight'].default_value = 0.6
        pr.inputs['Emission Color'].default_value = (*lin(0xdfe6ff), 1)
        pr.inputs['Emission Strength'].default_value = 0.12
    paint(o, m, color)
    return o


def flag(loc, w=1.6, h=1.0, color=0xd8263a, pole=4.0, yaw=0.0, wave=0.18, design=None, polecol=0xe9e2d6, r=0.06, seed=0):
    """A pole and a cloth that moves in the wind. design(u, v) -> 0xRRGGBB paints it."""
    nx, ny = 28, 14
    vs, fs = [], []
    for i in range(nx + 1):
        for j in range(ny + 1):
            u, v = i / nx, j / ny
            vs.append((u * w, math.sin(u * 5.2 + seed + v * 0.6) * wave * u ** 0.6, pole - h + v * h - 0.12 * u * h + 0.05 * math.sin(u * 6 + seed) * h))
    for i in range(nx):
        for j in range(ny):
            a = i * (ny + 1) + j
            fs.append((a, a + ny + 1, a + ny + 2, a + 1))
    c = raw(vs, fs, 'cloth', angle=180)
    c = mod(c, 'SOLIDIFY', thickness=0.04, offset=0)
    P(c, color)
    if design:
        lay = c.data.color_attributes['Col'].data
        for p in c.data.polygons:
            q = sum((c.data.vertices[v].co for v in p.vertices), Vector()) / len(p.vertices)
            u = q.x / w
            v = (q.z - pole + h + 0.12 * u * h - 0.05 * math.sin(u * 6 + seed) * h) / h
            k = lin(design(u, v))
            for li in p.loop_indices:
                lay[li].color = (*k, 1)
    parts = [c, P(cyl(r, pole + 0.15, (0, 0, pole / 2 + 0.07), seg=12), polecol), P(ball(r * 2.2, (0, 0, pole + 0.18), sub=2), 0xf6c044, 'gold')]
    return place(join(parts, 'flag'), loc, yaw)


def bulbs(points, r=0.11, colors=(0xff5a4a, 0xffd24a, 0x5adf7a, 0x5ab4ff, 0xff7ad0), every=0.75, sag=0.35, wire=0x2f3a34):
    """A string of lights through points, sagging between them."""
    parts, k = [], 0
    for a, b in zip(points[:-1], points[1:]):
        a, b = Vector(a), Vector(b)
        L = (b - a).length
        q = [a.lerp(b, t / 10) - Vector((0, 0, sag * 4 * (t / 10) * (1 - t / 10))) for t in range(11)]
        parts.append(P(tube(q, 0.028, 6, 20), wire))
        n = max(2, int(L / every))
        for i in range(n):
            t = (i + 0.5) / n
            p = a.lerp(b, t) - Vector((0, 0, sag * 4 * t * (1 - t) + r * 0.9))
            parts.append(P(uvball(r, tuple(p), (1, 1, 1.25), u=12, v=8), colors[k % len(colors)], 'bulb'))
            k += 1
    return join(parts, 'bulbs')


# ------------------------------------------------------------------ blueprint marks (3D points, drawn over everything as thin ink)

def trace(points, style='line', closed=False):
    """A construction line through 3D points. style: line, dash, center (dash-dot), thin."""
    p = [tuple(q) for q in points]
    _marks.append(dict(kind='path', style=style, pts=p + ([p[0]] if closed else [])))


def ring(center, r, axis=(0, 0, 1), style='dash', a0=0, a1=360, n=90):
    q = Vector(axis).to_track_quat('Z', 'Y')
    c = Vector(center)
    trace([c + q @ Vector((math.cos(math.radians(a0 + (a1 - a0) * i / n)) * r, math.sin(math.radians(a0 + (a1 - a0) * i / n)) * r, 0)) for i in range(n + 1)], style)


def dim(a, b, off):
    """A dimension line between two 3D points, shifted by the 3D vector `off`, with extension lines and arrowheads."""
    a, b, off = Vector(a), Vector(b), Vector(off)
    _marks.append(dict(kind='dim', a=tuple(a), b=tuple(b), a1=tuple(a + off), b1=tuple(b + off)))


def axis_cross(c, r):
    """A centre mark: two dash-dot lines on the ground."""
    c = Vector(c)
    trace([c - Vector((r, 0, 0)), c + Vector((r, 0, 0))], 'center')
    trace([c - Vector((0, r, 0)), c + Vector((0, r, 0))], 'center')


def standard_marks(top=None):
    """What every sheet carries: the width of the island, its depth, its axis."""
    right = Vector((math.cos(math.radians(CAM_AZ)), math.sin(math.radians(CAM_AZ)), 0))
    a, b = -right * R * 0.985, right * R * 0.985
    dim(a + Vector((0, 0, -1)), b + Vector((0, 0, -1)), Vector((0, 0, -8.6)))
    _marks.append(dict(kind='ticks'))


# ------------------------------------------------------------------ render

def _project(p):
    from bpy_extras.object_utils import world_to_camera_view
    v = world_to_camera_view(bpy.context.scene, bpy.context.scene.camera, Vector(p))
    return (v.x, 1 - v.y)


def _read(path):
    import OpenImageIO as oiio
    f = oiio.ImageInput.open(path)
    if f is None:
        raise RuntimeError(oiio.geterror())
    out, k = {}, 0
    while f.seek_subimage(k, 0):
        s = f.spec()
        px = f.read_image(k, 0, 0, s.nchannels, 'float')
        px = np.asarray(px).reshape(s.height, s.width, s.nchannels)
        for i, n in enumerate(s.channelnames):
            out[n] = px[..., i]
        k += 1
    f.close()
    return out


def finish(colour=True, lines=True):
    sc = bpy.context.scene
    n = _S['n']
    os.makedirs(SITE, exist_ok=True)
    bpy.context.view_layer.update()
    vis = [o for o in sc.objects if o.type == 'MESH']
    for i, o in enumerate(vis):
        o.pass_index = i + 1
    r = sc.render
    base = os.path.join(SITE, f'era-{n}')
    if colour:
        sc.cycles.samples = SAMPLES
        r.image_settings.media_type = 'IMAGE'
        r.image_settings.file_format = 'PNG'
        r.image_settings.color_mode = 'RGBA'
        r.image_settings.color_depth = '16'
        r.filepath = base + '.png'
        bpy.ops.render.render(write_still=True)
    if lines:
        k = 2
        r.resolution_x = r.resolution_y = SIZE * k
        vl = sc.view_layers[0]
        vl.use_pass_z = vl.use_pass_normal = vl.use_pass_object_index = vl.use_pass_material_index = vl.use_pass_diffuse_color = vl.use_pass_emit = True
        for i, m in enumerate(bpy.data.materials):
            m.pass_index = i + 1
            if not m.use_nodes:
                continue
            for q in m.node_tree.nodes:
                if q.type == 'BSDF_PRINCIPLED':
                    if q.inputs['Normal'].is_linked:
                        m.node_tree.links.remove(q.inputs['Normal'].links[0])
                    q.inputs['Metallic'].default_value = 0
                    for l in list(q.inputs['Metallic'].links):
                        m.node_tree.links.remove(l)
                    q.inputs['Transmission Weight'].default_value = 0
                    q.inputs['Subsurface Weight'].default_value = 0
                if m.name.startswith('E_T_') and q.type == 'MIX':
                    q.inputs[0].default_value = 0.0       # paint without the texture: no noise in the ink
        for o in vis:
            if o.get('ghost'):
                o.hide_render = True
        for o in sc.objects:
            if o.type == 'LIGHT':
                o.hide_render = True
        sc.cycles.samples = 1
        sc.cycles.use_denoising = False
        sc.cycles.use_adaptive_sampling = False
        sc.cycles.max_bounces = 0
        sc.cycles.pixel_filter_type = 'BOX'
        sc.cycles.filter_width = 0.01
        r.image_settings.media_type = 'MULTI_LAYER_IMAGE'
        r.image_settings.file_format = 'OPEN_EXR_MULTILAYER'
        r.image_settings.color_depth = '32'
        r.filepath = base + '.exr'
        bpy.ops.render.render(write_still=True)
        ch = _read(base + '.exr')

        def get(*names):
            for c in ch:
                if any(c.endswith(nm) for nm in names):
                    return ch[c]
            raise KeyError(str(names) + ' in ' + str(list(ch)))
        g = dict(
            nx=get('Normal.X'), ny=get('Normal.Y'), nz=get('Normal.Z'), z=get('Depth.Z', 'Depth.V'),
            ob=get('Object Index.X', 'IndexOB.X', 'IndexOB.V'), mat=get('Material Index.X', 'IndexMA.X', 'IndexMA.V'), a=get('Combined.A'),
            cr=get('Diffuse Color.R', 'DiffCol.R'), cg=get('Diffuse Color.G', 'DiffCol.G'), cb=get('Diffuse Color.B', 'DiffCol.B'),
            er=get('Emission.R', 'Emit.R'), eg=get('Emission.G', 'Emit.G'), eb=get('Emission.B', 'Emit.B'))
        np.savez(base + '.npz', **{k_: v.astype(np.float32) for k_, v in g.items()})
        os.remove(base + '.exr')
        r.resolution_x = r.resolution_y = SIZE
        out = []
        for m in _marks:
            if m['kind'] == 'path':
                out.append(dict(kind='path', style=m['style'], pts=[_project(p) for p in m['pts']]))
            elif m['kind'] == 'dim':
                out.append(dict(kind='dim', **{q: _project(m[q]) for q in ('a', 'b', 'a1', 'b1')}))
        soft = [i + 1 for i, o in enumerate(vis) if o.name.startswith(('snow', 'smoke'))]
        rock = [i + 1 for i, o in enumerate(vis) if o.name.startswith('rock')]
        with open(base + '.json', 'w') as f:
            json.dump(dict(marks=out, soft=soft, rock=rock, cam=[list(q) for q in sc.camera.matrix_world.to_3x3()]), f)
    print(f'NOTE era {n}: {len(vis)} objects, {sum(tri_count(o) for o in vis) // 1000}k triangles')


# ------------------------------------------------------------------ more builders shared by the scenes

def hold_gifts(a, n=3, size=1.1, seed=0, bones=('handL', 'handR')):
    """A swaying stack between somebody's hands."""
    rng = random.Random(seed)
    p = (a.at(bones[0]) + a.at(bones[1])) / 2
    yaw = math.degrees(math.atan2(a.ob.matrix_world[1][0], a.ob.matrix_world[0][0]))
    out, z, dx = [], p.z - size * 0.25, 0
    for i in range(n):
        s = size * (1 - 0.12 * i) * rng.uniform(0.92, 1.05)
        h = rng.uniform(0.55, 0.85)
        c, r = GIFTS[(seed + i * 3) % len(GIFTS)]
        out.append(gift(s, c, r, (p.x + dx, p.y, z), yaw + rng.uniform(-14, 14), h, bow=i == n - 1))
        z += s * h
        dx += rng.uniform(-0.1, 0.1)
    return out


def wear(a, bone, ob, off=(0, 0, 0), rot=(0, 0, 0)):
    """Fix a prop to a joint, in the character's own metres (x his left, -y forward, z up)."""
    bpy.context.view_layer.update()
    ob.matrix_world = a.frame(bone) @ Matrix.Translation(off) @ Matrix.Rotation(math.radians(rot[2]), 4, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 4, 'Y') @ Matrix.Rotation(math.radians(rot[0]), 4, 'X') @ ob.matrix_world
    return ob


def recolor(a, color, value=1.0, metal=0.0, everything=0.0, rough=None):
    """Repaint the red of a Santa suit: strong reds become `color`, skin and fur stay. everything = 0..1 pulls all the rest there too."""
    ob = a.ob
    for i, m in enumerate(ob.data.materials):
        if not m or not m.name.startswith('M_santa'):
            continue
        m = m.copy()
        ob.data.materials[i] = m
        nt = m.node_tree
        p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        s = p.inputs['Base Color']
        src = s.links[0].from_socket
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        sep.mode = 'HSV'
        nt.links.new(src, sep.inputs[0])

        def math_(op, x, y, clamp=False):
            q = nt.nodes.new('ShaderNodeMath')
            q.operation, q.use_clamp = op, clamp
            for k, v in enumerate((x, y)):
                if isinstance(v, (int, float)):
                    q.inputs[k].default_value = v
                else:
                    nt.links.new(v, q.inputs[k])
            return q.outputs[0]
        # distance of the hue from red, both ways round
        d = math_('ABSOLUTE', math_('SUBTRACT', math_('FRACT', math_('ADD', sep.outputs[0], 0.5), 0), 0.5), 0)
        red = math_('SUBTRACT', 1.0, math_('MULTIPLY', math_('SUBTRACT', d, 0.03), 60), True)
        sat = math_('MULTIPLY', math_('SUBTRACT', sep.outputs[1], 0.70), 9, True)
        f = math_('MAXIMUM', math_('MULTIPLY', red, sat), everything, True)
        c = lin(color)
        mul = nt.nodes.new('ShaderNodeVectorMath')
        mul.operation = 'SCALE'
        mul.inputs[0].default_value = c
        nt.links.new(math_('MULTIPLY', math_('POWER', sep.outputs[2], 0.7), 1.35 * value), mul.inputs[3])
        mx = nt.nodes.new('ShaderNodeMix')
        mx.data_type = 'RGBA'
        nt.links.new(f, mx.inputs[0])
        nt.links.new(src, mx.inputs[6])
        nt.links.new(mul.outputs[0], mx.inputs[7])
        nt.links.new(mx.outputs[2], s)
        if metal:
            for k in ('Metallic', 'Roughness'):
                for l in list(p.inputs[k].links):
                    nt.links.remove(l)
            p.inputs['Metallic'].default_value = metal
            p.inputs['Roughness'].default_value = rough if rough is not None else 0.3
    return a


def van(loc, yaw, scale, neon='neon'):
    """The van; its body and its sign are two nodes of one rig."""
    a = use('bld_van', 'van', loc, yaw, scale)
    b = use('bld_van', neon, loc, yaw, scale)
    return a, b


def letter(size=0.7, loc=(0, 0, 0), rot=(0, 0, 0), color=0xfff6e6, seal=0xd8263a):
    """An envelope: paper, a flap, a wax seal."""
    w, h, t = size, size * 0.66, size * 0.05
    b = [P(box(w, h, t, bevel=t * 0.4), color)]
    fl = raw([(-w / 2, h / 2, t * 0.55), (w / 2, h / 2, t * 0.55), (0, -h * 0.08, t * 0.95), (-w / 2, h / 2, t * 0.2), (w / 2, h / 2, t * 0.2), (0, -h * 0.08, t * 0.2)],
             [(0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], 'flap')
    b.append(P(fl, 0xe6d8c0))
    b.append(P(cyl(h * 0.13, t * 1.2, (0, -h * 0.06, t * 0.9), seg=16), seal))
    o = join(b, 'letter')
    return place(o, loc, 0, 1, rot)


def gear(r=1.0, teeth=10, t=0.3, loc=(0, 0, 0), rot=(0, 0, 0), color=0xf5b83a, kind='gold', hole=0.35, spokes=True):
    """A chunky gear lying flat."""
    pts = []
    for i in range(teeth):
        for k, rr in ((0.0, 0.84), (0.16, 1.0), (0.44, 1.0), (0.6, 0.84)):
            a = (i + k) / teeth * math.tau
            pts.append((math.cos(a) * r * rr, math.sin(a) * r * rr))
    o = slab(pts, t, bevel=min(0.05 * r, t * 0.3))
    o.rotation_euler = (math.pi / 2, 0, 0)
    apply(o)
    o = cut(o, cyl(r * hole, t * 3, seg=28))
    if spokes:
        for i in range(5):
            a = i / 5 * math.tau
            o = cut(o, cyl(r * 0.13, t * 3, (math.cos(a) * r * 0.58, math.sin(a) * r * 0.58, 0), seg=16))
    o = smooth(o)
    P(o, color, kind)
    return place(o, loc, 0, 1, rot)


def sign_board(design, w=1.5, h=1.15, pole=2.6, color=0xfff3dc, frame=0xb9763f):
    """A picket sign standing at the origin, facing the front; design: list of objects drawn on a board of w x h centred at 0,0 facing -Y."""
    b = [P(cyl(0.055, pole, (0, 0.02, pole / 2 - 0.3), seg=10), 0xc98d55, 'plank'), P(box(w, 0.09, h, (0, 0, pole - 0.3 + h * 0.3), bevel=0.05, seg=3), color)]
    bpy.context.view_layer.update()
    for d in design:
        d.data.transform(Matrix.Translation((0, -0.05, pole - 0.3 + h * 0.3)) @ d.matrix_world)
        d.matrix_world = Matrix.Identity(4)
        b.append(d)
    return join(b, 'sign')


def no_ring(r=0.48, color=0xd8263a, t=0.07):
    """The forbidden circle, facing front."""
    a = P(torus(r, t, rot=(math.pi / 2, 0, 0), seg=40, ring=8), color)
    b = P(box(r * 1.95, 0.09, t * 1.9, rot=(0, math.radians(45), 0), bevel=0.02), color)
    return [a, b]
