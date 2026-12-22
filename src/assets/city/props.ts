/**
 * Street props. Every prop is defined once per variant as at most 3 merged geometries and is
 * always drawn through InstancedMesh, so a few hundred trees, lamps and cars cost a few draw calls.
 */
import * as THREE from 'three';
import { createRng } from '../../core/rng';
import { Builder, Geo, paint, shade } from './builder';
import { light } from './common';
import { AD_COUNT, adMat, adOffset, bodyMat, bulbPaint, C, carPaintMat, glowMat, glowPaint, GT, shadowProxyMat, spillMat, TILE } from './materials';

export type PropKind = 'lamp' | 'pine' | 'car' | 'snowman' | 'billboard' | 'bench' | 'mailbox' | 'hydrant' | 'dumpster';
export const PROP_KINDS: PropKind[] = ['lamp', 'pine', 'car', 'snowman', 'billboard', 'bench', 'mailbox', 'hydrant', 'dumpster'];

type Role = 'body' | 'glow' | 'spill' | 'paint' | 'ad' | 'shadow';
interface Part {
  geo: THREE.BufferGeometry;
  role: Role;
  cast: boolean;
}

const PI = Math.PI;
const SNOW = paint(C.snow);
const IRON = paint(C.iron);
const VARIANTS: Record<PropKind, number> = { lamp: 2, pine: 4, car: 3, snowman: 2, billboard: 1, bench: 1, mailbox: 2, hydrant: 1, dumpster: 2 };
const CAR_COLOURS = [0xc2182b, 0x2f5fb0, 0xe8e8ea, 0x23262e, 0x8a8f98, 0x1e4d3a, 0xf2b441, 0x7a2f8a, 0x2a9d8f, 0xd96a2a];

function lamp(b: Builder, v: number) {
  b.cyl(b.body, IRON, 0, 0, 0, 0.26, 0.15, 0.6, 6, { top: false });
  b.cyl(b.body, IRON, 0, 0.5, 0, 0.1, 0.075, 3.85, 5, { top: false });
  b.cyl(b.glow, bulbPaint(0xffc878, 4.2), 0, 4.33, 0, 0.18, 0.31, 0.64, 6, { top: false });
  b.cyl(b.body, IRON, 0, 4.95, 0, 0.46, 0.08, 0.3, 6, { top: false });
  b.blob(b.body, SNOW, 0, 5.08, 0, 0.36, 0.2, 0.36, { hemi: true, seg: 6, rings: 2 });
  if (v === 1) {
    b.torus(b.body, paint(0x1c5a36), 0, 3.3, 0.1, 0.3, 0.1, 6, 3);
    b.rbox(b.body, paint(C.red), 0, 3.02, 0.2, 0.3, 0.16, 0.08, 0);
    b.tetra(b.glow, bulbPaint(0xff3344, 2.8, 1, 1), 0.3, 3.3, 0.18, 0.08);
    b.tetra(b.glow, bulbPaint(0xffc233, 2.8, 3, 1), -0.3, 3.3, 0.18, 0.08);
  }
  b.flat(b.spill, light(0xffa850, 0.7), 0, 0.09, 0, 17, 17);
  b.flat(b.spill, light(0xffc070, 0.5), 0, 0.1, 0, 6, 6);
}

function pine(b: Builder, v: number) {
  const P: [number, number, number][] = [[5.6, 1.95, 3], [7.2, 2.35, 4], [4.3, 1.65, 3], [6.3, 2.15, 3]];
  const [h, rad, n] = P[v];
  const green = paint(v === 1 ? 0x1b4a38 : 0x215640);
  b.cyl(b.body, paint(0x4a3222), 0, 0, 0, 0.26, 0.2, 1.1, 4, { top: false });
  const step = (h - 0.8) / n;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const ri = rad * (1 - t * 0.7), y0 = 0.8 + i * step * 0.9, ch = step * 1.75;
    b.cyl(b.body, green, 0, y0, 0, ri, 0, ch, 6, { top: false });
    b.cyl(b.body, SNOW, 0, y0 + ch * 0.2, 0, ri * 0.76, 0, ch * 0.84, 6, { top: false });
  }
  const sr = rad * 0.8;
  const base: [number, number, number][] = [[-sr, 0.9, sr], [sr, 0.9, sr], [sr, 0.9, -sr], [-sr, 0.9, -sr]];
  for (let i = 0; i < 4; i++) b.shPoly([base[i], base[(i + 1) % 4], [0, h, 0]]);
  if (v === 3) {
    const cols = [0xff3344, 0xffc233, 0x3df2ff, 0xff3d81, 0x35e07a];
    for (let i = 0; i < 16; i++) {
      const t = i / 15, a = t * PI * 6, y = 1.2 + t * (h - 1.9);
      const rr = rad * (1 - (y - 0.8) / (h - 0.6)) * 0.92 + 0.12;
      b.tetra(b.glow, bulbPaint(cols[i % cols.length], 3.6, i * 2.4, 1), Math.cos(a) * rr, y, Math.sin(a) * rr, 0.15);
    }
    b.octa(b.glow, bulbPaint(0xffd040, 3.8, 0, 0), 0, h + 0.3, 0, 0.26, 0.4);
    b.flat(b.spill, light(0xffc070, 0.5), 0, 0.09, 0, 10, 10);
  }
}

