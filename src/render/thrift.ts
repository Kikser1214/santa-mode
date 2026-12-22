/**
 * Two things three.js does every frame that this game does not need.
 *
 * 1. three.js keeps one current shader per material. When a plain mesh, an instanced one and a skinned one share a material,
 * every change from one to the other makes it work out the shader again: in the town that was 75 times a frame, a fifth of
 * all script time. Here each kind of mesh gets a twin of the material. A twin is not a copy: it reads everything from the
 * original through the prototype, so colours, textures and patches changed there show at once.
 */
import * as THREE from 'three';

interface Family {
  /** The kind of mesh that uses the original itself. */
  first: number;
  twins: Map<number, THREE.Material>;
}

function kind(m: THREE.Material, g: THREE.BufferGeometry, o: THREE.Object3D): number {
  const mesh = o as THREE.InstancedMesh & THREE.SkinnedMesh;
  const lit = m as THREE.MeshPhysicalMaterial;
  const morph = g.morphAttributes;
  let k = 0;
  if (mesh.isInstancedMesh) k |= mesh.instanceColor ? 3 : 1;
  if (mesh.isSkinnedMesh) k |= 4;
  if (m.vertexColors && g.attributes.color?.itemSize === 4) k |= 8;
  if (g.attributes.tangent && (lit.normalMap || lit.anisotropy > 0)) k |= 16;
  const list = morph.position ?? morph.normal ?? morph.color;
  if (list) k |= (morph.position ? 32 : 0) | (morph.normal ? 64 : 0) | (morph.color ? 128 : 0) | (list.length << 8);
  return k;
}

function twinOf(m: THREE.Material): THREE.Material {
  const twin = Object.create(m) as THREE.Material;
  // a name of its own, so the renderer sorts it and never takes it for the original
  Object.defineProperty(twin, 'id', { value: new THREE.Material().id });
  Object.defineProperty(twin, 'uuid', { value: THREE.MathUtils.generateUUID() });
  // and its own list of who wants to know when it goes
  Object.defineProperty(twin, '_listeners', { value: undefined, writable: true });
  m.addEventListener('dispose', () => twin.dispatchEvent({ type: 'dispose' }));
  return twin;
}

/**
 * 2. It moves every bone and every part of things nobody can see: props of other months, planes that are asleep. A third
 * of the town and half of the city is hidden at any time. Hidden children are left alone until they show again.
 */
THREE.Object3D.prototype.updateMatrixWorld = function (this: THREE.Object3D, force?: boolean) {
  if (this.matrixAutoUpdate) this.updateMatrix();
  if (this.matrixWorldNeedsUpdate || force) {
    if (this.matrixWorldAutoUpdate) {
      if (this.parent === null) this.matrixWorld.copy(this.matrix);
      else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
    }
    this.matrixWorldNeedsUpdate = false;
    force = true;
  }
  for (const c of this.children) {
    if (c.visible) c.updateMatrixWorld(force);
    else c.matrixWorldNeedsUpdate = true;
  }
};

export function installTwins(renderer: THREE.WebGLRenderer): void {
  const families = new WeakMap<THREE.Material, Family>();
  const draw = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    let use = material;
    // hand-written shaders are used by one kind of mesh each, and carry a flag that is written back
    if (!(material as THREE.ShaderMaterial).isShaderMaterial) {
      const k = kind(material, geometry, object);
      const f = families.get(material);
      if (!f) families.set(material, { first: k, twins: new Map() });
      else if (k !== f.first) {
        use = f.twins.get(k)!;
        if (!use) f.twins.set(k, (use = twinOf(material)));
      }
    }
    draw.call(renderer, camera, scene, geometry, use, object, group);
  };
}
