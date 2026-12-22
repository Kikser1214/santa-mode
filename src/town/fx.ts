/**
 * Everything that hops, pours and bursts in the playable town. All instanced: one draw pair for every
 * gift on screen (bench, arms, in flight), one for coins, one for bits, one for snowballs.
 */
import * as THREE from 'three';
import { additiveFog } from '../render';
import { giftGeometries } from '../assets/tycoon';

export const GIFT_COLORS = [0xe0283d, 0x2fae6a, 0x3a7bf0, 0xf2a52b, 0xd8459a, 0x8b5cf0, 0xf4ead2, 0x19b8c4].map((c) => new THREE.Color(c));

const WHITE = new THREE.Color(1, 1, 1);
const TIMBER = [0x8f5a34, 0xb5794a, 0x6e4327, 0xc93a44, 0xa06a3e].map((c) => new THREE.Color(c));
const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const P = new THREE.Vector3();
const S = new THREE.Vector3();

/** An immediate-mode batch: begin, add..., end. */
class Batch {
  private n = 0;
  constructor(
    readonly meshes: THREE.InstancedMesh[],
    readonly cap: number,
  ) {
    for (const m of meshes) {
      m.count = 0;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    // from the start, not with the first coloured bit: that would be a second shader, built while playing
    const [first] = meshes;
    first.instanceColor ??= new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
  }
  begin() {
    this.n = 0;
  }
  add(p: THREE.Vector3, rx: number, ry: number, rz: number, sx: number, sy = sx, sz = sx, color?: THREE.Color) {
    if (this.n >= this.cap) return;
    M.compose(p, Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz));
    for (const m of this.meshes) m.setMatrixAt(this.n, M);
    if (color) this.meshes[0].setColorAt(this.n, color);
    this.n++;
  }
  end() {
    for (const m of this.meshes) {
      m.count = this.n;
      m.instanceMatrix.needsUpdate = true;
    }
    const c = this.meshes[0].instanceColor;
    if (c) c.needsUpdate = true;
  }
  dispose() {
    for (const m of this.meshes) {
      m.removeFromParent();
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
  }
}

interface Flight {
  kind: 'gift' | 'coin';
  from: THREE.Vector3;
  to: THREE.Vector3 | (() => THREE.Vector3);
  t: number;
  dur: number;
  arc: number;
  color: THREE.Color;
  spin: number;
  size: number;
  done?: () => void;
}
/** A plank on its way into a wall. */
interface Plank {
  a: number;
  r: number;
  y: number;
  at: THREE.Vector3;
  t: number;
  size: number;
  color: THREE.Color;
}
interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  t: number;
  life: number;
  size: number;
  color: THREE.Color;
}

export class TownFx {
  readonly root = new THREE.Group();
  private gifts: Batch;
  private coins: Batch;
  private bitsB: Batch;
  private balls: Batch;
  private snowB: Batch;
  private snow: Bit[] = [];
  private planks: Plank[] = [];
  private flights: Flight[] = [];
  private bits: Bit[] = [];
  /** Snowballs in the air, drawn here, moved by the caller. */
  snowballs: { pos: THREE.Vector3 }[] = [];

