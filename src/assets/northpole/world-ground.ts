/**
 * The ground of the town: two painted maps (colour and height) for the snow, and the cobbled plaza.
 * The colour map tints the snow material; the height map is its bump map, so trodden paths sit
 * lower than their banks and every rut and footprint catches the moonlight.
 *
 * Painting takes seconds, so the game loads the finished pictures: public/tex/ground_c.webp and ground_h.webp, made by
 * `node tools/bakeground.mjs`. `groundTextures` paints live (and says so) when the plan or PAINTER is not the baked one.
 */
import * as THREE from 'three';
import { bakedTexture, surface } from '../../models';
import { createSnowMaterial } from '../../render';
import baked from './world-ground.json';
import { PI, TAU, hash2, smooth } from './world';

/** Half-size of the area the painted maps cover (the playable town). Beyond it the snow is plain. */
export const TEX_HALF = 84;
const S = 2048;
/** Raise this whenever `groundMaps` paints differently, then run `node tools/bakeground.mjs`. */
const PAINTER = 2;

export interface GroundPlan {
  /** Streets as polylines [x, z][] with a width in metres. */
  streets: { pts: [number, number][]; width: number }[];
  /** Build plots: centre, yaw, and whether it is one of the four permanent places. */
  plots: { x: number; z: number; yaw: number; place: boolean }[];
  plazaR: number;
  /** The railway, as a closed polyline. */
  track: [number, number][];
  /** Extra packed patches [x, z, radius]. */
  yards: [number, number, number][];
  seed: number;
}

function lcg(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

/** A polyline resampled every `step` metres, with a slow sideways wander so no street is ruler-straight. */
function wander(pts: [number, number][], step: number, amp: number, seed: number): [number, number][] {
  const out: [number, number][] = [];
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const L = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(L / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const s = acc + L * t;
      const w = amp * (Math.sin(s * 0.21 + seed) * 0.6 + Math.sin(s * 0.53 + seed * 2.3) * 0.4);
      out.push([ax + (bx - ax) * t + (-(bz - az) / L) * w, az + (bz - az) * t + ((bx - ax) / L) * w]);
    }
    acc += L;
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function offsetLine(pts: [number, number][], d: number): [number, number][] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] - ((b[1] - a[1]) / L) * d, p[1] + ((b[0] - a[0]) / L) * d];
  });
}

