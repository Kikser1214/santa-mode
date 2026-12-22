/**
 * North Pole kit: shared materials, procedural textures and a small geometry builder that merges
 * everything by material so a whole building ends up as a handful of draw calls.
 *
 * Buckets (one shared material each, most of them vertex-coloured):
 *   paint  matte painted surfaces        wood   plank texture       brick  brick texture
 *   roof   slate tile texture            metal  steel / brass       snow   snow caps and drifts
 *   glass  transparent glass             rock   flat-shaded ice     glow   HDR emissive (unlit)
 *   pool   additive light pools on the ground
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { additiveFog, createSnowMaterial } from '../../render';

// ------------------------------------------------------------------ palette

export const C = {
  night: 0x0b1430,
  deep: 0x1a2550,
  snow: 0xdfe9f5,
  snowShade: 0xb9cbe6,
  red: 0xc2182b,
  gold: 0xf2b441,
  pine: 0x1e4d3a,
  warm: 0xffc46b,
  amber: 0xff9a3c,
  magenta: 0xff3d81,
  cyan: 0x3df2ff,
  green: 0x35e07a,
  chartRed: 0xff4d5a,
  violet: 0x9b6bff,
  cream: 0xf1e3c4,
  iron: 0x2a2f3c,
  steel: 0x7c8799,
  brass: 0xc9963a,
  woodDark: 0x4a2f1f,
  wood: 0x7a5230,
  woodLight: 0xa8763f,
  stone: 0x5b6477,
  black: 0x12141b,
} as const;

export type Bucket = 'paint' | 'wood' | 'brick' | 'roof' | 'metal' | 'snow' | 'glass' | 'rock' | 'glow' | 'pool';
export type Col = number | THREE.Color;

/** HDR colour for the glow bucket: `hdr(C.warm, 2)` is twice as bright as plain warm. */
export function hdr(hex: number, k = 1.8): THREE.Color {
  return new THREE.Color(hex).multiplyScalar(k);
}

/** Mix two colours (0 = a, 1 = b). */
export function mix(a: number, b: number, k: number): THREE.Color {
  return new THREE.Color(a).lerp(new THREE.Color(b), k);
}

// ------------------------------------------------------------------ textures

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = true): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d')!;
  draw(g, size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Tiny deterministic generator for texture noise (textures must not depend on Math.random). */
function lcg(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

const grey = (v: number) => {
  const c = Math.max(0, Math.min(255, Math.round(v * 255)));
  return `rgb(${c},${c},${c})`;
};

function plankTexture() {
  return canvasTex(256, (g, s) => {
    const r = lcg(11);
    const n = 8;
    const bw = s / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = grey(0.8 + r() * 0.2);
      g.fillRect(i * bw, 0, bw, s);
      for (let k = 0; k < 14; k++) {
        g.fillStyle = `rgba(40,25,10,${0.03 + r() * 0.06})`;
        g.fillRect(i * bw + r() * bw, 0, 1 + r() * 1.5, s);
      }
      g.fillStyle = 'rgba(20,12,6,0.55)';
      g.fillRect(i * bw, 0, 2, s);
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(i * bw + 2, 0, 1, s);
      const jy = Math.floor(r() * s);
      g.fillStyle = 'rgba(20,12,6,0.45)';
      g.fillRect(i * bw, jy, bw, 2);
      g.fillStyle = 'rgba(15,10,6,0.6)';
      g.fillRect(i * bw + bw * 0.5 - 1, (jy + 6) % s, 2, 2);
      g.fillRect(i * bw + bw * 0.5 - 1, (jy + s - 8) % s, 2, 2);
    }
  });
}

function brickTexture() {
  return canvasTex(256, (g, s) => {
    const r = lcg(23);
    g.fillStyle = grey(0.5);
    g.fillRect(0, 0, s, s);
    const rows = 4;
    const bh = s / rows;
    const bw = s / 2;
    for (let j = 0; j < rows; j++) {
      for (let i = -1; i < 2; i++) {
        const x = i * bw + (j % 2 ? bw / 2 : 0);
        g.fillStyle = grey(0.78 + r() * 0.22);
        g.beginPath();
        g.roundRect(x + 3, j * bh + 3, bw - 6, bh - 6, 5);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.10)';
        g.fillRect(x + 5, j * bh + 4, bw - 10, 3);
      }
    }
  });
}

function tileTexture() {
  return canvasTex(256, (g, s) => {
    const r = lcg(37);
    g.fillStyle = grey(0.45);
    g.fillRect(0, 0, s, s);
    const n = 4;
    const c = s / n;
    for (let j = 0; j < n; j++) {
      for (let i = -1; i < n + 1; i++) {
        const x = i * c + (j % 2 ? c / 2 : 0);
        g.fillStyle = grey(0.8 + r() * 0.2);
        g.beginPath();
        g.roundRect(x + 2, j * c + 2, c - 4, c - 4, 7);
        g.fill();
      }
    }
  });
}

