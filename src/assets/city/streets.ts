/** Roads: straight strips, intersections, and a whole merged grid in three draw calls. */
import * as THREE from 'three';
import { createRng, type Rng } from '../../core/rng';
import { Builder, Geo, paint } from './builder';
import { bodyMat, intersectionMat, roadMat, ROAD_PERIOD, TILE } from './materials';

const PI = Math.PI;
const WHITE = paint(0xffffff);
const WALK = paint(0xc3cede, TILE.stucco, 0.35);
const BANK = paint(0xe6eef9);
export const STREET_WIDTH = 12;
export const SIDEWALK_WIDTH = 2.3;
const ROAD_Y = 0.05;
const WALK_H = 0.2;

class StreetBuild {
  b = new Builder();
  road = new Geo();
  inter = new Geo();
  constructor(public rng: Rng) {}

  /** Lumpy ploughed snowbank along local Z at x, between z0 and z1. `s` = which side the sidewalk is on. */
  private bank(x: number, z0: number, z1: number, s: number) {
    const b = this.b, g = b.body, r = this.rng;
    const n = Math.max(2, Math.round((z1 - z0) / 4.5));
    const M = b.m.elements;
    const P = (px: number, py: number, pz: number, nx: number, ny: number) => {
      g.pos.push(M[0] * px + M[4] * py + M[8] * pz + M[12], M[1] * px + M[5] * py + M[9] * pz + M[13], M[2] * px + M[6] * py + M[10] * pz + M[14]);
      g.nor.push(M[0] * nx + M[4] * ny, M[1] * nx + M[5] * ny, M[2] * nx + M[6] * ny);
      g.uv.push(px * 0.3, pz * 0.3);
      g.col.push(BANK.r, BANK.g, BANK.b);
      g.aux.push(0, 0);
      return g.verts - 1;
    };
    let prev: number[] | null = null;
    for (let i = 0; i <= n; i++) {
      const z = z0 + ((z1 - z0) * i) / n;
      const end = i === 0 || i === n;
      const h = end ? 0.12 : 0.34 + r() * 0.42;
      const w = 0.5 + r() * 0.3;
      const cx = x + (r() - 0.5) * 0.24;
      const row = [P(cx - s * (w + 0.25), ROAD_Y, z, -s * 0.75, 0.66), P(cx, h + 0.06, z, 0, 1), P(cx + s * (w + 0.1), WALK_H - 0.02, z, s * 0.7, 0.7)];
      if (prev) {
        for (let j = 0; j < 2; j++) {
          const a = prev[j], c = prev[j + 1], d = row[j], e = row[j + 1];
          if (s > 0) g.idx.push(a, d, e, a, e, c);
          else g.idx.push(a, e, d, a, c, e);
        }
      }
      prev = row;
    }
  }

  /** Straight piece along local Z centred at (cx, cz); `alongX` turns it 90 degrees. */
  street(cx: number, cz: number, length: number, width: number, sidewalk: number, alongX = false) {
    const b = this.b;
    const rw = width - sidewalk * 2;
    b.push(cx, 0, cz, alongX ? PI / 2 : 0);
    const v0 = this.rng.int(0, 7) / 8;
    b.flat(this.road, WHITE, 0, ROAD_Y, 0, rw, length, [0, v0, 1, v0 + length / ROAD_PERIOD]);
    for (const s of [-1, 1]) {
      b.rbox(b.body, WALK, s * (rw / 2 + sidewalk / 2), WALK_H / 2, 0, sidewalk, WALK_H, length, 0);
      this.bank(s * (rw / 2 - 0.3), -length / 2, length / 2, s);
    }
    b.pop();
  }

  /** Crossing of two roads: `width` is the street along Z, `cross` the street along X. */
  intersection(cx: number, cz: number, width: number, cross: number, sidewalk: number) {
    const b = this.b;
    const rw = width - sidewalk * 2, rc = cross - sidewalk * 2;
    b.push(cx, 0, cz);
    b.flat(this.inter, WHITE, 0, ROAD_Y, 0, rw, rc, [0, 0, 1, 1]);
    // road stubs between the corner pads
    for (const s of [-1, 1]) {
      b.flat(this.road, WHITE, 0, ROAD_Y, s * (rc / 2 + sidewalk / 2), rw, sidewalk, [0, 0, 1, sidewalk / ROAD_PERIOD]);
      b.push(s * (rw / 2 + sidewalk / 2), 0, 0, PI / 2);
      b.flat(this.road, WHITE, 0, ROAD_Y, 0, rc, sidewalk, [0, 0, 1, sidewalk / ROAD_PERIOD]);
      b.pop();
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = sx * (rw / 2 + sidewalk / 2), pz = sz * (rc / 2 + sidewalk / 2);
      b.rbox(b.body, WALK, px, WALK_H / 2, pz, sidewalk, WALK_H, sidewalk, 0);
      b.blob(b.body, BANK, px - sx * sidewalk * 0.42, 0.02, pz - sz * sidewalk * 0.42, 0.9, 0.55, 0.9, { hemi: true, seg: 5, rings: 2 });
    }
    b.pop();
  }

