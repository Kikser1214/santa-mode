/**
 * What a body would bump into: the ground plan of a decoration between knee and head height, as a few tight circles.
 * Flat things (towels, puddles, sand) and things overhead (banners, the top of an arch) leave nothing.
 */
import type * as THREE from 'three';
import type { Circle } from './shared';

const CELL = 0.2;
const N = 44; // 8.8 m: one decoration's cell
const KNEE = 0.45;
const HEAD = 2.4;
/** A circle may leave this much of an edge uncovered; Santa's own radius hides it. */
const SLACK = 0.28;
const MOST = 14;

export interface FootPiece {
  geo: THREE.BufferGeometry;
  /** Where the piece hangs in its decoration. */
  at?: readonly [number, number, number];
}

/** Circles in the decoration's own space. Runs once per decoration, at start-up. */
export function footprint(pieces: readonly FootPiece[]): Circle[] {
  const grid = new Uint8Array(N * N); // 1 = something stands here
  for (const { geo, at } of pieces) {
    const P = geo.attributes.position.array;
    const I = geo.index!.array;
    const [ox, oy, oz] = at ?? [0, 0, 0];
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3;
      const b = I[t + 1] * 3;
      const c = I[t + 2] * 3;
      if (Math.max(P[a + 1], P[b + 1], P[c + 1]) + oy < KNEE || Math.min(P[a + 1], P[b + 1], P[c + 1]) + oy > HEAD) continue;
      const long = Math.max(
        Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]),
        Math.hypot(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]),
        Math.hypot(P[c] - P[b], P[c + 1] - P[b + 1], P[c + 2] - P[b + 2]),
      );
      const n = Math.max(1, Math.ceil(long / (CELL * 0.8)));
      for (let i = 0; i <= n; i++) {
        for (let j = 0; j <= n - i; j++) {
          const u = i / n;
          const v = j / n;
          const w = 1 - u - v;
          const y = P[a + 1] * w + P[b + 1] * u + P[c + 1] * v + oy;
          if (y < KNEE || y > HEAD) continue;
          const gx = Math.floor((P[a] * w + P[b] * u + P[c] * v + ox) / CELL + N / 2);
          const gz = Math.floor((P[a + 2] * w + P[b + 2] * u + P[c + 2] * v + oz) / CELL + N / 2);
          if (gx > 0 && gz > 0 && gx < N - 1 && gz < N - 1) grid[gz * N + gx] = 1;
        }
      }
    }
  }
  // what the outside cannot reach is inside something
  const out = new Uint8Array(N * N);
  const todo = [0];
  out[0] = 1;
  while (todo.length) {
    const k = todo.pop()!;
    const x = k % N;
    const z = (k - x) / N;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const q = (z + dz) * N + x + dx;
      if (x + dx < 0 || z + dz < 0 || x + dx >= N || z + dz >= N || out[q] || grid[q]) continue;
      out[q] = 1;
      todo.push(q);
    }
  }
  // how far every solid cell is from open ground
  const solid: { x: number; z: number; r: number; left: boolean }[] = [];
  for (let k = 0; k < N * N; k++) {
    if (out[k]) continue;
    const x = k % N;
    const z = (k - x) / N;
    let r = Infinity;
    for (let o = 0; o < N * N; o++) if (out[o]) r = Math.min(r, Math.hypot((o % N) - x, Math.floor(o / N) - z));
    solid.push({ x: (x + 0.5 - N / 2) * CELL, z: (z + 0.5 - N / 2) * CELL, r: (r - 0.5) * CELL, left: true });
  }
  // the deepest cell not yet covered gets the next circle
  const circles: Circle[] = [];
  while (circles.length < MOST) {
    let best: (typeof solid)[number] | null = null;
    for (const s of solid) if (s.left && (!best || s.r > best.r)) best = s;
    if (!best) break;
    const r = Math.max(0.15, best.r);
    circles.push({ x: best.x, z: best.z, r });
    for (const s of solid) if (Math.hypot(s.x - best.x, s.z - best.z) <= r + SLACK) s.left = false;
  }
  return circles;
}
