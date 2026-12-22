/** Behind the tree or a roof Santa still shows, as a flat red shape. */
import * as THREE from 'three';

/** Drawn after the world and before himself, only where something is in front of him. */
export function seeThrough(root: THREE.Object3D): void {
  const ghost = new THREE.MeshBasicMaterial({ color: 0xff4a5c, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false, toneMapped: false });
  const bodies: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !(m.material as THREE.Material).transparent) bodies.push(m);
  });
  for (const m of bodies) {
    m.renderOrder = 2;
    const sk = m as THREE.SkinnedMesh;
    let g: THREE.Mesh;
    if (sk.isSkinnedMesh) {
      const c = new THREE.SkinnedMesh(m.geometry, ghost);
      c.bindMode = sk.bindMode;
      c.bind(sk.skeleton, sk.bindMatrix);
      g = c;
    } else g = new THREE.Mesh(m.geometry, ghost);
    g.renderOrder = 1;
    g.frustumCulled = false;
    g.castShadow = g.receiveShadow = false;
    m.add(g);
  }
}
