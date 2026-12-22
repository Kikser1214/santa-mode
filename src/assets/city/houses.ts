/** The five Trenchtown house styles. Each is 3 meshes (body, glow, spill) on shared materials. */
import * as THREE from 'three';
import { createRng } from '../../core/rng';
import { paint, shade, type Paint, type V3 } from './builder';
import { assemble, block, chimney, createKit, door, drift, flushWindows, gableRoof, hipRoof, light, lights, LIGHTS, snowRect, stone, win, type Kit } from './common';
import { bulbPaint, C, glowPaint, GT, TILE, updateCity } from './materials';

export type HouseStyle = 'cottage' | 'townhouse' | 'mansion' | 'trailer' | 'penthouse';

export interface Building {
  root: THREE.Group;
  /** Ground footprint in metres, centred on the origin. */
  footprint: { w: number; d: number };
  /** Highest point of a house (chimney top). For towers: the roof deck, see `peak`. */
  height: number;
  /** Towers only: the very top including antennas and signs. */
  peak?: number;
  /** Local positions of each chimney's opening (top centre). Deliveries target these. */
  chimneys: THREE.Vector3[];
  /** Optional per-frame animation (blinking lights, smoke). */
  update?(dt: number, t: number): void;
}

export const HOUSE_STYLES: HouseStyle[] = ['cottage', 'townhouse', 'mansion', 'trailer', 'penthouse'];

const PI = Math.PI;
const WALLS: [number, number, number][] = [
  // hex, tile, uv scale
  [0x9a4a3a, TILE.brick, 1],
  [0x7c3a30, TILE.brick, 1],
  [0xb98a5e, TILE.brick, 1],
  [0xdccdb0, TILE.siding, 1],
  [0x7f9c8c, TILE.siding, 1],
  [0x6d88a8, TILE.siding, 1],
  [0xc56a5a, TILE.siding, 1],
  [0xddb65c, TILE.siding, 1],
  [0x8c5e80, TILE.siding, 1],
  [0xe2d7c4, TILE.stucco, 0.5],
  [0xd4b59c, TILE.stucco, 0.5],
];
const ROOFS = [0x3b313c, 0x2f3b4a, 0x4c302a, 0x2a3d37, 0x5a2a2e];
const DOORS = [0xc2182b, 0x1e4d3a, 0x2f5fb0, 0xf2b441, 0x7a2f8a, 0x1f8f8a];
const TRIMS = [0xf1e8d8, 0xf1e8d8, 0xe8ecf2, 0x2c313c];

function pickWall(k: Kit, only?: number[]): Paint {
  const w = k.rng.pick(only ? WALLS.filter((x) => only.includes(x[1])) : WALLS);
  return paint(w[0], w[1], w[2]);
}
const pickLights = (k: Kit, names: string[]) => LIGHTS[k.rng.pick(names)];

function finish(k: Kit, w: number, d: number): Building {
  flushWindows(k);
  const root = assemble(k.b);
  const body = root.getObjectByName('body') as THREE.Mesh;
  const height = body.geometry.boundingBox!.max.y;
  return { root, footprint: { w: Math.round(w * 10) / 10, d: Math.round(d * 10) / 10 }, height, chimneys: k.chimneys, update: (_dt, t) => updateCity(t) };
}

/** Roof-mounted satellite dish. */
function dish(k: Kit, x: number, y: number, z: number, r: number, yaw: number) {
  const b = k.b;
  b.push(x, y, z, yaw);
  b.beam(b.body, paint(C.iron), [0, 0, 0], [0, r * 1.1, 0], 0.07);
  b.blob(b.body, paint(0xcfd6e0), 0, r * 1.1, 0.08, r, r * 0.32, r, { hemi: true, seg: 6, rings: 2, rot: [PI / 2 + 0.5, 0, 0] });
  b.pop();
}

/** Inner-lit lawn inflatables: a tired Santa or a giant green candle. */
function inflatable(k: Kit, x: number, z: number, kind: number) {
  const b = k.b;
  if (kind === 0) {
    b.blob(b.body, paint(0xd2232f), x, 0.75, z, 0.72, 0.8, 0.66, { seg: 6, rings: 3 });
    b.blob(b.body, paint(0xf0c8a8), x, 1.72, z, 0.42, 0.42, 0.4, { seg: 6, rings: 3 });
    b.blob(b.body, paint(0xf7f7f7), x, 1.5, z + 0.2, 0.42, 0.36, 0.3, { seg: 5, rings: 2, hemi: true, rot: [PI, 0, 0] });
    b.cyl(b.body, paint(0xd2232f), x, 1.98, z, 0.36, 0.04, 0.7, 5, { top: false, rot: [0.25, 0, 0.3] });
    if (k.lit) b.flat(b.spill, light(0xff5a4a, 0.45), x, 0.07, z, 5, 5);
  } else {
    const g = k.lit ? b.glow : b.body;
    const p = k.lit ? bulbPaint(0x35e07a, 1.15, k.phase, 3) : paint(0x2a8f55);
    b.rbox(g, p, x, 1.5, z, 0.95, 2.1, 0.95, 0.3);
    b.rbox(b.body, paint(0x1c6a3e), x, 1.6, z, 0.14, 3.2, 0.14, 0);
    if (k.lit) b.flat(b.spill, light(0x35e07a, 0.55), x, 0.07, z, 7, 7);
  }
}

/* ------------------------------------------------------------------ cottage */