function poolTexture() {
  return canvasTex(
    128,
    (g, s) => {
      const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(0.25, '#9a9a9a');
      gr.addColorStop(0.6, '#2c2c2c');
      gr.addColorStop(1, '#000000');
      g.fillStyle = gr;
      g.fillRect(0, 0, s, s);
    },
    false,
  );
}

// ------------------------------------------------------------------ materials

export interface KitMaterials {
  paint: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  snow: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  rock: THREE.MeshStandardMaterial;
  glow: THREE.MeshBasicMaterial;
  glowOff: THREE.MeshStandardMaterial;
  pool: THREE.MeshBasicMaterial;
  smoke: THREE.MeshStandardMaterial;
}

let _mats: KitMaterials | null = null;

/** Module-level shared materials (created on first use). */
export function mats(): KitMaterials {
  if (_mats) return _mats;
  const planks = plankTexture();
  const bricks = brickTexture();
  const tiles = tileTexture();
  // the house snow (sparkle + world-space variation), so roofs match the ground
  const snowMat = createSnowMaterial({ color: 0xffffff });
  snowMat.vertexColors = true;
  _mats = {
    paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.02 }),
    wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, map: planks, bumpMap: planks, bumpScale: 0.6 }),
    brick: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, map: bricks, bumpMap: bricks, bumpScale: 0.8 }),
    roof: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, map: tiles, bumpMap: tiles, bumpScale: 0.7 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.6 }),
    snow: snowMat,
    glass: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.06,
      metalness: 0.1,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      side: THREE.DoubleSide, forceSinglePass: true,
    }),
    rock: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02, flatShading: true }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    glowOff: new THREE.MeshStandardMaterial({ color: 0x0c111c, roughness: 0.3, metalness: 0.2 }),
    pool: additiveFog(
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        map: poolTexture(),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    ),
    smoke: new THREE.MeshStandardMaterial({ color: 0xdde4f0, roughness: 1, metalness: 0 }),
  };
  return _mats;
}

/** Metres per texture repeat for the box-mapped buckets. */
const UV_SCALE: Partial<Record<Bucket, number>> = { wood: 2, brick: 1.6, roof: 1.6 };
const NO_SHADOW: Bucket[] = ['glass', 'glow', 'pool'];

// ------------------------------------------------------------------ transforms

export function xf(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
    new THREE.Vector3(sx, sy, sz),
  );
}

export interface Rot {
  rx?: number;
  ry?: number;
  rz?: number;
}
export interface BoxOpts extends Rot {
  /** Bevel radius (rounded box). */
  r?: number;
  /** Darken the bottom to this factor (cheap baked ambient occlusion). */
  g?: number;
}
export interface CylOpts extends Rot {
  seg?: number;
  open?: boolean;
  g?: number;
}
export interface SphOpts extends Rot {
  sx?: number;
  sy?: number;
  sz?: number;
  seg?: number;
}

type P3 = readonly [number, number, number];

// ------------------------------------------------------------------ builder

export interface SmokeEmitter {
  pos: THREE.Vector3;
  size: number;
  rise: number;
}

export interface Built {
  root: THREE.Group;
  /** Lights on / off: swaps glow materials, hides light pools and smoke. */
  setActive(on: boolean): void;
  /** Advance animated parts. `t` is absolute seconds. */
  tick(t: number, dt: number): void;
}

const PUFFS = 8;
let _puffGeo: THREE.BufferGeometry | null = null;

export class Builder {
  private buckets = new Map<Bucket, THREE.BufferGeometry[]>();
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private parts: Builder[] = [];
  private anims: ((t: number, dt: number) => void)[] = [];
  private emitters: SmokeEmitter[] = [];
  private poolN = 0;
  private extras: THREE.Object3D[] = [];
  /** For animated sub-parts: the pivot group that animators move. */
  node = new THREE.Group();

  // ---- transform stack

  private top(): THREE.Matrix4 {
    return this.stack[this.stack.length - 1];
  }

  /** Run `fn` with everything it adds placed in a local frame. */
  at(x: number, y: number, z: number, fn: () => void, o: Rot & { s?: number } = {}): this {
    this.stack.push(this.top().clone().multiply(xf(x, y, z, o.rx, o.ry, o.rz, o.s ?? 1)));
    fn();
    this.stack.pop();
    return this;
  }

  // ---- raw add

