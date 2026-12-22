/**
 * Tiny geometry accumulator for the city kit. Everything in a building is written straight into
 * three shared-material buffers (body / glow / spill), so a whole house is 3 draw calls.
 *
 * Vertex layout (all channels): position, normal, uv, color(vec3), aux(vec2)
 *   body : color = albedo tint, aux.x = atlas tile index
 *   glow : color = HDR emissive multiplier, aux = (phase, animation mode)
 *   spill: color = additive light colour
 */
import * as THREE from 'three';

export type V3 = [number, number, number];

export interface Paint {
  r: number;
  g: number;
  b: number;
  a0: number;
  a1: number;
  /** UV scale (texture repeats per metre). */
  s: number;
  /** Constant UV (glow atlas texel) instead of projected UVs. */
  uc?: [number, number];
}

const _c = new THREE.Color();

/** Body paint: sRGB hex tint, atlas tile, texture repeats per metre. */
export function paint(hex: number, tile = 0, s = 1, mul = 1): Paint {
  _c.setHex(hex);
  return { r: _c.r * mul, g: _c.g * mul, b: _c.b * mul, a0: tile, a1: 0, s };
}

export function shade(p: Paint, mul: number): Paint {
  return { ...p, r: p.r * mul, g: p.g * mul, b: p.b * mul };
}

