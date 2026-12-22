/** Shared building parts: windows, doors, chimneys, roofs, string lights. */
import * as THREE from 'three';
import type { Rng } from '../../core/rng';
import { Builder, paint, type Paint, type V3 } from './builder';
import { bodyMat, bulbPaint, C, glowMat, glowPaint, GT, shadowProxyMat, spillMat, TILE } from './materials';

export interface PendingWin {
  m: THREE.Matrix4;
  w: number;
  h: number;
  z: number;
  /** Height of the window centre above the ground, or -1 for no light pool. */
  ground: number;
  force?: 'warm' | 'blue' | 'dark';
  uv?: number[];
}

export interface Kit {
  b: Builder;
  rng: Rng;
  lit: boolean;
  wins: PendingWin[];
  chimneys: THREE.Vector3[];
  trim: Paint;
  snow: Paint;
  phase: number;
}

export function createKit(rng: Rng, lit: boolean): Kit {
  return {
    b: new Builder(),
    rng,
    lit,
    wins: [],
    chimneys: [],
    trim: paint(0xefe6d6),
    snow: paint(C.snow),
    phase: rng() * 100,
  };
}

/** Additive light colour for the spill channel. */
export function light(hex: number, k: number): Paint {
  return glowPaint(hex, k);
}

/**
 * Turn a builder into meshes: body, glow, spill, plus a tiny shadow proxy. The detailed meshes
 * do not cast shadows; the proxy (a few dozen triangles) does, so the shadow pass stays cheap.
 */
export function assemble(b: Builder): THREE.Group {
  const root = new THREE.Group();
  if (!b.body.empty) {
    const m = new THREE.Mesh(b.body.toGeometry(), bodyMat());
    m.name = 'body';
    m.castShadow = b.shadow.empty;
    m.receiveShadow = true;
    root.add(m);
  }
  if (!b.shadow.empty) {
    const m = new THREE.Mesh(b.shadow.toGeometry(), shadowProxyMat());
    m.name = 'shadow';
    m.castShadow = true;
    m.receiveShadow = false;
    root.add(m);
  }
  if (!b.glow.empty) {
    const m = new THREE.Mesh(b.glow.toGeometry(), glowMat());
    m.name = 'glow';
    root.add(m);
  }
  if (!b.spill.empty) {
    const m = new THREE.Mesh(b.spill.toGeometry(), spillMat());
    m.name = 'spill';
    m.renderOrder = 2;
    root.add(m);
  }
  return root;
}

/**
 * A window on a wall. (x, y, z) is the window centre on the wall surface, `ry` the facing
 * (0 = +Z, PI/2 = +X, PI = -Z, -PI/2 = -X). The glass is emitted later by flushWindows so the
 * kit can decide which windows are lit.
 */
export function win(
  k: Kit,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  ry: number,
  o: { sill?: boolean; frame?: boolean; depth?: number; shutters?: Paint; spill?: boolean; force?: 'warm' | 'blue' | 'dark'; uv?: number[]; rx?: number } = {},
) {
  const b = k.b;
  const depth = o.depth ?? 0.03;
  b.push(x, y, z, ry, o.rx ?? 0);
  const wy = b.world(0, 0, 0).y;
  if (o.frame !== false) {
    // flat trim plate for ordinary windows (2 triangles); a real box only for skylights
    if (depth > 0.12) b.rbox(b.body, k.trim, 0, 0, depth / 2 - 0.02, w + 0.24, h + 0.24, depth + 0.02, 0);
    else b.quad(b.body, k.trim, 0, 0, depth, w + 0.26, h + 0.26, [0.1, 0.1, 0.4, 0.4]);
  }
  if (o.sill ?? wy < 4.2) b.rbox(b.body, k.snow, 0, -h / 2 - 0.15, 0.17, w + 0.4, 0.15, 0.34, 0);
  if (o.shutters) {
    for (const s of [-1, 1]) b.rbox(b.body, o.shutters, s * (w / 2 + 0.34), 0, 0.04, 0.4, h + 0.1, 0.08, 0);
  }
  k.wins.push({ m: b.m.clone(), w, h, z: depth + 0.015, ground: o.spill === false ? -1 : wy, force: o.force, uv: o.uv });
  b.pop();
}