function cottage(k: Kit): Building {
  const { b, rng: r } = k;
  const W = r.range(8.2, 9.4), D = r.range(6.2, 7.0), H = r.range(2.9, 3.3), rise = r.range(2.7, 3.3);
  const wall = pickWall(k), roofP = paint(r.pick(ROOFS), TILE.shingle, 1);
  k.trim = paint(r.pick(TRIMS));
  const sg = r.chance(0.5) ? 1 : -1;
  const pal = pickLights(k, ['multi', 'multi', 'warm', 'candy', 'trench', 'icy']);
  const zOff = -1.1;
  b.push(0, 0, zOff);
  b.rboxB(b.body, stone(), 0, 0, 0, W + 0.3, 0.45, D + 0.3, 0);
  block(k, wall, 0, 0.3, 0, W, H - 0.3, D);
  const roof = gableRoof(k, { len: W, span: D, y: H, rise, over: 0.5, overEnd: 0.45, roof: roofP, wall });

  // front porch gable over the door
  const dx = sg * W * 0.17, pw = 2.9, pd = 1.25, rise2 = 1.55;
  const zf = D / 2 + pd;
  block(k, wall, dx, 0.3, D / 2 + pd / 2 - 0.2, pw, H - 0.3, pd + 0.4);
  const zb = (D / 2) * (1 - rise2 / rise) - 0.5;
  b.push(dx, 0, (zf + zb) / 2, PI / 2);
  const pr = gableRoof(k, { len: zf - zb, span: pw, y: H, rise: rise2, over: 0.4, overEnd: 0.4, roof: roofP, wall, snowT: 0.24 });
  b.pop();
  door(k, dx, 0.42, zf, 0, { col: paint(r.pick(DOORS)), wreath: true });
  b.rboxB(b.body, stone(), dx, 0, zf + 0.6, 2.2, 0.4, 1.2, 0);
  snowRect(k, dx - 0.75, 0.4, zf + 0.6, 0.6, 1.1, 0.14, 0.02, 0.1);
  snowRect(k, dx + 0.75, 0.4, zf + 0.6, 0.6, 1.1, 0.14, 0.02, 0.1);
  win(k, dx, H + rise2 * 0.42, zf, 0.7, 0.7, 0, { sill: false, spill: false });

  // windows
  const shut = r.chance(0.6) ? paint(r.pick(DOORS)) : undefined;
  const wy = 1.9;
  const big = -sg;
  const bigC = (dx - sg * (pw / 2) + big * (W / 2)) / 2;
  win(k, bigC - 0.05 * big, wy, D / 2, 1.9, 1.45, 0, { shutters: shut });
  const smallC = (dx + sg * (pw / 2) + sg * (W / 2)) / 2;
  if (Math.abs(sg * (W / 2) - (dx + sg * (pw / 2))) > 1.9) win(k, smallC, wy, D / 2, 1.0, 1.45, 0, {});
  for (const x of [-W * 0.3, 0, W * 0.3]) win(k, x, wy, -D / 2, 1.2, 1.4, PI, {});
  for (const s of [-1, 1]) {
    win(k, s * W / 2, wy, 0.2, 1.3, 1.4, s * PI / 2, { shutters: shut });
    win(k, s * W / 2, H + rise * 0.36, 0, 0.95, 0.95, s * PI / 2, { spill: false });
  }
  // skylight on the big side
  if (r.chance(0.65)) {
    const sz = D * 0.24;
    b.push(big * W * 0.27, roof.ySurf(sz), sz, 0, roof.theta - PI / 2);
    win(k, 0, 0, 0, 1.1, 1.2, 0, { depth: 0.52, sill: false, spill: false, force: r.chance(0.5) ? 'blue' : 'warm' });
    b.pop();
  }

  // chimney: opposite end from the door, on the back slope
  const cx = -sg * (W / 2 - 1.35), cz = -D * 0.2;
  chimney(k, cx, cz, H - 0.3, roof.yRidge + 1.45, 1.2, 1.2, paint(0x8a4436, TILE.brick, 1.2), stone(0xb9b3ac));

  // string lights
  const ey = roof.eaveY + 0.05, ez = roof.eaveZ + 0.07, ex = roof.endX;
  const pe = dx - pw / 2 - 0.5, pf = dx + pw / 2 + 0.5;
  lights(k, [-ex, ey, ez], [pe, ey, ez], { pal });
  lights(k, [pf, ey, ez], [ex, ey, ez], { pal });
  lights(k, [-ex, ey, -ez], [ex, ey, -ez], { pal });
  const pey = pr.eaveY + 0.1, pry = pr.yRidge + 0.05, pz = zf + 0.47;
  lights(k, [dx - pw / 2 - 0.4, pey, pz], [dx, pry, pz], { pal });
  lights(k, [dx + pw / 2 + 0.4, pey, pz], [dx, pry, pz], { pal });
  if (r.chance(0.55)) {
    for (const s of [-1, 1]) {
      lights(k, [s * (ex + 0.06), ey, ez], [s * (ex + 0.06), roof.yRidge, 0], { pal });
      lights(k, [s * (ex + 0.06), ey, -ez], [s * (ex + 0.06), roof.yRidge, 0], { pal });
    }
  }

  // yard
  if (r.chance(0.45)) dish(k, big * (W / 2 - 1.2), roof.ySurf(-D * 0.3) + 0.2, -D * 0.3, 0.5, r.range(-1, 1));
  if (r.chance(0.5)) inflatable(k, big * (W / 2 - 1.6), D / 2 + 1.9, r.int(0, 1));
  drift(k, -W / 2 - 0.1, D / 2 - 0.4, 1.1, 1.5, 0.55);
  drift(k, W / 2 + 0.1, -D / 2 + 0.6, 1.2, 1.7, 0.6);
  b.pop();
  return finish(k, W + 1.4, D + 3.4);
}

/* ------------------------------------------------------------------ townhouse */

