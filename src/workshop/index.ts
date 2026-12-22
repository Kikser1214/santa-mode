/**
 * The 3D view of Santa's company town that sits behind the planning screens. It knows nothing
 * about the rules engine: the game shell translates game state into a `WorkshopView`.
 *
 * A living miniature: buildings pop up on their home plots, elves (a representative crowd of at
 * most ~30) walk between their workplace, the barracks and the lounge, Santa paces the plaza,
 * Baba Mrazica checks her clipboard by the mailroom, reindeer stand in the paddock. Mood, Heat
 * and Spirit change the picture (picket line, party, raid, drones, aurora). See layout.ts for the
 * plot map.
 */
import * as THREE from 'three';
import type { Animated, Vent } from '../core/model';
import { createRng } from '../core/rng';
import { BUILDING_KINDS, type BuildingKind, type ElfRole } from '../core/types';
import { createAtmosphere, createGlowSprite, createLightPools, autoQuality, createMirror, createStage, createTrails, createVents, type Graphics, type Quality, type Stage, type Trails } from '../render';
import { type GiantTree, fuseStatics, createBuilding, createDecor, createNorthPoleBase, setShadowDetail, type WorkshopBuilding } from '../assets/northpole';
import { createDrone, createMrsClaus } from '../assets/cast';
import { createSanta, createReindeer, createSleighTeam } from '../assets/hero';
import { createSeasons, createWildlife, lifeSignals, type LifeHost, type LifeState } from '../assets/life';
import { tickMaterials } from '../models';
import { Crowd, representative, type Agent, type Goal } from './crowd';
import { Emotes } from './emotes';
import { Fireworks } from './fireworks';
import { createFence, createFlashers, createHighlight, createMotes, createPartyRig, createPuff, disposePuff, stepPuff, type Puff } from './fx';
import { clusters, GATE, HOMES, PADDOCK, plotPosition, WalkGraph, WORKPLACE } from './layout';

export interface WorkshopView {
  /** Buildings that exist. Kinds not listed show as empty plots. */
  buildings: { kind: BuildingKind; level: 1 | 2 | 3; active: boolean }[];
  /** Headcount per role; the scene shows a readable number of elves walking and working. */
  elves: Partial<Record<ElfRole, number>>;
  reindeer: number;
  /** 0 = January .. 11 = December. December is busier: gift piles, the sleigh on the runway. */
  month: number;
  /** What the town is doing right now. */
  mood: 'normal' | 'strike' | 'party' | 'raid';
  /** 0..1. More Spirit = stronger aurora, brighter tree. */
  spirit: number;
  /** 0..1. More Heat = searchlight drones circling, a blacked-out van at the gate. */
  heat: number;
  /** Bad Santa look for Santa walking the plaza. */
  badSanta?: boolean;
}

