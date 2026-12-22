/** All the animals of the town. */
import * as THREE from 'three';
import type { Animated, ShowcaseItem } from '../../core/model';
import { hasModel, model } from '../../models';
import { CRITTERS, createCritters } from './critters';
import { createDogBody, POSES, type DogPose } from './dog-body';
import { createDog } from './dog';
import { createFlurry } from './flurry';
import { RESERVED } from './shared';
import type { LifeHost, LifePart } from './types';

export const ANIMAL_MODELS: readonly string[] = ['life_dog', CRITTERS];

export function createWildlife(host: LifeHost): LifePart {
  const root = new THREE.Group();
  root.name = 'wildlife';
  const flurry = createFlurry();
  const dog = createDog(host, flurry);
  root.add(dog.root, flurry.mesh);
  const zoo = hasModel(CRITTERS) ? createCritters(host, flurry) : null;
  if (zoo) root.add(zoo.mesh, iceHole(host));
  if (import.meta.env.DEV) (window as unknown as { __life?: unknown }).__life = { dog, zoo };
  return {
    root,
    // the rim of ice blocks round the hole; the animals themselves get out of the way
    solids: zoo ? [{ x: RESERVED[0].x, z: RESERVED[0].z, r: HOLE_R * host.scale * HOLE_SCALE }] : [],
    update(dt, t, state) {
      dog.update(dt, t, state);
      zoo?.update(dt, t, state, dog.pos);
      flurry.update(dt);
    },
  };
}

/** Drawn this much larger than the characters' scale, and the outside of its rim in the model. */
const HOLE_SCALE = 1.25;
const HOLE_R = 0.97;

/** The seal's front door. */
function iceHole(host: LifeHost): THREE.Group {
  const { x, z } = RESERVED[0];
  const g = model(CRITTERS, 'hole');
  g.position.set(x, host.heightAt(x, z), z);
  g.scale.setScalar(host.scale * HOLE_SCALE);
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.castShadow = m.receiveShadow = true;
  });
  return g;
}

/** One dog in every pose and at every speed, side by side. */
function dogShow(state?: string): Animated {
  const root = new THREE.Group();
  const list: [DogPose, number][] =
    state === 'run' ? [['stand', 0.4], ['stand', 0.9], ['stand', 1.8], ['stand', 3], ['stand', 6.5]] : (Object.keys(POSES).filter((p) => p !== 'trot' && p !== 'gallop') as DogPose[]).map((p) => [p, 0]);
  const dogs = list.map(([pose, speed], i) => {
    const d = createDogBody();
    d.motion.pose = pose;
    d.motion.speed = speed;
    const cols = Math.ceil(Math.sqrt(list.length * 1.4));
    d.root.position.set(((i % cols) - (cols - 1) / 2) * 2, 0, Math.floor(i / cols) * 2.6 - 2.4);
    d.root.rotation.y = state === 'run' ? 1.2 : 0.6;
    root.add(d.root);
    return d;
  });
  return {
    root,
    update(dt, t) {
      for (const d of dogs) {
        d.motion.busy = 1;
        d.motion.barkAt = t * 2.7;
        d.update(dt, t);
      }
    },
  };
}

export const animalShowcase: ShowcaseItem[] = [
  { name: 'dog', create: () => dogShow(), note: 'every pose' },
  { name: 'dog-run', create: () => dogShow('run'), note: 'walk to gallop' },
];
