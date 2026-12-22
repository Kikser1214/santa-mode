/**
 * Everybody in town who is not the dog. A lost penguin tour group, a cat on the warm van, crows, an owl who judges,
 * a fox with somebody's present, two hares and a seal. One herd (one draw), the far ones think less often.
 */
import * as THREE from 'three';
import { VAN, VAN_YAW } from '../../sim/townmap';
import { plotPosition } from '../../workshop/layout';
import { createHerd, type Animal } from './herd';
import type { Flurry } from './flurry';
import { blockers, clamp, damp, DECOR, dice, padDistance, RESERVED, smoothstep, TAU, wrap } from './shared';
import type { LifeHost, LifeState } from './types';

export const CRITTERS = 'life_critters';

/** Heights things sit at, measured from the models (metres above the ground). */
/** Along the top of the van's neon sign (bld_van, drawn at 2.1 x 0.92): the only warm seat at the pole. */
const VAN_SEAT = { ahead: 2.42, side: 1.2, y: 7.5, yaw: Math.PI / 2 };
const CANE = { x: -24.55, z: 20.55, y: 4.42 };
const HOLE = { x: RESERVED[0].x, z: RESERVED[0].z };

interface Beast {
  /** Where it is, to decide how often it thinks. */
  x: number;
  z: number;
  owed: number;
  update(dt: number, t: number, c: Ctx): void;
}
interface Ctx {
  santa: THREE.Vector3 | null;
  run: number;
  dog: THREE.Vector3;
}

export interface Critters {
  mesh: THREE.SkinnedMesh;
  update(dt: number, t: number, s: LifeState, dog: THREE.Vector3): void;
  /** Dev: is the fox out. */
  foxOn(): boolean;
  /** Dev: where everybody is. */
  where(): Record<string, THREE.Vector3>;
}

