import * as THREE from 'three';
import type { Animated } from './model';

/** Grey-box stand-ins used until the real asset lands. Asset agents delete their uses of this. */
export function blockout(w: number, h: number, d: number, color: number, y = 0): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.8 }),
  );
  m.position.y = y + h / 2;
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return g;
}

export function still<S>(root: THREE.Group, anchors?: Record<string, THREE.Object3D>): Animated<S> {
  return { root, update() {}, anchors };
}

export function anchor(parent: THREE.Object3D, x: number, y: number, z: number): THREE.Object3D {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