function townhouse(k: Kit): Building {
  const { b, rng: r } = k;
  const W = r.range(6.0, 6.9), D = r.range(8.2, 9.0), fh = 2.9, base = 0.55, H = base + fh * 3, rise = r.range(2.7, 3.3);
  const wall = pickWall(k, [TILE.brick]);
  wall.r *= r.range(0.8, 1.15);
  const roofP = paint(r.pick(ROOFS), TILE.shingle, 1);
  k.trim = paint(r.pick([0xf1e8d8, 0xe8ecf2, 0xd8c8a8]));
  const sg = r.chance(0.5) ? 1 : -1;
  const pal = pickLights(k, ['multi', 'warm', 'candy', 'neon', 'trench']);
  const zOff = -1.1;
  b.push(0, 0, zOff);
  b.rboxB(b.body, stone(0x7b8190), 0, 0, 0, W + 0.24, base + 0.1, D + 0.24, 0);
  block(k, wall, 0, base, 0, W, H - base, D);
  b.rboxB(b.body, k.trim, 0, base + fh - 0.1, 0, W + 0.14, 0.2, D + 0.14, 0);
  b.rboxB(b.body, k.trim, 0, H - 0.3, 0, W + 0.3, 0.34, D + 0.3, 0);
  b.push(0, 0, 0, PI / 2);
  const roof = gableRoof(k, { len: D, span: W, y: H, rise, over: 0.36, overEnd: 0.32, roof: roofP, wall });
  b.pop();

  const fy = (i: number) => base + fh * i + 1.55;
  const zf = D / 2;
  // door + stoop
  const dx = sg * (W / 2 - 1.35);
  door(k, dx, base, zf, 0, { col: paint(r.pick(DOORS)), wreath: true });
  b.rboxB(b.body, stone(0x8a909c), dx, 0, zf + 0.75, 2.1, base - 0.02, 1.5, 0);
  b.rboxB(b.body, stone(0x8a909c), dx, 0, zf + 1.75, 2.1, base * 0.5, 0.6, 0);
  snowRect(k, dx - 0.72, base - 0.02, zf + 0.75, 0.6, 1.4, 0.14, 0.02, 0.1);
  snowRect(k, dx + 0.72, base - 0.02, zf + 0.75, 0.6, 1.4, 0.14, 0.02, 0.1);
  // ground floor window
  const ox = -sg * (W / 2 - 1.75);
  win(k, ox, fy(0) - 0.1, zf, 1.7, 1.6, 0, {});
  // oriel bay over the window, floors 2-3
  const by0 = base + fh + 0.25, bh = fh * 2 - 0.7, bw = 2.7, bd = 0.85;
  b.rboxB(b.body, shade(wall, 1.12), ox, by0, zf + bd / 2 - 0.1, bw, bh, bd + 0.2, 0);
  b.rboxB(b.body, k.trim, ox, by0 - 0.22, zf + bd / 2 - 0.1, bw + 0.2, 0.24, bd + 0.3, 0);
  b.rboxB(b.body, k.trim, ox, by0 + bh - 0.04, zf + bd / 2 - 0.1, bw + 0.24, 0.2, bd + 0.34, 0);
  snowRect(k, ox, by0 + bh + 0.16, zf + bd / 2 - 0.05, bw + 0.2, bd + 0.2, 0.2, 0.02, 0.14);
  for (const i of [1, 2]) {
    win(k, ox, fy(i), zf + bd, 1.9, 1.5, 0, { sill: false, spill: false });
    win(k, dx, fy(i), zf, 1.1, 1.5, 0, { spill: false });
  }
  win(k, 0, H + rise * 0.4, zf, 0.95, 0.95, 0, { spill: false });
  // back
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) win(k, s * W * 0.24, fy(i), -D / 2, 1.2, 1.45, PI, { spill: i === 0 });
  win(k, 0, H + rise * 0.4, -D / 2, 0.95, 0.95, PI, { spill: false });
  // sides: a few small windows
  for (const s of [-1, 1]) {
    win(k, s * W / 2, fy(2), -D * 0.22, 1.0, 1.3, s * PI / 2, { spill: false });
    if (r.chance(0.7)) win(k, s * W / 2, fy(1), D * 0.2, 1.0, 1.3, s * PI / 2, { spill: false });
    if (r.chance(0.5)) win(k, s * W / 2, fy(0), -D * 0.22, 1.0, 1.3, s * PI / 2, {});
  }
  // skylight
  if (r.chance(0.6)) {
    const sx = W * 0.24 * -sg;
    b.push(sx, roof.ySurf(sx), D * 0.1, PI / 2 * Math.sign(sx), roof.theta - PI / 2);
    win(k, 0, 0, 0, 1.1, 1.2, 0, { depth: 0.52, sill: false, spill: false, force: r.chance(0.6) ? 'blue' : 'warm' });
    b.pop();
  }
  // chimney: back corner, tall
  const cx = sg * (W / 2 - 0.95), cz = -D / 2 + 1.5;
  chimney(k, cx, cz, H - 0.4, roof.yRidge + 1.5, 1.15, 1.3, paint(0x7a3b30, TILE.brick, 1.2), stone(0xb9b3ac));

  // lights: front rakes, bay crown, optionally the long eaves
  const ey = roof.eaveY + 0.06, ex = roof.eaveZ + 0.07, fz = roof.endX + 0.07;
  lights(k, [-ex, ey, fz], [0, roof.yRidge + 0.04, fz], { pal });
  lights(k, [ex, ey, fz], [0, roof.yRidge + 0.04, fz], { pal });
  lights(k, [ox - bw / 2 - 0.1, by0 + bh + 0.12, zf + bd + 0.24], [ox + bw / 2 + 0.1, by0 + bh + 0.12, zf + bd + 0.24], { pal });
  if (r.chance(0.5)) for (const s of [-1, 1]) lights(k, [s * ex, ey, fz], [s * ex, ey, -fz], { pal, spacing: 0.9 });
  drift(k, -sg * (W / 2 - 0.4), zf + 0.5, 1.5, 0.9, 0.45);
  b.pop();
  return finish(k, W + 1.0, D + 3.4);
}

/* ------------------------------------------------------------------ mansion */

function fountain(k: Kit, x: number, z: number) {
  const b = k.b;
  const st = stone(0xb4b8c2);
  b.cyl(b.body, st, x, 0, z, 2.05, 1.9, 0.6, 10, { top: true });
  b.torus(b.body, k.snow, x, 0.62, z, 1.82, 0.2, 10, 3, [PI / 2, 0, 0]);
  b.cyl(b.glow, bulbPaint(0x49e6ff, k.lit ? 0.75 : 0.1, k.phase, 3), x, 0.6, z, 1.62, 1.62, 0.03, 10);
  b.cyl(b.body, st, x, 0.6, z, 0.36, 0.3, 1.2, 6, { top: false });
  b.cyl(b.body, st, x, 1.7, z, 0.34, 1.05, 0.36, 8, { top: true });
  b.cyl(b.glow, bulbPaint(0x49e6ff, k.lit ? 0.9 : 0.1, k.phase + 2, 3), x, 2.07, z, 0.86, 0.86, 0.02, 8);
  // the golden rocket, obviously
  const gold = paint(0xf6bc3c);
  b.cyl(b.body, st, x, 2.06, z, 0.2, 0.16, 0.7, 5, { top: false });
  b.cyl(b.body, gold, x, 2.76, z, 0.3, 0.3, 1.05, 6, { top: false });
  b.cyl(b.body, gold, x, 3.81, z, 0.3, 0.0, 0.62, 6, { top: false });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2;
    b.push(x + Math.cos(a) * 0.3, 2.72, z + Math.sin(a) * 0.3, -a);
    b.poly(b.body, shade(gold, 0.8), [[0, 0, 0], [0.46, -0.1, 0], [0, 0.6, 0]], [0, 0, 1]);
    b.poly(b.body, shade(gold, 0.8), [[0, 0, 0], [0.46, -0.1, 0], [0, 0.6, 0]], [0, 0, -1]);
    b.pop();
  }
  b.shBox(x, 0, z, 3.4, 0.6, 3.4);
  b.shBox(x, 0.6, z, 0.6, 3.6, 0.6);
  if (k.lit) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2;
      b.tetra(b.glow, bulbPaint(i % 2 ? C.magenta : C.cyan, 3.6, k.phase + i, 1), x + Math.cos(a) * 2.25, 0.2, z + Math.sin(a) * 2.25, 0.15);
    }
    b.flat(b.spill, light(0x3fd8ff, 0.6), x, 0.08, z, 11, 11);
    b.flat(b.spill, light(0xffc050, 0.4), x, 3.3, z, 2.4, 2.4);
  }
}