export function createCritters(host: LifeHost, flurry: Flurry): Critters {
  const PENGUINS = 6;
  const CROWS = 6;
  const list: string[][] = [];
  for (let i = 0; i < PENGUINS; i++) list.push(i ? ['penguin'] : ['penguin', 'paddle']);
  for (let i = 0; i < CROWS; i++) list.push(['crow']);
  list.push(['cat'], ['owl'], ['fox', 'loot'], ['hare'], ['hare'], ['seal']);
  const { mesh, animals } = createHerd(CRITTERS, list);
  const S = host.scale;
  const rnd = dice(90210);
  let n = 0;
  const take = () => animals[n++];
  const beasts: Beast[] = [];
  let foxOn = false;

  const open = (x: number, z: number, r: number): boolean => {
    if (padDistance(x, z) < 4.2 || !host.free(x, z, r)) return false;
    for (const c of blockers) if (Math.hypot(x - c.x, z - c.z) < c.r + r) return false;
    for (const c of DECOR) if (Math.hypot(x - c[0], z - c[1]) < c[2] + r) return false;
    return Math.hypot(x - HOLE.x, z - HOLE.z) > 3.4 + r;
  };
  const plots = Array.from({ length: 12 }, (_, i) => plotPosition(i));
  /** A way that does not lead through a ruin or somebody's decorations. */
  const clean = (way: THREE.Vector3[]): boolean => {
    for (let i = 1; i < way.length; i++) {
      const a = way[i - 1];
      const b = way[i];
      const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1.5);
      for (let k = i === 1 ? 2 : 0; k <= n; k++) {
        const x = a.x + ((b.x - a.x) * k) / n;
        const z = a.z + ((b.z - a.z) * k) / n;
        for (const p of plots) if (Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) < 9.3) return false;
        for (const c of blockers) if (Math.hypot(x - c.x, z - c.z) < c.r + 0.8) return false;
        for (const c of DECOR) if (Math.hypot(x - c[0], z - c[1]) < c[2] + 0.6) return false;
        if (Math.hypot(x - HOLE.x, z - HOLE.z) < 3.2) return false;
      }
    }
    return true;
  };
  /** How close the nearest pair of boots or paws is, and which way it is from (x, z). */
  const threat = { d: 99, x: 0, z: 0 };
  const near = (x: number, z: number, c: Ctx) => {
    const a = c.santa ? Math.hypot(c.santa.x - x, c.santa.z - z) : 99;
    const b = Math.hypot(c.dog.x - x, c.dog.z - z);
    const p = a < b && c.santa ? c.santa : c.dog;
    threat.d = Math.min(a, b);
    threat.x = p.x;
    threat.z = p.z;
    return threat;
  };
  const put = (a: Animal, x: number, y: number, z: number, yaw: number, size: number) => {
    a.root.position.set(x, y, z);
    a.root.rotation.set(0, yaw, 0);
    a.root.scale.setScalar(size);
  };

  // ================================================================ penguins: the tour was sold as Antarctica
  {
    const size = S * 1.12;
    const GAP = 1.75;
    const STEP = 0.25;
    const LEN = 80;
    const tx = new Float32Array(LEN);
    const tz = new Float32Array(LEN);
    let head = 0;
    const lead = new THREE.Vector3(HOLE.x - 5.5, 0, HOLE.z - 1);
    for (let i = 0; i < LEN; i++) {
      tx[(LEN - i) % LEN] = lead.x + Math.min(i * STEP, 5) * 0.8;
      tz[(LEN - i) % LEN] = lead.z + Math.min(i * STEP, 5) * 0.2 + Math.max(0, i * STEP - 5) * 0.5;
    }
    const birds = Array.from({ length: PENGUINS }, (_, i) => ({
      a: take(), i, x: lead.x, z: lead.z, yaw: -1.4, step: i * 0.37, v: 0, belly: 0, wantBelly: 0,
      ox: 0, oz: 0, vx: 0, vz: 0, down: 0, spin: 0, big: size * (i === PENGUINS - 1 ? 0.72 : 1 - (i % 3) * 0.05), look: 0,
    }));
    let path: THREE.Vector3[] = [];
    let at = 0;
    let wait = 3;
    let slide = 0;
    let left = 0;
    let yaw = -1.4;
    const target = new THREE.Vector3();
    const nextStop = () => {
      // somewhere worth photographing: not far, not on a pad
      for (let k = 0; k < 24; k++) {
        // the twelve streets, somewhere between the plaza and the ring road
        const a = (Math.floor(rnd() * 12) / 12) * TAU + (rnd() - 0.5) * 0.08;
        const r = 24 + rnd() * 24;
        target.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        const d = Math.hypot(target.x - lead.x, target.z - lead.z);
        if (d < 14 || d > 48 || !open(target.x, target.z, 2)) continue;
        path = host.route(lead, target);
        if (clean(path)) break;
      }
      if (!path.length) path = [target.clone()];
      at = Math.min(1, path.length - 1);
      slide = rnd() < 0.55 ? 5 + rnd() * 10 : 0;
      left = 60;
    };
    beasts.push({
      x: lead.x, z: lead.z, owed: 0,
      update(dt, t, c) {
        // ---- the guide
        let v = 0;
        if (wait > 0) {
          wait -= dt;
          if (wait <= 0) nextStop();
        } else {
          const p = path[at] ?? target;
          const d = Math.hypot(p.x - lead.x, p.z - lead.z);
          if (d < 1.4) {
            if (at < path.length - 1) at++;
            else wait = 4 + rnd() * 3;
          }
          left -= dt;
          if (left < 0) wait = 1;
          yaw = wrap(yaw + clamp(wrap(Math.atan2(p.x - lead.x, p.z - lead.z) - yaw), -2.6 * dt, 2.6 * dt));
          if (slide > 0 && left < 57) slide -= dt * birds[0].v;
          const sliding = slide > 0 && left < 57;
          birds[0].wantBelly = sliding ? 1 : 0;
          v = birds[0].down > 0 ? 0 : sliding ? 6.5 : 2.1;
        }
        const g = birds[0];
        g.v += (v - g.v) * damp(3, dt);
        const ax = lead.x + Math.sin(yaw) * g.v * dt;
        const az = lead.z + Math.cos(yaw) * g.v * dt;
        lead.set(ax, 0, az);
        while (Math.hypot(lead.x - tx[head], lead.z - tz[head]) > STEP) {
          const d = Math.hypot(lead.x - tx[head], lead.z - tz[head]);
          const nx = tx[head] + ((lead.x - tx[head]) / d) * STEP;
          const nz = tz[head] + ((lead.z - tz[head]) / d) * STEP;
          head = (head + 1) % LEN;
          tx[head] = nx;
          tz[head] = nz;
        }
        this.x = lead.x;
        this.z = lead.z;
        // ---- everybody else believes the guide
        for (const b of birds) {
          const back = (b.i * GAP) / STEP;
          const k0 = (head - Math.floor(back) + LEN * 2) % LEN;
          const k1 = (k0 - 1 + LEN) % LEN;
          const f = back % 1;
          const gx = b.i ? tx[k0] + (tx[k1] - tx[k0]) * f : lead.x;
          const gz = b.i ? tz[k0] + (tz[k1] - tz[k0]) * f : lead.z;
          const px = b.x;
          const pz = b.z;
          const pull = b.i ? damp(5 - b.i * 0.3, dt) : 1;
          b.x += (gx - b.x) * pull;
          b.z += (gz - b.z) * pull;
          const vx = (b.x - px) / Math.max(dt, 1e-3);
          const vz = (b.z - pz) / Math.max(dt, 1e-3);
          const sp = Math.hypot(vx, vz);
          if (b.i) {
            b.v += (sp - b.v) * damp(8, dt);
            // down on the belly where the one in front went down
            if (g.wantBelly !== b.wantBelly && Math.abs(b.v - 5) > 1.5) b.wantBelly = b.v > 4 ? 1 : 0;
            if (b.v < 3) b.wantBelly = 0;
          }
          // Santa coming through: skittles
          const wx = b.x + b.ox;
          const wz = b.z + b.oz;
          const th = near(wx, wz, c);
          if (th.d < 1.9 && b.down <= 0 && (c.run > 3 || th.x === c.dog.x)) {
            const dx = wx - th.x;
            const dz = wz - th.z;
            const d = Math.hypot(dx, dz) || 1;
            const kick = 5 + c.run * 0.35;
            b.vx = (dx / d) * kick;
            b.vz = (dz / d) * kick;
            b.down = 2.2 + rnd();
            b.spin = (rnd() - 0.5) * 14;
            flurry.spray(wx, 0.3, wz, dx / d, dz / d, 7, 4, 0.22);
          }
          if (b.down > 0) {
            b.down -= dt;
            b.ox += b.vx * dt;
            b.oz += b.vz * dt;
            const drag = Math.exp(-1.7 * dt);
            b.vx *= drag;
            b.vz *= drag;
            b.spin *= drag;
            b.yaw = wrap(b.yaw + b.spin * dt);
          } else {
            // waddle back into line as if nothing had happened
            const o = Math.hypot(b.ox, b.oz);
            const s = Math.min(1, (2.4 * dt) / Math.max(o, 1e-3));
            b.ox -= b.ox * s;
            b.oz -= b.oz * s;
            const hx = vx - (o > 0.1 ? (b.ox / o) * 2.4 : 0);
            const hz = vz - (o > 0.1 ? (b.oz / o) * 2.4 : 0);
            if (Math.hypot(hx, hz) > 0.4) b.yaw = wrap(b.yaw + wrap(Math.atan2(hx, hz) - b.yaw) * damp(7, dt));
          }
          const belly = b.down > 0.5 ? 1 : b.wantBelly;
          b.belly += (belly - b.belly) * damp(belly ? 9 : 5, dt);
          const walk = clamp(b.v / 1.6 + Math.hypot(b.ox, b.oz) * 2, 0, 1) * (1 - b.belly);
          b.step += dt * (1.2 + 1.3 * walk) * walk * 1.45;
          const w = b.step * TAU;
          const B = b.a.b;
          const x = b.x + b.ox;
          const z = b.z + b.oz;
          put(b.a, x, host.heightAt(x, z) + b.belly * 0.09 * size, z, b.yaw, b.big);
          const hop = Math.sin(clamp(b.belly, 0, 1) * Math.PI) * 0.12;
          b.a.root.rotation.set(b.belly * 1.42, b.yaw, Math.sin(w) * 0.17 * walk + b.belly * 0.08 * Math.sin(t * 5 + b.i), 'YXZ');
          b.a.root.position.y += hop * size;
          const idle = 1 - walk;
          B.footL.position.z = b.a.rest.footL.z + Math.cos(w) * 0.05 * walk;
          B.footL.position.y = b.a.rest.footL.y + Math.max(0, -Math.sin(w)) * 0.045 * walk;
          B.footR.position.z = b.a.rest.footR.z - Math.cos(w) * 0.05 * walk;
          B.footR.position.y = b.a.rest.footR.y + Math.max(0, Math.sin(w)) * 0.045 * walk;
          B.footL.rotation.x = B.footR.rotation.x = b.belly * 1.2;
          const panic = b.down > 0 ? 1 : 0;
          const flap = 0.35 * walk + 0.08 * Math.sin(t * 2 + b.i);
          B.wingL.rotation.z = flap + b.belly * 0.7 + panic * 0.6 * Math.sin(t * 26);
          B.wingR.rotation.z = -flap - b.belly * 0.7 - panic * 0.6 * Math.sin(t * 26 + 1);
          B.body.rotation.y = 0.12 * Math.sin(w) * walk;
          // looking for Antarctica
          const seek = Math.sin(t * 0.9 + b.i * 2.1) * Math.sin(t * 0.37 + b.i);
          let ly = seek * 1.1 * idle;
          if (c.santa && threat.d < 9 && b.down <= 0) ly = clamp(wrap(Math.atan2(c.santa.x - x, c.santa.z - z) - b.yaw), -1.5, 1.5);
          b.look += (ly - b.look) * damp(5, dt);
          B.head.rotation.set(-b.belly * 1.1 + 0.08 * Math.sin(w * 2) * walk, b.look * (1 - b.belly * 0.5), 0.25 * seek * idle);
          if (B.paddle) {
            const up = wait > 0 ? 1 : 0.4;
            B.wingR.rotation.z = -0.5 - 0.5 * up - 0.25 * up * Math.sin(t * 4.5);
            B.wingR.rotation.x = -0.25;
            B.paddle.rotation.set(0.25, 0, -B.wingR.rotation.z);
            B.paddle.scale.setScalar(Math.max(0.001, 1 - b.belly));
          }
          if (b.belly > 0.8 && (b.v > 4 || b.down > 1) && rnd() < dt * 14) flurry.throw(x, 0.25, z, (rnd() - 0.5) * 3, 1.5 + rnd() * 1.5, (rnd() - 0.5) * 3, 0.2);
        }
      },
    });
  }

  // ================================================================ crows
  for (let i = 0; i < CROWS; i++) {
    const a = take();
    const size = S * (1.25 + 0.15 * (i % 3));
    let x = 14 + i * 1.7;
    let z = 24 + (i % 2) * 2.2;
    let yaw = i * 1.3;
    const from = new THREE.Vector3();
    const to = new THREE.Vector3();
    let fly = -1;
    let dur = 1;
    let high = 5;
    let idle = rnd() * 3;
    let act = 0;
    let nerve = 5.5 + rnd() * 3;
    let bend = 0;
    let wings = 0;
    const me: Beast = {
      x, z, owed: 0,
      update(dt, t, c) {
        const B = a.b;
        if (fly < 0) {
          const th = near(x, z, c);
          const far = c.santa ? Math.hypot(c.santa.x - x, c.santa.z - z) : 0;
          if (th.d < nerve || (far > 34 && rnd() < dt * 0.6)) {
            // up and round to the other side of whatever is going on
            const cx = c.santa ? c.santa.x : 0;
            const cz = c.santa ? c.santa.z : 18;
            for (let k = 0; k < 20; k++) {
              const q = rnd() * TAU;
              const r = 12 + rnd() * 13;
              to.set(cx + Math.cos(q) * r, 0, cz - 4 + Math.sin(q) * r * 0.8);
              if (open(to.x, to.z, 1) && Math.hypot(to.x - x, to.z - z) > 9) break;
            }
            to.y = host.heightAt(to.x, to.z);
            from.set(x, host.heightAt(x, z), z);
            dur = Math.hypot(to.x - x, to.z - z) / 10.5 + 0.7;
            high = 4.5 + rnd() * 3.5;
            bend = (rnd() - 0.5) * 9;
            fly = 0;
            nerve = 5 + rnd() * 3.5;
            flurry.spray(x, 0.2, z, 0, 0, 2, 2.5, 0.14);
          }
        }
        let y = 0;
        if (fly >= 0) {
          fly += dt / dur;
          const k = Math.min(1, fly);
          const e = k * k * (3 - 2 * k) * 0.5 + k * 0.5;
          const px = x;
          const pz = z;
          const dx = to.x - from.x;
          const dz = to.z - from.z;
          const l = Math.hypot(dx, dz) || 1;
          const side = Math.sin(e * Math.PI) * bend;
          x = from.x + dx * e - (dz / l) * side;
          z = from.z + dz * e + (dx / l) * side;
          const up = Math.pow(Math.sin(Math.pow(k, 0.75) * Math.PI), 0.8) * high;
          y = from.y + (to.y - from.y) * e + up;
          const h = Math.atan2(x - px, z - pz);
          if (dt > 0) yaw = wrap(yaw + wrap(h - yaw) * damp(10, dt));
          wings += (1 - wings) * damp(16, dt);
          const flapAmp = k < 0.55 ? 1 : k > 0.86 ? 0.9 : 0.18;
          const w = Math.sin(t * (17 + i) + i) * flapAmp;
          B.wingL.rotation.z = 0.15 + w * 0.85;
          B.wingR.rotation.z = -B.wingL.rotation.z;
          B.tipL.rotation.z = Math.sin(t * (17 + i) + i - 0.9) * 0.6 * flapAmp;
          B.tipR.rotation.z = -B.tipL.rotation.z;
          B.body.rotation.set(k < 0.2 ? -0.35 : k > 0.85 ? -0.7 : 0.1, 0, clamp(wrap(h - yaw) * 2, -0.6, 0.6));
          B.head.rotation.set(0, 0, 0);
          if (fly >= 1) {
            fly = -1;
            idle = 0.6 + rnd();
            act = 0;
          }
        } else {
          y = host.heightAt(x, z);
          wings += (0 - wings) * damp(14, dt);
          idle -= dt;
          if (idle < 0) {
            act = rnd() < 0.55 ? 1 : rnd() < 0.5 ? 2 : 0;
            idle = 0.7 + rnd() * 1.8;
            if (act === 2) yaw = wrap(yaw + (rnd() - 0.5) * 2.4);
          }
          let peck = 0;
          let hop = 0;
          if (act === 1) peck = Math.max(0, Math.sin(t * 9 + i)) ** 2;
          if (act === 2 && open(x + Math.sin(yaw), z + Math.cos(yaw), 0.5)) {
            hop = Math.abs(Math.sin(t * 8 + i));
            x += Math.sin(yaw) * dt * 1.5;
            z += Math.cos(yaw) * dt * 1.5;
          }
          y += hop * 0.25;
          B.body.rotation.set(peck * 0.95, 0, 0);
          const snap = Math.round(Math.sin(t * 0.8 + i * 2) * 2.4) / 2.4;
          B.head.rotation.set(peck * 0.4, B.head.rotation.y + (snap * 0.9 * (1 - peck) - B.head.rotation.y) * damp(18, dt), 0);
        }
        const ws = Math.max(0.001, wings * 1.3);
        B.wingL.scale.setScalar(ws);
        B.wingR.scale.setScalar(ws);
        B.legs.scale.y = fly >= 0 && fly < 0.85 ? 0.3 : 1;
        B.tail.rotation.x = 0.08 * Math.sin(t * 3 + i);
        me.x = x;
        me.z = z;
        put(a, x, y, z, yaw, size);
      },
    };
    beasts.push(me);
  }

  // ================================================================ the cat: neon is warm
  {
    const a = take();
    const B = a.b;
    const size = S * 1.2;
    let wake = 0;
    let ly = 0;
    let rage = 0;
    let check = 0;
    let home = true;
    const sx = Math.sin(VAN_YAW);
    const cx = Math.cos(VAN_YAW);
    const van = { x: VAN[0] + sx * VAN_SEAT.ahead + cx * VAN_SEAT.side, y: VAN_SEAT.y, z: VAN[1] + cx * VAN_SEAT.ahead - sx * VAN_SEAT.side };
    beasts.push({
      x: van.x, z: van.z, owed: 0,
      update(dt, t, c) {
        if ((check -= dt) < 0) {
          check = 0.5;
          // no van, no sign: the edge of the plaza will have to do
          home = !host.free(VAN[0], VAN[1], 0.3);
        }
        const x = home ? van.x : -21.5;
        const z = home ? van.z : 12.5;
        const yaw = VAN_YAW + VAN_SEAT.yaw;
        const dd = Math.hypot(c.dog.x - x, c.dog.z - z);
        const ds = c.santa ? Math.hypot(c.santa.x - x, c.santa.z - z) : 99;
        const hot = dd < 6.5 ? 1 : 0;
        wake += ((ds < 11 || hot ? 1 : 0) - wake) * damp(ds < 11 || hot ? 2.5 : 0.7, dt);
        rage += (hot - rage) * damp(5, dt);
        const look = hot ? c.dog : (c.santa ?? c.dog);
        const want = clamp(wrap(Math.atan2(look.x - x, look.z - z) - yaw), -1.6, 1.6) * wake;
        ly += (want - ly) * damp(hot ? 9 : 2.2, dt);
        const br = Math.sin(t * (1.5 + rage * 5));
        put(a, x, host.heightAt(x, z) + (home ? van.y : 0), z, yaw, size);
        B.body.scale.set(1 + br * 0.015, 1 + br * 0.03 + rage * 0.14, 1 - rage * 0.06);
        B.head.rotation.set(0.62 * (1 - wake) + rage * 0.12, ly, 0.22 * (1 - wake) + 0.05 * Math.sin(t * 0.7));
        B.head.position.y = a.rest.head.y - 0.055 * (1 - wake);
        const twitch = 0.4 * smoothstep(0.94, 1, Math.sin(t * 1.9) * Math.sin(t * 0.77));
        B.earL.rotation.set(-rage * 0.5, 0, -rage * 0.85 + twitch);
        B.earR.rotation.set(-rage * 0.5, 0, rage * 0.85);
        const flick = Math.pow(Math.max(0, Math.sin(t * 0.9)), 6);
        B.tail1.rotation.y = 0.04 * Math.sin(t) + rage * 0.35 * Math.sin(t * 7);
        B.tail2.rotation.y = flick * 0.25 * Math.sin(t * 8) + rage * 0.5 * Math.sin(t * 7 - 0.8);
        B.tail3.rotation.set(-0.3 * flick, flick * 0.7 * Math.sin(t * 8 - 0.7) + rage * 0.7 * Math.sin(t * 7 - 1.6), 0);
      },
    });
  }

  // ================================================================ the owl: sees you when you're sleeping
  {
    const a = take();
    const B = a.b;
    let y = 0;
    let goal = 0;
    let hold = 0;
    let puff = 0;
    beasts.push({
      x: CANE.x, z: CANE.z, owed: 0,
      update(dt, t, c) {
        put(a, CANE.x, host.heightAt(CANE.x, CANE.z) + CANE.y, CANE.z, 0.6, S * 1.25);
        if ((hold -= dt) < 0) {
          hold = 0.7 + rnd() * 1.6;
          const to = c.santa ?? c.dog;
          goal = clamp(wrap(Math.atan2(to.x - CANE.x, to.z - CANE.z) - 0.6), -2.9, 2.9);
          if (rnd() < 0.16) goal = (rnd() < 0.5 ? -1 : 1) * 2.9;
          if (rnd() < 0.12) puff = 1;
        }
        puff = Math.max(0, puff - dt * 0.9);
        // heads like this do not turn, they arrive
        y += clamp(goal - y, -7 * dt, 7 * dt);
        const p = Math.sin(puff * Math.PI);
        const sh = p * 0.12 * Math.sin(t * 38);
        B.body.scale.set(1 + p * 0.16, 1 + 0.01 * Math.sin(t * 2), 1 + p * 0.16);
        B.body.rotation.set(0, sh, 0.04 * Math.sin(t * 0.6));
        B.head.rotation.set(0.12, y, 0.3 * smoothstep(0.6, 0.9, Math.sin(t * 0.5)));
        B.wingL.rotation.z = p * 0.5 + Math.abs(sh);
        B.wingR.rotation.z = -B.wingL.rotation.z;
      },
    });
  }

  // ================================================================ the fox: redistribution of wealth
  {
    const a = take();
    const B = a.b;
    const size = S * 1.22;
    let x = 60;
    let z = 30;
    let yaw = 0;
    let v = 0;
    let path: THREE.Vector3[] = [];
    let at = 0;
    let away = 9;
    let phase = 0;
    let loot = 1;
    let hunt = 0;
    let bolt = 0;
    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();
    const me: Beast = {
      x, z, owed: 0,
      update(dt, t, c) {
        const cx = c.santa ? c.santa.x : 0;
        const cz = c.santa ? c.santa.z : 22;
        const seen = Math.hypot(cx - x, cz - z);
        if (away > 0) {
          away -= dt;
          a.root.scale.setScalar(0.0001);
          foxOn = false;
          if (away <= 0) {
            // across the far side of the picture, from one edge to the other
            let ok = false;
            for (let k = 0; k < 24 && !ok; k++) {
              const q0 = rnd() * TAU;
              const q1 = rnd() * TAU;
              const r = 48 + rnd() * 3;
              p0.set(Math.cos(q0) * r, 0, Math.sin(q0) * r);
              p1.set(Math.cos(q1) * r, 0, Math.sin(q1) * r);
              // in from one side of the picture, out at the other
              const l = p0.x - cx;
              const m = p1.x - cx;
              if (l * m > 0 || Math.min(Math.abs(l), Math.abs(m)) < 20 || p0.z > cz + 4 || p1.z > cz + 4) continue;
              if (Math.hypot(l, p0.z - cz) > 60 || !host.free(p0.x, p0.z, 0.6) || !host.free(p1.x, p1.z, 0.6)) continue;
              path = host.route(p0, p1);
              ok = clean(path);
            }
            if (!ok) {
              away = 3;
              return;
            }
            at = Math.min(1, path.length - 1);
            x = p0.x;
            z = p0.z;
            yaw = Math.atan2(p1.x - x, p1.z - z);
            loot = rnd() < 0.7 ? 1 : 0;
            hunt = -2.5 - rnd() * 3;
            bolt = 0;
          }
          return;
        }
        foxOn = true;
        const p = path[at];
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < 1.3 && at < path.length - 1) at++;
        else if (d < 1.3 || seen > 75) {
          away = 14 + rnd() * 16;
          return;
        }
        const th = near(x, z, c);
        if (th.d < 11) bolt = 2;
        bolt -= dt;
        // without a present in the way he can go after what is under the snow
        if (!loot && bolt < 0 && (hunt > 0 || seen < 32)) hunt += dt;
        const pounce = hunt > 0 && hunt < 5.2 && bolt < 0;
        let want = bolt > 0 ? 14 : 5.2;
        if (pounce) want = 0;
        else if (loot && bolt < 0 && Math.sin(t * 0.8) > 0.86) want = 0;
        v += clamp(want - v, -20 * dt, 16 * dt);
        yaw = wrap(yaw + clamp(wrap(Math.atan2(p.x - x, p.z - z) - yaw), -5 * dt, 5 * dt) * (v > 0.5 ? 1 : 0));
        let up = 0;
        let pitch = 0;
        let wave = 0;
        let look = 0;
        if (pounce) {
          // listen, crouch, up, and in head first; think about it for a while
          const h = hunt;
          look = h < 1.4 ? Math.sin(h * 7) * 0.5 : 0;
          if (h > 1.4 && h < 1.9) up = -0.09;
          if (h >= 1.9 && h < 2.6) {
            const k = (h - 1.9) / 0.7;
            up = Math.sin(k * Math.PI) * 0.75 + k * -0.02;
            pitch = -0.8 + k * 2.3;
            x += Math.sin(yaw) * dt * 3.2;
            z += Math.cos(yaw) * dt * 3.2;
          } else if (h >= 2.6 && h < 4.4) {
            pitch = 1.42 + 0.06 * Math.sin(t * 9);
            up = -0.03;
            wave = 1;
            if (h - dt < 2.6) flurry.spray(x + Math.sin(yaw), 0.3, z + Math.cos(yaw), 0, 0, 16, 5, 0.3);
          } else if (h >= 4.4) {
            pitch = 1.42 * Math.max(0, 1 - (h - 4.4) * 3);
            look = Math.sin(t * 30) * 0.3;
          }
        }
        x += Math.sin(yaw) * v * dt;
        z += Math.cos(yaw) * v * dt;
        const gal = smoothstep(7, 11, v);
        phase += dt * (v / (1.25 + 1.6 * gal));
        const w = phase * TAU;
        const go = smoothstep(0.2, 1.5, v);
        put(a, x, host.heightAt(x, z) + up * size + go * 0.05 * Math.abs(Math.sin(w)), z, yaw, size);
        // round the shoulders, not the toes
        B.body.rotation.x = pitch * 0.85 + gal * 0.16 * Math.sin(w);
        B.chest.rotation.x = pitch * 0.15 - gal * 0.28 * Math.sin(w);
        const amp = 0.6 + 0.3 * gal;
        const off = gal > 0.5 ? 0.5 : Math.PI;
        B.armL.rotation.x = -Math.sin(w) * amp * go - wave * 0.7;
        B.armR.rotation.x = -Math.sin(w + off) * amp * go - wave * 0.7;
        B.legL.rotation.x = -Math.sin(w + (gal > 0.5 ? 2.6 : Math.PI)) * amp * go + wave * (0.5 + 0.7 * Math.sin(t * 13));
        B.legR.rotation.x = -Math.sin(w + (gal > 0.5 ? 3 : 0)) * amp * go + wave * (0.5 + 0.7 * Math.sin(t * 13 + 2.4));
        B.head.rotation.set((loot ? -0.22 : 0.05) + pitch * 0.1 + (hunt > 0 && hunt < 1.9 ? 0.45 : 0), look + 0.3 * Math.sin(t * 1.4) * (1 - gal), hunt > 0 && hunt < 1.4 ? 0.35 * Math.sin(t * 4) : 0);
        B.tail1.rotation.set(0.25 - gal * 0.15 + wave * 0.5, 0.18 * Math.sin(w * 0.5 + t), 0);
        B.tail2.rotation.set(-0.15 + 0.12 * Math.sin(w - 1), 0.3 * Math.sin(t * 2.6 - 0.8), 0);
        B.earL.rotation.set(-gal * 0.7, 0, 0);
        B.earR.rotation.set(-gal * 0.7, 0, 0);
        B.loot.scale.setScalar(loot ? 1 : 0.001);
        me.x = x;
        me.z = z;
      },
    };
    beasts.push(me);
  }

  // ================================================================ hares
  const HOMES: readonly (readonly [number, number])[] = [[-33, 26], [36, -8.5]];
  for (const [hx, hz] of HOMES) {
    const a = take();
    const B = a.b;
    const size = S * 1.2;
    let x = hx;
    let z = hz;
    let yaw = rnd() * 6;
    let hop = -1;
    let rest = rnd() * 2;
    let far = 1;
    let len = 0;
    let scared = 0;
    const me: Beast = {
      x, z, owed: 0,
      update(dt, t, c) {
        const th = near(x, z, c);
        if (th.d < 9) scared = 1.6;
        scared -= dt;
        if (hop < 0) {
          rest -= dt * (scared > 0 ? 12 : 1);
          if (rest < 0) {
            const flee = scared > 0;
            let dir = flee ? Math.atan2(x - th.x, z - th.z) + (rnd() - 0.5) * 0.9 : Math.hypot(x - hx, z - hz) > 4.5 ? Math.atan2(hx - x, hz - z) : rnd() * TAU;
            far = flee ? 2.6 : 0.7 + rnd() * 0.8;
            for (let k = 0; k < 8; k++) {
              if (open(x + Math.sin(dir) * far, z + Math.cos(dir) * far, 0.7)) break;
              dir += (k % 2 ? 1 : -1) * 0.6 * (k + 1);
              if (k === 7) far = 0;
            }
            yaw = dir;
            len = flee ? 0.24 : 0.34;
            hop = 0;
          }
        } else {
          hop += dt / len;
          x += Math.sin(yaw) * far * Math.min(dt / len, 1);
          z += Math.cos(yaw) * far * Math.min(dt / len, 1);
          if (hop >= 1) {
            hop = -1;
            rest = rnd() < 0.5 ? 0.15 : 1.5 + rnd() * 4;
            if (scared > 0) flurry.spray(x, 0.15, z, -Math.sin(yaw), -Math.cos(yaw), 2, 3, 0.16);
          }
        }
        const k = hop >= 0 ? hop : 0;
        const air = Math.sin(k * Math.PI);
        put(a, x, host.heightAt(x, z) + air * (0.35 + far * 0.18), z, yaw, size);
        const sit = hop < 0 && scared < 0 ? smoothstep(0.35, 0.8, Math.sin(t * 0.7 + hx)) : 0;
        B.body.rotation.x = hop >= 0 ? -0.4 + k * 0.9 : -sit * 0.75;
        B.back.rotation.x = hop >= 0 ? 1.0 * air : sit * 0.75;
        B.front.rotation.x = -0.9 * air + sit * 0.3;
        B.head.rotation.set(sit * 0.6 + 0.05 * Math.sin(t * 11) * (1 - air), 0.4 * Math.sin(t * 0.9 + hx) * (1 - air), 0);
        const e = 0.2 * Math.sin(t * 1.3 + hx);
        B.earL.rotation.set(-0.9 * air + e, 0, 0);
        B.earR.rotation.set(-1.1 * air - e, 0, 0);
        me.x = x;
        me.z = z;
      },
    };
    beasts.push(me);
  }

  // ================================================================ the seal
  {
    const a = take();
    const B = a.b;
    const size = S * 1.5;
    let up = 0;
    let want = 1;
    let clock = 3;
    let clap = 0;
    let ly = 0;
    let yaw = -0.5;
    beasts.push({
      x: HOLE.x, z: HOLE.z, owed: 0,
      update(dt, t, c) {
        const ds = c.santa ? Math.hypot(c.santa.x - HOLE.x, c.santa.z - HOLE.z) : 99;
        const dd = Math.hypot(c.dog.x - HOLE.x, c.dog.z - HOLE.z);
        clock -= dt;
        if (dd < 3.6 && want) {
          want = 0;
          clock = 2.5;
        } else if (clock < 0) {
          want = want ? 0 : 1;
          clock = want ? 7 + rnd() * 7 : 1.6 + rnd() * 2;
          if (want) {
            yaw = -0.9 + rnd() * 1.4;
            flurry.spray(HOLE.x, 0.4, HOLE.z, 0, 0, 12, 5, 0.2);
          }
        }
        up += (want - up) * damp(want ? 6 : 8, dt);
        if (want && ds < 13 && clap <= 0 && rnd() < dt * 0.9) clap = 1.6;
        clap = Math.max(0, clap - dt);
        const to = c.santa && ds < 30 ? c.santa : c.dog;
        ly += (clamp(wrap(Math.atan2(to.x - HOLE.x, to.z - HOLE.z) - yaw), -1.3, 1.3) - ly) * damp(3, dt);
        put(a, HOLE.x, host.heightAt(HOLE.x, HOLE.z) + (-0.86 + up * 0.86 + 0.02 * Math.sin(t * 1.8)) * size, HOLE.z, yaw, size);
        B.body.rotation.set(0.08 * Math.sin(t * 1.1), ly * 0.3, 0.05 * Math.sin(t * 0.8));
        B.head.rotation.set(-0.12 - (clap > 0 ? 0.3 : 0), ly * 0.7, 0.28 * Math.sin(t * 0.63));
        const cl = clap > 0 ? 0.75 + 0.55 * Math.sin(t * 19) : 0.05 * Math.sin(t * 2);
        B.flipL.rotation.set(-clap * 0.4, -cl, 0);
        B.flipR.rotation.set(-clap * 0.4, cl, 0);
      },
    });
  }

  const ctx: Ctx = { santa: null, run: 0, dog: new THREE.Vector3() };
  const was = new THREE.Vector3();
  let first = true;
  return {
    mesh,
    foxOn: () => foxOn,
    where: () => Object.fromEntries(animals.map((a, i) => [`${list[i][0]}${i}`, a.root.position])),
    update(dt, t, s, dog) {
      dt = Math.min(dt, 0.1);
      ctx.santa = s.santa;
      ctx.dog = dog;
      if (s.santa) {
        const v = Math.hypot(s.santa.x - was.x, s.santa.z - was.z) / Math.max(dt, 1e-3);
        ctx.run += (Math.min(v, 20) - ctx.run) * damp(10, dt);
        was.copy(s.santa);
      } else ctx.run = 0;
      const cx = s.santa ? s.santa.x : 0;
      const cz = s.santa ? s.santa.z - 8 : 14;
      for (const b of beasts) {
        b.owed += dt;
        // out of the picture: four thoughts a second will do
        const far = Math.hypot(b.x - cx, b.z - cz);
        if (!first && far > 42 && b.owed < 0.22) continue;
        b.update(Math.min(b.owed, 0.25), t, ctx);
        b.owed = 0;
      }
      first = false;
    },
  };
}