/** Emit all pending window glass (+ light pools). Call once, after the building is modelled. */
export function flushWindows(k: Kit, mix: { warm: number; blue: number } = { warm: 0.5, blue: 0.24 }) {
  const b = k.b;
  const r = k.rng.fork('windows');
  const n = k.wins.length;
  const lone = n ? r.int(0, n - 1) : -1;
  let litCount = 0;
  const kinds = k.wins.map((p, i) => {
    let kind: 'warm' | 'blue' | 'dark';
    if (!k.lit) kind = i === lone ? 'blue' : 'dark';
    else if (p.force) kind = p.force;
    else {
      const v = r();
      kind = v < mix.warm ? 'warm' : v < mix.warm + mix.blue ? 'blue' : 'dark';
    }
    if (kind !== 'dark') litCount++;
    return kind;
  });
  if (k.lit && n > 2 && litCount < 2) {
    kinds[0] = 'warm';
    kinds[n - 1] = 'blue';
  }
  const keep = b.m;
  k.wins.forEach((p, i) => {
    const kind = kinds[i];
    b.m = p.m;
    const ph = r() * 60;
    let gp: Paint, uv: number[];
    if (kind === 'warm') {
      gp = glowPaint(0xffffff, 1.5 + r() * 0.9, ph, 0);
      uv = p.uv ?? GT.warm(r.int(0, 7));
    } else if (kind === 'blue') {
      gp = glowPaint(0xffffff, 1.7 + r() * 0.6, ph, 3);
      uv = p.uv && p.force === 'blue' ? p.uv : GT.blue(r.int(0, 7));
    } else {
      gp = glowPaint(0xffffff, 1, 0, 0);
      uv = GT.dark(r.int(0, 3));
    }
    b.quad(b.glow, gp, 0, 0, p.z, p.w, p.h, uv);
    if (kind !== 'dark' && p.ground >= 0 && p.ground < 3.6) {
      const col = kind === 'warm' ? light(0xffa850, 0.6) : light(0x4a9cff, 0.55);
      b.flat(b.spill, col, 0, -p.ground + 0.06, 1.9, p.w + 5.5, 7.5);
    }
  });
  b.m = keep;
}

export function door(
  k: Kit,
  x: number,
  y0: number,
  z: number,
  ry: number,
  o: { w?: number; h?: number; col: Paint; wreath?: boolean; lamp?: boolean; pool?: boolean } = { col: paint(C.red) },
) {
  const b = k.b;
  const w = o.w ?? 1.15, h = o.h ?? 2.25;
  b.push(x, y0, z, ry);
  b.rbox(b.body, k.trim, 0, h / 2 + 0.06, 0.04, w + 0.34, h + 0.26, 0.16, 0);
  b.quad(b.body, o.col, 0, h / 2, 0.13, w, h, [0.1, 0.1, 0.4, 0.4]);
  b.quad(b.glow, glowPaint(0xffffff, k.lit ? 1.6 : 0.12), 0, h * 0.74, 0.14, w * 0.62, h * 0.26, GT.door);
  if (o.wreath !== false) {
    b.torus(b.body, paint(0x1c5a36), 0, h * 0.48, 0.17, 0.3, 0.1, 6, 3);
    if (k.lit) for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.6;
      b.tetra(b.glow, bulbPaint(i % 2 ? 0xff3344 : 0xffc233, 2.8, k.phase + i * 2.1, 1), Math.cos(a) * 0.3, h * 0.48 + Math.sin(a) * 0.3, 0.3, 0.07);
    }
  }
  if (o.lamp !== false) {
    const lx = w / 2 + 0.5, ly = h * 0.86;
    b.rbox(b.body, paint(C.iron), lx, ly + 0.2, 0.12, 0.26, 0.08, 0.26, 0);
    if (k.lit) {
      b.tetra(b.glow, bulbPaint(0xffc070, 4.5), lx, ly + 0.02, 0.14, 0.13);
      b.quad(b.spill, light(0xffa850, 0.55), lx * 0.5, ly - 0.6, 0.2, 4.4, 4.6);
    }
  }
  if (k.lit && o.pool !== false) b.flat(b.spill, light(0xffa850, 0.7), 0, -y0 + 0.07, 2.2, 7, 8);
  b.pop();
}

