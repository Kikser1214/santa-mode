/**
 * Hand-painted signs for the town props: one small canvas atlas, one material.
 * Deterministic (no Math.random), drawn once on first use.
 */
import * as THREE from 'three';

/** Atlas rectangles in pixels: [x, y, w, h]. */
export const SIGN = {
  noQuestions: [0, 0, 640, 360],
  cashOnly: [640, 0, 384, 248],
} as const;
export type SignRect = readonly [number, number, number, number];

const W = 1024, H = 512;

function lcg(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

/** One word, letter by letter, each a little off: the look of a brush and no ruler. */
function daub(g: CanvasRenderingContext2D, text: string, cx: number, cy: number, px: number, maxW: number, ink: string, seed: number, drips: boolean) {
  const r = lcg(seed);
  g.font = `900 ${px}px "Arial Black", Impact, "Segoe UI Black", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const widths = [...text].map((ch) => g.measureText(ch).width * 0.96);
  const total = widths.reduce((a, b) => a + b, 0);
  const k = Math.min(1, maxW / total);
  let x = cx - (total * k) / 2;
  [...text].forEach((ch, i) => {
    const w = widths[i] * k;
    const ox = x + w / 2, oy = cy + (r() - 0.5) * px * 0.1;
    g.save();
    g.translate(ox, oy);
    g.rotate((r() - 0.5) * 0.16);
    g.scale(k * (0.94 + r() * 0.12), 0.94 + r() * 0.14);
    g.fillStyle = ink;
    g.fillText(ch, 0, 0);
    g.restore();
    if (drips && ch !== ' ' && r() > 0.45) {
      const dx = ox + (r() - 0.5) * w * 0.5;
      const len = px * (0.25 + r() * 0.55);
      g.fillStyle = ink;
      g.beginPath();
      g.roundRect(dx - 3, oy + px * 0.3, 6 + r() * 3, len, 4);
      g.fill();
      g.beginPath();
      g.arc(dx + 1, oy + px * 0.3 + len, 5.5, 0, Math.PI * 2);
      g.fill();
    }
    x += w;
  });
}

function draw(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);

  // NO QUESTIONS: whitewash on a dark stained board
  {
    const [x, y, w, h] = SIGN.noQuestions;
    const r = lcg(7);
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.fillStyle = '#2b2018';
    g.fillRect(x, y, w, h);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = `rgba(${70 + i * 12},${48 + i * 8},${30 + i * 5},0.5)`;
      g.fillRect(x, y + (i * h) / 3 + 3, w, h / 3 - 6);
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillRect(x, y + ((i + 1) * h) / 3 - 3, w, 5);
    }
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? '20,12,6' : '150,110,70'},${0.05 + r() * 0.1})`;
      g.fillRect(x + r() * w, y + r() * h, 30 + r() * 120, 1 + r() * 2);
    }
    daub(g, 'NO', x + w / 2, y + h * 0.27, 150, w * 0.5, '#f2ede0', 3, true);
    daub(g, 'QUESTIONS', x + w / 2, y + h * 0.69, 122, w * 0.9, '#f2ede0', 11, true);
    // nail heads
    for (const [nx, ny] of [[24, 24], [w - 24, 26], [22, h - 24], [w - 26, h - 22]]) {
      g.fillStyle = '#0c0c0c';
      g.beginPath();
      g.arc(x + nx, y + ny, 7, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#8a8a8a';
      g.beginPath();
      g.arc(x + nx - 1.5, y + ny - 1.5, 3, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  // CASH ONLY: marker on a torn bit of cardboard
  {
    const [x, y, w, h] = SIGN.cashOnly;
    const r = lcg(19);
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.fillStyle = '#c9a777';
    g.fillRect(x, y, w, h);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(110,80,40,${0.06 + r() * 0.08})`;
      g.fillRect(x, y + r() * h, w, 1 + r() * 2);
    }
    g.strokeStyle = 'rgba(90,60,30,0.5)';
    g.lineWidth = 3;
    g.strokeRect(x + 6, y + 6, w - 12, h - 12);
    daub(g, 'CASH', x + w / 2, y + h * 0.3, 104, w * 0.8, '#14110f', 5, false);
    daub(g, 'ONLY', x + w / 2, y + h * 0.72, 104, w * 0.8, '#b3121f', 23, false);
    // tape at the corners
    g.fillStyle = 'rgba(190,196,204,0.85)';
    for (const [tx, ty, a] of [[18, 16, -0.7], [w - 18, 16, 0.7]]) {
      g.save();
      g.translate(x + tx, y + ty);
      g.rotate(a);
      g.fillRect(-34, -11, 68, 22);
      g.restore();
    }
    g.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

let _mat: THREE.MeshStandardMaterial | null = null;
/** The one material every painted sign shares. A little self-lit so it reads at night. */
export function signMaterial(): THREE.MeshStandardMaterial {
  if (_mat) return _mat;
  const map = draw();
  _mat = new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.32 });
  return _mat;
}

/** A flat quad facing +Z showing one atlas rectangle. Non-indexed, with position / normal / uv. */
export function signQuad(w: number, h: number, rect: SignRect): THREE.BufferGeometry {
  const src = new THREE.PlaneGeometry(w, h);
  const uv = src.attributes.uv as THREE.BufferAttribute;
  const inset = 2;
  for (let i = 0; i < uv.count; i++) {
    const u = (rect[0] + inset + uv.getX(i) * (rect[2] - inset * 2)) / W;
    const v = 1 - (rect[1] + inset + (1 - uv.getY(i)) * (rect[3] - inset * 2)) / H;
    uv.setXY(i, u, v);
  }
  const g = src.toNonIndexed();
  src.dispose();
  return g;
}