  add(bucket: Bucket, geo: THREE.BufferGeometry, color: Col, m?: THREE.Matrix4, grad?: number): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const col = typeof color === 'number' ? new THREE.Color(color) : color;
    const arr = new Float32Array(n * 3);
    if (grad !== undefined && grad !== 1) {
      g.computeBoundingBox();
      const y0 = g.boundingBox!.min.y;
      const h = Math.max(1e-4, g.boundingBox!.max.y - y0);
      const pos = g.attributes.position;
      for (let i = 0; i < n; i++) {
        const k = grad + (1 - grad) * Math.min(1, ((pos.getY(i) - y0) / h) * 1.6);
        arr[i * 3] = col.r * k;
        arr[i * 3 + 1] = col.g * k;
        arr[i * 3 + 2] = col.b * k;
      }
    } else {
      for (let i = 0; i < n; i++) {
        arr[i * 3] = col.r;
        arr[i * 3 + 1] = col.g;
        arr[i * 3 + 2] = col.b;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    g.applyMatrix4(m ? this.top().clone().multiply(m) : this.top());
    let list = this.buckets.get(bucket);
    if (!list) this.buckets.set(bucket, (list = []));
    list.push(g);
    return this;
  }

  /** Add a geometry that already carries its own per-vertex `color` attribute. */
  raw(bucket: Bucket, geo: THREE.BufferGeometry, m?: THREE.Matrix4): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'color') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    g.applyMatrix4(m ? this.top().clone().multiply(m) : this.top());
    let list = this.buckets.get(bucket);
    if (!list) this.buckets.set(bucket, (list = []));
    list.push(g);
    return this;
  }

  /** Attach a ready-made object (e.g. a light cone). `activeOnly` hides it while the building is idle. */
  object(obj: THREE.Object3D, activeOnly = true): this {
    this.node.add(obj);
    if (activeOnly) this.extras.push(obj);
    return this;
  }

  // ---- primitives (y is the BOTTOM of the shape unless noted; rotation is about its centre)

  box(m: Bucket, c: Col, w: number, h: number, d: number, x: number, y: number, z: number, o: BoxOpts = {}): this {
    const geo = o.r ? new RoundedBoxGeometry(w, h, d, 1, Math.min(o.r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)) : new THREE.BoxGeometry(w, h, d);
    return this.add(m, geo, c, xf(x, y + h / 2, z, o.rx, o.ry, o.rz), o.g);
  }

  cyl(m: Bucket, c: Col, rTop: number, rBot: number, h: number, x: number, y: number, z: number, o: CylOpts = {}): this {
    const geo = new THREE.CylinderGeometry(rTop, rBot, h, o.seg ?? 14, 1, o.open ?? false);
    return this.add(m, geo, c, xf(x, y + h / 2, z, o.rx, o.ry, o.rz), o.g);
  }

  cone(m: Bucket, c: Col, r: number, h: number, x: number, y: number, z: number, o: CylOpts = {}): this {
    const geo = new THREE.ConeGeometry(r, h, o.seg ?? 12, 1, o.open ?? false);
    return this.add(m, geo, c, xf(x, y + h / 2, z, o.rx, o.ry, o.rz), o.g);
  }

  /** Sphere / ellipsoid. y is the CENTRE. */
  sph(m: Bucket, c: Col, r: number, x: number, y: number, z: number, o: SphOpts = {}): this {
    const seg = o.seg ?? 12;
    const geo = new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7)));
    return this.add(m, geo, c, xf(x, y, z, o.rx, o.ry, o.rz, o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));
  }

  /** Upper hemisphere (dome). y is the base. */
  dome(m: Bucket, c: Col, r: number, x: number, y: number, z: number, o: SphOpts = {}): this {
    const seg = o.seg ?? 16;
    const geo = new THREE.SphereGeometry(r, seg, Math.max(5, Math.round(seg * 0.4)), 0, Math.PI * 2, 0, Math.PI / 2);
    return this.add(m, geo, c, xf(x, y, z, o.rx, o.ry, o.rz, o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));
  }

  /** Lathe from [radius, y] pairs. y is the profile origin. */
  lathe(m: Bucket, c: Col, pts: readonly (readonly [number, number])[], x: number, y: number, z: number, o: CylOpts & { both?: boolean } = {}): this {
    const mk = (list: readonly (readonly [number, number])[]) =>
      new THREE.LatheGeometry(
        list.map((p) => new THREE.Vector2(p[0], p[1])),
        o.seg ?? 16,
      );
    // a lathe only shows the side its profile winds towards; thin shells (dishes) need both
    if (o.both) this.add(m, mk([...pts].reverse()), c, xf(x, y, z, o.rx, o.ry, o.rz), o.g);
    return this.add(m, mk(pts), c, xf(x, y, z, o.rx, o.ry, o.rz), o.g);
  }

  torus(m: Bucket, c: Col, R: number, r: number, x: number, y: number, z: number, o: Rot & { arc?: number; seg?: number; tub?: number } = {}): this {
    const geo = new THREE.TorusGeometry(R, r, o.tub ?? 6, o.seg ?? 18, o.arc ?? Math.PI * 2);
    return this.add(m, geo, c, xf(x, y, z, o.rx, o.ry, o.rz));
  }

  /**
   * Extruded polygon. `pts` are [x, y] in the local XY plane, extruded along Z and centred on it.
   * (x, y, z) is the profile origin.
   */
  prism(
    m: Bucket,
    c: Col,
    pts: readonly (readonly [number, number])[],
    depth: number,
    x: number,
    y: number,
    z: number,
    o: Rot & { bevel?: number; g?: number } = {},
  ): this {
    const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    return this.extrude(m, c, shape, depth, x, y, z, o);
  }

  extrude(m: Bucket, c: Col, shape: THREE.Shape, depth: number, x: number, y: number, z: number, o: Rot & { bevel?: number; g?: number; curve?: number } = {}): this {
    const bv = o.bevel ?? 0;
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(1e-3, depth - bv * 2),
      bevelEnabled: bv > 0,
      bevelSize: bv,
      bevelThickness: bv,
      bevelSegments: 2,
      curveSegments: o.curve ?? 10,
    });
    geo.translate(0, 0, -(depth - bv * 2) / 2);
    return this.add(m, geo, c, xf(x, y, z, o.rx, o.ry, o.rz), o.g);
  }

  /** Straight cylinder between two points. */
  pipe(m: Bucket, c: Col, r: number, a: P3, b: P3, seg = 8): this {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const len = va.distanceTo(vb);
    const geo = new THREE.CylinderGeometry(r, r, len, seg, 1, false);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    const mat = new THREE.Matrix4().compose(va.clone().add(vb).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    return this.add(m, geo, c, mat);
  }

  /** Smooth tube through points (Catmull-Rom). */
  tube(m: Bucket, c: Col, r: number, pts: readonly P3[], o: { seg?: number; radial?: number; closed?: boolean } = {}): this {
    const curve = new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(...p)),
      o.closed ?? false,
      'catmullrom',
      0.5,
    );
    const geo = new THREE.TubeGeometry(curve, o.seg ?? pts.length * 5, r, o.radial ?? 6, o.closed ?? false);
    return this.add(m, geo, c);
  }

  /** A sagging rope / cable between two points. */
  rope(m: Bucket, c: Col, r: number, a: P3, b: P3, sag = 0.4, seg = 8): this {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 4; i++) {
      const k = i / 4;
      pts.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * sag, a[2] + (b[2] - a[2]) * k]);
    }
    return this.tube(m, c, r, pts, { seg, radial: 4 });
  }

  // ---- snow

  /** A soft slab of snow sitting on a flat top. y is the surface it sits on. */
  snowCap(w: number, d: number, x: number, y: number, z: number, th = 0.28, o: Rot = {}): this {
    return this.box('snow', C.snow, w, th, d, x, y - 0.04, z, { ...o, r: Math.min(th * 0.48, 0.2) });
  }

  /** Round snow cap for cylinders and posts. */
  snowDisc(r: number, x: number, y: number, z: number, th = 0.26): this {
    return this.add('snow', new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), C.snow, xf(x, y - 0.02, z, 0, 0, 0, 1, th / r, 1));
  }

  /** A lump / drift of snow. y is the ground it sits on. */
  drift(r: number, x: number, y: number, z: number, sy = 0.45, sx = 1, sz = 1): this {
    return this.add('snow', new THREE.SphereGeometry(r, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), C.snow, xf(x, y - 0.02, z, 0, 0, 0, sx, sy, sz));
  }

  // ---- light

  /** Additive pool of light on the ground at world-ish height y (default just above 0). */
  pool(c: Col, r: number, x: number, z: number, k = 0.35, y = 0.05): this {
    const geo = new THREE.PlaneGeometry(r * 2, r * 2);
    geo.rotateX(-Math.PI / 2);
    const col = (typeof c === 'number' ? new THREE.Color(c) : c.clone()).multiplyScalar(k);
    this.poolN++;
    return this.add('pool', geo, col, xf(x, y + this.poolN * 0.0015, z));
  }

  /** Chimney smoke source (only puffs while the building is active). */
  smoke(x: number, y: number, z: number, size = 0.5, rise = 5): this {
    this.emitters.push({ pos: new THREE.Vector3(x, y, z).applyMatrix4(this.top()), size, rise });
    return this;
  }

  // ---- animated sub-parts

  /** A separately moving part. Add geometry to the returned builder; animate its `.node`. */
  part(x: number, y: number, z: number, o: Rot = {}): Builder {
    const p = new Builder();
    const m = this.top().clone().multiply(xf(x, y, z, o.rx, o.ry, o.rz));
    m.decompose(p.node.position, p.node.quaternion, p.node.scale);
    this.parts.push(p);
    return p;
  }

  anim(fn: (t: number, dt: number) => void): this {
    this.anims.push(fn);
    return this;
  }

  // ---- output

  /** Merged geometry of one bucket (for instancing). */
  merged(bucket: Bucket): THREE.BufferGeometry | null {
    const list = this.buckets.get(bucket);
    if (!list || !list.length) return null;
    const geo = mergeGeometries(list, false);
    if (!geo) return null;
    const scale = UV_SCALE[bucket];
    if (scale) boxMapUV(geo, 1 / scale);
    return geo;
  }

  private collect(into: THREE.Group, glow: THREE.Mesh[], pools: THREE.Mesh[]): void {
    const M = mats();
    for (const bucket of this.buckets.keys()) {
      const geo = this.merged(bucket);
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, M[bucket]);
      mesh.name = bucket;
      const shadow = !NO_SHADOW.includes(bucket);
      mesh.castShadow = shadow;
      mesh.receiveShadow = shadow;
      if (bucket === 'glow') glow.push(mesh);
      if (bucket === 'pool') {
        mesh.renderOrder = 2;
        pools.push(mesh);
      }
      if (bucket === 'glass') mesh.renderOrder = 3;
      into.add(mesh);
    }
    for (const p of this.parts) {
      p.collect(p.node, glow, pools);
      into.add(p.node);
    }
  }

  private allAnims(out: ((t: number, dt: number) => void)[]): void {
    out.push(...this.anims);
    for (const p of this.parts) p.allAnims(out);
  }

  private allExtras(out: THREE.Object3D[]): void {
    out.push(...this.extras);
    for (const p of this.parts) p.allExtras(out);
  }

  build(): Built {
    const M = mats();
    const root = this.node;
    const glow: THREE.Mesh[] = [];
    const pools: THREE.Mesh[] = [];
    this.collect(root, glow, pools);
    const extras: THREE.Object3D[] = [];
    this.allExtras(extras);
    const anims: ((t: number, dt: number) => void)[] = [];
    this.allAnims(anims);

    let smoke: THREE.InstancedMesh | null = null;
    const emitters = this.emitters;
    if (emitters.length) {
      _puffGeo ??= new THREE.IcosahedronGeometry(1, 2);
      smoke = new THREE.InstancedMesh(_puffGeo, M.smoke, emitters.length * PUFFS);
      smoke.name = 'smoke';
      smoke.frustumCulled = false;
      smoke.castShadow = false;
      root.add(smoke);
    }
    const mtx = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const tickSmoke = (t: number) => {
      if (!smoke) return;
      let i = 0;
      for (let e = 0; e < emitters.length; e++) {
        const em = emitters[e];
        for (let k = 0; k < PUFFS; k++) {
          const life = (((t * 0.13 + k / PUFFS + e * 0.37) % 1) + 1) % 1;
          const grow = Math.sin(Math.min(1, life * 3.2) * Math.PI * 0.5);
          const fade = life > 0.72 ? 1 - (life - 0.72) / 0.28 : 1;
          const sc = em.size * (0.42 + life * 0.95) * grow * fade;
          const sway = Math.sin(life * 5 + k * 1.7 + e) * 0.25 * life;
          p.set(em.pos.x + life * life * em.rise * 0.28 + sway, em.pos.y + life * em.rise, em.pos.z + sway * 0.6);
          s.set(sc, sc * 0.86, sc);
          mtx.compose(p, q, s);
          smoke.setMatrixAt(i++, mtx);
        }
      }
      smoke.instanceMatrix.needsUpdate = true;
    };

    let active = true;
    tickSmoke(0);
    return {
      root,
      setActive(on: boolean) {
        if (on === active) return;
        active = on;
        for (const g of glow) g.material = on ? M.glow : M.glowOff;
        for (const pl of pools) pl.visible = on;
        if (smoke) smoke.visible = on;
        for (const e of extras) e.visible = on;
      },
      tick(t: number, dt: number) {
        for (const a of anims) a(t, dt);
        tickSmoke(t);
      },
    };
  }
}

