/**
 * One shared tileable noise texture, generated once in code. Used by the sky (clouds), the
 * aurora, the snow ground and the star field.
 *   R: soft fbm, large features (period 4 cells)      G: fbm, medium features (period 8)
 *   B: fine fbm (period 24)                           A: white noise (per-texel random)
 */
import * as THREE from 'three';
import { createRng } from '../core/rng';

let shared: THREE.DataTexture | null = null;

function periodicFbm(n: number, basePeriod: number, octaves: number, seed: number): Float32Array {
  const rng = createRng(seed);
  const out = new Float32Array(n * n);
  let amp = 1;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    const grid = new Float32Array(period * period);
    for (let i = 0; i < grid.length; i++) grid[i] = rng();
    for (let y = 0; y < n; y++) {
      const gy = (y / n) * period;
      const y0 = Math.floor(gy);
      const fy = gy - y0;
      const sy = fy * fy * (3 - 2 * fy);
      const ya = (y0 % period) * period;
      const yb = ((y0 + 1) % period) * period;
      for (let x = 0; x < n; x++) {
        const gx = (x / n) * period;
        const x0 = Math.floor(gx);
        const fx = gx - x0;
        const sx = fx * fx * (3 - 2 * fx);
        const xa = x0 % period;
        const xb = (x0 + 1) % period;
        const a = grid[ya + xa] + (grid[ya + xb] - grid[ya + xa]) * sx;
        const b = grid[yb + xa] + (grid[yb + xb] - grid[yb + xa]) * sx;
        out[y * n + x] += (a + (b - a) * sy) * amp;
      }
    }
    amp *= 0.5;
    period *= 2;
  }
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < out.length; i++) {
    lo = Math.min(lo, out[i]);
    hi = Math.max(hi, out[i]);
  }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return out;
}

export function getNoiseTexture(): THREE.DataTexture {
  if (shared) return shared;
  const n = 256;
  const r = periodicFbm(n, 4, 5, 11);
  const g = periodicFbm(n, 8, 4, 23);
  const b = periodicFbm(n, 24, 3, 37);
  const rng = createRng(53);
  const data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    data[i * 4] = Math.round(r[i] * 255);
    data[i * 4 + 1] = Math.round(g[i] * 255);
    data[i * 4 + 2] = Math.round(b[i] * 255);
    data[i * 4 + 3] = Math.floor(rng() * 256);
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  shared = tex;
  return tex;
}

/** Soft round falloff sprite (white, alpha = glow). Shared by glow sprites and light pools. */
let glowTex: THREE.CanvasTexture | null = null;
export function getGlowTexture(): THREE.CanvasTexture {
  if (glowTex) return glowTex;
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const dx = (x + 0.5) / s - 0.5;
      const dy = (y + 0.5) / s - 0.5;
      const d = Math.min(1, Math.sqrt(dx * dx + dy * dy) * 2);
      // hot core + long soft tail, reaching exactly zero at the edge
      const v = Math.pow(1 - d, 2.2) * 0.75 + Math.exp(-d * d * 28) * 0.25;
      const i = (y * s + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(Math.min(1, v) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.NoColorSpace;
  return glowTex;
}

/**
 * Snow relief as packed normals, one tile, generated once.
 *   RG: soft wind-packed lumps (sampled over ~22 m)      BA: ripples and grain (sampled over ~3 m)
 */
let snowTex: THREE.DataTexture | null = null;
export function getSnowReliefTexture(): THREE.DataTexture {
  if (snowTex) return snowTex;
  const src = getNoiseTexture().image as unknown as { data: Uint8Array; width: number };
  const n = src.width;
  const at = (x: number, y: number, c: number) => src.data[((y & (n - 1)) * n + (x & (n - 1))) * 4 + c] / 255;
  const lump = new Float32Array(n * n);
  const fine = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const r = at(x, y, 0);
      const g = at(x + 71, y + 13, 1);
      // pillows: rounded tops, soft valleys, no creases
      const p = 4 * g * (1 - g);
      lump[y * n + x] = r * 0.8 + p * 0.24;
      // ripples the wind combs into the crust, bent and broken up by the noise so they never read as stripes
      const warp = (at(x, y, 1) - 0.5) * 9 + (r - 0.5) * 6;
      const wave = Math.sin(((x * 5 + y * 2) / n) * Math.PI * 2 + warp);
      fine[y * n + x] = (wave * 0.5 + 0.5) * 0.5 * Math.max(0, at(x + 40, y + 90, 0) * 1.8 - 0.5) + at(x, y, 2) * 0.22 + at(x, y, 3) * 0.015;
    }
  }
  const data = new Uint8Array(n * n * 4);
  const pack = (v: number) => Math.round(Math.max(0, Math.min(1, v * 0.5 + 0.5)) * 255);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const l = y * n + ((x + n - 1) & (n - 1));
      const r = y * n + ((x + 1) & (n - 1));
      const u = ((y + n - 1) & (n - 1)) * n + x;
      const d = ((y + 1) & (n - 1)) * n + x;
      data[i * 4] = pack((lump[l] - lump[r]) * 9);
      data[i * 4 + 1] = pack((lump[u] - lump[d]) * 9);
      data[i * 4 + 2] = pack((fine[l] - fine[r]) * 4.5);
      data[i * 4 + 3] = pack((fine[u] - fine[d]) * 4.5);
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  snowTex = tex;
  return tex;
}