  constructor() {
    this.root.name = 'town-fx';
    const g = giftGeometries();
    const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, shadow = false) => {
      const m = new THREE.InstancedMesh(geo, mat, cap);
      m.castShadow = shadow;
      // after Santa's see-through shape, so confetti and gifts never count as something hiding him
      m.renderOrder = 3;
      this.root.add(m);
      return m;
    };
    this.gifts = new Batch(
      [
        inst(g.body, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, emissive: 0x1a1a22 }), 260, true),
        inst(g.ribbon, new THREE.MeshStandardMaterial({ color: 0xf6c24a, roughness: 0.35, metalness: 0.3, emissive: 0x5a3c08 }), 260),
      ],
      260,
    );
    // a fat coin with a raised rim, so it flashes as it turns
    const coin = new THREE.LatheGeometry(
      [[0, -0.05], [0.31, -0.05], [0.34, -0.085], [0.42, -0.085], [0.46, -0.05], [0.46, 0.05], [0.42, 0.085], [0.34, 0.085], [0.31, 0.05], [0, 0.05]].map(([x, y]) => new THREE.Vector2(x, y)),
      18,
    );
    coin.rotateX(Math.PI / 2);
    this.coins = new Batch([inst(coin, new THREE.MeshStandardMaterial({ color: 0xffc83d, roughness: 0.3, metalness: 0.55, emissive: 0xa86a10, emissiveIntensity: 1.1 }), 160)], 160);
    this.bitsB = new Batch([inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), 420)], 420);
    this.balls = new Batch([inst(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, emissive: 0x5a6a90 }), 24)], 24);
    this.snowB = new Batch([inst(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0x3c4c74 }), 150)], 150);
  }

  /** Snow thrown up from a boot that is moving at (vx, vz). */
  kick(at: THREE.Vector3, vx: number, vz: number, n: number, size = 1) {
    for (let i = 0; i < n && this.snow.length < 150; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.2 + Math.random() * 2;
      this.snow.push({
        p: at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.7, 0.1, (Math.random() - 0.5) * 0.7)),
        v: new THREE.Vector3(Math.cos(a) * sp - vx * 0.12, 2.2 + Math.random() * 3.2, Math.sin(a) * sp - vz * 0.12),
        t: 0,
        life: 0.35 + Math.random() * 0.3,
        size: (0.16 + Math.random() * 0.3) * size,
        color: WHITE,
      });
    }
  }

  /** Timber whirls in from all sides and becomes a building `r` metres wide and `h` high. */
  assemble(at: THREE.Vector3, r: number, h: number) {
    const n = 46;
    for (let i = 0; i < n && this.planks.length < 90; i++) {
      this.planks.push({
        a: i * 2.39996,
        r: r * (0.75 + Math.random() * 0.35),
        y: h * Math.pow(i / n, 0.9),
        at: at.clone(),
        // from the ground up
        t: -(i / n) * 0.55,
        size: 0.8 + Math.random() * 0.7,
        color: TIMBER[i % TIMBER.length],
      });
    }
  }

  fly(kind: 'gift' | 'coin', from: THREE.Vector3, to: Flight['to'], o: { dur?: number; arc?: number; color?: number; size?: number; delay?: number; done?: () => void } = {}) {
    if (this.flights.length > 150) {
      o.done?.();
      return;
    }
    this.flights.push({
      kind,
      from: from.clone(),
      to,
      t: -(o.delay ?? 0),
      dur: o.dur ?? 0.38,
      arc: o.arc ?? 3.2,
      color: GIFT_COLORS[(o.color ?? 0) % GIFT_COLORS.length],
      spin: Math.random() * 6 - 3,
      size: o.size ?? 1,
      done: o.done,
    });
  }

  burst(at: THREE.Vector3, n: number, colors: number[], o: { speed?: number; up?: number; size?: number; life?: number } = {}) {
    const cs = colors.map((c) => new THREE.Color(c));
    for (let i = 0; i < n && this.bits.length < 420; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (o.speed ?? 7) * (0.35 + Math.random() * 0.75);
      this.bits.push({
        p: at.clone(),
        v: new THREE.Vector3(Math.cos(a) * sp, (o.up ?? 9) * (0.4 + Math.random() * 0.8), Math.sin(a) * sp),
        t: 0,
        life: (o.life ?? 1) * (0.6 + Math.random() * 0.7),
        size: (o.size ?? 0.3) * (0.6 + Math.random() * 0.8),
        color: cs[i % cs.length],
      });
    }
  }

  /** Draw this frame. `piles` adds the resting gifts. */
  draw(dt: number, t: number, piles: (add: (p: THREE.Vector3, ry: number, size: number, color: number, tilt?: number) => void) => void) {
    this.gifts.begin();
    this.coins.begin();
    piles((p, ry, size, color, tilt = 0) => this.gifts.add(p, 0, ry, tilt, size, size, size, GIFT_COLORS[((color % 8) + 8) % 8]));
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      f.t += dt;
      if (f.t < 0) continue;
      const k = Math.min(1, f.t / f.dur);
      const to = typeof f.to === 'function' ? f.to() : f.to;
      P.lerpVectors(f.from, to, k);
      P.y += Math.sin(k * Math.PI) * f.arc;
      if (f.kind === 'gift') this.gifts.add(P, f.spin * (1 - k), f.spin * k * 2, 0, f.size, f.size, f.size, f.color);
      else this.coins.add(P, 0, t * 9 + f.spin, 0, f.size);
      if (k >= 1) {
        this.flights.splice(i, 1);
        f.done?.();
      }
    }
    this.gifts.end();
    this.coins.end();

    this.bitsB.begin();
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i];
      b.t += dt;
      if (b.t >= b.life) {
        this.bits.splice(i, 1);
        continue;
      }
      b.v.y -= 22 * dt;
      b.p.addScaledVector(b.v, dt);
      if (b.p.y < 0.15) {
        b.p.y = 0.15;
        b.v.multiplyScalar(0.4);
        b.v.y = Math.abs(b.v.y);
      }
      const s = b.size * Math.min(1, (b.life - b.t) * 3);
      this.bitsB.add(b.p, b.t * 7, b.t * 5, 0, s, s * 0.5, s, b.color);
    }
    for (let i = this.planks.length - 1; i >= 0; i--) {
      const b = this.planks[i];
      b.t += dt;
      if (b.t < 0) continue;
      const k = b.t / 0.5;
      if (k >= 1) {
        this.planks.splice(i, 1);
        continue;
      }
      const e = 1 - Math.pow(1 - k, 2.4);
      const r = b.r * (3.2 - 2.4 * e);
      const a = b.a + e * 2.2;
      P.set(b.at.x + Math.cos(a) * r, b.at.y + b.y * e + Math.sin(k * Math.PI) * 2.5, b.at.z + Math.sin(a) * r);
      const s = b.size * Math.min(1, (1 - k) * 5);
      this.bitsB.add(P, b.a * 3 * (1 - e), -a, (1 - e) * 5, 0.42 * s, 0.24 * s, 3.4 * s, b.color);
    }
    this.bitsB.end();

    this.snowB.begin();
    for (let i = this.snow.length - 1; i >= 0; i--) {
      const b = this.snow[i];
      b.t += dt;
      if (b.t >= b.life) {
        this.snow.splice(i, 1);
        continue;
      }
      b.v.y -= 15 * dt;
      b.p.addScaledVector(b.v, dt);
      const k = b.t / b.life;
      this.snowB.add(b.p, 0, b.t * 5, 0, b.size * (0.6 + k) * Math.min(1, (1 - k) * 2.4));
    }
    this.snowB.end();

    this.balls.begin();
    for (const b of this.snowballs) this.balls.add(b.pos, t * 8, t * 6, 0, 1.15);
    this.balls.end();
  }

  dispose() {
    for (const b of [this.gifts, this.coins, this.bitsB, this.balls, this.snowB]) b.dispose();
    this.root.removeFromParent();
  }
}

