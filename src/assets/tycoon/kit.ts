/**
 * Tycoon kit: small shared pieces for the town props. The props are built with the hero kit's
 * vertex-attribute "uber" material (one draw call per rigid piece, gold and lacquer that match
 * the sleigh), the visitors with the cast kit's puppet rig.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Animated, ShowcaseItem } from '../../core/model';
import { additiveFog, getGlowTexture } from '../../render';
import { type Paint, type V3 } from '../hero/kit';
import { mergeCasters, model } from '../../models';

export const PI = Math.PI;

/** Palette shared by the town props (sRGB hex). */
export const T = {
  snow: 0xdfe9f5,
  red: 0xc2182b,
  redDeep: 0x8f1020,
  white: 0xf4f1ea,
  gold: 0xf2b441,
  pine: 0x1e4d3a,
  warm: 0xffc46b,
  amber: 0xff9a3c,
  green: 0x35e07a,
  chartRed: 0xff4d5a,
  magenta: 0xff3d81,
  cyan: 0x3df2ff,
  wood: 0x7a5230,
  woodDark: 0x4a2f1f,
  woodLight: 0xa8763f,
  iron: 0x2a2f3c,
  steel: 0x7c8799,
  black: 0x12141b,
  cash: 0x3fae5a,
  cashDark: 0x2c7f44,
} as const;

export const SNOW: Paint = { c: T.snow, r: 0.95, f: 0.5 };
export const GOLD: Paint = { c: T.gold, r: 0.26, m: 1 };
export const GOLD_DULL: Paint = { c: 0xd89a32, r: 0.42, m: 1 };
export const CHROME: Paint = { c: 0xc9d0da, r: 0.18, m: 1 };
export const STEEL: Paint = { c: T.steel, r: 0.34, m: 0.9 };
export const IRON: Paint = { c: T.iron, r: 0.55, m: 0.6 };
export const RUBBER: Paint = { c: 0x14151a, r: 0.9 };
export const WOODP: Paint = { c: T.wood, r: 0.78 };
export const WOOD_DARK: Paint = { c: T.woodDark, r: 0.8 };
/** An emissive surface: `k` above about 1 blooms. */
export const glow = (c: number, k: number): Paint => ({ c, r: 0.6, e: k });

/**
 * A box with flat chamfered edges and corners (44 triangles): catches a highlight on every edge
 * like a moulded toy, at a fraction of a rounded box. Centred on the origin. Non-indexed, with uv.
 */
export function chamferBox(w: number, h: number, d: number, c: number): THREE.BufferGeometry {
  const hx = w / 2, hy = h / 2, hz = d / 2;
  c = Math.min(c, hx * 0.98, hy * 0.98, hz * 0.98);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), cen = new THREE.Vector3();
  const poly = (pts: V3[]) => {
    a.set(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]);
    b.set(pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]);
    n.crossVectors(a, b).normalize();
    cen.set(0, 0, 0);
    for (const p of pts) cen.add(new THREE.Vector3(p[0], p[1], p[2]));
    if (n.dot(cen) < 0) {
      pts.reverse();
      n.negate();
    }
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (let i = 1; i < pts.length - 1; i++) {
      for (const p of [pts[0], pts[i], pts[i + 1]]) {
        pos.push(p[0], p[1], p[2]);
        nor.push(n.x, n.y, n.z);
        if (ay >= ax && ay >= az) uv.push(p[0] / w + 0.5, p[2] / d + 0.5);
        else if (ax >= az) uv.push(p[2] / d + 0.5, p[1] / h + 0.5);
        else uv.push(p[0] / w + 0.5, p[1] / h + 0.5);
      }
    }
  };
  // the three vertices each corner contributes: one on each of its faces
  const X = (sx: number, sy: number, sz: number): V3 => [sx * hx, sy * (hy - c), sz * (hz - c)];
  const Y = (sx: number, sy: number, sz: number): V3 => [sx * (hx - c), sy * hy, sz * (hz - c)];
  const Z = (sx: number, sy: number, sz: number): V3 => [sx * (hx - c), sy * (hy - c), sz * hz];
  for (const s of [-1, 1]) {
    poly([X(s, -1, -1), X(s, 1, -1), X(s, 1, 1), X(s, -1, 1)]);
    poly([Y(-1, s, -1), Y(1, s, -1), Y(1, s, 1), Y(-1, s, 1)]);
    poly([Z(-1, -1, s), Z(1, -1, s), Z(1, 1, s), Z(-1, 1, s)]);
    for (const t of [-1, 1]) {
      poly([X(s, t, -1), X(s, t, 1), Y(s, t, 1), Y(s, t, -1)]); // edges along Z
      poly([X(s, -1, t), X(s, 1, t), Z(s, 1, t), Z(s, -1, t)]); // edges along Y
      poly([Y(-1, s, t), Y(1, s, t), Z(1, s, t), Z(-1, s, t)]); // edges along X
      for (const u of [-1, 1]) poly([X(s, t, u), Y(s, t, u), Z(s, t, u)]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Chamfered box sitting on y (bottom), centred on x / z, optionally turned. */
export function cbox(w: number, h: number, d: number, x: number, y: number, z: number, c = 0.03, rot?: V3): THREE.BufferGeometry {
  const g = chamferBox(w, h, d, c);
  if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])));
  g.translate(x, y + h / 2, z);
  return g;
}

/** Plain box (12 triangles) with the same arguments as `cbox`, for small or half-hidden pieces. */
export function box(w: number, h: number, d: number, x: number, y: number, z: number, _c = 0, rot?: V3): THREE.BufferGeometry {
  const g: THREE.BufferGeometry = new THREE.BoxGeometry(w, h, d);
  if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])));
  g.translate(x, y + h / 2, z);
  return g;
}

