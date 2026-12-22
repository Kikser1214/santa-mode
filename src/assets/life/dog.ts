/**
 * Santa's dog. He has one idea at a time and it is usually Santa.
 *
 * Follows with a loose lag, overshoots, runs ahead and waits, sits down when Santa stands, then gets bored: digs,
 * chases his tail, scratches, lifts a leg at the van, falls asleep. Barks at whatever is wrong and stays between it
 * and nobody in particular. Never sits on a pad and keeps out from under Santa's feet.
 */
import * as THREE from 'three';
import { PARKED, VAN } from '../../sim/townmap';
import { createDogBody, type DogPose } from './dog-body';
import type { Flurry } from './flurry';
import { blockers, clamp, damp, DECOR, dice, LAMPS, lifeSignals, padDistance, smoothstep, TAU, wrap } from './shared';
import type { LifeHost, LifeState } from './types';

type Act = 'follow' | 'ahead' | 'wait' | 'settle' | 'bark' | 'sit' | 'dig' | 'tail' | 'scratch' | 'nap' | 'leg' | 'lie' | 'sniff' | 'bow' | 'shake' | 'dizzy' | 'stand';

/** Acts that happen on one spot, what the body does, and how long (seconds, from + up to). */
const STILL: Partial<Record<Act, { pose: DogPose; from: number; more: number }>> = {
  sit: { pose: 'sit', from: 3.5, more: 4 },
  dig: { pose: 'dig', from: 2.6, more: 1.8 },
  tail: { pose: 'trot', from: 2.4, more: 1.2 },
  dizzy: { pose: 'dizzy', from: 1.8, more: 0.6 },
  scratch: { pose: 'scratch', from: 2.2, more: 1 },
  nap: { pose: 'sleep', from: 14, more: 14 },
  leg: { pose: 'leg', from: 2.4, more: 0.6 },
  lie: { pose: 'lie', from: 5, more: 5 },
  sniff: { pose: 'sniff', from: 1.6, more: 1.4 },
  bow: { pose: 'bow', from: 1.4, more: 0.6 },
  shake: { pose: 'shake', from: 1.0, more: 0.2 },
  stand: { pose: 'stand', from: 1, more: 1.5 },
  wait: { pose: 'bow', from: 1.2, more: 0.8 },
};

export interface Dog {
  root: THREE.Group;
  pos: THREE.Vector3;
  speed: number;
  /** What he is up to (tests, and the cat). */
  act(): Act;
  /** Dev: do this now. */
  force(a: Act): void;
  update(dt: number, t: number, s: LifeState): void;
}

