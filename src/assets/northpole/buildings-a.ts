/** Workshop, mailroom, stable and lab. Each fits a 16 x 16 m plot, front door facing +Z. */
import * as THREE from 'three';
import type { Rng } from '../../core/rng';
import { Builder, C, barrel, chimney, crate, door, gableRoof, gift, hdr, icicles, mix, stringLights, strokeText, win, xf } from './kit';

export type Lvl = 1 | 2 | 3;
export interface Meta {
  w: number;
  d: number;
  h: number;
  door: [number, number, number];
}

const PI = Math.PI;
const GIFT_COLORS = [C.red, 0x2f7d7a, C.gold, 0x7a3fa0, 0x2f5fa8, C.green] as const;

export function gearShape(R: number, teeth: number, depth: number, hole: number): THREE.Shape {
  const s = new THREE.Shape();
  const da = (PI * 2) / teeth;
  const prof: [number, number][] = [
    [R - depth, 0],
    [R - depth, 0.2],
    [R, 0.3],
    [R, 0.7],
    [R - depth, 0.8],
  ];
  for (let i = 0; i < teeth; i++) {
    for (const [r, f] of prof) {
      const a = i * da + da * f;
      if (i === 0 && f === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
  }
  s.closePath();
  const h = new THREE.Path();
  h.absarc(0, 0, hole, 0, PI * 2, true);
  s.holes.push(h);
  return s;
}

/** A spoked gear in the local XY plane, centred on the builder origin. */
export function gear(b: Builder, R: number, teeth: number, c: number = C.brass, th = 0.34): void {
  b.extrude('metal', c, gearShape(R, teeth, R * 0.16, R * 0.56), th, 0, 0, 0, { bevel: 0.03, curve: 14 });
  for (let i = 0; i < 3; i++) b.box('metal', c, R * 1.2, R * 0.16, th * 0.6, 0, -R * 0.08, 0, { rz: (i * PI) / 3 });
  b.cyl('metal', mix(c, 0x000000, 0.3), R * 0.24, R * 0.24, th * 1.5, 0, -th * 0.75, 0, { rx: PI / 2, seg: 10 });
}

/** Four-sided pyramid roof with a snow cap. (x, y, z) is the base centre. */
export function pyramidRoof(b: Builder, c: number, w: number, h: number, x: number, y: number, z: number, snow = true): void {
  b.cone('roof', c, (w / 2 + 0.25) * Math.SQRT2, h, x, y, z, { seg: 4, ry: PI / 4 });
  if (snow) b.add('snow', new THREE.ConeGeometry((w / 2) * 0.72 * Math.SQRT2, h * 0.7, 4), C.snow, xf(x, y + h * 0.68, z, 0, PI / 4, 0));
}

function cornerDrifts(b: Builder, w: number, d: number, cz: number, rng: Rng, r = 1.1): void {
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) b.drift(r * rng.range(0.7, 1.2), sx * (w / 2 + 0.1), 0, cz + sz * (d / 2 + 0.1), rng.range(0.3, 0.5), rng.range(1, 1.6), rng.range(0.8, 1.3));
}

// =================================================================== WORKSHOP

export function buildWorkshop(b: Builder, L: Lvl, rng: Rng): Meta {
  const i = L - 1;
  const W = [8.5, 11, 13][i];
  const D = [7, 8.5, 10][i];
  const H = [4, 4.6, 5.4][i];
  const zf = 2.4;
  const zb = zf - D;
  const cz = (zf + zb) / 2;
  const brick = 0xd0523f;
  const brickDark = 0xa3423a;
  const roofC = 0x35606a;
  const trim = C.cream;
  const yt = H + 0.58;

  b.box('paint', C.stone, W + 0.5, 0.5, D + 0.5, 0, 0, cz, { r: 0.08 });
  b.box('brick', brick, W, H, D, 0, 0.3, cz, { g: 0.62 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('brick', brickDark, 0.75, H + 0.1, 0.75, sx * (W / 2 - 0.2), 0.3, cz + sz * (D / 2 - 0.2), { g: 0.7 });
  b.box('paint', trim, W + 0.55, 0.28, D + 0.55, 0, H + 0.3, cz, { r: 0.07 });
  if (L === 3) b.box('metal', C.gold, W + 0.62, 0.1, D + 0.62, 0, H + 0.2, cz);

  // sawtooth roof: glowing skylights face the front, snow sits in the valleys
  const n = [2, 3, 4][i];
  const dT = D / n;
  const hT = [1.5, 1.7, 1.9][i];
  const gw = W - 1.1;
  for (let k = 0; k < n; k++) {
    const z = zf - k * dT;
    b.prism('roof', roofC, [[0, 0], [0, hT], [dT, 0]], W - 0.3, 0, yt, z, { ry: PI / 2 });
    b.box('glow', hdr(C.warm, 1.9), gw, (hT - 0.5) * 0.55, 0.06, 0, yt + 0.2 + (hT - 0.5) * 0.45, z + 0.04);
    b.box('glow', hdr(C.amber, 1.5), gw, (hT - 0.5) * 0.45, 0.06, 0, yt + 0.2, z + 0.04);
    b.box('paint', C.iron, gw + 0.3, 0.14, 0.14, 0, yt + hT - 0.3, z + 0.06);
    b.box('paint', C.iron, gw + 0.3, 0.2, 0.14, 0, yt + 0.02, z + 0.06);
    const mul = Math.round(gw / 1.1);
    for (let m = 0; m <= mul; m++) b.box('paint', C.iron, 0.09, hT - 0.3, 0.1, -gw / 2 + (gw * m) / mul, yt + 0.1, z + 0.08);
    b.box('metal', C.steel, W - 0.2, 0.12, 0.3, 0, yt + hT - 0.06, z - 0.1);
    b.snowCap(W - 0.4, 0.34, 0, yt + hT + 0.04, z - 0.1, 0.2);
    b.prism(
      'snow',
      C.snow,
      [[dT * 0.3, hT * 0.7 + 0.02], [dT, 0.02], [dT, 0.48], [dT * 0.55, hT * 0.45 + 0.34], [dT * 0.3 + 0.06, hT * 0.7 + 0.2]],
      W - 0.5,
      0,
      yt,
      z,
      { ry: PI / 2, bevel: 0.05 },
    );
  }

  // smokestacks through the back of the roof
  const stacks = [1, 2, 3][i];
  let top = yt + hT;
  for (let j = 0; j < stacks; j++) {
    const sx = W / 2 - 1.2 - j * 1.9;
    const sz = zb + 1.0;
    const sh = [5.4, 6.8, 8.4][i] - j * 1.1;
    b.box('brick', brickDark, 1.7, 1.2, 1.7, sx, yt - 0.3, sz);
    b.cyl('brick', 0x9a4338, 0.46, 0.66, sh, sx, yt + 0.8, sz, { seg: 14, g: 0.8 });
    b.cyl('paint', 0xf0ede6, 0.5, 0.52, 0.42, sx, yt + sh - 0.5, sz, { seg: 14 });
    b.cyl('paint', C.red, 0.5, 0.5, 0.36, sx, yt + sh - 0.1, sz, { seg: 14 });
    b.cyl('paint', 0xf0ede6, 0.52, 0.5, 0.3, sx, yt + sh + 0.26, sz, { seg: 14 });
    b.cyl('metal', C.iron, 0.56, 0.56, 0.12, sx, yt + sh + 0.56, sz, { seg: 14 });
    b.cyl('paint', C.black, 0.4, 0.4, 0.02, sx, yt + sh + 0.67, sz, { seg: 14 });
    b.smoke(sx, yt + sh + 1.1, sz, 0.85, 7);
    top = Math.max(top, yt + sh + 0.8);
  }

  // front
  const doorX = [-1.9, -3.0, -1.3][i];
  door(b, doorX, 0.3, zf, 2.6, 3.0, 0, { c: 0x1f5a43, double: true });
  for (const sx of [-1, 1]) b.box('paint', trim, 0.14, 3.0, 0.05, doorX + sx * 0.65, 0.3, zf + 0.15, { rz: sx * 0.42 });
  // hazard stripe on the step
  for (let k = -3; k <= 3; k++) b.box('paint', k % 2 ? C.black : C.gold, 0.42, 0.03, 0.5, doorX + k * 0.42, 0.44, zf + 0.42);

  const winX = [2.0, 3.4, 4.4][i];
  win(b, winX, 2.2, zf, 1.5, 2.0, 0, { bars: [3, 4], pool: 2.2 });
  if (L >= 2) win(b, doorX + (L === 2 ? 3.3 : -0.2 + 3.2), 2.9, zf, 1.1, 1.1, 0, { bars: [2, 2], sill: false });

  // sign
  if (L === 1) {
    b.box('wood', C.cream, 2.6, 0.8, 0.1, doorX, 3.75, zf + 0.12, { r: 0.03 });
    strokeText(b, 'paint', C.red, 'TOYS', 0.48, doorX, 3.92, zf + 0.2);
  } else {
    b.box('paint', C.black, 3.4, 1.15, 0.12, doorX, 3.75, zf + 0.14, { r: 0.04 });
    strokeText(b, 'glow', hdr(C.gold, 2.2), 'TOYS', 0.72, doorX, 3.96, zf + 0.24);
  }

  // the gear: half above the parapet so it reads from the planning camera
  const R = [1.35, 1.6, 1.9][i];
  const gx = winX;
  const gy = yt + 0.25;
  b.cyl('metal', C.iron, 0.22, 0.22, 0.7, gx, gy - 0.35, zf + 0.25, { rx: PI / 2, seg: 8 });
  const g1 = b.part(gx, gy, zf + 0.62);
  gear(g1, R, 12);
  b.anim((t) => {
    g1.node.rotation.z = t * 0.5;
  });
  if (L >= 2) {
    const r2 = R * 0.56;
    const a = 3.5;
    const g2x = gx + Math.cos(a) * (R + r2 - R * 0.14);
    const g2y = gy + Math.sin(a) * (R + r2 - R * 0.14);
    b.cyl('metal', C.iron, 0.16, 0.16, 0.7, g2x, g2y - 0.35, zf + 0.25, { rx: PI / 2, seg: 8 });
    const g2 = b.part(g2x, g2y, zf + 0.62);
    gear(g2, r2, 7, C.steel);
    b.anim((t) => {
      g2.node.rotation.z = -t * 0.5 * (12 / 7) + 0.18;
    });
  }

  // side windows
  const sideN = [2, 2, 3][i];
  for (let k = 0; k < sideN; k++) {
    const z = zb + (D * (k + 0.75)) / (sideN + 0.5);
    win(b, W / 2, 2.3, z, 1.2, 1.7, PI / 2, { bars: [2, 3], pool: 1.8 });
    win(b, -W / 2, 2.3, z, 1.2, 1.7, -PI / 2, { bars: [2, 3], pool: 1.8 });
  }

  // conveyor out of the front wall, dropping gifts on a pile
  if (L >= 2) {
    const cx = [0, 0.3, 1.7][i];
    const len = 4.0;
    b.box('paint', C.iron, 1.9, 1.6, 0.5, cx, 0.9, zf + 0.2, { r: 0.06 });
    b.box('glow', hdr(C.amber, 1.6), 1.1, 0.7, 0.06, cx, 1.5, zf + 0.44);
    b.box('metal', C.steel, 1.3, 0.16, len, cx, 1.2, zf + len / 2);
    b.box('paint', C.black, 1.05, 0.06, len, cx, 1.36, zf + len / 2);
    for (const sx of [-1, 1]) b.box('metal', C.gold, 0.08, 0.18, len, cx + sx * 0.62, 1.32, zf + len / 2);
    for (const z of [zf + 1.2, zf + len - 0.4]) for (const sx of [-1, 1]) b.box('metal', C.iron, 0.12, 1.2, 0.12, cx + sx * 0.55, 0, z);
    b.cyl('metal', C.steel, 0.2, 0.2, 1.2, cx, 1.08, zf + len - 0.6 + 0.6, { rz: PI / 2, seg: 8 });
    b.box('paint', C.red, 1.6, 0.9, 0.9, cx, 1.36, zf + len - 0.5, { r: 0.08 });
    const belt = b.part(cx, 1.42, zf + 0.5);
    const sp = 1.0;
    for (let k = 0; k < 3; k++) gift(belt, GIFT_COLORS[(k * 2) % 6], k % 2 ? C.gold : C.cream, 0.55, 0.42, 0.55, rng.range(-0.1, 0.1), 0, k * sp, rng.range(-0.3, 0.3));
    const z0 = belt.node.position.z;
    b.anim((t) => {
      belt.node.position.z = z0 + ((t * 0.45) % sp);
    });
    // pile at the end
    for (let k = 0; k < 7; k++) {
      const a = rng.range(0, PI * 2);
      const r = rng.range(0, 1.0);
      const s = rng.range(0.45, 0.8);
      gift(b, rng.pick(GIFT_COLORS), rng.pick([C.gold, C.cream, C.red]), s, s * rng.range(0.6, 1), s, cx + Math.cos(a) * r, k < 4 ? 0 : 0.5, zf + len + 0.75 + Math.sin(a) * r * 0.6, rng.range(0, PI));
    }
    // boiler on the right
    const bx = W / 2 + 0.75;
    b.cyl('metal', 0x6b5a4a, 0.62, 0.62, 2.8, bx, 0.45 - 1.4 + 0.62, cz, { rx: PI / 2, seg: 12 });
    for (const k of [-1, 0, 1]) b.torus('metal', C.brass, 0.64, 0.05, bx, 1.07, cz + k * 1.0, { seg: 14 });
    for (const k of [-1, 1]) b.box('metal', C.iron, 1.0, 0.5, 0.2, bx, 0, cz + k * 0.9);
    b.pipe('metal', C.brass, 0.1, [bx, 1.6, cz], [bx, 3.2, cz]);
    b.pipe('metal', C.brass, 0.1, [bx, 3.2, cz], [W / 2, 3.2, cz]);
    b.snowCap(1.0, 2.5, bx, 1.66, cz, 0.18);
  }

  // level 3: clock tower with a spinning gear face, string lights
  if (L === 3) {
    const tx = -W / 2 + 1.7;
    const tz = zf - 1.4;
    const tTop = H + 6.6;
    b.box('brick', brickDark, 3.4, tTop - 0.3, 3.4, tx, 0.3, tz, { g: 0.6 });
    b.box('paint', trim, 3.9, 0.3, 3.9, tx, tTop, tz, { r: 0.07 });
    b.box('metal', C.gold, 3.96, 0.1, 3.96, tx, tTop - 0.12, tz);
    pyramidRoof(b, roofC, 3.9, 2.7, tx, tTop + 0.3, tz);
    b.sph('metal', C.gold, 0.3, tx, tTop + 3.15, tz);
    b.cyl('glow', hdr(C.warm, 1.7), 1.2, 1.2, 0.08, tx, tTop - 2.0 - 0.04, tz + 1.72, { rx: PI / 2, seg: 20 });
    b.torus('metal', C.brass, 1.26, 0.12, tx, tTop - 2.0, tz + 1.78, { seg: 24 });
    const cg = b.part(tx, tTop - 2.0, tz + 1.9);
    cg.extrude('paint', C.iron, gearShape(0.95, 10, 0.16, 0.6), 0.1, 0, 0, 0);
    cg.box('paint', C.iron, 0.12, 0.8, 0.08, 0, 0, 0.04);
    cg.box('paint', C.iron, 0.6, 0.1, 0.08, 0.3, -0.05, 0.04);
    b.anim((t) => {
      cg.node.rotation.z = -t * 0.25;
    });
    win(b, tx, 3.2, tz + 1.7, 0.9, 1.5, 0, { bars: [2, 3], pool: 1.6 });
    win(b, tx, 6.2, tz + 1.7, 0.9, 1.2, 0, { bars: [2, 2], sill: false });
    win(b, tx - 1.7, 5.0, tz, 0.9, 1.4, -PI / 2, { bars: [2, 3] });
    top = Math.max(top, tTop + 3.4);
    stringLights(b, [tx + 1.7, H + 0.2, zf + 0.35], [W / 2, H + 0.2, zf + 0.35], 16, [C.warm, C.red, C.green, C.gold], 0.35);
    icicles(b, [-W / 2, H + 0.3, zf + 0.27], [W / 2, H + 0.3, zf + 0.27], 22, 5);
  }

  // dressing
  crate(b, 0.9, doorX - 2.1 + (L === 3 ? 4.3 : 0), 0, zf + 1.3, 0.3);
  crate(b, 0.7, doorX - 2.0 + (L === 3 ? 4.3 : 0), 0.9, zf + 1.25, -0.2);
  if (L === 1) {
    gift(b, C.red, C.gold, 0.7, 0.55, 0.7, winX - 0.2, 0, zf + 1.4, 0.4);
    gift(b, 0x2f7d7a, C.cream, 0.5, 0.5, 0.5, winX + 0.6, 0, zf + 1.1, -0.3);
  }
  cornerDrifts(b, W, D, cz, rng);
  return { w: W + 1.6, d: D + (L >= 2 ? 5.6 : 2), h: top, door: [doorX, 0, zf + 2] };
}

// =================================================================== MAILROOM

function letterPile(b: Builder, x: number, y: number, z: number, r: number, rng: Rng, n = 12): void {
  b.sph('paint', 0xf1ece0, r, x, y, z, { sy: 0.42, seg: 10 });
  for (let k = 0; k < n; k++) {
    const a = rng.range(0, PI * 2);
    const rr = rng.range(0, r * 0.95);
    const h = y + r * 0.42 * Math.sqrt(Math.max(0, 1 - (rr / r) ** 2)) * 0.9;
    const s = rng.range(0.42, 0.62);
    const ex = x + Math.cos(a) * rr;
    const ez = z + Math.sin(a) * rr;
    const rx = rng.range(-0.5, 0.5);
    const ry = rng.range(0, PI);
    const rz = rng.range(-0.5, 0.5);
    b.box('paint', rng.chance(0.8) ? 0xfbf8f0 : 0xe8d9b0, s, 0.03, s * 0.66, ex, h, ez, { rx, ry, rz });
    if (rng.chance(0.6)) b.box('paint', rng.chance(0.7) ? C.red : 0x2f5fa8, s * 0.22, 0.035, s * 0.22, ex, h + 0.012, ez, { rx, ry, rz });
  }
}

function sack(b: Builder, x: number, y: number, z: number, r: number, rng: Rng): void {
  const c = rng.pick([0xd8bf8e, 0xcbb07c, 0xe2cda2]);
  b.sph('paint', c, r, x, y + r * 0.85, z, { sy: 1.05, sx: rng.range(0.9, 1.1), seg: 9 });
  b.cyl('paint', c, r * 0.3, r * 0.42, r * 0.4, x, y + r * 1.75, z, { seg: 7 });
  b.cyl('paint', C.red, r * 0.36, r * 0.36, 0.06, x, y + r * 1.82, z, { seg: 7 });
}

function giantMailbox(b: Builder, x: number, y: number, z: number, s: number, rng: Rng, flagPart: Builder | null): void {
  b.at(x, y, z, () => {
    const w = 1.5 * s;
    const h = 1.7 * s;
    const len = 2.6 * s;
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0);
    shape.lineTo(w / 2, 0);
    shape.lineTo(w / 2, h - w / 2);
    shape.absarc(0, h - w / 2, w / 2, 0, PI, false);
    shape.lineTo(-w / 2, 0);
    b.extrude('paint', C.red, shape, len, 0, 0, 0, { bevel: 0.06 * s, curve: 12 });
    // dark mouth and the open door hanging down
    const mouth = new THREE.Shape();
    const mw = w * 0.84;
    mouth.moveTo(-mw / 2, 0.1 * s);
    mouth.lineTo(mw / 2, 0.1 * s);
    mouth.lineTo(mw / 2, h - w / 2);
    mouth.absarc(0, h - w / 2, mw / 2, 0, PI, false);
    mouth.lineTo(-mw / 2, 0.1 * s);
    b.extrude('paint', 0x1a0d10, mouth, 0.06, 0, 0, len / 2 + 0.01, { curve: 12 });
    b.extrude('glow', hdr(C.warm, 0.9), mouth, 0.02, 0, 0.0, len / 2 - 0.1, { curve: 12 });
    b.extrude('paint', 0xa01424, shape, 0.1 * s, 0, -h * 0.28, len / 2 + h * 0.3, { rx: PI / 2 + 1.0, curve: 12 });
    // gold bands and snow
    for (const k of [-0.36, 0.36]) b.box('metal', C.gold, w + 0.05, 0.12 * s, 0.12 * s, 0, 0.3 * s, k * len);
    b.sph('snow', C.snow, w * 0.52, 0, h - 0.12 * s, 0, { sy: 0.36, sz: (len / w) * 0.9, seg: 10 });
    for (const sx of [-1, 1]) b.at(sx * (w / 2 + 0.03), 0.42 * s, 0, () => strokeText(b, 'paint', C.cream, 'MAIL', 0.62 * s, 0, 0, 0, { th: 0.1 * s }), { ry: (sx * PI) / 2 });
    // letters spilling out
    for (let k = 0; k < 9; k++) {
      const e = rng.range(0.42, 0.6) * s;
      b.box('paint', 0xfbf8f0, e, 0.03, e * 0.66, rng.range(-0.4, 0.4) * s, 0.2 * s - k * 0.02, len / 2 + rng.range(0.1, 1.3) * s, {
        rx: rng.range(-0.6, 0.3),
        ry: rng.range(0, PI),
        rz: rng.range(-0.4, 0.4),
      });
    }
    // flag
    const f = flagPart ?? b;
    const addFlag = (bb: Builder) => {
      bb.box('metal', C.gold, 0.08 * s, 1.3 * s, 0.1 * s, 0, 0, 0);
      bb.box('paint', C.gold, 0.06 * s, 0.5 * s, 0.7 * s, 0, 0.82 * s, -0.3 * s);
    };
    if (flagPart) addFlag(f);
    else b.at(w / 2 + 0.06 * s, h * 0.42, len * 0.2, () => addFlag(b));
  });
}

export function buildMailroom(b: Builder, L: Lvl, rng: Rng): Meta {
  const i = L - 1;
  const W = [8, 10, 11.5][i];
  const D = [6.5, 7.5, 8.5][i];
  const H = [3.6, 4.0, 4.4][i];
  const rise = [2.0, 2.3, 2.6][i];
  const zf = 1.6;
  const zb = zf - D;
  const cz = (zf + zb) / 2;
  const ox = L === 1 ? -1.6 : L === 2 ? -1.6 : -0.4; // hall centre x
  const blue = 0x4380dc;
  const blueDark = 0x2f5aa6;
  const roofC = 0xd8a039;
  const trim = C.cream;
  let top = H + rise + 1;

  b.at(ox, 0, 0, () => {
    b.box('paint', C.stone, W + 0.5, 0.5, D + 0.5, 0, 0, cz, { r: 0.08 });
    b.box('wood', blue, W, H, D, 0, 0.3, cz, { g: 0.62 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('paint', trim, 0.36, H, 0.36, sx * (W / 2 - 0.05), 0.3, cz + sz * (D / 2 - 0.05));
    b.box('paint', trim, W + 0.3, 0.3, D + 0.3, 0, H + 0.05, cz, { r: 0.06 });
    b.box('paint', C.red, W + 0.08, 0.36, D + 0.08, 0, 1.25, cz);
    gableRoof(b, roofC, D + 0.2, W, rise, 0, H + 0.33, cz, { ry: PI / 2, wall: blueDark, snow: 0.56, over: 0.55 });
    icicles(b, [-W / 2, H + 0.2, zf + 0.6], [W / 2, H + 0.2, zf + 0.6], Math.round(W * 1.4), 3 + L);

    // front: red double door, letters pouring out of it and out of the windows
    door(b, 0, 0.3, zf, 1.9, 2.5, 0, { c: C.red, double: true });
    letterPile(b, 0.5, 0.3, zf + 1.5, 1.25, rng, 16);
    const wx = W / 2 - 1.5;
    for (const sx of [-1, 1]) {
      win(b, sx * wx, 2.35, zf, 1.4, 1.5, 0, { bars: [2, 2], pool: 2 });
      if (sx > 0 || L > 1) letterPile(b, sx * wx + 0.2, 0, zf + 0.9, 0.8, rng, 8);
    }
    // round attic window + sign
    b.cyl('paint', trim, 0.62, 0.62, 0.12, 0, H + 0.33 + rise * 0.42 - 0.06, zf + 0.05, { rx: PI / 2, seg: 16 });
    if (L === 1) {
      b.box('wood', C.cream, 2.6, 0.72, 0.1, 0, 3.05, zf + 0.12, { r: 0.03 });
      strokeText(b, 'paint', blueDark, 'POST', 0.44, 0, 3.2, zf + 0.2);
    } else {
      b.box('paint', C.black, 3.3, 1.0, 0.12, 0, 3.0, zf + 0.14, { r: 0.04 });
      strokeText(b, 'glow', hdr(C.gold, 2.2), 'POST', 0.62, 0, 3.18, zf + 0.24);
    }
    b.cyl('glow', hdr(C.warm, 1.8), 0.48, 0.48, 0.06, 0, H + 0.33 + rise * 0.42 - 0.03, zf + 0.1, { rx: PI / 2, seg: 16 });
    b.box('paint', trim, 0.07, 0.96, 0.05, 0, H + 0.33 + rise * 0.42 - 0.48, zf + 0.14);
    b.box('paint', trim, 0.96, 0.07, 0.05, 0, H + 0.33 + rise * 0.42 - 0.035, zf + 0.14);

    // side windows
    for (const z of L === 1 ? [cz] : [cz - 1.6, cz + 1.6]) {
      win(b, W / 2, 2.35, z, 1.2, 1.4, PI / 2, { pool: 1.8 });
      win(b, -W / 2, 2.35, z, 1.2, 1.4, -PI / 2, { pool: 1.8 });
    }
    // sacks by the door
    const sacks = [3, 5, 7][i];
    for (let k = 0; k < sacks; k++) sack(b, -1.7 - (k % 3) * 0.75 + rng.range(-0.1, 0.1), k >= 3 ? 0.75 : 0, zf + 0.8 + (k % 2) * 0.55 + (k >= 3 ? 0.2 : 0), rng.range(0.42, 0.55), rng);
    chimney(b, -W / 2 + 1.4, H + 0.33 + rise * 0.3, cz - D * 0.22, 0.8, rise * 0.7 + 1.0, 0x8a4636, 0.5);
    cornerDrifts(b, W, D, cz, rng);
  });

  // the giant mailbox on its candy pole, flag waving
  const ms = [1.0, 1.25, 1.55][i];
  const mx = ox + W / 2 + [1.75, 1.9, 1.8][i];
  const mz = [3.2, 3.4, 3.6][i];
  const poleH = [2.3, 2.9, 3.6][i];
  for (let k = 0; k < 8; k++) b.cyl('paint', k % 2 ? C.cream : C.red, 0.2 * ms, 0.2 * ms, poleH / 8 + 0.01, mx, (poleH * k) / 8, mz, { seg: 10 });
  b.box('wood', C.wood, 1.2 * ms, 0.14, 2.2 * ms, mx, poleH, mz);
  b.drift(0.8 * ms, mx, 0, mz, 0.4);
  const flag = b.part(mx + 0.82 * ms, poleH + 0.14 + 0.7 * ms, mz + 0.5 * ms);
  giantMailbox(b, mx, poleH + 0.14, mz, ms, rng, flag);
  b.anim((t) => {
    flag.node.rotation.x = -0.25 + Math.sin(t * 1.4) * 0.3;
  });
  b.pool(C.warm, 2.4 * ms, mx, mz + 2.2 * ms, 0.3);
  top = Math.max(top, poleH + 1.9 * ms + 0.5);

  // pneumatic tubes with canisters whizzing through
  if (L >= 2) {
    const tubes: [number, number, number][][] = [];
    const rx0 = ox - W / 4;
    const ry0 = H + 0.33 + rise * 0.5;
    if (L === 2) {
      tubes.push([
        [rx0, ry0, cz + 1.2],
        [rx0, ry0 + 2.6, cz + 1.4],
        [rx0 - 2.2, ry0 + 3.0, cz + 2.6],
        [ox - W / 2 - 1.3, ry0 + 0.6, zf + 1.6],
        [ox - W / 2 - 1.4, 1.2, zf + 1.9],
      ]);
    } else {
      const tx = ox - W / 2 + 0.6;
      const tzz = zb + 2.1;
      tubes.push([
        [tx + 1.0, 10.4, tzz + 1.0],
        [tx + 2.4, 11.6, tzz + 1.8],
        [ox + 0.5, 10.6, cz + 0.6],
        [ox + 1.4, ry0 + 1.6, cz + 0.9],
        [ox + 1.5, ry0 + 0.2, cz + 0.9],
      ]);
      tubes.push([
        [tx - 0.6, 9.4, tzz + 1.9],
        [tx - 1.2, 10.4, tzz + 3.6],
        [tx - 1.5, 7.0, zf + 1.4],
        [tx - 1.4, 3.0, zf + 2.4],
        [tx - 1.3, 1.2, zf + 2.5],
      ]);
      tubes.push([
        [mx, poleH + 1.9 * ms, mz - 0.6 * ms],
        [mx - 0.2, poleH + 3.6 * ms, mz - 1.4],
        [ox + W / 4 + 0.6, ry0 + 2.8, cz + 0.6],
        [ox + W / 4, ry0 + 0.1, cz + 0.4],
      ]);
    }
    tubes.forEach((pts, ti) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
      b.tube('glass', 0x9fe4ff, 0.34, pts, { seg: 28, radial: 8 });
      const rings = 7;
      for (let k = 0; k <= rings; k++) {
        const p = curve.getPointAt(k / rings);
        const tan = curve.getTangentAt(k / rings);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
        b.add('metal', new THREE.TorusGeometry(0.37, 0.06, 5, 12), C.brass, new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)));
      }
      const last = pts[pts.length - 1];
      if (last[1] < 2) {
        b.box('paint', C.red, 1.1, 1.2, 1.1, last[0], 0, last[2], { r: 0.1 });
        b.snowCap(1.1, 1.1, last[0], 1.2, last[2], 0.16);
      }
      const can = b.part(0, 0, 0);
      can.sph('glow', hdr(ti % 2 ? C.cyan : C.gold, 2.2), 0.22, 0, 0, 0, { sy: 1.5, seg: 7 });
      b.anim((t) => {
        const k = (((t * 0.22 + ti * 0.37) % 1) + 1) % 1;
        curve.getPointAt(k, can.node.position);
      });
      top = Math.max(top, ...pts.map((p) => p[1] + 0.6));
    });
  }

  // level 3: sorting tower
  if (L === 3) {
    const tx = ox - W / 2 + 0.6;
    const tz = zb + 2.1;
    const tTop = 10.2;
    b.box('wood', blueDark, 3.6, tTop - 0.3, 3.6, tx, 0.3, tz, { g: 0.6 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('paint', trim, 0.3, tTop - 0.3, 0.3, tx + sx * 1.75, 0.3, tz + sz * 1.75);
    b.box('paint', trim, 4.1, 0.3, 4.1, tx, tTop, tz, { r: 0.06 });
    b.box('paint', C.red, 3.7, 0.36, 3.7, tx, 7.6, tz);
    pyramidRoof(b, roofC, 4.1, 2.4, tx, tTop + 0.3, tz);
    b.sph('metal', C.gold, 0.28, tx, tTop + 2.85, tz);
    for (const y of [5.4, 8.9]) win(b, tx, y, tz + 1.8, 1.2, 1.3, 0, { bars: [2, 2] });
    win(b, tx - 1.8, 6.4, tz, 1.1, 1.3, -PI / 2);
    win(b, tx + 1.8, 8.9, tz, 1.1, 1.3, PI / 2);
    top = Math.max(top, tTop + 3.2);
    stringLights(b, [ox - W / 2, H + 0.25, zf + 0.7], [ox + W / 2, H + 0.25, zf + 0.7], 14, [C.warm, C.red, C.gold, 0x6aa8ff], 0.3);
  }
  // hand cart
  if (L >= 2) {
    const cx = ox + 2.6;
    const czz = zf + 3.4;
    b.box('wood', C.woodLight, 1.6, 0.14, 1.0, cx, 0.5, czz, { ry: 0.3 });
    for (const sx of [-1, 1]) b.cyl('paint', C.black, 0.34, 0.34, 0.12, cx + sx * 0.25, 0.0, czz + sx * 0.62, { rx: PI / 2, ry: 0.3, seg: 10 });
    sack(b, cx - 0.2, 0.62, czz, 0.42, rng);
    sack(b, cx + 0.45, 0.62, czz - 0.1, 0.36, rng);
  }
  return { w: 15.6, d: D + 6, h: top, door: [ox, 0, zf + 2.6] };
}

// =================================================================== STABLE

function hayBale(b: Builder, x: number, y: number, z: number, ry = 0, round = false): void {
  if (round) {
    b.cyl('paint', 0xf2b136, 0.6, 0.6, 1.0, x, y + 0.6 - 0.5, z, { rx: PI / 2, ry, seg: 10 });
    b.sph('snow', C.snow, 0.56, x, y + 1.1, z, { sy: 0.28, seg: 8 });
  } else {
    b.box('paint', 0xf2b136, 1.1, 0.55, 0.6, x, y, z, { ry, r: 0.07 });
    b.box('paint', 0x8a5a2a, 1.12, 0.05, 0.08, x, y + 0.26, z + 0.0, { ry });
  }
}

function fence(b: Builder, pts: readonly (readonly [number, number])[], h = 1.1, c: number = C.woodLight): void {
  for (let k = 0; k < pts.length; k++) {
    const [x, z] = pts[k];
    b.box('wood', c, 0.2, h + 0.15, 0.2, x, 0, z);
    b.snowCap(0.26, 0.26, x, h + 0.15, z, 0.12);
    if (k < pts.length - 1) {
      const [x1, z1] = pts[k + 1];
      for (const y of [h * 0.45, h * 0.85]) b.pipe('paint', c, 0.055, [x, y, z], [x1, y, z1], 5);
    }
  }
}

export function buildStable(b: Builder, L: Lvl, rng: Rng): Meta {
  const i = L - 1;
  const W = [6.6, 7.6, 8.6][i];
  const D = [6.6, 8.0, 9.0][i];
  const H = [3.0, 3.4, 3.9][i];
  const rise = [3.0, 3.4, 3.9][i];
  const ox = [-2.6, -1.6, 1.4][i];
  const zf = [1.6, 1.6, 1.0][i];
  const zb = zf - D;
  const cz = (zf + zb) / 2;
  const wallC = 0xb9793f;
  const wallDark = 0x82532c;
  const roofC = 0x2f8a62;
  const trim = C.cream;
  let top = 0;

  // gambrel profile
  const a = W / 2;
  const gam = (ov: number, up: number): [number, number][] => [
    [-a - ov, -ov * 1.6 + up],
    [-a * 0.56, rise * 0.66 + up],
    [0, rise + up],
    [a * 0.56, rise * 0.66 + up],
    [a + ov, -ov * 1.6 + up],
  ];

  b.at(ox, 0, 0, () => {
    b.box('paint', C.stone, W + 0.4, 0.45, D + 0.4, 0, 0, cz, { r: 0.08 });
    b.box('wood', wallC, W, H, D, 0, 0.3, cz, { g: 0.6 });
    const yw = H + 0.3;
    b.prism('wood', wallC, gam(0, 0), D, 0, yw, cz);
    const outer = gam(0.4, 0.24);
    const inner = gam(0.4, 0).reverse();
    b.prism('roof', roofC, [...outer, ...inner], D + 0.9, 0, yw, cz);
    // snow on the shallow upper slopes
    const sn: [number, number][] = [
      [-a * 0.6, rise * 0.62 + 0.26],
      [-a * 0.52, rise * 0.7 + 0.5],
      [0, rise + 0.58],
      [a * 0.52, rise * 0.7 + 0.5],
      [a * 0.6, rise * 0.62 + 0.26],
      [0, rise + 0.2],
    ];
    b.prism('snow', C.snow, sn, D + 0.8, 0, yw, cz, { bevel: 0.07 });
    for (const sx of [-1, 1]) b.box('snow', C.snow, 0.5, 0.2, D + 0.7, sx * (a + 0.2), yw - 0.25, cz, { rz: sx * -1.0, r: 0.08 });
    // white trim on the front gable
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('paint', trim, 0.3, H, 0.3, sx * (W / 2 - 0.05), 0.3, cz + sz * (D / 2 - 0.05));
    b.box('paint', trim, W + 0.1, 0.24, 0.2, 0, yw - 0.1, zf + 0.02);

    // barn doors, slightly open with light spilling out
    const dw = 1.5;
    const dh = 2.6;
    b.box('glow', hdr(C.warm, 1.5), 0.5, dh, 0.05, 0, 0.3, zf + 0.04);
    for (const sx of [-1, 1]) {
      b.at(sx * (dw / 2 + 0.2), 0.3, zf + 0.1, () => {
        b.box('wood', wallDark, dw, dh, 0.12, 0, 0, 0);
        b.box('paint', trim, dw, 0.14, 0.05, 0, 0, 0.08);
        b.box('paint', trim, dw, 0.14, 0.05, 0, dh - 0.14, 0.08);
        for (const s2 of [-1, 1]) b.box('paint', trim, 0.14, dh, 0.05, s2 * (dw / 2 - 0.07), 0, 0.08);
        b.box('paint', trim, 0.14, Math.hypot(dw, dh) - 0.2, 0.05, 0, dh / 2 - (Math.hypot(dw, dh) - 0.2) / 2, 0.08, { rz: Math.atan2(dw, dh) });
        b.box('paint', trim, 0.14, Math.hypot(dw, dh) - 0.2, 0.05, 0, dh / 2 - (Math.hypot(dw, dh) - 0.2) / 2, 0.08, { rz: -Math.atan2(dw, dh) });
      });
    }
    b.pool(C.warm, 3, 0, zf + 2, 0.4);
    // hay loft door with hay bursting out
    const ly = yw + rise * 0.2;
    b.box('paint', trim, 1.9, 1.7, 0.12, 0, ly - 0.1, zf + 0.04);
    b.box('glow', hdr(C.amber, 1.3), 1.6, 1.4, 0.06, 0, ly, zf + 0.1);
    b.sph('paint', 0xf5bd45, 0.85, 0, ly + 0.25, zf + 0.3, { sy: 0.62, sz: 0.6, seg: 9 });
    b.sph('paint', 0xe8a52e, 0.5, 0.55, ly + 0.2, zf + 0.5, { sy: 0.6, seg: 7 });
    b.sph('paint', 0xf7c855, 0.4, -0.6, ly + 0.1, zf + 0.45, { sy: 0.7, seg: 7 });
    // hoist beam with a swinging bale
    const by = yw + rise - 0.25;
    b.box('wood', wallDark, 0.24, 0.24, 2.0, 0, by, zf + 0.8);
    const sw = b.part(0, by, zf + 1.55);
    sw.cyl('paint', 0x3a2a1a, 0.03, 0.03, 1.4, 0, -1.4, 0, { seg: 5 });
    sw.box('paint', 0xf2b136, 1.0, 0.55, 0.6, 0, -1.95, 0, { r: 0.07 });
    sw.box('paint', 0x8a5a2a, 1.02, 0.05, 0.64, 0, -1.7, 0);
    b.anim((t) => {
      sw.node.rotation.z = Math.sin(t * 1.1) * 0.12;
    });
    // lanterns either side of the door
    for (const sx of [-1, 1]) {
      b.box('metal', C.iron, 0.1, 0.1, 0.4, sx * (dw + 0.75), 2.9, zf + 0.2);
      b.sph('glow', hdr(C.warm, 2.4), 0.16, sx * (dw + 0.75), 2.72, zf + 0.36, { seg: 7 });
    }
    // side windows
    for (const z of L === 1 ? [cz] : [cz - D * 0.22, cz + D * 0.22]) {
      win(b, W / 2, 2.0, z, 1.0, 1.0, PI / 2, { pool: 1.6, frame: trim });
      if (L === 1) win(b, -W / 2, 2.0, z, 1.0, 1.0, -PI / 2, { pool: 1.6, frame: trim });
    }
    top = yw + rise + 0.8;

    // cupola + weathervane
    if (L >= 2) {
      const cy = yw + rise + 0.1;
      b.box('wood', wallC, 1.5, 1.2, 1.5, 0, cy - 0.3, cz);
      for (const r of [0, PI / 2, PI, -PI / 2]) b.at(0, cy + 0.35, cz, () => b.box('glow', hdr(C.warm, 1.6), 0.8, 0.55, 0.05, 0, 0, 0.76), { ry: r });
      pyramidRoof(b, roofC, 1.6, 1.1, 0, cy + 0.9, cz);
      b.cyl('metal', C.iron, 0.04, 0.04, 1.0, 0, cy + 1.9, cz, { seg: 5 });
      const vane = b.part(0, cy + 2.8, cz);
      vane.box('metal', C.gold, 1.3, 0.06, 0.04, 0, 0, 0);
      vane.cone('metal', C.gold, 0.16, 0.34, 0.7, -0.14, 0, { rz: -PI / 2, seg: 4 });
      vane.box('metal', C.gold, 0.4, 0.34, 0.04, -0.55, -0.02, 0);
      b.anim((t) => {
        vane.node.rotation.y = Math.sin(t * 0.4) * 0.9 + Math.sin(t * 1.7) * 0.15;
      });
      top = cy + 3.1;
    }
    // lean-to stalls on the left
    if (L >= 2) {
      const lw = 3.0;
      const lx = -W / 2 - lw / 2;
      const ld = D * 0.78;
      b.box('wood', wallDark, lw, 2.4, ld, lx, 0.2, cz, { g: 0.65 });
      b.box('roof', roofC, lw + 0.5, 0.2, ld + 0.6, lx - 0.05, 2.75, cz, { rz: 0.26 });
      b.box('snow', C.snow, lw * 0.75, 0.24, ld + 0.4, lx + 0.2, 2.98, cz, { rz: 0.26, r: 0.1 });
      const stalls = L === 2 ? 2 : 3;
      for (let k = 0; k < stalls; k++) {
        const z = cz - ld / 2 + (ld * (k + 0.5)) / stalls;
        b.box('glow', hdr(C.amber, 1.2), 0.05, 0.9, 1.1, lx - lw / 2 - 0.02, 1.35, z);
        b.box('wood', wallC, 0.1, 1.1, 1.3, lx - lw / 2 - 0.04, 0.25, z);
        b.box('paint', trim, 0.06, 0.1, 1.3, lx - lw / 2 - 0.1, 1.25, z);
        b.pool(C.amber, 1.5, lx - lw / 2 - 1.2, z, 0.25);
      }
    }
    cornerDrifts(b, W, D, cz, rng, 0.9);
  });

  // paddock
  const px0 = L === 3 ? ox - 0.5 : ox + W / 2 + 0.5;
  const px1 = L === 3 ? 7.6 : Math.min(7.6, px0 + [5.4, 6.6, 0][i]);
  const pz0 = L === 3 ? zf + 1.2 : zb + 1.2;
  const pz1 = L === 3 ? 7.6 : zf + [2.4, 4.6, 0][i];
  const pts: [number, number][] = [];
  const nx = Math.max(2, Math.round((px1 - px0) / 2.2));
  const nz = Math.max(2, Math.round((pz1 - pz0) / 2.2));
  if (L === 3) {
    for (let k = 0; k <= nx; k++) pts.push([px0 + ((px1 - px0) * k) / nx, pz1]);
    for (let k = 1; k <= nz; k++) pts.push([px1, pz1 - ((pz1 - pz0) * k) / nz]);
    fence(b, pts);
    fence(b, [[px0, pz1], [px0, pz1 - 2.2], [px0, pz0 + 1.6]]);
  } else {
    const ring: [number, number][] = [];
    ring.push([px0, pz1]);
    for (let k = 1; k <= nx; k++) ring.push([px0 + ((px1 - px0) * k) / nx, pz1]);
    for (let k = 1; k <= nz; k++) ring.push([px1, pz1 - ((pz1 - pz0) * k) / nz]);
    for (let k = 1; k <= nx; k++) ring.push([px1 - ((px1 - px0) * k) / nx, pz0]);
    fence(b, ring);
  }
  const pcx = (px0 + px1) / 2;
  const pcz = (pz0 + pz1) / 2;
  hayBale(b, pcx + 1.0, 0, pcz - 0.6, 0.4, true);
  hayBale(b, pcx - 0.8, 0, pcz + 0.9, 0.2);
  hayBale(b, pcx - 0.6, 0.55, pcz + 0.95, -0.2);
  if (L >= 2) hayBale(b, pcx + 1.6, 0, pcz + 1.1, 1.2, true);
  // trough
  b.box('wood', wallDark, 1.8, 0.5, 0.7, pcx - 0.4, 0.15, pcz - 1.3, { r: 0.05 });
  b.box('metal', 0x9fd0ee, 1.6, 0.04, 0.5, pcx - 0.4, 0.62, pcz - 1.3);
  for (const sx of [-1, 1]) b.box('wood', wallDark, 0.14, 0.2, 0.7, pcx - 0.4 + sx * 0.7, 0, pcz - 1.3);
  // lantern post in the paddock
  b.cyl('wood', wallDark, 0.09, 0.11, 2.6, px1 - 0.3, 0, pz1 - 0.3, { seg: 6 });
  b.box('metal', C.iron, 0.5, 0.06, 0.06, px1 - 0.5, 2.5, pz1 - 0.3);
  b.sph('glow', hdr(C.warm, 2.4), 0.17, px1 - 0.72, 2.3, pz1 - 0.3, { seg: 7 });
  b.pool(C.warm, 3.2, px1 - 0.9, pz1 - 0.6, 0.38);

  // silo
  if (L >= 2) {
    const sx = L === 2 ? ox + W / 2 + 1.9 : ox + W / 2 + 0.2 - 1.6;
    const sz = L === 2 ? zb + 0.2 : zb - 0.0;
    const sh = L === 2 ? 6.5 : 0;
    if (sh) {
      b.cyl('paint', 0xcfd6de, 1.3, 1.3, sh, sx, 0, sz, { seg: 16, g: 0.7 });
      for (let k = 1; k < 5; k++) b.torus('metal', C.steel, 1.31, 0.04, sx, (sh * k) / 5, sz, { rx: PI / 2, seg: 16 });
      b.dome('roof', roofC, 1.36, sx, sh, sz, { sy: 0.8 });
      b.dome('snow', C.snow, 1.0, sx, sh + 0.52, sz, { sy: 0.5 });
      b.box('glow', hdr(C.warm, 1.5), 0.5, 0.6, 0.06, sx, sh - 1.4, sz + 1.3);
      top = Math.max(top, sh + 1.4);
    }
  }

  // level 3: silo behind + the reindeer landing pad with lights and a windsock
  if (L === 3) {
    const sx = ox - W / 2 - 4.6;
    const sz = zb + 1.5;
    const sh = 8.5;
    b.cyl('paint', 0xcfd6de, 1.5, 1.5, sh, sx, 0, sz, { seg: 16, g: 0.7 });
    for (let k = 1; k < 6; k++) b.torus('metal', C.steel, 1.51, 0.045, sx, (sh * k) / 6, sz, { rx: PI / 2, seg: 16 });
    b.dome('roof', roofC, 1.58, sx, sh, sz, { sy: 0.8 });
    b.dome('snow', C.snow, 1.15, sx, sh + 0.6, sz, { sy: 0.5 });
    b.box('glow', hdr(C.warm, 1.5), 0.5, 0.7, 0.06, sx, sh - 1.6, sz + 1.5);
    b.sph('glow', hdr(C.chartRed, 2.4), 0.14, sx, sh + 1.45, sz, { seg: 6 });
    top = Math.max(top, sh + 1.6);

    const cx = -4.3;
    const cz2 = 4.2;
    const pr = 3.3;
    b.cyl('paint', 0x2b3346, pr, pr + 0.15, 0.3, cx, 0, cz2, { seg: 28 });
    b.torus('paint', C.cream, pr * 0.78, 0.09, cx, 0.31, cz2, { rx: PI / 2, seg: 32, tub: 4 });
    b.at(cx, 0.32, cz2, () => strokeText(b, 'paint', C.cream, 'R', 2.6, 0, -1.3, 0, { th: 0.34 }), { rx: -PI / 2 });
    for (let k = 0; k < 12; k++) {
      const an = (k / 12) * PI * 2;
      const c = k % 2 ? C.green : C.gold;
      b.cyl('metal', C.iron, 0.12, 0.14, 0.2, cx + Math.cos(an) * pr, 0.28, cz2 + Math.sin(an) * pr, { seg: 6 });
      b.sph('glow', hdr(c, 2.4), 0.15, cx + Math.cos(an) * pr, 0.55, cz2 + Math.sin(an) * pr, { seg: 6 });
    }
    b.pool(C.green, pr + 2.2, cx, cz2, 0.28, 0.34);
    // windsock
    const wx = cx - pr + 0.2;
    const wz = cz2 - pr - 0.2;
    b.cyl('metal', C.steel, 0.06, 0.08, 4.2, wx, 0, wz, { seg: 6 });
    const sock = b.part(wx, 4.1, wz);
    for (let k = 0; k < 4; k++) sock.cyl('paint', k % 2 ? C.cream : C.red, 0.26 - k * 0.04, 0.3 - k * 0.04, 0.42, 0.3 + k * 0.41, -0.21, 0, { rz: -PI / 2, seg: 8, open: true });
    b.anim((t) => {
      sock.node.rotation.y = 0.5 + Math.sin(t * 0.9) * 0.35;
      sock.node.rotation.z = -0.25 + Math.sin(t * 2.3) * 0.08;
    });
  }
  return { w: 15.6, d: 15, h: top, door: [ox, 0, zf + 2.4] };
}

// =================================================================== LAB

function vat(b: Builder, x: number, z: number, r: number, h: number, c: number = C.cyan): void {
  b.cyl('metal', C.iron, r + 0.12, r + 0.2, 0.4, x, 0, z, { seg: 14 });
  b.cyl('glow', hdr(c, 1.5), r * 0.8, r * 0.8, h * 0.7, x, 0.4, z, { seg: 12 });
  b.cyl('glow', hdr(0xffffff, 1.6), r * 0.8, r * 0.8, 0.05, x, 0.4 + h * 0.7, z, { seg: 12 });
  b.cyl('glass', 0xbff4ff, r, r, h, x, 0.4, z, { seg: 14, open: true });
  b.cyl('metal', C.steel, r + 0.1, r + 0.1, 0.25, x, 0.4 + h, z, { seg: 14 });
  b.dome('metal', C.steel, r * 0.7, x, 0.65 + h, z, { sy: 0.5, seg: 12 });
  b.snowDisc(r * 0.6, x, 0.65 + h + r * 0.34, z, 0.16);
  for (const k of [0.33, 0.66]) b.torus('metal', C.steel, r + 0.02, 0.04, x, 0.4 + h * k, z, { rx: PI / 2, seg: 14 });
  b.pool(c, r * 3.4, x, z, 0.4);
}

export function buildLab(b: Builder, L: Lvl, rng: Rng): Meta {
  const i = L - 1;
  const W = [7, 9, 11][i];
  const D = [6.4, 7.6, 8.8][i];
  const H = [3.4, 3.8, 4.2][i];
  const zf = [2.0, 2.0, 2.0][i];
  const zb = zf - D;
  const cz = (zf + zb) / 2;
  const white = 0xdfe6ee;
  const panel = 0xb9c4d2;
  let top = 0;

  b.box('paint', C.iron, W + 0.3, 0.7, D + 0.3, 0, 0, cz, { r: 0.1 });
  b.box('paint', white, W, H, D, 0, 0.3, cz, { r: 0.45, g: 0.7 });
  // panel seams
  for (let k = 1; k < Math.round(W / 2.2); k++) b.box('paint', panel, 0.06, H - 1.2, D + 0.04, -W / 2 + (W * k) / Math.round(W / 2.2), 0.9, cz);
  // cyan light band under the parapet
  const yb = H + 0.02;
  b.box('glow', hdr(C.cyan, 1.7), W - 0.9, 0.12, 0.04, 0, yb - 0.25, zf + 0.01);
  b.box('glow', hdr(C.cyan, 1.7), 0.04, 0.12, D - 0.9, W / 2 + 0.01, yb - 0.25, cz);
  b.box('glow', hdr(C.cyan, 1.7), 0.04, 0.12, D - 0.9, -W / 2 - 0.01, yb - 0.25, cz);
  b.box('paint', panel, W + 0.3, 0.4, D + 0.3, 0, H + 0.1, cz, { r: 0.12 });
  const yr = H + 0.5;
  b.snowCap(W - 0.3, D - 0.3, 0, yr - 0.1, cz, 0.22);

  // the dome with its glowing core
  const R = [2.3, 2.9, 3.4][i];
  const dz = cz - (L === 3 ? 0.4 : 0);
  const dx = L === 3 ? 0.8 : 0;
  b.cyl('metal', C.steel, R + 0.18, R + 0.3, 0.5, dx, yr - 0.1, dz, { seg: 24 });
  b.cyl('paint', C.black, R - 0.05, R - 0.05, 0.04, dx, yr + 0.4, dz, { seg: 24 });
  b.cyl('metal', C.iron, 0.35, 0.6, 0.8, dx, yr + 0.4, dz, { seg: 10 });
  b.sph('glow', hdr(C.cyan, 2.3), R * 0.36, dx, yr + 1.2 + R * 0.3, dz, { seg: 14 });
  b.sph('glow', hdr(0xffffff, 2.2), R * 0.2, dx, yr + 1.2 + R * 0.3, dz, { seg: 10 });
  for (let k = 0; k < 6; k++) {
    const an = (k / 6) * PI * 2;
    b.cyl('glow', hdr(k % 2 ? C.cyan : C.green, 1.5), 0.22, 0.22, 0.7 + (k % 3) * 0.3, dx + Math.cos(an) * R * 0.66, yr + 0.42, dz + Math.sin(an) * R * 0.66, { seg: 8 });
  }
  b.dome('glass', 0xa8f0ff, R, dx, yr + 0.4, dz, { seg: 24 });
  // ribs
  for (let k = 0; k < 4; k++) b.torus('metal', C.steel, R + 0.01, 0.045, dx, yr + 0.4, dz, { ry: (k * PI) / 4, arc: PI, seg: 20, tub: 5 });
  b.sph('metal', C.steel, 0.22, dx, yr + 0.4 + R, dz, { seg: 8 });
  b.pool(C.cyan, R * 2.4, dx, zf + 2.2, 0.22);
  top = yr + 0.5 + R + 0.3;

  // orbiting rings above the dome (level 3)
  if (L === 3) {
    const ring = b.part(dx, yr + 1.2 + R * 0.3, dz);
    ring.torus('glow', hdr(C.cyan, 2.0), R * 0.62, 0.035, 0, 0, 0, { rx: PI / 2, seg: 28, tub: 4 });
    // second ring rides in the same part, tilted the other way (one draw call for both)
    ring.at(0, 0, 0, () => ring.torus('glow', hdr(C.violet, 2.0), R * 0.5, 0.035, 0, 0, 0, { rx: PI / 2, seg: 24, tub: 4 }), { rx: -1.5, rz: 0.4 });
    b.anim((t) => {
      ring.node.rotation.set(0.6, t * 0.7, 0.3);
    });
  }

  // front: sliding steel door, portholes
  const doorX = L === 1 ? -0.9 : 0;
  b.box('paint', C.iron, 2.5, 2.9, 0.2, doorX, 0.3, zf + 0.02, { r: 0.06 });
  b.box('metal', C.steel, 2.1, 2.5, 0.1, doorX, 0.4, zf + 0.12);
  b.box('paint', C.black, 0.05, 2.5, 0.05, doorX, 0.4, zf + 0.18);
  b.box('glow', hdr(C.cyan, 1.9), 2.1, 0.1, 0.04, doorX, 2.95, zf + 0.15);
  for (const sx of [-1, 1]) b.cyl('glow', hdr(C.cyan, 1.6), 0.26, 0.26, 0.05, doorX + sx * 0.52, 1.95, zf + 0.18, { rx: PI / 2, seg: 12 });
  for (let k = -3; k <= 3; k++) b.box('paint', k % 2 ? C.black : C.gold, 0.32, 0.03, 0.6, doorX + k * 0.32, 0.31, zf + 0.5);
  b.pool(C.cyan, 2.6, doorX, zf + 1.6, 0.4);
  const ports = [1, 2, 2][i];
  for (let k = 0; k < ports; k++) {
    const px = (L === 1 ? 1.9 : k ? -1 : 1) * (L === 1 ? 1 : W / 2 - 1.5);
    b.torus('metal', C.steel, 0.62, 0.1, px, 2.2, zf + 0.04, { seg: 16 });
    b.cyl('glow', hdr(0xbff4ff, 1.7), 0.58, 0.58, 0.05, px, 2.2 - 0.025, zf + 0.04, { rx: PI / 2, seg: 16 });
    b.box('metal', C.steel, 0.07, 1.16, 0.06, px, 1.62, zf + 0.08);
  }
  for (const z of L === 1 ? [cz] : [cz - D * 0.2, cz + D * 0.2]) {
    for (const sx of [-1, 1]) {
      b.at(sx * (W / 2), 2.2, z, () => {
        b.torus('metal', C.steel, 0.55, 0.09, 0, 0, 0.04, { seg: 14 });
        b.cyl('glow', hdr(0xbff4ff, 1.6), 0.5, 0.5, 0.05, 0, -0.025, 0.04, { rx: PI / 2, seg: 14 });
      }, { ry: (sx * PI) / 2 });
      b.pool(C.cyan, 1.8, sx * (W / 2 + 1.4), z, 0.22);
    }
  }
  // "LAB" sign
  if (L >= 2) strokeText(b, 'glow', hdr(C.cyan, 2.2), 'LAB', 0.7, doorX, 3.25 + (L - 2) * 0.2, zf + 0.12);

  // vats
  const vats = [1, 2, 4][i];
  const vx = W / 2 + 1.25;
  if (vats === 1) vat(b, 2.3, zf + 1.6, 0.8, 2.3);
  else {
    vat(b, vx - 0.2, zf - 0.6, 0.85, 2.5);
    vat(b, vx - 0.2, zf - 2.9, 0.85, 3.1, C.green);
    b.pipe('metal', C.steel, 0.1, [vx - 0.2, 2.4, zf - 0.6], [vx - 0.2, 2.4, zf - 2.9]);
    if (vats === 4) {
      vat(b, -vx + 0.2, zf - 0.6, 0.85, 3.1);
      vat(b, -vx + 0.2, zf - 2.9, 0.85, 2.5, C.violet);
      b.pipe('metal', C.steel, 0.1, [-vx + 0.2, 2.4, zf - 0.6], [-vx + 0.2, 2.4, zf - 2.9]);
    }
  }

  // tesla coil
  if (L >= 2) {
    const tx = L === 2 ? -W / 2 + 1.5 : -W / 2 + 1.6;
    const tz = L === 2 ? zf + 3.0 : zf + 3.3;
    const th = L === 2 ? 4.2 : 5.6;
    b.box('paint', C.iron, 1.8, 0.5, 1.8, tx, 0, tz, { r: 0.1 });
    b.cyl('paint', 0x2a3550, 0.42, 0.5, th, tx, 0.5, tz, { seg: 10 });
    for (let k = 0; k < Math.round(th / 0.36); k++) b.torus('metal', 0xc47a3c, 0.48 - k * 0.004, 0.07, tx, 0.7 + k * 0.36, tz, { rx: PI / 2, seg: 12, tub: 5 });
    b.torus('metal', C.steel, 0.9, 0.3, tx, th + 0.75, tz, { rx: PI / 2, seg: 18, tub: 8 });
    b.sph('glow', hdr(C.violet, 2.4), 0.26, tx, th + 0.8, tz, { seg: 8 });
    b.pool(C.violet, 3.4, tx, tz, 0.4);
    const sparks: Builder[] = [];
    for (let s = 0; s < 2; s++) {
      const sp = b.part(tx, th + 0.75, tz);
      for (let arc = 0; arc < 4; arc++) {
        const pts: [number, number, number][] = [[0, 0, 0]];
        const an = rng.range(0, PI * 2);
        const el = rng.range(-0.3, 0.9);
        for (let k = 1; k <= 4; k++) {
          const d = 0.95 + k * 0.55;
          pts.push([Math.cos(an) * d * Math.cos(el) + rng.range(-0.3, 0.3), Math.sin(el) * d + rng.range(-0.3, 0.3), Math.sin(an) * d * Math.cos(el) + rng.range(-0.3, 0.3)]);
        }
        pts[0] = [Math.cos(an) * 0.95, 0, Math.sin(an) * 0.95];
        for (let k = 0; k < pts.length - 1; k++) sp.pipe('glow', hdr(s === 1 ? C.cyan : 0xd9c8ff, 2.6), 0.045, pts[k], pts[k + 1], 4);
      }
      sparks.push(sp);
    }
    b.anim((t) => {
      const f = Math.floor(t * 11);
      const pick = ((f * 2654435761) >>> 0) % 4;
      sparks.forEach((s, k) => {
        s.node.visible = pick === k || (pick === 3 && k === 0);
        s.node.rotation.y = f * 1.3;
      });
    });
    top = Math.max(top, th + 1.6);
  }

  // telescope: small on the roof at level 1-2, a full observatory at level 3
  if (L < 3) {
    const tx = W / 2 - 1.2;
    const tz = zb + 1.3;
    b.cyl('metal', C.iron, 0.1, 0.3, 1.1, tx, yr, tz, { seg: 6 });
    const tel = b.part(tx, yr + 1.2, tz);
    tel.cyl('paint', white, 0.24, 0.2, 1.9, 0, -0.6, 0, { seg: 10 });
    tel.cyl('metal', C.brass, 0.27, 0.27, 0.2, 0, 1.2, 0, { seg: 10 });
    tel.node.rotation.set(0.9, 0.5, 0);
    b.anim((t) => {
      tel.node.rotation.y = 0.5 + Math.sin(t * 0.2) * 0.6;
    });
    top = Math.max(top, yr + 2.6);
  } else {
    const ox = -W / 2 + 1.9;
    const oz = zb + 1.9;
    const oh = 7.4;
    b.cyl('paint', white, 1.9, 2.0, oh - 0.3, ox, 0.3, oz, { seg: 18, g: 0.7 });
    b.cyl('paint', panel, 2.05, 2.05, 0.3, ox, oh, oz, { seg: 18 });
    for (const y of [3.2, 5.6]) b.box('glow', hdr(0xbff4ff, 1.6), 0.6, 0.9, 0.06, ox, y, oz + 1.96);
    const obs = b.part(ox, oh + 0.3, oz);
    obs.dome('paint', 0xc9d3df, 2.0, 0, 0, 0, { seg: 18 });
    obs.box('paint', C.black, 0.9, 1.5, 1.6, 0, 0.9, 1.0, { rx: -0.7 });
    obs.cyl('paint', white, 0.34, 0.28, 2.6, 0, 0.9, 1.3, { rx: 0.85, seg: 10 });
    obs.cyl('metal', C.brass, 0.38, 0.38, 0.25, 0, 1.92, 2.28, { rx: 0.85, seg: 10 });
    obs.dome('snow', C.snow, 1.3, 0, 1.45, -0.5, { sy: 0.42 });
    b.anim((t) => {
      obs.node.rotation.y = 0.5 + Math.sin(t * 0.15) * 1.0;
    });
    top = Math.max(top, oh + 2.9);
    // dish
    const sx = W / 2 - 1.3;
    const sz = zb + 1.2;
    b.cyl('metal', C.iron, 0.1, 0.16, 1.2, sx, yr, sz, { seg: 6 });
    b.lathe('paint', white, [[0.05, 0], [0.5, 0.1], [0.9, 0.34], [1.15, 0.7]], sx, yr + 1.1, sz, { rx: 0.9, ry: 0.6, seg: 14, both: true });
    b.sph('glow', hdr(C.chartRed, 2.2), 0.1, sx + 0.4, yr + 2.05, sz + 0.5, { seg: 6 });
  }

  // gas bottles and crates
  for (let k = 0; k < 2 + i; k++) {
    const x = -W / 2 + 0.6 + k * 0.5;
    b.cyl('metal', k % 2 ? 0x3d8f6a : 0xb9483a, 0.2, 0.2, 1.3, x, 0.3, zf + 0.45, { seg: 8 });
    b.sph('metal', C.steel, 0.2, x, 1.6, zf + 0.45, { sy: 0.6, seg: 8 });
  }
  barrel(b, 0.4, 1.0, W / 2 - 0.7, 0, zf + 0.9, 0x3a4a66);
  crate(b, 0.8, doorX + 2.2, 0, zf + 1.0, 0.2, 0x8a94a6);
  cornerDrifts(b, W, D, cz, rng, 0.9);
  return { w: W + (L >= 2 ? 3 : 1), d: D + 5, h: top, door: [doorX, 0, zf + 2.2] };
}

export { GIFT_COLORS, cornerDrifts };