function car(b: Builder, paintGeo: Geo, v: number) {
  const white = paint(0xffffff);
  const glass = paint(0x0e1626);
  const dark = paint(0x0c0d12);
  const L = v === 0 ? 4.4 : v === 1 ? 3.9 : 4.9;
  const cabL = v === 0 ? 2.2 : v === 1 ? 2.3 : 3.2;
  const cabZ = v === 0 ? -0.25 : v === 1 ? -0.45 : -0.55;
  const cabH = v === 2 ? 0.8 : 0.58;
  b.rbox(paintGeo, white, 0, 0.66, 0, 1.86, 0.62, L, 0.2);
  b.rbox(paintGeo, white, 0, 0.97 + cabH / 2, cabZ, 1.64, cabH, cabL, 0.2);
  b.rbox(b.body, glass, 0, 1.0 + cabH / 2, cabZ, 1.67, cabH * 0.62, cabL - 0.5, 0);
  b.rbox(b.body, glass, 0, 1.0 + cabH / 2, cabZ, 1.44, cabH * 0.62, cabL + 0.03, 0);
  // wheels as two dark axle blocks, bumpers as one long block
  for (const z of [-L * 0.31, L * 0.31]) b.rbox(b.body, dark, 0, 0.34, z, 1.92, 0.68, 0.7, 0);
  b.rbox(b.body, dark, 0, 0.42, 0, 1.78, 0.2, L + 0.1, 0);
  for (const s of [-1, 1]) {
    b.quad(b.body, paint(0xd8dce4), s * 0.62, 0.74, L / 2 + 0.01, 0.36, 0.14, [0.1, 0.1, 0.2, 0.2]);
    b.quad(b.body, paint(0x8a1420), s * 0.66, 0.76, -L / 2 - 0.01, 0.32, 0.12, [0.1, 0.1, 0.2, 0.2], [0, PI, 0]);
  }
  // snow load
  const pil = (y: number, z: number, w: number, d: number, t: number) =>
    b.pillow(b.body, SNOW, [[-w / 2, y, z + d / 2], [w / 2, y, z + d / 2], [w / 2, y, z - d / 2], [-w / 2, y, z - d / 2]], [0, t, 0], 0.03, 0.14);
  pil(0.97 + cabH, cabZ, 1.56, cabL - 0.2, 0.26);
  const hoodL = L / 2 - (cabZ + cabL / 2);
  pil(0.97, L / 2 - hoodL / 2 - 0.02, 1.72, hoodL - 0.2, 0.16);
  const trunkL = cabZ - cabL / 2 + L / 2;
  if (trunkL > 0.5) pil(0.97, -L / 2 + trunkL / 2 + 0.02, 1.72, trunkL - 0.15, 0.16);
  b.shBox(0, 0, 0, 1.8, 1.3, L - 0.2);
}

function snowman(b: Builder, v: number) {
  const snow = paint(0xf4f8fd);
  b.blob(b.body, snow, 0, 0.56, 0, 0.66, 0.6, 0.66, { seg: 6, rings: 4 });
  b.blob(b.body, snow, 0, 1.34, 0, 0.47, 0.44, 0.47, { seg: 6, rings: 4 });
  b.blob(b.body, snow, 0, 1.96, 0, 0.34, 0.33, 0.34, { seg: 6, rings: 4 });
  b.cyl(b.body, paint(0xff7a1a), 0, 1.96, 0.3, 0.07, 0.0, 0.34, 4, { rot: [PI / 2, 0, 0], top: false });
  const coal = paint(0x0c0d12);
  if (v === 1) b.rbox(b.body, coal, 0, 2.05, 0.3, 0.56, 0.14, 0.1, 0);
  else for (const s of [-1, 1]) b.tetra(b.body, coal, s * 0.13, 2.06, 0.31, 0.06);
  const stick = paint(0x4a3222);
  b.beam(b.body, stick, [0.4, 1.4, 0], [1.05, 1.75, 0.1], 0.06);
  b.beam(b.body, stick, [-0.4, 1.4, 0], [-1.0, 1.2, 0.15], 0.06);
  b.torus(b.body, paint(v === 1 ? C.green : C.red), 0, 1.7, 0, 0.3, 0.09, 6, 3, [PI / 2, 0, 0]);
  b.cyl(b.body, coal, 0, 2.22, 0, 0.38, 0.38, 0.05, 6);
  b.cyl(b.body, coal, 0, 2.26, 0, 0.25, 0.23, 0.36, 6);
}