/** Fingerprint of everything the pictures depend on. */
export function groundHash(plan: GroundPlan): string {
  const text = JSON.stringify([PAINTER, S, TEX_HALF, plan], (_, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v));
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** The ground pictures for this plan: the baked files if they are up to date, otherwise painted on the spot. */
export function groundTextures(plan: GroundPlan): { map: THREE.Texture; bump: THREE.Texture } {
  const hash = groundHash(plan);
  // tools/bakeground.mjs picks the real plan and the painter up here
  if (import.meta.env.DEV) Object.assign(globalThis, { __ground: { plan, hash, paint: groundMaps } });
  if (hash === baked.hash) return { map: bakedTexture('ground_c.webp', true), bump: bakedTexture('ground_h.webp', false) };
  console.warn('ground picture is out of date: node tools/bakeground.mjs');
  return groundMaps(plan);
}

export function groundMaps(plan: GroundPlan): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const k = S / (TEX_HALF * 2);
  const X = (x: number) => (x + TEX_HALF) * k;
  const mk = () => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    return cv;
  };
  const cvC = mk();
  const cvH = mk();
  const c = cvC.getContext('2d')!;
  const h = cvH.getContext('2d', { willReadFrequently: true })!;
  const r = lcg(plan.seed + 77);
  const line = (g: CanvasRenderingContext2D, pts: [number, number][], w: number, style: string, close = false) => {
    g.strokeStyle = style;
    g.lineWidth = w * k;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), X(p[1])) : g.moveTo(X(p[0]), X(p[1]))));
    if (close) g.closePath();
    g.stroke();
  };
  const blob = (g: CanvasRenderingContext2D, x: number, z: number, rad: number, inner: string, outer: string) => {
    const gr = g.createRadialGradient(X(x), X(z), 0, X(x), X(z), rad * k);
    gr.addColorStop(0, inner);
    gr.addColorStop(1, outer);
    g.fillStyle = gr;
    g.fillRect(X(x - rad), X(z - rad), rad * 2 * k, rad * 2 * k);
  };

  // ---------------------------------------------------------------- open snow
  c.fillStyle = '#f3f6fc';
  c.fillRect(0, 0, S, S);
  h.fillStyle = '#868686';
  h.fillRect(0, 0, S, S);
  for (let i = 0; i < 700; i++) {
    const x = (r() * 2 - 1) * TEX_HALF;
    const z = (r() * 2 - 1) * TEX_HALF;
    const rad = 2 + r() * 8;
    const dark = r() < 0.5;
    blob(c, x, z, rad, dark ? 'rgba(168,190,228,0.13)' : 'rgba(255,255,255,0.2)', dark ? 'rgba(168,190,228,0)' : 'rgba(255,255,255,0)');
    // drifts: soft humps and hollows
    const up = r() < 0.55;
    blob(h, x, z, rad * 0.8, up ? 'rgba(190,190,190,0.5)' : 'rgba(96,96,96,0.4)', up ? 'rgba(190,190,190,0)' : 'rgba(96,96,96,0)');
  }
  // wind: long thin ridges all lying the same way
  for (let i = 0; i < 1500; i++) {
    const x = (r() * 2 - 1) * TEX_HALF;
    const z = (r() * 2 - 1) * TEX_HALF;
    const L = 2 + r() * 7;
    const a = 0.32 + (r() - 0.5) * 0.3;
    const p: [number, number][] = [
      [x, z],
      [x + Math.cos(a) * L * 0.5, z + Math.sin(a) * L * 0.5 + (r() - 0.5) * 0.3],
      [x + Math.cos(a) * L, z + Math.sin(a) * L],
    ];
    line(h, p, 0.12 + r() * 0.3, r() < 0.5 ? 'rgba(170,170,170,0.35)' : 'rgba(104,104,104,0.3)');
    if (i % 3 === 0) line(c, p, 0.2 + r() * 0.4, 'rgba(176,196,232,0.12)');
  }

  // ---------------------------------------------------------------- yards and plots: packed, scuffed
  for (const [x, z, rad] of plan.yards) {
    blob(c, x, z, rad, 'rgba(196,210,236,0.75)', 'rgba(196,210,236,0)');
    blob(h, x, z, rad, 'rgba(104,104,104,0.6)', 'rgba(104,104,104,0)');
  }
  for (const p of plan.plots) {
    // the open places: no square, just snow that a lot of boots have been over
    if (p.place) {
      blob(c, p.x, p.z, 11, 'rgba(196,210,236,0.8)', 'rgba(196,210,236,0)');
      blob(h, p.x, p.z, 11, 'rgba(108,108,108,0.7)', 'rgba(108,108,108,0)');
    } else {
      for (const [g, fill, rim] of [
        [c, 'rgba(203,215,238,0.85)', 'rgba(255,255,255,0.5)'],
        [h, 'rgba(110,110,110,0.75)', 'rgba(168,168,168,0.7)'],
      ] as const) {
        g.save();
        g.translate(X(p.x), X(p.z));
        g.rotate(-p.yaw);
        g.filter = `blur(${0.35 * k}px)`;
        g.fillStyle = rim;
        g.beginPath();
        g.roundRect(-9.6 * k, -9.6 * k, 19.2 * k, 19.2 * k, 3 * k);
        g.fill();
        g.fillStyle = fill;
        g.beginPath();
        g.roundRect(-8.5 * k, -8.5 * k, 17 * k, 17 * k, 2.2 * k);
        g.fill();
        g.restore();
      }
    }
    for (let i = 0; i < 90; i++) {
      const x = p.x + (r() - 0.5) * 16;
      const z = p.z + (r() - 0.5) * 16;
      const rad = 0.3 + r() * 1.3;
      const dark = r() < 0.6;
      blob(c, x, z, rad, dark ? 'rgba(150,170,212,0.3)' : 'rgba(255,255,255,0.4)', dark ? 'rgba(150,170,212,0)' : 'rgba(255,255,255,0)');
      blob(h, x, z, rad, dark ? 'rgba(90,90,90,0.45)' : 'rgba(176,176,176,0.5)', dark ? 'rgba(90,90,90,0)' : 'rgba(176,176,176,0)');
    }
  }

  // ---------------------------------------------------------------- streets
  const streets = plan.streets.map((s, i) => ({ pts: wander(s.pts, 1.6, 0.28, i * 1.7 + plan.seed), width: s.width }));
  // the bank thrown up along both sides, then the trodden bed between
  h.filter = `blur(${0.5 * k}px)`;
  for (const s of streets) line(h, s.pts, s.width + 2.6, 'rgba(176,176,176,0.85)');
  h.filter = `blur(${0.28 * k}px)`;
  for (const s of streets) line(h, s.pts, s.width + 0.2, '#6c6c6c');
  h.filter = `blur(${0.15 * k}px)`;
  for (const s of streets) line(h, s.pts, s.width - 1.6, '#646464');
  h.filter = 'none';
  c.filter = `blur(${0.6 * k}px)`;
  for (const s of streets) line(c, s.pts, s.width + 2.4, 'rgba(255,255,255,0.55)');
  c.filter = `blur(${0.3 * k}px)`;
  for (const s of streets) line(c, s.pts, s.width + 0.3, '#cdd9ef');
  c.filter = `blur(${0.2 * k}px)`;
  for (const s of streets) line(c, s.pts, s.width - 1.4, '#c2d0ea');
  c.filter = 'none';
  // scuffs: the bed is not one colour
  for (const s of streets) {
    for (let i = 0; i < s.pts.length; i++) {
      for (let j = 0; j < 3; j++) {
        const [x, z] = s.pts[i];
        const ox = (r() - 0.5) * s.width * 0.8;
        const oz = (r() - 0.5) * s.width * 0.8;
        const rad = 0.3 + r() * 0.9;
        const dark = r() < 0.5;
        blob(c, x + ox, z + oz, rad, dark ? 'rgba(160,180,220,0.28)' : 'rgba(236,243,255,0.4)', dark ? 'rgba(160,180,220,0)' : 'rgba(236,243,255,0)');
        blob(h, x + ox, z + oz, rad, dark ? 'rgba(84,84,84,0.3)' : 'rgba(128,128,128,0.3)', dark ? 'rgba(84,84,84,0)' : 'rgba(128,128,128,0)');
      }
    }
  }
  // sledge ruts: two runners, here and there a second sledge that took another line
  for (const s of streets) {
    for (const [off, a] of [
      [0.62, 0.75],
      [-0.62, 0.75],
      [s.width * 0.26 + 0.45, 0.4],
      [s.width * 0.26 - 0.45, 0.4],
    ] as const) {
      const ln = offsetLine(s.pts, off);
      c.setLineDash(a < 0.5 ? [9 * k, 5 * k] : []);
      h.setLineDash(a < 0.5 ? [9 * k, 5 * k] : []);
      line(c, ln, 0.2, `rgba(132,154,200,${a * 0.75})`);
      line(h, ln, 0.22, `rgba(52,52,52,${a})`);
      line(h, offsetLine(ln, 0.2), 0.12, `rgba(170,170,170,${a * 0.6})`);
    }
    c.setLineDash([]);
    h.setLineDash([]);
  }
  // footprints, in pairs, along every street
  for (const s of streets) {
    const walkers = Math.round(s.width * 2.2);
    for (let w = 0; w < walkers; w++) {
      const lane = offsetLine(s.pts, (r() - 0.5) * (s.width - 0.6));
      const from = Math.floor(r() * lane.length * 0.6);
      const to = Math.min(lane.length - 1, from + 4 + Math.floor(r() * lane.length));
      let side = 1;
      for (let i = from; i < to; i++) {
        const [ax, az] = lane[i];
        const [bx, bz] = lane[i + 1];
        const L = Math.hypot(bx - ax, bz - az);
        const ang = Math.atan2(bz - az, bx - ax);
        for (let d = 0; d < L; d += 0.72) {
          side = -side;
          const x = ax + ((bx - ax) * d) / L + (-(bz - az) / L) * side * 0.17;
          const z = az + ((bz - az) * d) / L + ((bx - ax) / L) * side * 0.17;
          for (const [g, style] of [
            [c, 'rgba(126,148,196,0.5)'],
            [h, 'rgba(48,48,48,0.75)'],
          ] as const) {
            g.fillStyle = style;
            g.beginPath();
            g.ellipse(X(x), X(z), 0.2 * k, 0.11 * k, ang, 0, TAU);
            g.fill();
          }
        }
      }
    }
  }

  // ---------------------------------------------------------------- the railway bed: cinders under the sleepers
  if (plan.track.length) {
    c.filter = `blur(${0.25 * k}px)`;
    line(c, plan.track, 3.0, 'rgba(255,255,255,0.5)', true);
    line(c, plan.track, 2.1, 'rgba(150,160,190,0.85)', true);
    c.filter = 'none';
    h.filter = `blur(${0.3 * k}px)`;
    line(h, plan.track, 3.2, 'rgba(180,180,180,0.9)', true);
    h.filter = 'none';
    for (let i = 0; i < plan.track.length; i++) {
      const [x, z] = plan.track[i];
      for (let j = 0; j < 4; j++) blob(c, x + (r() - 0.5) * 2, z + (r() - 0.5) * 2, 0.2 + r() * 0.4, 'rgba(96,104,132,0.5)', 'rgba(96,104,132,0)');
    }
  }

  // ---------------------------------------------------------------- the plaza: a swept ring round the cobbles
  {
    const R = plan.plazaR;
    c.filter = `blur(${0.5 * k}px)`;
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.lineWidth = 2.2 * k;
    c.beginPath();
    c.arc(X(0), X(0), (R + 2.4) * k, 0, TAU);
    c.stroke();
    c.fillStyle = '#c6d3ec';
    c.beginPath();
    c.arc(X(0), X(0), (R + 1.4) * k, 0, TAU);
    c.fill();
    c.filter = 'none';
    h.filter = `blur(${0.4 * k}px)`;
    h.strokeStyle = 'rgba(184,184,184,0.9)';
    h.lineWidth = 2.0 * k;
    h.beginPath();
    h.arc(X(0), X(0), (R + 2.5) * k, 0, TAU);
    h.stroke();
    h.fillStyle = '#666666';
    h.beginPath();
    h.arc(X(0), X(0), (R + 1.5) * k, 0, TAU);
    h.fill();
    h.filter = 'none';
  }

  // grain, so the 8-bit height map never shows contour lines
  const img = h.getImageData(0, 0, S, S);
  const d = img.data;
  let a = 12345;
  for (let i = 0; i < d.length; i += 4) {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    const v = d[i] + ((a >>> 24) - 127.5) * 0.03;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  h.putImageData(img, 0, 0);

  const tex = (cv: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.flipY = false;
    t.anisotropy = 8;
    return t;
  };
  return { map: tex(cvC, true), bump: tex(cvH, false) };
}

