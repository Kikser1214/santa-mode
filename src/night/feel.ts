/**
 * Speed you can see: streaks of wind and snow that grow with the speed, two ribbons of gold dust off the
 * runners, powder torn off roofs and trees when the sleigh skims them. Plus the lights of the villages in
 * the hills. Everything is made once at the start.
 */
import * as THREE from 'three';
import { createRng } from '../core/rng';
import { hillAt } from './ground';
import { clamp } from './util';

const STREAKS = 260;
const RIBBON = 46;

export class Feel {
  readonly root = new THREE.Group();
  private streak: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private ribbon: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private villages: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private trail: { p: THREE.Vector3; w: number }[][] = [[], []];
  private tint = new THREE.Color();
  private gold = new THREE.Color(1.5, 0.92, 0.3);
  private cyan = new THREE.Color(0.35, 1.35, 1.9);

  constructor(seed: number) {
    const r = createRng(seed).fork('feel');
    // ---- wind
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = new Float32Array(STREAKS * 4);
    for (let i = 0; i < at.length; i++) at[i] = r();
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
    g.instanceCount = STREAKS;
    this.streak = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uVel: { value: new THREE.Vector3(0, 0, 1) }, uPower: { value: 0 }, uLong: { value: 1 }, uColor: { value: new THREE.Color(0.7, 0.85, 1.1) } },
        vertexShader: /* glsl */ `
attribute vec4 aAt;
uniform vec3 uVel;
uniform float uLong;
uniform float uPower;
varying float vA;
varying float vX;
const vec3 BOX = vec3(56.0, 30.0, 56.0);
void main() {
  vec3 c = mod(aAt.xyz * BOX - cameraPosition, BOX) - BOX * 0.5;
  vec3 at = cameraPosition + c;
  vec3 dir = normalize(uVel);
  vec3 p = at + dir * (position.y - 0.5) * uLong * (0.5 + aAt.w);
  vec3 side = normalize(cross(dir, p - cameraPosition) + 1e-4);
  float d = length(c);
  p += side * position.x * (0.004 + d * 0.0011);
  vX = position.x;
  // nothing right in front of the lens, nothing in the middle where the houses are, soft at the edge of the box
  float off = length(cross(normalize(c), dir));
  vA = uPower * smoothstep(4.0, 10.0, d) * smoothstep(27.0, 16.0, d) * smoothstep(0.16, 0.6, off) * (0.35 + 0.65 * aAt.w) * (1.0 - abs(position.y - 0.5));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
        fragmentShader: /* glsl */ `
uniform vec3 uColor;
varying float vA;
varying float vX;
void main() { gl_FragColor = vec4(uColor * vA * (1.0 - vX * vX), 1.0); }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, forceSinglePass: true,
      }),
    );
    // ---- the two ribbons
    const rg = new THREE.BufferGeometry();
    const n = RIBBON * 2 * 2;
    rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    rg.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage));
    const idx: number[] = [];
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < RIBBON - 1; i++) {
        const a = (k * RIBBON + i) * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    rg.setIndex(idx);
    this.ribbon = new THREE.Mesh(
      rg,
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: this.tint }, uT: { value: 0 } },
        vertexShader: /* glsl */ `
attribute vec2 aUv;
varying vec2 vUv;
varying float vNear;
void main() {
  vUv = aUv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNear = smoothstep(4.0, 15.0, -mv.z);
  gl_Position = projectionMatrix * mv;
}`,
        fragmentShader: /* glsl */ `
uniform vec3 uColor;
uniform float uT;
varying vec2 vUv;
varying float vNear;
void main() {
  float across = 1.0 - vUv.x * vUv.x;
  float old = vUv.y;
  float core = pow(max(across, 0.0), 6.0) * 0.5 + max(across, 0.0) * across * 0.1;
  gl_FragColor = vec4(uColor * core * pow(clamp(1.0 - old, 0.0, 1.0), 1.7) * smoothstep(0.0, 0.05, old) * vNear, 1.0);
}`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, forceSinglePass: true,
      }),
    );
    // ---- villages in the hills
    const pos: number[] = [], info: number[] = [];
    for (let v = 0; v < 26; v++) {
      const a = (v / 26) * Math.PI * 2 + r.range(-0.1, 0.1), d = r.range(690, 940);
      const cx = Math.sin(a) * d, cz = Math.cos(a) * d;
      const m = r.int(9, 26);
      for (let k = 0; k < m; k++) {
        const x = cx + r.range(-1, 1) * r.range(8, 46), z = cz + r.range(-1, 1) * r.range(8, 46);
        pos.push(x, hillAt(x, z) + r.range(2, 6), z);
        info.push(r.range(0.5, 1), r());
      }
    }
    const vg = new THREE.BufferGeometry();
    vg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    vg.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 2));
    this.villages = new THREE.Points(
      vg,
      new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 }, uK: { value: 1 } },
        vertexShader: /* glsl */ `
attribute vec2 aInfo;
uniform float uT;
uniform float uK;
varying vec3 vC;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float far = smoothstep(240.0, 520.0, -mv.z);
  vC = mix(vec3(1.5, 0.72, 0.26), vec3(1.2, 1.0, 0.75), aInfo.y * aInfo.y) * aInfo.x * far * uK * (0.78 + 0.22 * sin(uT * (1.0 + aInfo.y * 3.0) + aInfo.y * 40.0));
  gl_Position = projectionMatrix * mv;
  gl_PointSize = 2.6;
}`,
        fragmentShader: /* glsl */ `
varying vec3 vC;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vC * (1.0 - smoothstep(0.3, 1.0, d)), 1.0);
}`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    for (const m of [this.streak, this.ribbon, this.villages]) {
      m.frustumCulled = false;
      m.renderOrder = 6;
      this.root.add(m);
    }
  }

  /** `runners`: the back ends of the two runners in the world. */
  update(dt: number, t: number, s: { vel: THREE.Vector3; speedFrac: number; boost: number; dawn: number; runners: [THREE.Vector3, THREE.Vector3]; on: boolean }, cam: THREE.Vector3) {
    const u = this.streak.material.uniforms;
    u.uVel.value.copy(s.vel);
    if (s.vel.lengthSq() < 1) u.uVel.value.set(0, 0, 1);
    const fast = clamp((s.speedFrac - 0.55) / 0.45, 0, 1);
    u.uPower.value = s.on ? fast * 0.07 + s.boost * 0.6 : 0;
    u.uLong.value = 0.7 + s.speedFrac * 0.9 + s.boost * 4;
    this.tint.lerp(s.boost > 0.5 ? this.cyan : this.gold, 1 - Math.exp(-6 * dt));
    this.villages.material.uniforms.uT.value = t;
    this.villages.material.uniforms.uK.value = clamp(1.7 - s.dawn * 1.5, 0.1, 1);

    const pos = this.ribbon.geometry.attributes.position as THREE.BufferAttribute;
    const uv = this.ribbon.geometry.attributes.aUv as THREE.BufferAttribute;
    for (let k = 0; k < 2; k++) {
      const l = this.trail[k];
      const now = s.runners[k];
      // one point every metre and a bit, the newest one always at the runner
      if (!l.length) for (let i = 0; i < RIBBON; i++) l.push({ p: now.clone(), w: 0 });
      if (dt > 0 && l[1].p.distanceToSquared(now) > 1.7) {
        const last = l.pop()!;
        last.p.copy(now);
        l.unshift(last);
      }
      l[0].p.copy(now);
      l[0].w = 1;
      for (let i = 0; i < RIBBON; i++) {
        const a = l[i].p, b = l[Math.min(RIBBON - 1, i + 1)].p;
        DIR.subVectors(a, b);
        if (DIR.lengthSq() < 1e-6) DIR.copy(s.vel);
        SIDE.subVectors(a, cam).cross(DIR).normalize();
        const age = i / (RIBBON - 1);
        const w = 0.07 + age * 0.3 + s.boost * 0.12;
        const j = (k * RIBBON + i) * 2;
        const sag = -age * age * 1.4;
        pos.setXYZ(j, a.x - SIDE.x * w, a.y - SIDE.y * w + sag, a.z - SIDE.z * w);
        pos.setXYZ(j + 1, a.x + SIDE.x * w, a.y + SIDE.y * w + sag, a.z + SIDE.z * w);
        uv.setXY(j, -1, age);
        uv.setXY(j + 1, 1, age);
      }
    }
    pos.needsUpdate = uv.needsUpdate = true;
    this.ribbon.visible = s.on;
  }

  dispose() {
    for (const m of [this.streak, this.ribbon, this.villages]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
const DIR = new THREE.Vector3();
const SIDE = new THREE.Vector3();
