/**
 * Small effects for the town: construction snow puffs, the hover footprint, party lights, raid
 * flashers, spirit motes, the blacked-out van and the paddock fence. All cheap: points, additive
 * quads and a couple of merged meshes.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { additiveFog, createGlowSprite, createLightCone, createLightPools, getGlowTexture } from '../render';

const TAU = Math.PI * 2;

function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else mat?.dispose();
  });
}

// ------------------------------------------------------------------ glow points

/** Many small glowing dots in one draw call (vertex colours, additive). */
export function glowPoints(n: number, size: number): THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const m = additiveFog(
    new THREE.PointsMaterial({
      size,
      map: getGlowTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      toneMapped: false,
    }),
  );
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.renderOrder = 15;
  return p;
}

// ------------------------------------------------------------------ snow puff

export interface Puff {
  obj: THREE.Points;
  age: number;
  life: number;
  vel: Float32Array;
}

/** A burst of snow round a footprint (construction pop). */
export function createPuff(x: number, y: number, z: number, w: number, d: number, seed: number): Puff {
  const n = 60;
  const pos = new Float32Array(n * 3);
  const vel = new Float32Array(n * 3);
  let s = (seed * 9301 + 49297) % 233280;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < n; i++) {
    const side = i % 4;
    const u = rnd() * 2 - 1;
    const px = side < 2 ? u * w * 0.5 : (side === 2 ? -1 : 1) * w * 0.5;
    const pz = side < 2 ? (side === 0 ? -1 : 1) * d * 0.5 : u * d * 0.5;
    pos.set([x + px, y + 0.4 + rnd() * 1.5, z + pz], i * 3);
    const len = Math.hypot(px, pz) || 1;
    const sp = 3 + rnd() * 7;
    vel.set([(px / len) * sp, 2 + rnd() * 6, (pz / len) * sp], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.PointsMaterial({
    size: 6,
    map: getGlowTexture(),
    color: new THREE.Color(0xdfe9f5),
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const obj = new THREE.Points(g, m);
  obj.frustumCulled = false;
  obj.renderOrder = 16;
  return { obj, age: 0, life: 2.0, vel };
}

/** Returns false when the puff is spent. */
export function stepPuff(p: Puff, dt: number): boolean {
  p.age += dt;
  const pos = p.obj.geometry.attributes.position as THREE.BufferAttribute;
  const a = pos.array as Float32Array;
  const drag = Math.exp(-dt * 2.2);
  for (let i = 0; i < a.length; i += 3) {
    p.vel[i] *= drag;
    p.vel[i + 2] *= drag;
    p.vel[i + 1] = p.vel[i + 1] * drag - 1.2 * dt;
    a[i] += p.vel[i] * dt;
    a[i + 1] = Math.max(0.2, a[i + 1] + p.vel[i + 1] * dt);
    a[i + 2] += p.vel[i + 2] * dt;
  }
  pos.needsUpdate = true;
  const k = p.age / p.life;
  const m = p.obj.material as THREE.PointsMaterial;
  m.opacity = 0.95 * Math.max(0, 1 - k) ** 1.5;
  m.size = 6 + k * 7;
  return p.age < p.life;
}

export function disposePuff(p: Puff): void {
  p.obj.removeFromParent();
  p.obj.geometry.dispose();
  (p.obj.material as THREE.Material).dispose();
}

// ------------------------------------------------------------------ hover footprint

const HL_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
uniform vec2 uSize;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * uSize;
  vec2 q = abs(p) - (uSize * 0.5 - 1.6) + 1.5;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 1.5;
  float edge = exp(-abs(d) * 1.6) * (0.8 + 0.2 * sin(uTime * 4.0));
  float fill = d < 0.0 ? 0.1 : 0.0;
  gl_FragColor = vec4(uColor * (edge * 1.8 + fill), 1.0);
}`;

export function createHighlight(): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const g = new THREE.PlaneGeometry(1, 1);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0xf2b441) }, uTime: { value: 0 }, uSize: { value: new THREE.Vector2(16, 16) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: HL_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 6;
  mesh.visible = false;
  mesh.name = 'hover';
  return mesh;
}

// ------------------------------------------------------------------ party rig

export interface PartyRig {
  root: THREE.Group;
  update(t: number, level: number): void;
  dispose(): void;
}

const PARTY_COLS = [0xff3d81, 0x3df2ff, 0xf2b441, 0x35e07a, 0xc2182b, 0x9b6bff];

/** Bunting of bulbs, sweeping disco beams and pulsing coloured pools round `centre`. */
export function createPartyRig(centre: THREE.Vector3): PartyRig {
  const root = new THREE.Group();
  root.position.copy(centre);
  root.name = 'party';
  const lines = 4;
  const per = 18;
  const R = 8.5;
  const bulbs = glowPoints(lines * per, 1.6);
  const pos = bulbs.geometry.attributes.position.array as Float32Array;
  const base: THREE.Color[] = [];
  for (let l = 0; l < lines; l++) {
    const a0 = (l / lines) * TAU;
    // each string runs from a pole to the mast in the middle
    const x0 = Math.cos(a0) * R, z0 = Math.sin(a0) * R;
    for (let i = 0; i < per; i++) {
      const u = i / (per - 1);
      const k = l * per + i;
      pos[k * 3] = x0 * (1 - u);
      pos[k * 3 + 1] = 6.2 + u * 3 - Math.sin(u * Math.PI) * 1.4;
      pos[k * 3 + 2] = z0 * (1 - u);
      base.push(new THREE.Color(PARTY_COLS[(k * 5) % PARTY_COLS.length]));
    }
  }
  root.add(bulbs);
  const poleGeo = new THREE.CylinderGeometry(0.12, 0.14, 6.4, 6);
  poleGeo.translate(0, 3.2, 0);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.8 });
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, lines + 1);
  const m4 = new THREE.Matrix4();
  for (let l = 0; l < lines; l++) {
    const a0 = (l / lines) * TAU;
    poles.setMatrixAt(l, m4.makeTranslation(Math.cos(a0) * R, 0, Math.sin(a0) * R));
  }
  poles.setMatrixAt(lines, m4.makeScale(1, 1.45, 1));
  poles.castShadow = true;
  root.add(poles);
  const ball = createGlowSprite({ color: 0xffffff, size: 2.6, intensity: 2.4 });
  ball.position.set(0, 9.4, 0);
  root.add(ball);
  const beams: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  for (let i = 0; i < 4; i++) {
    const c = createLightCone({ color: PARTY_COLS[i], length: 18, radius: 3.4, startRadius: 0.15, intensity: 0.9, falloff: 1.1 });
    c.position.set(0, 9.4, 0);
    c.rotation.order = 'YXZ';
    root.add(c);
    beams.push(c);
  }
  const pools = createLightPools(
    PARTY_COLS.slice(0, 5).map((col, i) => ({ x: Math.cos(i * 1.3) * 4.5, z: Math.sin(i * 1.3) * 4.5, radius: 5.5, color: col, intensity: 1.3 })),
    { intensity: 0.9 },
  );
  root.add(pools);
  const colAttr = bulbs.geometry.attributes.color as THREE.BufferAttribute;
  const tmpC = new THREE.Color();
  return {
    root,
    update(t, level) {
      root.visible = level > 0.01;
      if (!root.visible) return;
      for (let k = 0; k < base.length; k++) {
        const on = 0.5 + 0.5 * Math.sin(t * 5 + k * 0.9);
        tmpC.copy(base[k]).multiplyScalar(level * (1.2 + 2.4 * on));
        colAttr.setXYZ(k, tmpC.r, tmpC.g, tmpC.b);
      }
      colAttr.needsUpdate = true;
      beams.forEach((b, i) => {
        b.rotation.x = 0.7 + 0.3 * Math.sin(t * 1.3 + i);
        b.rotation.y = t * (0.9 + i * 0.23) + i * 1.6;
        b.material.uniforms.uIntensity.value = 0.9 * level;
      });
      (pools.material as THREE.MeshBasicMaterial).color.setScalar(level * (0.75 + 0.45 * Math.sin(t * 6)));
      ball.material.rotation = t;
    },
    dispose() {
      disposeTree(root);
    },
  };
}

// ------------------------------------------------------------------ raid flashers + van

export interface Flashers {
  root: THREE.Group;
  update(t: number, raid: number, van: number): void;
  dispose(): void;
}

function vanGeometry(): { body: THREE.BufferGeometry; glow: THREE.BufferGeometry } {
  const parts: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    parts.push(g);
  };
  box(2.3, 1.9, 4.6, 0, 1.55, -0.4);
  box(2.2, 1.1, 1.4, 0, 1.15, 2.6);
  box(2.1, 0.7, 0.9, 0, 1.95, 2.2); // windscreen slope block
  for (const sx of [-1, 1])
    for (const z of [-1.7, 2.0]) {
      const w = new THREE.CylinderGeometry(0.48, 0.48, 0.36, 12);
      w.rotateZ(Math.PI / 2);
      w.translate(sx * 1.05, 0.48, z);
      parts.push(w);
    }
  const body = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!;
  parts.forEach((p) => p.dispose());
  const gl: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    const h = new THREE.BoxGeometry(0.45, 0.22, 0.06);
    h.translate(sx * 0.75, 1.25, 3.32);
    gl.push(h);
  }
  const glow = mergeGeometries(gl)!;
  gl.forEach((p) => p.dispose());
  return { body, glow };
}

/** Red and blue flashers at the gate plus the unmarked van. */
export function createFlashers(gate: THREE.Vector3, heightAt: (x: number, z: number) => number): Flashers {
  const root = new THREE.Group();
  root.name = 'raid-flashers';
  const v = vanGeometry();
  const van = new THREE.Group();
  const body = new THREE.Mesh(v.body, new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.3, metalness: 0.6 }));
  body.castShadow = true;
  const lamps = new THREE.Mesh(v.glow, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff2c8).multiplyScalar(3), toneMapped: false }));
  van.add(body, lamps);
  const vx = gate.x + 3.5;
  const vz = gate.z - 2;
  van.position.set(vx, heightAt(vx, vz), vz);
  van.rotation.y = Math.PI + 0.55;
  root.add(van);
  const beams = createLightCone({ color: 0xfff2c8, length: 14, radius: 3, startRadius: 0.3, intensity: 0.35 });
  beams.position.set(0, 1.25, 3.4);
  beams.rotation.x = -Math.PI / 2 - 0.1;
  van.add(beams);

  const red = new THREE.Color(0xff2030);
  const blue = new THREE.Color(0x2a6aff);
  const flash: THREE.Sprite[] = [];
  const spots: [number, number][] = [[-5, -2], [5, 0], [-2, 3], [2, -4], [0, 6]];
  spots.forEach(([x, z], i) => {
    const s = createGlowSprite({ color: i % 2 ? blue : red, size: 9, intensity: 2.6 });
    s.position.set(gate.x + x, 3.4, gate.z + z);
    root.add(s);
    flash.push(s);
  });
  const pools = createLightPools(
    spots.map(([x, z], i) => ({ x: gate.x + x, z: gate.z + z - 6, radius: 10, color: i % 2 ? blue : red, intensity: 1.5 })),
    { intensity: 1 },
  );
  root.add(pools);
  const vanLight = createGlowSprite({ color: red, size: 3, intensity: 2.2 });
  vanLight.position.set(0, 2.8, 1.6);
  van.add(vanLight);
  return {
    root,
    update(t, raid, vanLevel) {
      root.visible = raid > 0.01 || vanLevel > 0.01;
      const phase = (t * 1.6) % 1;
      const redOn = phase < 0.5 && (phase * 8) % 1 < 0.6;
      const blueOn = phase >= 0.5 && (phase * 8) % 1 < 0.6;
      flash.forEach((s, i) => {
        const isRed = i % 2 === 0;
        s.visible = raid > 0.01 && (isRed ? redOn : blueOn);
        s.material.color.copy(isRed ? red : blue).multiplyScalar(2.6 * raid);
      });
      pools.visible = raid > 0.01;
      (pools.material as THREE.MeshBasicMaterial).color.setScalar(raid * (redOn || blueOn ? 1 : 0.2));
      vanLight.visible = raid > 0.01 && Math.sin(t * 20) > 0;
      beams.material.uniforms.uIntensity.value = 0.3 * Math.max(raid, vanLevel);
    },
    dispose() {
      disposeTree(root);
    },
  };
}

// ------------------------------------------------------------------ spirit motes

export interface Motes {
  obj: THREE.Points;
  update(t: number, spirit: number): void;
}

/** Golden motes spiralling up the giant tree; how many and how bright follow Spirit. */
export function createMotes(n: number): Motes {
  const p = glowPoints(n, 0.9);
  const pos = p.geometry.attributes.position as THREE.BufferAttribute;
  const col = p.geometry.attributes.color as THREE.BufferAttribute;
  const seeds = Array.from({ length: n }, (_, i) => [(i * 0.618) % 1, ((i * 0.381) % 1) * TAU, 0.6 + ((i * 0.733) % 1) * 0.8]);
  const gold = new THREE.Color(0xffd27a);
  const cyan = new THREE.Color(0x9ff6ff);
  const c = new THREE.Color();
  return {
    obj: p,
    update(t, spirit) {
      const live = Math.round(n * Math.min(1, spirit * 1.1));
      p.geometry.setDrawRange(0, live);
      p.visible = live > 0;
      for (let i = 0; i < live; i++) {
        const [ph, a0, sp] = seeds[i];
        const u = (ph + t * 0.04 * sp) % 1;
        const y = 1 + u * 22;
        const r = 8 * (1 - u * 0.7) + 1.5 * Math.sin(t * 0.7 + i);
        const a = a0 + t * 0.35 * sp + u * 4;
        pos.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r);
        const fade = Math.sin(u * Math.PI);
        c.copy(i % 4 === 0 ? cyan : gold).multiplyScalar(fade * (0.8 + 2.2 * spirit));
        col.setXYZ(i, c.r, c.g, c.b);
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
    },
  };
}

// ------------------------------------------------------------------ paddock fence

export function createFence(hw: number, hd: number, heightAt: (x: number, z: number) => number, cx: number, cz: number): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const post = (x: number, z: number) => {
    const g = new THREE.BoxGeometry(0.24, 1.6, 0.24);
    g.translate(x, heightAt(cx + x, cz + z) + 0.65, z);
    parts.push(g);
  };
  const rail = (x0: number, z0: number, x1: number, z1: number, y: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const g = new THREE.BoxGeometry(0.12, 0.14, len);
    g.rotateY(Math.atan2(x1 - x0, z1 - z0));
    g.translate((x0 + x1) / 2, heightAt(cx + (x0 + x1) / 2, cz + (z0 + z1) / 2) + y, (z0 + z1) / 2);
    parts.push(g);
  };
  const corners: [number, number][] = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
  for (let k = 0; k < 4; k++) {
    const [x0, z0] = corners[k];
    const [x1, z1] = corners[(k + 1) % 4];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const nPosts = Math.max(2, Math.round(len / 2.5));
    for (let i = 0; i < nPosts; i++) {
      const u = i / nPosts;
      post(x0 + (x1 - x0) * u, z0 + (z1 - z0) * u);
    }
    if (k === 2) {
      // a gate gap in the front side
      for (const y of [0.6, 1.15]) {
        rail(x0, z0, 1.6, z1, y);
        rail(-1.6, z0, x1, z1, y);
      }
    } else for (const y of [0.6, 1.15]) rail(x0, z0, x1, z1, y);
  }
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
  parts.forEach((p) => p.dispose());
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.85 }));
  mesh.position.set(cx, 0, cz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'paddock-fence';
  return mesh;
}

export { disposeTree };
