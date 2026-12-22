"""
Helpers for the animals (art/life_dog.py, art/life_critters.py): clay parts in game coordinates, fur that
follows a flow field, envelope skinning, and a pose sheet to check the skinning before the game sees it.
Built on hero.py (numpy sculpting, atlas bake) and kit.py.
"""
import hero
from hero import *


def B(r, at, s=(1, 1, 1), rot=(0, 0, 0), sub=3):
    """A ball at a game-space point. s = (across, up, along the nose). rot in Blender axes."""
    return ball(r, P(*at), (s[0], s[2], s[1]), rot, sub=sub)


def TB(points, r, seg=14, steps=20):
    """A tube through game-space points; r = number or fn(u)."""
    return tube([P(*p) for p in points], r, seg=seg, steps=steps)


def unit(v):
    v = np.asarray(v, np.float64)
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def gdir(x, y, z):
    """Game-space direction arrays -> Blender (n, 3)."""
    x, y, z = np.broadcast_arrays(np.asarray(x, np.float64), np.asarray(y, np.float64), np.asarray(z, np.float64))
    return np.stack([x, -z, y], -1)


def fur(base, count, size, flow, keep=None, seed=0, voxel=0.006, relax=2, stretch=2.4, stand=0.35, sub=2):
    """
    Clumps of fur like a stop-motion puppet's: `count` drops lie along flow(x, y, z) -> (n, 3) game direction,
    standing off the skin by `stand`. size: number or fn(x, y, z) -> radius. keep: fn -> 0..1 chance of a clump.
    """
    apply(base)
    pts, nor = scatter(base, count, seed)
    rng = np.random.default_rng(seed + 5)
    x, y, z = game(pts)
    if keep is not None:
        ok = rng.random(len(pts)) < keep(x, y, z)
        pts, nor, x, y, z = pts[ok], nor[ok], x[ok], y[ok], z[ok]
    n = len(pts)
    f = flow(x, y, z)
    f = unit(gdir(f[:, 0], f[:, 1], f[:, 2]))
    f = unit(f - nor * (f * nor).sum(1, keepdims=True) * 0.9)
    ax = unit(f + nor * stand + rng.normal(0, 0.16, (n, 3)))
    r = (size(x, y, z) if callable(size) else size) * rng.uniform(0.7, 1.35, n)
    st = stretch * rng.uniform(0.8, 1.3, n)
    c = pts + ax * (r * st * 0.45)[:, None] - nor * (r * 0.3)[:, None]
    # drops: fat at the root, thin at the tip
    tv, tf = hero._ico_arrays(sub)
    ref = np.where(np.abs(ax[:, 2:3]) < 0.9, np.array([[0.0, 0, 1]]), np.array([[1.0, 0, 0]]))
    u = unit(np.cross(ref, ax))
    v = np.cross(ax, u)
    taper = 1 - 0.62 * (tv[:, 2] * 0.5 + 0.5) ** 1.2
    V = (c[:, None, :] + u[:, None, :] * (tv[None, :, 0:1] * taper[None, :, None] * r[:, None, None])
         + v[:, None, :] * (tv[None, :, 1:2] * taper[None, :, None] * r[:, None, None])
         + ax[:, None, :] * (tv[None, :, 2:3] * (r * st)[:, None, None]))
    F = tf[None] + (np.arange(n) * len(tv))[:, None, None]
    ob = join([base, mesh_from(V.reshape(-1, 3), F.reshape(-1, 3), 'clumps')], base.name)
    return remesh(ob, voxel, relax, 0.5) if voxel else ob


def seg_dist(p, a, b):
    """Distance of (n, 3) points from a segment."""
    a, b = np.asarray(a, np.float64), np.asarray(b, np.float64)
    d = b - a
    t = np.clip(((p - a) @ d) / max(1e-12, d @ d), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * d, axis=1)


