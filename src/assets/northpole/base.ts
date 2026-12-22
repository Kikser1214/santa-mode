/**
 * The North Pole base: the land the town stands on and everything in it that is not a building
 * or a character. Snow with trodden streets and sledge ruts, the cobbled plaza, twelve build plots
 * (eight with the ruins of the last management, four with places that are always open), street
 * lamps and bunting, the clutter of a company town, a toy railway that never stops, the frozen
 * lake, forest and mountains.
 *
 * The lie of the land (heights, plots, roads) is in world-land.ts and does not change.
 */
import * as THREE from 'three';
import type { Vent } from '../../core/model';
import { createRng } from '../../core/rng';
import { FIRST_CASH, PAD_AT, PARKED, WORKSHOP_UPGRADE_AT } from '../../sim/townmap';
import { Batch, clamp01 } from './world';
import { CORRIDOR, HALF, LAKE, PI, PLACES, PLAZA_R, PLOT_YAW, RING_R, TAU, distSeg, lakeRho, makeHeight, pathSegments, plotPositions, type Circle, type Land } from './world-land';
import { buildPlaza, buildTerrain, groundTextures } from './world-ground';
import { createFar } from './far';
import { createTrain, trackLine } from './train';
import { createPlaces } from './places';
import { buildSummer } from './world-summer';
import { buildTown } from './world-town';

/** The train, as the scenes see it (train.ts fills it in; until then it stands still off stage). */
export interface Train {
  position: THREE.Vector3;
  /** Radians, 0 = heading +Z. */
  yaw: number;
  /** Cruising speed, m/s. */
  speed: number;
  /** Stop for a while, then go on. */
  hold(seconds: number): void;
}

export interface NorthPoleBase {
  root: THREE.Group;
  /** 12 flat build slots, each clear for a 16 x 16 m building. Even indices are the inner ring. */
  plots: THREE.Vector3[];
  plaza: THREE.Vector3;
  /** Terrain height at a point (0 on the plaza, plots and paths). */
  heightAt(x: number, z: number): number;
  /** Hide (true) or show (false) what stands on an unbuilt plot: the ruins of the last management. */
  setPlotOccupied(index: number, occupied: boolean): void;
  /** Where the kit expects set pieces: position + Y rotation. */
  spots: {
    runway: { position: THREE.Vector3; rotationY: number };
    poleSign: { position: THREE.Vector3; rotationY: number };
    lake: THREE.Vector3;
  };
  /**
   * Runs everything that moves (train, smoke, wheels, skaters). Call it once a frame with the
   * frame time and the clock. Until somebody does, the land runs itself from the render loop.
   */
  update(dt: number, t: number): void;
  /** Grass, flowers and puddles. Empty in winter; `setSeason` fills it. */
  summer: THREE.Group;
  /** 0 = deep winter .. 1 = midsummer: drifts sink, grass and flowers come up, the lake thaws at the rim. */
  setSeason(k: number): void;
  /** The train: where its engine is, which way it points (radians, 0 = +Z), its cruising speed in m/s. `hold` stops it for a while. */
  train: Train;
  /** Circles on the ground Santa should walk round (lamp posts, crates, market stalls...). */
  solids: Circle[];
  /** Where smoke and steam come out: the scene draws the puffs. */
  vents: Vent[];
}

const now = () => (typeof performance !== 'undefined' ? performance.now() / 1000 : 0);

