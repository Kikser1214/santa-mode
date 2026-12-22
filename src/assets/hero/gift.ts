/**
 * Falling payloads (art/hero_gift.py -> hero_gift.glb): eight gifts, most of them still recognisable under the
 * paper, three lumps of coal and a money bag. Static, one draw call each, geometry cached per look.
 * Origin at the centre, about 0.6 m across, built to read from far away.
 */
import * as THREE from 'three';
import { parts } from '../../models';
import { uberMaterial } from './kit';

export type GiftKind = 'gift' | 'coal' | 'bag';

/** How many different gifts there are (nodes gift0.. in the file). */
export const GIFT_VARIANTS = 8;
const COALS = 3;

/** Material names in the file -> roughness, metalness, glow, fuzz of the shared hero material. */
const LOOK: Record<string, [number, number, number, number]> = {
  paper: [0.42, 0, 0.16, 0],
  ribbon: [0.4, 0, 0.45, 0],
  foil: [0.28, 1, 0.3, 0],
  cloth: [0.95, 0, 0.12, 0.5],
  rock: [0.38, 0, 0.05, 0],
  ember: [0.8, 0, 3.2, 0],
};

const cache = new Map<string, THREE.BufferGeometry>();

/** All of a node's materials fused into one geometry for uberMaterial(). */
function fuse(node: string): THREE.BufferGeometry {
  const hit = cache.get(node);
  if (hit) return hit;
  const ps = parts('hero_gift', node);
  const total = ps.reduce((n, p) => n + p.geometry.attributes.position.count, 0);
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3), rmef = new Float32Array(total * 4);
  const idx: number[] = [];
  let base = 0;
  for (const { geometry: g, material } of ps) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, base * 3);
    nor.set(g.attributes.normal.array, base * 3);
    if (g.attributes.color) col.set(g.attributes.color.array, base * 3);
    else col.fill(1, base * 3, (base + n) * 3);
    const look = LOOK[material.name] ?? LOOK.paper;
    for (let i = 0; i < n; i++) rmef.set(look, (base + i) * 4);
    const ix = g.index;
    for (let i = 0; i < (ix ? ix.count : n); i++) idx.push(base + (ix ? ix.getX(i) : i));
    base += n;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('rmef', new THREE.BufferAttribute(rmef, 4));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  cache.set(node, geo);
  return geo;
}

/** A falling payload. Origin at its centre, about 0.6 m across. `seed` picks the look. */
export function createPayload(opts: { kind?: GiftKind; seed?: number } = {}): THREE.Group {
  const kind = opts.kind ?? 'gift';
  const seed = Math.abs(Math.floor(opts.seed ?? 0));
  const variant = kind === 'gift' ? seed % GIFT_VARIANTS : kind === 'coal' ? seed % COALS : 0;
  const mesh = new THREE.Mesh(fuse(kind + variant), uberMaterial());
  mesh.castShadow = true;
  const g = new THREE.Group();
  g.name = kind;
  g.add(mesh);
  return g;
}
