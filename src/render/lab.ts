/**
 * look.html?lab=windows|snow|smoke : one effect at a time, close enough to criticise.
 *   &season=0..1 or &dawn=0..1   &preset=   &dist=  &elev=  &angle=  &quality=   &dim=0..1 (windows)   &t= (freeze the light)
 */
import * as THREE from 'three';
import { loadModels, instances, surface, tickMaterials } from '../models';
import { createAtmosphere, createSmoke, createSnowGround, createStage, createTrails, type AtmospherePreset } from './index';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const lab = q.get('lab');
const stage = createStage(document.getElementById('app')!);
const atmo = createAtmosphere(stage, (q.get('preset') as AtmospherePreset) ?? 'north-pole');
const scene = stage.scene;
stage.camera.fov = 42;
stage.camera.near = 0.5;
stage.camera.far = 2500;
stage.camera.updateProjectionMatrix();
scene.add(createSnowGround(1200));
await loadModels(['pine']);

const target = new THREE.Vector3(0, 1.5, 0);
const tick: ((dt: number, t: number) => void)[] = [];
let dist = 12;
let elev = 20;

const paint = (g: THREE.BufferGeometry, hex: number) => {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
const box = (w: number, h: number, d: number, hex: number, mat = 'plain') => {
  const m = new THREE.Mesh(paint(new THREE.BoxGeometry(w, h, d), hex), surface(mat)!);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  return m;
};

if (lab === 'windows') {
  const cols = 8;
  const rows = 4;
  box(cols * 2.2 + 1, rows * 2.2 + 1, 1, 0x8a4a3a).position.set(0, (rows * 2.2 + 1) / 2, -0.56);
  const g = paint(new THREE.PlaneGeometry(1.3, 1.5), 0xffd28a);
  const m = new THREE.InstancedMesh(g, surface('window')!, cols * rows);
  const x = new THREE.Matrix4();
  for (let i = 0; i < cols * rows; i++) {
    m.setMatrixAt(i, x.makeTranslation(((i % cols) - (cols - 1) / 2) * 2.2, 1.5 + Math.floor(i / cols) * 2.2, 0.02));
    const on = q.has('dim') ? num('dim', 1) : i % 7 === 5 ? 0 : 1;
    m.setColorAt(i, new THREE.Color(on, on, on));
  }
  scene.add(m);
  target.y = 5;
  dist = 16;
  elev = 4;
} else {
  scene.add(
    instances('pine', [[-6, -5, 1], [7, -8, 1.3], [-11, 3, 0.8], [12, 1, 1]].map(([x, z, s]) => new THREE.Matrix4().makeScale(s, s, s).setPosition(x, 0, z)), { node: 'pine_a' }),
  );
  box(3, 2.4, 3, 0x9a4a38, 'plain').position.set(-3, 1.2, -2);
  const cap = new THREE.Mesh(paint(new THREE.SphereGeometry(2.1, 40, 20, 0, 6.3, 0, 1.4), 0xffffff), surface('snow')!);
  cap.scale.set(1, 0.32, 1);
  cap.position.set(-3, 2.35, -2);
  cap.castShadow = cap.receiveShadow = true;
  scene.add(cap);
  box(1, 1, 1, 0xc2303a).position.set(2, 0.5, -1);
  box(0.8, 1.7, 0.8, 0x4a78b0).position.set(3.6, 0.85, 0.6);
  if (lab === 'snow') {
    const trails = createTrails(stage, 64);
    // a walk in a ring, and a sledge that crossed it
    const walk = (t: number, i: number) => {
      const a = t * 0.35;
      const side = i % 2 ? 0.28 : -0.28;
      trails.stamp(Math.cos(a) * (5 + side), Math.sin(a) * (5 + side) + 1, -a, 0.34, 0.62, 1);
    };
    for (let i = 0; i < 46; i++) walk(i * 0.42, i);
    for (let k = -40; k < 40; k++) for (const s of [-0.55, 0.55]) trails.stamp(k * 0.3, 3.2 + s + Math.sin(k * 0.08) * 0.8, Math.PI / 2, 0.16, 0.6, 0.8);
    tick.push((dt) => trails.update(dt, { x: 0, z: 0 }));
  }
  if (lab === 'smoke') {
    const smoke = createSmoke(500);
    scene.add(smoke.mesh);
    smoke.emitter({ position: new THREE.Vector3(-3, 3, -2), rate: 2.4, size: 2, rise: 1.6, warm: 0.6 });
    smoke.emitter({ position: new THREE.Vector3(3.6, 1.7, 0.6), rate: 1.4, size: 1, rise: 0.9, color: 0xffffff, life: 3 });
    const train = smoke.emitter({ position: new THREE.Vector3(), rate: 9, size: 2.6, rise: 2.6, color: 0xcfd6e6, warm: 0.3, life: 3.5 });
    tick.push((dt, t) => {
      train.position.set(Math.cos(t * 0.5) * 10, 2.4, Math.sin(t * 0.5) * 8);
      smoke.update(dt, stage.camera);
    });
    dist = 26;
  }
}

dist = num('dist', dist);
elev = (num('elev', elev) * Math.PI) / 180;
const angle = (num('angle', 20) * Math.PI) / 180;
stage.camera.position.set(target.x + Math.sin(angle) * Math.cos(elev) * dist, target.y + Math.sin(elev) * dist, target.z + Math.cos(angle) * Math.cos(elev) * dist);
stage.camera.lookAt(target);
if (q.has('dof')) {
  stage.post.dof = num('dof', 1);
  stage.post.dofFocus = dist;
}
let last = performance.now();
let t = 0;
let frames = 0;
function frame(): void {
  const now = performance.now();
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  t += dt;
  tickMaterials(t);
  for (const f of tick) f(dt, t);
  atmo.update(dt, t, { focus: target, dawn: num('dawn', 0), season: q.has('season') ? num('season', 0) : undefined, melt: q.has('melt') ? num('melt', 0) : undefined, snow: num('snow', 1) });
  stage.render(dt);
  if (++frames === 5) (window as unknown as { __ready: boolean }).__ready = true;
  requestAnimationFrame(frame);
}
Object.assign(window, { __stage: stage });
frame();
