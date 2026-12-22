/**
 * Prefabs: buildings, vehicles and people as instancing-ready parts plus their measurements.
 * The measurements come from src/assets/city/data/*.json (written by art/city_*.py with the
 * models), so they are known before the models have loaded; the parts are read on first use.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hasModel, parts, type Part } from '../../models';
import { citySurface, isLightMaterial, shadowProxyMat, windowOff } from './surfaces';

export type { Part };
export type PrefabKind = 'house' | 'tower' | 'landmark';
export type ModelKind = PrefabKind | 'vehicle' | 'person' | 'prop';

export interface MovingPart {
  /** Node name inside the prefab's file. */
  node: string;
  /** Local axis it turns around, through `pivot`. */
  axis: 'x' | 'y' | 'z';
  /** Radians per second. */
  speed: number;
  pivot: THREE.Vector3;
  parts: Part[];
}

export interface CityModel {
  name: string;
  kind: ModelKind;
  /** Houses: cottage | townhouse | mansion | trailer | penthouse. Towers and landmarks: their own name. */
  style: string;
  /** The solid building in metres, centred on the origin. Collide with this box from 0 to `peak`. */
  footprint: { w: number; d: number };
  /** Everything the model covers, garden included, around the origin (front is +z). Keep lots apart. */
  lot: { x0: number; z0: number; x1: number; z1: number };
  /** Houses: the chimney top. Towers: the roof deck (things can stand there). */
  height: number;
  /** The very top inside the footprint (antennas, signs, spires). */
  peak: number;
  /** Chimney openings (top centre), local. Gifts go here. */
  chimneys: THREE.Vector3[];
  /** A free flat roof at `height`: the quarter points (+-w/4, +-d/4) are kept clear. */
  flatRoof: boolean;
  /** Near model: one part per material. Parts with a light material are the lights (see isLightPart). */
  readonly near: Part[];
  /** Far model (`<name>_lod`). */
  readonly far: Part[];
  /** A few boxes that sit just inside the model: cast shadows with this instead of the detail. */
  readonly shadow: THREE.BufferGeometry;
  /** Parts that turn (ferris wheel). Not included in `near` / `far`. */
  moving: MovingPart[];
  /**
   * Named extra nodes that are not part of `near` / `far`, for the game to place or blink itself
   * (a plough's beacon, a walker's legs, the night train on the viaduct). Local to the prefab's origin.
   */
  extra: Record<string, Part[]>;
  /** Where steam or smoke comes out (heated pools, kitchens, engines), local. The scene draws it; chimneys are not listed. */
  vents: { at: THREE.Vector3; size: number; rate: number; warm: number }[];
  triangles: { near: number; far: number };
  /** The file in public/models this lives in. */
  file: string;
}

interface Raw {
  name: string;
  kind: string;
  style: string;
  footprint: number[];
  lot: number[];
  height: number;
  peak: number;
  chimneys: number[][];
  flatRoof: boolean;
  tris: number[];
  moving?: { node: string; axis: string; speed: number; pivot: number[] }[];
  /** Suffixes of extra nodes: `<name>_<suffix>` in the file. */
  nodes?: string[];
  /** x, y, z, size, rate, warm */
  vents?: number[][];
}

const partCache = new Map<string, Part[]>();
/** Parts of one node with the city's own surfaces swapped in. Shared: do not edit. */
export function cityParts(file: string, node: string): Part[] {
  const key = `${file}/${node}`;
  let hit = partCache.get(key);
  if (!hit) {
    hit = parts(file, node).map((p) => {
      const m = p.material.name.startsWith('C_') ? citySurface(p.material.name.slice(2)) : null;
      return m ? { geometry: p.geometry, material: m } : p;
    });
    partCache.set(key, hit);
  }
  return hit;
}

/** True for the parts the game dims and lights per instance. */
export const isLightPart = (p: Part) => isLightMaterial(p.material);

