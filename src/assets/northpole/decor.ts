/**
 * Set dressing the scenes place by name: the giant plaza tree, the Pole itself, the launch runway
 * and small props. The models are art/world_decor.py, art/world_tree.py and art/world_props.py.
 */
import * as THREE from 'three';
import { nodes, parts } from '../../models';
import { at, Batch, extras, fromBlender, Sets, tuples, twinkleMaterial } from './world';

const now = () => (typeof performance !== 'undefined' ? performance.now() / 1000 : 0);
const I = new THREE.Matrix4();
const XMAS = [0xff3b30, 0xffc46b, 0x35e07a, 0x5aa0ff, 0xffe9b0, 0xff3d81];

/** The plaza tree. `setDressed(0)` is the sad tree of a broke company, `setDressed(1)` is too much. */
export interface GiantTree extends THREE.Group {
  setDressed(k: number): void;
}

function from(name: string, list: [file: string, node: string, m?: THREE.Matrix4][]): THREE.Group {
  const b = new Batch();
  for (const [file, node, m] of list) b.put(file, node, m ?? I);
  return b.build(name);
}

// ------------------------------------------------------------------ the giant tree

const STEPS = 8;

function buildGiantTree(): GiantTree {
  const root = new THREE.Group() as GiantTree;
  root.name = 'giant-tree';
  const F = 'world_tree';
  const body = new Sets();
  const stepOf = (n: string) => Number(/_s(\d+)$/.exec(n)?.[1] ?? 0);
  for (const n of nodes(F)) if (!n.startsWith('star')) body.put(F, n, I, stepOf(n));
  root.add(body.build('tree'));

  const ex = extras(F, 'trunk_s0');
  // bulbs: three strings that breathe on their own rhythm, every bulb twinkling
  const bulbs = tuples(ex.bulbs, 4);
  const bulbSteps = tuples(ex.bulb_steps, 1).map((v) => v[0]);
  const ball = new THREE.OctahedronGeometry(0.15, 0);
  ball.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ball.attributes.position.count * 3).fill(1), 3));
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  const strings: THREE.InstancedMesh[] = [];
  for (let i = 0; i < 3; i++) {
    const mine = bulbs.filter((_, k) => k % 3 === i);
    const mat = twinkleMaterial(1);
    const mesh = new THREE.InstancedMesh(ball, mat, Math.max(1, mine.length));
    mine.forEach(([x, y, z, ci], k) => {
      const p = fromBlender(x, y, z);
      mesh.setMatrixAt(k, m.makeTranslation(p.x, p.y, p.z));
      mesh.setColorAt(k, c.set(XMAS[ci % XMAS.length]));
    });
    mesh.name = `lights-${i}`;
    mesh.frustumCulled = false;
    // the colour is set afresh every frame: whoever dims the tree multiplies it afterwards
    mesh.onBeforeRender = () => {
      const t = now();
      mat.color.setScalar(5.2 * (0.7 + 0.3 * Math.sin(t * (1.1 + i * 0.37) + i * 2.1) + (Math.sin(t * 7.3 + i * 1.9) > 0.92 ? 0.25 : 0)));
    };
    strings.push(mesh);
    root.add(mesh);
  }
  // glass baubles
  const baubles = tuples(ex.baubles, 5);
  const baubleSteps = tuples(ex.bauble_steps, 1).map((v) => v[0]);
  const glass = new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0.3, envMapIntensity: 1.6 });
  const orbs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), glass, Math.max(1, baubles.length));
  baubles.forEach(([x, y, z, r, rgb], k) => {
    const p = fromBlender(x, y, z);
    orbs.setMatrixAt(k, m.makeScale(r, r, r).setPosition(p));
    orbs.setColorAt(k, c.set(rgb));
  });
  orbs.name = 'baubles';
  orbs.frustumCulled = false;
  orbs.receiveShadow = true;
  root.add(orbs);
  // the star, on a pivot at its foot so it can hang crooked
  const sa = tuples(ex.star_at, 3)[0] ?? [0, 0, 21.45];
  const pivot = new THREE.Group();
  pivot.position.copy(fromBlender(sa[0], sa[1], sa[2] - 1.3));
  const star = new THREE.Group();
  star.position.y = 1.3;
  for (const p of parts(F, 'star_s0')) {
    const mesh = new THREE.Mesh(p.geometry, p.material);
    mesh.castShadow = !p.material.userData.noShadow;
    star.add(mesh);
  }
  pivot.add(star);
  root.add(pivot);

  let shown = -1;
  root.setDressed = (k: number) => {
    const v = Math.min(1, Math.max(0, k));
    const s = Math.round(v * STEPS);
    pivot.rotation.z = (1 - v) * (1 - v) * 0.62;
    pivot.rotation.x = (1 - v) * 0.12;
    star.scale.setScalar(0.72 + 0.4 * v);
    if (s === shown) return;
    shown = s;
    for (let i = 0; i <= STEPS; i++) body.show(i, i <= s);
    const nb = bulbSteps[s] ?? bulbs.length;
    strings.forEach((mesh, i) => (mesh.count = Math.max(0, Math.ceil((nb - i) / 3))));
    orbs.count = baubleSteps[s] ?? baubles.length;
  };
  root.setDressed(0.62);
  return root;
}

// ------------------------------------------------------------------ small things

function buildCrateStack(seed: number): THREE.Group {
  const P = 'world_props';
  if (seed % 2 === 0)
    return from('crate-stack', [
      [P, 'crate_stack'],
      [P, 'barrel', at(1.9, 0, 0.7, 0.4)],
      [P, 'sacks', at(-1.9, 0, 0.9, 1.1)],
    ]);
  return from('crate-stack', [
    [P, 'crate_stack', at(0, 0, 0, 2.2)],
    [P, 'crate_open', at(2.0, 0, 0.4, 0.5)],
    [P, 'pallet', at(-2.1, 0, 0.6, 0.2)],
    [P, 'barrel_down', at(0.4, 0, 2.0, 1.3)],
  ]);
}

function buildRunway(): THREE.Group {
  const root = from('runway', [['world_decor', 'runway']]);
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const p = parts('world_decor', `runway_chase${i}`)[0];
    const mesh = new THREE.Mesh(p.geometry, mat);
    mesh.name = `chase-${i}`;
    mesh.onBeforeRender = () => {
      const ph = Math.floor(now() * 4) % 3;
      mat.color.setScalar(ph === i ? 3.2 : 0.9);
    };
    root.add(mesh);
  }
  return root;
}

// ------------------------------------------------------------------ entry

export type DecorName = 'giant-tree' | 'candy-cane' | 'pole-sign' | 'crate-stack' | 'igloo' | 'lamp-post' | 'gift-pile' | 'runway';

export function buildDecor(kind: DecorName, seed: number): THREE.Group {
  const D = 'world_decor';
  switch (kind) {
    case 'giant-tree':
      return buildGiantTree();
    case 'candy-cane':
      return from('candy-cane', [[D, seed % 2 ? 'candy_cane_b' : 'candy_cane_a']]);
    case 'pole-sign':
      return from('pole-sign', [[D, 'pole_sign']]);
    case 'crate-stack':
      return buildCrateStack(seed);
    case 'igloo':
      return from('igloo', [[D, 'igloo']]);
    case 'lamp-post':
      return from('lamp-post', [[D, seed % 2 ? 'lamp_post_b' : 'lamp_post']]);
    case 'gift-pile':
      return from('gift-pile', [[D, seed % 2 ? 'gift_pile_b' : 'gift_pile_a']]);
    case 'runway':
      return buildRunway();
  }
}