function billboard(b: Builder, ad: Geo) {
  const steel = paint(0x1c212b, TILE.metal, 1.5);
  for (const x of [-2.7, 2.7]) {
    b.rboxB(b.body, steel, x, 0, -0.1, 0.42, 3.3, 0.42, 0);
    b.beam(b.body, steel, [x, 0.2, -1.3], [x, 3.0, -0.2], 0.14);
  }
  b.rbox(b.body, steel, 0, 5.25, -0.06, 8.5, 4.5, 0.34, 0);
  b.rbox(b.body, paint(0x2a3140, TILE.metal, 1.5), 0, 3.02, 0.55, 8.5, 0.1, 0.9, 0);
  b.pillow(b.body, SNOW, [[-4.2, 7.5, 0.16], [4.2, 7.5, 0.16], [4.2, 7.5, -0.28], [-4.2, 7.5, -0.28]], [0, 0.26, 0], 0, 0.12);
  b.quad(ad, paint(0xffffff), 0, 5.25, 0.125, 8, 4, [0.002, 0.002, 0.498, 0.248]);
  // the same lie on the back, for people flying the other way
  b.quad(ad, paint(0xffffff), 0, 5.25, -0.245, 8, 4, [0.002, 0.002, 0.498, 0.248], [0, PI, 0]);
  for (const x of [-3, -1, 1, 3]) {
    b.beam(b.body, steel, [x, 7.45, 0.1], [x, 7.75, 1.3], 0.07);
    b.tetra(b.glow, bulbPaint(0xfff0d0, 3.4), x, 7.68, 1.34, 0.17);
  }
  // running lights round the frame, both sides
  const run = [0xffc233, 0xff3d81, 0x3df2ff];
  for (const [n, x0, y0, x1, y1] of [[11, -4.15, 7.4, 4.15, 7.4], [11, -4.15, 3.1, 4.15, 3.1], [4, -4.15, 3.9, -4.15, 6.6], [4, 4.15, 3.9, 4.15, 6.6]]) {
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1), c = bulbPaint(run[i % 3], 3.6, i * 1.3, 1);
      b.tetra(b.glow, c, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 0.2, 0.13);
      b.tetra(b.glow, c, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, -0.32, 0.13);
    }
  }
  // festive, according to marketing
  b.cyl(b.body, SNOW, -3.7, 7.42, -0.06, 0.62, 0.62, 0.3, 8, { top: true });
  b.cyl(b.body, paint(C.red), -3.7, 7.7, -0.06, 0.52, 0.06, 1.25, 8, { top: false });
  b.blob(b.body, SNOW, -3.7, 9.0, -0.06, 0.2, 0.2, 0.2, { seg: 6, rings: 3 });
  b.flat(b.spill, light(0xcfe0ff, 0.4), 0, 0.09, 3.6, 16, 11);
  b.shBox(0, 3.0, -0.06, 8.4, 4.6, 0.3);
}

function bench(b: Builder) {
  const wood = paint(0x7a5236, TILE.plank, 3);
  b.rbox(b.body, wood, 0, 0.47, 0, 1.8, 0.07, 0.5, 0);
  b.rbox(b.body, wood, 0, 0.86, -0.3, 1.8, 0.44, 0.06, 0, [-0.12, 0, 0]);
  for (const s of [-1, 1]) b.rbox(b.body, IRON, s * 0.78, 0.33, -0.02, 0.08, 0.66, 0.56, 0);
  b.pillow(b.body, SNOW, [[-0.85, 0.51, 0.24], [0.85, 0.51, 0.24], [0.85, 0.51, -0.2], [-0.85, 0.51, -0.2]], [0, 0.16, 0], 0.02, 0.08);
}