/** Merge geometries that may differ in indexing / attributes, keeping position, normal and uv. */
export function mergePlain(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = list.map((src) => {
    const g = src.index ? src.toNonIndexed() : src;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    g.clearGroups();
    return g;
  });
  const merged = mergeGeometries(out, false)!;
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

// ---------------------------------------------------------------- models

let _self: THREE.MeshStandardMaterial | null = null;
/**
 * Blender material `S_self`: painted (vertex colour) and half lit from within, so a red-lit van
 * bay, a fan of notes or a face under a hat still reads when the town is dark.
 */
export function selfLit(): THREE.MeshStandardMaterial {
  if (_self) return _self;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * 0.5;');
  };
  m.customProgramCacheKey = () => 'tycoon-self';
  m.name = 'S_self';
  return (_self = m);
}

/** Swap the placeholder materials of a freshly copied model for the shared ones. */
export function dress<T extends THREE.Object3D>(root: T): T {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && (m.material as THREE.Material).name === 'S_self') m.material = selfLit();
  });
  return root;
}

/** A copy of a prop model (or one node of it), ready for the scene. */
export function prop(name: string, node?: string): THREE.Group {
  return dress(mergeCasters(model(name, node)));
}

// ---------------------------------------------------------------- stroke letters

/** Stroke font on a 4 x 6 grid (same proportions as the North Pole neon). */
const GLYPHS: Record<string, number[][]> = {
  A: [[0, 0, 0, 4, 2, 6, 4, 4, 4, 0], [0, 2.4, 4, 2.4]],
  D: [[0, 0, 0, 6, 2.6, 6, 4, 4.6, 4, 1.4, 2.6, 0, 0, 0]],
  E: [[4, 6, 0, 6, 0, 0, 4, 0], [0, 3, 3, 3]],
  M: [[0, 0, 0, 6, 2, 2.6, 4, 6, 4, 0]],
  R: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3], [2, 3, 4, 0]],
  S: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 4, 1, 3, 3, 3, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1]],
  X: [[0, 0, 4, 6], [0, 6, 4, 0]],
  Y: [[0, 6, 2, 3, 4, 6], [2, 3, 2, 0]],
  $: [[4, 4.8, 3, 5.6, 1, 5.6, 0, 4.8, 0, 3.8, 1, 3, 3, 3, 4, 2.2, 4, 1.2, 3, 0.4, 1, 0.4, 0, 1.2], [2, 6.6, 2, -0.6]],
};

/**
 * Block letters as boxes in the local XY plane, facing +Z, centred on x = 0 with the baseline at
 * y = 0. `h` is the letter height, `th` the stroke width, `depth` how far they stand proud.
 */
export function strokeText(text: string, h: number, o: { th?: number; depth?: number; gap?: number; wide?: number } = {}): THREE.BufferGeometry[] {
  const u = h / 6;
  const lw = 4 * u * (o.wide ?? 1);
  const gap = o.gap ?? u * 1.7;
  const th = o.th ?? h * 0.16;
  const depth = o.depth ?? th * 0.6;
  const total = text.length * lw + (text.length - 1) * gap;
  const out: THREE.BufferGeometry[] = [];
  let cx = -total / 2;
  for (const ch of text.toUpperCase()) {
    for (const line of GLYPHS[ch] ?? []) {
      for (let i = 0; i + 3 < line.length; i += 2) {
        const x0 = cx + (line[i] / 4) * lw, y0 = line[i + 1] * u;
        const x1 = cx + (line[i + 2] / 4) * lw, y1 = line[i + 3] * u;
        const len = Math.hypot(x1 - x0, y1 - y0);
        if (len < 1e-5) continue;
        const g = new THREE.BoxGeometry(len + th * 0.85, th, depth);
        g.rotateZ(Math.atan2(y1 - y0, x1 - x0));
        g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
        out.push(g);
      }
    }
    cx += lw + gap;
  }
  return out;
}

// ---------------------------------------------------------------- light fakes

/** A soft additive pool of light lying on the ground (own material: fade it with `.material.opacity`). */
export function lightPool(color: number, intensity: number, rx: number, rz: number, x: number, z: number, y = 0.05): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  const geo = new THREE.PlaneGeometry(2, 2);
  geo.rotateX(-PI / 2);
  const mat = additiveFog(
    new THREE.MeshBasicMaterial({
      map: getGlowTexture(),
      color: new THREE.Color(color).multiplyScalar(intensity),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(rx, 1, rz);
  mesh.renderOrder = 5;
  mesh.name = 'light-pool';
  return mesh;
}

// ---------------------------------------------------------------- showcase helpers

/** Triangles and draw calls of a model as the game will pay for them (shadow pass not counted). */
export function modelStats(root: THREE.Object3D): { tris: number; calls: number } {
  let tris = 0, calls = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    const g = m.geometry;
    const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
    tris += n * ((m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as unknown as THREE.InstancedMesh).count : 1);
    calls++;
  });
  return { tris: Math.round(tris), calls };
}

/** Showcase only: print the model's own triangle / draw call count next to the viewer's totals. */
export function withStats(item: ShowcaseItem): ShowcaseItem {
  return {
    ...item,
    create() {
      const made = item.create();
      const root = 'root' in made ? (made as Animated<unknown>).root : (made as THREE.Object3D);
      if (typeof document !== 'undefined') {
        setTimeout(() => {
          const label = document.querySelector('.label');
          const s = modelStats(root);
          if (label) label.textContent += `   | model alone: ${s.calls} draw calls · ${s.tris} tris`;
        }, 250);
      }
      return made;
    },
  };
}
