/**
 * Dev-only checks for the renderer (used from look.html through window.__probeEnv).
 */
import * as THREE from 'three';
import type { Stage } from './types';

/**
 * Lights three probe spheres (rough dielectric, glossy dielectric, rough metal) with nothing but
 * the scene's current environment map and reads the result back. A healthy environment gives
 * finite, non-zero values; a poisoned PMREM (one NaN texel is enough) gives NaN or zero.
 */
export function probeEnvironment(stage: Stage): { nan: number; zero: number; mean: number; max: number; pixels: number } {
  const renderer = stage.renderer;
  const scene = new THREE.Scene();
  scene.environment = stage.scene.environment;
  scene.environmentIntensity = 1;
  const geo = new THREE.SphereGeometry(0.45, 24, 16);
  const mats = [
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 }),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 1 }),
  ];
  mats.forEach((m, i) => {
    const s = new THREE.Mesh(geo, m);
    s.position.x = i - 1;
    scene.add(s);
  });
  const cam = new THREE.OrthographicCamera(-1.5, 1.5, 0.5, -0.5, 0.1, 10);
  cam.position.z = 3;
  const w = 96;
  const h = 32;
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, format: THREE.RGBAFormat });
  const prev = renderer.getRenderTarget();
  const prevClear = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 0);
  renderer.setRenderTarget(rt);
  renderer.render(scene, cam);
  renderer.setClearColor(prevClear, prevAlpha);
  const buf = new Float32Array(w * h * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf);
  renderer.setRenderTarget(prev);
  let nan = 0;
  let zero = 0;
  let sum = 0;
  let max = 0;
  let pixels = 0;
  for (let i = 0; i < w * h; i++) {
    if (buf[i * 4 + 3] < 0.5) continue; // background
    pixels++;
    const r = buf[i * 4];
    const g = buf[i * 4 + 1];
    const b = buf[i * 4 + 2];
    if (r !== r || g !== g || b !== b || !isFinite(r + g + b)) nan++;
    else {
      const l = (r + g + b) / 3;
      if (l <= 0) zero++;
      sum += l;
      if (l > max) max = l;
    }
  }
  rt.dispose();
  geo.dispose();
  mats.forEach((m) => m.dispose());
  return { nan, zero, mean: pixels ? sum / pixels : 0, max, pixels };
}
