/** Backroom, barracks, lounge and vault. Each fits a 16 x 16 m plot, front door facing +Z. */
import * as THREE from 'three';
import type { Rng } from '../../core/rng';
import { Builder, C, barrel, chimney, crate, door, gableRoof, hdr, icicles, mix, stovePipe, stringLights, strokePath, strokeText, win } from './kit';
import { type Lvl, type Meta, cornerDrifts, pyramidRoof } from './buildings-a';

const PI = Math.PI;

/** Pseudo-random 0..1 from an integer (for flicker). */
const hash = (n: number) => (((n * 2654435761) >>> 0) % 1000) / 1000;

// =================================================================== BACKROOM

function van(b: Builder, x: number, z: number, ry: number, dishOnTop: boolean): void {
  b.at(
    x,
    0,
    z,
    () => {
      const body = 0x2b3140;
      // side profile (local x = along the van, front at +x), extruded across the width
      b.prism(
        'metal',
        body,
        [[-2.15, 0.45], [2.15, 0.45], [2.15, 1.2], [1.8, 1.35], [1.25, 2.1], [-2.15, 2.1]],
        2.0,
        0,
        0,
        0,
        { ry: -PI / 2, bevel: 0.08 },
      );
      // blacked-out glass, bumpers, dead headlights, tail lights
      b.box('metal', 0x05060a, 1.7, 0.62, 0.05, 0, 1.4, 1.56, { rx: -0.63 });
      b.box('paint', 0x2a2d38, 2.06, 0.22, 0.2, 0, 0.42, 2.14);
      b.box('paint', 0x2a2d38, 2.06, 0.22, 0.2, 0, 0.42, -2.14);
      for (const sx of [-1, 1]) {
        b.box('paint', 0x3a3f4d, 0.34, 0.16, 0.05, sx * 0.72, 0.86, 2.17);
        b.box('glow', hdr(C.chartRed, 1.3), 0.16, 0.34, 0.05, sx * 0.86, 1.0, -2.17);
        for (const sz of [-1.35, 1.35]) {
          b.cyl('paint', 0x0b0c10, 0.4, 0.4, 0.26, sx * 0.94, 0.4 - 0.13, sz, { rz: PI / 2, seg: 12 });
          b.cyl('metal', 0x555b68, 0.2, 0.2, 0.28, sx * 0.95, 0.4 - 0.14, sz, { rz: PI / 2, seg: 8 });
        }
        b.box('metal', 0x05060a, 0.04, 0.5, 0.7, sx * 1.01, 1.42, 1.0);
      }
      b.pool(C.chartRed, 1.6, 0, -3.0, 0.3);
      b.snowCap(1.8, 3.0, 0, 2.1, -0.5, 0.16);
      b.cyl('metal', 0x2a2d38, 0.025, 0.025, 1.5, 0.7, 2.1, 0.9, { seg: 4, rz: -0.1 });
      if (dishOnTop) {
        b.cyl('metal', 0x2a2d38, 0.05, 0.05, 0.4, -0.3, 2.2, -1.2, { seg: 5 });
        b.lathe('paint', 0xc9d0da, [[0.03, 0], [0.3, 0.06], [0.52, 0.22]], -0.3, 2.55, -1.2, { rx: 0.7, ry: 2.2, seg: 12, both: true });
      }
    },
    { ry },
  );
}

function dish(b: Builder, x: number, y: number, z: number, r: number, ry: number, tilt = 0.8): void {
  b.cyl('metal', C.iron, 0.05, 0.07, 0.7, x, y, z, { seg: 5 });
  b.at(
    x,
    y + 0.75,
    z,
    () => {
      b.lathe('paint', 0xbfc7d2, [[0.04, 0], [r * 0.5, r * 0.1], [r * 0.82, r * 0.3], [r, r * 0.52]], 0, 0, 0, { seg: 14, both: true });
      b.pipe('metal', C.iron, 0.025, [0, 0, 0], [0, r * 0.95, 0], 4);
      b.sph('metal', C.iron, 0.08, 0, r * 0.95, 0, { seg: 6 });
    },
    { rx: tilt, ry },
  );
}

function latticeMast(b: Builder, x: number, y: number, z: number, h: number, base = 0.9, topW = 0.22): void {
  const corner = (k: number, t: number): [number, number, number] => {
    const w = base + (topW - base) * t;
    return [x + (k % 2 ? w : -w) / 2, y + h * t, z + (k < 2 ? w : -w) / 2];
  };
  const order = [0, 1, 3, 2];
  for (const k of order) b.pipe('metal', 0x4a5263, 0.045, corner(k, 0), corner(k, 1), 4);
  const levels = Math.round(h / 1.4);
  for (let l = 0; l <= levels; l++) {
    const t = l / levels;
    for (let k = 0; k < 4; k++) {
      b.pipe('metal', 0x4a5263, 0.028, corner(order[k], t), corner(order[(k + 1) % 4], t), 4);
      if (l < levels) b.pipe('metal', 0x4a5263, 0.022, corner(order[k], t), corner(order[(k + 1) % 4], (l + 1) / levels), 4);
    }
  }
}

