/** Little picture bubbles over people's heads: what an elf thinks, at a glance. One draw call for all of them. */
import * as THREE from 'three';

export const EMOTES = ['heart', 'sleep', 'money', 'alert', 'note', 'angry', 'idea', 'coffee'] as const;
export type Emote = (typeof EMOTES)[number];

const CELL = 128;
const CAP = 40;

function drawAtlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = CELL * 4;
  c.height = CELL * 2;
  const g = c.getContext('2d')!;
  EMOTES.forEach((e, i) => {
    g.save();
    g.translate((i % 4) * CELL + CELL / 2, Math.floor(i / 4) * CELL + CELL / 2);
    // the bubble, with its tail down
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#141d3d';
    g.lineWidth = 7;
    g.lineJoin = 'round';
    g.beginPath();
    g.arc(0, -8, 44, Math.PI * 0.62, Math.PI * 2.38);
    g.lineTo(0, 54);
    g.closePath();
    g.stroke();
    g.fill();
    g.translate(0, -8);
    g.lineCap = 'round';
    const text = (s: string, col: string, size: number, y = 3) => {
      g.font = `900 ${size}px "Arial Black", "Segoe UI Black", Impact, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = col;
      g.fillText(s, 0, y);
    };
    if (e === 'heart') {
      g.fillStyle = '#e8314a';
      g.beginPath();
      g.moveTo(0, 26);
      g.bezierCurveTo(-44, -4, -26, -36, 0, -14);
      g.bezierCurveTo(26, -36, 44, -4, 0, 26);
      g.fill();
    } else if (e === 'sleep') {
      text('z', '#3a5bd0', 34, 14);
      g.translate(14, -16);
      text('Z', '#3a5bd0', 40);
      g.translate(-32, 8);
      text('z', '#7f97e8', 24, 16);
    } else if (e === 'money') text('$', '#1f9d55', 62);
    else if (e === 'alert') text('!', '#e8314a', 66);
    else if (e === 'note') {
      g.strokeStyle = g.fillStyle = '#8b3fd0';
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(-12, 16);
      g.lineTo(-12, -20);
      g.lineTo(18, -26);
      g.lineTo(18, 10);
      g.stroke();
      for (const [x, y] of [[-19, 17], [11, 11]]) {
        g.beginPath();
        g.ellipse(x, y, 11, 8, -0.4, 0, 7);
        g.fill();
      }
    } else if (e === 'angry') {
      g.strokeStyle = '#d7263d';
      g.lineWidth = 9;
      for (let k = 0; k < 4; k++) {
        g.save();
        g.rotate((k * Math.PI) / 2);
        g.beginPath();
        g.moveTo(7, -26);
        g.quadraticCurveTo(8, -8, 26, -7);
        g.stroke();
        g.restore();
      }
    } else if (e === 'idea') {
      g.fillStyle = '#f7b92c';
      g.beginPath();
      g.arc(0, -8, 20, 0, 7);
      g.fill();
      g.fillStyle = '#59647f';
      g.fillRect(-9, 14, 18, 14);
    } else {
      g.fillStyle = '#7a4a26';
      g.beginPath();
      g.roundRect(-20, -10, 32, 34, 7);
      g.fill();
      g.strokeStyle = '#7a4a26';
      g.lineWidth = 6;
      g.beginPath();
      g.arc(14, 6, 9, -1.4, 1.4);
      g.stroke();
      g.strokeStyle = '#9aa7c4';
      g.lineWidth = 5;
      for (const x of [-11, 3]) {
        g.beginPath();
        g.moveTo(x, -16);
        g.quadraticCurveTo(x + 7, -23, x, -31);
        g.stroke();
      }
    }
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

interface Live {
  on: THREE.Object3D;
  up: number;
  icon: number;
  t: number;
  life: number;
  size: number;
}

export class Emotes {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private live: Live[] = [];
  private data = new Float32Array(CAP * 2);
  private attr: THREE.InstancedBufferAttribute;

  constructor() {
    const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    this.attr = new THREE.InstancedBufferAttribute(this.data, 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aIcon', this.attr);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: drawAtlas() } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec2 aIcon;
        varying vec2 vUv;
        varying float vA;
        void main() {
          float col = mod(aIcon.x, 4.0);
          float row = floor(aIcon.x / 4.0);
          vUv = vec2((uv.x + col) / 4.0, 1.0 - (1.0 - uv.y + row) / 2.0);
          vA = aIcon.y;
          vec4 c = viewMatrix * modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float s = length(instanceMatrix[0].xyz);
          c.xy += position.xy * s;
          // toward the eye a little, so his own hat does not cut it
          c.xyz *= 1.0 - 1.2 / max(4.0, length(c.xyz));
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map;
        varying vec2 vUv;
        varying float vA;
        void main() {
          vec4 c = texture2D(map, vUv);
          if (c.a * vA < 0.02) discard;
          // flat paint, a touch under full white so bloom leaves it alone
          gl_FragColor = vec4(c.rgb * 0.78, c.a * vA);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, CAP);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.mesh.count = 0;
    this.mesh.name = 'emotes';
  }

  /** Show `icon` above `on`, `up` metres over its origin. A new thought replaces the old one. */
  pop(on: THREE.Object3D, icon: Emote, up = 4.4, life = 1.9, size = 2.1): void {
    const old = this.live.findIndex((l) => l.on === on);
    if (old >= 0) this.live.splice(old, 1);
    if (this.live.length >= CAP) this.live.shift();
    this.live.push({ on, up, icon: EMOTES.indexOf(icon), t: 0, life, size });
  }

  update(dt: number): void {
    const m = new THREE.Matrix4();
    let n = 0;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const l = this.live[i];
      l.t += dt;
      if (l.t >= l.life || !l.on.parent) {
        this.live.splice(i, 1);
        continue;
      }
      const a = Math.min(1, l.t / 0.22);
      const pop = 1 + 2.4 * Math.pow(a - 1, 3) + 1.4 * Math.pow(a - 1, 2);
      const out = Math.min(1, (l.life - l.t) / 0.2);
      const s = Math.max(0.001, l.size * pop * (0.6 + 0.4 * out));
      const p = l.on.position;
      m.makeScale(s, s, s).setPosition(p.x, p.y + l.up + Math.sin(l.t * 3) * 0.12, p.z);
      this.mesh.setMatrixAt(n, m);
      this.data[n * 2] = l.icon;
      this.data[n * 2 + 1] = out;
      n++;
    }
    this.mesh.count = n;
    if (n) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.attr.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material.uniforms.map.value as THREE.Texture).dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