function mailbox(b: Builder, v: number) {
  const col = paint(v === 0 ? 0x2f5fb0 : C.red);
  b.rboxB(b.body, IRON, 0, 0, 0, 0.5, 0.3, 0.42, 0);
  b.rbox(b.body, col, 0, 0.82, 0, 0.64, 1.1, 0.56, 0.12);
  b.quad(b.body, paint(0x0c0d12), 0, 1.12, 0.285, 0.44, 0.07, [0.1, 0.1, 0.2, 0.2]);
  b.quad(b.body, paint(0xf2f2f2), 0, 0.76, 0.285, 0.36, 0.2, [0.1, 0.1, 0.2, 0.2]);
  b.pillow(b.body, SNOW, [[-0.26, 1.37, 0.22], [0.26, 1.37, 0.22], [0.26, 1.37, -0.22], [-0.26, 1.37, -0.22]], [0, 0.14, 0], 0, 0.08);
}

function hydrant(b: Builder) {
  const red = paint(0xd92c3a);
  b.cyl(b.body, red, 0, 0, 0, 0.23, 0.2, 0.12, 6, { top: true });
  b.cyl(b.body, red, 0, 0.1, 0, 0.16, 0.15, 0.52, 6, { top: false });
  b.cyl(b.body, red, 0, 0.58, 0, 0.2, 0.2, 0.07, 6, { top: true });
  b.blob(b.body, red, 0, 0.64, 0, 0.17, 0.16, 0.17, { hemi: true, seg: 6, rings: 2 });
  b.rbox(b.body, red, 0, 0.42, 0, 0.52, 0.15, 0.15, 0);
  b.rbox(b.body, red, 0, 0.36, 0.14, 0.18, 0.18, 0.16, 0);
  b.blob(b.body, SNOW, 0, 0.78, 0, 0.15, 0.12, 0.15, { hemi: true, seg: 5, rings: 2 });
}

function dumpster(b: Builder, v: number) {
  const green = paint(v === 0 ? 0x2f8f4e : 0x35607a, TILE.metal, 1.5);
  b.rbox(b.body, green, 0, 0.72, 0, 2.1, 1.1, 1.25, 0);
  b.rbox(b.body, shade(green, 0.7), 0, 0.72, 0, 2.2, 0.12, 1.32, 0);
  const lid = paint(0x1a1d24);
  b.rbox(b.body, lid, -0.53, 1.32, v === 1 ? -0.5 : 0, 1.02, 0.07, 1.3, 0, v === 1 ? [-1.25, 0, 0] : [0.06, 0, 0]);
  b.rbox(b.body, lid, 0.53, 1.32, 0, 1.02, 0.07, 1.3, 0, [0.06, 0, 0]);
  b.rbox(b.body, SNOW, 0.53, 1.43, 0, 0.94, 0.16, 1.2, 0.07, [0.06, 0, 0]);
  if (v === 0) b.rbox(b.body, SNOW, -0.53, 1.43, 0, 0.94, 0.16, 1.2, 0.07, [0.06, 0, 0]);
  else {
    // someone rage-quit: a monitor in the bin, still showing the chart
    b.rbox(b.body, paint(0x0c0d12), -0.5, 1.42, 0.1, 0.78, 0.5, 0.07, 0, [-0.5, 0.3, 0.2]);
    b.quad(b.glow, glowPaint(0xffffff, 2.2, 2, 3), -0.5, 1.43, 0.14, 0.7, 0.42, GT.blue(1), [-0.5, 0.3, 0.2]);
    b.flat(b.spill, light(0x4a9cff, 0.5), -0.4, 0.09, 0.9, 5, 5);
  }
  b.blob(b.body, paint(0x14161c), 1.35, 0.3, 0.3, 0.42, 0.34, 0.4, { seg: 5, rings: 3 });
  b.shBox(0, 0, 0, 2.0, 1.3, 1.2);
}

