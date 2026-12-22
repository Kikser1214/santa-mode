/**
 * Shared toolkit for the hero assets: one "uber" material driven by vertex attributes
 * (colour, roughness, metalness, glow, fuzz), geometry helpers, and a tiny rig builder so each
 * character is a single skinned mesh (one draw call) made of many sculpted parts.
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type V3 = [number, number, number];

/** Surface description baked into vertices. c = sRGB hex, r = roughness, m = metalness, e = glow, f = fuzz (velvet/fur rim). */
export interface Paint {
  c: number;
  r?: number;
  m?: number;
  e?: number;
  f?: number;
}
export type Shade = (x: number, y: number, z: number, col: THREE.Color) => void;

// ---------------------------------------------------------------------------------------------
// noise
// ---------------------------------------------------------------------------------------------
function hash3(x: number, y: number, z: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
const sm = (t: number) => t * t * (3 - 2 * t);
/** Value noise, 0..1. */
export function noise3(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = sm(x - xi), v = sm(y - yi), w = sm(z - zi);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u), l(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u), v),
    l(l(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u), l(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u), v),
    w,
  );
}
/** Fractal noise, about -1..1. */
export function fbm(x: number, y: number, z: number, oct = 3): number {
  let a = 0.5, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * (noise3(x * f, y * f, z * f) * 2 - 1);
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return s / n;
}
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smoothstep = (a: number, b: number, x: number) => sm(clamp01((x - a) / (b - a)));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ---------------------------------------------------------------------------------------------
// geometry helpers (all return plain BufferGeometry with position + normal)
// ---------------------------------------------------------------------------------------------
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

/** Move / rotate (XYZ euler, radians) / scale a geometry in place. */
export function xf<T extends THREE.BufferGeometry>(g: T, pos?: V3 | null, rot?: V3 | null, scale?: V3 | number | null): T {
  _p.set(pos?.[0] ?? 0, pos?.[1] ?? 0, pos?.[2] ?? 0);
  _q.setFromEuler(_e.set(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0));
  if (typeof scale === 'number') _s.setScalar(scale);
  else _s.set(scale?.[0] ?? 1, scale?.[1] ?? 1, scale?.[2] ?? 1);
  g.applyMatrix4(_m.compose(_p, _q, _s));
  return g;
}

/** Ellipsoid. */
export function ball(r: number, at: V3 = [0, 0, 0], scale: V3 = [1, 1, 1], w = 12, h = 8): THREE.BufferGeometry {
  return xf(new THREE.SphereGeometry(r, w, h), at, null, scale);
}

/** Merge duplicate vertices and rebuild smooth normals (drops uv). */
export function weld(g: THREE.BufferGeometry, tol = 1e-4): THREE.BufferGeometry {
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const out = mergeVertices(g, tol);
  out.computeVertexNormals();
  return out;
}

/** Push vertices along their normals with fractal noise: fur, lumps, cloth sag. */
export function lumpy(g: THREE.BufferGeometry, amp: number, freq: number, seed = 0, oct = 3): THREE.BufferGeometry {
  if (!g.attributes.normal) g.computeVertexNormals();
  const out = weld(g);
  const p = out.attributes.position as THREE.BufferAttribute;
  const n = out.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = amp * fbm(x * freq + seed * 7.13, y * freq + seed * 3.7, z * freq - seed * 5.1, oct);
    p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
  }
  out.computeVertexNormals();
  return out;
}

/** Arbitrary vertex warp, then smooth normals again. */
export function warp(g: THREE.BufferGeometry, fn: (v: THREE.Vector3) => void, reweld = true): THREE.BufferGeometry {
  const out = reweld ? weld(g) : g;
  const p = out.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    fn(v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  out.computeVertexNormals();
  return out;
}

/** Lathe around Y from [radius, y] pairs listed bottom to top. `smooth` resamples through a spline. */
export function lathe(pts: [number, number][], seg = 24, smooth = 0): THREE.BufferGeometry {
  let v = pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y));
  if (smooth > 0) v = new THREE.SplineCurve(v).getPoints(smooth).map((q) => new THREE.Vector2(Math.max(q.x, 0.0001), q.y));
  return new THREE.LatheGeometry(v, seg);
}