function tarpCar(k: Kit, x: number, z: number, yaw: number) {
  const b = k.b;
  const tarp = paint(0x7d8794, TILE.stucco, 0.7);
  b.push(x, 0, z, yaw);
  b.rbox(b.body, tarp, 0, 0.52, 0, 2.05, 0.74, 4.6, 0.3);
  b.rbox(b.body, tarp, 0, 1.0, -0.3, 1.7, 0.5, 2.1, 0.24);
  snowRect(k, 0, 1.24, -0.3, 1.5, 1.8, 0.2, 0.02, 0.2);
  snowRect(k, 0, 0.88, 1.5, 1.7, 1.3, 0.16, 0.02, 0.2);
  // the tarp has slipped: a wedge of lime supercar and one headlight
  b.rbox(b.body, paint(0xc8ff2a), 0, 0.36, 2.22, 1.96, 0.36, 0.3, 0);
  b.quad(b.glow, bulbPaint(0xffffff, k.lit ? 1.6 : 0.2), 0.68, 0.42, 2.38, 0.4, 0.1);
  b.rbox(b.body, paint(0x0c0d12), 0, 0.3, 1.45, 2.0, 0.6, 0.6, 0);
  b.rbox(b.body, paint(0x0c0d12), 0, 0.3, -1.45, 2.0, 0.6, 0.6, 0);
  b.shBox(0, 0, 0, 1.9, 1.1, 4.4);
  b.pop();
}

function mansion(k: Kit): Building {
  const { b, rng: r } = k;
  const W = r.range(11, 12), D = r.range(7.2, 7.8), base = 0.5, fh = 3.05, H = base + fh * 2, rise = 2.3;
  const wallHex = r.pick([0xe9e1d2, 0xd9dde6, 0xe6cfc0, 0xc9d3c8]);
  const wall = paint(wallHex, TILE.stucco, 0.5);
  const roofP = paint(r.pick([0x2b3340, 0x3b313c, 0x25342f]), TILE.shingle, 1);
  k.trim = paint(0xf6f1e6);
  const st = stone(0xb4b8c2);
  const pal = LIGHTS.gold;
  const wingW = 3.4, wingD = 5.2, wingH = 3.7;
  const zB = -4.3;
  b.push(0, 0, zB);
  b.rboxB(b.body, st, 0, 0, 0, W + 0.3, base + 0.1, D + 0.3, 0);
  block(k, wall, 0, base, 0, W, H - base, D);
  b.rboxB(b.body, k.trim, 0, base + fh - 0.12, 0, W + 0.16, 0.24, D + 0.16, 0);
  b.rboxB(b.body, k.trim, 0, H - 0.36, 0, W + 0.4, 0.4, D + 0.4, 0);
  const hip = hipRoof(k, { len: W, span: D, y: H, rise, over: 0.55, roof: roofP });
  // wings
  for (const s of [-1, 1]) {
    const wx = s * (W / 2 + wingW / 2 - 0.05);
    block(k, wall, wx, 0, 0.3, wingW, wingH, wingD);
    b.rboxB(b.body, k.trim, wx, wingH - 0.1, 0.3, wingW + 0.3, 0.42, wingD + 0.3, 0);
    snowRect(k, wx, wingH + 0.32, 0.3, wingW + 0.1, wingD + 0.1, 0.24, 0.06, 0.18);
    win(k, wx, 2.1, 0.3 + wingD / 2, 1.3, 2.0, 0, {});
    win(k, wx, 2.1, 0.3 - wingD / 2, 1.3, 2.0, PI, {});
    win(k, s * (W / 2 + wingW - 0.05), 2.1, 0.3, 1.3, 2.0, s * PI / 2, {});
    win(k, s * W / 2, base + fh + 1.6, 0, 1.2, 1.7, s * PI / 2, { spill: false });
    lights(k, [wx - wingW / 2 - 0.1, wingH + 0.2, 0.3 + wingD / 2 + 0.22], [wx + wingW / 2 + 0.1, wingH + 0.2, 0.3 + wingD / 2 + 0.22], { pal });
  }
  // portico
  const zf = D / 2, pz = zf + 2.0, colH = 5.0;
  b.rboxB(b.body, st, 0, 0, zf + 1.25, 7.2, base, 2.9, 0);
  b.rboxB(b.body, st, 0, 0, zf + 3.0, 5.6, base * 0.5, 0.8, 0);
  for (const x of [-2.9, -1.05, 1.05, 2.9]) {
    b.rboxB(b.body, k.trim, x, base, pz, 0.8, 0.24, 0.8, 0);
    b.cyl(b.body, k.trim, x, base + 0.24, pz, 0.31, 0.26, colH - 0.24, 6, { top: false });
    b.shBox(x, base, pz, 0.45, colH, 0.45);
  }
  const ety = base + colH;
  b.rboxB(b.body, k.trim, 0, ety - 0.14, zf + 1.1, 7.0, 0.64, 2.6, 0);
  b.shBox(0, ety, zf + 1.1, 6.8, 1.0, 2.4);
  // pediment
  const py = ety + 0.5, ph = 1.5, phw = 3.7, pzf = zf + 2.45;
  b.poly(b.body, wall, [[-phw + 0.2, py, pzf - 0.05], [phw - 0.2, py, pzf - 0.05], [0, py + ph - 0.1, pzf - 0.05]], [0, 0, 1]);
  const pth = Math.atan(ph / phw), ptv = 0.16 / Math.cos(pth);
  for (const s of [-1, 1]) {
    const f: V3[] = [[s * phw, py, pzf + 0.1], [0, py + ph, pzf + 0.1], [0, py + ph, zf - 1.0], [s * phw, py, zf - 1.0]];
    b.slab(b.body, k.trim, s > 0 ? f.slice().reverse() : f, [0, ptv, 0]);
    b.pillow(b.body, k.snow, f.map((p) => [p[0], p[1] + ptv, p[2]] as V3), [0, 0.3, 0], s > 0 ? [0.12, -1, -1, 0.14] : [0.12, -1, -1, 0.14], 0.18);
  }
  b.cyl(b.body, paint(0xf6bc3c), 0, py + 0.55, pzf - 0.04, 0.42, 0.42, 0.1, 8, { rot: [PI / 2, 0, 0], top: true });
  lights(k, [-phw, py + 0.02, pzf + 0.2], [0, py + ph + 0.05, pzf + 0.2], { pal });
  lights(k, [phw, py + 0.02, pzf + 0.2], [0, py + ph + 0.05, pzf + 0.2], { pal });
  door(k, 0, base, zf, 0, { w: 1.9, h: 2.9, col: paint(0x1b2a2a), wreath: true, lamp: false });
  // windows
  for (const x of [-4.4, 4.4]) win(k, x * (W / 11.5), base + 1.55, zf, 1.3, 2.0, 0, {});
  for (const x of [-4.4, -2.2, 0, 2.2, 4.4]) win(k, x * (W / 11.5), base + fh + 1.55, zf, 1.25, 1.7, 0, { spill: false, force: x === 0 ? 'blue' : undefined });
  for (const x of [-3.9, -1.3, 1.3, 3.9]) {
    win(k, x * (W / 11.5), base + 1.55, -zf, 1.25, 1.8, PI, {});
    win(k, x * (W / 11.5), base + fh + 1.55, -zf, 1.25, 1.7, PI, { spill: false });
  }
  // façade uplights
  if (k.lit) for (const x of [-5.5, -3.3, 3.3, 5.5]) b.quad(b.spill, light(0xffa850, 0.7), x * (W / 11.5), 2.2, zf + 0.07, 3.0, 8.5);
  // chimneys on the hips
  const chim = paint(wallHex, TILE.stone, 0.9, 0.85);
  for (const s of [-1, 1]) chimney(k, s * (W / 2 - 1.7), 0, H + 0.2, hip.yRidge + 1.35, 1.25, 1.25, chim, k.trim);
  // eave lights
  lights(k, [-hip.L, hip.eaveY + 0.08, hip.S + 0.08], [-phw - 0.3, hip.eaveY + 0.08, hip.S + 0.08], { pal });
  lights(k, [phw + 0.3, hip.eaveY + 0.08, hip.S + 0.08], [hip.L, hip.eaveY + 0.08, hip.S + 0.08], { pal });

  // forecourt
  const front = zf + 8.0;
  const showCar = r.chance(0.65);
  fountain(k, 0, zf + 5.7);
  if (showCar) tarpCar(k, r.pick([-1, 1]) * 5.6, zf + 4.6, r.range(-0.5, 0.5));
  const hedge = paint(0x1f5238, TILE.stucco, 0.8);
  for (const s of [-1, 1]) {
    const hx = s * (W / 2 + wingW - 0.5);
    b.rboxB(b.body, hedge, hx, 0, zf + 5.3, 0.95, 1.15, 5.2, 0);
    snowRect(k, hx, 1.15, zf + 5.3, 1.05, 5.3, 0.24, 0.0, 0.22);
    b.rboxB(b.body, hedge, s * (W / 2 + wingW / 2 - 1.3), 0, front - 0.45, wingW + 1.4, 1.15, 0.95, 0);
    snowRect(k, s * (W / 2 + wingW / 2 - 1.3), 1.15, front - 0.45, wingW + 1.5, 1.05, 0.24, 0.0, 0.22);
    // gate pillar + lantern
    const gx = s * 3.2;
    b.rboxB(b.body, st, gx, 0, front - 0.45, 0.8, 1.9, 0.8, 0);
    snowRect(k, gx, 1.9, front - 0.45, 0.95, 0.95, 0.18, 0, 0.14);
    if (k.lit) {
      b.octa(b.glow, bulbPaint(0xffc070, 4.2), gx, 2.36, front - 0.45, 0.2, 0.26);
      b.flat(b.spill, light(0xffa850, 0.65), gx, 0.08, front - 0.2, 8, 8);
    }
  }
  b.pop();
  const fw = W + wingW * 2 + 0.6;
  return finish(k, fw, 2 * (zf + 8.0 + zB + 0.2));
}