/** World-space box mapping so textures have the same density on every surface. */
function boxMapUV(geo: THREE.BufferGeometry, k: number): void {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    const az = Math.abs(nor.getZ(i));
    if (ay > 0.82 || (ay >= ax && ay >= az && ay > 0.6)) uv.setXY(i, pos.getX(i) * k, pos.getZ(i) * k);
    else if (ax > az) uv.setXY(i, pos.getZ(i) * k, pos.getY(i) * k);
    else uv.setXY(i, pos.getX(i) * k, pos.getY(i) * k);
  }
  uv.needsUpdate = true;
}

// ------------------------------------------------------------------ stroke font (neon tubes)

const GLYPHS: Record<string, number[][]> = {
  A: [[0, 0, 0, 4, 2, 6, 4, 4, 4, 0], [0, 2.4, 4, 2.4]],
  B: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3], [3, 3, 4, 2, 4, 1, 3, 0, 0, 0]],
  C: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1]],
  D: [[0, 0, 0, 6, 2.6, 6, 4, 4.6, 4, 1.4, 2.6, 0, 0, 0]],
  E: [[4, 6, 0, 6, 0, 0, 4, 0], [0, 3, 3, 3]],
  F: [[4, 6, 0, 6, 0, 0], [0, 3, 3, 3]],
  G: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 2.8, 2.2, 2.8]],
  H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]],
  I: [[2, 0, 2, 6], [0.8, 6, 3.2, 6], [0.8, 0, 3.2, 0]],
  J: [[4, 6, 4, 1, 3, 0, 1, 0, 0, 1]],
  K: [[0, 0, 0, 6], [4, 6, 0, 2.6], [1.4, 3.6, 4, 0]],
  L: [[0, 6, 0, 0, 4, 0]],
  M: [[0, 0, 0, 6, 2, 3, 4, 6, 4, 0]],
  N: [[0, 0, 0, 6, 4, 0, 4, 6]],
  O: [[1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0]],
  P: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3]],
  R: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3], [2, 3, 4, 0]],
  S: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 4, 1, 3, 3, 3, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1]],
  T: [[0, 6, 4, 6], [2, 6, 2, 0]],
  U: [[0, 6, 0, 1, 1, 0, 3, 0, 4, 1, 4, 6]],
  V: [[0, 6, 2, 0, 4, 6]],
  W: [[0, 6, 1, 0, 2, 3.4, 3, 0, 4, 6]],
  X: [[0, 0, 4, 6], [0, 6, 4, 0]],
  Y: [[0, 6, 2, 3, 4, 6], [2, 3, 2, 0]],
  Z: [[0, 6, 4, 6, 0, 0, 4, 0]],
  $: [[4, 5, 3, 5.6, 1, 5.6, 0, 4.8, 0, 3.8, 1, 3, 3, 3, 4, 2.2, 4, 1.2, 3, 0.4, 1, 0.4, 0, 1], [2, 6.6, 2, -0.6]],
  '!': [[2, 6, 2, 2], [2, 0.6, 2, 0]],
  '>': [[0.6, 5, 3.6, 3, 0.6, 1]],
  '-': [[0.6, 3, 3.4, 3]],
  ' ': [],
};