/** Tapered capsule from a to b. */
export function limb(a: V3, b: V3, ra: number, rb = ra, radial = 12, cap = 4): THREE.BufferGeometry {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const L = A.distanceTo(B);
  const pts: THREE.Vector2[] = [];
  for (let k = 0; k <= cap; k++) {
    const t = -Math.PI / 2 + (k / cap) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(ra * Math.cos(t), 0.0001), ra * Math.sin(t)));
  }
  for (let k = 0; k <= cap; k++) {
    const t = (k / cap) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(rb * Math.cos(t), 0.0001), L + rb * Math.sin(t)));
  }
  const g = new THREE.LatheGeometry(pts, radial);
  _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  g.applyMatrix4(_m.compose(A, _q, _s.set(1, 1, 1)));
  return g;
}

export interface TubeOpts {
  radial?: number;
  seg?: number;
  closed?: boolean;
  /** Reference "up" so the cross-section does not twist (straps, trims). */
  up?: V3;
  /** Cross-section scale across (sx) and along `up` (sy). */
  sx?: number;
  sy?: number;
  caps?: boolean;
  /** Straight segments instead of a spline. */
  linear?: boolean;
}
/** Tube with a radius that can vary along its length (u = 0..1). */
export function tube(pts: V3[], radius: number | ((u: number) => number), o: TubeOpts = {}): THREE.BufferGeometry {
  const radial = o.radial ?? 8;
  const closed = o.closed ?? false;
  const seg = o.seg ?? Math.max(4, (pts.length - 1) * 4);
  const vs = pts.map((p) => new THREE.Vector3(...p));
  const curve = o.linear
    ? (() => {
        const cp = new THREE.CurvePath<THREE.Vector3>();
        for (let i = 0; i < vs.length - 1; i++) cp.add(new THREE.LineCurve3(vs[i], vs[i + 1]));
        return cp as unknown as THREE.Curve<THREE.Vector3>;
      })()
    : new THREE.CatmullRomCurve3(vs, closed, 'centripetal');
  const rf = typeof radius === 'number' ? () => radius : radius;
  const rings = closed ? seg : seg + 1;
  const pos: number[] = [];
  const idx: number[] = [];
  const P = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3();
  const up = o.up ? new THREE.Vector3(...o.up).normalize() : null;
  const frames = up ? null : curve.computeFrenetFrames(seg, closed);
  for (let i = 0; i < rings; i++) {
    const u = i / seg;
    curve.getPointAt(Math.min(u, 1), P);
    if (up) {
      curve.getTangentAt(Math.min(u, 1), T);
      B.crossVectors(T, up);
      if (B.lengthSq() < 1e-6) B.set(1, 0, 0);
      B.normalize();
      N.crossVectors(B, T).normalize();
    } else {
      N.copy(frames!.normals[i]);
      B.copy(frames!.binormals[i]);
    }
    const r = rf(u);
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const cx = Math.cos(a) * r * (o.sx ?? 1), cy = Math.sin(a) * r * (o.sy ?? 1);
      pos.push(P.x + B.x * cx + N.x * cy, P.y + B.y * cx + N.y * cy, P.z + B.z * cx + N.z * cy);
    }
  }
  const segs = closed ? rings : rings - 1;
  for (let i = 0; i < segs; i++) {
    const i2 = (i + 1) % rings;
    for (let j = 0; j < radial; j++) {
      const j2 = (j + 1) % radial;
      const a = i * radial + j, b = i * radial + j2, c = i2 * radial + j, d = i2 * radial + j2;
      idx.push(a, c, b, b, c, d);
    }
  }
  if (!closed && (o.caps ?? true)) {
    for (const end of [0, rings - 1]) {
      curve.getPointAt(end === 0 ? 0 : 1, P);
      const ci = pos.length / 3;
      pos.push(P.x, P.y, P.z);
      for (let j = 0; j < radial; j++) {
        const a = end * radial + j, b = end * radial + ((j + 1) % radial);
        if (end === 0) idx.push(ci, a, b);
        else idx.push(ci, b, a);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Torus whose hole axis points along `axis`. */
export function ring(at: V3, axis: V3, R: number, r: number, tubular = 20, radial = 8): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(R, r, radial, tubular);
  _q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...axis).normalize());
  g.applyMatrix4(_m.compose(_p.set(...at), _q, _s.set(1, 1, 1)));
  return g;
}