export class Geo {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  aux: number[] = [];
  idx: number[] = [];
  get verts() {
    return this.pos.length / 3;
  }
  get tris() {
    return this.idx.length / 3;
  }
  get empty() {
    return this.idx.length === 0;
  }
  toGeometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aux', new THREE.Float32BufferAttribute(this.aux, 2));
    g.setIndex(this.verts > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

const _M = new THREE.Matrix4();
const _T = new THREE.Matrix4();
const _E = new THREE.Euler();
const _v = new THREE.Vector3();
const SH: Paint = { r: 1, g: 1, b: 1, a0: 0, a1: 0, s: 1 };

export class Builder {
  body = new Geo();
  glow = new Geo();
  spill = new Geo();
  /** Very low-poly shadow casters (the visible meshes do not cast). */
  shadow = new Geo();
  m = new THREE.Matrix4();
  private stack: THREE.Matrix4[] = [];

  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    this.stack.push(this.m.clone());
    _T.makeRotationFromEuler(_E.set(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
    this.m.multiply(_T);
  }
  pop() {
    this.m = this.stack.pop()!;
  }
  /** Current-space point to model space. */
  world(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.m);
  }

  private local(cx: number, cy: number, cz: number, rot?: V3): THREE.Matrix4 {
    if (rot) _T.makeRotationFromEuler(_E.set(rot[0], rot[1], rot[2], 'YXZ'));
    else _T.identity();
    _T.setPosition(cx, cy, cz);
    return _M.multiplyMatrices(this.m, _T);
  }

  private V(g: Geo, M: THREE.Matrix4, x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, p: Paint): number {
    const e = M.elements;
    g.pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    g.nor.push(e[0] * nx + e[4] * ny + e[8] * nz, e[1] * nx + e[5] * ny + e[9] * nz, e[2] * nx + e[6] * ny + e[10] * nz);
    if (p.uc) g.uv.push(p.uc[0], p.uc[1]);
    else g.uv.push(u * p.s, v * p.s);
    g.col.push(p.r, p.g, p.b);
    g.aux.push(p.a0, p.a1);
    return g.verts - 1;
  }

  /** Triangle, flipped if needed so it faces `out` (all in local space). */
  private triO(g: Geo, ids: number[], L: number[][], a: number, b: number, c: number, ox: number, oy: number, oz: number) {
    const A = L[a], B = L[b], C = L[c];
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
    const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    const d = (uy * vz - uz * vy) * ox + (uz * vx - ux * vz) * oy + (ux * vy - uy * vx) * oz;
    if (d >= 0) g.idx.push(ids[a], ids[b], ids[c]);
    else g.idx.push(ids[a], ids[c], ids[b]);
  }

  /**
   * Box with chamfered edges and face normals carried onto the chamfers, so it shades like a
   * soft rounded block for 44 triangles. `r = 0` gives a plain 12-triangle box. Centre given.
   */
  rbox(g: Geo, p: Paint, cx: number, cy: number, cz: number, w: number, h: number, d: number, r = 0.06, rot?: V3) {
    const M = this.local(cx, cy, cz, rot);
    const hs = [w / 2, h / 2, d / 2];
    r = Math.max(0, Math.min(r, hs[0] * 0.98, hs[1] * 0.98, hs[2] * 0.98));
    const ids: number[] = new Array(24);
    const L: number[][] = new Array(24);
    const key = (a: number, s: number, su: number, sv: number) => a * 8 + (s > 0 ? 4 : 0) + (su > 0 ? 2 : 0) + (sv > 0 ? 1 : 0);
    const off = [cx, cy, cz];
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3;
      for (const s of [-1, 1]) for (const su of [-1, 1]) for (const sv of [-1, 1]) {
        const P = [0, 0, 0];
        P[a] = s * hs[a];
        P[u] = su * (hs[u] - r);
        P[v] = sv * (hs[v] - r);
        const N = [0, 0, 0];
        N[a] = s;
        let tu: number, tv: number;
        if (a === 0) { tu = P[2] + off[2]; tv = P[1] + off[1]; }
        else if (a === 1) { tu = P[0] + off[0]; tv = P[2] + off[2]; }
        else { tu = P[0] + off[0]; tv = P[1] + off[1]; }
        const k = key(a, s, su, sv);
        L[k] = P;
        ids[k] = this.V(g, M, P[0], P[1], P[2], N[0], N[1], N[2], tu, tv, p);
      }
    }
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const O = [0, 0, 0];
      O[a] = s;
      const q = [key(a, s, -1, -1), key(a, s, 1, -1), key(a, s, 1, 1), key(a, s, -1, 1)];
      this.triO(g, ids, L, q[0], q[1], q[2], O[0], O[1], O[2]);
      this.triO(g, ids, L, q[0], q[2], q[3], O[0], O[1], O[2]);
    }
    if (r < 1e-4) return;
    for (let e = 0; e < 3; e++) {
      const a1 = (e + 1) % 3, a2 = (e + 2) % 3;
      for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
        const O = [0, 0, 0];
        O[a1] = s1;
        O[a2] = s2;
        const A0 = key(a1, s1, s2, -1), A1 = key(a1, s1, s2, 1), B0 = key(a2, s2, -1, s1), B1 = key(a2, s2, 1, s1);
        this.triO(g, ids, L, A0, A1, B1, O[0], O[1], O[2]);
        this.triO(g, ids, L, A0, B1, B0, O[0], O[1], O[2]);
      }
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      this.triO(g, ids, L, key(0, sx, sy, sz), key(1, sy, sz, sx), key(2, sz, sx, sy), sx, sy, sz);
    }
  }

  /** rbox positioned by its base centre. */
  rboxB(g: Geo, p: Paint, cx: number, y0: number, cz: number, w: number, h: number, d: number, r = 0.06, rot?: V3) {
    this.rbox(g, p, cx, y0 + h / 2, cz, w, h, d, r, rot);
  }

  /** Plain box by base centre. */
  boxB(g: Geo, p: Paint, cx: number, y0: number, cz: number, w: number, h: number, d: number, rot?: V3) {
    this.rbox(g, p, cx, y0 + h / 2, cz, w, h, d, 0, rot);
  }

  private static normalOf(pts: V3[]): V3 {
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]);
      ny += (a[2] - b[2]) * (a[0] + b[0]);
      nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const l = Math.hypot(nx, ny, nz) || 1;
    return [nx / l, ny / l, nz / l];
  }

  /** In-plane basis with e2 pointing "up the surface" so wall textures stay upright. */
  private static basis(n: V3): [V3, V3] {
    let e1: V3 = [n[2], 0, -n[0]]; // up × n
    const l = Math.hypot(e1[0], e1[2]);
    if (l < 1e-4) e1 = [1, 0, 0];
    else e1 = [e1[0] / l, 0, e1[2] / l];
    const e2: V3 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];
    return [e1, e2];
  }

  /** Flat convex polygon. `out` (optional) is a direction the face must look toward. */
  poly(g: Geo, p: Paint, pts: V3[], out?: V3) {
    let P = pts;
    let n = Builder.normalOf(P);
    if (out && n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) {
      P = pts.slice().reverse();
      n = [-n[0], -n[1], -n[2]];
    }
    const [e1, e2] = Builder.basis(n);
    const M = this.local(0, 0, 0);
    const ids = P.map((q) => this.V(g, M, q[0], q[1], q[2], n[0], n[1], n[2], q[0] * e1[0] + q[1] * e1[1] + q[2] * e1[2], q[0] * e2[0] + q[1] * e2[1] + q[2] * e2[2], p));
    for (let i = 1; i < ids.length - 1; i++) g.idx.push(ids[0], ids[i], ids[i + 1]);
  }

  /**
   * Hard-edged extruded polygon (a roof plane with thickness). `pts` is the underside outline,
   * counter-clockwise seen from outside; `lift` is the extrusion vector. No bottom face.
   */
  slab(g: Geo, p: Paint, pts: V3[], lift: V3, side?: Paint) {
    const top = pts.map((q) => [q[0] + lift[0], q[1] + lift[1], q[2] + lift[2]] as V3);
    this.poly(g, p, top);
    const cx = pts.reduce((s, q) => s + q[0], 0) / pts.length;
    const cy = pts.reduce((s, q) => s + q[1], 0) / pts.length;
    const cz = pts.reduce((s, q) => s + q[2], 0) / pts.length;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const mx = (a[0] + b[0]) / 2 - cx, my = (a[1] + b[1]) / 2 - cy, mz = (a[2] + b[2]) / 2 - cz;
      this.poly(g, side ?? p, [a, b, top[(i + 1) % pts.length], top[i]], [mx, my, mz]);
    }
  }

  /**
   * Soft snow slab on a planar polygon: a pillow with smooth rounded shoulders.
   * `inset[i]` applies to edge pts[i] -> pts[i+1]; a negative value marks a joined edge (no
   * inset, no shoulder) where two pillows meet, e.g. at a ridge.
   */
  pillow(g: Geo, p: Paint, pts: V3[], lift: V3, inset: number | number[], bevel = 0.18) {
    let n = Builder.normalOf(pts);
    const N = pts.length;
    if (n[0] * lift[0] + n[1] * lift[1] + n[2] * lift[2] < 0) {
      // wrong winding: reverse, remapping per-edge insets
      pts = pts.slice().reverse();
      if (typeof inset !== 'number') {
        const src = inset;
        inset = src.map((_, k) => src[(N - 2 - k + N) % N]);
      }
      n = [-n[0], -n[1], -n[2]];
    }
    const a0 = pts[0], a1 = pts[1];
    let e1: V3 = [a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]];
    const l = Math.hypot(e1[0], e1[1], e1[2]) || 1;
    e1 = [e1[0] / l, e1[1] / l, e1[2] / l];
    const e2: V3 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];
    const q = pts.map((P) => {
      const dx = P[0] - a0[0], dy = P[1] - a0[1], dz = P[2] - a0[2];
      return [dx * e1[0] + dy * e1[1] + dz * e1[2], dx * e2[0] + dy * e2[1] + dz * e2[2]];
    });
    const ins = (i: number) => (typeof inset === 'number' ? inset : inset[i]);
    const edgeN = q.map((A, i) => {
      const B = q[(i + 1) % N];
      const dx = B[0] - A[0], dy = B[1] - A[1];
      const ll = Math.hypot(dx, dy) || 1;
      return [-dy / ll, dx / ll]; // inward for CCW
    });
    const ring = (extra: number) =>
      q.map((A, i) => {
        const ip = (i + N - 1) % N;
        const o1 = ins(ip) < 0 ? 0 : ins(ip) + extra;
        const o2 = ins(i) < 0 ? 0 : ins(i) + extra;
        const n1 = edgeN[ip], n2 = edgeN[i];
        // intersect line (prev edge shifted by o1) with (this edge shifted by o2)
        const P1 = [q[ip][0] + n1[0] * o1, q[ip][1] + n1[1] * o1];
        const d1 = [A[0] - q[ip][0], A[1] - q[ip][1]];
        const P2 = [A[0] + n2[0] * o2, A[1] + n2[1] * o2];
        const B = q[(i + 1) % N];
        const d2 = [B[0] - A[0], B[1] - A[1]];
        const den = d1[0] * d2[1] - d1[1] * d2[0];
        if (Math.abs(den) < 1e-6) return [A[0] + n2[0] * o2, A[1] + n2[1] * o2];
        const t = ((P2[0] - P1[0]) * d2[1] - (P2[1] - P1[1]) * d2[0]) / den;
        return [P1[0] + d1[0] * t, P1[1] + d1[1] * t];
      });
    const to3 = (c: number[], up: number): V3 => [
      a0[0] + e1[0] * c[0] + e2[0] * c[1] + lift[0] * up,
      a0[1] + e1[1] * c[0] + e2[1] * c[1] + lift[1] * up,
      a0[2] + e1[2] * c[0] + e2[2] * c[1] + lift[2] * up,
    ];
    const bot = ring(0).map((c) => to3(c, 0));
    const top = ring(bevel).map((c) => to3(c, 1));
    const M = this.local(0, 0, 0);
    const [u1, u2] = Builder.basis(n);
    const uvOf = (P: V3) => [P[0] * u1[0] + P[1] * u1[1] + P[2] * u1[2], P[0] * u2[0] + P[1] * u2[1] + P[2] * u2[2]];
    const tIds = top.map((P) => {
      const t = uvOf(P);
      return this.V(g, M, P[0], P[1], P[2], n[0], n[1], n[2], t[0], t[1], p);
    });
    for (let i = 1; i < N - 1; i++) g.idx.push(tIds[0], tIds[i], tIds[i + 1]);
    const bIds = bot.map((P, i) => {
      const ip = (i + N - 1) % N;
      let ox = 0, oy = 0;
      if (ins(ip) >= 0) { ox -= edgeN[ip][0]; oy -= edgeN[ip][1]; }
      if (ins(i) >= 0) { ox -= edgeN[i][0]; oy -= edgeN[i][1]; }
      let nx = e1[0] * ox + e2[0] * oy + n[0] * 0.45;
      let ny = e1[1] * ox + e2[1] * oy + n[1] * 0.45;
      let nz = e1[2] * ox + e2[2] * oy + n[2] * 0.45;
      const ll = Math.hypot(nx, ny, nz) || 1;
      nx /= ll; ny /= ll; nz /= ll;
      const t = uvOf(P);
      return this.V(g, M, P[0], P[1], P[2], nx, ny, nz, t[0], t[1], p);
    });
    for (let i = 0; i < N; i++) {
      if (ins(i) < 0) continue;
      const j = (i + 1) % N;
      g.idx.push(bIds[i], bIds[j], tIds[j], bIds[i], tIds[j], tIds[i]);
    }
  }

  /** Cylinder / cone frustum standing on its base centre (local +Y axis, `rot` to tilt). */
  cyl(g: Geo, p: Paint, cx: number, y0: number, cz: number, rb: number, rt: number, h: number, seg = 8, o: { top?: boolean; bot?: boolean; rot?: V3; flat?: boolean } = {}) {
    const M = this.local(cx, y0, cz, o.rot);
    const sl = (rb - rt) / h;
    const nl = Math.hypot(1, sl);
    const b: number[] = [], t: number[] = [];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const u = (i / seg) * Math.PI * 2 * Math.max(rb, rt);
      b.push(this.V(g, M, c * rb, 0, s * rb, c / nl, sl / nl, s / nl, u, y0, p));
      t.push(this.V(g, M, c * rt, h, s * rt, c / nl, sl / nl, s / nl, u, y0 + h, p));
    }
    for (let i = 0; i < seg; i++) {
      if (rt > 1e-4) g.idx.push(b[i], t[i], t[i + 1]);
      if (rb > 1e-4) g.idx.push(b[i], t[i + 1], b[i + 1]);
    }
    const cap = (y: number, r: number, up: number) => {
      const c0 = this.V(g, M, 0, y, 0, 0, up, 0, cx, cz, p);
      const ids: number[] = [];
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        ids.push(this.V(g, M, Math.cos(a) * r, y, Math.sin(a) * r, 0, up, 0, cx + Math.cos(a) * r, cz + Math.sin(a) * r, p));
      }
      for (let i = 0; i < seg; i++) {
        const j = (i + 1) % seg;
        if (up > 0) g.idx.push(c0, ids[j], ids[i]);
        else g.idx.push(c0, ids[i], ids[j]);
      }
    };
    if (o.top !== false && rt > 1e-4) cap(h, rt, 1);
    if (o.bot && rb > 1e-4) cap(0, rb, -1);
  }

  /** Low-poly ellipsoid (or dome with `hemi`). Centre given; smooth normals. */
  blob(g: Geo, p: Paint, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, o: { seg?: number; rings?: number; hemi?: boolean; rot?: V3 } = {}) {
    const seg = o.seg ?? 7, rings = o.rings ?? (o.hemi ? 3 : 5);
    const M = this.local(cx, cy, cz, o.rot);
    const maxPhi = o.hemi ? Math.PI / 2 : Math.PI;
    const rows: number[][] = [];
    for (let j = 0; j <= rings; j++) {
      const phi = (j / rings) * maxPhi;
      const sy = Math.cos(phi), sr = Math.sin(phi);
      const row: number[] = [];
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const x = Math.cos(a) * sr, z = Math.sin(a) * sr;
        let nx = x / rx, ny = sy / ry, nz = z / rz;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        row.push(this.V(g, M, x * rx, sy * ry, z * rz, nx, ny, nz, (i / seg) * 4, sy, p));
      }
      rows.push(row);
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i], d = rows[j + 1][i + 1];
      if (j > 0) g.idx.push(a, b, d);
      if (j < rings - 1 || o.hemi) g.idx.push(a, d, c);
    }
  }

  /** Upright rectangle facing local +Z (rotate with `rot`). `uv` = [u0, v0, u1, v1]. */
  quad(g: Geo, p: Paint, cx: number, cy: number, cz: number, w: number, h: number, uv: number[] = [0, 0, 1, 1], rot?: V3) {
    const M = this.local(cx, cy, cz, rot);
    const q = { ...p, s: 1 };
    const a = this.V(g, M, -w / 2, -h / 2, 0, 0, 0, 1, uv[0], uv[1], q);
    const b = this.V(g, M, w / 2, -h / 2, 0, 0, 0, 1, uv[2], uv[1], q);
    const c = this.V(g, M, w / 2, h / 2, 0, 0, 0, 1, uv[2], uv[3], q);
    const d = this.V(g, M, -w / 2, h / 2, 0, 0, 0, 1, uv[0], uv[3], q);
    g.idx.push(a, b, c, a, c, d);
  }

  /** Horizontal rectangle facing up. */
  flat(g: Geo, p: Paint, cx: number, y: number, cz: number, w: number, d: number, uv: number[] = [0, 0, 1, 1], ry = 0) {
    this.quad(g, p, cx, y, cz, w, d, uv, [-Math.PI / 2, ry, 0]);
  }

  /** Ring in the local XY plane (a wreath on a +Z wall). */
  torus(g: Geo, p: Paint, cx: number, cy: number, cz: number, R: number, r: number, segR = 10, segT = 5, rot?: V3) {
    const M = this.local(cx, cy, cz, rot);
    const rows: number[][] = [];
    for (let i = 0; i <= segR; i++) {
      const a = (i / segR) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const row: number[] = [];
      for (let j = 0; j <= segT; j++) {
        const t = (j / segT) * Math.PI * 2;
        const ct = Math.cos(t), st = Math.sin(t);
        row.push(this.V(g, M, ca * (R + r * ct), sa * (R + r * ct), r * st, ca * ct, sa * ct, st, i / segR * 6, j / segT, p));
      }
      rows.push(row);
    }
    for (let i = 0; i < segR; i++) for (let j = 0; j < segT; j++) {
      const a = rows[i][j], b = rows[i + 1][j], c = rows[i + 1][j + 1], d = rows[i][j + 1];
      g.idx.push(a, b, c, a, c, d);
    }
  }

  /** Octahedron: the cheapest thing that reads as a glowing bulb. */
  octa(g: Geo, p: Paint, cx: number, cy: number, cz: number, r: number, ry = r) {
    const M = this.local(cx, cy, cz);
    const P: V3[] = [[0, ry, 0], [r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r], [0, -ry, 0]];
    const ids = P.map((q) => {
      const l = Math.hypot(q[0], q[1], q[2]);
      return this.V(g, M, q[0], q[1], q[2], q[0] / l, q[1] / l, q[2] / l, 0, 0, p);
    });
    for (let i = 0; i < 4; i++) {
      const a = 1 + i, b = 1 + ((i + 1) % 4);
      g.idx.push(ids[0], ids[b], ids[a], ids[5], ids[a], ids[b]);
    }
  }

  /** Tetrahedron: 4 triangles, the cheapest glowing bulb. */
  tetra(g: Geo, p: Paint, cx: number, cy: number, cz: number, r: number) {
    const M = this.local(cx, cy, cz);
    const P: V3[] = [[0, r * 1.2, 0], [r, -r * 0.6, r * 0.6], [-r, -r * 0.6, r * 0.6], [0, -r * 0.6, -r * 1.1]];
    const ids = P.map((q) => {
      const l = Math.hypot(q[0], q[1], q[2]);
      return this.V(g, M, q[0], q[1], q[2], q[0] / l, q[1] / l, q[2] / l, 0, 0, p);
    });
    g.idx.push(ids[0], ids[1], ids[3], ids[0], ids[3], ids[2], ids[0], ids[2], ids[1], ids[1], ids[2], ids[3]);
  }

  /** Shadow-proxy box by base centre (10 triangles, no bottom). */
  shBox(cx: number, y0: number, cz: number, w: number, h: number, d: number, rot?: V3) {
    const g = this.shadow;
    const M = this.local(cx, y0, cz, rot);
    const x = w / 2, z = d / 2;
    const c: V3[] = [[-x, 0, z], [x, 0, z], [x, 0, -z], [-x, 0, -z], [-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z]];
    const ids = c.map((q) => this.V(g, M, q[0], q[1], q[2], 0, 1, 0, 0, 0, SH));
    const f = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]];
    for (const q of f) g.idx.push(ids[q[0]], ids[q[1]], ids[q[2]], ids[q[0]], ids[q[2]], ids[q[3]]);
  }

  /** Shadow-proxy polygon (the proxy material casts from both sides, so winding is free). */
  shPoly(pts: V3[]) {
    const g = this.shadow;
    const M = this.local(0, 0, 0);
    const ids = pts.map((q) => this.V(g, M, q[0], q[1], q[2], 0, 1, 0, 0, 0, SH));
    for (let i = 1; i < ids.length - 1; i++) g.idx.push(ids[0], ids[i], ids[i + 1]);
  }

  /** Thin box running from A to B (rails, wires, antenna arms). */
  beam(g: Geo, p: Paint, a: V3, b: V3, t: number, t2 = t) {
    _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = _v.length();
    const yaw = Math.atan2(_v.x, _v.z);
    const pitch = -Math.asin(_v.y / (len || 1));
    this.rbox(g, p, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, t, t2, len, 0, [pitch, yaw, 0]);
  }
}