def envelope(ob, segs, power=7.0, keep=4, limit=None):
    """
    Skin weights from distance: segs = [(bone, game a, game b, radius)]. The bone whose capsule a vertex sits
    deepest in wins, with a soft hand-over. limit: fn(bone, x, y, z) -> 0..1 to forbid regions.
    """
    apply(ob)
    co = vco(ob)
    x, y, z = game(co)
    g = np.stack([x, y, z], -1)
    names = []
    W = []
    for bone, a, b, r in segs:
        w = (seg_dist(g, a, b) / r + 0.05) ** -power
        if limit is not None:
            w = w * limit(bone, x, y, z)
        if bone in names:
            W[names.index(bone)] = np.maximum(W[names.index(bone)], w)
        else:
            names.append(bone)
            W.append(w)
    W = np.stack(W, 1)
    top = np.sort(W, 1)[:, -keep][:, None] if W.shape[1] > keep else 0
    W = np.where(W >= top, W, 0)
    W /= W.sum(1, keepdims=True)
    W[W < 0.02] = 0
    W /= W.sum(1, keepdims=True)
    ob.vertex_groups.clear()
    for j, n in enumerate(names):
        vg = None
        for i in np.nonzero(W[:, j])[0]:
            vg = vg or ob.vertex_groups.new(name=n)
            vg.add([int(i)], float(W[i, j]), 'REPLACE')
    return ob


def rigid(ob, bone):
    apply(ob)
    ob.vertex_groups.clear()
    ob.vertex_groups.new(name=bone).add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')
    return ob


def pose(rig, angles):
    """angles: {bone: (rx, ry, rz)} in GAME axes and order XYZ like three.js, optional 'bone.p' offset, 'bone.s' scale."""
    from mathutils import Euler, Quaternion
    C = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))        # game -> Blender
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
        pb.location = (0, 0, 0)
        pb.scale = (1, 1, 1)
    for k, v in angles.items():
        name, _, what = k.partition('.')
        pb = rig.pose.bones[name]
        rest = pb.bone.matrix_local.to_3x3()
        if what == 'p':
            pb.location = rest.inverted() @ (C @ Vector(v))
        elif what == 's':
            pb.scale = (v[0], v[1], v[2]) if hasattr(v, '__len__') else (v, v, v)
        else:
            # three.js euler 'XYZ' = Rx Ry Rz applied to column vectors
            R = Matrix.Rotation(v[0], 3, 'X') @ Matrix.Rotation(v[1], 3, 'Y') @ Matrix.Rotation(v[2], 3, 'Z')
            Rb = C @ R @ C.transposed()
            pb.rotation_quaternion = (rest.inverted() @ Rb @ rest).to_quaternion()
    bpy.context.view_layer.update()


def sheet_of(files, name, res, cols=3):
    """Tile saved PNGs into shots/art/<name>.png and delete them."""
    rows = math.ceil(len(files) / cols)
    out = np.zeros((rows * res, cols * res, 4), np.float32)
    for i, f in enumerate(files):
        im = bpy.data.images.load(f)
        px = np.empty(res * res * 4, np.float32)
        im.pixels.foreach_get(px)
        r, c = rows - 1 - i // cols, i % cols
        out[r * res:(r + 1) * res, c * res:(c + 1) * res] = px.reshape(res, res, 4)
        bpy.data.images.remove(im)
        os.remove(f)
    im = bpy.data.images.new('sheet', cols * res, rows * res)
    im.pixels.foreach_set(out.ravel())
    im.filepath_raw = os.path.join(kit.SHOTS, name + '.png')
    im.file_format = 'PNG'
    im.save()
    print(f'PREVIEW shots/art/{name}.png', flush=True)


def poses_sheet(name, rig, obs, poses, res=420, view=(-40, 16), cols=3, dist=1.0):
    files = []
    for i, (label, ang) in enumerate(poses):
        pose(rig, ang)
        preview(f'_{name}_{i}', obs, views=(view,), res=res, samples=24, dist=dist)
        files.append(os.path.join(kit.SHOTS, f'_{name}_{i}.png'))
    pose(rig, {})
    sheet_of(files, name, res, cols)


def bake_apart(parts, loners=(), **kw):
    """bake_parts one by one: no other light model in the way, and parts named in `loners` (eyelids, things in the
    mouth) neither shade anything else nor get shaded."""
    out = None
    everything = [(lo, his) for lo, his, _ in parts]
    for lo, his, cage in parts:
        alone = lo.name.split('.')[0] in loners
        for l2, h2 in everything:
            me = l2 is lo
            l2.hide_render = not me
            for h in h2:
                h.hide_render = not me and (alone or l2.name.split('.')[0] in loners)
        got = bake_parts([(lo, his, cage)], **kw)
        if out is None:
            out = got
        else:
            m = got['mask']
            for k in out:
                if k == 'mask':
                    out[k] = out[k] | m
                else:
                    out[k][m] = got[k][m]
    for l2, h2 in everything:
        l2.hide_render = False
        for h in h2:
            h.hide_render = False
    return out