// ------------------------------------------------------------------ pads painted on the snow

const PAD_SIZE = 7.4;
let padGeo: THREE.PlaneGeometry | null = null;
let beamGeo: THREE.CylinderGeometry | null = null;

export type PadTone = 'gold' | 'red' | 'dim';

/** A sign painted on the ground that fills up as it is paid, with a pillar of light when it matters. */
export class PadView {
  readonly root = new THREE.Group();
  private canvas = document.createElement('canvas');
  private tex: THREE.CanvasTexture;
  private plane: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private beam: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  private sig = '';
  private pop = 0;
  private bump = 0;

  /** Half the side of the painted square, in world units. */
  get half() {
    return (PAD_SIZE / 2) * this.scale;
  }

  constructor(
    x: number,
    y: number,
    z: number,
    readonly scale = 1,
  ) {
    this.canvas.width = this.canvas.height = 320;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    padGeo ??= new THREE.PlaneGeometry(PAD_SIZE, PAD_SIZE).rotateX(-Math.PI / 2) as THREE.PlaneGeometry;
    this.plane = new THREE.Mesh(padGeo, new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.plane.renderOrder = 3;
    this.plane.position.y = 0.16;
    if (!beamGeo) {
      beamGeo = new THREE.CylinderGeometry(2.7, 3.2, 13, 28, 1, true);
      beamGeo.translate(0, 6.5, 0);
      const pos = beamGeo.attributes.position;
      const col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const k = Math.pow(1 - pos.getY(i) / 13, 1.6);
        col.set([k, k, k], i * 3);
      }
      beamGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    this.beam = new THREE.Mesh(
      beamGeo,
      additiveFog(new THREE.MeshBasicMaterial({ color: 0xffb53d, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide, toneMapped: false })),
    );
    this.beam.renderOrder = 14;
    this.root.add(this.plane, this.beam);
    this.root.position.set(x, y, z);
    this.root.scale.setScalar(0.001);
  }

  set(title: string, price: string, fill: number, tone: PadTone) {
    const sig = `${title}|${price}|${Math.round(fill * 40)}|${tone}`;
    if (sig === this.sig) return;
    this.sig = sig;
    const c = this.canvas.getContext('2d')!;
    const W = 320;
    const main = tone === 'gold' ? '#ffcf5c' : tone === 'red' ? '#ff5a68' : '#d3dff7';
    c.clearRect(0, 0, W, W);
    c.save();
    c.beginPath();
    c.roundRect(14, 14, W - 28, W - 28, 52);
    c.fillStyle = tone === 'dim' ? 'rgba(22,34,76,.86)' : 'rgba(12,20,50,.92)';
    c.fill();
    c.clip();
    if (fill > 0) {
      c.fillStyle = tone === 'red' ? 'rgba(224,40,61,.8)' : 'rgba(47,190,106,.85)';
      const h = (W - 28) * Math.min(1, fill);
      c.fillRect(14, W - 14 - h, W - 28, h);
    }
    c.restore();
    c.lineWidth = 11;
    c.strokeStyle = main;
    c.setLineDash(tone === 'dim' ? [22, 18] : []);
    c.beginPath();
    c.roundRect(19, 19, W - 38, W - 38, 48);
    c.stroke();
    c.setLineDash([]);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#ffffff';
    const words = title.toUpperCase().split(' ');
    const lines = title.length > 9 && words.length > 1 ? [words.slice(0, -1).join(' '), words[words.length - 1]] : [title.toUpperCase()];
    let size = lines.length > 1 ? 50 : 62;
    c.font = `900 ${size}px "Arial Black", "Segoe UI Black", Impact, sans-serif`;
    while (size > 24 && Math.max(...lines.map((l) => c.measureText(l).width)) > W - 66) {
      size -= 2;
      c.font = `900 ${size}px "Arial Black", "Segoe UI Black", Impact, sans-serif`;
    }
    const y0 = price ? 108 : W / 2;
    lines.forEach((l, i) => c.fillText(l, W / 2, y0 + (i - (lines.length - 1) / 2) * size * 1.02));
    if (price) {
      c.font = '900 72px "Arial Black", "Segoe UI Black", Impact, sans-serif';
      c.fillStyle = main;
      c.fillText(price, W / 2, 224);
    }
    this.tex.needsUpdate = true;
  }

  /** Santa just paid: a little squash. */
  kick() {
    this.bump = 1;
  }

  update(dt: number, t: number, beam: number) {
    this.pop = Math.min(1, this.pop + dt * 3.2);
    this.bump = Math.max(0, this.bump - dt * 7);
    const k = 1 + 1.7 * Math.pow(this.pop - 1, 3) + 0.7 * Math.pow(this.pop - 1, 2);
    this.root.scale.setScalar(Math.max(0.001, k) * this.scale * (1 + 0.06 * this.bump));
    const b = beam * (0.75 + 0.25 * Math.sin(t * 3.4));
    this.beam.visible = b > 0.02;
    this.beam.material.color.setRGB(1, 0.66, 0.2).multiplyScalar(b);
    this.plane.material.color.setScalar(0.95 + 0.25 * beam);
  }

  dispose() {
    this.root.removeFromParent();
    this.tex.dispose();
    this.plane.material.dispose();
    this.beam.material.dispose();
  }
}

/** The big bouncing arrow over whatever is next, and the small one at Santa's feet that points to it. */
export function createArrows() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffc83d, emissive: 0xd98a10, emissiveIntensity: 1.3, roughness: 0.35 });
  const big = new THREE.Group();
  const head = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.9, 4), mat);
  head.rotation.set(Math.PI, Math.PI / 4, 0);
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.7, 0.95), mat);
  stem.position.y = 1.7;
  big.add(head, stem);
  const shape = new THREE.Shape();
  // long, with a tail: a plain triangle seen at this angle points three ways at once
  shape.moveTo(0, 2.7);
  shape.lineTo(1.35, 0.7);
  shape.lineTo(0.5, 0.7);
  shape.lineTo(0.5, -1.3);
  shape.lineTo(-0.5, -1.3);
  shape.lineTo(-0.5, 0.7);
  shape.lineTo(-1.35, 0.7);
  shape.closePath();
  const flatGeo = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
  const flat = new THREE.Mesh(flatGeo, new THREE.MeshBasicMaterial({ color: 0xffd257, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
  flat.renderOrder = 6;
  // a dark rim: yellow alone gets lost on sunlit snow
  const edge = new THREE.Shape([[0, 3.15], [1.85, 0.46], [0.74, 0.46], [0.74, -1.54], [-0.74, -1.54], [-0.74, 0.46], [-1.85, 0.46]].map(([x, y]) => new THREE.Vector2(x, y)));
  const rimGeo = new THREE.ShapeGeometry(edge).rotateX(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, new THREE.MeshBasicMaterial({ color: 0x141f4a, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 }));
  rim.position.y = -0.03;
  rim.renderOrder = 5;
  flat.add(rim);
  return {
    root: [big, flat] as THREE.Object3D[],
    update(t: number, santa: THREE.Vector3, target: THREE.Vector3 | null, high: number) {
      big.visible = !!target;
      if (target) {
        big.position.set(target.x, target.y + high + 1.6 + Math.abs(Math.sin(t * 3.6)) * 1.5, target.z);
        big.rotation.y = t * 1.7;
      }
      const dx = target ? target.x - santa.x : 0;
      const dz = target ? target.z - santa.z : 0;
      const d = Math.hypot(dx, dz);
      flat.visible = !!target && d > 9;
      if (flat.visible) {
        const push = 4.6 + 0.4 * Math.sin(t * 6);
        flat.position.set(santa.x + (dx / d) * push, santa.y + 0.25, santa.z + (dz / d) * push);
        flat.rotation.y = Math.atan2(dx, dz);
      }
    },
    dispose() {
      big.removeFromParent();
      flat.removeFromParent();
      head.geometry.dispose();
      stem.geometry.dispose();
      flatGeo.dispose();
      rimGeo.dispose();
      rim.material.dispose();
      mat.dispose();
      (flat.material as THREE.Material).dispose();
    },
  };
}