/** Brick stack with a crown, a snow rim and a dark flue. Records the opening for deliveries. */
export function chimney(k: Kit, x: number, z: number, y0: number, yTop: number, w: number, d: number, col: Paint, crown: Paint) {
  const b = k.b;
  b.rboxB(b.body, col, x, y0, z, w, yTop - y0, d, 0);
  b.rboxB(b.body, crown, x, yTop - 0.04, z, w + 0.34, 0.28, d + 0.34, 0);
  b.shBox(x, y0, z, w - 0.1, yTop - y0 + 0.2, d - 0.1);
  const top = yTop + 0.24;
  const iw = w - 0.3, id = d - 0.3, o = 0.24, rh = 0.26;
  b.flat(b.body, paint(0x040406), x, top + 0.012, z, iw + 0.1, id + 0.1);
  const p: V3[] = [[x - w / 2 - o, top, z + d / 2 + o], [x + w / 2 + o, top, z + d / 2 + o], [x + w / 2 + o, top, z - d / 2 - o], [x - w / 2 - o, top, z - d / 2 - o]];
  const q: V3[] = [[x - iw / 2, top, z + id / 2], [x + iw / 2, top, z + id / 2], [x + iw / 2, top, z - id / 2], [x - iw / 2, top, z - id / 2]];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    b.pillow(b.body, k.snow, [p[i], p[j], q[j], q[i]], [0, rh, 0], [0.02, -1, 0.02, -1], 0.12);
  }
  b.flat(b.glow, glowPaint(0xffffff, k.lit ? 1.1 : 0.45, k.phase + x, 4), x, top + 0.03, z, iw - 0.1, id - 0.1, GT.ember);
  k.chimneys.push(b.world(x, top + rh, z));
}

export const LIGHTS: Record<string, number[]> = {
  multi: [0xff3344, 0x35e07a, 0xffc233, 0x3df2ff, 0xff3d81],
  warm: [0xffd08a],
  icy: [0xbfe8ff, 0x3df2ff],
  candy: [0xff3344, 0xfff2e0],
  trench: [0x35e07a, 0xff4d5a],
  gold: [0xffc233, 0xffe9a8],
  neon: [0xff3d81, 0x3df2ff],
};

/** A strand of fat festive bulbs from A to B. All twinkle off the shared city clock. */
export function lights(k: Kit, a: V3, c: V3, o: { pal: number[]; spacing?: number; sag?: number; size?: number; power?: number; dead?: number; chase?: boolean } = { pal: LIGHTS.multi }) {
  if (!k.lit) return;
  const b = k.b;
  const len = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  const n = Math.max(2, Math.round(len / (o.spacing ?? 0.72)));
  const size = o.size ?? 0.13;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (o.dead && k.rng() < o.dead) continue;
    const y = a[1] + (c[1] - a[1]) * t - (o.sag ?? 0) * 4 * t * (1 - t);
    const ph = k.phase + (o.chase ? i * 0.7 : i * 2.399 + (i % 3) * 1.1);
    const hex = o.pal[i % o.pal.length];
    b.tetra(b.glow, bulbPaint(hex, o.power ?? 3.6, ph, 1), a[0] + (c[0] - a[0]) * t, y, a[2] + (c[2] - a[2]) * t, size);
  }
}

/** Soft mound of snow on the ground. */
export function drift(k: Kit, x: number, z: number, rx: number, rz: number, h: number) {
  k.b.blob(k.b.body, k.snow, x, 0, z, rx, h, rz, { hemi: true, seg: 6, rings: 2 });
}

/** Snow pillow on a horizontal rectangle. */
export function snowRect(k: Kit, cx: number, y: number, cz: number, w: number, d: number, t = 0.22, inset = 0.08, bevel = 0.16) {
  k.b.pillow(k.b.body, k.snow, [[cx - w / 2, y, cz + d / 2], [cx + w / 2, y, cz + d / 2], [cx + w / 2, y, cz - d / 2], [cx - w / 2, y, cz - d / 2]], [0, t, 0], inset, bevel);
}

export interface RoofInfo {
  /** Top-of-roof height at depth z (before snow). */
  ySurf(z: number): number;
  yRidge: number;
  theta: number;
  eaveY: number;
  eaveZ: number;
  endX: number;
  snowV: number;
}