/* ------------------------------------------------------------------ trailer */

function trailer(k: Kit): Building {
  const { b, rng: r } = k;
  const L = r.range(10, 11.6), Dp = r.range(3.5, 3.9), base = 0.6, Hh = 2.5, top = base + Hh;
  const hexes = [0xa9c7bd, 0xe6dcc0, 0xa9bdd6, 0xd8b9a0, 0xc9cbd0];
  const wall = paint(r.pick(hexes), TILE.metal, 0.9);
  const accent = paint(r.pick([0x2f8f8a, 0xc5642e, 0x7a4a2e, 0x8a2f3a, 0x3d5fa6]), TILE.plain);
  k.trim = paint(0xdfe3e8);
  const wood = paint(0x7a5a3e, TILE.plank, 1.4);
  const sg = r.chance(0.5) ? 1 : -1;
  const zOff = -1.6;
  b.push(0, 0, zOff);
  b.rboxB(b.body, paint(0x2b2f38, TILE.plank, 1.5), 0, 0, 0, L - 0.3, base + 0.05, Dp - 0.3, 0);
  b.rboxB(b.body, wall, 0, base, 0, L, Hh, Dp, 0.14);
  b.shBox(0, 0, 0, L - 0.2, top - 0.1, Dp - 0.2);
  b.rboxB(b.body, accent, 0, base + 0.75, 0, L + 0.05, 0.4, Dp + 0.05, 0);
  const roof = gableRoof(k, { len: L, span: Dp, y: top - 0.02, rise: 0.42, over: 0.16, overEnd: 0.16, roof: paint(0x8a929c, TILE.metal, 1), wall, snowT: 0.24 });
  const zf = Dp / 2;

  // door, porch deck, steps, awning
  const dx = sg * L * 0.14;
  door(k, dx, base, zf, 0, { col: shade(accent, 1.1), w: 0.95, h: 2.0, wreath: r.chance(0.5), lamp: true });
  b.rboxB(b.body, wood, dx, 0, zf + 0.95, 2.6, base - 0.04, 1.9, 0);
  b.rboxB(b.body, wood, dx, 0, zf + 2.15, 1.3, base * 0.5, 0.55, 0);
  snowRect(k, dx - sg * 0.75, base - 0.04, zf + 1.05, 1.0, 1.5, 0.14, 0.03, 0.1);
  for (const px of [-1.25, 1.25]) b.rboxB(b.body, wood, dx + px, base - 0.04, zf + 1.82, 0.1, 0.95, 0.1, 0);
  b.beam(b.body, wood, [dx - sg * 1.25, base + 0.9, zf + 1.82], [dx - sg * 0.7, base + 0.9, zf + 1.82], 0.09);
  b.beam(b.body, wood, [dx - sg * 1.25, base + 0.9, zf + 1.82], [dx - sg * 1.25, base + 0.9, zf + 0.1], 0.09);
  const aw: V3[] = [[dx - 1.35, top - 0.75, zf + 1.7], [dx + 1.35, top - 0.75, zf + 1.7], [dx + 1.35, top - 0.2, zf], [dx - 1.35, top - 0.2, zf]];
  b.slab(b.body, accent, aw, [0, 0.08, 0]);
  b.pillow(b.body, k.snow, aw.map((p) => [p[0], p[1] + 0.08, p[2]] as V3), [0, 0.2, 0], [0.08, 0.08, -1, 0.08], 0.14);

  // windows: the big one is always the trading desk
  const bx = -sg * L * 0.24;
  win(k, bx, base + 1.42, zf, 2.3, 1.15, 0, { force: 'blue' });
  win(k, sg * L * 0.38, base + 1.55, zf, 0.9, 0.9, 0, {});
  for (const x of [-0.32, 0.02, 0.34]) win(k, x * L, base + 1.55, -zf, 0.95, 0.9, PI, {});
  for (const s of [-1, 1]) win(k, s * L / 2, base + 1.55, 0, 1.0, 0.9, s * PI / 2, {});
  // neon above the desk window: the holder's creed
  if (k.lit) {
    b.quad(b.glow, glowPaint(0xffffff, 2.4, k.phase, 4), bx, top - 0.3, zf + 0.06, 1.9, 0.48, GT.neon(r.pick([2, 2, 3, 0])));
    b.quad(b.spill, light(0x35e07a, 0.28), bx, top - 0.3, zf + 0.09, 3.2, 1.8);
  }

  // stovepipe chimney: fat galvanised flue with a collar and a snow ring
  const cx = sg * (L / 2 - 2.0), cz = -0.25, cy0 = roof.ySurf(cz) - 0.2, cTop = top + 2.2;
  const galv = paint(0x9aa3ad, TILE.metal, 2);
  b.cyl(b.body, galv, cx, cy0, cz, 0.62, 0.5, 0.3, 8, { top: false });
  b.cyl(b.body, galv, cx, cy0, cz, 0.42, 0.42, cTop - cy0, 8, { top: false });
  b.cyl(b.body, shade(galv, 0.8), cx, cTop - 0.42, cz, 0.56, 0.56, 0.44, 8, { top: true });
  b.torus(b.body, k.snow, cx, cTop + 0.04, cz, 0.47, 0.15, 8, 3, [PI / 2, 0, 0]);
  b.cyl(b.body, paint(0x040406), cx, cTop + 0.03, cz, 0.36, 0.36, 0.02, 8);
  b.flat(b.glow, glowPaint(0xffffff, k.lit ? 1.1 : 0.45, k.phase, 4), cx, cTop + 0.07, cz, 0.5, 0.5, GT.ember);
  b.shBox(cx, cy0, cz, 0.8, cTop - cy0, 0.8);
  k.chimneys.push(b.world(cx, cTop + 0.18, cz));

  // hitch, dish, propane, barrel fire, junk
  const hx = -sg * (L / 2);
  b.beam(b.body, paint(C.iron), [hx, base - 0.1, 0.8], [hx - sg * 1.3, base - 0.1, 0], 0.12);
  b.beam(b.body, paint(C.iron), [hx, base - 0.1, -0.8], [hx - sg * 1.3, base - 0.1, 0], 0.12);
  dish(k, -sg * (L / 2 - 1.4), roof.ySurf(-0.8), -0.8, 0.8, r.range(-0.8, 0.8));
  const tx = sg * (L / 2 + 0.75);
  b.blob(b.body, paint(0xe8eaee), tx, 0.62, 0.1, 0.44, 0.44, 1.0, { seg: 6, rings: 4 });
  const fx = bx + sg * 0.2, fz = zf + 2.6;
  b.cyl(b.body, paint(0x5a3a2e, TILE.metal, 2), fx, 0, fz, 0.4, 0.44, 0.95, 6, { top: false });
  b.flat(b.glow, glowPaint(0xffffff, k.lit ? 2.6 : 0.3, k.phase + 3, 4), fx, 0.9, fz, 0.8, 0.8, GT.ember);
  if (k.lit) {
    for (let i = 0; i < 3; i++) b.tetra(b.glow, bulbPaint(i ? 0xff7a1a : 0xffc233, 3.4, k.phase + i * 2, 4), fx + (i - 1) * 0.14, 1.1 + (i % 2) * 0.18, fz + (i - 1) * 0.06, 0.16);
    b.flat(b.spill, light(0xff8a30, 0.85), fx, 0.08, fz, 10, 10);
    b.quad(b.spill, light(0xff8a30, 0.4), fx, 1.6, zf + 0.08, 6, 3.6);
  }
  // lawn chair by the fire and a deflated inflatable
  b.rbox(b.body, accent, fx + 1.3, 0.42, fz + 0.1, 0.6, 0.08, 0.6, 0, [0, -0.6, 0]);
  b.rbox(b.body, accent, fx + 1.52, 0.75, fz + 0.26, 0.6, 0.62, 0.08, 0, [0.25, -0.6 + PI / 2, 0]);
  b.blob(b.body, paint(0xc2232f), sg * L * 0.36, 0.0, zf + 2.2, 1.1, 0.24, 0.8, { hemi: true, seg: 6, rings: 2 });

  // one sad strand of lights, some of it dead
  const pal = pickLights(k, ['multi', 'warm', 'trench']);
  lights(k, [-roof.endX, roof.eaveY + 0.02, roof.eaveZ + 0.08], [roof.endX, roof.eaveY + 0.02, roof.eaveZ + 0.08], { pal, sag: 0.12, dead: 0.22, spacing: 0.6 });
  drift(k, L / 2 - 1.6, zf + 0.3, 1.5, 0.7, 0.4);
  b.pop();
  return finish(k, L + 2.8, Dp + 6.6);
}