/** Thin boxes along a 2D polyline in the local XY plane (neon tube look). */
export function strokePath(b: Builder, m: Bucket, c: Col, pts: readonly (readonly [number, number])[], th: number, x: number, y: number, z: number, depth = th * 0.7): void {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 1e-4) continue;
    const ang = Math.atan2(y1 - y0, x1 - x0);
    b.add(m, new THREE.BoxGeometry(len + th * 0.9, th, depth), c, xf(x + (x0 + x1) / 2, y + (y0 + y1) / 2, z, 0, 0, ang));
  }
}

/**
 * Stroke-font text in the local XY plane, facing +Z, centred on x. `h` is the letter height.
 * Returns the total width.
 */
export function strokeText(b: Builder, m: Bucket, c: Col, text: string, h: number, x: number, y: number, z: number, o: { th?: number; gap?: number; wide?: number } = {}): number {
  const u = h / 6;
  const lw = 4 * u * (o.wide ?? 1);
  const gap = o.gap ?? u * 1.6;
  const th = o.th ?? Math.max(0.05, h * 0.13);
  const total = text.length * lw + (text.length - 1) * gap;
  let cx = x - total / 2;
  for (const ch of text.toUpperCase()) {
    const g = GLYPHS[ch] ?? [];
    for (const line of g) {
      const pts: [number, number][] = [];
      for (let i = 0; i < line.length; i += 2) pts.push([cx + (line[i] / 4) * lw, y + line[i + 1] * u]);
      strokePath(b, m, c, pts, th, 0, 0, z);
    }
    cx += lw + gap;
  }
  return total;
}