/** Gable roof, ridge along local X, with snow pillows and a soft ridge cap. */
export function gableRoof(
  k: Kit,
  o: { len: number; span: number; y: number; rise: number; over?: number; overEnd?: number; roof: Paint; wall?: Paint; snow?: boolean; snowT?: number; proxy?: boolean },
): RoofInfo {
  const b = k.b;
  const over = o.over ?? 0.45, overEnd = o.overEnd ?? 0.4;
  const hs = o.span / 2, hl = o.len / 2, s = o.rise / hs;
  const th = Math.atan(s);
  const tv = 0.16 / Math.cos(th);
  const ez = hs + over, ey = o.y - over * s, ex = hl + overEnd, yr = o.y + o.rise;
  const sv = (o.snowT ?? 0.28) / Math.cos(th);
  if (o.wall) {
    b.poly(b.body, o.wall, [[hl, o.y, hs], [hl, o.y, -hs], [hl, yr, 0]], [1, 0, 0]);
    b.poly(b.body, o.wall, [[-hl, o.y, -hs], [-hl, o.y, hs], [-hl, yr, 0]], [-1, 0, 0]);
  }
  for (const sg of [1, -1]) {
    const pts: V3[] = sg > 0 ? [[-ex, ey, ez], [ex, ey, ez], [ex, yr, 0], [-ex, yr, 0]] : [[ex, ey, -ez], [-ex, ey, -ez], [-ex, yr, 0], [ex, yr, 0]];
    b.slab(b.body, o.roof, pts, [0, tv, 0]);
    if (o.snow !== false) {
      const top = pts.map((p) => [p[0], p[1] + tv, p[2]] as V3);
      b.pillow(b.body, k.snow, top, [0, sv, 0], [0.14, 0.18, -1, 0.18], 0.2);
    }
  }
  if (o.proxy !== false) {
    const lo = 0.12;
    b.shPoly([[-hl, o.y - lo, hs], [hl, o.y - lo, hs], [hl, yr - lo, 0], [-hl, yr - lo, 0]]);
    b.shPoly([[hl, o.y - lo, -hs], [-hl, o.y - lo, -hs], [-hl, yr - lo, 0], [hl, yr - lo, 0]]);
  }
  return { ySurf: (z) => o.y + o.rise * (1 - Math.abs(z) / hs) + tv, yRidge: yr + tv, theta: th, eaveY: ey, eaveZ: ez, endX: ex, snowV: sv };
}

/** Hip roof over a len (x) by span (z) rectangle. Returns the ridge height. */
export function hipRoof(k: Kit, o: { len: number; span: number; y: number; rise: number; over?: number; roof: Paint; snowT?: number }): { yRidge: number; eaveY: number; S: number; L: number; ridgeHalf: number; tv: number } {
  const b = k.b;
  const over = o.over ?? 0.5;
  const hs = o.span / 2, hl = o.len / 2, s = o.rise / hs;
  const S = hs + over, L = hl + over, ye = o.y - over * s, yr = o.y + o.rise, rl = Math.max(0.01, L - S);
  const th = Math.atan(s), tv = 0.16 / Math.cos(th), sv = (o.snowT ?? 0.28) / Math.cos(th);
  const faces: V3[][] = [
    [[-L, ye, S], [L, ye, S], [rl, yr, 0], [-rl, yr, 0]],
    [[L, ye, -S], [-L, ye, -S], [-rl, yr, 0], [rl, yr, 0]],
    [[L, ye, S], [L, ye, -S], [rl, yr, 0]],
    [[-L, ye, -S], [-L, ye, S], [-rl, yr, 0]],
  ];
  for (const f of faces) {
    b.slab(b.body, o.roof, f, [0, tv, 0]);
    const top = f.map((p) => [p[0], p[1] + tv, p[2]] as V3);
    b.pillow(b.body, k.snow, top, [0, sv, 0], f.length === 4 ? [0.16, -1, -1, -1] : [0.16, -1, -1], 0.2);
  }
  const lo = 0.12;
  b.shPoly([[-hl, o.y - lo, hs], [hl, o.y - lo, hs], [rl, yr - lo, 0], [-rl, yr - lo, 0]]);
  b.shPoly([[hl, o.y - lo, -hs], [-hl, o.y - lo, -hs], [-rl, yr - lo, 0], [rl, yr - lo, 0]]);
  b.shPoly([[hl, o.y - lo, hs], [hl, o.y - lo, -hs], [rl, yr - lo, 0]]);
  b.shPoly([[-hl, o.y - lo, -hs], [-hl, o.y - lo, hs], [-rl, yr - lo, 0]]);
  return { yRidge: yr + tv + sv, eaveY: ye, S, L, ridgeHalf: rl, tv };
}

export const stone = (hex = 0x8d93a0) => paint(hex, TILE.stone, 0.8);

/** A plain wall block plus its (slightly inset) shadow proxy. Positioned by base centre. */
export function block(k: Kit, p: Paint, cx: number, y0: number, cz: number, w: number, h: number, d: number, r = 0) {
  k.b.rboxB(k.b.body, p, cx, y0, cz, w, h, d, r);
  k.b.shBox(cx, y0, cz, w - 0.16, h - 0.06, d - 0.16);
}
