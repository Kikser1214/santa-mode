/**
 * One of everything that only turns up while playing, drawn once behind the loading screen. The first time
 * the graphics card meets a material, a mesh or a texture costs a freeze: better here than after PLAY or
 * at the moment the Humbug walks in.
 */
import * as THREE from 'three';
import type { Animated } from '../core/model';
import { createAlien, createDrone, createElf, createHumbug, createMrsClaus, createUfo } from '../assets/cast';
import { createReindeer, createSanta } from '../assets/hero';
import { createCashPile, createVisitor, type VisitorKind } from '../assets/tycoon';
import { texturesReady } from '../models';
import type { WorkshopScene } from '../workshop';
import { PadView, TownFx, createArrows } from './fx';
import { seeThrough } from './ghost';

/** Never disposed: a shader program is thrown away with the last material that uses it. */
let kept: THREE.Group | null = null;

export async function rehearse(scene: WorkshopScene, onProgress?: (k: number) => void): Promise<void> {
  if (kept) return;
  const g = new THREE.Group();
  g.name = 'rehearsal';
  const o = new THREE.Vector3();
  const add = (a: Animated<any>, state?: unknown) => {
    a.update(0.016, 0, state);
    g.add(a.root);
  };
  for (const bad of [false, true]) {
    const s = createSanta({ bad }) as Animated<any>;
    s.update(0.016, 0, undefined);
    seeThrough(s.root);
    g.add(s.root);
  }
  add(createHumbug() as Animated<any>);
  add(createAlien() as Animated<any>);
  add(createMrsClaus() as Animated<any>);
  add(createElf({ seed: 77 }) as Animated<any>);
  add(createDrone() as Animated<any>);
  add(createUfo() as Animated<any>, { beam: true, hurt: 0.8 });
  for (const kind of ['suit', 'kol', 'lawyer', 'hoodie'] as VisitorKind[]) add(createVisitor(kind) as Animated<any>);
  add(createReindeer({ light: false }) as Animated<any>);
  g.add(createCashPile(2));

  const fx = new TownFx();
  fx.fly('gift', o, o);
  fx.fly('coin', o, o);
  fx.burst(o, 2, [0xffffff]);
  fx.kick(o, 0, 0, 2);
  fx.assemble(o, 1, 1);
  fx.snowballs = [{ pos: o }];
  fx.draw(0.001, 0, () => {});
  const pad = new PadView(0, 0, 0);
  pad.set('ELF', '$5', 0.5, 'gold');
  pad.update(0.2, 0, 1);
  g.add(fx.root, pad.root, ...createArrows().root);

  kept = g;
  await texturesReady();
  await scene.rehearse(g, onProgress);
}