export function createDog(host: LifeHost, flurry: Flurry): Dog {
  const body = createDogBody();
  const root = body.root;
  // a big dog: he has to hold his own next to Santa
  const S = host.scale * 1.25;
  root.scale.setScalar(S);
  const rnd = dice(20261224);
  const pos = new THREE.Vector3(3.5, 0, 25);
  let yaw = 2.6;
  let speed = 0;
  let turn = 0;
  let act: Act = 'sit';
  let actT = 0;
  let actLen = 4;
  let placed = false;

  // where he wants to be, and the way there
  const goal = new THREE.Vector3().copy(pos);
  const step = new THREE.Vector3().copy(pos);
  let path: THREE.Vector3[] = [];
  let pathI = 0;
  let plan = 0;

  // what he knows about Santa
  const boss = new THREE.Vector3();
  const bossWas = new THREE.Vector3();
  let bossYaw = 0;
  let bossRun = 0;
  let bossStill = 0;
  let side = 1;
  let react = 0;
  let aheadIn = 6;
  let bored = 0;
  let snowOn = 0;
  let barkT = 0;
  let lastTrouble = false;
  const spot = { x: 0, z: 0 };

  const begin = (a: Act) => {
    act = a;
    actT = 0;
    const st = STILL[a];
    actLen = st ? st.from + rnd() * st.more : 0;
    if (a === 'bark') barkT = 0;
  };

  const solid = (x: number, z: number, r: number): boolean => {
    if (!host.free(x, z, r)) return true;
    for (let i = 0; i < blockers.length; i++) if (Math.hypot(x - blockers[i].x, z - blockers[i].z) < blockers[i].r * 0.85 + r) return true;
    for (let i = 0; i < DECOR.length; i++) if (Math.hypot(x - DECOR[i][0], z - DECOR[i][1]) < DECOR[i][2] * 0.8 + r) return true;
    return false;
  };
  const clearWay = (ax: number, az: number, bx: number, bz: number): boolean => {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(d / 1.8);
    for (let i = 1; i <= n; i++) if (solid(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, 0.7)) return false;
    return true;
  };

  /** Next point to run to: straight if he can see it, else round the houses. */
  function navigate(dt: number): void {
    plan -= dt;
    if (plan > 0) {
      if (path.length) {
        const p = path[Math.min(pathI, path.length - 1)];
        if (Math.hypot(p.x - pos.x, p.z - pos.z) < 2 && pathI < path.length - 1) pathI++;
        step.copy(path[pathI]);
      } else step.copy(goal);
      return;
    }
    plan = 0.28 + rnd() * 0.1;
    path = [];
    pathI = 0;
    if (!clearWay(pos.x, pos.z, goal.x, goal.z)) {
      path = host.route(pos, goal);
      pathI = Math.min(1, path.length - 1);
    }
    step.copy(path.length ? path[pathI] : goal);
  }

  /** A place near (x, z) to sit: free, off the pads, beside Santa rather than between him and the camera. */
  function findSpot(x: number, z: number, near: number, far: number): boolean {
    let best = -Infinity;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + rnd() * 0.4;
      const r = near + (far - near) * rnd();
      const px = x + Math.cos(a) * r * 1.1;
      const pz = z + Math.sin(a) * r;
      const pad = padDistance(px, pz);
      if (pad < 4.4 || solid(px, pz, 1.4)) continue;
      // a lamp post right in front of his nose spoils the picture
      let hidden = 0;
      for (let k = 0; k < LAMPS.length; k++) {
        const lz = LAMPS[k][1] - pz;
        if (Math.abs(LAMPS[k][0] - px) < 1.6 && lz > -1 && lz < 6.5) hidden = 4;
      }
      // in front of Santa is in front of the picture, straight behind him nobody sees the dog
      const score = -Math.hypot(px - pos.x, pz - pos.z) * 0.35 - 2.2 * Math.abs(Math.sin(a)) - (Math.sin(a) > 0.75 ? 3 : 0) + Math.min(pad, 7) * 0.2 - hidden - (px > x ? 0.8 : 0);
      if (score > best) {
        best = score;
        spot.x = px;
        spot.z = pz;
      }
    }
    return best > -Infinity;
  }

  function boredom(santa: boolean): Act {
    const nearVan = Math.hypot(pos.x - VAN[0], pos.z - VAN[1]) < 11;
    if (snowOn > 0.6) {
      snowOn = 0;
      return 'shake';
    }
    if (bored > (santa ? 24 : 9) && rnd() < 0.55) return 'nap';
    const r = rnd();
    if (nearVan && r < 0.4 && !host.free(pos.x, pos.z, 3.2)) return 'leg';
    if (r < 0.22) return 'tail';
    if (r < 0.42) return 'dig';
    if (r < 0.55) return 'scratch';
    if (r < 0.7) return 'lie';
    if (r < 0.8) return 'sniff';
    if (r < 0.9 && santa) return 'bow';
    return 'sit';
  }

  /** Move along the ground: runs like a dog, turns like a dog, brakes late like this dog. */
  function drive(dt: number, want: number, tx: number, tz: number, arrive: number): number {
    const dx = tx - pos.x;
    const dz = tz - pos.z;
    const d = Math.hypot(dx, dz);
    let v = want;
    if (d < arrive) v = 0;
    else v = Math.min(v, 1.2 + (d - arrive) * 3.4);
    const away = d > 0.3 ? wrap(Math.atan2(dx, dz) - yaw) : 0;
    if (Math.abs(away) > 1.1) v = Math.min(v, 3.2);
    speed += clamp(v - speed, -30 * dt, 26 * dt);
    const rate = clamp(away * 7, -1, 1) * (speed > 7 ? 4.6 : 6.5) * smoothstep(0.02, 0.5, Math.abs(away)) * (d > arrive || speed > 0.5 ? 1 : 0);
    turn += (rate - turn) * damp(12, dt);
    return d;
  }

  function face(x: number, z: number, dt: number, slow = 5): void {
    const a = wrap(Math.atan2(x - pos.x, z - pos.z) - yaw);
    const r = Math.abs(a) < 0.16 ? 0 : clamp(a * 4, -slow, slow);
    turn += (r - turn) * damp(10, dt);
  }

  function lookAt(x: number, y: number, z: number, k: number): void {
    const m = body.motion;
    const dx = x - pos.x;
    const dz = z - pos.z;
    m.look = k;
    m.lookYaw = wrap(Math.atan2(dx, dz) - yaw);
    m.lookPitch = Math.atan2(y - (pos.y + 0.95 * S), Math.max(1, Math.hypot(dx, dz)));
    if (Math.abs(m.lookYaw) > 2.2) m.look = 0;
  }

  function update(dt: number, t: number, s: LifeState): void {
    dt = Math.min(dt, 0.1);
    const m = body.motion;
    const santa = s.santa;
    if (santa) {
      if (!placed || Math.hypot(santa.x - pos.x, santa.z - pos.z) > 70) {
        // a new game, or the scene cut to somewhere else: he was there all along
        placed = true;
        if (findSpot(santa.x, santa.z, 3.4, 5)) pos.set(spot.x, 0, spot.z);
        else pos.set(santa.x + 4, 0, santa.z);
        yaw = Math.atan2(santa.x - pos.x, santa.z - pos.z);
        speed = 0;
        bossWas.copy(santa);
        begin('sit');
      }
      boss.copy(santa);
      const vx = (boss.x - bossWas.x) / Math.max(dt, 1e-3);
      const vz = (boss.z - bossWas.z) / Math.max(dt, 1e-3);
      bossWas.copy(boss);
      const v = Math.hypot(vx, vz);
      bossRun += (Math.min(v, 20) - bossRun) * damp(9, dt);
      if (v > 1.5) bossYaw += wrap(Math.atan2(vx, vz) - bossYaw) * damp(5, dt);
      bossStill = bossRun < 1.2 ? bossStill + dt : 0;
    } else {
      placed = false;
      bossRun = 0;
      bossStill += dt;
      // nobody to follow: he keeps to the front of the tree
      boss.set(-7, 0, 13);
    }
    const dBoss = Math.hypot(boss.x - pos.x, boss.z - pos.z);
    actT += dt;
    m.look = 0;
    m.busy = 0;
    m.rate = 8;
    m.toy = false;
    let still = false;

    // ---- trouble first
    const tr = santa ? s.trouble : null;
    if (tr && Math.hypot(tr.x - boss.x, tr.z - boss.z) < 46) {
      if (act !== 'bark') begin('bark');
    } else if (act === 'bark') begin('follow');
    if (!!tr !== lastTrouble) {
      lastTrouble = !!tr;
      plan = 0;
    }

    const awake = act === 'nap' ? 0.9 : 0.35;
    const left = santa && (dBoss > 9.5 || (bossRun > 3 && dBoss > 5));
    if (left && act !== 'follow' && act !== 'ahead' && act !== 'bark') {
      // it takes him a moment to notice
      react += dt;
      if (react > awake * (0.6 + 0.6 * ((t * 3.7) % 1))) {
        react = 0;
        bored = 0;
        // whichever side he is already on
        side = Math.sign((pos.x - boss.x) * Math.cos(bossYaw) - (pos.z - boss.z) * Math.sin(bossYaw)) || 1;
        begin('follow');
        plan = 0;
      }
    } else react = 0;

    switch (act) {
      case 'follow': {
        // beside and a little behind, drifting about as if on elastic
        const wob = Math.sin(t * 0.7) * 0.9 + Math.sin(t * 1.9) * 0.4;
        const sx = Math.cos(bossYaw) * side;
        const sz = -Math.sin(bossYaw) * side;
        const back = 1.6 + wob * 0.9;
        goal.set(boss.x + sx * (3.3 + wob * 0.5) - Math.sin(bossYaw) * back, 0, boss.z + sz * (3.3 + wob * 0.5) - Math.cos(bossYaw) * back);
        navigate(dt);
        const lag = Math.hypot(goal.x - pos.x, goal.z - pos.z);
        drive(dt, clamp(bossRun + (lag - 1.2) * 1.5, 3, 20), step.x, step.z, 1);
        if (dBoss < 14) lookAt(boss.x, 4, boss.z, 0.55);
        aheadIn -= dt * (bossRun > 8 ? 1 : 0);
        if (aheadIn < 0 && dBoss < 9) {
          aheadIn = 7 + rnd() * 9;
          begin('ahead');
          actLen = 2.4 + rnd();
        }
        if (bossStill > 0.35) {
          if (findSpot(boss.x, boss.z, 3.3, 5.4)) {
            goal.set(spot.x, 0, spot.z);
            plan = 0;
          }
          begin('settle');
        }
        break;
      }
      case 'ahead': {
        // he knows the way. he does not know the way
        const f = 11 + 2 * Math.sin(t * 1.3);
        const sx = Math.cos(bossYaw) * side;
        const sz = -Math.sin(bossYaw) * side;
        goal.set(boss.x + Math.sin(bossYaw) * f + sx * 3.4, 0, boss.z + Math.cos(bossYaw) * f + sz * 3.4);
        navigate(dt);
        drive(dt, clamp(bossRun + 5, 10, 19.5), step.x, step.z, 1.5);
        m.toy = aheadIn > 11;
        if (bossRun < 6) begin('follow');
        else if (actT > actLen) begin('wait');
        break;
      }
      case 'settle': {
        navigate(dt);
        const d = drive(dt, 7, step.x, step.z, 0.7);
        lookAt(boss.x, 4, boss.z, 0.6);
        if ((d < 0.9 && speed < 0.4 && !path.length) || actT > 4) {
          if (snowOn > 0.9) {
            snowOn = 0;
            begin('shake');
          } else begin(padDistance(pos.x, pos.z) < 3.8 ? 'follow' : rnd() < 0.8 ? 'sit' : 'stand');
        }
        break;
      }
      case 'bark': {
        // up to it, not too close, on the side where Santa is
        const x = tr!.x;
        const z = tr!.z;
        const dx = boss.x - x;
        const dz = boss.z - z;
        const d = Math.hypot(dx, dz) || 1;
        const keep = 6.5;
        // stand off to the side of the line of fire
        const ox = (-dz / d) * 2.8 * side;
        const oz = (dx / d) * 2.8 * side;
        const k = Math.min(keep, d * 0.6);
        goal.set(x + (dx / d) * k + ox, 0, z + (dz / d) * k + oz);
        navigate(dt);
        const g = Math.hypot(goal.x - pos.x, goal.z - pos.z);
        if (g > (barkT > 0 ? 4 : 1.6)) {
          drive(dt, 17, step.x, step.z, 1);
          barkT = 0;
        } else {
          speed = Math.max(0, speed - 30 * dt);
          face(x, z, dt, 7);
          still = true;
          // three barks and a breath
          const was = barkT;
          barkT += dt * 2.7;
          const n = Math.floor(barkT);
          m.barkAt = n % 4 === 3 ? 0 : barkT;
          if (n !== Math.floor(was) && n % 4 !== 3) lifeSignals.bark?.(0.55);
        }
        m.pose = 'bark';
        m.rate = 14;
        lookAt(x, tr!.y, z, 1);
        break;
      }
      default: {
        still = true;
        const st = STILL[act]!;
        m.pose = st.pose;
        speed = Math.max(0, speed - 26 * dt);
        const k = smoothstep(0, 0.4, actT) * smoothstep(0, 0.35, actLen - actT);
        if (act === 'tail') {
          // the tail is always exactly as fast as he is
          still = false;
          speed = 2.6 * k;
          turn += (5.6 * side * k - turn) * damp(6, dt);
          m.look = k;
          m.lookYaw = side * 1.5;
          m.lookPitch = 0.1;
        } else if (act === 'sit' || act === 'stand' || act === 'lie' || act === 'wait') {
          face(boss.x, boss.z, dt, act === 'wait' ? 8 : 2.2);
          if (santa) lookAt(boss.x, 4.2, boss.z, 0.6 + 0.4 * Math.sin(t * 0.5));
        } else turn += (0 - turn) * damp(9, dt);
        if (act === 'dig' || act === 'scratch' || act === 'shake') m.busy = k;
        if (act === 'dig') {
          m.rate = 9;
          if (rnd() < dt * 26 * k) {
            const fx = Math.sin(yaw);
            const fz = Math.cos(yaw);
            flurry.spray(pos.x + fx * 0.6, pos.y + 0.2, pos.z + fz * 0.6, -fx, -fz, 2, 5.5, 0.26);
          }
          snowOn = 1;
        }
        if (act === 'shake' && rnd() < dt * 60 * k) {
          const a = rnd() * TAU;
          flurry.throw(pos.x + Math.cos(a) * 0.5, pos.y + 1.5, pos.z + Math.sin(a) * 0.5, Math.cos(a) * 5, 2 + rnd() * 3, Math.sin(a) * 5, 0.1 + rnd() * 0.12);
        }
        if (act === 'nap') m.rate = 3;
        if (act === 'leg') lookAt(pos.x + Math.sin(yaw + 1.2) * 9, 5, pos.z + Math.cos(yaw + 1.2) * 9, 0.8);
        if (actT > actLen) {
          bored += actT;
          if (act === 'wait') begin(bossRun > 3 || dBoss > 8 ? 'follow' : 'sit');
          else if (act === 'tail') begin('dizzy');
          else if (act === 'dig') begin('shake');
          else if (act === 'sit' || act === 'stand' || act === 'lie') begin(boredom(!!santa));
          else {
            // back to work: looking at him
            begin('sit');
            if (!santa && rnd() < 0.6 && findSpot(boss.x, boss.z, 1, 9)) {
              goal.set(spot.x, 0, spot.z);
              plan = 0;
              begin('settle');
            }
          }
          if (act === 'leg') {
            // side on to the nearest wheel
            let near = PARKED[0];
            for (const p of PARKED) if (Math.hypot(p.x - pos.x, p.z - pos.z) < Math.hypot(near.x - pos.x, near.z - pos.z)) near = p;
            yaw = Math.atan2(near.x - pos.x, near.z - pos.z) - Math.PI / 2;
          }
        }
      }
    }
    if (!still && act !== 'tail' && act !== 'bark') m.pose = 'stand';

    // ---- keep out from under Santa's feet
    if (santa) {
      const dx = pos.x - boss.x;
      const dz = pos.z - boss.z;
      const d = Math.hypot(dx, dz) || 1;
      if (d < 2.5) {
        const push = (2.5 - d) * Math.min(1, dt * 9);
        pos.x += (dx / d) * push;
        pos.z += (dz / d) * push;
        if (still && bossRun > 2 && d < 2.1 && act !== 'bark') begin('follow');
      }
    }

    // ---- the ground
    yaw = wrap(yaw + turn * dt);
    const nx = pos.x + Math.sin(yaw) * speed * dt;
    const nz = pos.z + Math.cos(yaw) * speed * dt;
    if (speed > 0.1 && !host.free(nx, nz, 0.45) && host.free(pos.x, pos.z, 0.45)) {
      // along the wall, not through it
      speed *= 0.6;
      if (host.free(nx, pos.z, 0.45)) pos.x = nx;
      else if (host.free(pos.x, nz, 0.45)) pos.z = nz;
      plan = Math.min(plan, 0.02);
    } else {
      pos.x = nx;
      pos.z = nz;
    }
    pos.y = host.heightAt(pos.x, pos.z);
    const fx = Math.sin(yaw) * 0.6;
    const fz = Math.cos(yaw) * 0.6;
    const slope = Math.atan2(host.heightAt(pos.x + fx, pos.z + fz) - host.heightAt(pos.x - fx, pos.z - fz), 1.2);
    root.position.copy(pos);
    root.rotation.set(0, yaw, 0);
    root.rotateX(-slope);

    m.speed = act === 'tail' ? Math.max(0, speed) / S : speed / S;
    m.turn = turn;
    body.update(dt, t);
    if (speed > 1)
      for (let i = 0; i < 4; i++)
        if (body.landed[i]) {
          const x = body.feet[i * 3] * S;
          const z = body.feet[i * 3 + 2] * S;
          const wx = pos.x + Math.cos(yaw) * x + Math.sin(yaw) * z;
          const wz = pos.z - Math.sin(yaw) * x + Math.cos(yaw) * z;
          lifeSignals.print?.(wx, wz, yaw, 0.3, 0.36, 0.45);
          if (speed > 9) {
            flurry.spray(wx, pos.y + 0.05, wz, -Math.sin(yaw), -Math.cos(yaw), 1, 3, 0.16);
            snowOn = Math.min(1, snowOn + 0.012);
          }
        }
    self.speed = speed;
  }

  const self: Dog = { root, pos, speed: 0, act: () => act, force: begin, update };
  return self;
}