// ------------------------------------------------------------------ shared building bits

export interface WinOpts {
  /** Glow colour. */
  c?: number;
  /** Frame colour. */
  frame?: number;
  /** Panes across / up. */
  bars?: readonly [number, number];
  sill?: boolean;
  /** Brightness multiplier. */
  k?: number;
  /** Ground light pool radius (0 = none). */
  pool?: number;
  shutters?: number;
}

/** A lit window on a wall. (x, y, z) is the centre of the pane on the wall surface; faces local +Z rotated by ry. */
export function win(b: Builder, x: number, y: number, z: number, w: number, h: number, ry = 0, o: WinOpts = {}): void {
  const frame = o.frame ?? C.cream;
  const c = o.c ?? C.warm;
  const k = o.k ?? 1.9;
  const bars = o.bars ?? [2, 2];
  b.at(
    x,
    y,
    z,
    () => {
      b.box('paint', frame, w + 0.22, h + 0.22, 0.14, 0, -h / 2 - 0.11, 0.02);
      // two-tone pane: brighter at the top, deeper near the sill, so it reads as a lit room
      b.box('glow', hdr(c, k), w, h * 0.55, 0.06, 0, -h / 2 + h * 0.45, 0.085);
      b.box('glow', mix(c, C.amber, 0.55).multiplyScalar(k * 0.8), w, h * 0.45, 0.06, 0, -h / 2, 0.085);
      for (let i = 1; i < bars[0]; i++) b.box('paint', frame, 0.06, h, 0.05, -w / 2 + (w * i) / bars[0], -h / 2, 0.12);
      for (let j = 1; j < bars[1]; j++) b.box('paint', frame, w, 0.06, 0.05, 0, -h / 2 + (h * j) / bars[1] - 0.03, 0.12);
      if (o.sill !== false) {
        b.box('paint', frame, w + 0.4, 0.1, 0.3, 0, -h / 2 - 0.2, 0.12);
        b.box('snow', C.snow, w + 0.36, 0.12, 0.26, 0, -h / 2 - 0.11, 0.14, { r: 0.05 });
      }
      if (o.shutters !== undefined) {
        b.box('paint', o.shutters, w * 0.42, h + 0.1, 0.07, -w / 2 - w * 0.25, -h / 2 - 0.05, 0.06);
        b.box('paint', o.shutters, w * 0.42, h + 0.1, 0.07, w / 2 + w * 0.25, -h / 2 - 0.05, 0.06);
      }
      if (o.pool) b.pool(c, o.pool, 0, o.pool * 0.75, 0.3, -y + 0.05);
    },
    { ry },
  );
}