/** What the playable town (src/town/) gets when it takes the scene over. */
export interface PlayKit {
  stage: Stage;
  world: THREE.Group;
  container: HTMLElement;
  canvas: HTMLCanvasElement;
  charScale: number;
  crowd: Crowd;
  emotes: Emotes;
  fireworks: Fireworks;
  /** Press a print into the snow. */
  trails: Trails;
  /** Draw somebody's breath, smoke or steam. Call the result to stop. */
  steam(vents: readonly Vent[] | undefined): () => void;
  heightAt(x: number, z: number): number;
  /** The freight train that circles the town. */
  train: {
    position: THREE.Vector3;
    yaw: number;
    readonly pace: number;
    hold(seconds: number): void;
    push(x: number, z: number, r: number): { x: number; z: number } | null;
  } | null;
  /** Lamp posts, crates, this month's decorations: circles to walk round. A new array whenever one comes or goes. */
  posts: readonly { x: number; z: number; r: number }[];
  /** Footprints of the buildings that stand right now, and how tall they are. */
  solids(): { x: number; z: number; yaw: number; hw: number; hd: number; h: number }[];
  /** A walkable polyline around the buildings. */
  route(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[];
  /** Things parked on the paths that walkers must go round. */
  avoid(list: { x: number; z: number; r: number }[]): void;
  /** Elves hired while this is set appear here instead of at the gate. */
  spawnAt: THREE.Vector3 | null;
  top(kind: BuildingKind): THREE.Vector3 | null;
  /** A snow burst the size of a building. */
  puff(x: number, z: number, size: number): void;
  /** Baba Mrazica on her usual rounds. Off while she is here on business: there is only one of her. */
  baba(on: boolean): void;
  /** Where the backdrop camera is, to ease away from. */
  cameraPose(): { position: THREE.Vector3; target: THREE.Vector3 };
}

/** While a driver is attached the scene stops moving the camera, Santa and the pointer itself. */
export interface PlayDriver {
  /** Every frame, before rendering. Must place the camera. */
  update(dt: number, t: number): void;
  /** Shadows and snowfall follow this. */
  focus: THREE.Vector3;
  /** 0 = polar night, 1 = sunrise. */
  dawn?: number;
  /** 0 = 1 January .. 12 = 31 December, continuous. */
  month?: number;
  /** Santa's feet and his pace, for everyone who looks up when he comes by. */
  hero?: { pos: THREE.Vector3; speed: number; vel: THREE.Vector2 };
  /** Something to bark at. */
  alarm?: THREE.Vector3 | null;
}

export interface WorkshopScene {
  /** Attach the playable town, or null to give the scene back to the backdrop. */
  play(make: ((kit: PlayKit) => PlayDriver) | null): void;
  readonly kit: PlayKit;
  /** Draw everything once, `extra` and all hidden things included, so nothing has its first draw while playing. */
  rehearse(extra: THREE.Object3D, onProgress?: (k: number) => void): Promise<void>;
  /** Called every rendered frame, driver or not. Returns an unsubscribe function. */
  onFrame(cb: (dt: number, t: number) => void): () => void;
  /** Apply a new view. Call whenever the game state changes; changes animate (buildings rise, elves arrive). */
  /** `now` puts everything in place at once instead of building and walking in. */
  setView(view: WorkshopView, now?: boolean): void;
  /** Player clicked a building (or empty ground: null). */
  onPick(cb: (kind: BuildingKind | null) => void): void;
  /** Ease the camera toward a building, or back to the overview with null. */
  focus(kind: BuildingKind | null): void;
  /** Stop rendering while another full-screen view (the Night) is up. */
  setPaused(paused: boolean): void;
  dispose(): void;
  /** Optional: last frame's scene-pass draw calls / triangles and what is on screen (dev overlay). */
  stats?(): { calls: number; triangles: number; elves: number; fps: number; quality: Quality };
  /** Optional: change the render quality tier. */
  setQuality?(q: Quality): void;
  /** Optional: what the player picked in the settings. */
  setGraphics?(g: Graphics): void;
}

export interface WorkshopOptions {
  quality?: Quality;
  /** 'auto' (default) watches the frame rate; ignored when `quality` is given. */
  graphics?: Graphics;
  /** Draw nothing until `rehearse` has run. */
  cold?: boolean;
  /** Frame-rate cap (default 60). The town is a backdrop; 30 is plenty on weak machines. */
  maxFps?: number;
}

/** Characters are drawn larger than life so they read from the overview camera (a miniature set). */
const CHAR_SCALE = 2.1;
const ELF_CAP: Record<Quality, number> = { low: 16, medium: 30, high: 36 };
const MAX_DEER = 8;
/** Where the raid parks: on the front road just below the plaza, in the camera's eye. */
const RAID_SPOT = new THREE.Vector3(0, 0, 33);

interface Slot {
  kind: BuildingKind;
  plot: number;
  pos: THREE.Vector3;
  yaw: number;
  facing: THREE.Vector3;
  lateral: THREE.Vector3;
  bld: WorkshopBuilding | null;
  level: number;
  active: boolean;
  door: THREE.Vector3;
  top: THREE.Vector3;
  proxy: THREE.Mesh;
  /** Its chimneys, while it stands. */
  unvent: (() => void) | null;
  /** 0..1 construction pop progress (1 = settled). */
  pop: number;
  dying: { bld: WorkshopBuilding; t: number }[];
}

interface Walker {
  model: Animated<{ pose: string }>;
  pos: THREE.Vector3;
  yaw: number;
  path: THREE.Vector3[];
  pathI: number;
  speed: number;
  pose: string;
  endPose: string;
  endYaw: number;
  timer: number;
}

const easeOutBack = (x: number) => {
  const c1 = 2.2;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function createWorkshopScene(container: HTMLElement, opts: WorkshopOptions = {}): WorkshopScene {
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  const stage: Stage = createStage(container, { quality: opts.quality });
  const auto = opts.quality ? null : autoQuality(stage, opts.graphics);
  const scene = stage.scene;
  const camera = stage.camera;
  camera.near = 0.5;
  camera.far = 2500;
  camera.fov = 42;
  camera.updateProjectionMatrix();
  const atmo = createAtmosphere(stage, 'north-pole');
  stage.post.vignette = 0.22;
  // sunlit snow is white, not a lamp: only real lights may glow here
  stage.post.bloomThreshold = 1.55;
  stage.post.contrast = 1.12;
  stage.post.saturation = 1.14;
  const world = new THREE.Group();
  world.name = 'workshop-town';
  scene.add(world);
  // small things, signs and marks on the ground cost the mirror a lot and nobody would miss them in a puddle
  const mirror = createMirror(stage, { skip: { of: world, names: new Set(['gift-bench', 'town-fx', 'runway', 'paddock-fence', 'igloo', 'emotes', 'smoke', 'wildlife', 'elves', '']) } });
  const flakes = scene.getObjectByName('snowfall');
  if (flakes) mirror.hide.push(flakes);

  // ---------------------------------------------------------------- the base and set dressing
  const base = createNorthPoleBase({ seed: 1 });
  world.add(base.root);
  // the ground cannot stand in its own mirror, and nobody would find the mountains in a puddle
  for (const n of ['terrain', 'plaza', 'mountains', 'pines', 'track', 'ice', 'light-pools', 'train-light']) base.root.traverse((o) => o.name === n && mirror.hide.push(o));
  // whatever smokes or moves out there
  type Train = NonNullable<PlayKit['train']>;
  const land = base as typeof base & { train?: Partial<Train>; vents?: Vent[]; update?(dt: number, t: number): void; setSeason?(k: number): void };
  const heightAt = base.heightAt;
  const decor: THREE.Object3D[] = [];
  const place = (obj: THREE.Object3D, x: number, z: number, ry = 0) => {
    obj.position.set(x, heightAt(x, z), z);
    obj.rotation.y = ry;
    world.add(obj);
    decor.push(obj);
    return obj;
  };
  const tree = place(createDecor('giant-tree'), base.plaza.x, base.plaza.z) as GiantTree;
  const sp = base.spots;
  place(createDecor('runway'), sp.runway.position.x, sp.runway.position.z, sp.runway.rotationY);
  place(createDecor('pole-sign'), sp.poleSign.position.x, sp.poleSign.position.z, sp.poleSign.rotationY);
  place(createDecor('candy-cane'), -25.5, 21, 0.4);
  place(createDecor('candy-cane', 1), 26, -8, 2.2);
  place(createDecor('crate-stack'), -33, -17, 0.2);
  place(createDecor('crate-stack', 2), 27, -43, 1.1);
  place(createDecor('igloo'), 72, 6, -1.2);
  place(createDecor('igloo', 3), -74, 8, 1.3);
  // none of that ever moves: one body instead of ten
  decor.push(fuseStatics(decor.filter((o) => o !== tree), world));

  // tree brightness follows Spirit: scale the twinkle the decor drives itself
  let spiritLevel = 0.6;
  const treeTop = new THREE.Box3().setFromObject(tree).max.y;
  tree.traverse((o) => {
    if (!o.name.startsWith('lights-')) return;
    const mesh = o as THREE.Mesh;
    const prev = mesh.onBeforeRender;
    const mat = mesh.material as THREE.MeshBasicMaterial;
    mesh.onBeforeRender = function (...args) {
      prev.apply(this, args);
      mat.color.multiplyScalar(0.3 + 1.0 * spiritLevel);
    };
  });
  const starGlow = createGlowSprite({ color: 0xffe08a, size: 3, intensity: 1 });
  starGlow.position.set(0, treeTop - 0.8, 0);
  world.add(starGlow);
  const motes = createMotes(stage.quality === 'low' ? 60 : 140);
  world.add(motes.obj);
  const auroraMesh = atmo.root.getObjectByName('aurora') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | undefined;
  // the planning camera looks from the gate (+Z) towards the runway (-Z): hang the aurora over the runway
  if (auroraMesh?.material.uniforms.uAzimuth) auroraMesh.material.uniforms.uAzimuth.value = Math.PI + 0.12;

  // ---------------------------------------------------------------- plots and buildings
  const graph = new WalkGraph();
  const obstacles = [{ x: 0, z: 0, r: 6.5 }];
  for (let i = 0; i < 12; i++) {
    const p = plotPosition(i);
    obstacles.push({ x: p.x, z: p.z, r: 7.2 });
  }
  obstacles.push({ x: PADDOCK.x, z: PADDOCK.z, r: Math.max(PADDOCK.hw, PADDOCK.hd) });
  graph.invalidate(obstacles);

  const proxies = new THREE.Group();
  const proxyMat = new THREE.MeshBasicMaterial();
  const slots = {} as Record<BuildingKind, Slot>;
  for (const kind of BUILDING_KINDS) {
    const h = HOMES[kind];
    const pos = base.plots[h.plot].clone();
    pos.y = heightAt(pos.x, pos.z);
    const facing = new THREE.Vector3(Math.sin(h.yaw), 0, Math.cos(h.yaw));
    const lateral = new THREE.Vector3(facing.z, 0, -facing.x);
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(15, 10, 15), proxyMat);
    proxy.position.copy(pos);
    proxy.rotation.y = h.yaw;
    proxy.userData.kind = kind;
    proxy.visible = false;
    proxies.add(proxy);
    slots[kind] = {
      kind,
      plot: h.plot,
      pos,
      yaw: h.yaw,
      facing,
      lateral,
      bld: null,
      level: 0,
      active: false,
      door: pos.clone().addScaledVector(facing, 9),
      top: pos.clone().setY(12),
      proxy,
      unvent: null,
      pop: 1,
      dying: [],
    };
  }

  const vents = createVents(500);
  world.add(vents.smoke.mesh);
  vents.add(land.vents);
  const puffs: Puff[] = [];
  function puffAt(s: Slot): void {
    const p = createPuff(s.pos.x, s.pos.y, s.pos.z, 14, 14, s.plot * 13 + s.level);
    world.add(p.obj);
    puffs.push(p);
  }

  function disposeBuilding(b: WorkshopBuilding): void {
    b.root.removeFromParent();
    // materials are shared by the kit; only the merged geometry belongs to this instance
    b.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }

  function syncBuildings(view: WorkshopView, instant: boolean): void {
    const strike = view.mood === 'strike';
    for (const kind of BUILDING_KINDS) {
      const s = slots[kind];
      const want = view.buildings.find((b) => b.kind === kind);
      if (!want) {
        if (s.bld) {
          if (instant) disposeBuilding(s.bld);
          else s.dying.push({ bld: s.bld, t: 0 });
          s.bld = null;
          s.unvent?.();
          s.unvent = null;
          s.level = 0;
          base.setPlotOccupied(s.plot, false);
        }
        continue;
      }
      if (!s.bld || s.level !== want.level) {
        const old = s.bld;
        const b = createBuilding(kind, want.level);
        b.root.position.copy(s.pos);
        b.root.rotation.y = s.yaw;
        world.add(b.root);
        b.root.updateMatrixWorld(true);
        s.door.copy(b.anchors!.door.getWorldPosition(new THREE.Vector3()));
        s.door.y = 0;
        s.top.copy(b.anchors!.top.getWorldPosition(new THREE.Vector3()));
        s.proxy.scale.set(b.footprint.w / 15, (b.height + 1) / 10, b.footprint.d / 15);
        s.proxy.position.y = s.pos.y + (b.height + 1) / 2;
        s.bld = b;
        s.unvent?.();
        s.unvent = vents.add(b.vents);
        s.level = want.level;
        base.setPlotOccupied(s.plot, true);
        if (old) disposeBuilding(old);
        if (!instant) {
          s.pop = 0;
          b.root.scale.set(0.8, 0.001, 0.8);
          puffAt(s);
        }
      }
      s.active = want.active && !strike;
    }
    proxies.updateMatrixWorld(true);
  }

  // ---------------------------------------------------------------- crowd brain
  let view: WorkshopView = { buildings: [], elves: {}, reindeer: 0, month: 0, mood: 'normal', spirit: 0.5, heat: 0 };
  const built = (k: BuildingKind) => (slots[k].bld ? slots[k] : null);

  function spotNear(s: Slot, r: () => number, spread: number, out: number, outSpread: number): THREE.Vector3 {
    return s.door.clone().addScaledVector(s.lateral, (r() * 2 - 1) * spread).addScaledVector(s.facing, out + r() * outSpread);
  }

  const strikeCentre = new THREE.Vector3(0, 0, 0);
  const brain = {
    heightAt,
    route: (a: THREE.Vector3, b: THREE.Vector3) => graph.route(a, b),
    spawnPoint: () => (kit.spawnAt ?? GATE).clone(),
    next(a: Agent): Goal {
      const r = a.rng;
      const S = CHAR_SCALE;
      if (view.mood === 'strike') {
        // picket crowd in front of the tree, facing the camera, signs up
        const i = a.slot;
        const row = Math.floor(i / 9);
        const col = i % 9;
        const ang = Math.PI / 2 + (col - 4) * 0.2 + (row % 2) * 0.1;
        const rad = 9.5 + row * 2.3 * (S / 1.75);
        const pos = new THREE.Vector3(strikeCentre.x + Math.cos(ang) * rad + r.range(-0.4, 0.4), 0, strikeCentre.z + Math.sin(ang) * rad + r.range(-0.4, 0.4));
        return { pos, yaw: r.range(-0.45, 0.45), pose: 'strike', stay: Infinity };
      }
      if (view.mood === 'party') {
        const s = built('lounge');
        const c = s ? partyCentre(s) : new THREE.Vector3(0, 0, 12);
        const ang = r.range(0, Math.PI * 2);
        const rad = r.range(2, 7.5);
        const pos = new THREE.Vector3(c.x + Math.cos(ang) * rad, 0, c.z + Math.sin(ang) * rad);
        return { pos, yaw: Math.atan2(c.x - pos.x, c.z - pos.z) + r.range(-0.6, 0.6), pose: r.chance(0.8) ? 'cheer' : 'idle', stay: r.range(4, 10), hurry: 1.4 };
      }
      if (view.mood === 'raid') {
        // everyone lined up on the plaza in front of the tree while the drones look them over
        const i = a.slot;
        const row = Math.floor(i / 12);
        const col = i % 12;
        const pos = new THREE.Vector3((col - 5.5) * 2.3 + (row % 2) * 1.1, 0, 10.5 + row * 3);
        return { pos, yaw: r.range(-0.15, 0.15), pose: 'idle', stay: Infinity, hurry: 2.2 };
      }
      // normal working day
      const work = built(WORKPLACE[a.role]) ?? built('workshop');
      const x = r();
      if (work && x < 0.68) {
        if (work.kind === 'stable' && a.role === 'handler') {
          // handlers tend the reindeer at the paddock fence
          const side = r.int(0, 3);
          const u = r.range(-1, 1);
          const px = side < 2 ? PADDOCK.x + u * PADDOCK.hw : PADDOCK.x + (side === 2 ? -1 : 1) * (PADDOCK.hw + 0.9);
          const pz = side < 2 ? PADDOCK.z + (side === 0 ? 1 : -1) * (PADDOCK.hd + 0.9) : PADDOCK.z + u * PADDOCK.hd;
          const pos = new THREE.Vector3(px, 0, pz);
          return { pos, yaw: Math.atan2(PADDOCK.x - px, PADDOCK.z - pz), pose: r.chance(0.6) ? 'work' : 'idle', stay: r.range(8, 20) };
        }
        const pos = spotNear(work, r, 5.5, 1.2, 3.5);
        const active = work.active;
        return {
          pos,
          yaw: Math.atan2(-work.facing.x, -work.facing.z) + r.range(-0.9, 0.9),
          pose: active ? (r.chance(0.75) ? 'work' : 'idle') : 'idle',
          stay: r.range(9, 22),
        };
      }
      const lounge = built('lounge');
      if (lounge && x < 0.84) {
        const pos = spotNear(lounge, r, 5, 1.5, 4);
        return { pos, yaw: r.range(-Math.PI, Math.PI), pose: r.chance(0.3) ? 'cheer' : 'idle', stay: r.range(5, 11) };
      }
      const barracks = built('barracks');
      if (barracks && x < 0.95) {
        const pos = spotNear(barracks, r, 5, 1, 3);
        return { pos, yaw: Math.atan2(barracks.facing.x, barracks.facing.z) + r.range(-1, 1), pose: 'idle', stay: r.range(4, 9) };
      }
      const ang = r.range(0, Math.PI * 2);
      const rad = r.range(9, 15);
      return { pos: new THREE.Vector3(Math.cos(ang) * rad, 0, Math.sin(ang) * rad), yaw: r.range(-Math.PI, Math.PI), pose: 'idle', stay: r.range(4, 10) };
    },
  };
  /** The party spills out of the lounge's back yard onto the plaza edge, where the camera sees it. */
  function partyCentre(s: Slot): THREE.Vector3 {
    const toPlaza = s.pos.clone().setY(0).normalize().multiplyScalar(-1);
    return s.pos.clone().setY(0).addScaledVector(toPlaza, 15);
  }

  const crowd = new Crowd(brain, CHAR_SCALE);
  // Shadow budget. Elves are ~10 px tall from the planning camera and each costs ~11k triangles
  // per shadow cascade (two cascades), so only the high tier pays for their shadows; pines and
  // lamp posts cast through coarse proxies below high. Late-game medium drops from ~1.5M to ~0.9M.
  const shadowBudget = () => {
    crowd.shadows = stage.quality === 'high';
    setShadowDetail(base.root, stage.quality === 'high' ? 'full' : 'lite');
    smallShadows();
  };
  /** On low only houses, trees and Santa throw a shadow: props and animals are a third of the shadow draws. */
  const SMALL = new Set(['gift-bench', 'van', 'sleigh-dock', 'wildlife', 'seasons', 'set-dressing', 'reindeer', 'rudolph', 'cast_humbug', 'cast_baba', 'town-fx']);
  function smallShadows() {
    const off = stage.quality === 'low';
    for (const c of world.children) {
      if (!SMALL.has(c.name) || !!c.userData.noShadow === off) continue;
      c.userData.noShadow = off;
      c.traverse((o) => {
        if (off) {
          o.userData.threw = o.castShadow;
          o.castShadow = false;
        } else if (o.userData.threw !== undefined) o.castShadow = o.userData.threw;
      });
    }
  }
  shadowBudget();
  world.add(crowd.root);
  const emotes = new Emotes();
  const fireworks = new Fireworks();
  let showClock = 3;
  const trails = createTrails(stage, 72);
  crowd.onStep = (x, z, yaw) => trails.stamp(x, z, yaw, 0.55, 0.95, 0.55);
  world.add(emotes.mesh, fireworks.points);
  crowd.onEmote = (a, e) => emotes.pop(a.model.root, e, 2.05 * CHAR_SCALE);

  // ---------------------------------------------------------------- Santa, Baba Mrazica
  function makeWalker(model: Animated<any>, pos: THREE.Vector3, speed: number): Walker {
    model.root.scale.setScalar(CHAR_SCALE);
    world.add(model.root);
    return { model, pos: pos.clone(), yaw: 0, path: [], pathI: 0, speed, pose: 'idle', endPose: 'idle', endYaw: 0, timer: 0 };
  }
  function walkTo(w: Walker, to: THREE.Vector3, endPose: string, endYaw: number, stay: number): void {
    w.path = graph.route(w.pos, to);
    w.pathI = 1;
    w.endPose = endPose;
    w.endYaw = endYaw;
    w.timer = stay;
    w.pose = w.path.length > 1 && w.pos.distanceTo(to) > 0.3 ? 'walk' : endPose;
  }
  function stepWalker(w: Walker, dt: number, t: number): boolean {
    let arrived = false;
    if (w.pathI < w.path.length) {
      let step = w.speed * dt;
      while (step > 0 && w.pathI < w.path.length) {
        const p = w.path[w.pathI];
        const dx = p.x - w.pos.x;
        const dz = p.z - w.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 1e-3) w.yaw += wrapAngle(Math.atan2(dx, dz) - w.yaw) * damp(8, dt);
        if (d > step) {
          w.pos.x += (dx / d) * step;
          w.pos.z += (dz / d) * step;
          step = 0;
        } else {
          w.pos.set(p.x, 0, p.z);
          w.pathI++;
          step -= d;
        }
      }
      if (w.pathI >= w.path.length) w.pose = w.endPose;
    } else {
      w.yaw += wrapAngle(w.endYaw - w.yaw) * damp(3, dt);
      w.timer -= dt;
      arrived = w.timer <= 0;
    }
    w.model.root.position.set(w.pos.x, heightAt(w.pos.x, w.pos.z), w.pos.z);
    w.model.root.rotation.y = w.yaw;
    w.model.update(dt, t, { pose: w.pose });
    return arrived;
  }