export function buildNorthPoleBase(seed = 1): NorthPoleBase {
  const rng = createRng(seed * 7919 + 17);
  const root = new THREE.Group();
  root.name = 'north-pole-base';
  const plots = plotPositions();
  const segs = pathSegments(plots);
  const { heightAt, flatDist } = makeHeight(seed, plots, segs);
  /**
   * RAILWAY (train.ts): put the centre line of the track here, a point every 2 m or so, BEFORE the
   * town is built. The ground gets a cinder bed painted under it and no lamp, crate or drift is put
   * within 2.4 m of it.
   */
  const rail: [number, number][] = trackLine();

  // ---------------------------------------------------------------- who stands where
  const taken: Circle[] = [];
  const solids: Circle[] = [];
  const pads: [number, number][] = [...Object.values(PAD_AT).map((p) => [p[0], p[1]] as [number, number]), [WORKSHOP_UPGRADE_AT[0], WORKSHOP_UPGRADE_AT[1]], [FIRST_CASH[0], FIRST_CASH[1]]];
  // set pieces the workshop scene places itself (src/workshop/index.ts)
  for (const [x, z, r] of [
    [-12, 15, 1.6], [12.5, 14, 1.6], [0, 21.5, 1.6], // picket barrels
    [-25.5, 21, 1.6], [26, -8, 1.6], [-33, -17, 2.4], [27, -43, 2.4], [72, 6, 5.5], [-74, 8, 5.5], [6.5, 13.5, 1.8],
    [19, -64, 9.5], // paddock
    [10.5, 62, 2.2], [10.5, 68, 2.2], [10.5, 74, 2.2], // where the walkers bend round plot 3
  ])
    taken.push({ x, z, r });
  const free = (x: number, z: number, r: number): boolean => {
    const rad = Math.hypot(x, z);
    if (rad < PLAZA_R + 0.3 + r) return false;
    if (Math.abs(rad - RING_R) < 3.4 + r) return false;
    for (const s of segs) if (distSeg(x, z, s) < 3.4 + r) return false;
    for (const p of plots) if (Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) < 9.7 + r) return false;
    for (const p of pads) if (Math.max(Math.abs(x - p[0]), Math.abs(z - p[1])) < 4.1 + r) return false;
    for (const p of PARKED) if (Math.hypot(x - p.x, z - p.z) < p.r + 0.7 + r) return false;
    if (Math.abs(x - CORRIDOR.x) < CORRIDOR.hw + 0.5 + r && z < -66) return false;
    if (lakeRho(x, z) < 1.22) return false;
    for (const p of rail) if (Math.hypot(x - p[0], z - p[1]) < 2.4 + r) return false;
    for (const c of taken) if (Math.hypot(x - c.x, z - c.z) < c.r + r) return false;
    return true;
  };
  const tick: ((dt: number, t: number) => void)[] = [];
  const land: Land = {
    seed,
    rng,
    plots,
    segs,
    heightAt,
    flatDist,
    free,
    claim(x, z, r, solid) {
      taken.push({ x, z, r });
      if (solid) solids.push({ x, z, r });
    },
    solids,
    batch: new Batch(),
    vents: [],
    tick,
  };

  // ---------------------------------------------------------------- the ground
  const ring: [number, number][] = [];
  for (let i = 0; i <= 72; i++) ring.push([Math.cos((i / 72) * TAU) * RING_R, Math.sin((i / 72) * TAU) * RING_R]);
  const maps = groundTextures({
    seed,
    plazaR: PLAZA_R,
    streets: [
      ...segs.map((s) => ({ pts: [[s[0], s[1]], [s[2], s[3]]] as [number, number][], width: 5.6 })),
      { pts: ring, width: 5.8 },
      { pts: [[0, -70], [0, -84]], width: 12.5 },
    ],
    plots: plots.map((p, i) => ({ x: p.x, z: p.z, yaw: PLOT_YAW[i] ?? 0, place: (PLACES as readonly number[]).includes(i) })),
    track: rail,
    yards: pads.map((p) => [p[0], p[1], 5.5] as [number, number, number]),
  });
  const terrain = buildTerrain(heightAt, maps, HALF);
  root.add(terrain);
  root.add(buildPlaza(PLAZA_R, seed));

  // ---------------------------------------------------------------- everything on it
  const town = buildTown(land);
  root.add(town.group);
  const summer = buildSummer(land);
  root.add(summer.group);
  tick.push(summer.update);
  const places = createPlaces(land, () => (train.speed > 0 ? train : null));
  root.add(places.root);
  tick.push(places.update);
  const far = createFar({ heightAt, seed, free });
  root.add(far.root);
  land.vents.push(...far.vents);
  tick.push(far.update);
  const train = createTrain({ heightAt });
  root.add(train.root);
  land.vents.push(...train.vents);
  tick.push(train.update);
  solids.push(...train.solids);

  root.add(land.batch.build('static'));
  // chimneys and braziers of the clutter
  for (const s of land.batch.smoke) {
    const o = new THREE.Object3D();
    o.position.copy(s.at);
    root.add(o);
    land.vents.push({ at: o, size: s.size * 3.2, rise: 1.2, rate: 1.6, warm: 0.5 });
  }

  // ---------------------------------------------------------------- the clock
  let external = -1;
  let last = now();
  const run = (dt: number, t: number) => {
    const d = Math.min(0.1, Math.max(0, dt));
    for (const f of tick) f(d, t);
  };
  run(0, 0);
  terrain.onBeforeRender = () => {
    const t = now();
    const dt = t - last;
    last = t;
    // nobody is driving: drive ourselves
    if (t - external > 0.25) run(dt, t);
  };

  let season = 0;
  return {
    root,
    plots,
    plaza: new THREE.Vector3(0, 0, 0),
    heightAt,
    setPlotOccupied: town.setPlotOccupied,
    spots: {
      runway: { position: new THREE.Vector3(CORRIDOR.x, 0, CORRIDOR.z), rotationY: PI },
      poleSign: { position: new THREE.Vector3(6.5, 0, 13.5), rotationY: 0.3 },
      lake: new THREE.Vector3(LAKE.x, LAKE.level, LAKE.z),
    },
    update(dt, t) {
      external = now();
      run(dt, t);
    },
    summer: summer.group,
    setSeason(k) {
      const v = clamp01(k);
      if (Math.abs(v - season) < 0.004 && v !== 0 && v !== 1) return;
      season = v;
      summer.set(v);
    },
    train,
    solids,
    vents: land.vents,
  };
}

/**
 * Shadow detail for the base: 'full' (every pine and lamp post casts its real geometry) or 'lite'
 * (they cast through coarse shadow-only proxies: about 3x fewer shadow triangles, same silhouettes).
 */
export function setShadowDetail(root: THREE.Object3D, detail: 'full' | 'lite'): void {
  root.traverse((o) => {
    if (o.userData.shadowLod === 'full') o.castShadow = detail === 'full';
    else if (o.userData.shadowLod === 'proxy') o.visible = detail === 'lite';
  });
}