/* ------------------------------------------------------------------ penthouse */

function palm(k: Kit, x: number, y: number, z: number) {
  const b = k.b;
  b.cyl(b.body, paint(0x8a4f3a), x, y, z, 0.5, 0.42, 0.6, 6, { top: true });
  b.cyl(b.body, paint(0x6a5038, TILE.plank, 2), x, y + 0.5, z, 0.16, 0.11, 2.7, 5, { top: false, rot: [0.08, 0, 0.1] });
  const tx = x - 0.27, ty = y + 3.15, tz = z + 0.2;
  const green = paint(0x2c7a48);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + 0.3;
    const ex = Math.cos(a), ez = Math.sin(a), px = -ez * 0.2, pz = ex * 0.2;
    const f: V3[] = [[tx + px, ty, tz + pz], [tx + ex * 0.9 + px * 1.2, ty + 0.2, tz + ez * 0.9 + pz * 1.2], [tx + ex * 1.6, ty - 0.4, tz + ez * 1.6], [tx + ex * 0.9 - px * 1.2, ty + 0.2, tz + ez * 0.9 - pz * 1.2], [tx - px, ty, tz - pz]];
    b.poly(b.body, i % 2 ? k.snow : green, f, [0, 1, 0]);
    b.poly(b.body, green, f, [0, -1, 0]);
  }
  if (k.lit) for (let i = 0; i < 8; i++) {
    const t = i / 7, a = t * PI * 4;
    b.tetra(b.glow, bulbPaint(i % 2 ? C.magenta : C.cyan, 3.4, k.phase + i * 1.3, 1), x - 0.27 * t + Math.cos(a) * 0.24, y + 0.7 + t * 2.3, z + 0.2 * t + Math.sin(a) * 0.24, 0.11);
  }
}

