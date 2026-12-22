/**
 * The flying and rooftop threats: the alien saucer, the Humbug's snowball cannon and the
 * searchlight drone. Seen from 20-150 m in flight, so: big shapes, strong emissive lights.
 *
 * The objects themselves are made in Blender (art/cast_ufo.py, cast_turret.py, cast_drone.py);
 * this file hangs them on their pivots, moves them and draws their light effects: the UFO its
 * tractor beam (`beam: true`), sparks and smoke (`hurt`); the drone its searchlight cone
 * (`spotlight: true`); the turret its muzzle puff.
 */
import * as THREE from 'three';
import type { Animated } from '../../core/model';
import { model, parts } from '../../models';
import { createGlowSprite } from '../../render';
import { ACID } from './alien';
import { cached, clamp01, createLightCone, hash, mergeRaw } from './kit';

export interface UfoState {
  /** Tractor beam on. */
  beam: boolean;
  /** 0 healthy .. 1 about to go down (smoke, wobble). */
  hurt: number;
}
export interface TurretState {
  /** Radians, 0 = facing +Z. */
  aimYaw: number;
  /** Radians above horizontal. */
  aimPitch: number;
  /** True on the frame(s) it fires: recoil + muzzle flash. */
  fire: boolean;
}
export interface DroneState {
  spotlight: boolean;
}

const PI = Math.PI;
const TAU = PI * 2;

/** Effects and glass never cast or take shadows. */
function noShadow<T extends THREE.Object3D>(o: T): T {
  o.traverse((m) => {
    m.castShadow = false;
    m.receiveShadow = false;
  });
  return o;
}

/* ================================================================== UFO */

