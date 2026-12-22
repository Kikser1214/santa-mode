/**
 * Shared materials and canvas textures for the whole city. Everything here is created once
 * (lazily, on first use) and reused by every building, prop and street, so 150 buildings cost a
 * handful of GPU programs and textures.
 */
import * as THREE from 'three';
import { createRng } from '../../core/rng';
import type { Paint } from './builder';

/** One clock for every twinkling bulb, blinking beacon and flickering monitor in the city. */
export const cityTime = { value: 0 };

/** Call once per frame with elapsed seconds. Drives all city light animation. */
export function updateCity(t: number): void {
  cityTime.value = t;
}

function mk(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function tex(c: HTMLCanvasElement, o: { repeat?: boolean; srgb?: boolean; aniso?: number } = {}): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = o.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = o.aniso ?? 4;
  t.needsUpdate = true;
  return t;
}

const grey = (v: number, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;

/* ------------------------------------------------------------------ body atlas */

export const TILE = { plain: 0, brick: 1, siding: 2, shingle: 3, stone: 4, plank: 5, metal: 6, stucco: 7 } as const;

function drawBodyTile(i: number): HTMLCanvasElement {
  const T = 256;
  const [c, x] = mk(T, T);
  const r = createRng(900 + i);
  const speckle = (n: number, a: number) => {
    for (let k = 0; k < n; k++) {
      x.fillStyle = r.chance(0.5) ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`;
      x.fillRect(r() * T, r() * T, 2 + r() * 3, 2 + r() * 3);
    }
  };
  if (i === TILE.plain) {
    x.fillStyle = '#f3f3f3';
    x.fillRect(0, 0, T, T);
    speckle(500, 0.035);
  } else if (i === TILE.brick) {
    x.fillStyle = '#8f8a86';
    x.fillRect(0, 0, T, T);
    for (let row = 0; row < 4; row++) {
      for (let k = -1; k < 3; k++) {
        const bx = k * 128 + (row % 2) * 64, by = row * 64;
        const v = 205 + r() * 50;
        x.fillStyle = grey(v);
        x.fillRect(bx + 4, by + 4, 120, 56);
        x.fillStyle = 'rgba(255,255,255,0.28)';
        x.fillRect(bx + 4, by + 4, 120, 5);
        x.fillStyle = 'rgba(0,0,0,0.16)';
        x.fillRect(bx + 4, by + 52, 120, 8);
      }
    }
    speckle(300, 0.04);
  } else if (i === TILE.siding) {
    for (let k = 0; k < 4; k++) {
      const g = x.createLinearGradient(0, k * 64, 0, k * 64 + 64);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.8, '#e3e3e3');
      g.addColorStop(0.86, '#6a6a6a');
      g.addColorStop(1, '#8a8a8a');
      x.fillStyle = g;
      x.fillRect(0, k * 64, T, 64);
    }
    speckle(200, 0.03);
  } else if (i === TILE.shingle) {
    x.fillStyle = '#7c7c7c';
    x.fillRect(0, 0, T, T);
    for (let row = 0; row < 4; row++) {
      for (let k = -1; k < 5; k++) {
        const sx = k * 64 + (row % 2) * 32, sy = row * 64;
        x.fillStyle = grey(190 + r() * 60);
        x.beginPath();
        x.moveTo(sx + 3, sy);
        x.lineTo(sx + 61, sy);
        x.lineTo(sx + 61, sy + 44);
        x.quadraticCurveTo(sx + 32, sy + 66, sx + 3, sy + 44);
        x.closePath();
        x.fill();
      }
    }
  } else if (i === TILE.stone) {
    x.fillStyle = '#6f6f6f';
    x.fillRect(0, 0, T, T);
    const rowH = T / 3;
    for (let row = 0; row < 3; row++) {
      let px = -r() * 60;
      while (px < T) {
        const w = 60 + r() * 60;
        x.fillStyle = grey(185 + r() * 65);
        x.beginPath();
        x.roundRect(px + 4, row * rowH + 4, w - 8, rowH - 8, 10);
        x.fill();
        // wrap copy
        x.beginPath();
        x.roundRect(px + 4 + T, row * rowH + 4, w - 8, rowH - 8, 10);
        x.fill();
        px += w;
      }
    }
  } else if (i === TILE.plank) {
    for (let k = 0; k < 4; k++) {
      x.fillStyle = grey(222 + r() * 30);
      x.fillRect(k * 64, 0, 64, T);
      for (let s = 0; s < 7; s++) {
        x.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.06})`;
        x.fillRect(k * 64 + 6 + r() * 52, 0, 1 + r() * 2, T);
      }
      x.fillStyle = 'rgba(0,0,0,0.55)';
      x.fillRect(k * 64, 0, 4, T);
    }
  } else if (i === TILE.metal) {
    for (let k = 0; k < 8; k++) {
      const g = x.createLinearGradient(k * 32, 0, k * 32 + 32, 0);
      g.addColorStop(0, '#bdbdbd');
      g.addColorStop(0.5, '#ffffff');
      g.addColorStop(1, '#b0b0b0');
      x.fillStyle = g;
      x.fillRect(k * 32, 0, 32, T);
    }
    x.fillStyle = 'rgba(0,0,0,0.25)';
    x.fillRect(0, 126, T, 3);
  } else {
    x.fillStyle = '#ededed';
    x.fillRect(0, 0, T, T);
    for (let k = 0; k < 60; k++) {
      const cx = r() * T, cy = r() * T, rad = 14 + r() * 40;
      for (const ox of [-T, 0, T]) for (const oy of [-T, 0, T]) {
        const g = x.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, rad);
        g.addColorStop(0, r.chance(0.5) ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.08)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = g;
        x.fillRect(cx + ox - rad, cy + oy - rad, rad * 2, rad * 2);
      }
    }
    speckle(400, 0.03);
  }
  return c;
}

let _bodyAtlas: THREE.CanvasTexture | undefined;
function bodyAtlas(): THREE.CanvasTexture {
  if (_bodyAtlas) return _bodyAtlas;
  const S = 1024, T = 256, I = T * 0.96, G = T * 0.02;
  const [c, x] = mk(S, S);
  x.fillStyle = '#f0f0f0';
  x.fillRect(0, 0, S, S);
  for (let i = 0; i < 8; i++) {
    const tile = drawBodyTile(i);
    const cx = (i % 4) * T, cy = (3 - Math.floor(i / 4)) * T;
    x.save();
    x.beginPath();
    x.rect(cx, cy, T, T);
    x.clip();
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) x.drawImage(tile, cx + G + dx * I, cy + G + dy * I, I, I);
    x.restore();
  }
  _bodyAtlas = tex(c, { aniso: 8 });
  return _bodyAtlas;
}

