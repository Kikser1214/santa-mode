/** The van, the sleigh dock and the gift bench: part of the town whether or not somebody is playing. */
import * as THREE from 'three';
import { createGiftBench, createSleighDock, createVan } from '../assets/tycoon';
import { BENCH, BENCH_YAW, PARKED, SLEIGH, SLEIGH_YAW, VAN, VAN_YAW, type P2 } from '../sim';
import type { PlayKit, WorkshopScene } from '../workshop';

export interface TownProps {
  van: { open: number; busy: number; drop(): THREE.Vector3 };
  dock: { fill: number; drop(): THREE.Vector3 };
  bench: { shown: boolean; running: boolean; stack(): THREE.Vector3; chute(): THREE.Vector3 };
  solids(): ReturnType<PlayKit['solids']>;
}

export function mountProps(scene: WorkshopScene): TownProps {
  const kit = scene.kit;
  const K = kit.charScale;
  const put = (root: THREE.Object3D, at: P2, yaw: number, k: number) => {
    root.position.set(at[0], kit.heightAt(at[0], at[1]), at[1]);
    root.rotation.y = yaw;
    root.scale.setScalar(k);
    kit.world.add(root);
    root.updateMatrixWorld(true);
  };
  const van = createVan();
  const dock = createSleighDock();
  const bench = createGiftBench();
  put(van.root, VAN, VAN_YAW, K * 0.92);
  put(dock.root, SLEIGH, SLEIGH_YAW, K);
  put(bench.root, BENCH, BENCH_YAW, K);
  const world = (a: THREE.Object3D) => a.getWorldPosition(new THREE.Vector3());
  kit.avoid(PARKED);
  let open = 0;
  let pop = 0;
  const p: TownProps = {
    van: { open: 0.25, busy: 0, drop: () => world(van.anchors!.drop) },
    dock: { fill: 0, drop: () => world(dock.anchors!.drop) },
    bench: { shown: false, running: false, stack: () => world(bench.anchors!.stack), chute: () => world(bench.anchors!.chute) },
    solids() {
      const out: ReturnType<PlayKit['solids']> = [
        { x: VAN[0], z: VAN[1], yaw: VAN_YAW, hw: 1.15 * K, hd: 2.3 * K, h: 5 },
        { x: SLEIGH[0], z: SLEIGH[1], yaw: SLEIGH_YAW, hw: 2.2 * K, hd: 1.3 * K, h: 4 },
      ];
      if (p.bench.shown) out.push({ x: BENCH[0], z: BENCH[1], yaw: BENCH_YAW, hw: 1.5 * K, hd: 0.7 * K, h: 3 });
      return out;
    },
  };
  scene.onFrame((dt, t) => {
    open += (p.van.open - open) * Math.min(1, dt * 7);
    van.update(dt, t, { open, busy: p.van.busy });
    dock.update(dt, t, { fill: p.dock.fill });
    pop += ((p.bench.shown ? 1 : 0) - pop) * Math.min(1, dt * 9);
    bench.root.visible = pop > 0.02;
    bench.root.scale.setScalar(K * Math.max(0.01, pop));
    if (bench.root.visible) bench.update(dt, t, { running: p.bench.running });
  });
  return p;
}
