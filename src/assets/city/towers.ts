/** Apartment blocks, office slabs and neon "crypto bro" glass towers. */
import * as THREE from 'three';
import { createRng } from '../../core/rng';
import { Geo, paint, type V3 } from './builder';
import { assemble, chimney, createKit, door, flushWindows, light, lights, LIGHTS, snowRect, stone, win, type Kit } from './common';
import type { Building } from './houses';
import { bulbPaint, C, facadeMat, FACADE_CELLS, glowPaint, GT, TILE, updateCity } from './materials';

export type TowerKind = 'apartment' | 'office' | 'crypto';
export const TOWER_KINDS: TowerKind[] = ['apartment', 'office', 'crypto'];

const PI = Math.PI;
const FLOOR = 3.2;

function acUnit(k: Kit, x: number, y: number, z: number, yaw: number) {
  const b = k.b;
  b.push(x, y, z, yaw);
  b.rboxB(b.body, paint(0x9aa3ad, TILE.metal, 2), 0, 0.12, 0, 1.9, 1.05, 1.35, 0);
  b.cyl(b.body, paint(0x15181f), 0.38, 1.17, 0, 0.42, 0.42, 0.03, 6);
  snowRect(k, -0.45, 1.17, 0, 0.9, 1.25, 0.16, 0.04, 0.12);
  b.pop();
}

function waterTank(k: Kit, x: number, y: number, z: number) {
  const b = k.b;
  const iron = paint(C.iron);
  for (const sx of [-1, 1]) b.rboxB(b.body, iron, x + sx * 0.95, y, z, 0.14, 1.5, 2.1, 0);
  b.cyl(b.body, paint(0x7a5a3e, TILE.plank, 1.6), x, y + 1.4, z, 1.45, 1.5, 2.6, 8, { top: false });
  b.cyl(b.body, paint(0x3a2e28), x, y + 4.0, z, 1.62, 0.1, 0.95, 8, { top: false });
  b.cyl(b.body, k.snow, x, y + 4.22, z, 1.3, 0.0, 0.92, 8, { top: false });
  b.shBox(x, y, z, 2.6, 4.6, 2.6);
}

function antenna(k: Kit, x: number, y: number, z: number, h: number) {
  const b = k.b;
  const iron = paint(0x2a2f3a);
  b.beam(b.body, iron, [x, y, z], [x, y + h, z], 0.14);
  b.beam(b.body, iron, [x - 0.9, y + h * 0.55, z], [x + 0.9, y + h * 0.55, z], 0.07);
  b.beam(b.body, iron, [x, y + h * 0.75, z - 0.6], [x, y + h * 0.75, z + 0.6], 0.07);
  b.octa(b.glow, bulbPaint(0xff2a2a, 6, k.phase, 2), x, y + h + 0.14, z, 0.22, 0.28);
  b.tetra(b.glow, bulbPaint(0xff2a2a, 4, k.phase + 1.6, 2), x, y + h * 0.55 + 0.14, z, 0.14);
}