const BODY_VERT_DECL = /* glsl */ `
attribute vec2 aux;
varying float vTile;
`;
const BODY_FRAG_MAP = /* glsl */ `
#ifdef USE_MAP
  float cTile = floor( vTile + 0.5 );
  vec2 cCell = vec2( mod( cTile, 4.0 ), floor( cTile / 4.0 ) );
  vec2 cUv = ( cCell + 0.02 + fract( vMapUv ) * 0.96 ) * 0.25;
  vec4 sampledDiffuseColor = textureGrad( map, cUv, dFdx( vMapUv ) * 0.24, dFdy( vMapUv ) * 0.24 );
  diffuseColor *= sampledDiffuseColor;
#endif
`;

function patchBody(m: THREE.MeshStandardMaterial, key: string) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + BODY_VERT_DECL)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vTile = aux.x;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTile;')
      .replace('#include <map_fragment>', BODY_FRAG_MAP);
  };
  m.customProgramCacheKey = () => key;
}

let _body: THREE.MeshStandardMaterial | undefined;
/** Every opaque, non-glowing surface in the city: walls, roofs, snow, props. Vertex-coloured, atlas-textured. */
export function bodyMat(): THREE.MeshStandardMaterial {
  if (_body) return _body;
  _body = new THREE.MeshStandardMaterial({ map: bodyAtlas(), vertexColors: true, roughness: 0.84, metalness: 0 });
  _body.name = 'city-body';
  patchBody(_body, 'city-body');
  return _body;
}

let _paint: THREE.MeshStandardMaterial | undefined;
/** Glossy car paint. Geometry is white; colour comes from InstancedMesh.instanceColor. */
export function carPaintMat(): THREE.MeshStandardMaterial {
  if (_paint) return _paint;
  _paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.2 });
  _paint.name = 'city-carpaint';
  return _paint;
}

/* ------------------------------------------------------------------ glow atlas */

const GS = 1024, GC = 128;
function cell(col: number, row: number, w = 1, h = 1): number[] {
  const pad = 2 / GS;
  return [col * GC / GS + pad, 1 - (row + h) * GC / GS + pad, (col + w) * GC / GS - pad, 1 - row * GC / GS - pad];
}
/** UV rectangles in the glow atlas. */
export const GT = {
  warm: (i: number) => cell(((i % 8) + 8) % 8, 0),
  blue: (i: number) => cell(((i % 8) + 8) % 8, 1),
  dark: (i: number) => cell(((i % 4) + 4) % 4, 2),
  ember: cell(4, 2),
  door: cell(5, 2),
  water: cell(6, 2),
  white: [7.5 * GC / GS, 1 - 2.5 * GC / GS] as [number, number],
  /** Neon words, 4:1. 0 WAGMI 1 GM 2 HODL 3 REKT 4 NGMI 5 PAWN 24/7 6 UP ONLY 7 COPE BAR */
  neon: (i: number) => cell((i % 2) * 4, 3 + (Math.floor(i / 2) % 4), 4, 1),
  /** Wide interiors, 2:1. 0 lounge 1 trading wall 2 shopfront 3 lobby */
  wide: (i: number) => cell((i % 4) * 2, 7, 2, 1),
};

const _gc = new THREE.Color();
/** Glow paint for textured quads: colour multiplies the atlas, HDR allowed. mode: 0 steady, 1 twinkle, 2 beacon, 3 monitor flicker, 4 neon buzz. */
export function glowPaint(hex: number, intensity: number, phase = 0, mode = 0): Paint {
  _gc.setHex(hex);
  return { r: _gc.r * intensity, g: _gc.g * intensity, b: _gc.b * intensity, a0: phase, a1: mode, s: 1 };
}
/** Glow paint for untextured emissive geometry (bulbs, neon tubes). */
export function bulbPaint(hex: number, intensity: number, phase = 0, mode = 0): Paint {
  const p = glowPaint(hex, intensity, phase, mode);
  p.uc = GT.white;
  return p;
}