export function buildTerrain(heightAt: (x: number, z: number) => number, maps: { map: THREE.Texture; bump: THREE.Texture }, half: number): THREE.Mesh {
  const seg = 132;
  const geo = new THREE.PlaneGeometry(half * 2, half * 2, seg, seg);
  geo.rotateX(-PI / 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, heightAt(x, z));
    uv.setXY(i, (x + TEX_HALF) / (TEX_HALF * 2), (z + TEX_HALF) / (TEX_HALF * 2));
  }
  geo.computeVertexNormals();
  const mat = createSnowMaterial({ color: 0xffffff });
  mat.map = maps.map;
  mat.bumpMap = maps.bump;
  mat.bumpScale = 2.2;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'terrain';
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * The plaza floor: cobbles in rings round the tree with an eight-point star laid in red and gold
 * stone, frost creeping in from the rim. One mesh on the shared stone surface.
 */
export function buildPlaza(R: number, seed: number): THREE.Mesh {
  const rings = 30;
  const segs = 112;
  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const stone = new THREE.Color(0x9aa7c6);
  const dark = new THREE.Color(0x6f7d9f);
  const red = new THREE.Color(0xc8424e);
  const gold = new THREE.Color(0xe9b452);
  const frost = new THREE.Color(0xf2f6fd);
  const cc = new THREE.Color();
  const star = (a: number, rad: number, n: number, ro: number, ri: number, ph: number) => {
    // inside an n-point star? (polar test against the star's edge)
    const seg = TAU / n;
    const t = ((((a + ph) % seg) + seg) % seg) / seg; // 0..1 across one point
    const u = Math.abs(t - 0.5) * 2; // 0 at the tip, 1 at the notch
    const x0 = ro;
    const x1 = ri * Math.cos(seg / 2);
    const y1 = ri * Math.sin(seg / 2);
    // edge from tip (x0, 0) to notch (x1, y1): radius at angle th = u * seg/2
    const th = (u * seg) / 2;
    const edge = (x0 * y1) / (y1 * Math.cos(th) + (x0 - x1) * Math.sin(th));
    return rad < edge;
  };
  for (let j = 0; j <= rings; j++) {
    const rad = (j / rings) * R;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * TAU;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      pos.push(x, 0.02, z);
      uv.push(x / 2.6, z / 2.6);
      // ring pattern: alternate bands a touch darker
      const band = Math.floor(rad / 2.1) % 2;
      cc.copy(stone).lerp(dark, band ? 0.32 : 0);
      if (star(a, rad, 8, R * 0.9, R * 0.3, 0)) cc.copy(red).lerp(stone, 0.18);
      if (star(a, rad, 8, R * 0.62, R * 0.24, PI / 8)) cc.copy(gold).lerp(stone, 0.12);
      if (rad > R - 0.9 && rad < R - 0.35) cc.copy(gold).lerp(stone, 0.2);
      // frost and blown snow: more toward the rim, in patches
      const n = hash2(Math.round(x * 0.9) + seed, Math.round(z * 0.9)) * 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(x * 0.45 + 1.3) * Math.cos(z * 0.38 - 0.7));
      const f = smooth(0.42, 0.95, n * 0.75 + smooth(R * 0.55, R, rad) * 0.55 - smooth(R * 0.34, R * 0.2, rad) * 0.3);
      cc.lerp(frost, f * 0.85);
      col.push(cc.r, cc.g, cc.b);
    }
  }
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < segs; i++) {
      const a = j * (segs + 1) + i;
      const b = a + segs + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, surface('glazed')!);
  mesh.name = 'plaza';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.renderOrder = 0;
  return mesh;
}