/** A taller block (apartments, offices, a crypto-bro glass tower). Flat roof; chimneys optional. */
export function createTower(opts: { seed: number; floors?: number; kind?: TowerKind }): Building & { peak: number } {
  const rng = createRng(((opts.seed + 101) * 2654435761) >>> 0);
  const kind = opts.kind ?? (() => {
    const v = rng();
    return v < 0.42 ? 'apartment' : v < 0.68 ? 'office' : 'crypto';
  })();
  const floors = Math.max(4, Math.round(opts.floors ?? 6 + (opts.seed % 9)));
  const k = createKit(rng, true);
  const { b } = k;
  const r = rng;
  const H = floors * FLOOR;
  const W = r.range(12.6, 15), D = r.range(12.6, 15);
  const pod = 4.2;
  const isGlass = kind === 'crypto';
  const tintHex = isGlass ? r.pick([0xffffff, 0xd6e8ff, 0xffe2f0]) : kind === 'office' ? r.pick([0xbfc6cf, 0xd3d6dc, 0xa9b4c2, 0xc9bfb0]) : r.pick([0xcbb9a6, 0xb5a59a, 0xb08070, 0x9aa7b5, 0xd9d2c4, 0x8f6a5c]);
  const tint = paint(tintHex);
  const pier = isGlass ? paint(0x141a24, TILE.metal, 1) : paint(tintHex, TILE.stucco, 0.4, 0.8);
  k.trim = isGlass ? paint(0x1c222c) : paint(0xdfe3e8);
  const neonA = r.pick([C.magenta, C.cyan, C.green]);
  const neonB = neonA === C.cyan ? C.magenta : C.cyan;

  // podium
  b.rboxB(b.body, isGlass ? paint(0x1a2030, TILE.stucco, 0.4) : stone(0x6d7482), 0, 0, 0, W + 0.6, pod, D + 0.6, 0);
  // snowy ledge all round the podium top
  b.rboxB(b.body, k.snow, 0, pod - 0.06, 0, W + 0.95, 0.34, D + 0.95, 0.12);
  b.shBox(0, 0, 0, W - 0.3, H + 0.3, D - 0.3);
  const zf = D / 2 + 0.3, xf = W / 2 + 0.3;
  const sg = r.chance(0.5) ? 1 : -1;
  win(k, -sg * W * 0.2, 2.0, zf, W * 0.46, 2.6, 0, { sill: false, force: 'warm', uv: GT.wide(isGlass ? 1 : 2) });
  door(k, sg * W * 0.28, 0.25, zf, 0, { col: paint(isGlass ? 0x10141c : 0x2a3a34), w: 1.7, h: 2.7, wreath: !isGlass, lamp: !isGlass });
  for (const s of [-1, 1]) {
    win(k, s * xf, 2.0, D * 0.2, D * 0.36, 2.4, s * PI / 2, { sill: false, force: r.chance(0.7) ? 'warm' : undefined, uv: GT.wide(3) });
    win(k, s * xf, 2.0, -D * 0.24, D * 0.3, 2.4, s * PI / 2, { sill: false });
  }
  win(k, -W * 0.22, 2.0, -zf, W * 0.3, 2.2, PI, { sill: false });
  win(k, W * 0.22, 2.0, -zf, W * 0.3, 2.2, PI, { sill: false });
  if (!isGlass) {
    const ax = -sg * W * 0.2, aw = W * 0.26;
    const awn: V3[] = [[ax - aw, 3.35, zf + 1.3], [ax + aw, 3.35, zf + 1.3], [ax + aw, 3.85, zf], [ax - aw, 3.85, zf]];
    b.slab(b.body, paint(r.pick([0xc2182b, 0x1e4d3a, 0x2f5fb0, 0xf2b441])), awn, [0, 0.1, 0]);
    b.pillow(b.body, k.snow, awn.map((p) => [p[0], p[1] + 0.1, p[2]] as V3), [0, 0.2, 0], [0.06, 0.06, -1, 0.06], 0.14);
  }

  // shaft: four textured faces
  const fac = new Geo();
  const rows = floors - 1;
  const bays = (w: number) => Math.max(3, Math.round(w / 3.3));
  const y0 = pod, y1 = H;
  const face = (w: number, ry: number, off: number) => {
    const n = bays(w);
    const u0 = r.int(0, 7) / FACADE_CELLS, v0 = r.int(0, 7) / FACADE_CELLS;
    b.push(0, 0, 0, ry);
    b.quad(fac, tint, 0, (y0 + y1) / 2, off, w, y1 - y0, [u0, v0, u0 + n / FACADE_CELLS, v0 + rows / FACADE_CELLS]);
    b.pop();
  };
  face(W, 0, D / 2);
  face(W, PI, D / 2);
  face(D, PI / 2, W / 2);
  face(D, -PI / 2, W / 2);
  // corner piers / neon corners
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.rboxB(b.body, pier, sx * (W / 2 - 0.2), pod, sz * (D / 2 - 0.2), 0.75, H - pod, 0.75, 0);
    if (isGlass) {
      const col = sx * sz > 0 ? neonA : neonB;
      b.rboxB(b.glow, bulbPaint(col, 2.4, k.phase + sx + sz * 2, 4), sx * (W / 2 + 0.2), pod + 0.3, sz * (D / 2 + 0.2), 0.14, H - pod - 0.2, 0.14, 0);
    }
  }
  // crown
  const yR = H + 0.55;
  b.rboxB(b.body, isGlass ? paint(0x141a24, TILE.metal, 1) : k.trim, 0, H - 0.35, 0, W + 0.36, 0.9, D + 0.36, 0);
  snowRect(k, 0, yR, 0, W + 0.2, D + 0.2, 0.24, 0.1, 0.2);
  const yS = yR + 0.2; // top of roof snow: clutter sits here
  if (isGlass) {
    const e = 0.24, cy = yR + 0.02;
    const cw = W / 2 + e, cd = D / 2 + e;
    const g = 2.6;
    b.beam(b.glow, bulbPaint(neonA, g, k.phase, 4), [-cw, cy, cd], [cw, cy, cd], 0.12, 0.14);
    b.beam(b.glow, bulbPaint(neonA, g, k.phase, 4), [-cw, cy, -cd], [cw, cy, -cd], 0.12, 0.14);
    b.beam(b.glow, bulbPaint(neonB, g, k.phase + 1, 4), [cw, cy, -cd], [cw, cy, cd], 0.12, 0.14);
    b.beam(b.glow, bulbPaint(neonB, g, k.phase + 1, 4), [-cw, cy, -cd], [-cw, cy, cd], 0.12, 0.14);
    b.flat(b.spill, light(neonA, 0.3), 0, 0.08, 0, W + 12, D + 12);
    b.flat(b.spill, light(neonB, 0.22), 0, yS + 0.03, 0, W + 2, D + 2);
  } else {
    b.flat(b.spill, light(0xffb45a, 0.16), 0, 0.08, 0, W + 9, D + 9);
  }

  // rooftop clutter
  const q = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  const order = [0, 1, 2, 3].sort(() => r() - 0.5);
  const spot = (i: number): [number, number] => [q[order[i]][0] * W * 0.27, q[order[i]][1] * D * 0.27];
  // stair bulkhead with a service light
  {
    const [x, z] = spot(0);
    b.rboxB(b.body, paint(0x8d93a0, TILE.stucco, 0.5), x, yS - 0.1, z, 3.1, 2.8, 2.7, 0);
    b.shBox(x, yS - 0.1, z, 2.9, 2.7, 2.5);
    snowRect(k, x, yS + 2.7, z, 3.1, 2.7, 0.2, 0.05, 0.16);
    b.quad(b.body, paint(0x2a2f3a), x, yS + 1.05, z + 1.36, 0.95, 2.0, [0.1, 0.1, 0.4, 0.4]);
    b.tetra(b.glow, bulbPaint(isGlass ? neonB : 0xffc070, 4.5), x + 0.8, yS + 2.2, z + 1.44, 0.15);
    b.flat(b.spill, light(isGlass ? neonB : 0xffa850, 0.6), x + 0.4, yS + 0.04, z + 2.6, 7, 6);
  }
  // antenna
  {
    const [x, z] = spot(1);
    antenna(k, x, yS - 0.1, z, r.range(5.5, 9));
    if (r.chance(0.6)) acUnit(k, x + 0.3, yS - 0.1, z + (z > 0 ? -2.1 : 2.1), r.pick([0, PI / 2]));
  }
  // third spot
  {
    const [x, z] = spot(2);
    if (kind === 'apartment') waterTank(k, x, yS - 0.1, z);
    else if (isGlass) {
      // helipad ring, because of course
      b.torus(b.glow, bulbPaint(C.green, 2.2, k.phase, 0), x, yS + 0.05, z, 2.3, 0.09, 12, 3, [PI / 2, 0, 0]);
      b.rbox(b.glow, bulbPaint(0xffffff, 1.6), x - 0.7, yS + 0.04, z, 0.22, 0.04, 1.9, 0);
      b.rbox(b.glow, bulbPaint(0xffffff, 1.6), x + 0.7, yS + 0.04, z, 0.22, 0.04, 1.9, 0);
      b.rbox(b.glow, bulbPaint(0xffffff, 1.6), x, yS + 0.04, z, 1.4, 0.04, 0.22, 0);
      b.flat(b.spill, light(C.green, 0.3), x, yS + 0.03, z, 7, 7);
    } else {
      acUnit(k, x - 1.1, yS - 0.1, z, 0);
      acUnit(k, x + 1.1, yS - 0.1, z, 0);
      acUnit(k, x, yS - 0.1, z + 1.7, PI / 2);
    }
  }
  // fourth spot
  {
    const [x, z] = spot(3);
    if (kind === 'apartment') {
      chimney(k, x, z, yS - 0.2, yS + 2.5, 1.3, 1.3, paint(0x8a4436, TILE.brick, 1.2), stone(0xb9b3ac));
      acUnit(k, x + (x > 0 ? -2.3 : 2.3), yS - 0.1, z, PI / 2);
    } else {
      acUnit(k, x, yS - 0.1, z - 0.9, 0);
      acUnit(k, x, yS - 0.1, z + 0.9, 0);
    }
  }
  // crypto towers shout about it
  if (isGlass) {
    const sw = Math.min(W - 1, 10), sh = sw / 4, sy = yS + 1.1 + sh / 2, sz = D / 2 - 0.5;
    const iron = paint(0x10141c);
    for (const x of [-sw * 0.36, sw * 0.36]) {
      b.beam(b.body, iron, [x, yS, sz - 1.6], [x, sy, sz - 0.2], 0.14);
    }
    b.rbox(b.body, iron, 0, sy - 0.5, sz - 0.1, sw + 0.3, sh + 1.3, 0.12, 0);
    b.quad(b.glow, glowPaint(0xffffff, 2.6, k.phase, 4), 0, sy, sz, sw, sh, GT.neon(r.pick([0, 1, 2, 4, 6, 7])));
    b.quad(b.spill, light(neonA, 0.2), 0, sy, sz + 0.05, sw + 5, sh + 4);
  } else if (kind === 'apartment' && r.chance(0.5)) {
    const pal = LIGHTS[r.pick(['multi', 'warm', 'candy'])];
    lights(k, [-W / 2 - 0.2, H + 0.5, D / 2 + 0.24], [W / 2 + 0.2, H + 0.5, D / 2 + 0.24], { pal, spacing: 0.9 });
  }

  flushWindows(k, { warm: 0.6, blue: 0.2 });
  const root = assemble(b);
  const fm = new THREE.Mesh(fac.toGeometry(), facadeMat(isGlass ? 'glass' : kind, r.int(0, 1)));
  fm.name = 'facade';
  fm.castShadow = false;
  fm.receiveShadow = true;
  root.add(fm);
  const body = root.getObjectByName('body') as THREE.Mesh;
  return {
    root,
    footprint: { w: Math.round((W + 0.95) * 10) / 10, d: Math.round((D + 0.95) * 10) / 10 },
    // Roof deck level (top of the roof snow): what stacks on a tower sits here.
    height: yS,
    peak: body.geometry.boundingBox!.max.y,
    chimneys: k.chimneys,
    update: (_dt, t) => updateCity(t),
  };
}