  finish(): THREE.Group {
    const g = new THREE.Group();
    if (!this.road.empty) {
      const m = new THREE.Mesh(this.road.toGeometry(), roadMat());
      m.name = 'road';
      m.receiveShadow = true;
      g.add(m);
    }
    if (!this.inter.empty) {
      const m = new THREE.Mesh(this.inter.toGeometry(), intersectionMat());
      m.name = 'intersections';
      m.receiveShadow = true;
      g.add(m);
    }
    if (!this.b.body.empty) {
      const m = new THREE.Mesh(this.b.body.toGeometry(), bodyMat());
      m.name = 'sidewalks';
      m.receiveShadow = true;
      g.add(m);
    }
    return g;
  }
}

/**
 * A straight road strip along local Z, centred on the origin. `width` is the whole right of way
 * (road + both sidewalks, default 12 m): tyre tracks through snow, a half-buried centre line,
 * raised sidewalks and ploughed snowbanks along the kerbs. 2 draw calls.
 */
export function createStreet(opts: { length: number; width?: number; sidewalk?: number; seed?: number }): THREE.Group {
  const s = new StreetBuild(createRng(opts.seed ?? 11));
  s.street(0, 0, opts.length, opts.width ?? STREET_WIDTH, opts.sidewalk ?? SIDEWALK_WIDTH);
  const g = s.finish();
  g.name = 'street';
  return g;
}

/** A crossing that joins streets of `width` (along Z) and `crossWidth` (along X). Crosswalks, corner pads. 3 draw calls. */
export function createIntersection(opts: { width?: number; crossWidth?: number; sidewalk?: number; seed?: number } = {}): THREE.Group {
  const s = new StreetBuild(createRng(opts.seed ?? 12));
  const w = opts.width ?? STREET_WIDTH;
  s.intersection(0, 0, w, opts.crossWidth ?? w, opts.sidewalk ?? SIDEWALK_WIDTH);
  const g = s.finish();
  g.name = 'intersection';
  return g;
}

export interface StreetGrid {
  root: THREE.Group;
  /** Buildable rectangles between the streets (centre + size), row by row. */
  lots: { x: number; z: number; w: number; d: number; col: number; row: number }[];
  /** Centre lines of the streets running along Z (their x) and along X (their z). */
  streetsX: number[];
  streetsZ: number[];
  /** Overall size, centred on the origin. */
  width: number;
  depth: number;
  streetWidth: number;
  sidewalk: number;
}

/**
 * A whole rectangular street network (streets around and between cols x rows blocks), merged
 * into 3 draw calls total. Use this instead of placing dozens of createStreet pieces.
 */
export function createStreetGrid(opts: { cols: number; rows: number; blockW: number; blockD: number; streetWidth?: number; sidewalk?: number; seed?: number }): StreetGrid {
  const sw = opts.streetWidth ?? STREET_WIDTH, side = opts.sidewalk ?? SIDEWALK_WIDTH;
  const s = new StreetBuild(createRng(opts.seed ?? 13));
  const width = opts.cols * opts.blockW + (opts.cols + 1) * sw;
  const depth = opts.rows * opts.blockD + (opts.rows + 1) * sw;
  const streetsX: number[] = [], streetsZ: number[] = [];
  for (let i = 0; i <= opts.cols; i++) streetsX.push(-width / 2 + sw / 2 + i * (opts.blockW + sw));
  for (let j = 0; j <= opts.rows; j++) streetsZ.push(-depth / 2 + sw / 2 + j * (opts.blockD + sw));
  const lots: StreetGrid['lots'] = [];
  for (let j = 0; j <= opts.rows; j++) {
    for (let i = 0; i <= opts.cols; i++) {
      s.intersection(streetsX[i], streetsZ[j], sw, sw, side);
      if (j < opts.rows) s.street(streetsX[i], streetsZ[j] + (opts.blockD + sw) / 2, opts.blockD, sw, side, false);
      if (i < opts.cols) s.street(streetsX[i] + (opts.blockW + sw) / 2, streetsZ[j], opts.blockW, sw, side, true);
      if (i < opts.cols && j < opts.rows) lots.push({ x: streetsX[i] + (opts.blockW + sw) / 2, z: streetsZ[j] + (opts.blockD + sw) / 2, w: opts.blockW, d: opts.blockD, col: i, row: j });
    }
  }
  const root = s.finish();
  root.name = 'street-grid';
  return { root, lots, streetsX, streetsZ, width, depth, streetWidth: sw, sidewalk: side };
}