export interface DoorOpts {
  c?: number;
  frame?: number;
  /** Glowing transom / porthole colour. */
  glow?: number;
  lamp?: boolean;
  double?: boolean;
}

/** A door on a wall. (x, y, z) is the bottom centre on the wall surface. */
export function door(b: Builder, x: number, y: number, z: number, w: number, h: number, ry = 0, o: DoorOpts = {}): void {
  const frame = o.frame ?? C.cream;
  const c = o.c ?? C.woodDark;
  const glow = o.glow ?? C.warm;
  b.at(
    x,
    y,
    z,
    () => {
      b.box('paint', frame, w + 0.3, h + 0.2, 0.16, 0, 0, 0.02);
      b.box('wood', c, w, h, 0.1, 0, 0, 0.09, { r: 0.03 });
      if (o.double) b.box('paint', C.black, 0.05, h, 0.04, 0, 0, 0.13);
      // little window in the door
      b.box('glow', hdr(glow, 1.8), w * 0.42, h * 0.2, 0.05, 0, h * 0.66, 0.13);
      b.sph('metal', C.brass, 0.07, w * 0.32, h * 0.45, 0.17);
      b.box('paint', C.stone, w + 0.6, 0.14, 0.7, 0, -0.02, 0.4, { r: 0.05 });
      if (o.lamp !== false) {
        b.box('metal', C.iron, 0.34, 0.08, 0.34, 0, h + 0.52, 0.28);
        b.sph('glow', hdr(glow, 2.4), 0.14, 0, h + 0.4, 0.28, { seg: 8 });
        b.pool(glow, 2.4, 0, 1.5, 0.42, -y + 0.05);
      }
    },
    { ry },
  );
}

/** Gable roof with snow. The ridge runs along local Z; rotate with ry for a ridge along X. */
export function gableRoof(
  b: Builder,
  c: Col,
  span: number,
  len: number,
  rise: number,
  x: number,
  y: number,
  z: number,
  o: { ry?: number; over?: number; th?: number; snow?: number; bucket?: Bucket; wall?: Col; wallBucket?: Bucket } = {},
): void {
  const over = o.over ?? 0.45;
  const th = o.th ?? 0.22;
  const a = span / 2 + over;
  const s = rise / (span / 2);
  const y0 = -over * s;
  b.at(
    x,
    y,
    z,
    () => {
      if (o.wall !== undefined) b.prism(o.wallBucket ?? 'wood', o.wall, [[-span / 2, 0], [span / 2, 0], [0, rise]], len, 0, 0, 0);
      b.prism(o.bucket ?? 'roof', c, [[-a, y0 + th], [0, rise + th], [a, y0 + th], [a, y0], [0, rise], [-a, y0]], len + over * 2, 0, 0, 0);
      const f = o.snow ?? 0.62;
      if (f > 0) {
        const as = a * f;
        const yl = rise + th - as * s;
        const ts = 0.3;
        b.prism('snow', C.snow, [[-as, yl + 0.02], [-as + 0.12, yl + ts * 0.5], [0, rise + th + ts], [as - 0.12, yl + ts * 0.5], [as, yl + 0.02], [0, rise + th - 0.02]], len + over * 2 - 0.1, 0, 0, 0, {
          bevel: 0.06,
        });
        // ridge roll
        b.cyl('snow', C.snow, 0.22, 0.22, len + over * 2 + 0.05, 0, rise + th + ts - 0.14 - (len + over * 2 + 0.05) / 2, 0, { rx: Math.PI / 2, seg: 8 });
      }
    },
    { ry: o.ry },
  );
}