/**
 * The face of the moon, painted once: seas, craters with bright rims, a few with rays, and the first
 * hint of a waning edge. Grey in RGB, disc coverage in A.
 */
let moonTex: THREE.DataTexture | null = null;
export function getMoonTexture(): THREE.DataTexture {
  if (moonTex) return moonTex;
  const n = 256;
  const rng = createRng(1969);
  const noise = getNoiseTexture().image as unknown as { data: Uint8Array };
  const tap = (x: number, y: number, c: number) => noise.data[((Math.floor(y) & 255) * 256 + (Math.floor(x) & 255)) * 4 + c] / 255;
  const v = new Float32Array(n * n);
  const smooth = (a: number, b: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  // the seas: a handful of overlapping blobs with ragged shores, most of them on one side
  const seas = [[-0.35, 0.35, 0.34], [-0.05, 0.42, 0.24], [0.28, 0.3, 0.22], [0.42, 0.05, 0.2], [-0.5, -0.05, 0.28], [-0.22, -0.25, 0.2], [0.55, 0.38, 0.12]];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const px = ((x + 0.5) / n) * 2 - 1;
      const py = ((y + 0.5) / n) * 2 - 1;
      const ragged = (tap(x * 0.9, y * 0.9, 0) - 0.5) * 0.3 + (tap(x * 1.7, y * 1.7, 1) - 0.5) * 0.14;
      let sea = 0;
      for (const [sx, sy, sr] of seas) sea = Math.max(sea, 1 - smooth(sr * 0.7, sr * 1.15, Math.hypot(px - sx, py + -sy) + ragged));
      v[y * n + x] = 0.9 - sea * 0.36 + (tap(x * 1.3 + 40, y * 1.3, 2) - 0.5) * 0.16;
    }
  }
  for (let i = 0; i < 150; i++) {
    const a = rng.range(0, Math.PI * 2);
    const q = Math.sqrt(rng()) * 0.95;
    const cx = Math.cos(a) * q;
    const cy = Math.sin(a) * q;
    const r = 0.012 + Math.pow(rng(), 4) * 0.1;
    const rays = i % 29 === 3 ? 1 : 0;
    const reach = r * (rays ? 6 : 1.5);
    const squash = Math.sqrt(Math.max(0.12, 1 - q * q)); // craters near the edge are seen from the side
    const x0 = Math.max(0, Math.floor(((cx - reach + 1) / 2) * n));
    const x1 = Math.min(n - 1, Math.ceil(((cx + reach + 1) / 2) * n));
    const y0 = Math.max(0, Math.floor(((cy - reach + 1) / 2) * n));
    const y1 = Math.min(n - 1, Math.ceil(((cy + reach + 1) / 2) * n));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = ((x + 0.5) / n) * 2 - 1 - cx;
        const dy = ((y + 0.5) / n) * 2 - 1 - cy;
        const along = (dx * cx + dy * cy) / Math.max(q, 1e-3);
        const across = (-dx * cy + dy * cx) / Math.max(q, 1e-3);
        const d = Math.hypot(along / squash, across) / r;
        let k = 0;
        if (d < 1) k -= 0.1 * (1 - d * d * 0.6) - (dx + dy) / r * 0.07; // bowl, one wall lit
        k += 0.16 * Math.exp(-Math.pow((d - 1.05) / 0.16, 2));
        if (rays && d > 1) k += 0.13 * Math.max(0, 1 - d / 6) * Math.pow(Math.abs(Math.sin(Math.atan2(dy, dx) * 6.5 + i)), 6);
        v[y * n + x] += k;
      }
    }
  }
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const px = ((x + 0.5) / n) * 2 - 1;
      const py = ((y + 0.5) / n) * 2 - 1;
      const rr = Math.min(1, px * px + py * py);
      const z = Math.sqrt(1 - rr);
      const light = smooth(-0.12, 0.5, px * 0.62 + py * 0.3 + z * 0.72);
      const g = Math.max(0.03, Math.min(1, v[y * n + x] * (0.62 + 0.38 * z) * light));
      const i = (y * n + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = Math.round(g * 255);
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  moonTex = tex;
  return tex;
}