function penthouse(k: Kit): Building {
  const { b, rng: r } = k;
  const W = r.range(11, 12.2), D = r.range(10, 11.2), fh = 3.1, H = 0.3 + fh * 4;
  const wallOpt = r.pick([[0x5a4a4e, TILE.brick], [0x6b7482, TILE.stucco], [0x8a5a48, TILE.brick], [0x4d5a66, TILE.brick]]);
  const wall = paint(wallOpt[0], wallOpt[1], wallOpt[1] === TILE.brick ? 1 : 0.4);
  k.trim = paint(r.pick([0xd9dde6, 0xe8dcc6, 0x2a2f3a]));
  const dark = paint(0x23272f, TILE.stucco, 0.5);
  const sg = r.chance(0.5) ? 1 : -1;
  const neonA = r.pick([C.magenta, C.cyan]), neonB = neonA === C.magenta ? C.cyan : C.magenta;
  b.rboxB(b.body, stone(0x5d6470), 0, 0, 0, W + 0.24, 1.0, D + 0.24, 0);
  block(k, wall, 0, 0.6, 0, W, H - 0.6, D);
  b.rboxB(b.body, k.trim, 0, 0.3 + fh - 0.1, 0, W + 0.16, 0.26, D + 0.16, 0);
  // parapet
  const py = H, pt = 0.34, ph = 0.75;
  b.rboxB(b.body, k.trim, 0, py - 0.2, D / 2 - pt / 2 + 0.12, W + 0.3, ph + 0.2, pt, 0);
  b.rboxB(b.body, k.trim, 0, py - 0.2, -D / 2 + pt / 2 - 0.12, W + 0.3, ph + 0.2, pt, 0);
  b.rboxB(b.body, k.trim, W / 2 - pt / 2 + 0.12, py - 0.2, 0, pt, ph + 0.2, D - 0.3, 0);
  b.rboxB(b.body, k.trim, -W / 2 + pt / 2 - 0.12, py - 0.2, 0, pt, ph + 0.2, D - 0.3, 0);
  snowRect(k, 0, py, 0, W - 0.5, D - 0.5, 0.16, 0, 0.02);
  for (const [cx, cz, w, d] of [[0, D / 2 - pt / 2 + 0.12, W + 0.3, pt], [0, -D / 2 + pt / 2 - 0.12, W + 0.3, pt], [W / 2 - pt / 2 + 0.12, 0, pt, D - 0.3], [-W / 2 + pt / 2 - 0.12, 0, pt, D - 0.3]]) {
    snowRect(k, cx, py + ph, cz, w + 0.06, d + 0.06, 0.16, 0.0, 0.12);
  }

  // block windows
  const fy = (i: number) => 0.3 + fh * i + 1.65;
  for (let i = 1; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const t = (j - 1.5) / 4;
      win(k, t * W * 0.92, fy(i), D / 2, 1.5, 1.6, 0, { spill: false, sill: i === 1 });
      win(k, t * W * 0.92, fy(i), -D / 2, 1.5, 1.6, PI, { spill: false, sill: false });
      win(k, W / 2, fy(i), t * D * 0.92, 1.5, 1.6, PI / 2, { spill: false, sill: false });
      win(k, -W / 2, fy(i), t * D * 0.92, 1.5, 1.6, -PI / 2, { spill: false, sill: false });
    }
  }
  // ground floor: shopfront + door, plain windows elsewhere
  const shopX = -sg * W * 0.2;
  win(k, shopX, 1.9, D / 2, W * 0.5, 2.3, 0, { sill: false, force: 'warm', uv: GT.wide(2) });
  door(k, sg * W * 0.3, 0.3, D / 2, 0, { col: paint(0x1b2a2a), w: 1.3, h: 2.5, wreath: true });
  const awn: V3[] = [[shopX - W * 0.27, 3.0, D / 2 + 1.3], [shopX + W * 0.27, 3.0, D / 2 + 1.3], [shopX + W * 0.27, 3.5, D / 2], [shopX - W * 0.27, 3.5, D / 2]];
  b.slab(b.body, paint(r.pick([0xc2182b, 0x1e4d3a, 0x2f5fb0])), awn, [0, 0.1, 0]);
  b.pillow(b.body, k.snow, awn.map((p) => [p[0], p[1] + 0.1, p[2]] as V3), [0, 0.2, 0], [0.06, 0.06, -1, 0.06], 0.14);
  for (const t of [-0.3, 0.3]) {
    win(k, t * W, 1.9, -D / 2, 1.6, 1.7, PI, {});
    win(k, W / 2, 1.9, t * D, 1.6, 1.7, PI / 2, {});
    win(k, -W / 2, 1.9, t * D, 1.6, 1.7, -PI / 2, {});
  }

  // the unit on the roof
  const pw = W * 0.56, pd = D * 0.52, uh = 3.3;
  const ux = -sg * (W / 2 - pw / 2 - 0.9), uz = -(D / 2 - pd / 2 - 0.9), uy = py + 0.1;
  block(k, dark, ux, uy, uz, pw, uh + 0.3, pd);
  win(k, ux, uy + 1.55, uz + pd / 2, pw - 0.7, 2.5, 0, { sill: false, spill: false, force: 'warm', uv: GT.wide(0), depth: 0.06 });
  win(k, ux + sg * pw / 2, uy + 1.55, uz, pd - 0.7, 2.5, sg * PI / 2, { sill: false, spill: false, force: 'blue', uv: GT.wide(1), depth: 0.06 });
  win(k, ux, uy + 1.7, uz - pd / 2, 2.2, 1.5, PI, { sill: false, spill: false });
  win(k, ux - sg * pw / 2, uy + 1.7, uz, 2.0, 1.5, -sg * PI / 2, { sill: false, spill: false });
  // butterfly-ish mono-pitch roof with a fat snow load
  const ro = 0.75, ry0 = uy + uh, ry1 = uy + uh + 0.95;
  const rf: V3[] = [[ux - pw / 2 - ro, ry1, uz + pd / 2 + ro], [ux + pw / 2 + ro, ry1, uz + pd / 2 + ro], [ux + pw / 2 + ro, ry0, uz - pd / 2 - 0.3], [ux - pw / 2 - ro, ry0, uz - pd / 2 - 0.3]];
  b.slab(b.body, dark, rf, [0, 0.2, 0]);
  b.pillow(b.body, k.snow, rf.map((p) => [p[0], p[1] + 0.2, p[2]] as V3), [0, 0.32, 0], 0.16, 0.22);
  // neon edge trim
  const nz = uz + pd / 2 + ro + 0.03, nx = ux + sg * (pw / 2 + ro + 0.03);
  const g = k.lit ? 2.6 : 0.15;
  b.beam(b.glow, bulbPaint(neonA, g, k.phase, 4), [ux - pw / 2 - ro, ry1 + 0.08, nz], [ux + pw / 2 + ro, ry1 + 0.08, nz], 0.09, 0.12);
  b.beam(b.glow, bulbPaint(neonB, g, k.phase + 2, 4), [nx, ry1 + 0.08, uz + pd / 2 + ro], [nx, ry0 + 0.08, uz - pd / 2 - 0.3], 0.09, 0.12);
  if (k.lit) {
    b.flat(b.spill, light(0xffb45a, 0.5), ux, py + 0.22, uz + pd / 2 + 1.6, pw + 2, 4.6);
    b.flat(b.spill, light(0x4a9cff, 0.45), ux + sg * (pw / 2 + 1.5), py + 0.22, uz, 4.4, pd + 2);
  }
  // chimney: tall dark stack through the unit's roof
  const cx = ux - sg * (pw / 2 - 1.0), cz = uz - pd / 2 + 1.0;
  chimney(k, cx, cz, uy + uh - 0.3, ry1 + 1.9, 1.2, 1.2, paint(0x3a3f4a, TILE.stone, 1), paint(0xaab2be));

  // terrace: hot tub, palm, loungers, festoon lights
  const tx = sg * (W / 2 - 2.1), tz = D / 2 - 2.1, ty = py + 0.14;
  b.cyl(b.body, paint(0x6a4a32, TILE.plank, 2), tx, ty, tz, 1.3, 1.3, 0.85, 8, { top: true });
  b.torus(b.body, k.snow, tx, ty + 0.87, tz, 1.2, 0.14, 8, 3, [PI / 2, 0, 0]);
  b.cyl(b.glow, bulbPaint(0x49e6ff, k.lit ? 1.2 : 0.12, k.phase, 3), tx, ty + 0.86, tz, 1.06, 1.06, 0.03, 8);
  if (k.lit) b.flat(b.spill, light(0x3fd8ff, 0.7), tx, py + 0.24, tz, 8, 8);
  palm(k, sg * (W / 2 - 1.2), ty, -D * 0.05);
  for (const i of [0, 1]) {
    const lx = -sg * (W * 0.1 + i * 1.5), lz = D / 2 - 1.9;
    b.rbox(b.body, paint(0xe8ecf2), lx, ty + 0.36, lz, 0.75, 0.14, 1.9, 0);
    b.rbox(b.body, paint(0xe8ecf2), lx, ty + 0.62, lz - 0.82, 0.75, 0.14, 0.8, 0, [-0.9, 0, 0]);
  }
  // AC unit behind the penthouse
  const ax = sg * (W / 2 - 1.7), az = -D / 2 + 1.7;
  b.rboxB(b.body, paint(0x9aa3ad, TILE.metal, 2), ax, ty, az, 1.7, 1.1, 1.3, 0);
  snowRect(k, ax, ty + 1.1, az, 1.6, 1.2, 0.16, 0.04, 0.12);
  // festoons from the unit to poles on the parapet
  const pal = pickLights(k, ['warm', 'neon', 'multi']);
  const poleH = 3.0;
  const poles: V3[] = [[sg * (W / 2 - 0.25), py + ph, D / 2 - 0.25], [-sg * (W / 2 - 0.25), py + ph, D / 2 - 0.25], [sg * (W / 2 - 0.25), py + ph, -D * 0.12]];
  for (const p of poles) b.rboxB(b.body, paint(C.iron), p[0], p[1], p[2], 0.08, poleH - ph, 0.08, 0);
  const P = poles.map((p) => [p[0], py + poleH, p[2]] as V3);
  lights(k, [ux + sg * (pw / 2 + ro), ry1 + 0.1, uz + pd / 2 + ro], P[0], { pal, sag: 0.5, spacing: 0.75 });
  lights(k, P[0], P[1], { pal, sag: 0.6, spacing: 0.75 });
  lights(k, [ux - sg * (pw / 2 + ro), ry1 + 0.1, uz + pd / 2 + ro], P[1], { pal, sag: 0.4, spacing: 0.75 });
  lights(k, [ux + sg * (pw / 2 + ro), ry0 + 0.4, uz - pd * 0.2], P[2], { pal, sag: 0.3, spacing: 0.75 });
  return finish(k, W + 0.8, D + 2.8);
}

/** A house with at least one chimney. Front door faces +Z. Must be cheap: see docs/TECH.md budgets. */
export function createHouse(opts: { seed: number; style?: HouseStyle; lit?: boolean }): Building {
  const rng = createRng((opts.seed * 2654435761) >>> 0);
  const style = opts.style ?? HOUSE_STYLES[rng.int(0, 3)];
  const k = createKit(createRng(((opts.seed + 17) * 2246822519) >>> 0), opts.lit !== false);
  switch (style) {
    case 'townhouse':
      return townhouse(k);
    case 'mansion':
      return mansion(k);
    case 'trailer':
      return trailer(k);
    case 'penthouse':
      return penthouse(k);
    default:
      return cottage(k);
  }
}
