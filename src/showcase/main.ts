/**
 * Asset viewer. Owned by the lead session.
 *   showcase.html                      -> index of every kit and item
 *   showcase.html?kit=hero&item=santa  -> one item on a snowy turntable
 * Optional params: state=<name>  angle=<deg, 0 = front>  elev=<deg>  dist=<multiplier>
 *                  spin=0 (freeze turntable)  t=<seconds> (freeze animation at this time)
 *                  preset=studio|city-night|north-pole
 *   showcase.html?glb=pine           -> a raw file from public/models (node=<name> for one part of it)
 * Sets window.__ready = true once the first frames have rendered (tools/shot.mjs waits for it).
 */
import * as THREE from 'three';
import type { Animated, ShowcaseItem } from '../core/model';
import { loadModels, model, nodes, tickMaterials } from '../models';
import { createAtmosphere, createSnowGround, createStage, type AtmospherePreset, createVents } from '../render';

const kits = import.meta.glob<{ showcase?: ShowcaseItem[]; MODELS?: readonly string[] }>('../assets/*/index.ts');
const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const app = document.getElementById('app')!;

async function loadKit(name: string) {
  const key = `../assets/${name}/index.ts`;
  if (!kits[key]) throw new Error(`No kit "${name}"`);
  const kit = await kits[key]();
  // the van has a fixer in it and the dock a Santa: those kits lean on the characters
  const needs = [...(kit.MODELS ?? [])];
  if (name === 'tycoon') for (const k of ['hero', 'cast']) needs.push(...((await kits[`../assets/${k}/index.ts`]()).MODELS ?? []));
  await loadModels(needs);
  return kit.showcase ?? [];
}

async function index() {
  const list = document.createElement('div');
  list.className = 'index';
  for (const key of Object.keys(kits).sort()) {
    const kit = key.split('/')[2];
    const h = document.createElement('h2');
    h.textContent = kit;
    list.appendChild(h);
    try {
      for (const item of await loadKit(kit)) {
        const states = Object.keys(item.states ?? {});
        for (const s of states.length ? states : ['']) {
          const a = document.createElement('a');
          a.href = `?kit=${kit}&item=${item.name}${s ? `&state=${s}` : ''}`;
          a.textContent = item.name + (s ? ` · ${s}` : '');
          list.appendChild(a);
        }
      }
    } catch (e) {
      const p = document.createElement('p');
      p.textContent = `failed to load: ${e}`;
      list.appendChild(p);
    }
  }
  app.appendChild(list);
  (window as any).__ready = true;
}

async function view(kitName: string, itemName: string) {
  const items = await loadKit(kitName);
  const item = items.find((i) => i.name === itemName);
  if (!item) throw new Error(`No item "${itemName}" in kit "${kitName}". Have: ${items.map((i) => i.name).join(', ')}`);
  await show(item, kitName);
}

async function show(item: ShowcaseItem, kitName: string) {
  const itemName = item.name;
  const stage = createStage(app);
  const preset = (q.get('preset') as AtmospherePreset) ?? 'studio';
  const atmo = createAtmosphere(stage, preset);
  const ground = createSnowGround(400);
  stage.scene.add(ground);

  const made = item.create();
  const shown: Animated<any> = 'root' in made ? (made as Animated<any>) : { root: made as THREE.Group, update() {} };
  const stateName = q.get('state') ?? Object.keys(item.states ?? {})[0];
  const state = stateName ? item.states?.[stateName] : undefined;
  const pivot = new THREE.Group();
  pivot.add(shown.root);
  stage.scene.add(pivot);
  const vents = createVents(200);
  vents.add(shown.vents);
  stage.scene.add(vents.smoke.mesh);
  shown.update(0, 0, state);

  const box = new THREE.Box3().setFromObject(shown.root);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  if (box.min.y < -0.05) ground.position.y = box.min.y; // flying things: drop the floor
  const radius = Math.max(size.x, size.y, size.z) * 0.5 || 1;
  const dist = (radius / Math.tan((stage.camera.fov * Math.PI) / 360)) * 1.35 * num('dist', 1);
  const elev = (num('elev', 14) * Math.PI) / 180;
  const angle0 = (num('angle', 25) * Math.PI) / 180;
  const spin = num('spin', 1) !== 0 && !q.has('angle');
  const freezeT = q.has('t') ? num('t', 0) : null;

  const label = document.createElement('div');
  label.className = 'label';
  label.textContent = `${kitName} / ${itemName}${stateName ? ` · ${stateName}` : ''}   ${size.x.toFixed(1)} × ${size.y.toFixed(1)} × ${size.z.toFixed(1)} m`;
  app.appendChild(label);

  const clock = new THREE.Clock();
  let frames = 0;
  const focus = new THREE.Vector3();
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.1);
    const t = freezeT ?? clock.elapsedTime;
    tickMaterials(t);
    shown.update(freezeT === null ? dt : 0, t, state);
    const a = angle0 + (spin ? clock.elapsedTime * 0.35 : 0);
    stage.camera.position.set(
      centre.x + Math.sin(a) * Math.cos(elev) * dist,
      centre.y + Math.sin(elev) * dist,
      centre.z + Math.cos(a) * Math.cos(elev) * dist,
    );
    stage.camera.lookAt(centre);
    vents.update(dt, stage.camera);
    atmo.update(dt, t, { focus, dawn: num('dawn', 0), ...(q.has('season') ? { season: num('season', 0) } : {}) });
    stage.render(dt);
    if (++frames === 3) {
      const info = stage.renderer.info.render;
      label.textContent += `   ${info.calls} draw calls · ${info.triangles} tris`;
      (window as any).__ready = true;
    }
    requestAnimationFrame(frame);
  }
  frame();
}

async function raw(name: string) {
  await loadModels([name]);
  const node = q.get('node') ?? undefined;
  await show({ name: `${name}${node ? '/' + node : ''} [${nodes(name).join(', ')}]`, create: () => model(name, node) }, 'glb');
}

const kit = q.get('kit');
const item = q.get('item');
const glb = q.get('glb');
(glb ? raw(glb) : kit && item ? view(kit, item) : index()).catch((e) => {
  const pre = document.createElement('pre');
  pre.className = 'error';
  pre.textContent = String(e?.stack ?? e);
  app.appendChild(pre);
  console.error(e);
  (window as any).__ready = true;
});