function drawWindows(x: CanvasRenderingContext2D) {
  const r = createRng(4242);
  const S = GC;
  const frame = (ox: number, oy: number) => {
    x.strokeStyle = 'rgba(0,0,0,0.75)';
    x.lineWidth = 6;
    x.strokeRect(ox + 1, oy + 1, S - 2, S - 2);
  };
  const cross = (ox: number, oy: number, v = true, h = true, col = 'rgba(30,14,4,0.92)') => {
    x.fillStyle = col;
    if (v) x.fillRect(ox + S / 2 - 3, oy, 6, S);
    if (h) x.fillRect(ox, oy + S * 0.42 - 3, S, 6);
  };
  const candles = (ox: number, oy: number, w: number, h: number, trend: number) => {
    const n = Math.max(4, Math.floor(w / 7));
    let p = trend > 0 ? h * 0.75 : h * 0.25;
    for (let k = 0; k < n; k++) {
      const up = r() < 0.5 + trend * 0.3;
      const len = 4 + r() * h * 0.22;
      p += up ? -len * 0.7 : len * 0.7;
      p = Math.max(h * 0.12, Math.min(h * 0.88, p));
      x.fillStyle = up ? '#4dffa0' : '#ff5a6a';
      x.fillRect(ox + 2 + k * (w / n), oy + p - len / 2, Math.max(2, w / n - 2), len);
    }
  };
  // row 0: warm
  for (let i = 0; i < 8; i++) {
    const ox = i * S, oy = 0;
    x.save();
    x.beginPath();
    x.rect(ox, oy, S, S);
    x.clip();
    const tops = ['#ffa63a', '#ff9a3a', '#ffb24a', '#ffa040', '#ffb650', '#ffe2b0', '#3a1a04', '#ff8a4a'];
    const bots = ['#ffe09a', '#ffd080', '#ffe6a8', '#ffd890', '#ffd27a', '#fff4d8', '#7a3a0a', '#ffc070'];
    const g = x.createLinearGradient(0, oy, 0, oy + S);
    g.addColorStop(0, tops[i]);
    g.addColorStop(1, bots[i]);
    x.fillStyle = g;
    x.fillRect(ox, oy, S, S);
    const hot = x.createRadialGradient(ox + S * 0.5, oy + S * 0.7, 4, ox + S * 0.5, oy + S * 0.7, S * 0.6);
    hot.addColorStop(0, 'rgba(255,250,225,0.75)');
    hot.addColorStop(1, 'rgba(255,240,200,0)');
    x.fillStyle = hot;
    x.fillRect(ox, oy, S, S);
    if (i === 1) {
      x.fillStyle = 'rgba(120,30,20,0.75)';
      x.beginPath();
      x.moveTo(ox, oy);
      x.lineTo(ox + 46, oy);
      x.quadraticCurveTo(ox + 40, oy + 70, ox + 8, oy + S);
      x.lineTo(ox, oy + S);
      x.fill();
      x.beginPath();
      x.moveTo(ox + S, oy);
      x.lineTo(ox + S - 46, oy);
      x.quadraticCurveTo(ox + S - 40, oy + 70, ox + S - 8, oy + S);
      x.lineTo(ox + S, oy + S);
      x.fill();
      cross(ox, oy, true, false);
    } else if (i === 2) {
      x.fillStyle = 'rgba(10,40,22,0.92)';
      for (let k = 0; k < 4; k++) {
        const w = 14 + k * 9, ty = oy + 22 + k * 22;
        x.beginPath();
        x.moveTo(ox + 84, ty - 14);
        x.lineTo(ox + 84 + w, ty + 16);
        x.lineTo(ox + 84 - w, ty + 16);
        x.fill();
      }
      const dots = ['#ff3355', '#3df2ff', '#ffe066', '#ff3d81', '#7dff5a'];
      for (let k = 0; k < 14; k++) {
        x.fillStyle = dots[k % dots.length];
        const ty = 30 + r() * 80;
        x.fillRect(ox + 84 + (r() - 0.5) * (ty - 10) * 0.7, oy + ty, 5, 5);
      }
      cross(ox, oy);
    } else if (i === 3) {
      x.fillStyle = 'rgba(25,12,6,0.9)';
      x.beginPath();
      x.arc(ox + 50, oy + 58, 15, 0, 7);
      x.fill();
      x.beginPath();
      x.roundRect(ox + 24, oy + 74, 52, 60, 18);
      x.fill();
      cross(ox, oy);
    } else if (i === 4) {
      x.fillStyle = 'rgba(60,25,5,0.42)';
      for (let k = 0; k < 11; k++) x.fillRect(ox, oy + 6 + k * 11, S, 4);
    } else if (i === 5) {
      x.fillStyle = 'rgba(20,50,25,0.85)';
      for (let k = 0; k < 5; k++) {
        x.beginPath();
        x.ellipse(ox + 30 + k * 4, oy + 96 - k * 6, 5, 16, (k - 2) * 0.5, 0, 7);
        x.fill();
      }
      x.fillRect(ox + 24, oy + 104, 22, 24);
      cross(ox, oy);
    } else if (i === 6) {
      const l = x.createRadialGradient(ox + 34, oy + 84, 2, ox + 34, oy + 84, 70);
      l.addColorStop(0, 'rgba(255,220,150,1)');
      l.addColorStop(0.3, 'rgba(255,170,70,0.8)');
      l.addColorStop(1, 'rgba(255,140,40,0)');
      x.fillStyle = l;
      x.fillRect(ox, oy, S, S);
      cross(ox, oy);
    } else if (i === 7) {
      x.fillStyle = 'rgba(255,255,240,0.95)';
      x.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2 - Math.PI / 2, rad = k % 2 ? 9 : 22;
        x.lineTo(ox + 64 + Math.cos(a) * rad, oy + 40 + Math.sin(a) * rad);
      }
      x.fill();
      cross(ox, oy, true, false);
    } else cross(ox, oy);
    frame(ox, oy);
    x.restore();
  }
  // row 1: monitor blue
  for (let i = 0; i < 8; i++) {
    const ox = i * S, oy = S;
    x.save();
    x.beginPath();
    x.rect(ox, oy, S, S);
    x.clip();
    x.fillStyle = '#050c1c';
    x.fillRect(ox, oy, S, S);
    const amb = (cx: number, cy: number, rad: number, col: string) => {
      const g = x.createRadialGradient(ox + cx, oy + cy, 2, ox + cx, oy + cy, rad);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g;
      x.fillRect(ox, oy, S, S);
    };
    const screen = (sx: number, sy: number, w: number, h: number, trend: number, tint = '#123a6a') => {
      x.fillStyle = tint;
      x.fillRect(ox + sx, oy + sy, w, h);
      candles(ox + sx + 2, oy + sy + 2, w - 4, h - 4, trend);
      x.strokeStyle = 'rgba(160,220,255,0.9)';
      x.lineWidth = 2;
      x.strokeRect(ox + sx, oy + sy, w, h);
    };
    if (i === 0) { amb(64, 70, 90, 'rgba(70,160,255,0.85)'); screen(28, 44, 72, 46, 1); }
    else if (i === 1) {
      amb(64, 70, 90, 'rgba(90,120,255,0.8)');
      screen(34, 36, 66, 44, -1, '#2a1030');
      x.fillStyle = 'rgba(2,4,10,0.95)';
      x.beginPath();
      x.arc(ox + 50, oy + 86, 13, 0, 7);
      x.fill();
      x.beginPath();
      x.roundRect(ox + 26, oy + 96, 50, 40, 14);
      x.fill();
      x.fillRect(ox + 30, oy + 78, 8, 26);
      x.fillRect(ox + 62, oy + 78, 8, 26);
    } else if (i === 2) { amb(64, 66, 100, 'rgba(60,170,255,0.9)'); screen(8, 46, 36, 34, 1); screen(46, 40, 36, 40, -1); screen(84, 46, 36, 34, 1); }
    else if (i === 3) {
      amb(64, 64, 120, 'rgba(80,190,255,1)');
      x.fillStyle = 'rgba(2,6,16,0.6)';
      for (let k = 0; k < 11; k++) x.fillRect(ox, oy + 6 + k * 11, S, 5);
    } else if (i === 4) { amb(64, 64, 100, 'rgba(50,230,140,0.7)'); screen(34, 22, 60, 36, 1, '#0a3020'); screen(34, 62, 60, 36, 1, '#0a3020'); }
    else if (i === 5) { amb(40, 40, 90, 'rgba(255,60,160,0.75)'); amb(96, 90, 70, 'rgba(60,240,255,0.7)'); screen(50, 54, 56, 38, 1, '#2a0a3a'); }
    else if (i === 6) {
      amb(64, 60, 95, 'rgba(70,200,255,0.9)');
      screen(30, 30, 70, 44, 1);
      x.fillStyle = 'rgba(2,4,10,0.95)';
      x.beginPath();
      x.arc(ox + 64, oy + 92, 12, 0, 7);
      x.fill();
      x.fillRect(ox + 48, oy + 104, 32, 30);
      x.save();
      x.translate(ox + 50, oy + 106);
      x.rotate(-0.7);
      x.fillRect(-4, -34, 8, 36);
      x.restore();
      x.save();
      x.translate(ox + 78, oy + 106);
      x.rotate(0.7);
      x.fillRect(-4, -34, 8, 36);
      x.restore();
    } else { amb(80, 86, 60, 'rgba(90,170,255,0.75)'); screen(62, 74, 40, 26, -1); }
    cross(ox, oy, true, i % 2 === 0, 'rgba(2,5,12,0.95)');
    frame(ox, oy);
    x.restore();
  }
  // row 2: dark glass
  for (let i = 0; i < 4; i++) {
    const ox = i * S, oy = S * 2;
    x.save();
    x.beginPath();
    x.rect(ox, oy, S, S);
    x.clip();
    const g = x.createLinearGradient(ox, oy, ox + S, oy + S);
    g.addColorStop(0, '#0a1120');
    g.addColorStop(0.45, '#17233f');
    g.addColorStop(0.55, '#0c1428');
    g.addColorStop(1, '#070c18');
    x.fillStyle = g;
    x.fillRect(ox, oy, S, S);
    if (i === 3) {
      x.fillStyle = '#ff5030';
      x.fillRect(ox + 90, oy + 96, 5, 5);
    }
    if (i === 2) {
      const l = x.createRadialGradient(ox + 30, oy + 100, 1, ox + 30, oy + 100, 40);
      l.addColorStop(0, 'rgba(60,110,200,0.5)');
      l.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = l;
      x.fillRect(ox, oy, S, S);
    }
    cross(ox, oy, true, i < 2, 'rgba(2,4,9,0.95)');
    frame(ox, oy);
    x.restore();
  }
  // ember
  {
    const ox = 4 * S, oy = 2 * S;
    x.fillStyle = '#000';
    x.fillRect(ox, oy, S, S);
    const g = x.createRadialGradient(ox + 64, oy + 64, 2, ox + 64, oy + 64, 58);
    g.addColorStop(0, '#ffd27a');
    g.addColorStop(0.35, '#ff7a1a');
    g.addColorStop(1, 'rgba(120,20,0,0)');
    x.fillStyle = g;
    x.fillRect(ox, oy, S, S);
  }
  // door glass
  {
    const ox = 5 * S, oy = 2 * S;
    x.fillStyle = '#1a0d05';
    x.fillRect(ox, oy, S, S);
    for (let a = 0; a < 2; a++) for (let b = 0; b < 3; b++) {
      const g = x.createLinearGradient(0, oy + b * 42, 0, oy + b * 42 + 40);
      g.addColorStop(0, '#ffb24a');
      g.addColorStop(1, '#ffe2a0');
      x.fillStyle = g;
      x.fillRect(ox + 8 + a * 58, oy + 6 + b * 40, 52, 34);
    }
  }
  // water
  {
    const ox = 6 * S, oy = 2 * S;
    const g = x.createRadialGradient(ox + 64, oy + 64, 4, ox + 64, oy + 64, 80);
    g.addColorStop(0, '#b8fbff');
    g.addColorStop(0.5, '#3de0f2');
    g.addColorStop(1, '#0b7f9c');
    x.fillStyle = g;
    x.fillRect(ox, oy, S, S);
    x.strokeStyle = 'rgba(255,255,255,0.5)';
    x.lineWidth = 3;
    for (let k = 0; k < 6; k++) {
      x.beginPath();
      x.arc(ox + 20 + r() * 88, oy + 20 + r() * 88, 8 + r() * 14, r() * 6, r() * 6 + 2.4);
      x.stroke();
    }
  }
  // white
  x.fillStyle = '#fff';
  x.fillRect(7 * S, 2 * S, S, S);
}