export function rbox(w: number, h: number, d: number, r: number, seg = 3): THREE.BufferGeometry {
  return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2));
}

/** Extrude a 2D shape (in XY) along Z, centred on Z, with a small bevel. */
export function extrude(shape: THREE.Shape, depth: number, bevel = 0.01, bevelSeg = 2, curveSeg = 10): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(depth - bevel * 2, 0.0001),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: bevelSeg,
    curveSegments: curveSeg,
  });
  g.translate(0, 0, -Math.max(depth - bevel * 2, 0.0001) / 2);
  g.clearGroups();
  return g;
}

/** Mirror across the YZ plane (x -> -x) with correct winding. */
export function mirrorX(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  g.scale(-1, 1, 1);
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name] as THREE.BufferAttribute;
    const n = a.itemSize;
    const arr = a.array as unknown as number[];
    for (let i = 0; i < a.count; i += 3) {
      for (let k = 0; k < n; k++) {
        const t = arr[(i + 1) * n + k];
        arr[(i + 1) * n + k] = arr[(i + 2) * n + k];
        arr[(i + 2) * n + k] = t;
      }
    }
  }
  return g;
}

// ---------------------------------------------------------------------------------------------
// painting, skinning, merging
// ---------------------------------------------------------------------------------------------
const _col = new THREE.Color();

/** Bake a Paint (and bone binding) into a geometry so it can be merged with the others. */
export function paint(geo: THREE.BufferGeometry, p: Paint, bone = 0, shade?: Shade, skinned = true): THREE.BufferGeometry {
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.clearGroups();
  for (const name of Object.keys(g.attributes)) {
    if (!['position', 'normal', 'skinIndex', 'skinWeight'].includes(name)) g.deleteAttribute(name);
  }
  const pos = g.attributes.position as THREE.BufferAttribute;
  const n = pos.count;
  const color = new Float32Array(n * 3);
  const rmef = new Float32Array(n * 4);
  _col.set(p.c);
  for (let i = 0; i < n; i++) {
    if (shade) {
      _col.set(p.c);
      shade(pos.getX(i), pos.getY(i), pos.getZ(i), _col);
    }
    color[i * 3] = _col.r;
    color[i * 3 + 1] = _col.g;
    color[i * 3 + 2] = _col.b;
    rmef[i * 4] = p.r ?? 0.8;
    rmef[i * 4 + 1] = p.m ?? 0;
    rmef[i * 4 + 2] = p.e ?? 0;
    rmef[i * 4 + 3] = p.f ?? 0;
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('rmef', new THREE.BufferAttribute(rmef, 4));
  if (skinned) {
    if (!g.attributes.skinIndex) {
      const si = new Uint16Array(n * 4);
      const sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        si[i * 4] = bone;
        sw[i * 4] = 1;
      }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    }
  } else {
    g.deleteAttribute('skinIndex');
    g.deleteAttribute('skinWeight');
  }
  return g;
}

/** Bind each vertex to two bones: fn returns [boneA, boneB, weightOfB]. Call before `paint`. */
export function skin2(g: THREE.BufferGeometry, fn: (x: number, y: number, z: number) => [number, number, number]): THREE.BufferGeometry {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const n = pos.count;
  const si = new Uint16Array(n * 4);
  const sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const [a, b, w] = fn(pos.getX(i), pos.getY(i), pos.getZ(i));
    si[i * 4] = a;
    si[i * 4 + 1] = b;
    sw[i * 4] = 1 - w;
    sw[i * 4 + 1] = w;
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return g;
}