  let santaBad = false;
  let santa = makeWalker(createSanta({ bad: false }) as Animated<any>, new THREE.Vector3(0, 0, 13), 1.5);
  let santaAngle = Math.PI / 2;
  function santaNext(): void {
    if (view.mood === 'strike') return walkTo(santa, new THREE.Vector3(-4.5, 0, 6.5), 'idle', 0.2, Infinity);
    if (view.mood === 'raid') return walkTo(santa, new THREE.Vector3(2, 0, -8), 'idle', Math.PI * 0.85, Infinity);
    if (view.mood === 'party') {
      const s = built('lounge');
      const c = s ? partyCentre(s) : new THREE.Vector3(0, 0, 12);
      return walkTo(santa, c.clone().add(new THREE.Vector3(-1, 0, 1)), 'wave', 0.3, 8);
    }
    // pace the plaza ring, stop to look things over now and then
    santaAngle += 0.9;
    const p = new THREE.Vector3(Math.cos(santaAngle) * 12.5, 0, Math.sin(santaAngle) * 12.5);
    walkTo(santa, p, Math.sin(santaAngle * 3.1) > 0.4 ? 'wave' : 'idle', Math.atan2(p.x, p.z), 3 + (santaAngle % 3));
  }

  let baba = makeWalker(createMrsClaus() as Animated<any>, new THREE.Vector3(10, 0, -12), 1.4);
  baba.model.root.scale.setScalar(CHAR_SCALE * 0.95);
  let babaFlip = 0;
  function babaNext(): void {
    babaFlip++;
    if (view.mood === 'strike') return walkTo(baba, new THREE.Vector3(-7, 0, 5.5), 'rage', 0.1, Infinity);
    if (view.mood === 'raid') return walkTo(baba, new THREE.Vector3(-1.5, 0, -8.5), 'point', Math.PI * 1.1, Infinity);
    const s = built('mailroom') ?? built('workshop');
    if (!s) return walkTo(baba, new THREE.Vector3(6, 0, 8), babaFlip % 3 === 0 ? 'point' : 'idle', 0.3, 6);
    const pos = s.door.clone().addScaledVector(s.lateral, babaFlip % 2 ? -4.5 : -2).addScaledVector(s.facing, 2.5);
    walkTo(baba, pos, babaFlip % 3 === 0 ? 'point' : 'idle', Math.atan2(-s.facing.x, -s.facing.z) + (babaFlip % 2 ? 0.6 : -0.9), 7);
  }