/** Icicles hanging along a line (eaves). */
export function icicles(b: Builder, from: P3, to: P3, n: number, seed = 1): void {
  const r = lcg(seed * 7919 + 13);
  for (let i = 0; i < n; i++) {
    const k = (i + 0.3 + r() * 0.4) / n;
    const len = 0.25 + r() * 0.45;
    b.add(
      'snow',
      new THREE.ConeGeometry(0.05 + r() * 0.03, len, 5),
      0xcfe4ff,
      xf(from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k - len / 2, from[2] + (to[2] - from[2]) * k, Math.PI, 0, 0),
    );
  }
}

/** A string of fairy lights between two points: dark cable plus coloured bulbs. */
export function stringLights(b: Builder, a: P3, c: P3, n: number, colors: readonly number[], sag = 0.5, size = 0.11): void {
  b.rope('paint', C.black, 0.025, a, c, sag, 8);
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    b.sph('glow', hdr(colors[i % colors.length], 2.2), size, a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k - Math.sin(k * Math.PI) * sag - size * 0.6, a[2] + (c[2] - a[2]) * k, {
      seg: 6,
    });
  }
}

/** Wrapped gift box with ribbon. y is the bottom. */
export function gift(b: Builder, c: number, ribbon: number, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0): void {
  b.at(
    x,
    y,
    z,
    () => {
      b.box('paint', c, w, h, d, 0, 0, 0, { r: 0.04 });
      b.box('paint', ribbon, w + 0.02, h + 0.02, d * 0.16, 0, -0.01, 0);
      b.box('paint', ribbon, w * 0.16, h + 0.02, d + 0.02, 0, -0.01, 0);
      b.sph('paint', ribbon, Math.min(w, d) * 0.16, -w * 0.08, h + 0.03, 0, { sy: 0.6, seg: 6 });
      b.sph('paint', ribbon, Math.min(w, d) * 0.16, w * 0.08, h + 0.03, 0, { sy: 0.6, seg: 6 });
    },
    { ry },
  );
}

/** Wooden crate with corner battens. y is the bottom. */
export function crate(b: Builder, s: number, x: number, y: number, z: number, ry = 0, c: number = C.wood): void {
  b.at(
    x,
    y,
    z,
    () => {
      b.box('wood', c, s, s, s, 0, 0, 0, { g: 0.75 });
      const t = s * 0.1;
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) b.box('paint', mix(c, 0x000000, 0.35), t, s + 0.02, t, (sx * (s - t + 0.02)) / 2, 0, (sz * (s - t + 0.02)) / 2);
      b.box('paint', mix(c, 0x000000, 0.35), s + 0.03, t, s + 0.03, 0, s - t, 0);
      b.box('paint', mix(c, 0x000000, 0.35), s + 0.03, t, s + 0.03, 0, 0, 0);
    },
    { ry },
  );
}

/** Barrel. y is the bottom. */
export function barrel(b: Builder, r: number, h: number, x: number, y: number, z: number, c: number = C.wood): void {
  b.lathe('wood', c, [[r * 0.82, 0], [r, h * 0.3], [r, h * 0.7], [r * 0.82, h], [0, h]], x, y, z, { seg: 10 });
  b.cyl('metal', C.iron, r * 0.97, r * 0.97, 0.06, x, y + h * 0.22, z, { seg: 10 });
  b.cyl('metal', C.iron, r * 0.97, r * 0.97, 0.06, x, y + h * 0.72, z, { seg: 10 });
}

/** Stove pipe / small chimney with cap, snow and a smoke source. */
export function stovePipe(b: Builder, x: number, y: number, z: number, h: number, r = 0.16, smoke = 0.35): void {
  b.cyl('metal', C.iron, r, r, h, x, y, z, { seg: 8 });
  b.cone('metal', C.iron, r * 2, r * 1.2, x, y + h + 0.1, z, { seg: 8 });
  b.snowDisc(r * 1.7, x, y + h + 0.1 + r * 0.9, z, 0.14);
  if (smoke > 0) b.smoke(x, y + h + 0.5, z, smoke, 3.5);
}

/** Brick chimney with snow cap and smoke. */
export function chimney(b: Builder, x: number, y: number, z: number, w: number, h: number, c: number = 0x8a4636, smoke = 0.5): void {
  b.box('brick', c, w, h, w, x, y, z, { g: 0.8 });
  b.box('paint', C.stone, w + 0.2, 0.18, w + 0.2, x, y + h, z, { r: 0.04 });
  b.snowCap(w + 0.24, w + 0.24, x, y + h + 0.18, z, 0.2);
  if (smoke > 0) b.smoke(x, y + h + 0.7, z, smoke, 5);
}

export { lcg };