/** Collects painted parts and merges them into one geometry. */
export class Builder {
  private parts: THREE.BufferGeometry[] = [];
  constructor(private skinned = true) {}
  add(geo: THREE.BufferGeometry, p: Paint, bone = 0, shade?: Shade): this {
    this.parts.push(paint(geo, p, bone, shade, this.skinned));
    return this;
  }
  /** Add a part and its mirror image across X (bones given for each side). */
  pair(geo: THREE.BufferGeometry, p: Paint, boneL = 0, boneR = boneL, shade?: Shade): this {
    const mir = mirrorX(geo);
    this.add(geo, p, boneL, shade);
    this.add(mir, p, boneR, shade);
    return this;
  }
  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/** Bones laid out in bind space with identity rotations, so authoring is all in model space. */
export class Rig {
  bones: THREE.Bone[] = [];
  private abs: THREE.Vector3[] = [];
  private ids: Record<string, number> = {};
  private roots: THREE.Bone[] = [];

  bone(name: string, parent: string | null, x: number, y: number, z: number): number {
    const b = new THREE.Bone();
    b.name = name;
    const a = new THREE.Vector3(x, y, z);
    if (parent === null) {
      b.position.copy(a);
      this.roots.push(b);
    } else {
      const pi = this.ids[parent];
      b.position.copy(a).sub(this.abs[pi]);
      this.bones[pi].add(b);
    }
    this.ids[name] = this.bones.length;
    this.bones.push(b);
    this.abs.push(a);
    return this.bones.length - 1;
  }
  /** Bone index by name. */
  i(name: string): number {
    const v = this.ids[name];
    if (v === undefined) throw new Error(`no bone ${name}`);
    return v;
  }
  /** Bind-space position of a bone. */
  at(name: string): V3 {
    const a = this.abs[this.i(name)];
    return [a.x, a.y, a.z];
  }
  get(name: string): THREE.Bone {
    return this.bones[this.i(name)];
  }
  /** An empty object that follows a bone, placed at a bind-space position. */
  anchor(bone: string, x: number, y: number, z: number): THREE.Object3D {
    const o = new THREE.Object3D();
    o.position.set(x, y, z).sub(this.abs[this.i(bone)]);
    this.get(bone).add(o);
    return o;
  }
  /** Parent a normal object to a bone, keeping its bind-space placement. */
  attach(bone: string, obj: THREE.Object3D): void {
    obj.position.sub(this.abs[this.i(bone)]);
    this.get(bone).add(obj);
  }
  mesh(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.SkinnedMesh {
    const mesh = new THREE.SkinnedMesh(geo, mat);
    for (const r of this.roots) if (!r.parent) mesh.add(r);
    mesh.bind(new THREE.Skeleton(this.bones));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }
  /** A second skinned mesh sharing the same skeleton (e.g. a different material). */
  extra(geo: THREE.BufferGeometry, mat: THREE.Material, first: THREE.SkinnedMesh): THREE.SkinnedMesh {
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.bind(first.skeleton, first.bindMatrix);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }
}

// ---------------------------------------------------------------------------------------------
// material
// ---------------------------------------------------------------------------------------------
let _env: THREE.DataTexture | null = null;
/**
 * A small synthetic night environment (cold sky, a cool key "softbox", warm city glow at the
 * horizon) used only for reflections on the hero models, so gold and lacquer always have
 * something to reflect whatever the scene lighting is. It is dark on average, so it adds almost
 * no ambient light.
 */
export function heroEnv(): THREE.DataTexture {
  if (_env) return _env;
  const w = 128, h = 64;
  const data = new Uint16Array(w * h * 4);
  const dir = new THREE.Vector3();
  const blob = (d: THREE.Vector3, az: number, el: number, size: number) => {
    const bx = Math.cos(el) * Math.sin(az), by = Math.sin(el), bz = Math.cos(el) * Math.cos(az);
    const c = d.x * bx + d.y * by + d.z * bz;
    return smoothstep(Math.cos(size), Math.cos(size * 0.45), c);
  };
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const az = (i / w) * Math.PI * 2;
      const el = (0.5 - (j + 0.5) / h) * Math.PI; // +pi/2 at the top row
      dir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
      let r: number, g: number, b: number;
      if (dir.y >= 0) {
        const k = Math.pow(1 - dir.y, 2.2);
        r = lerp(0.012, 0.05, k);
        g = lerp(0.022, 0.085, k);
        b = lerp(0.06, 0.2, k);
      } else {
        const k = Math.pow(1 + dir.y, 3);
        r = lerp(0.015, 0.05, k);
        g = lerp(0.02, 0.065, k);
        b = lerp(0.035, 0.12, k);
      }
      // warm city glow hugging the horizon, broken up around the compass
      const band = Math.exp(-Math.pow((el + 0.04) / 0.1, 2));
      const lights = 0.35 + 0.65 * noise3(az * 5.1, 3.3, 1.7) * noise3(az * 17.3, 9.1, 4.2) * 2.2;
      r += band * lights * 1.5;
      g += band * lights * 0.78;
      b += band * lights * 0.3;
      // cool key softbox high front-right, softer fill back-left, small warm kicker
      const key = blob(dir, 0.75, 0.85, 0.36);
      r += key * 3.2; g += key * 3.6; b += key * 4.4;
      const fill = blob(dir, -2.3, 0.5, 0.55);
      r += fill * 0.5; g += fill * 0.65; b += fill * 0.95;
      const kick = blob(dir, 2.6, 0.12, 0.22);
      r += kick * 2.4; g += kick * 1.4; b += kick * 0.6;
      const o = (j * w + i) * 4;
      data[o] = THREE.DataUtils.toHalfFloat(r);
      data[o + 1] = THREE.DataUtils.toHalfFloat(g);
      data[o + 2] = THREE.DataUtils.toHalfFloat(b);
      data[o + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  _env = tex;
  return tex;
}

function uberise<T extends THREE.MeshStandardMaterial>(m: T, key: string): T {
  m.vertexColors = true;
  m.roughness = 1;
  m.metalness = 1;
  m.envMap = heroEnv();
  m.envMapIntensity = 1;
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 rmef;\nvarying vec4 vRmef;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRmef = rmef;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vRmef;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vRmef.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vRmef.y;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vRmef.z;
        {
          float fz = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.2);
          diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.7 + 0.03, vec3(1.0)), vRmef.w * fz);
        }`,
      );
  };
  m.customProgramCacheKey = () => key;
  return m;
}

let _uber: THREE.MeshStandardMaterial | null = null;
let _lacquer: THREE.MeshPhysicalMaterial | null = null;
/** The one material every hero mesh shares. Surface properties live in vertex attributes. */
export function uberMaterial(): THREE.MeshStandardMaterial {
  return (_uber ??= uberise(new THREE.MeshStandardMaterial(), 'hero-uber'));
}
/** Same, with a clear coat on top: the sleigh's lacquered panels. */
export function lacquerMaterial(): THREE.MeshPhysicalMaterial {
  return (_lacquer ??= uberise(new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.08 }), 'hero-lacquer'));
}

// ---------------------------------------------------------------------------------------------
// palette
// ---------------------------------------------------------------------------------------------
export const PAL = {
  suit: { c: 0xb5152a, r: 0.78, f: 0.7 } as Paint,
  suitBad: { c: 0x4a0d19, r: 0.7, f: 0.6 } as Paint,
  fur: { c: 0xf1f0ec, r: 1, f: 0.9 } as Paint,
  furBad: { c: 0xc9c2b6, r: 1, f: 0.8 } as Paint,
  beard: { c: 0xe9e6df, r: 0.95, f: 0.7 } as Paint,
  skin: { c: 0xd49a7e, r: 0.62, f: 0.25 } as Paint,
  blush: { c: 0xc8705c, r: 0.55, f: 0.2 } as Paint,
  leather: { c: 0x17120f, r: 0.38 } as Paint,
  sole: { c: 0x2a1c12, r: 0.8 } as Paint,
  gold: { c: 0xf2b441, r: 0.26, m: 1 } as Paint,
  goldDull: { c: 0xd89a32, r: 0.42, m: 1 } as Paint,
  pine: { c: 0x2a6b4f, r: 0.85, f: 0.6 } as Paint,
  eyeWhite: { c: 0xeee6dc, r: 0.3 } as Paint,
  eyeDark: { c: 0x120c0a, r: 0.12 } as Paint,
};

/** Frame-rate independent approach of `cur` toward `target`. */
export function damp(cur: number, target: number, rate: number, dt: number): number {
  return cur + (target - cur) * (1 - Math.exp(-rate * dt));
}