  // ---------------------------------------------------------------- paddock + reindeer
  const fence = createFence(PADDOCK.hw, PADDOCK.hd, heightAt, PADDOCK.x, PADDOCK.z);
  world.add(fence);
  const hay = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.9, 10), new THREE.MeshStandardMaterial({ color: 0xc9a04a, roughness: 0.95 }));
  hay.position.set(PADDOCK.x - 3, heightAt(PADDOCK.x - 3, PADDOCK.z) + 0.45, PADDOCK.z - 2);
  hay.castShadow = true;
  world.add(hay);
  interface Deer {
  /** Stops his breath. */
  hush: () => void;
    rig: Animated<{ gait: 'stand' | 'gallop'; speed: number }>;
    pos: THREE.Vector3;
    to: THREE.Vector3;
    yaw: number;
    wait: number;
  }
  const deer: Deer[] = [];
  const deerRng = createRng(77);
  function syncDeer(n: number): void {
    n = Math.min(MAX_DEER, Math.max(0, Math.floor(n)));
    while (deer.length > n) {
      const d = deer.pop()!;
      d.hush();
      d.rig.root.removeFromParent();
    }
    while (deer.length < n) {
      const i = deer.length;
      // no real light in his nose: one more light in the scene rebuilds every shader and freezes the game
      const rig = createReindeer({ rudolph: i === 0, light: false }) as Animated<any>;
      rig.root.scale.setScalar(CHAR_SCALE * 0.85);
      const pos = new THREE.Vector3(PADDOCK.x + deerRng.range(-PADDOCK.hw + 2, PADDOCK.hw - 2), 0, PADDOCK.z + deerRng.range(-PADDOCK.hd + 2, PADDOCK.hd - 2));
      world.add(rig.root);
      deer.push({ rig, hush: vents.add(rig.vents), pos, to: pos.clone(), yaw: deerRng.range(0, Math.PI * 2), wait: deerRng.range(0, 8) });
    }
  }
  function stepDeer(dt: number, t: number): void {
    for (const d of deer) {
      const dx = d.to.x - d.pos.x;
      const dz = d.to.z - d.pos.z;
      const dist = Math.hypot(dx, dz);
      let moving = false;
      if (dist > 0.2) {
        moving = true;
        const step = Math.min(dist, 1.6 * dt);
        d.pos.x += (dx / dist) * step;
        d.pos.z += (dz / dist) * step;
        d.yaw += wrapAngle(Math.atan2(dx, dz) - d.yaw) * damp(4, dt);
      } else {
        d.wait -= dt;
        if (d.wait < 0) {
          d.to.set(PADDOCK.x + deerRng.range(-PADDOCK.hw + 2, PADDOCK.hw - 2), 0, PADDOCK.z + deerRng.range(-PADDOCK.hd + 2, PADDOCK.hd - 2));
          d.wait = deerRng.range(5, 14);
        }
      }
      d.rig.root.position.set(d.pos.x, heightAt(d.pos.x, d.pos.z), d.pos.z);
      d.rig.root.rotation.y = d.yaw;
      d.rig.update(dt, t, { gait: moving ? 'gallop' : 'stand', speed: moving ? 0.15 : 0 });
    }
  }

  // ---------------------------------------------------------------- December: gifts and the sleigh
  const giftPiles: THREE.Object3D[] = [];
  let team: (Animated<any> & { anchors?: Record<string, THREE.Object3D> }) | null = null;
  let teamDeer = -1;
  function syncDecember(): void {
    const dec = view.month === 11;
    // gift piles stack by the workshop
    for (const g of giftPiles) g.removeFromParent();
    giftPiles.length = 0;
    if (dec) {
      const s = built('workshop');
      const anchor = s ? s.door : new THREE.Vector3(-9, 0, -11);
      const lat = s ? s.lateral : new THREE.Vector3(1, 0, 0);
      const fac = s ? s.facing : new THREE.Vector3(0, 0, 1);
      const spots: [number, number][] = [[-6.5, 1.5], [6.5, 2], [-4, 5], [4.5, 5.5], [0.5, 7.5]];
      spots.forEach(([l, f], i) => {
        const p = anchor.clone().addScaledVector(lat, l).addScaledVector(fac, f);
        const g = createDecor('gift-pile', i + 3);
        g.scale.setScalar(1.7);
        g.position.set(p.x, heightAt(p.x, p.z), p.z);
        g.rotation.y = i * 1.7;
        world.add(g);
        giftPiles.push(g);
      });
    }
    // the sleigh team waits at the head of the runway
    const n = Math.max(2, Math.min(9, Math.round(view.reindeer) || 2));
    if (!dec || teamDeer !== n) {
      if (team) {
        team.root.removeFromParent();
        team = null;
      }
      teamDeer = -1;
    }
    if (dec && !team) {
      team = createSleighTeam({ reindeer: n, bad: !!view.badSanta }) as any;
      // its lantern and the red nose keep their glow but not their real lights: a light that comes or goes
      // rebuilds every shader in the town, which is a freeze of half a second
      const lamps: THREE.Object3D[] = [];
      team!.root.traverse((o) => void ((o as THREE.Light).isLight && lamps.push(o)));
      for (const l of lamps) l.removeFromParent();
      const santaSeat = team!.anchors?.santa;
      if (santaSeat) santaSeat.visible = false;
      team!.root.scale.setScalar(CHAR_SCALE * 1.4);
      const z = -96;
      team!.root.position.set(0, heightAt(0, z) + 0.1, z);
      team!.root.rotation.y = Math.PI;
      world.add(team!.root);
      teamDeer = n;
    }
  }

  // ---------------------------------------------------------------- mood props
  const party = createPartyRig(new THREE.Vector3());
  world.add(party.root);
  let partyLevel = 0;
  const flashers = createFlashers(RAID_SPOT, heightAt);
  world.add(flashers.root);
  let raidLevel = 0;
  let vanLevel = 0;

  // burn barrels for the picket line
  const barrels = new THREE.Group();
  const barrelGeo = new THREE.CylinderGeometry(0.55, 0.5, 1.2, 10);
  barrelGeo.translate(0, 0.6, 0);
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x3a3f48, roughness: 0.6, metalness: 0.5 });
  const fires: THREE.Sprite[] = [];
  const barrelSpots: [number, number][] = [[-12, 15], [12.5, 14], [0, 21.5]];
  for (const [x, z] of barrelSpots) {
    const m = new THREE.Mesh(barrelGeo, barrelMat);
    m.position.set(x, 0, z);
    m.castShadow = true;
    barrels.add(m);
    const f = createGlowSprite({ color: 0xff8a2a, size: 4.5, intensity: 2.6 });
    f.position.set(x, 1.9, z);
    barrels.add(f);
    fires.push(f);
  }
  barrels.add(createLightPools(barrelSpots.map(([x, z]) => ({ x, z, radius: 6, color: 0xff7a2a, intensity: 1.6 }))));
  world.add(barrels);

  // drones: heat circles them at a distance, a raid brings them in with searchlights
  interface DroneRig {
    rig: Animated<{ spotlight: boolean }>;
    phase: number;
    r: number;
    h: number;
    power: number;
  }
  const drones: DroneRig[] = [];
  function droneAt(i: number): DroneRig {
    while (drones.length <= i) {
      const rig = createDrone() as Animated<any>;
      rig.root.scale.setScalar(2.6);
      rig.root.visible = false;
      world.add(rig.root);
      drones.push({ rig, phase: drones.length * 1.37, r: 110, h: 40, power: 0 });
    }
    return drones[i];
  }
  function stepDrones(dt: number, t: number): void {
    const raid = view.mood === 'raid';
    const n = raid ? 5 : view.heat > 0.15 ? Math.ceil(view.heat * 4) : 0;
    for (let i = 0; i < Math.max(n, drones.length); i++) {
      const d = droneAt(i);
      const on = i < n;
      d.power += ((on ? 1 : 0) - d.power) * damp(1.2, dt);
      d.rig.root.visible = d.power > 0.02;
      if (!d.rig.root.visible) continue;
      const wantR = raid ? 22 + (i % 3) * 12 : 92 + (i % 2) * 14;
      const wantH = raid ? 20 + (i % 2) * 4 : 30 + (i % 3) * 4;
      d.r += (wantR - d.r) * damp(0.6, dt);
      d.h += (wantH - d.h) * damp(0.6, dt);
      const speed = raid ? 0.16 : 0.07;
      const a = d.phase + t * speed * (i % 2 ? 1 : -1) + (i / Math.max(1, n)) * Math.PI * 2;
      const climb = (1 - d.power) * 40;
      d.rig.root.position.set(Math.cos(a) * d.r, d.h + climb + Math.sin(t * 0.8 + i) * 1.2, Math.sin(a) * d.r);
      // aim the searchlight: tilt so the cone sweeps across the town
      d.rig.root.rotation.set(Math.sin(t * 0.7 + i * 2.1) * 0.35, a + Math.PI / 2, Math.cos(t * 0.5 + i) * 0.4 + (raid ? 0 : 0.35));
      d.rig.update(dt, t, { spotlight: on && (raid || view.heat > 0.5) });
    }
  }

  // ---------------------------------------------------------------- hover, label
  const highlight = createHighlight();
  world.add(highlight);
  const label = document.createElement('div');
  label.style.cssText =
    'position:absolute;left:0;top:0;pointer-events:none;transform:translate(-50%,-100%);padding:4px 10px;border-radius:999px;' +
    'background:rgba(11,20,48,.82);border:1px solid rgba(242,180,65,.7);color:#ffe2a3;font:600 13px/1.2 system-ui,sans-serif;' +
    'letter-spacing:.04em;white-space:nowrap;opacity:0;transition:opacity .15s;box-shadow:0 0 14px rgba(242,180,65,.35)';
  container.appendChild(label);
  let hovered: BuildingKind | null = null;
  let pickCb: ((k: BuildingKind | null) => void) | null = null;

  // ---------------------------------------------------------------- camera rig
  const OVER = { target: new THREE.Vector3(0, 19, -10), yaw: 0, pitch: 0.13, dist: 70 };
  const cam = { target: OVER.target.clone(), yaw: OVER.yaw, pitch: OVER.pitch, dist: OVER.dist };
  const want = { target: OVER.target.clone(), yaw: OVER.yaw, pitch: OVER.pitch, dist: OVER.dist };
  let userYaw = 0;
  let userPitch = 0;
  let zoom = 1;
  let focused: BuildingKind | null = null;
  function applyFocus(kind: BuildingKind | null): void {
    focused = kind;
    if (!kind) {
      want.target.copy(OVER.target);
      want.dist = OVER.dist;
      want.pitch = OVER.pitch;
      want.yaw = OVER.yaw;
      return;
    }
    const s = slots[kind];
    want.target.copy(s.pos).addScaledVector(s.facing, 3).setY(3);
    want.dist = 52;
    want.pitch = 0.5;
    want.yaw = s.yaw * 0.6;
  }
  function updateCamera(dt: number, t: number): void {
    const k = damp(2.2, dt);
    cam.target.lerp(want.target, k);
    cam.dist += (want.dist * zoom - cam.dist) * k;
    cam.pitch += (want.pitch + userPitch - cam.pitch) * k;
    const drift = focused ? 0.04 * Math.sin(t * 0.11) : 0.13 * Math.sin(t * 0.045) + 0.03 * Math.sin(t * 0.13);
    cam.yaw += (want.yaw + userYaw + drift - cam.yaw) * k;
    const pitch = THREE.MathUtils.clamp(cam.pitch, 0.12, 1.15);
    const breathe = 1 + (focused ? 0 : 0.025 * Math.sin(t * 0.07));
    const d = cam.dist * breathe;
    camera.position.set(
      cam.target.x + Math.sin(cam.yaw) * Math.cos(pitch) * d,
      cam.target.y + Math.sin(pitch) * d,
      cam.target.z + Math.cos(cam.yaw) * Math.cos(pitch) * d,
    );
    camera.lookAt(cam.target);
    camera.updateMatrixWorld();
  }

  // ---------------------------------------------------------------- input
  const canvas = stage.canvas;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let pointer: { x: number; y: number } | null = null;
  let down: { x: number; y: number; yaw: number; pitch: number; moved: boolean; id: number } | null = null;
  function pickAt(x: number, y: number): BuildingKind | null {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const live = proxies.children.filter((p) => slots[p.userData.kind as BuildingKind].bld);
    const hit = ray.intersectObjects(live, false)[0];
    return hit ? (hit.object.userData.kind as BuildingKind) : null;
  }
  const onDown = (e: PointerEvent) => {
    if (driver || e.button !== 0) return;
    down = { x: e.clientX, y: e.clientY, yaw: userYaw, pitch: userPitch, moved: false, id: e.pointerId };
  };
  const onMove = (e: PointerEvent) => {
    if (driver) return;
    pointer = { x: e.clientX, y: e.clientY };
    if (!down) return;
    const dx = e.clientX - down.x;
    const dy = e.clientY - down.y;
    if (!down.moved && Math.hypot(dx, dy) > 5) {
      down.moved = true;
      canvas.setPointerCapture?.(down.id);
    }
    if (down.moved) {
      userYaw = THREE.MathUtils.clamp(down.yaw - dx * 0.005, -0.9, 0.9);
      userPitch = THREE.MathUtils.clamp(down.pitch + dy * 0.003, -0.3, 0.45);
    }
  };
  const onUp = (e: PointerEvent) => {
    if (!down) return;
    const wasDrag = down.moved;
    down = null;
    if (wasDrag) return;
    const kind = pickAt(e.clientX, e.clientY);
    pickCb?.(kind);
  };
  const onLeave = () => {
    pointer = null;
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (driver) return;
    zoom = THREE.MathUtils.clamp(zoom * Math.exp(e.deltaY * 0.001), 0.45, 1.25);
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', onLeave);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  const tmpV = new THREE.Vector3();
  function updateHover(t: number): void {
    const k = pointer && !down?.moved ? pickAt(pointer.x, pointer.y) : null;
    if (k !== hovered) {
      hovered = k;
      canvas.style.cursor = k ? 'pointer' : '';
      if (k) {
        const s = slots[k];
        label.textContent = `${HOMES[k].name} · L${s.level}${s.active ? '' : ' · idle'}`;
      }
      label.style.opacity = k ? '1' : '0';
    }
    highlight.visible = !!hovered;
    if (hovered) {
      const s = slots[hovered];
      highlight.position.set(s.pos.x, s.pos.y + 0.15, s.pos.z);
      highlight.rotation.y = s.yaw;
      highlight.scale.set(17, 1, 17);
      highlight.material.uniforms.uSize.value.set(17, 17);
      highlight.material.uniforms.uTime.value = t;
      tmpV.copy(s.top).project(camera);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      label.style.left = `${(tmpV.x * 0.5 + 0.5) * w}px`;
      label.style.top = `${(-tmpV.y * 0.5 + 0.5) * h - 6}px`;
    }
  }

  // ---------------------------------------------------------------- the playable town
  const train = land.train?.push ? (land.train as Train) : null;
  crowd.keepOff = train && ((x, z) => train.push(x, z, 0.7));
  let driver: PlayDriver | null = null;
  const frameCbs = new Set<(dt: number, t: number) => void>();
  const kit: PlayKit = {
    stage,
    world,
    container,
    canvas,
    charScale: CHAR_SCALE,
    crowd,
    emotes,
    fireworks,
    trails,
    steam: (v) => vents.add(v),
    heightAt,
    train,
    get posts() {
      return allPosts();
    },
    solids() {
      const out: ReturnType<PlayKit['solids']> = [];
      for (const kind of BUILDING_KINDS) {
        const s = slots[kind];
        if (s.bld) out.push({ x: s.pos.x, z: s.pos.z, yaw: s.yaw, hw: s.bld.footprint.w / 2, hd: s.bld.footprint.d / 2, h: s.top.y });
      }
      if (slots.stable.bld) out.push({ x: PADDOCK.x, z: PADDOCK.z, yaw: 0, hw: PADDOCK.hw + 0.4, hd: PADDOCK.hd + 0.4, h: 2 });
      return out;
    },
    route: (a, b) => graph.route(a, b),
    avoid(list) {
      parked.length = 0;
      parked.push(...list);
      graph.avoid([...parked, ...clusters(allPosts())]);
    },
    spawnAt: null,
    top: (kind) => (slots[kind].bld ? slots[kind].top : null),
    puff(x, z, size) {
      const p = createPuff(x, heightAt(x, z), z, size, size, Math.floor(x * 7 + z * 13) + 999);
      world.add(p.obj);
      puffs.push(p);
    },
    baba: (on) => void (baba.model.root.visible = on),
    cameraPose: () => ({ position: camera.position.clone(), target: cam.target.clone() }),
  };

  // ---------------------------------------------------------------- animals, and the year's decorations
  const parked: { x: number; z: number; r: number }[] = [];
  const lifeHost: LifeHost = {
    heightAt,
    scale: CHAR_SCALE,
    route: (a, b) => graph.route(a, b),
    free(x, z, r) {
      if (Math.hypot(x, z) < 7 + r) return false;
      for (const p of parked) if (Math.hypot(x - p.x, z - p.z) < p.r + r) return false;
      for (const b of kit.solids()) {
        const ox = x - b.x;
        const oz = z - b.z;
        const c = Math.cos(b.yaw);
        const s = Math.sin(b.yaw);
        if (Math.abs(ox * c - oz * s) < b.hw + r && Math.abs(ox * s + oz * c) < b.hd + r) return false;
      }
      return true;
    },
  };
  const wildlife = createWildlife(lifeHost);
  const seasons = createSeasons(lifeHost);
  world.add(wildlife.root, seasons.root);
  lifeSignals.print = (x, z, yaw, w, l, depth) => trails.stamp(x, z, yaw, w, l, depth);
  // everything small and solid: what always stands there, the ice hole, and this month's decorations
  type Posts = PlayKit['posts'];
  const soft = [wildlife, seasons] as { solids?: Posts }[];
  let posts: Posts = base.solids;
  let postsOf: (Posts | undefined)[] = [];
  const allPosts = (): Posts => {
    if (soft.some((p, i) => p.solids !== postsOf[i])) {
      postsOf = soft.map((p) => p.solids);
      posts = [...base.solids, ...postsOf.flatMap((p) => p ?? [])];
      graph.avoid([...parked, ...clusters(posts)]);
    }
    return posts;
  };
  const lifeState: LifeState = { santa: null, speed: 0, month: 0, mood: 'normal', trouble: null };

  // ---------------------------------------------------------------- frame loop
  let raf = 0;
  let paused = false;
  let cold = !!opts.cold;
  let disposed = false;
  let last = 0;
  let time = 0;
  let fps = 60;
  let firstView = true;
  const minFrame = 1000 / (opts.maxFps ?? 60) + 1;
  /** Milliseconds between two refreshes of the screen, from the shortest of the last few gaps. */
  let refresh = 1000 / 60;
  let shortest = 1e3;
  let gaps = 0;
  let before = 0;
  /** Seconds the last frame took to put together. */
  let busy = 0;
  const atmoState = { focus: new THREE.Vector3(), dawn: 0, snow: 0.7, season: 0.97 };

  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    if (before && now > before) shortest = Math.min(shortest, now - before);
    before = now;
    if (++gaps >= 30) {
      refresh = shortest;
      shortest = 1e3;
      gaps = 0;
    }
    // Every, every second or every third refresh, whichever lands at 60 a second or a little above: skipping by the
    // clock alone gave 48 on a 144 Hz screen and 37 on a 75 Hz one.
    if (last && now - last + refresh < minFrame) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    if (last) auto?.tick((now - last) / 1000, busy);
    last = now;
    fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
    tick(dt);
    busy = (performance.now() - now) / 1000;
  }

  function tick(dt: number): void {
    time += dt;
    const t = time;
    tickMaterials(t);
    const d = driver;
    if (d) {
      d.update(dt, t);
      atmoState.focus.copy(d.focus);
      atmoState.dawn = d.dawn ?? 0;
    } else {
      updateCamera(dt, t);
      atmoState.focus.copy(cam.target);
      atmoState.dawn = 0;
    }
    trails.fill = 26;
    trails.update(dt, atmoState.focus);
    // the calendar turns the sky; jumping back a year (new run, title) is a cut, not a rewind
    const season = d?.month !== undefined ? d.month / 12 : view.month >= 11 ? 0.97 : (view.month + 0.5) / 12;
    atmoState.season = Math.abs(season - atmoState.season) > 0.2 ? season : atmoState.season + (season - atmoState.season) * damp(1.2, dt);
    atmo.update(dt, t, atmoState);
    // Spirit: aurora strength, tree and its star, motes
    spiritLevel += (THREE.MathUtils.clamp(view.spirit, 0, 1) - spiritLevel) * damp(1.5, dt);
    if (auroraMesh) auroraMesh.material.uniforms.uStrength.value *= 0.12 + 1.15 * spiritLevel;
    starGlow.material.color.setRGB(1, 0.86, 0.5).multiplyScalar((0.25 + 0.75 * atmoState.season) * (0.3 + 1.1 * spiritLevel) * (0.85 + 0.15 * Math.sin(t * 2.3)));
    starGlow.scale.setScalar(2.5 + 2.5 * spiritLevel);
    motes.update(t, spiritLevel);
    // a sad bare tree in January, dressed a little more every month, too much of everything for Christmas
    const year = atmoState.season >= 0.95 ? 1 : 0.06 + 0.84 * atmoState.season;
    tree.setDressed(year * (0.72 + 0.28 * spiritLevel) + (year === 1 ? 0.28 : 0));

    land.update?.(dt, t);
    // grass is up from May to September
    land.setSeason?.(THREE.MathUtils.smoothstep(1 - Math.abs(atmoState.season * 12 - 6.3) / 4, 0, 0.75));

    // buildings
    for (const kind of BUILDING_KINDS) {
      const s = slots[kind];
      if (s.bld) {
        if (s.pop < 1) {
          s.pop = Math.min(1, s.pop + dt / 0.85);
          const e = easeOutBack(s.pop);
          const xz = 0.8 + 0.2 * Math.min(1, s.pop * 1.6);
          s.bld.root.scale.set(xz, Math.max(0.001, e), xz);
        }
        for (const v of s.bld.vents ?? []) v.on = s.active;
        s.bld.update(dt, t, { active: s.active });
      }
      for (let i = s.dying.length - 1; i >= 0; i--) {
        const d = s.dying[i];
        d.t += dt / 0.45;
        const k = Math.max(0.001, 1 - d.t);
        d.bld.root.scale.set(1, k * k, 1);
        if (d.t >= 1) {
          disposeBuilding(d.bld);
          s.dying.splice(i, 1);
        }
      }
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      if (!stepPuff(puffs[i], dt)) {
        disposePuff(puffs[i]);
        puffs.splice(i, 1);
      }
    }

    // people, animals
    lifeState.santa = d?.hero?.pos ?? null;
    lifeState.speed = d?.hero?.speed ?? 0;
    lifeState.month = d?.month ?? view.month;
    lifeState.mood = view.mood;
    lifeState.trouble = d?.alarm ?? null;
    wildlife.update(dt, t, lifeState);
    seasons.update(dt, t, lifeState);
    crowd.hero = d?.hero ?? null;
    crowd.update(dt, t, camera);
    emotes.update(dt);
    // the title screen gets a show of its own, out over the ice
    if (!driver && (showClock -= dt) <= 0) {
      showClock = 2.5 + Math.random() * 5;
      const x = (Math.random() - 0.5) * 150;
      const z = -70 - Math.random() * 60;
      for (let i = 0; i < 1 + Math.floor(Math.random() * 3); i++) fireworks.launch(new THREE.Vector3(x + i * 7, heightAt(x, z), z), { h: 34 + Math.random() * 16, size: 1.9, delay: i * 0.35 });
    }
    fireworks.update(dt);
    vents.update(dt, camera);
    santa.model.root.visible = !driver;
    if (!driver && stepWalker(santa, dt, t)) santaNext();
    if (stepWalker(baba, dt, t)) babaNext();
    stepDeer(dt, t);
    fence.visible = hay.visible = !!slots.stable.bld || deer.length > 0;
    if (team) team.update(dt, t, { speed: 0, bank: 0, pitch: 0, boost: false });

    // mood
    const lounge = built('lounge');
    partyLevel += ((view.mood === 'party' ? 1 : 0) - partyLevel) * damp(2, dt);
    if (lounge) party.root.position.copy(partyCentre(lounge)).setY(0);
    else party.root.position.set(0, 0, 12);
    party.update(t, partyLevel);
    raidLevel += ((view.mood === 'raid' ? 1 : 0) - raidLevel) * damp(2.5, dt);
    vanLevel += ((view.heat > 0.6 || view.mood === 'raid' ? 1 : 0) - vanLevel) * damp(2, dt);
    flashers.update(t, raidLevel, vanLevel);
    barrels.visible = view.mood === 'strike';
    if (barrels.visible) fires.forEach((f, i) => f.material.color.setRGB(1, 0.5, 0.15).multiplyScalar(2.2 + 0.8 * Math.sin(t * 13 + i * 2) * Math.sin(t * 7.7 + i)));
    stepDrones(dt, t);
    // a strike or a raid takes the shine off the night
    const dim = view.mood === 'strike' ? 0.82 : view.mood === 'raid' ? 0.9 : 1;
    stage.post.exposure += (dim - stage.post.exposure) * damp(1.5, dt);

    if (!driver) updateHover(t);
    for (const cb of frameCbs) cb(dt, t);
    mirror.around(() => stage.render(dt));
  }

  function start(): void {
    if (raf || paused || cold || disposed || document.hidden) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  }
  function stop(): void {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  const onVisibility = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', onVisibility);

  const offQuality = stage.onQuality(() => {
    shadowBudget();
    for (const a of crowd.agents) a.model.root.traverse((o) => (o.castShadow = crowd.shadows && (o as THREE.Mesh).isMesh));
    crowd.sync(representative(view.elves, ELF_CAP[stage.quality]), false);
  });

  // ---------------------------------------------------------------- API
  const api: WorkshopScene = {
    kit,
    async rehearse(extra, onProgress) {
      const hidden: THREE.Object3D[] = [];
      const culled: THREE.Object3D[] = [];
      world.add(extra);
      extra.position.copy(cam.target);
      // sky, fog and reflections in place first: the shaders depend on them
      atmo.update(1 / 60, time, atmoState);
      try {
        performance.mark('boot:extras');
        if (cold) await stage.compile(onProgress);
        performance.mark('boot:shaders');
        if (disposed) return;
        tick(1 / 60);
        performance.mark('boot:frame');
        stage.scene.traverse((o) => {
          // a light that comes on would change every shader there is
          if (!o.visible && !(o as THREE.Light).isLight) {
            hidden.push(o);
            o.visible = true;
          }
          if (o.frustumCulled) {
            culled.push(o);
            o.frustumCulled = false;
          }
        });
        mirror.around(() => stage.render(0));
      } finally {
        for (const o of hidden) o.visible = false;
        for (const o of culled) o.frustumCulled = true;
        extra.removeFromParent();
        cold = false;
        start();
      }
    },
    onFrame(cb) {
      frameCbs.add(cb);
      return () => frameCbs.delete(cb);
    },
    play(make) {
      driver = null;
      if (make) {
        highlight.visible = false;
        label.style.opacity = '0';
        hovered = null;
        down = null;
        canvas.style.cursor = '';
        driver = make(kit);
      }
    },
    setView(v, now = false) {
      const prevMood = view.mood;
      const prevMonth = view.month;
      const prevDeer = view.reindeer;
      const prevBad = view.badSanta;
      view = { ...v, buildings: v.buildings.map((b) => ({ ...b })), elves: { ...v.elves } };
      const instant = firstView || now;
      syncBuildings(view, instant);
      crowd.sync(representative(view.elves, ELF_CAP[stage.quality]), instant);
      syncDeer(view.reindeer);
      smallShadows();
      if (!!view.badSanta !== santaBad) {
        santaBad = !!view.badSanta;
        const old = santa;
        old.model.root.removeFromParent();
        santa = makeWalker(createSanta({ bad: santaBad }) as Animated<any>, old.pos, 1.5);
        santa.yaw = old.yaw;
        santaNext();
      }
      if (instant || view.month !== prevMonth || view.reindeer !== prevDeer || !!prevBad !== !!view.badSanta) syncDecember();
      if (instant || view.mood !== prevMood) {
        if (!instant) crowd.replan();
        santaNext();
        babaNext();
        if (instant && view.mood !== 'normal') {
          // land straight in the scene, no long walk in a screenshot
          for (const a of crowd.agents) {
            const g = a.goal!;
            a.pos.copy(g.pos);
            a.path = [];
            a.pose = g.pose;
            a.timer = g.stay;
            a.yaw = g.yaw;
          }
        }
        if (instant) {
          for (const w of [santa, baba]) {
            const end = w.path[w.path.length - 1];
            if (end) w.pos.copy(end);
            w.pathI = w.path.length;
            w.pose = w.endPose;
            w.yaw = w.endYaw;
          }
        }
      }
      firstView = false;
    },
    onPick(cb) {
      pickCb = cb;
    },
    focus(kind) {
      applyFocus(kind);
    },
    setPaused(p) {
      paused = p;
      if (p) stop();
      else start();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('wheel', onWheel);
      offQuality();
      label.remove();
      crowd.dispose();
      for (const p of puffs) disposePuff(p);
      for (const s of Object.values(slots)) {
        if (s.bld) disposeBuilding(s.bld);
        for (const d of s.dying) disposeBuilding(d.bld);
        s.proxy.geometry.dispose();
      }
      proxyMat.dispose();
      party.dispose();
      flashers.dispose();
      emotes.dispose();
      fireworks.dispose();
      trails.dispose();
      vents.dispose();
      // per-instance geometry of the base, decor and our own props (kit materials are shared)
      for (const o of [base.root, ...decor, fence, hay, barrels, highlight, motes.obj, starGlow]) {
        o.traverse((m) => (m as THREE.Mesh).geometry?.dispose());
      }
      (fence.material as THREE.Material).dispose();
      (hay.material as THREE.Material).dispose();
      barrelMat.dispose();
      highlight.material.dispose();
      (motes.obj.material as THREE.Material).dispose();
      scene.remove(world);
      mirror.dispose();
      atmo.dispose();
      stage.dispose();
    },
    stats() {
      return { calls: stage.stats.calls, triangles: stage.stats.triangles, elves: crowd.agents.length, fps, quality: stage.quality };
    },
    setQuality(q) {
      stage.setQuality(q);
    },
    setGraphics(g) {
      auto?.set(g);
    },
  };
  start();
  return api;
}