const RIM_VERT = /* glsl */ `
attribute float phase;
varying float vPhase;
varying float vF;
void main() {
  vPhase = phase;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
}`;
const RIM_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
uniform float uPower;
varying float vPhase;
varying float vF;
void main() {
  // three comets of light chasing each other round the rim
  float a = fract(vPhase * 3.0 - uTime * 0.55);
  float k = pow(a, 4.0);
  vec3 off = vec3(0.035, 0.07, 0.05) * (0.3 + 0.7 * vF);
  vec3 on = uColor * (3.6 * k * uPower) * (0.5 + 0.5 * vF);
  gl_FragColor = vec4(off + uColor * 0.1 * uPower + on, 1.0);
}`;

const RIM_N = 24;

const ufoGeo = cached(() => {
  // rim bulbs: one mesh, each bulb told its place on the ring so the light can chase round it
  const bulbs = parts('cast_ufo', 'bulbs')[0].geometry.clone();
  const pos = bulbs.attributes.position;
  const ph = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const k = Math.round((Math.atan2(pos.getX(i), pos.getZ(i)) / TAU) * RIM_N);
    ph[i] = (((k % RIM_N) + RIM_N) % RIM_N) / RIM_N;
  }
  bulbs.setAttribute('phase', new THREE.BufferAttribute(ph, 1));
  return {
    bulbs,
    dome: parts('cast_ufo', 'dome')[0].geometry,
    spark: new THREE.OctahedronGeometry(0.26, 0).scale(0.4, 1.7, 0.4),
    puff: new THREE.SphereGeometry(0.5, 10, 8),
  };
});

/**
 * The canopy. Real glass needs something to reflect; out over a dark city there is nothing, so this
 * one makes its own look: nearly clear face-on, milky green at grazing angles, two painted highlights.
 */
const DOME_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const DOME_FRAG = /* glsl */ `
uniform vec3 uColor;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(vV);
  float f = pow(1.0 - abs(dot(n, v)), 2.2);
  float key = pow(max(dot(n, normalize(vec3(0.45, 0.8, 0.4) + v)), 0.0), 140.0);
  float fill = pow(max(dot(n, normalize(vec3(-0.7, 0.35, 0.6) + v)), 0.0), 26.0) * 0.16;
  vec3 col = uColor * (0.16 + 0.75 * f) + vec3(1.0, 1.0, 0.96) * (key * 2.2 + fill);
  gl_FragColor = vec4(col, clamp(0.07 + 0.5 * f + key + fill, 0.0, 1.0));
}`;
const domeMat = cached(
  () =>
    new THREE.ShaderMaterial({
      vertexShader: DOME_VERT,
      fragmentShader: DOME_FRAG,
      uniforms: { uColor: { value: new THREE.Color(0xa8ffd6) } },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
);

const SPARKS = 7;
const PUFFS = 9;
const _m4 = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _sc = new THREE.Vector3();
const _eu = new THREE.Euler();

export function createUfoModel(opts: { seed?: number } = {}): Animated<UfoState> {
  const seed = opts.seed ?? 1;
  const ph = hash(seed * 5.1) * 30;
  const g = ufoGeo();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  body.add(model('cast_ufo', 'hull'));
  const rimMat = new THREE.ShaderMaterial({
    vertexShader: RIM_VERT,
    fragmentShader: RIM_FRAG,
    uniforms: { uColor: { value: new THREE.Color(ACID) }, uTime: { value: 0 }, uPower: { value: 1 } },
    toneMapped: false,
  });
  body.add(new THREE.Mesh(g.bulbs, rimMat));
  // the pilot: the Grey's own head on the shoulders that are part of the cockpit
  const head = model('cast_alien', 'pilot_head');
  head.scale.setScalar(1.85);
  head.position.set(0, 1.36, -0.06);
  body.add(head);
  const dome = noShadow(new THREE.Mesh(g.dome, domeMat()));
  dome.renderOrder = 2;
  body.add(dome);

  // sparks and smoke, only drawn while hurt
  const sparkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.2, 1.2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
  const sparks = new THREE.InstancedMesh(g.spark, sparkMat, SPARKS);
  sparks.frustumCulled = false;
  sparks.visible = false;
  body.add(sparks);
  const puffMat = new THREE.MeshLambertMaterial({ color: 0x8a9290, emissive: 0x1c2420, transparent: true, opacity: 0.7, depthWrite: false });
  const puffs = new THREE.InstancedMesh(g.puff, puffMat, PUFFS);
  puffs.frustumCulled = false;
  puffs.visible = false;
  puffs.renderOrder = 3;
  root.add(puffs);

  const beamAnchor = new THREE.Object3D();
  beamAnchor.position.set(0, -0.9, 0);
  root.add(beamAnchor);
  const beam = createLightCone({ length: 25, r0: 0.85, r1: 3.1, color: ACID, bands: 9, speed: 1.6 });
  beam.mesh.position.copy(beamAnchor.position);
  root.add(beam.mesh);
  // soft underglow so the saucer reads from far below
  const under = createGlowSprite({ color: ACID, size: 5.5, intensity: 0.55 });
  under.position.set(0, -1.0, 0);
  body.add(under);
  const underBase = under.material.color.clone();
  let beamPower = 0;
  let started = false;

  return {
    root,
    anchors: { beam: beamAnchor },
    update(dt, t0, state) {
      const t = t0 + ph;
      const hurt = clamp01(state?.hurt ?? 0);
      const want = state?.beam ? 1 : 0;
      if (!started || dt <= 0) beamPower = want;
      else beamPower += (want - beamPower) * (1 - Math.exp(-dt * 7));
      started = true;

      // hover: a slow bob and the lazy wobble of a spun plate; hurt: lurching, shuddering
      const lurch = hurt * hurt;
      const wob = 0.05 + 0.012 * Math.sin(t * 0.31);
      body.position.y = Math.sin(t * 1.3) * 0.12 + Math.sin(t * 9.1) * 0.06 * lurch;
      body.rotation.set(
        Math.sin(t * 0.9) * wob + Math.sin(t * 5.3) * 0.3 * lurch + Math.sin(t * 23) * 0.03 * hurt,
        Math.sin(t * 0.21) * 0.22,
        Math.cos(t * 0.9) * wob + Math.cos(t * 4.1 + 1) * 0.34 * lurch + Math.cos(t * 19) * 0.03 * hurt,
      );
      // rim lights chase; when hurt they brown out in fits
      const fit = hash(Math.floor(t * 17) + seed * 13);
      const flick = hurt > 0.02 && fit < hurt * 0.75 ? 0.06 + 0.2 * hash(Math.floor(t * 61)) : 1;
      rimMat.uniforms.uTime.value = t;
      rimMat.uniforms.uPower.value = flick * (1 + beamPower * 0.35);
      under.material.color.copy(underBase).multiplyScalar(flick * (1 + beamPower * 0.8));
      // the pilot looks around; stares down the beam; panics when hit
      head.rotation.set(
        Math.sin(t * 1.9) * 0.05 + (beamPower > 0.5 ? 0.3 : 0),
        Math.sin(t * 0.7) * 0.6 * (1 - hurt) + Math.sin(t * 14) * 0.5 * hurt,
        Math.tanh(Math.sin(t * 0.9) * 3) * 0.14 + Math.sin(t * 27) * 0.12 * hurt,
      );

      beam.set(t, beamPower * 0.9 * (0.92 + 0.08 * Math.sin(t * 31)));

      const fx = hurt > 0.02;
      sparks.visible = fx;
      puffs.visible = fx;
      if (fx) {
        for (let i = 0; i < SPARKS; i++) {
          // each spark re-rolls its spot on the hull several times a second
          const rate = 5 + i * 1.3;
          const cyc = Math.floor(t * rate + i * 3.7);
          const k = (t * rate + i * 3.7) % 1;
          const on = hash(cyc * 7.3 + i) < 0.25 + hurt * 0.6;
          const a = hash(cyc * 3.1 + i * 11) * TAU;
          const r = 1.7 + hash(cyc * 5.7 + i) * 1.8;
          const s = on ? (1 - k) * (0.6 + hurt) * (0.6 + hash(cyc + i) * 0.9) : 0;
          _v.set(Math.sin(a) * r, 0.5 - r * 0.11 + k * 0.5, Math.cos(a) * r);
          _q.setFromEuler(_eu.set(hash(cyc) * 6, hash(cyc + 2) * 6, k * 9));
          sparks.setMatrixAt(i, _m4.compose(_v, _q, _sc.setScalar(s)));
        }
        sparks.instanceMatrix.needsUpdate = true;
        // smoke trails off one flank; it lives on the root, so it does not spin with a dying hull
        for (let i = 0; i < PUFFS; i++) {
          const k = (t * 0.55 + i / PUFFS) % 1;
          const j = Math.floor(t * 0.55 + i / PUFFS) + i * 17;
          const s = (0.5 + k * 2.6) * Math.pow(1 - k, 0.5) * (0.5 + hurt * 0.8);
          _v.set(1.9 + (hash(j) - 0.5) * 0.8 + k * 0.8, 0.45 + k * 5.5, -1.3 + (hash(j + 5) - 0.5) * 0.8 - k * 3);
          puffs.setMatrixAt(i, _m4.compose(_v, _q.identity(), _sc.set(s, s * 0.9, s)));
        }
        puffs.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

/* ================================================================== turret */

const turretGeo = cached(() => {
  const blobs: [number, number, number, number][] = [[0, 0, 0.1, 0.3], [0.2, 0.1, 0.3, 0.22], [-0.22, 0.05, 0.28, 0.2], [0.05, -0.2, 0.3, 0.2], [-0.05, 0.22, 0.42, 0.18], [0, 0, 0.6, 0.16]];
  return { puff: mergeRaw(blobs.map(([x, y, z, r]) => new THREE.SphereGeometry(r, 10, 7).translate(x, y, z))) };
});

export function createTurretModel(): Animated<TurretState> {
  const g = turretGeo();
  const root = new THREE.Group();
  root.add(model('cast_turret', 'base'));
  // base -> yoke (turns) -> gun (tilts) -> slide (recoils)
  const yaw = new THREE.Group();
  yaw.position.y = 0.84;
  root.add(yaw);
  yaw.add(model('cast_turret', 'yoke'));
  const lamp = noShadow(model('cast_turret', 'lamp'));
  lamp.position.set(0.2, 0.39, -0.36);
  yaw.add(lamp);
  const pitch = new THREE.Group();
  pitch.position.y = 0.56;
  yaw.add(pitch);
  const slide = new THREE.Group();
  pitch.add(slide);
  slide.add(model('cast_turret', 'gun'));
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, 1.58);
  slide.add(muzzle);
  const puffMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdff1ff), transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const puff = new THREE.Mesh(g.puff, puffMat);
  puff.position.copy(muzzle.position);
  puff.visible = false;
  puff.renderOrder = 4;
  slide.add(puff);

  // glows that carry at distance: the warning lamp and the frosty muzzle
  const lampGlow = createGlowSprite({ color: 0xff2a2a, size: 1.5, intensity: 1.6 });
  lampGlow.position.copy(lamp.position);
  yaw.add(lampGlow);
  const muzzleGlow = createGlowSprite({ color: 0x6fc4ff, size: 1.3, intensity: 0.7 });
  muzzleGlow.position.set(0, 0, 1.5);
  slide.add(muzzleGlow);
  const muzzleBase = muzzleGlow.material.color.clone();

  let recoil = 0;
  let smoke = 0;
  return {
    root,
    anchors: { muzzle },
    update(dt, t, state) {
      const s = state ?? { aimYaw: 0, aimPitch: 0, fire: false };
      yaw.rotation.y = s.aimYaw;
      pitch.rotation.x = -Math.max(-0.3, Math.min(1.35, s.aimPitch));
      if (s.fire) {
        recoil = 1;
        smoke = dt > 0 ? 1 : 0.72;
      } else if (dt > 0) {
        recoil = Math.max(0, recoil - dt * 3.2);
        smoke = Math.max(0, smoke - dt * 2.4);
      } else {
        recoil = 0;
        smoke = 0;
      }
      // kick back hard, creep forward; between shots the compressor makes the whole gun shiver
      const k = recoil * recoil;
      const hum = Math.sin(t * 43) * 0.0035 * (1 - k);
      slide.position.set(0, hum, -0.3 * k);
      slide.rotation.set(-0.06 * k, 0, Math.sin(t * 37) * 0.004 * (1 - k) + Math.sin(t * 60) * 0.03 * k);
      const life = 1 - smoke;
      puff.visible = smoke > 0.01;
      if (puff.visible) {
        puff.scale.setScalar(0.5 + life * 1.5);
        puff.position.z = muzzle.position.z + life * 0.7;
        puffMat.opacity = Math.min(1, smoke * 1.4) * 0.8;
        const hot = Math.max(0, smoke - 0.75) * 4;
        puffMat.color.setRGB(0.5 + hot * 0.9, 0.6 + hot, 0.74 + hot * 1.2);
      }
      // warning lamp: slow blink at rest, solid while firing
      lamp.visible = recoil > 0.05 || (t * 1.6) % 1 < 0.5;
      lampGlow.visible = lamp.visible;
      muzzleGlow.material.color.copy(muzzleBase).multiplyScalar(1 + k * 3);
      muzzleGlow.scale.setScalar(1.3 + k * 1.2);
    },
  };
}

/* ================================================================== drone */

const ROTOR_Y = 0.095;
const ROTORS: [number, number][] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

const droneGeo = cached(() => {
  const discs = ROTORS.map(([sx, sz]) => new THREE.CircleGeometry(0.235, 20).rotateX(-PI / 2).translate(sx * 0.5, ROTOR_Y + 0.014, sz * 0.5));
  const lens = (c: number, k: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), toneMapped: false });
  return {
    discs: mergeRaw(discs),
    red: parts('cast_drone', 'bar_red')[0].geometry,
    blue: parts('cast_drone', 'bar_blue')[0].geometry,
    // the light bar lenses: dark plastic until their turn to flash
    redOn: lens(0xff2030, 4.5),
    redOff: lens(0x5a0c14, 1),
    blueOn: lens(0x2a6aff, 5),
    blueOff: lens(0x0c1c5a, 1),
    blur: new THREE.MeshBasicMaterial({ color: 0x9fb0c8, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }),
  };
});

export function createDroneModel(): Animated<DroneState> {
  const g = droneGeo();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(model('cast_drone', 'body'));
  // four propellers, one draw per material
  const rotors = parts('cast_drone', 'rotor').map((p) => {
    const m = new THREE.InstancedMesh(p.geometry, p.material, ROTORS.length);
    m.frustumCulled = false;
    body.add(m);
    return m;
  });
  const discs = new THREE.Mesh(g.discs, g.blur);
  discs.renderOrder = 3;
  body.add(discs);
  const red = new THREE.Mesh(g.red, g.redOff);
  const blue = new THREE.Mesh(g.blue, g.blueOff);
  body.add(red, blue);

  const strobe = createGlowSprite({ color: 0xff2030, size: 1.6, intensity: 1.8 });
  strobe.position.set(0, 0.2, 0.12);
  body.add(strobe);
  const RED = new THREE.Color(0xff2030).multiplyScalar(1.8);
  const BLUE = new THREE.Color(0x2a6aff).multiplyScalar(2.2);
  const lens = createGlowSprite({ color: 0xcfe2ff, size: 1.1, intensity: 1.2 });
  lens.position.set(0, -0.4, 0.02);
  body.add(lens);
  const light = new THREE.Object3D();
  light.position.set(0, -0.36, 0.02);
  root.add(light);
  const cone = createLightCone({ length: 40, r0: 0.13, r1: 5.2, color: 0xcfe2ff });
  cone.mesh.position.copy(light.position);
  root.add(cone.mesh);
  let power = 0;
  let started = false;

  return {
    root,
    anchors: { light },
    update(dt, t, state) {
      const want = state?.spotlight ? 1 : 0;
      if (!started || dt <= 0) power = want;
      else power += (want - power) * (1 - Math.exp(-dt * 9));
      started = true;
      // twitchy hover: it holds still, then snaps round to stare at something else
      const beat = t * 0.45;
      const look = (hash(Math.floor(beat)) - 0.5) * 0.7;
      const prev = (hash(Math.floor(beat) - 1) - 0.5) * 0.7;
      const snap = clamp01((beat % 1) * 9);
      const e = snap * snap * (3 - 2 * snap);
      const jolt = Math.sin(snap * PI) * (look - prev);
      body.position.y = Math.sin(t * 2.3) * 0.035 + Math.sin(t * 7.1) * 0.008;
      body.rotation.set(Math.sin(t * 1.7) * 0.05 + 0.04 + Math.abs(jolt) * 0.12, prev + (look - prev) * e, Math.cos(t * 1.3) * 0.06 - jolt * 0.35);
      for (let i = 0; i < ROTORS.length; i++) {
        const [sx, sz] = ROTORS[i];
        _m4.makeRotationY(sx * sz * t * 47 + sx * 1.5).setPosition(sx * 0.5, ROTOR_Y, sz * 0.5);
        for (const r of rotors) r.setMatrixAt(i, _m4);
      }
      for (const r of rotors) r.instanceMatrix.needsUpdate = true;
      // police strobe: red double-flash, then blue double-flash
      const c = (t * 1.6) % 1;
      const flash = (c * 8) % 1 < 0.55;
      const redOn = c < 0.5 && c * 8 < 3 && flash;
      const blueOn = c >= 0.5 && (c - 0.5) * 8 < 3 && flash;
      red.material = redOn ? g.redOn : g.redOff;
      blue.material = blueOn ? g.blueOn : g.blueOff;
      strobe.visible = redOn || blueOn;
      strobe.material.color.copy(redOn ? RED : BLUE);
      lens.visible = power > 0.05;
      cone.set(t, power * 0.7);
    },
  };
}