function shadowOf(far: Part[]): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  for (const p of far) {
    if (isLightPart(p) || p.material.transparent) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', p.geometry.attributes.position);
    g.setIndex(p.geometry.index);
    geos.push(g);
  }
  const out = (geos.length ? mergeGeometries(geos, false) : null) ?? new THREE.BufferGeometry();
  // pull it inside the model so the detail never falls into its own proxy's shadow
  out.scale(0.96, 1, 0.96);
  out.translate(0, -0.4, 0);
  out.computeBoundingSphere();
  return out;
}

function adopt(file: string, r: Raw): CityModel {
  let shadow: THREE.BufferGeometry | undefined;
  const p: CityModel = {
    name: r.name,
    kind: r.kind as ModelKind,
    style: r.style,
    footprint: { w: r.footprint[0], d: r.footprint[1] },
    lot: { x0: r.lot[0], z0: r.lot[1], x1: r.lot[2], z1: r.lot[3] },
    height: r.height,
    peak: r.peak,
    chimneys: r.chimneys.map((c) => new THREE.Vector3(c[0], c[1], c[2])),
    flatRoof: r.flatRoof,
    get near() {
      return cityParts(file, r.name);
    },
    get far() {
      return cityParts(file, r.tris[1] ? r.name + '_lod' : r.name);
    },
    get shadow() {
      return (shadow ??= shadowOf(this.far));
    },
    moving: [],
    extra: {},
    vents: (r.vents ?? []).map((v) => ({ at: new THREE.Vector3(v[0], v[1], v[2]), size: v[3], rate: v[4], warm: v[5] })),
    triangles: { near: r.tris[0], far: r.tris[1] },
    file,
  };
  for (const m of r.moving ?? []) {
    p.moving.push({
      node: m.node,
      axis: m.axis as 'x' | 'y' | 'z',
      speed: m.speed,
      pivot: new THREE.Vector3(m.pivot[0], m.pivot[1], m.pivot[2]),
      get parts() {
        return cityParts(file, m.node);
      },
    });
  }
  for (const n of r.nodes ?? []) {
    Object.defineProperty(p.extra, n, { enumerable: true, get: () => cityParts(file, `${r.name}_${n}`) });
  }
  return p;
}

/** A building: a house, a tower or a landmark. */
export type CityPrefab = CityModel & { kind: PrefabKind };

const files = import.meta.glob<{ file: string; prefabs: Raw[] }>('./data/city_*.json', { eager: true, import: 'default' });
let all: CityModel[] | undefined;

/** Everything the kit has measurements for: buildings, vehicles, people, props. */
export function cityModels(): CityModel[] {
  if (!all) {
    all = [];
    for (const d of Object.values(files)) for (const r of d.prefabs ?? []) all.push(adopt(d.file, r));
  }
  return all;
}
let buildings: CityPrefab[] | undefined;
/** Every building prefab the kit has (houses, towers, landmarks). Parts need the models loaded. */
export const cityPrefabs = (): CityPrefab[] => (buildings ??= cityModels().filter((p): p is CityPrefab => p.kind === 'house' || p.kind === 'tower' || p.kind === 'landmark'));
/** Cars, taxi, bus, plough, police, tram. `footprint` = width x length, front is +z. `style` says which. */
export const cityVehicles = (): CityModel[] => cityModels().filter((p) => p.kind === 'vehicle');
/** Pedestrians and animals. */
export const cityPeople = (): CityModel[] => cityModels().filter((p) => p.kind === 'person');
/** Street things: trees, lamps, benches, rooftop clutter. */
export const cityProps = (): CityModel[] => cityModels().filter((p) => p.kind === 'prop');

export const cityPrefab = (name: string): CityModel => {
  const p = cityModels().find((x) => x.name === name);
  if (!p) throw new Error(`no city prefab "${name}"`);
  return p;
};