function drawNeon(x: CanvasRenderingContext2D) {
  const signs: [string, string][] = [
    ['WAGMI', '#ff3d81'], ['GM', '#3df2ff'], ['HODL', '#35e07a'], ['REKT', '#ff4d5a'],
    ['NGMI', '#ff3d81'], ['PAWN 24/7', '#f2b441'], ['UP ONLY', '#35e07a'], ['COPE BAR', '#3df2ff'],
  ];
  signs.forEach(([txt, col], i) => {
    const ox = (i % 2) * 512, oy = (3 + Math.floor(i / 2)) * GC;
    x.save();
    x.beginPath();
    x.rect(ox, oy, 512, GC);
    x.clip();
    x.fillStyle = '#000';
    x.fillRect(ox, oy, 512, GC);
    let size = 96;
    x.font = `900 ${size}px "Arial Black", Impact, "Segoe UI", sans-serif`;
    const w = x.measureText(txt).width;
    if (w > 470) size = (size * 470) / w;
    x.font = `900 ${size}px "Arial Black", Impact, "Segoe UI", sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.shadowColor = col;
    x.shadowBlur = 22;
    x.strokeStyle = col;
    x.lineWidth = 9;
    x.strokeText(txt, ox + 256, oy + 68);
    x.strokeText(txt, ox + 256, oy + 68);
    x.shadowBlur = 0;
    x.strokeStyle = 'rgba(255,255,255,0.92)';
    x.lineWidth = 3;
    x.strokeText(txt, ox + 256, oy + 68);
    x.restore();
  });
}

function drawWide(x: CanvasRenderingContext2D) {
  const r = createRng(77);
  const oy = 7 * GC;
  const W = 256, H = GC;
  for (let i = 0; i < 4; i++) {
    const ox = i * W;
    x.save();
    x.beginPath();
    x.rect(ox, oy, W, H);
    x.clip();
    if (i === 0 || i === 3) {
      const g = x.createLinearGradient(0, oy, 0, oy + H);
      g.addColorStop(0, i === 0 ? '#ff9c3c' : '#ffd9a0');
      g.addColorStop(1, i === 0 ? '#ffe3a6' : '#fff3d6');
      x.fillStyle = g;
      x.fillRect(ox, oy, W, H);
      x.fillStyle = 'rgba(30,14,6,0.88)';
      if (i === 0) {
        x.beginPath();
        x.roundRect(ox + 20, oy + 88, 90, 40, 10);
        x.fill();
        for (const px of [150, 178, 214]) {
          x.beginPath();
          x.arc(ox + px, oy + 62, 9, 0, 7);
          x.fill();
          x.beginPath();
          x.roundRect(ox + px - 11, oy + 72, 22, 60, 8);
          x.fill();
        }
        x.fillRect(ox + 124, oy + 40, 3, 90);
        x.beginPath();
        x.moveTo(ox + 110, oy + 40);
        x.lineTo(ox + 140, oy + 40);
        x.lineTo(ox + 133, oy + 22);
        x.lineTo(ox + 117, oy + 22);
        x.fill();
      } else {
        x.fillRect(ox + 150, oy + 86, 80, 44);
        for (let k = 0; k < 5; k++) {
          x.beginPath();
          x.ellipse(ox + 50 + k * 5, oy + 84 - k * 4, 5, 22, (k - 2) * 0.45, 0, 7);
          x.fill();
        }
        x.fillRect(ox + 42, oy + 100, 26, 30);
      }
    } else if (i === 1) {
      x.fillStyle = '#040a18';
      x.fillRect(ox, oy, W, H);
      const g = x.createRadialGradient(ox + 128, oy + 64, 4, ox + 128, oy + 64, 150);
      g.addColorStop(0, 'rgba(70,170,255,0.9)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g;
      x.fillRect(ox, oy, W, H);
      for (let a = 0; a < 5; a++) for (let b = 0; b < 2; b++) {
        const sx = ox + 10 + a * 48, sy = oy + 14 + b * 46;
        x.fillStyle = b ? '#0a2a44' : '#112a5a';
        x.fillRect(sx, sy, 42, 38);
        let p = 19;
        for (let k = 0; k < 6; k++) {
          const up = r.chance(0.5);
          const len = 4 + r() * 10;
          p = Math.max(6, Math.min(32, p + (up ? -5 : 5)));
          x.fillStyle = up ? '#4dffa0' : '#ff5a6a';
          x.fillRect(sx + 3 + k * 6.4, sy + p - len / 2, 4, len);
        }
      }
    } else {
      const g = x.createLinearGradient(0, oy, 0, oy + H);
      g.addColorStop(0, '#ffc060');
      g.addColorStop(1, '#fff0c0');
      x.fillStyle = g;
      x.fillRect(ox, oy, W, H);
      x.fillStyle = 'rgba(40,18,6,0.8)';
      for (let k = 0; k < 3; k++) x.fillRect(ox + 10, oy + 40 + k * 28, 150, 5);
      const cols = ['#c2182b', '#1e4d3a', '#3d6bd6', '#f2b441', '#ff3d81'];
      for (let k = 0; k < 16; k++) {
        x.fillStyle = cols[k % cols.length];
        x.fillRect(ox + 14 + (k % 8) * 18, oy + 22 + Math.floor(k / 8) * 28 + (k % 3) * 2, 12, 17 - (k % 3) * 2);
      }
      x.fillStyle = '#c2182b';
      x.font = '900 34px "Arial Black", Impact, sans-serif';
      x.textAlign = 'center';
      x.fillText('OPEN', ox + 208, oy + 60);
      x.font = '900 18px "Arial Black", Impact, sans-serif';
      x.fillText('(always)', ox + 208, oy + 84);
    }
    x.fillStyle = 'rgba(8,6,6,0.9)';
    for (let k = 1; k < 4; k++) x.fillRect(ox + k * 64 - 2, oy, 4, H);
    x.strokeStyle = 'rgba(0,0,0,0.8)';
    x.lineWidth = 5;
    x.strokeRect(ox + 1, oy + 1, W - 2, H - 2);
    x.restore();
  }
}

let _glowAtlas: THREE.CanvasTexture | undefined;
function glowAtlas(): THREE.CanvasTexture {
  if (_glowAtlas) return _glowAtlas;
  const [c, x] = mk(GS, GS);
  x.fillStyle = '#000';
  x.fillRect(0, 0, GS, GS);
  drawWindows(x);
  drawNeon(x);
  drawWide(x);
  _glowAtlas = tex(c, { aniso: 4 });
  return _glowAtlas;
}

let _glow: THREE.MeshStandardMaterial | undefined;
/** Everything that emits: windows, bulbs, neon, beacons. Dark glossy glass where the atlas is black. */
export function glowMat(): THREE.MeshStandardMaterial {
  if (_glow) return _glow;
  const m = new THREE.MeshStandardMaterial({
    color: 0x0a0e18,
    roughness: 0.28,
    metalness: 0.1,
    emissive: 0xffffff,
    emissiveMap: glowAtlas(),
    emissiveIntensity: 1,
  });
  m.name = 'city-glow';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCityTime = cityTime;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
attribute vec3 color;
attribute vec2 aux;
uniform float uCityTime;
varying vec3 vGlow;`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
  float cTw = 1.0;
  if ( aux.y > 0.5 && aux.y < 1.5 ) {
    cTw = 0.22 + 0.78 * smoothstep( -0.4, 0.4, sin( uCityTime * 2.2 + aux.x ) );
  } else if ( aux.y > 1.5 && aux.y < 2.5 ) {
    cTw = 0.06 + 0.94 * smoothstep( 0.55, 0.8, sin( uCityTime * 2.4 + aux.x ) );
  } else if ( aux.y > 2.5 && aux.y < 3.5 ) {
    cTw = 0.84 + 0.16 * sin( uCityTime * 6.3 + aux.x ) * sin( uCityTime * 2.1 + aux.x * 1.7 );
  } else if ( aux.y > 3.5 ) {
    cTw = 0.9 + 0.1 * sin( uCityTime * 13.0 + aux.x ) * step( 0.2, sin( uCityTime * 0.9 + aux.x * 3.1 ) );
  }
  vGlow = color * cTw;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vGlow;');
  };
  m.customProgramCacheKey = () => 'city-glow';
  _glow = m;
  return m;
}

/* ------------------------------------------------------------------ spill (fake light pools) */

const FOG_ADDITIVE = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  gl_FragColor.rgb *= ( 1.0 - fogFactor );
#endif
`;

let _spill: THREE.MeshBasicMaterial | undefined;
/** Additive soft light pools on snow and walls: the cheap stand-in for hundreds of real lights. */
export function spillMat(): THREE.MeshBasicMaterial {
  if (_spill) return _spill;
  const [c, x] = mk(128, 128);
  x.fillStyle = '#000';
  x.fillRect(0, 0, 128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.62)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.2)');
  g.addColorStop(0.85, 'rgba(255,255,255,0.03)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const m = new THREE.MeshBasicMaterial({
    map: tex(c),
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  });
  m.name = 'city-spill';
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', FOG_ADDITIVE);
  };
  m.customProgramCacheKey = () => 'city-spill';
  _spill = m;
  return m;
}

let _shadow: THREE.MeshBasicMaterial | undefined;
/**
 * Shadow proxies: a few boxes per building that cast shadows in place of the detailed meshes.
 * Draws nothing in the colour pass (no colour or depth write), so it only costs the shadow pass.
 */
export function shadowProxyMat(): THREE.MeshBasicMaterial {
  if (_shadow) return _shadow;
  _shadow = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false });
  _shadow.shadowSide = THREE.DoubleSide;
  _shadow.name = 'city-shadow-proxy';
  return _shadow;
}

/* ------------------------------------------------------------------ billboard ads */

export const AD_COUNT = 8;

function fit(x: CanvasRenderingContext2D, txt: string, maxW: number, size: number, font: string): number {
  x.font = font.replace('%', String(size));
  const w = x.measureText(txt).width;
  if (w > maxW) size = (size * maxW) / w;
  x.font = font.replace('%', String(size));
  return size;
}

function drawAd(x: CanvasRenderingContext2D, i: number, ox: number, oy: number) {
  const W = 1024, H = 512;
  const r = createRng(300 + i);
  const IMPACT = '900 %px Impact, "Arial Black", "Segoe UI", sans-serif';
  const SANS = '700 %px "Segoe UI", Arial, sans-serif';
  const SERIF = 'italic 700 %px Georgia, "Times New Roman", serif';
  x.save();
  x.translate(ox, oy);
  x.beginPath();
  x.rect(0, 0, W, H);
  x.clip();
  const bg = (a: string, b: string, ang = 0) => {
    const g = ang ? x.createLinearGradient(0, 0, W, H) : x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
  };
  const text = (t: string, cx: number, cy: number, maxW: number, size: number, font: string, col: string, stroke?: string) => {
    fit(x, t, maxW, size, font);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    if (stroke) {
      x.lineJoin = 'round';
      x.lineWidth = 14;
      x.strokeStyle = stroke;
      x.strokeText(t, cx, cy);
    }
    x.fillStyle = col;
    x.fillText(t, cx, cy);
  };
  if (i === 0) {
    bg('#0b3b4a', '#06141f', 1);
    x.strokeStyle = '#3df2ff';
    x.lineWidth = 10;
    x.lineJoin = 'round';
    x.beginPath();
    for (let k = 0; k <= 40; k++) x.lineTo(40 + k * 23.6, 400 + Math.sin(k * 1.7) * 12 + (r() - 0.5) * 16);
    x.stroke();
    text('$COPE', 512, 170, 900, 250, IMPACT, '#ffffff', '#0a6a7a');
    text('NUMBER GO SIDEWAYS', 512, 318, 860, 76, IMPACT, '#3df2ff');
    text('stability you can feel (nothing)', 512, 462, 800, 34, SANS, 'rgba(255,255,255,0.75)');
  } else if (i === 1) {
    bg('#ff3d81', '#5a1260', 1);
    let p = 90;
    for (let k = 0; k < 22; k++) {
      const len = 30 + r() * 70;
      const up = r() < 0.22;
      p += up ? -len * 0.4 : len * 0.55;
      x.fillStyle = up ? 'rgba(53,224,122,0.55)' : 'rgba(20,0,20,0.4)';
      x.fillRect(30 + k * 45, Math.min(470, p), 28, len);
    }
    text('BUY THE DIP.', 512, 200, 940, 230, IMPACT, '#ffffff', '#2a0530');
    text('— signed, the dip', 600, 385, 720, 92, SERIF, '#ffe9a8');
  } else if (i === 2) {
    bg('#f3e6c8', '#e6d3a8');
    x.fillStyle = '#c2182b';
    x.fillRect(0, 0, W, 56);
    x.fillRect(0, H - 56, W, 56);
    x.save();
    x.translate(150, 256);
    x.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 - Math.PI / 2, rad = k % 2 ? 44 : 108;
      x.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    x.fill();
    x.restore();
    text('ELF LABOR', 630, 180, 700, 170, IMPACT, '#c2182b');
    text('IS LABOR', 630, 330, 700, 170, IMPACT, '#1e4d3a');
    text('WORKSHOP LOCAL 1225  ·  NORTH POLE', 512, 28, 900, 30, IMPACT, '#f3e6c8');
    text('PAID IN CANDY CANES IS NOT PAID', 512, H - 28, 900, 30, IMPACT, '#f3e6c8');
  } else if (i === 3) {
    bg('#17130a', '#000000');
    x.strokeStyle = '#f2b441';
    x.lineWidth = 8;
    x.strokeRect(24, 24, W - 48, H - 48);
    text('$RUGG', 512, 180, 880, 260, IMPACT, '#f2b441');
    text('trust me bro™', 512, 335, 760, 100, SERIF, '#ffffff');
    text('LIQUIDITY LOCKED*        *in my heart', 512, 440, 880, 36, SANS, 'rgba(242,180,65,0.8)');
  } else if (i === 4) {
    bg('#0b1430', '#1a2550');
    x.fillStyle = '#ffe9a8';
    x.beginPath();
    x.arc(850, 130, 80, 0, 7);
    x.fill();
    x.fillStyle = '#12204a';
    x.beginPath();
    x.arc(884, 108, 72, 0, 7);
    x.fill();
    text('DEV IS ASLEEP', 470, 190, 780, 190, IMPACT, '#ffffff', '#050a1c');
    text('POST CHARTS', 512, 365, 900, 150, IMPACT, '#35e07a');
    text('z z z', 870, 280, 200, 70, SERIF, '#ffe9a8');
  } else if (i === 5) {
    bg('#c2182b', '#6a0c18', 1);
    for (const ex of [330, 694]) {
      x.fillStyle = '#fff';
      x.beginPath();
      x.ellipse(ex, 150, 130, 82, 0, 0, 7);
      x.fill();
      x.fillStyle = '#10182c';
      x.beginPath();
      x.arc(ex + 20, 168, 52, 0, 7);
      x.fill();
      x.fillStyle = '#fff';
      x.beginPath();
      x.arc(ex + 2, 150, 15, 0, 7);
      x.fill();
    }
    text('SANTA SEES YOUR WALLET', 512, 330, 960, 130, IMPACT, '#ffffff', '#3a0510');
    text("he's checking it twice", 512, 440, 760, 66, SERIF, '#ffe9a8');
  } else if (i === 6) {
    bg('#f2c41a', '#e0a80c');
    x.fillStyle = '#141414';
    for (let k = -2; k < 26; k++) {
      x.beginPath();
      x.moveTo(k * 48, 0);
      x.lineTo(k * 48 + 24, 0);
      x.lineTo(k * 48 + 60, 46);
      x.lineTo(k * 48 + 36, 46);
      x.fill();
      x.beginPath();
      x.moveTo(k * 48, H - 46);
      x.lineTo(k * 48 + 24, H - 46);
      x.lineTo(k * 48 + 60, H);
      x.lineTo(k * 48 + 36, H);
      x.fill();
    }
    text('EXIT LIQUIDITY', 512, 170, 940, 190, IMPACT, '#141414');
    text('WANTED', 512, 318, 940, 150, IMPACT, '#c2182b');
    text('no experience necessary  ·  apply within', 512, 420, 880, 44, SANS, '#141414');
  } else {
    bg('#10224a', '#060d22', 1);
    x.fillStyle = '#f2b441';
    x.fillRect(0, 330, W, 8);
    text('RUGGED?', 512, 120, 900, 190, IMPACT, '#ffffff');
    text('1-800-GOT-RUGD', 512, 262, 940, 130, IMPACT, '#f2b441');
    text('You may be entitled to cope.', 512, 396, 860, 68, SERIF, '#ffffff');
    text('Tinsel & Partners  ·  attorneys at loss', 512, 468, 800, 30, SANS, 'rgba(255,255,255,0.7)');
  }
  x.restore();
}

let _ads: THREE.CanvasTexture | undefined;
let _adMat: THREE.MeshStandardMaterial | undefined;
/** Lit billboard faces. UVs cover one ad cell; the per-instance attribute `aAd` picks the ad. */
export function adMat(): THREE.MeshStandardMaterial {
  if (_adMat) return _adMat;
  const [c, x] = mk(2048, 2048);
  for (let i = 0; i < AD_COUNT; i++) drawAd(x, i, (i % 2) * 1024, Math.floor(i / 2) * 512);
  _ads = tex(c, { aniso: 8 });
  const m = new THREE.MeshStandardMaterial({ map: _ads, emissiveMap: _ads, emissive: 0xffffff, emissiveIntensity: 0.85, roughness: 0.7 });
  m.name = 'city-ads';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aAd;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv += aAd;\n  vEmissiveMapUv += aAd;');
  };
  m.customProgramCacheKey = () => 'city-ads';
  _adMat = m;
  return m;
}
/** UV offset for ad `i` (base UVs span the bottom-left cell: u 0..0.5, v 0..0.25). */
export function adOffset(i: number): [number, number] {
  const k = ((i % AD_COUNT) + AD_COUNT) % AD_COUNT;
  return [(k % 2) * 0.5, (3 - Math.floor(k / 2)) * 0.25];
}

/* ------------------------------------------------------------------ streets */

/** Metres of road covered by one repeat of the road texture. */
export const ROAD_PERIOD = 24;

function roughFrom(c: HTMLCanvasElement, lo: number, hi: number): HTMLCanvasElement {
  const [o, ox] = mk(c.width, c.height);
  const src = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
  const d = src.data;
  for (let i = 0; i < d.length; i += 4) {
    const l = (d[i] * 0.3 + d[i + 1] * 0.5 + d[i + 2] * 0.2) / 255;
    const v = (lo + (hi - lo) * Math.min(1, l * 1.5)) * 255;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  ox.putImageData(src, 0, 0);
  return o;
}

function track(x: CanvasRenderingContext2D, r: () => number, u: number, W: number, H: number, width: number, horizontal = false) {
  const ph = [r() * 6.28, r() * 6.28, r() * 6.28];
  const layer = (wMul: number, col: string) => {
    x.fillStyle = col;
    for (let y = 0; y < H; y += 4) {
      const t = (y / H) * Math.PI * 2;
      const wob = Math.sin(t * 2 + ph[0]) * 5 + Math.sin(t * 5 + ph[1]) * 3;
      const ww = width * wMul * (1 + 0.22 * Math.sin(t * 3 + ph[2]) + 0.12 * Math.sin(t * 9 + ph[0]));
      if (horizontal) x.fillRect(y, u * W + wob - ww / 2, 4, ww);
      else x.fillRect(u * W + wob - ww / 2, y, ww, 4);
    }
  };
  layer(2.1, 'rgba(96,108,128,0.55)');
  layer(1.45, 'rgba(58,66,82,0.75)');
  layer(1.0, '#161a23');
}

let _road: THREE.MeshStandardMaterial | undefined;
/** Road surface: tyre tracks through packed snow, a half-buried centre line. u across, v along (repeats). */
export function roadMat(): THREE.MeshStandardMaterial {
  if (_road) return _road;
  const W = 512, H = 1024;
  const [c, x] = mk(W, H);
  const r = createRng(5150);
  const g = x.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, '#dde7f4');
  g.addColorStop(0.12, '#b4c0d3');
  g.addColorStop(0.5, '#bfcbdc');
  g.addColorStop(0.88, '#b4c0d3');
  g.addColorStop(1, '#dde7f4');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  // centre line, mostly buried
  x.fillStyle = 'rgba(214,160,30,0.75)';
  for (let k = 0; k < 4; k++) x.fillRect(W / 2 - 5, k * (H / 4) + 30, 10, H / 8);
  for (let k = 0; k < 500; k++) {
    x.fillStyle = `rgba(200,212,230,${0.3 + r() * 0.5})`;
    x.fillRect(W / 2 - 14 + r() * 28, r() * H, 3 + r() * 9, 3 + r() * 9);
  }
  for (const u of [0.17, 0.37, 0.63, 0.83]) track(x, r, u, W, H, 30);
  // brown slush between the tracks
  for (const u of [0.27, 0.73]) {
    x.fillStyle = 'rgba(108,104,104,0.28)';
    x.fillRect(u * W - 26, 0, 52, H);
  }
  for (let k = 0; k < 2600; k++) {
    const v = r();
    x.fillStyle = v < 0.5 ? `rgba(240,246,255,${0.1 + r() * 0.25})` : `rgba(10,12,18,${0.08 + r() * 0.18})`;
    x.fillRect(r() * W, r() * H, 2 + r() * 4, 2 + r() * 4);
  }
  const map = tex(c, { repeat: true, aniso: 8 });
  const rough = tex(roughFrom(c, 0.28, 0.96), { repeat: true, srgb: false, aniso: 8 });
  _road = new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  _road.name = 'city-road';
  return _road;
}

let _inter: THREE.MeshStandardMaterial | undefined;
/** Intersection surface (one square, not tiling): crossing tracks and snowed-over crosswalks. */
export function intersectionMat(): THREE.MeshStandardMaterial {
  if (_inter) return _inter;
  const W = 512;
  const [c, x] = mk(W, W);
  const r = createRng(6160);
  x.fillStyle = '#b9c5d7';
  x.fillRect(0, 0, W, W);
  // crosswalks
  for (let side = 0; side < 4; side++) {
    x.save();
    x.translate(W / 2, W / 2);
    x.rotate((side * Math.PI) / 2);
    x.translate(-W / 2, -W / 2);
    for (let k = 0; k < 9; k++) {
      x.fillStyle = `rgba(238,240,244,${0.55 + r() * 0.3})`;
      x.fillRect(34 + k * 50, 14, 30, 58);
    }
    x.restore();
  }
  for (const u of [0.17, 0.37, 0.63, 0.83]) track(x, r, u, W, W, 30);
  for (const u of [0.17, 0.37, 0.63, 0.83]) track(x, r, u, W, W, 30, true);
  // turning arcs
  x.strokeStyle = 'rgba(40,46,60,0.5)';
  x.lineWidth = 22;
  for (const [cx, cy] of [[0, 0], [W, 0], [0, W], [W, W]]) {
    for (const rad of [0.17 * W, 0.37 * W]) {
      x.beginPath();
      x.arc(cx, cy, rad, 0, Math.PI * 2);
      x.stroke();
    }
  }
  for (let k = 0; k < 1500; k++) {
    x.fillStyle = r() < 0.5 ? `rgba(240,246,255,${0.1 + r() * 0.25})` : `rgba(10,12,18,${0.08 + r() * 0.18})`;
    x.fillRect(r() * W, r() * W, 2 + r() * 4, 2 + r() * 4);
  }
  const map = tex(c, { aniso: 8 });
  const rough = tex(roughFrom(c, 0.28, 0.96), { srgb: false, aniso: 8 });
  _inter = new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  _inter.name = 'city-intersection';
  return _inter;
}

/* ------------------------------------------------------------------ tower facades */

export type FacadeKind = 'apartment' | 'office' | 'glass';
/** Facade textures are 8 bays x 8 floors. */
export const FACADE_CELLS = 8;

const _facades = new Map<string, THREE.MeshStandardMaterial>();
/** Tower wall material: albedo + lit-window emissive pattern. Two pattern variants per kind, shared by all towers. */
export function facadeMat(kind: FacadeKind, variant: number): THREE.MeshStandardMaterial {
  const key = `${kind}${variant & 1}`;
  const hit = _facades.get(key);
  if (hit) return hit;
  const S = 512, C = 64;
  const [ca, a] = mk(S, S);
  const [ce, e] = mk(S, S);
  const r = createRng(700 + (variant & 1) * 31 + kind.length * 7);
  e.fillStyle = '#000';
  e.fillRect(0, 0, S, S);
  const warmCols = ['#ffc46b', '#ffb04a', '#ffd89a', '#ff9c4a', '#ffe6bc'];
  if (kind === 'apartment') {
    a.fillStyle = '#e6e2dc';
    a.fillRect(0, 0, S, S);
    for (let k = 0; k < 900; k++) {
      a.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.05)';
      a.fillRect(r() * S, r() * S, 3 + r() * 6, 3 + r() * 6);
    }
    for (let fy = 0; fy < 8; fy++) {
      a.fillStyle = 'rgba(0,0,0,0.22)';
      a.fillRect(0, fy * C + C - 4, S, 4);
      for (let bx = 0; bx < 8; bx++) {
        const ox = bx * C, oy = fy * C;
        a.fillStyle = '#20242e';
        a.fillRect(ox + 12, oy + 10, 40, 38);
        a.fillStyle = '#0c1220';
        a.fillRect(ox + 15, oy + 13, 34, 32);
        a.fillStyle = '#20242e';
        a.fillRect(ox + 31, oy + 13, 2, 32);
        a.fillStyle = 'rgba(255,255,255,0.75)';
        a.fillRect(ox + 9, oy + 48, 46, 4);
        if (bx % 2 === 0) {
          a.fillStyle = '#3b404c';
          a.fillRect(ox + 6, oy + 52, 52, 6);
        }
        const v = r();
        if (v < 0.27) {
          const g = e.createLinearGradient(0, oy + 13, 0, oy + 45);
          const col = r.pick(warmCols);
          g.addColorStop(0, col);
          g.addColorStop(1, '#fff0c8');
          e.fillStyle = g;
          e.globalAlpha = 0.6 + r() * 0.4;
          e.fillRect(ox + 15, oy + 13, 34, 32);
          e.globalAlpha = 1;
          if (r.chance(0.4)) {
            e.fillStyle = 'rgba(60,20,10,0.6)';
            e.fillRect(ox + 15, oy + 13, 8, 32);
            e.fillRect(ox + 41, oy + 13, 8, 32);
          }
        } else if (v < 0.42) {
          e.fillStyle = '#0c2a55';
          e.fillRect(ox + 15, oy + 13, 34, 32);
          const g = e.createRadialGradient(ox + 32, oy + 30, 1, ox + 32, oy + 30, 22);
          g.addColorStop(0, '#9fdcff');
          g.addColorStop(1, 'rgba(40,120,255,0.15)');
          e.fillStyle = g;
          e.fillRect(ox + 15, oy + 13, 34, 32);
          e.fillStyle = r.chance(0.5) ? '#4dffa0' : '#ff5a6a';
          e.fillRect(ox + 24, oy + 24, 16, 10);
        }
        e.fillStyle = '#000';
        e.fillRect(ox + 31, oy + 13, 2, 32);
      }
    }
  } else if (kind === 'office') {
    a.fillStyle = '#d9dce2';
    a.fillRect(0, 0, S, S);
    for (let fy = 0; fy < 8; fy++) {
      const oy = fy * C;
      a.fillStyle = '#0d1422';
      a.fillRect(0, oy + 12, S, 34);
      a.fillStyle = 'rgba(0,0,0,0.25)';
      a.fillRect(0, oy + 46, S, 3);
      let run = 0, col = '#dfeaff';
      for (let bx = 0; bx < 16; bx++) {
        const ox = bx * 32;
        a.fillStyle = '#2a303c';
        a.fillRect(ox, oy + 12, 3, 34);
        if (run <= 0 && r.chance(0.2)) {
          run = r.int(1, 5);
          col = r.chance(0.7) ? '#e4edff' : r.chance(0.5) ? '#ffd9a0' : '#7cc4ff';
        }
        if (run > 0) {
          run--;
          const g = e.createLinearGradient(0, oy + 12, 0, oy + 46);
          g.addColorStop(0, col);
          g.addColorStop(0.25, col);
          g.addColorStop(1, 'rgba(120,130,150,0.55)');
          e.fillStyle = g;
          e.fillRect(ox + 3, oy + 12, 29, 34);
          e.fillStyle = 'rgba(0,0,0,0.5)';
          e.fillRect(ox + 3, oy + 34, 29, 12);
        }
      }
    }
  } else {
    a.fillStyle = '#0b1522';
    a.fillRect(0, 0, S, S);
    const cols = ['#3df2ff', '#3df2ff', '#5fa8ff', '#ff3d81', '#ffc46b', '#ffc46b', '#35e07a', '#e8f0ff'];
    for (let fy = 0; fy < 8; fy++) {
      for (let bx = 0; bx < 16; bx++) {
        const ox = bx * 32, oy = fy * C;
        if (r.chance(0.3)) {
          const col = r.pick(cols);
          const g = e.createLinearGradient(0, oy + 4, 0, oy + C - 4);
          g.addColorStop(0, 'rgba(0,0,0,0.9)');
          g.addColorStop(0.3, col);
          g.addColorStop(1, 'rgba(255,255,255,0.35)');
          e.fillStyle = g;
          e.globalAlpha = 0.45 + r() * 0.55;
          e.fillRect(ox + 2, oy + 4, 28, C - 8);
          e.globalAlpha = 1;
          if (r.chance(0.5)) {
            e.fillStyle = 'rgba(0,0,0,0.75)';
            e.fillRect(ox + 10 + r() * 8, oy + 34, 7, C - 38);
          }
        }
      }
      a.fillStyle = '#243247';
      a.fillRect(0, fy * C, S, 4);
      e.fillStyle = '#000';
      e.fillRect(0, fy * C, S, 4);
    }
    for (let bx = 0; bx < 16; bx++) {
      a.fillStyle = '#1c2838';
      a.fillRect(bx * 32, 0, 2, S);
      e.fillStyle = '#000';
      e.fillRect(bx * 32, 0, 2, S);
    }
  }
  const m = new THREE.MeshStandardMaterial({
    map: tex(ca, { repeat: true, aniso: 8 }),
    emissiveMap: tex(ce, { repeat: true, aniso: 8 }),
    emissive: 0xffffff,
    emissiveIntensity: 1.7,
    vertexColors: true,
    roughness: kind === 'glass' ? 0.22 : 0.8,
    metalness: kind === 'glass' ? 0.55 : 0.0,
  });
  m.name = `city-facade-${key}`;
  _facades.set(key, m);
  return m;
}

/* ------------------------------------------------------------------ palette */

export const C = {
  snow: 0xe9f1fb,
  snowShade: 0xc6d4ea,
  night: 0x0b1430,
  red: 0xc2182b,
  gold: 0xf2b441,
  pine: 0x1e4d3a,
  warm: 0xffc46b,
  magenta: 0xff3d81,
  cyan: 0x3df2ff,
  green: 0x35e07a,
  chartRed: 0xff4d5a,
  blue: 0x6fb8ff,
  iron: 0x1b1f28,
  dark: 0x0a0c12,
} as const;