export function buildBackroom(b: Builder, L: Lvl, rng: Rng): Meta {
  const i = L - 1;
  const W = [7, 8.8, 10.4][i];
  const D = [5.4, 6.2, 7.0][i];
  const H = [2.9, 3.1, 3.3][i];
  const ox = [-1.3, -1.9, -2.2][i];
  const zf = 0.4;
  const zb = zf - D;
  const cz = (zf + zb) / 2;
  const wall = 0x6a7184;
  const wallDark = 0x434959;
  const pitch = [1.2, 1.3, 1.4][i];
  const roofY = (z: number) => H + 0.3 + (pitch * (zf - z)) / D;
  const ang = Math.atan2(pitch, D);
  let top = 0;

  // shed on cinder blocks
  b.box('paint', C.stone, W - 0.4, 0.3, D - 0.4, ox, 0, cz);
  b.box('wood', wall, W, H, D, ox, 0.3, cz, { g: 0.55 });
  b.prism('wood', wall, [[0, 0], [D, 0], [D, pitch]], W, ox, H + 0.3, zf, { ry: PI / 2 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('paint', wallDark, 0.3, H + (sz < 0 ? pitch : 0), 0.3, ox + sx * (W / 2 - 0.02), 0.3, cz + sz * (D / 2 - 0.02));
  // patchwork corrugated roof
  const sheets = Math.round(W / 1.3);
  const sl = Math.hypot(D, pitch) + 0.9;
  const rusts = [0x8f4a2c, 0x7a3f28, 0x5a4a44, 0x9a5a34, 0x4a4f5c, 0x6e3a26];
  for (let k = 0; k < sheets; k++) {
    const x = ox - W / 2 + (W * (k + 0.5)) / sheets;
    b.box('roof', rusts[(k * 5 + i) % rusts.length], W / sheets + 0.16, 0.08, sl + rng.range(-0.25, 0.25), x, roofY(cz) + 0.02 + (k % 2) * 0.05, cz + rng.range(-0.1, 0.1), { rx: ang });
  }
  for (let k = 0; k < 2 + i; k++) {
    const x = ox + rng.range(-W / 2 + 1, W / 2 - 1);
    const z = cz + rng.range(-D * 0.1, D * 0.35);
    b.box('snow', C.snow, rng.range(1.6, 2.8), 0.22, rng.range(1.2, 2.2), x, roofY(z) + 0.08, z, { rx: ang, r: 0.1 });
  }
  icicles(b, [ox - W / 2, H + 0.22, zf + 0.4], [ox + W / 2, H + 0.22, zf + 0.4], Math.round(W), 9);

  // front: steel door with keypad, boarded-up windows leaking magenta
  const doorX = ox - W / 2 + 1.5;
  b.box('paint', wallDark, 1.5, 2.4, 0.14, doorX, 0.3, zf + 0.02);
  b.box('metal', 0x5a6272, 1.2, 2.2, 0.1, doorX, 0.3, zf + 0.08, { r: 0.03 });
  b.box('glow', hdr(C.magenta, 1.7), 0.6, 0.1, 0.04, doorX, 2.0, zf + 0.14);
  b.box('paint', C.black, 0.22, 0.34, 0.06, doorX + 0.95, 1.35, zf + 0.05);
  b.box('glow', hdr(C.green, 2.2), 0.1, 0.06, 0.03, doorX + 0.95, 1.58, zf + 0.09);
  b.box('paint', C.stone, 1.7, 0.14, 0.7, doorX, 0.2, zf + 0.4);
  b.pool(C.magenta, 2.2, doorX, zf + 1.4, 0.3);
  const boarded = (x: number, y: number, w: number, h: number, ry = 0, px = 0, pz = 0) => {
    b.at(
      x,
      y,
      ry === 0 ? zf : pz,
      () => {
        b.box('paint', wallDark, w + 0.2, h + 0.2, 0.1, 0, -h / 2 - 0.1, 0.02);
        b.box('glow', hdr(C.magenta, 1.9), w, h, 0.05, 0, -h / 2, 0.07);
        for (let k = 0; k < 3; k++) b.box('wood', 0x6a5a48, w + 0.4, h * 0.2, 0.06, 0, -h / 2 + h * (0.08 + k * 0.33), 0.13, { rz: rng.range(-0.12, 0.12) });
      },
      { ry },
    );
    void px;
  };
  boarded(ox + 0.6, 1.9, 1.5, 1.1);
  b.pool(C.magenta, 2.2, ox + 0.6, zf + 1.6, 0.28);
  if (L >= 2) {
    boarded(ox + W / 2 - 1.4, 1.9, 1.3, 1.1);
    b.pool(C.magenta, 2.0, ox + W / 2 - 1.4, zf + 1.5, 0.25);
  }
  boarded(ox + W / 2, 1.9, 1.2, 1.0, PI / 2, 0, cz);
  b.pool(C.magenta, 2.0, ox + W / 2 + 1.4, cz, 0.25);
  // camera
  b.box('paint', C.black, 0.2, 0.2, 0.46, doorX - 0.2, 2.9, zf + 0.3, { rx: 0.4, ry: 0.5 });

  // level 3: a second, taller box bolted on the back with its own roof
  let signBaseY = roofY(zb + 0.5) + 0.2;
  if (L === 3) {
    const uw = 5.2;
    const ux = ox + W / 2 - uw / 2;
    const uz = zb + 1.7;
    b.box('wood', wallDark, uw, 3.0, 3.2, ux, H + 0.6, uz, { g: 0.7 });
    b.box('roof', 0x5a4a44, uw + 0.5, 0.12, 3.8, ux, H + 3.6, uz, { rx: 0.1 });
    b.box('snow', C.snow, uw * 0.7, 0.22, 2.4, ux - 0.4, H + 3.7, uz, { rx: 0.1, r: 0.1 });
    for (const sx of [-1, 1]) {
      b.at(ux + sx * 1.3, H + 2.3, uz + 1.6, () => {
        b.box('paint', C.black, 1.3, 0.9, 0.1, 0, -0.45, 0.02);
        b.box('glow', hdr(sx > 0 ? C.green : C.magenta, 1.8), 1.1, 0.7, 0.05, 0, -0.35, 0.07);
        for (let k = 0; k < 5; k++) b.box('paint', C.black, 1.1, 0.05, 0.04, 0, -0.33 + k * 0.14, 0.11);
      });
    }
    signBaseY = H + 3.9;
  }

  // the neon sign: NOTHING
  const lh = [1.0, 1.2, 1.4][i];
  const sy = signBaseY + (L === 3 ? 1.5 : 0.7);
  const sz = L === 3 ? zb + 1.7 : zb + 0.5;
  const sw = lh * 5.75;
  const sxc = L === 3 ? ox + W / 2 - sw / 2 - 0.1 : ox;
  for (const k of [-1, -0.33, 0.33, 1]) {
    b.box('metal', C.iron, 0.1, lh + (L === 3 ? 2.3 : 1.5), 0.1, sxc + (k * sw) / 2, signBaseY - 0.5, sz - 0.14);
    b.pipe('metal', C.iron, 0.04, [sxc + (k * sw) / 2, signBaseY + 0.9, sz - 0.14], [sxc + (k * sw) / 2, signBaseY - 0.3, sz - 1.0], 4);
  }
  for (const y of [sy - 0.14, sy + lh + 0.1]) b.box('metal', C.iron, sw + 0.5, 0.08, 0.08, sxc, y, sz - 0.08);
  const neon = b.part(sxc, sy, sz);
  strokeText(neon, 'glow', hdr(C.magenta, 2.5), 'NOTHING', lh, 0, 0, 0, { wide: 0.9, th: lh * 0.15 });
  b.anim((t) => {
    const f = Math.floor(t * 14);
    neon.node.visible = hash(f) > 0.07 && hash(Math.floor(t * 0.7) + 9) > 0.12 ? true : hash(f + 3) > 0.5;
  });
  if (L === 3) strokeText(b, 'glow', hdr(C.cyan, 2.0), 'TO SEE HERE', 0.5, sxc, sy - 0.8, sz + 0.02, { th: 0.085 });
  b.pool(C.magenta, 5, sxc, zf + 0.5, 0.16);
  top = sy + lh + 0.4;

  // far too many antennas (red beacons blink together)
  const blink = b.part(0, 0, 0);
  const beacon = (x: number, y: number, z: number) => blink.sph('glow', hdr(C.chartRed, 2.6), 0.12, x, y, z, { seg: 6 });
  const whips = [5, 7, 9][i];
  for (let k = 0; k < whips; k++) {
    const x = ox - W / 2 + 0.5 + ((W - 1) * (k + rng.range(0.2, 0.8))) / whips;
    const z = L === 3 && x > ox + W / 2 - 5.2 ? zb + rng.range(0.5, 2.8) : cz + rng.range(-D * 0.4, D * 0.25);
    const y = L === 3 && x > ox + W / 2 - 5.2 ? H + 3.7 : roofY(z) + 0.05;
    const h = rng.range(2.2, 4.6);
    b.cyl('metal', 0x4a5263, 0.03, 0.05, h, x, y, z, { seg: 4, rz: rng.range(-0.06, 0.06) });
    if (k % 2 === 0) beacon(x, y + h, z);
    else {
      // yagi
      b.box('metal', 0x4a5263, 1.5, 0.05, 0.05, x, y + h * 0.8, z, { ry: rng.range(0, PI) });
      for (let e = -2; e <= 2; e++) b.box('metal', 0x4a5263, 0.04, 0.04, 0.9 - Math.abs(e) * 0.12, x + e * 0.32, y + h * 0.8, z);
    }
    top = Math.max(top, y + h + 0.2);
  }
  const dishes = [2, 3, 3][i];
  for (let k = 0; k < dishes; k++) {
    const x = ox - W / 2 + 1.2 + k * 2.3;
    const z = cz - D * 0.05 + (k % 2) * 0.9;
    dish(b, x, roofY(z), z, [1.0, 0.8, 1.15][k], [0.6, -0.8, 2.4][k]);
  }
  // lattice mast with a turning radar
  if (L >= 2) {
    const mx = ox - W / 2 - 1.2;
    const mz = zb + 1.2;
    const mh = L === 2 ? 8.5 : 11.5;
    latticeMast(b, mx, 0, mz, mh);
    beacon(mx, mh + 0.9, mz);
    b.cyl('metal', C.iron, 0.05, 0.05, 0.8, mx, mh, mz, { seg: 5 });
    const radar = b.part(mx, mh + 0.35, mz);
    radar.box('metal', 0x7c8799, 2.2, 0.5, 0.08, 0, -0.1, 0.12, { rx: -0.25 });
    radar.box('metal', C.iron, 0.1, 0.1, 0.3, 0, 0.1, 0);
    b.anim((t) => {
      radar.node.rotation.y = t * 1.3;
    });
    dish(b, mx + 0.25, mh * 0.62, mz + 0.3, 0.6, 0.4, 1.3);
    dish(b, mx - 0.25, mh * 0.45, mz - 0.2, 0.5, -2.0, 1.3);
    b.rope('paint', C.black, 0.025, [mx, mh * 0.8, mz], [ox - W / 2 + 0.6, roofY(cz) + 0.2, cz], 0.9);
    b.drift(1.0, mx, 0, mz, 0.3);
    top = Math.max(top, mh + 1.2);
  }
  b.anim((t) => {
    blink.node.visible = t % 1.6 < 0.9;
  });

  // the van(s)
  van(b, ox + W / 2 + [0.4, 0.2, 0.9][i], zf + 3.6, [-1.2, -1.25, -1.2][i], L >= 2);
  if (L === 3) van(b, ox + 1.2, zf + 5.4, -1.75, false);

  // tarp over crates, glowing barrels, cellar hatch, generator
  const tx = ox + W / 2 + (L === 1 ? 1.1 : 1.6);
  crate(b, 1.0, tx, 0, zb + 1.2, 0.2);
  crate(b, 0.9, tx + 0.2, 0, zb + 2.3, -0.1);
  b.box('paint', 0x4d5a3a, 1.5, 1.0, 2.7, tx + 0.1, 0.35, zb + 1.75, { r: 0.3 });
  b.snowCap(1.2, 2.2, tx + 0.1, 1.33, zb + 1.75, 0.16);
  if (L >= 2) {
    for (let k = 0; k < 2 + (L - 2) * 2; k++) {
      const bx = ox - 0.4 + k * 0.95;
      barrel(b, 0.36, 0.95, bx, 0, zf + 1.0 + (k % 2) * 0.3, 0x39424f);
      b.cyl('glow', hdr(0x7dff5a, 1.8), 0.28, 0.28, 0.04, bx, 0.94, zf + 1.0 + (k % 2) * 0.3, { seg: 10 });
    }
    b.pool(0x7dff5a, 2.6, ox + 0.4, zf + 1.2, 0.3);
    // generator with exhaust
    const gx = ox - W / 2 - 1.3;
    const gz = zf - 1.0;
    b.box('paint', 0x4d5a3a, 1.5, 1.1, 1.0, gx, 0.15, gz, { r: 0.08 });
    for (let k = 0; k < 4; k++) b.box('paint', C.black, 0.9, 0.05, 0.03, gx, 0.5 + k * 0.16, gz + 0.5);
    b.cyl('metal', C.iron, 0.07, 0.07, 0.9, gx + 0.5, 1.25, gz - 0.2, { seg: 6 });
    b.smoke(gx + 0.5, 2.4, gz - 0.2, 0.3, 3);
    b.rope('paint', C.black, 0.03, [gx + 0.7, 1.0, gz], [ox - W / 2, 2.4, gz], 0.5);
    for (const sx of [-1, 1]) b.box('paint', C.black, 0.2, 0.15, 1.0, gx + sx * 0.6, 0, gz);
  }
  if (L === 3) {
    // shipping container, doors ajar
    const cx = 5.9;
    const czz = zb + 3.0;
    b.box('roof', 0x7a2f33, 2.5, 2.6, 6.0, cx, 0.15, czz, { g: 0.7 });
    for (let k = 0; k < 9; k++) b.box('paint', 0x5f2327, 0.06, 2.4, 0.3, cx - 1.27, 0.25, czz - 2.6 + k * 0.65);
    b.box('glow', hdr(C.green, 1.5), 1.6, 2.1, 0.05, cx, 0.3, czz + 3.0);
    b.box('roof', 0x7a2f33, 1.2, 2.4, 0.08, cx - 1.6, 0.25, czz + 3.4, { ry: 0.9 });
    b.box('roof', 0x7a2f33, 1.2, 2.4, 0.08, cx + 1.1, 0.25, czz + 3.05, { ry: -0.1 });
    b.pool(C.green, 3, cx - 0.6, czz + 4.6, 0.35);
    b.snowCap(2.3, 5.6, cx, 2.75, czz, 0.2);
    crate(b, 0.8, cx - 0.4, 0.2, czz + 2.5, 0.2);
  }
  cornerDrifts(b, W, D, cz, rng, 0.9);
  b.drift(1.2, ox + W / 2 + 0.2, 0, zb, 0.4);
  return { w: 15.6, d: D + 8, h: top, door: [doorX, 0, zf + 2] };
}

// =================================================================== BARRACKS

const CABIN_WALLS = [0xe3ad3e, 0x3a9e96, 0xc9584a, 0x5c7ec0, 0x8aad5c, 0xa86cbc, 0xd67d43] as const;
const CABIN_ROOFS = [0x7a3b33, 0x34506e, 0x3a5a48, 0x5b4a3a] as const;
const CABIN_GLOW = [C.warm, C.warm, C.amber, 0xffe2a0, 0x9fd0ff] as const;

interface CabinOpts {
  flat?: boolean;
  pipe?: boolean;
  ground?: boolean;
  walk?: boolean;
}

function cabin(b: Builder, x: number, y: number, z: number, w: number, h: number, d: number, col: number, roofCol: number, rng: Rng, o: CabinOpts): void {
  b.at(x, y, z, () => {
    const dark = mix(col, 0x000000, 0.45).getHex();
    b.box('paint', dark, w + 0.16, 0.18, d + 0.16, 0, -0.1, 0);
    b.box('wood', col, w, h, d, 0, 0, 0, { g: 0.7 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('paint', dark, 0.2, h, 0.2, sx * (w / 2 - 0.04), 0, sz * (d / 2 - 0.04));
    if (o.flat) {
      b.box('paint', dark, w + 0.3, 0.16, d + 0.3, 0, h, 0);
    } else {
      gableRoof(b, roofCol, d + 0.1, w + 0.1, 0.75, 0, h, 0, { ry: PI / 2, over: 0.3, th: 0.14, snow: 0.72, wall: col });
    }
    // door + windows on the front, one window each side
    const dx = -w * 0.27;
    b.box('paint', C.cream, 0.95, 1.85, 0.1, dx, 0, d / 2 + 0.02);
    b.box('wood', dark, 0.75, 1.7, 0.08, dx, 0, d / 2 + 0.07);
    b.box('glow', hdr(rng.pick(CABIN_GLOW), 1.8), 0.36, 0.3, 0.04, dx, 1.2, d / 2 + 0.1);
    b.sph('glow', hdr(C.warm, 2.2), 0.09, dx + 0.62, 1.95, d / 2 + 0.16, { seg: 6 });
    const gc = rng.pick(CABIN_GLOW);
    win(b, w * 0.2, h * 0.58, d / 2, 0.95, 0.85, 0, { c: gc, pool: o.ground ? 1.5 : 0, shutters: rng.chance(0.5) ? dark : undefined });
    win(b, w / 2, h * 0.58, 0, 0.8, 0.8, PI / 2, { c: rng.pick(CABIN_GLOW), sill: false });
    win(b, -w / 2, h * 0.58, 0, 0.8, 0.8, -PI / 2, { c: rng.pick(CABIN_GLOW), sill: false });
    if (o.ground) b.pool(C.warm, 1.6, dx, d / 2 + 1.0, 0.3, -y + 0.05);
    if (o.pipe) stovePipe(b, w * 0.3, h + 0.2, -d * 0.2, 1.1, 0.14, 0.32);
    if (o.walk) {
      // plank walkway and rail in front
      b.box('wood', C.wood, w + 0.2, 0.1, 0.9, 0, -0.12, d / 2 + 0.5);
      for (const k of [-1, 0, 1]) b.box('paint', dark, 0.08, 0.9, 0.08, (k * w) / 2, -0.05, d / 2 + 0.9);
      b.box('paint', dark, w + 0.1, 0.07, 0.07, 0, 0.82, d / 2 + 0.9);
    }
  });
}

function ladder(b: Builder, x: number, y0: number, y1: number, z: number): void {
  const h = y1 - y0;
  for (const sx of [-1, 1]) b.box('wood', C.woodDark, 0.07, h + 0.5, 0.07, x + sx * 0.25, y0, z, { rx: -0.12 });
  for (let k = 1; k < h / 0.4; k++) b.box('wood', C.woodDark, 0.5, 0.05, 0.05, x, y0 + k * 0.4, z - (k * 0.4 - h / 2) * 0.12);
}

function laundry(b: Builder, a: [number, number, number], c: [number, number, number], rng: Rng): void {
  const part = b.part(a[0], a[1], a[2]);
  const dx = c[0] - a[0];
  const dy = c[1] - a[1];
  const dz = c[2] - a[2];
  const len = Math.hypot(dx, dz);
  const sag = 0.35;
  part.rope('paint', 0xe8e0d0, 0.02, [0, 0, 0], [dx, dy, dz], sag, 8);
  const n = Math.floor(len / 0.85);
  const ry = -Math.atan2(dz, dx);
  for (let k = 0; k < n; k++) {
    const t = (k + 0.7) / (n + 0.4);
    const px = dx * t;
    const py = dy * t - Math.sin(t * PI) * sag;
    const pz = dz * t;
    const kind = rng.int(0, 3);
    const col = rng.pick([C.red, 0xf4efe6, 0x2f7d7a, C.gold, 0x35a060, 0xf4efe6]);
    part.at(
      px,
      py,
      pz,
      () => {
        if (kind === 0) {
          // long johns
          part.box('paint', C.red, 0.5, 0.4, 0.03, 0, -0.42, 0);
          part.box('paint', C.red, 0.2, 0.55, 0.03, -0.15, -0.95, 0);
          part.box('paint', C.red, 0.2, 0.55, 0.03, 0.15, -0.95, 0);
        } else if (kind === 1) {
          // elf shirt
          part.box('paint', col, 0.46, 0.55, 0.03, 0, -0.6, 0);
          part.box('paint', col, 0.8, 0.2, 0.03, 0, -0.25, 0);
        } else if (kind === 2) {
          // stocking
          part.box('paint', col, 0.2, 0.5, 0.03, 0, -0.52, 0);
          part.box('paint', col, 0.36, 0.18, 0.03, 0.08, -0.6, 0);
          part.box('paint', 0xf4efe6, 0.24, 0.12, 0.035, 0, -0.14, 0);
        } else {
          part.box('paint', col, 0.6, 0.7, 0.03, 0, -0.72, 0);
        }
      },
      { ry },
    );
  }
  const axis = new THREE.Vector3(dx, dy, dz).normalize();
  const ph = rng.range(0, 6);
  b.anim((t) => {
    part.node.quaternion.setFromAxisAngle(axis, Math.sin(t * 1.3 + ph) * 0.16 + Math.sin(t * 2.9 + ph) * 0.05);
  });
}

function snowman(b: Builder, x: number, z: number): void {
  b.sph('snow', C.snow, 0.5, x, 0.42, z, { seg: 10 });
  b.sph('snow', C.snow, 0.36, x, 1.08, z, { seg: 10 });
  b.sph('snow', C.snow, 0.25, x, 1.58, z, { seg: 10 });
  b.cone('paint', C.green, 0.24, 0.5, x, 1.74, z, { seg: 8, rz: 0.2 });
  b.sph('paint', C.red, 0.07, x - 0.1, 2.25, z, { seg: 5 });
  b.cone('paint', C.amber, 0.05, 0.26, x, 1.56 - 0.13, z + 0.34, { rx: PI / 2, seg: 5 });
  b.torus('paint', C.red, 0.3, 0.07, x, 1.35, z, { rx: PI / 2, seg: 10, tub: 5 });
}

function fireBarrel(b: Builder, x: number, z: number): void {
  b.cyl('metal', 0x3a3530, 0.36, 0.32, 0.9, x, 0, z, { seg: 10 });
  b.cyl('glow', hdr(C.amber, 2.2), 0.3, 0.3, 0.05, x, 0.88, z, { seg: 10 });
  b.cone('glow', hdr(0xffd060, 2.4), 0.2, 0.5, x, 0.9, z, { seg: 6 });
  b.pool(C.amber, 3.6, x, z, 0.5);
}

export function buildBarracks(b: Builder, L: Lvl, rng: Rng): Meta {
  const cw = 4.4;
  const ch = 2.5;
  const cd = 3.6;
  const st = ch + 0.22; // storey height
  let top = 0;
  let n = 0;
  const cab = (x: number, level: number, z: number, o: CabinOpts) => {
    const col = CABIN_WALLS[(n * 3 + L) % CABIN_WALLS.length];
    const roof = CABIN_ROOFS[(n + L) % CABIN_ROOFS.length];
    n++;
    cabin(b, x, 0.25 + level * st, z, cw, ch, cd, col, roof, rng, { ...o, ground: level === 0, walk: level > 0 && o.walk !== false });
    top = Math.max(top, 0.25 + level * st + ch + (o.flat ? 0.3 : 1.3) + (o.pipe ? 1.2 : 0));
  };
  const stilts = (x: number, z: number) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('paint', C.stone, 0.4, 0.3, 0.4, x + sx * (cw / 2 - 0.3), 0, z + sz * (cd / 2 - 0.3));
  };

  if (L === 1) {
    const z = -1.2;
    for (const x of [-2.3, 2.3]) stilts(x, z);
    cab(-2.3, 0, z, { flat: true });
    cab(2.3, 0, z, { pipe: true });
    cab(-2.0, 1, z, { pipe: true });
    b.snowCap(1.9, cd, -4.0 + 0.4, 0.25 + ch + 0.16, z, 0.2);
    ladder(b, -3.9, 0.2, 0.25 + st, z + cd / 2 + 0.75);
    laundry(b, [0.2, 0.25 + st + 2.2, z + cd / 2 + 0.3], [5.6, 2.9, z + cd / 2 + 2.6], rng);
    b.cyl('wood', C.woodDark, 0.08, 0.1, 3.0, 5.6, 0, z + cd / 2 + 2.6, { seg: 6 });
    fireBarrel(b, 0.4, 3.2);
    snowman(b, -4.4, 3.0);
    crate(b, 0.7, 2.0, 0, 3.4, 0.5);
  } else if (L === 2) {
    const z = -1.6;
    for (const x of [-4.6, 0, 4.6]) stilts(x, z);
    cab(-4.6, 0, z, { flat: true });
    cab(0, 0, z, { flat: true });
    cab(4.6, 0, z, { flat: true });
    cab(-2.5, 1, z, { flat: true });
    cab(2.9, 1, z, { pipe: true });
    cab(-2.0, 2, z, { pipe: true });
    b.snowCap(1.6, cd, -6.1, 0.25 + ch + 0.16, z, 0.2);
    b.snowCap(1.3, cd, 6.3 - 0.15, 0.25 + ch + 0.16, z, 0.2);
    b.snowCap(1.7, cd, -4.1 + 0.2, 0.25 + st + ch + 0.16, z, 0.2);
    ladder(b, -5.9, 0.2, 0.25 + st, z + cd / 2 + 0.75);
    ladder(b, 0.4, 0.25 + st, 0.25 + st * 2, z + cd / 2 + 0.75);
    laundry(b, [0.3, 0.25 + st * 2 + 2.1, z + cd / 2 + 0.3], [6.6, 3.4, z + cd / 2 + 3.6], rng);
    laundry(b, [-4.6, 0.25 + st + 2.1, z + cd / 2 + 0.3], [-6.8, 3.0, z + cd / 2 + 3.8], rng);
    b.cyl('wood', C.woodDark, 0.08, 0.1, 3.5, 6.6, 0, z + cd / 2 + 3.6, { seg: 6 });
    b.cyl('wood', C.woodDark, 0.08, 0.1, 3.1, -6.8, 0, z + cd / 2 + 3.8, { seg: 6 });
    fireBarrel(b, 0.6, 3.4);
    snowman(b, -3.4, 3.6);
    crate(b, 0.8, 3.0, 0, 2.6, 0.4);
    crate(b, 0.6, 3.7, 0, 3.2, 0.1);
  } else {
    const zb = -4.2;
    const zfr = -0.3;
    for (const x of [-4.6, 0, 4.6]) {
      stilts(x, zb);
      stilts(x, zfr);
    }
    // back stack: 3 + 3 + 2 + 1
    for (const x of [-4.6, 0, 4.6]) cab(x, 0, zb, { flat: true, walk: false });
    cab(-4.6, 1, zb, { flat: true, walk: false });
    cab(0, 1, zb, { flat: true, walk: false });
    cab(4.6, 1, zb, { pipe: true, walk: false });
    cab(-4.2, 2, zb, { pipe: true });
    cab(0.4, 2, zb, { flat: true });
    cab(0.9, 3, zb, { pipe: true });
    // front row: 3 + 2
    cab(-4.6, 0, zfr, { flat: true });
    cab(0, 0, zfr, { flat: true });
    cab(4.6, 0, zfr, { pipe: true });
    cab(-4.0, 1, zfr, { pipe: true });
    cab(0.6, 1, zfr, { flat: true });
    b.snowCap(cw - 0.4, cd - 0.4, 0.6, 0.25 + st + ch + 0.16, zfr, 0.2);
    b.snowCap(1.6, cd, -1.4, 0.25 + st * 2 + ch + 0.16, zb, 0.2);
    ladder(b, -6.0, 0.2, 0.25 + st, zfr + cd / 2 + 0.75);
    ladder(b, 2.4, 0.25 + st, 0.25 + st * 2, zfr + cd / 2 + 0.1);
    ladder(b, -1.0, 0.25 + st * 2, 0.25 + st * 3, zb + cd / 2 + 0.75);
    // water tank on stilts
    const wx = 4.9;
    const wz = zb;
    const wy = 0.25 + st * 2 + 0.1;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('wood', C.woodDark, 0.14, 1.4, 0.14, wx + sx * 0.9, wy, wz + sz * 0.9);
    b.cyl('wood', C.wood, 1.35, 1.25, 2.2, wx, wy + 1.4, wz, { seg: 14, g: 0.7 });
    for (const k of [0.3, 1.1, 1.9]) b.torus('metal', C.iron, 1.33, 0.04, wx, wy + 1.4 + k, wz, { rx: PI / 2, seg: 14 });
    b.cone('roof', 0x7a3b33, 1.6, 1.1, wx, wy + 3.6, wz, { seg: 12 });
    b.add('snow', new THREE.ConeGeometry(1.1, 0.8, 12), C.snow, new THREE.Matrix4().makeTranslation(wx, wy + 4.5, wz));
    top = Math.max(top, wy + 5);
    // pennant on the top cabin
    const fy = 0.25 + st * 3 + ch + 0.9;
    b.cyl('metal', C.iron, 0.04, 0.05, 2.6, -0.6, fy - 0.4, zb, { seg: 5 });
    const flag = b.part(-0.6, fy + 1.8, zb);
    flag.prism('paint', C.red, [[0, 0.35], [1.5, 0], [0, -0.35]], 0.03, 0, 0, 0);
    b.anim((t) => {
      flag.node.rotation.y = Math.sin(t * 2.1) * 0.35 - 0.3;
    });
    top = Math.max(top, fy + 2.4);
    laundry(b, [-1.8, 0.25 + st * 2 + 2.1, zfr + 0.4], [-6.9, 0.25 + st + 2.4, zfr + cd / 2 + 3.2], rng);
    laundry(b, [2.8, 0.25 + st + 2.2, zfr + cd / 2 + 0.3], [7.0, 3.4, zfr + cd / 2 + 4.0], rng);
    b.cyl('wood', C.woodDark, 0.08, 0.1, 0.25 + st + 2.5, -6.9, 0, zfr + cd / 2 + 3.2, { seg: 6 });
    b.cyl('wood', C.woodDark, 0.08, 0.1, 3.5, 7.0, 0, zfr + cd / 2 + 4.0, { seg: 6 });
    stringLights(b, [-6.9, 0.25 + st + 2.4, zfr + cd / 2 + 3.2], [7.0, 3.4, zfr + cd / 2 + 4.0], 22, [C.warm, C.red, C.green, C.gold, C.cyan], 1.0);
    fireBarrel(b, 0.6, 4.6);
    fireBarrel(b, -3.6, 5.6);
    snowman(b, 3.6, 5.4);
    crate(b, 0.8, -1.6, 0, 3.2, 0.4);
    crate(b, 0.6, -2.3, 0, 3.6, 0.1);
    for (const k of [-1, 1]) b.box('wood', C.wood, 1.6, 0.12, 0.4, 0.6 + k * 0.1, 0.4, 5.9 + k * 0.0, { ry: 0.1 });
  }
  return { w: 15.2, d: L === 3 ? 13 : 9, h: top, door: [L === 1 ? -3.5 : -5.8, 0, L === 3 ? 4 : 3] };
}

// =================================================================== LOUNGE

function neonMug(p: Builder, s: number): void {
  const A = hdr(C.amber, 2.5);
  const Wt = hdr(0xfff4dc, 2.3);
  const th = 0.13 * s;
  const sc = (pts: [number, number][]) => pts.map(([x, y]) => [x * s, y * s] as [number, number]);
  p.box('paint', 0x16101c, 2.3 * s, 2.3 * s, 0.08, 0.15 * s, -0.25 * s, -0.12, { r: 0.03 });
  p.box('glow', hdr(C.amber, 0.75), 0.95 * s, 1.1 * s, 0.03, 0, 0.05 * s, -0.04);
  strokePath(p, 'glow', A, sc([[-0.55, 0], [0.55, 0], [0.55, 1.25], [-0.55, 1.25], [-0.55, 0]]), th, 0, 0, 0);
  strokePath(p, 'glow', A, sc([[0.55, 1.0], [0.95, 0.95], [1.0, 0.45], [0.55, 0.3]]), th, 0, 0, 0);
  strokePath(p, 'glow', Wt, sc([[-0.68, 1.3], [-0.66, 1.62], [-0.36, 1.78], [-0.05, 1.64], [0.26, 1.8], [0.6, 1.64], [0.68, 1.3]]), th * 1.15, 0, 0, 0);
  strokePath(p, 'glow', Wt, sc([[-0.28, 1.25], [-0.28, 0.82]]), th * 1.15, 0, 0, 0);
  for (const [x, y] of [[0.1, 0.35], [0.28, 0.7], [-0.05, 0.9]] as const) p.sph('glow', Wt, 0.07 * s, x * s, y * s, 0.02, { seg: 6 });
}

function heater(b: Builder, x: number, y: number, z: number): void {
  b.cyl('metal', C.iron, 0.34, 0.4, 0.5, x, y, z, { seg: 10 });
  b.cyl('metal', C.steel, 0.06, 0.06, 1.7, x, y + 0.5, z, { seg: 6 });
  b.cyl('glow', hdr(C.amber, 2.4), 0.17, 0.17, 0.42, x, y + 2.0, z, { seg: 8 });
  b.lathe('metal', C.steel, [[0.1, 0.22], [0.5, 0.12], [0.85, -0.08]], x, y + 2.42, z, { seg: 14, both: true });
  b.snowDisc(0.5, x, y + 2.58, z, 0.14);
  b.pool(C.amber, 3.8, x, z, 0.55, y + 0.05);
}

export function buildLounge(b: Builder, L: Lvl, rng: Rng): Meta {
  const i = L - 1;
  const W = [7.6, 9, 10][i];
  const D = [6.2, 7, 7.6][i];
  const H = [3.3, 3.5, 3.6][i];
  const rise = [2.2, 2.5, 2.2][i];
  const ox = [-1.8, -2.4, -2.6][i];
  const zf = 0.6;
  const zb = zf - D;
  const cz = (zf + zb) / 2;
  const wall = 0x9c4466;
  const timber = 0x3d242f;
  const roofC = 0x9a3890;
  const trim = 0xf0d9a8;
  const LIGHTS = [C.warm, C.magenta, C.cyan, C.gold, C.green] as const;
  let top = 0;

  b.box('paint', C.stone, W + 0.4, 0.9, D + 0.4, ox, 0, cz, { r: 0.08 });
  b.box('wood', wall, W, H, D, ox, 0.3, cz, { g: 0.6 });
  // timber frame
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('paint', timber, 0.34, H, 0.34, ox + sx * (W / 2 - 0.04), 0.3, cz + sz * (D / 2 - 0.04));
  b.box('paint', timber, W + 0.1, 0.26, D + 0.1, ox, H + 0.05, cz);
  b.box('paint', timber, W + 0.06, 0.2, D + 0.06, ox, 1.25, cz);

  const yw = H + 0.3;
  let mugY: number;
  let mugX = ox;
  let mugZ = cz;
  if (L < 3) {
    gableRoof(b, roofC, D + 0.2, W, rise, ox, yw, cz, { ry: PI / 2, wall, over: 0.6, snow: 0.5 });
    mugY = yw + rise + 0.2;
    top = yw + rise + 0.5;
  } else {
    // second storey on the left, roof terrace on the right
    const uw = W * 0.58;
    const ux = ox - W / 2 + uw / 2;
    b.box('paint', timber, W + 0.5, 0.25, D + 0.5, ox, yw, cz);
    b.box('wood', wall, uw, 2.8, D - 0.6, ux, yw + 0.25, cz, { g: 0.7 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('paint', timber, 0.3, 2.8, 0.3, ux + sx * (uw / 2 - 0.03), yw + 0.25, cz + sz * ((D - 0.6) / 2 - 0.03));
    gableRoof(b, roofC, D - 0.4, uw, rise, ux, yw + 3.05, cz, { ry: PI / 2, wall, over: 0.55, snow: 0.5 });
    win(b, ux - 1.2, yw + 1.85, zf - 0.3, 1.1, 1.3, 0, { shutters: 0x2f6f5f, c: C.amber });
    win(b, ux + 1.2, yw + 1.85, zf - 0.3, 1.1, 1.3, 0, { shutters: 0x2f6f5f });
    win(b, ux - uw / 2, yw + 1.85, cz, 1.1, 1.3, -PI / 2, { c: C.magenta });
    // terrace rail + string lights + a table
    const tx0 = ux + uw / 2;
    const tx1 = ox + W / 2 + 0.15;
    b.snowCap(tx1 - tx0 - 0.4, D - 0.4, (tx0 + tx1) / 2, yw + 0.28, cz, 0.14);
    for (const z of [zf + 0.15, zb - 0.15]) b.box('paint', timber, tx1 - tx0, 0.08, 0.08, (tx0 + tx1) / 2, yw + 1.2, z);
    b.box('paint', timber, 0.08, 0.08, D + 0.3, tx1, yw + 1.2, cz);
    for (const z of [zf + 0.15, cz, zb - 0.15]) b.box('paint', timber, 0.1, 1.0, 0.1, tx1, yw + 0.25, z);
    b.box('paint', timber, 0.1, 2.6, 0.1, tx1, yw + 0.25, zf + 0.15);
    stringLights(b, [tx0, yw + 2.9, zf - 0.3], [tx1, yw + 2.8, zf + 0.15], 9, LIGHTS, 0.5);
    stringLights(b, [tx0, yw + 2.9, zb + 0.3], [tx1, yw + 2.8, zf + 0.15], 12, LIGHTS, 0.7);
    barrel(b, 0.4, 0.9, (tx0 + tx1) / 2 + 0.3, yw + 0.3, cz + 0.6);
    heater(b, (tx0 + tx1) / 2 + 0.6, yw + 0.3, cz - 1.6);
    mugY = yw + 3.05 + rise + 0.2;
    mugX = ux;
    top = mugY;
  }
  icicles(b, [ox - W / 2, H + 0.1, zf + 0.7], [ox + W / 2, H + 0.1, zf + 0.7], Math.round(W * 1.3), 4);

  // the neon mug on the ridge, leaning back a little so the planning camera sees it
  const ms = [1.25, 1.5, 1.9][i];
  for (const sx of [-1, 1]) b.box('metal', C.iron, 0.1, 1.2, 0.1, mugX + sx * 0.7 * ms, mugY - 0.7, mugZ - 0.1);
  const mug = b.part(mugX - 0.15 * ms, mugY + 0.45 * ms, mugZ + 0.1, { rx: -0.3 });
  neonMug(mug, ms);
  b.anim((t) => {
    const f = Math.floor(t * 12);
    mug.node.visible = hash(f + 40) > 0.05;
  });
  top = Math.max(top, mugY + 2.5 * ms);
  if (L === 3) {
    // chasing marquee bulbs around the sign
    const ph = [0, 1].map(() => b.part(mugX - 0.15 * ms, mugY + 0.45 * ms, mugZ + 0.1, { rx: -0.3 }));
    const rw = 2.3 * ms;
    const per = 28;
    for (let k = 0; k < per; k++) {
      const u = (k / per) * 4;
      const side = Math.floor(u);
      const f = u - side;
      const hx = rw / 2;
      const [px, py] = side === 0 ? [-hx + f * rw, -hx] : side === 1 ? [hx, -hx + f * rw] : side === 2 ? [hx - f * rw, hx] : [-hx, hx - f * rw];
      ph[k % 2].sph('glow', hdr(k % 2 ? C.magenta : C.gold, 2.4), 0.09 * ms, px + 0.15 * ms, py + 0.9 * ms, 0, { seg: 5 });
    }
    b.anim((t) => {
      const on = Math.floor(t * 3) % 2;
      ph[0].node.visible = on === 0;
      ph[1].node.visible = on === 1;
    });
  }

  // front
  const doorX = ox - W / 2 + 1.7;
  door(b, doorX, 0.3, zf, 1.5, 2.4, 0, { c: 0x2f6f5f, frame: trim, glow: C.amber });
  win(b, doorX + 2.5, 2.1, zf, 1.5, 1.5, 0, { bars: [3, 2], pool: 2.2, shutters: 0x2f6f5f, frame: trim, c: C.amber });
  if (W > 8.5) win(b, doorX + 5.0, 2.1, zf, 1.5, 1.5, 0, { bars: [3, 2], pool: 2.2, shutters: 0x2f6f5f, frame: trim });
  for (const z of [cz - 1.2, cz + 1.2]) win(b, ox - W / 2, 2.1, z, 1.1, 1.3, -PI / 2, { pool: 1.8, frame: trim, c: z > cz ? C.magenta : C.warm });
  win(b, ox + W / 2, 2.1, cz - 1.4, 1.1, 1.3, PI / 2, { pool: 1.8, frame: trim });
  if (L === 1) {
    b.box('wood', trim, 1.9, 0.7, 0.1, doorX, 3.3 - 0.35, zf + 0.6, { r: 0.03 });
    strokeText(b, 'paint', 0x7a2a45, 'BAR', 0.42, doorX, 3.1, zf + 0.67);
    b.box('metal', C.iron, 0.06, 0.06, 0.6, doorX, 3.62, zf + 0.3);
  } else {
    b.box('paint', 0x16101c, 2.5, 1.0, 0.1, doorX + 0.2, 3.55, zf + 0.75, { r: 0.03 });
    b.box('metal', C.iron, 0.08, 0.08, 0.75, doorX + 0.2, 4.0, zf + 0.38);
    const bar = b.part(doorX + 0.2, 3.72, zf + 0.83);
    strokeText(bar, 'glow', hdr(C.magenta, 2.5), 'BAR', 0.66, 0, 0, 0);
    b.anim((t) => {
      bar.node.visible = hash(Math.floor(t * 9) + 7) > 0.08;
    });
  }
  chimney(b, ox - W / 2 + 0.9, yw + (L === 3 ? 3.2 : 0.4), cz - D * 0.25, 0.9, rise + (L === 3 ? 0.6 : 1.4), 0x7a4a44, 0.55);
  if (L === 3) b.box('brick', 0x7a4a44, 0.9, 3.2, 0.9, ox - W / 2 + 0.9, yw, cz - D * 0.25);

  // terrace: deck, rail posts with string lights, barrel tables, patio heater(s)
  const tx0 = ox + [0.2, -0.3, -0.6][i];
  const tx1 = 7.5;
  const tz0 = zf + 0.1;
  const tz1 = zf + [4.6, 5.4, 6.4][i];
  const tcx = (tx0 + tx1) / 2;
  const tcz = (tz0 + tz1) / 2;
  b.box('wood', 0x8a5f3a, tx1 - tx0, 0.26, tz1 - tz0, tcx, 0, tcz);
  const posts: [number, number][] = [[tx0, tz1], [tcx, tz1], [tx1, tz1], [tx1, tcz], [tx1, tz0 + 0.3]];
  for (const [px, pz] of posts) {
    b.box('wood', timber, 0.16, 2.9, 0.16, px, 0.26, pz);
    b.snowCap(0.24, 0.24, px, 3.16, pz, 0.12);
  }
  b.pipe('paint', timber, 0.05, [tx0, 1.2, tz1], [tx1, 1.2, tz1], 5);
  b.pipe('paint', timber, 0.05, [tx1, 1.2, tz1], [tx1, 1.2, tz0 + 0.3], 5);
  const eaveY = H + 0.15;
  const eaveZ = zf + 0.6;
  stringLights(b, [ox - 0.5, eaveY, eaveZ], [tx0, 3.1, tz1], 9, LIGHTS, 0.6);
  stringLights(b, [ox + W / 4, eaveY, eaveZ], [tcx, 3.1, tz1], 9, LIGHTS, 0.6);
  stringLights(b, [ox + W / 2, eaveY, eaveZ], [tx1, 3.1, tz1], 10, LIGHTS, 0.6);
  stringLights(b, [tx0, 3.1, tz1], [tx1, 3.1, tz1], 14, LIGHTS, 0.45);
  stringLights(b, [tx1, 3.1, tz1], [tx1, 3.1, tz0 + 0.3], 8, LIGHTS, 0.4);
  if (L >= 2) stringLights(b, [ox - W / 2, eaveY, eaveZ], [ox + W / 2, eaveY, eaveZ], 16, LIGHTS, 0.3);
  const tables = [2, 3, 4][i];
  for (let k = 0; k < tables; k++) {
    const x = tx0 + 1.3 + ((tx1 - tx0 - 2.4) * (k % 2 ? 0.85 : 0.2)) + rng.range(-0.3, 0.3);
    const z = tz0 + 1.2 + ((tz1 - tz0 - 2.2) * k) / Math.max(1, tables - 1);
    barrel(b, 0.42, 0.95, x, 0.26, z);
    b.cyl('paint', trim, 0.1, 0.09, 0.2, x - 0.12, 1.21, z + 0.05, { seg: 7 });
    b.cyl('glow', hdr(C.amber, 1.4), 0.08, 0.08, 0.03, x - 0.12, 1.4, z + 0.05, { seg: 7 });
    b.cyl('paint', trim, 0.1, 0.09, 0.2, x + 0.16, 1.21, z - 0.1, { seg: 7 });
    for (const a of [0.6, 2.8, 4.6]) b.cyl('wood', C.wood, 0.2, 0.17, 0.5, x + Math.cos(a) * 0.85, 0.26, z + Math.sin(a) * 0.85, { seg: 8 });
  }
  heater(b, tcx + 0.4, 0.26, tcz + 0.2);
  if (L >= 2) heater(b, tx0 + 1.0, 0.26, tz1 - 1.0);
  // kegs against the wall
  for (let k = 0; k < 3 + i; k++) {
    const row = k < 3 ? 0 : 1;
    const kx = ox + W / 2 + 0.55;
    const kz = cz - 1.6 + (k % 3) * 0.8 + row * 0.4;
    b.cyl('metal', 0x8c97a8, 0.36, 0.36, 0.9, kx, row * 0.66, kz - 0.45 + 0.45, { rz: PI / 2, seg: 10 });
  }
  cornerDrifts(b, W, D, cz, rng, 0.9);
  return { w: 15.6, d: D + tz1 - zf + 0.6, h: top, door: [doorX, 0, zf + 2.2] };
}

// =================================================================== VAULT

function goldStack(b: Builder, x: number, z: number, rows: number, ry = 0): void {
  b.at(
    x,
    0,
    z,
    () => {
      b.box('wood', C.wood, 1.5, 0.16, 1.1, 0, 0, 0);
      for (let r = 0; r < rows; r++) {
        const n = 3 - (r > 1 ? 1 : 0);
        for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) b.box('metal', 0xf6bd3c, 0.4, 0.2, 0.46, (k - (n - 1) / 2) * 0.45, 0.16 + r * 0.21, (j - 0.5) * 0.5, { r: 0.04 });
      }
      b.box('glow', hdr(C.gold, 0.9), 1.1, 0.02, 0.8, 0, 0.17 + rows * 0.21, 0);
      b.pool(C.gold, 2.0, 0, 0, 0.45);
    },
    { ry },
  );
}

export function buildVault(b: Builder, L: Lvl, rng: Rng): Meta {
  const i = L - 1;
  const R = [3.5, 4.3, 5.0][i];
  const H = [3.6, 4.3, 4.8][i];
  const oz = [-1.6, -2.2, -2.6][i];
  const ox = [-1.2, -1.2, -1.0][i];
  const conc = 0xa7b0c2;
  const concDark = 0x7c869c;
  const gold = 0xf2b441;
  let top = 0;

  b.at(ox, 0, oz, () => {
    // battered concrete drum
    b.lathe('paint', conc, [[R + 0.55, 0], [R + 0.5, 0.5], [R + 0.12, 0.8], [R, H - 0.5], [R + 0.22, H - 0.4], [R + 0.22, H], [R - 0.4, H + 0.1], [0, H + 0.1]], 0, 0, 0, { seg: 32, g: 0.6 });
    for (const y of [1.5, H - 1.1]) b.torus('paint', concDark, R + 0.04, 0.09, 0, y, 0, { rx: PI / 2, seg: 32, tub: 5 });
    if (L >= 2) b.torus('metal', gold, R + 0.2, 0.08, 0, H - 0.2, 0, { rx: PI / 2, seg: 32, tub: 5 });
    // buttresses
    const fins = [6, 8, 10][i];
    for (let k = 0; k < fins; k++) {
      const a = ((k + 0.5) / fins) * PI * 2;
      if (Math.abs(Math.sin(a) - 1) < 0.3) continue;
      b.at(
        Math.cos(a) * (R + 0.25),
        0,
        Math.sin(a) * (R + 0.25),
        () => {
          b.prism('paint', concDark, [[-0.45, 0], [0.75, 0], [0.1, H - 0.7], [-0.45, H - 0.7]], 0.6, 0, 0, 0, { bevel: 0.05 });
          b.box('snow', C.snow, 0.5, 0.16, 0.56, -0.2, H - 0.72, 0, { r: 0.06 });
          // slit window leaking gold
          b.box('glow', hdr(gold, 1.9), 0.06, 1.3, 0.22, -0.21, H * 0.42, 0.62);
        },
        { ry: -a },
      );
    }
    b.dome('snow', C.snow, R - 0.5, 0, H + 0.02, 0, { sy: 0.1, seg: 20 });

    // upper tiers + golden lantern dome
    let ty = H + 0.1;
    let tr = R * 0.62;
    if (L >= 2) {
      const th = L === 2 ? 1.7 : 2.0;
      b.cyl('paint', conc, tr, tr + 0.15, th, 0, ty, 0, { seg: 24, g: 0.7 });
      b.torus('metal', gold, tr + 0.05, 0.08, 0, ty + th - 0.1, 0, { rx: PI / 2, seg: 24, tub: 5 });
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * PI * 2 + 0.2;
        b.at(Math.cos(a) * tr, ty + th * 0.5, Math.sin(a) * tr, () => b.box('glow', hdr(gold, 1.9), 0.5, th * 0.5, 0.08, 0, -th * 0.25, 0), { ry: PI / 2 - a });
      }
      ty += th;
      b.dome('snow', C.snow, tr - 0.1, 0, ty - 0.02, 0, { sy: 0.1, seg: 16 });
      tr *= L === 3 ? 0.72 : 0.6;
    }
    if (L === 3) {
      b.cyl('paint', conc, tr, tr + 0.1, 1.2, 0, ty, 0, { seg: 20, g: 0.7 });
      b.torus('metal', gold, tr + 0.04, 0.07, 0, ty + 1.1, 0, { rx: PI / 2, seg: 20, tub: 5 });
      ty += 1.2;
    }
    const dr = L === 1 ? 1.25 : tr * 0.92;
    b.cyl('metal', gold, dr + 0.14, dr + 0.2, 0.3, 0, ty, 0, { seg: 20 });
    b.sph('glow', hdr(gold, 1.6), dr * 0.82, 0, ty + 0.3, 0, { sy: 0.8, seg: 14 });
    for (let k = 0; k < 8; k++) b.torus('metal', gold, dr, 0.07, 0, ty + 0.3, 0, { ry: (k * PI) / 8, arc: PI, seg: 14, tub: 5 });
    b.torus('metal', gold, dr * 0.72, 0.06, 0, ty + 0.3 + dr * 0.69, 0, { rx: PI / 2, seg: 16, tub: 5 });
    b.cyl('metal', gold, 0.1, 0.16, 0.8, 0, ty + 0.3 + dr, 0, { seg: 6 });
    b.sph('glow', hdr(gold, 2.6), 0.2, 0, ty + dr + 1.25, 0, { seg: 8 });
    top = ty + dr + 1.5;

    // portal + the big round door, gold leaking round the edge
    const r = [1.5, 1.9, 2.3][i];
    const pw = r * 2 + 1.3;
    const ph = r * 2 + 1.0;
    const pz = R - 0.5;
    b.box('paint', concDark, pw, ph, 2.2, 0, 0, pz + 0.3, { r: 0.14, g: 0.7 });
    b.box('paint', conc, pw + 0.4, 0.4, 2.5, 0, ph, pz + 0.3, { r: 0.1 });
    b.snowCap(pw + 0.2, 2.3, 0, ph + 0.4, pz + 0.3, 0.22);
    const dz = pz + 1.42;
    const dy = r + 0.45;
    b.cyl('paint', 0x1a1408, r + 0.1, r + 0.1, 0.06, 0, dy - 0.03, dz - 0.02, { rx: PI / 2, seg: 28 });
    b.torus('glow', hdr(gold, 2.4), r + 0.02, 0.09, 0, dy, dz + 0.03, { seg: 36, tub: 5 });
    b.torus('metal', C.steel, r + 0.22, 0.16, 0, dy, dz + 0.02, { seg: 36, tub: 6 });
    // the door itself, swung a few degrees open on its left hinge
    const dp = b.part(-r - 0.1, dy, dz + 0.16, { ry: 0.14 });
    dp.cyl('metal', 0x8e99ab, r - 0.06, r - 0.02, 0.36, r + 0.1, -0.18, 0, { rx: PI / 2, seg: 28 });
    dp.cyl('metal', 0x6f7a8c, r * 0.72, r * 0.72, 0.1, r + 0.1, -0.05, 0.2, { rx: PI / 2, seg: 24 });
    dp.torus('metal', gold, r * 0.72, 0.06, r + 0.1, 0, 0.26, { seg: 28, tub: 5 });
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * PI * 2;
      dp.cyl('metal', 0x5b6577, 0.11, 0.11, 0.1, r + 0.1 + Math.cos(a) * r * 0.87, Math.sin(a) * r * 0.87 - 0.05, 0.2, { rx: PI / 2, seg: 6 });
    }
    dp.box('metal', C.iron, 0.5, r * 1.1, 0.3, 0.1, -r * 0.55, 0.02);
    const wheel = dp.part(r + 0.1, 0, 0.36);
    wheel.torus('metal', gold, r * 0.42, 0.07, 0, 0, 0, { seg: 20, tub: 6 });
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * PI * 2;
      wheel.pipe('metal', gold, 0.05, [0, 0, 0], [Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, 0], 5);
      wheel.sph('metal', gold, 0.1, Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, 0, { seg: 6 });
    }
    wheel.cyl('metal', C.iron, 0.16, 0.16, 0.24, 0, -0.12, -0.04, { rx: PI / 2, seg: 8 });
    b.anim((t) => {
      wheel.node.rotation.z = Math.sin(t * 0.5) * 1.6;
    });
    b.pool(gold, r * 2.6, 0, dz + r * 1.4, 0.6);
    for (let k = -3; k <= 3; k++) b.box('paint', k % 2 ? C.black : gold, 0.4, 0.03, 0.7, k * 0.4, 0.02, dz + 0.7);
    // a "$" medallion above the portal
    if (L >= 2) {
      const my = ph + 0.9 + (L - 2) * 0.3;
      const mr = L === 2 ? 0.8 : 1.15;
      b.cyl('metal', gold, mr, mr, 0.16, 0, my + mr - 0.08 - 0.25, pz + 1.25, { rx: PI / 2, seg: 20 });
      b.torus('glow', hdr(gold, 2.2), mr, 0.06, 0, my + mr - 0.25, pz + 1.34, { seg: 24, tub: 4 });
      strokeText(b, 'glow', hdr(0xfff0c0, 2.2), '$', mr * 1.05, 0, my + mr * 0.48 - 0.25, pz + 1.36, { th: mr * 0.13 });
    }
  });

  // guard post with barrier and a sweeping searchlight
  const gx = ox + R + [1.6, 1.5, 1.6][i];
  const gz = oz + R + [1.6, 1.8, 2.2][i];
  b.box('paint', C.stone, 2.0, 0.2, 2.0, gx, 0, gz);
  b.box('wood', C.red, 1.7, 2.3, 1.7, gx, 0.2, gz, { g: 0.7 });
  for (let k = 0; k < 4; k++) b.box('paint', C.cream, 1.74, 0.2, 1.74, gx, 0.5 + k * 0.5, gz);
  pyramidRoof(b, 0x33405c, 1.8, 1.0, gx, 2.5, gz);
  win(b, gx - 0.86, 1.75, gz, 0.9, 0.8, -PI / 2, { pool: 1.6, sill: false });
  win(b, gx, 1.75, gz + 0.86, 0.9, 0.8, 0, { pool: 1.6, sill: false });
  // barrier arm
  const armX = gx - 1.2;
  b.box('metal', C.iron, 0.3, 1.1, 0.3, armX, 0, gz + 0.9);
  const arm = b.part(armX, 1.05, gz + 0.9);
  const armLen = [3.4, 3.8, 4.2][i];
  for (let k = 0; k < 8; k++) arm.box('paint', k % 2 ? C.cream : C.red, armLen / 8 + 0.01, 0.14, 0.1, -(k + 0.5) * (armLen / 8), -0.07, 0);
  b.sph('glow', hdr(C.chartRed, 2.4), 0.1, armX, 1.3, gz + 0.9, { seg: 6 });
  b.anim((t) => {
    arm.node.rotation.z = -Math.max(0, Math.sin(t * 0.35)) * 0.9;
  });
  // searchlight
  const sy = 3.6;
  b.cyl('metal', C.iron, 0.07, 0.07, 0.5, gx, sy - 0.1, gz, { seg: 6 });
  const beam = b.part(gx, sy + 0.5, gz);
  // the lamp housing stays put (static buckets); only its pool of light sweeps the yard
  b.at(gx, sy + 0.5, gz, () => {
    b.cyl('metal', C.steel, 0.3, 0.22, 0.5, 0, -0.25, 0.1, { rx: PI / 2 - 0.5, seg: 10 });
    b.cyl('glow', hdr(0xfff3c8, 2.6), 0.26, 0.26, 0.04, 0, -0.14, 0.34, { rx: PI / 2 - 0.5, seg: 10 });
  }, { ry: 0.3 });
  beam.pool(0xfff0c0, 2.6, 0, 6.0, 0.55, -sy - 0.45);
  b.anim((t) => {
    beam.node.rotation.y = 0.3 + Math.sin(t * 0.45) * 1.3;
  });
  top = Math.max(top, sy + 1);

  // gold on pallets, money sacks
  if (L >= 2) {
    goldStack(b, ox - R - 0.2, oz + R + 2.2, 3, 0.3);
    if (L === 3) {
      goldStack(b, ox - R + 1.5, oz + R + 3.1, 4, -0.2);
      goldStack(b, ox - R - 1.2, oz + R + 0.4, 2, 0.9);
    }
  }
  for (let k = 0; k < 2 + i; k++) {
    const x = ox + R * 0.75 + rng.range(-0.3, 0.3) - (k % 2) * 0.7;
    const z = oz + R + 0.7 + k * 0.5;
    b.sph('paint', 0xd8bf8e, 0.42, x, 0.36, z, { sy: 1.0, seg: 8 });
    b.cyl('paint', 0xd8bf8e, 0.12, 0.18, 0.2, x, 0.72, z, { seg: 6 });
    b.at(x, 0.22, z + 0.41, () => strokeText(b, 'paint', 0x3a6a3a, '$', 0.34, 0, 0, 0, { th: 0.05 }));
  }
  // bollards with blinking beacons
  if (L >= 2) {
    const bl = b.part(0, 0, 0);
    for (let k = 0; k < 5; k++) {
      const a = PI * 0.62 + (k / 4) * PI * 0.5;
      const x = ox + Math.cos(a) * (R + 3.3);
      const z = oz + Math.sin(a) * (R + 3.3);
      if (z > 7.6 || x < -7.6) continue;
      b.cyl('paint', 0xe6c13a, 0.16, 0.18, 0.9, x, 0, z, { seg: 8 });
      b.cyl('paint', C.black, 0.17, 0.17, 0.16, x, 0.5, z, { seg: 8 });
      bl.sph('glow', hdr(C.chartRed, 2.4), 0.1, x, 0.98, z, { seg: 6 });
    }
    b.anim((t) => {
      bl.node.visible = t % 1.2 < 0.6;
    });
  }
  b.drift(1.2, ox - R, 0, oz - 1, 0.35, 1.4, 1);
  b.drift(1.0, ox + R * 0.7, 0, oz - R * 0.8, 0.35);
  return { w: 15.4, d: 15, h: top, door: [ox, 0, oz + R + 3.4] };
}