/** Every model file of the kit (each one has a data/<file>.json next to this module). */
export const prefabFiles = (): string[] => [...new Set(Object.values(files).map((d) => d.file))];

/** True once this prefab's model has arrived. */
export const prefabReady = (p: CityModel) => hasModel(p.file);

// ---------------------------------------------------------------- instancing

export interface PrefabInstances {
  root: THREE.Group;
  count: number;
  /** The brightness knob: 0 = asleep, 1 = every window, bulb and pool of light fully on. */
  setLight(index: number, k: number): void;
  setMatrix(index: number, m: THREE.Matrix4): void;
}

const _c = new THREE.Color();

/**
 * Many copies of a set of parts (a prefab's `near` or `far`): one InstancedMesh per material.
 * The light parts carry an instance colour, which multiplies their glow.
 */
export function createPartInstances(list: readonly Part[], matrices: readonly THREE.Matrix4[], opts: { light?: number; shadows?: boolean; name?: string } = {}): PrefabInstances {
  const root = new THREE.Group();
  root.name = opts.name ?? 'prefab-instances';
  const lit: THREE.InstancedMesh[] = [];
  const meshes: THREE.InstancedMesh[] = [];
  for (const p of list) {
    const m = new THREE.InstancedMesh(p.geometry, p.material, matrices.length);
    matrices.forEach((x, i) => m.setMatrixAt(i, x));
    const light = isLightPart(p);
    const solid = !light && !p.material.transparent && !p.material.userData.noShadow;
    m.castShadow = solid && opts.shadows === true;
    m.receiveShadow = solid;
    if (light) {
      _c.setScalar(opts.light ?? 1);
      for (let i = 0; i < matrices.length; i++) m.setColorAt(i, _c);
      lit.push(m);
      if (p.material.transparent) m.renderOrder = 2;
    }
    m.computeBoundingSphere();
    meshes.push(m);
    root.add(m);
  }
  return {
    root,
    count: matrices.length,
    setLight(index, k) {
      _c.setScalar(k);
      for (const m of lit) {
        m.setColorAt(index, _c);
        m.instanceColor!.needsUpdate = true;
      }
    },
    setMatrix(index, mat) {
      for (const m of meshes) {
        m.setMatrixAt(index, mat);
        m.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

// ---------------------------------------------------------------- one-off copies (the old Building shape)

/**
 * One copy of a prefab as plain meshes sharing the prefab's geometry: detail that does not cast,
 * plus the shadow proxy. `lit: false` swaps the windows for dark glass and leaves the other lights out.
 */
export function prefabObject(p: CityModel, opts: { lit?: boolean; far?: boolean; shadow?: boolean } = {}): THREE.Group {
  const root = new THREE.Group();
  root.name = p.name;
  for (const part of opts.far ? p.far : p.near) {
    let mat = part.material;
    const light = isLightPart(part);
    if (light && opts.lit === false) {
      if (mat.name !== 'T_window') continue;
      mat = windowOff();
    }
    const m = new THREE.Mesh(part.geometry, mat);
    m.name = mat.name;
    m.castShadow = false;
    m.receiveShadow = !light && !mat.transparent;
    if (mat.transparent) m.renderOrder = 2;
    root.add(m);
  }
  if (opts.shadow !== false) {
    const s = new THREE.Mesh(p.shadow, shadowProxyMat());
    s.name = 'shadow';
    s.castShadow = true;
    s.receiveShadow = false;
    root.add(s);
  }
  for (const mv of p.moving) {
    const g = new THREE.Group();
    g.name = mv.node;
    g.position.copy(mv.pivot);
    for (const part of mv.parts) {
      const m = new THREE.Mesh(part.geometry, part.material);
      m.position.copy(mv.pivot).multiplyScalar(-1);
      m.receiveShadow = !isLightPart(part);
      g.add(m);
    }
    root.add(g);
  }
  return root;
}