const cache = new Map<string, Part[]>();
function partsOf(kind: PropKind, v: number): Part[] {
  const key = `${kind}:${v}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const b = new Builder();
  const extra = new Geo();
  let extraRole: Role | null = null;
  if (kind === 'lamp') lamp(b, v);
  else if (kind === 'pine') pine(b, v);
  else if (kind === 'car') { car(b, extra, v); extraRole = 'paint'; }
  else if (kind === 'snowman') snowman(b, v);
  else if (kind === 'billboard') { billboard(b, extra); extraRole = 'ad'; }
  else if (kind === 'bench') bench(b);
  else if (kind === 'mailbox') mailbox(b, v);
  else if (kind === 'hydrant') hydrant(b);
  else dumpster(b, v);
  const parts: Part[] = [];
  // visible parts never cast; a box-sized proxy does (only for props big enough to matter)
  if (!b.body.empty) parts.push({ geo: b.body.toGeometry(), role: 'body', cast: false });
  if (extraRole && !extra.empty) parts.push({ geo: extra.toGeometry(), role: extraRole, cast: false });
  if (!b.shadow.empty) parts.push({ geo: b.shadow.toGeometry(), role: 'shadow', cast: true });
  if (!b.glow.empty) parts.push({ geo: b.glow.toGeometry(), role: 'glow', cast: false });
  if (!b.spill.empty) parts.push({ geo: b.spill.toGeometry(), role: 'spill', cast: false });
  cache.set(key, parts);
  return parts;
}

const matOf = (role: Role): THREE.Material =>
  role === 'body' ? bodyMat() : role === 'glow' ? glowMat() : role === 'spill' ? spillMat() : role === 'paint' ? carPaintMat() : role === 'shadow' ? shadowProxyMat() : adMat();

const _col = new THREE.Color();

function instances(kind: PropKind, v: number, mats: THREE.Matrix4[], idx: number[], seed: number, group: THREE.Group) {
  for (const part of partsOf(kind, v)) {
    let geo = part.geo;
    if (part.role === 'ad') {
      // per-instance ad choice lives on the geometry, so each instance set gets its own shell
      geo = new THREE.BufferGeometry();
      geo.setAttribute('position', part.geo.attributes.position);
      geo.setAttribute('normal', part.geo.attributes.normal);
      geo.setAttribute('uv', part.geo.attributes.uv);
      geo.setIndex(part.geo.index);
      geo.boundingSphere = part.geo.boundingSphere;
      geo.boundingBox = part.geo.boundingBox;
      const offs = new Float32Array(mats.length * 2);
      mats.forEach((_, i) => {
        const o = adOffset(seed + idx[i] * 3);
        offs[i * 2] = o[0];
        offs[i * 2 + 1] = o[1];
      });
      geo.setAttribute('aAd', new THREE.InstancedBufferAttribute(offs, 2));
    }
    const im = new THREE.InstancedMesh(geo, matOf(part.role), mats.length);
    im.name = `${kind}-${part.role}`;
    mats.forEach((m, i) => im.setMatrixAt(i, m));
    if (part.role === 'paint') {
      mats.forEach((_, i) => {
        const r = createRng(((seed + 7) * 9781 + idx[i] * 6151) >>> 0);
        im.setColorAt(i, _col.setHex(CAR_COLOURS[r.int(0, CAR_COLOURS.length - 1)]));
      });
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = part.cast;
    im.receiveShadow = part.role === 'body' || part.role === 'paint';
    if (part.role === 'spill') im.renderOrder = 2;
    im.computeBoundingSphere();
    im.computeBoundingBox();
    group.add(im);
  }
}

/**
 * Many copies of one prop in a few draw calls (one InstancedMesh per material part per variant).
 * `transforms` are world matrices. Instances are spread across the prop's variants and (for
 * cars and billboards) paint colours / ads, deterministically from `seed`.
 */
export function createPropInstances(kind: PropKind, transforms: THREE.Matrix4[], seed = 0): THREE.Group {
  const g = new THREE.Group();
  g.name = `props-${kind}`;
  const nv = VARIANTS[kind];
  const r = createRng(((seed + 3) * 40503) >>> 0);
  const buckets: { m: THREE.Matrix4[]; i: number[] }[] = Array.from({ length: nv }, () => ({ m: [], i: [] }));
  transforms.forEach((m, i) => {
    let v = r.int(0, nv - 1);
    if (kind === 'pine' && v === 3 && r.chance(0.5)) v = r.int(0, 2); // decorated trees are the exception
    if (kind === 'dumpster' && v === 1 && r.chance(0.5)) v = 0;
    buckets[v].m.push(m);
    buckets[v].i.push(i);
  });
  buckets.forEach((bk, v) => {
    if (bk.m.length) instances(kind, v, bk.m, bk.i, seed, g);
  });
  return g;
}

const IDENT = new THREE.Matrix4();
/** One street prop. Origin at ground centre. `seed` picks the variant (and car colour / billboard ad). */
export function createProp(kind: PropKind, seed = 0): THREE.Group {
  const g = new THREE.Group();
  g.name = `prop-${kind}`;
  const nv = VARIANTS[kind];
  instances(kind, ((seed % nv) + nv) % nv, [IDENT], [0], seed, g);
  return g;
}

export { AD_COUNT };
