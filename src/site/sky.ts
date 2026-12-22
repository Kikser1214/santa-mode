// Hero background, drawn in code: night sky, a big moon, a sleigh crossing it, a city skyline
// with lit windows, and snowfall. Static layers are cached; only the sleigh, snow and a few
// twinkles are drawn each frame. With prefers-reduced-motion it renders one still frame.

type Rng = () => number;
function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Flake { x: number; y: number; r: number; v: number; phase: number; depth: number }
interface Star { x: number; y: number; r: number; tw: number }

export interface SkyHandle { stop(): void; drawnOnce: Promise<void> }

export function startSky(canvas: HTMLCanvasElement): SkyHandle {
  const ctx = canvas.getContext('2d')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w = 0, h = 0, dpr = 1;
  let back: HTMLCanvasElement | null = null; // sky + stars + moon
  let front: HTMLCanvasElement | null = null; // skyline
  let flakes: Flake[] = [];
  let twinklers: Star[] = [];
  let moon = { x: 0, y: 0, r: 0 };
  let raf = 0;
  let resolveDrawn!: () => void;
  const drawnOnce = new Promise<void>((r) => (resolveDrawn = r));

  function layout() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = Math.max(1, Math.round(rect.width));
    h = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const portrait = h > w;
    const mr = portrait ? Math.min(w * 0.27, h * 0.13) : Math.min(h * 0.27, w * 0.17);
    moon = portrait
      ? { x: w * 0.72, y: h * 0.17, r: mr }
      : { x: w * 0.75, y: h * 0.36, r: mr };
    back = paintBack();
    front = paintSkyline();
    const r = rng(7);
    const count = Math.round(Math.min(260, (w * h) / 6500));
    flakes = Array.from({ length: count }, () => {
      const depth = r();
      return {
        x: r() * w,
        y: r() * h,
        depth,
        r: 0.6 + depth * depth * 2.6,
        v: 12 + depth * 48,
        phase: r() * Math.PI * 2,
      };
    });
  }

  function offscreen(): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const c = document.createElement('canvas');
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    return [c, g];
  }

  function paintBack(): HTMLCanvasElement {
    const [c, g] = offscreen();
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#050a1c');
    sky.addColorStop(0.45, '#0b1430');
    sky.addColorStop(0.8, '#1a2550');
    sky.addColorStop(1, '#2a2f5e');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);

    // Faint warm horizon (city glow) and a cold aurora wash.
    const glow = g.createRadialGradient(w * 0.4, h * 1.05, 0, w * 0.4, h * 1.05, Math.max(w, h) * 0.7);
    glow.addColorStop(0, 'rgba(255,170,90,0.22)');
    glow.addColorStop(1, 'rgba(255,170,90,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
    const aur = g.createRadialGradient(w * 0.15, h * 0.1, 0, w * 0.15, h * 0.1, w * 0.6);
    aur.addColorStop(0, 'rgba(61,242,255,0.07)');
    aur.addColorStop(1, 'rgba(61,242,255,0)');
    g.fillStyle = aur;
    g.fillRect(0, 0, w, h);

    const r = rng(3);
    twinklers = [];
    const n = Math.round((w * h) / 2600);
    for (let i = 0; i < n; i++) {
      const x = r() * w;
      const y = Math.pow(r(), 1.4) * h * 0.75;
      const s = r();
      const rad = s < 0.92 ? 0.4 + r() * 0.6 : 0.9 + r() * 0.8;
      g.globalAlpha = 0.25 + r() * 0.6;
      g.fillStyle = s > 0.97 ? '#ffe7b8' : '#dfe9f5';
      g.beginPath();
      g.arc(x, y, rad, 0, Math.PI * 2);
      g.fill();
      if (s > 0.93) twinklers.push({ x, y, r: rad + 0.4, tw: r() * 10 });
    }
    g.globalAlpha = 1;

    // Moon halo
    const { x, y, r: mr } = moon;
    const halo = g.createRadialGradient(x, y, mr * 0.8, x, y, mr * 3.2);
    halo.addColorStop(0, 'rgba(255,236,200,0.28)');
    halo.addColorStop(0.35, 'rgba(200,215,255,0.08)');
    halo.addColorStop(1, 'rgba(200,215,255,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, w, h);

    // Moon disc
    const disc = g.createRadialGradient(x - mr * 0.3, y - mr * 0.35, mr * 0.1, x, y, mr);
    disc.addColorStop(0, '#fff8e8');
    disc.addColorStop(0.6, '#f4e6c8');
    disc.addColorStop(1, '#d9c7a4');
    g.fillStyle = disc;
    g.beginPath();
    g.arc(x, y, mr, 0, Math.PI * 2);
    g.fill();

    // Maria and craters, clipped to the disc
    g.save();
    g.beginPath();
    g.arc(x, y, mr, 0, Math.PI * 2);
    g.clip();
    const cr = rng(11);
    for (let i = 0; i < 9; i++) {
      const a = cr() * Math.PI * 2, d = cr() * mr * 0.6;
      const mx = x + Math.cos(a) * d, my = y + Math.sin(a) * d, rr = mr * (0.14 + cr() * 0.22);
      const mg = g.createRadialGradient(mx, my, 0, mx, my, rr);
      const al = 0.1 + cr() * 0.1;
      mg.addColorStop(0, `rgba(165,145,120,${al})`);
      mg.addColorStop(0.6, `rgba(165,145,120,${al * 0.6})`);
      mg.addColorStop(1, 'rgba(165,145,120,0)');
      g.fillStyle = mg;
      g.fillRect(mx - rr, my - rr, rr * 2, rr * 2);
    }
    for (let i = 0; i < 22; i++) {
      const a = cr() * Math.PI * 2, d = Math.sqrt(cr()) * mr * 0.9;
      const rr = mr * (0.012 + cr() * cr() * 0.05);
      const cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d;
      g.fillStyle = 'rgba(150,130,105,0.13)';
      g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,250,235,0.12)';
      g.beginPath(); g.arc(cx - rr * 0.2, cy - rr * 0.2, rr * 0.7, 0, Math.PI * 2); g.fill();
    }
    // Terminator shade on the lower right
    const shade = g.createRadialGradient(x - mr * 0.5, y - mr * 0.5, mr * 0.6, x - mr * 0.3, y - mr * 0.3, mr * 1.9);
    shade.addColorStop(0, 'rgba(20,25,60,0)');
    shade.addColorStop(1, 'rgba(20,25,60,0.45)');
    g.fillStyle = shade;
    g.fillRect(x - mr, y - mr, mr * 2, mr * 2);
    g.restore();
    return c;
  }

  function paintSkyline(): HTMLCanvasElement {
    const [c, g] = offscreen();
    const layers = [
      { seed: 21, base: 0.84, minH: 0.05, maxH: 0.15, col: '#16204a', win: 0.12, wa: 0.35, roof: 'rgba(223,233,245,0.25)' },
      { seed: 22, base: 0.91, minH: 0.05, maxH: 0.17, col: '#0f1838', win: 0.22, wa: 0.6, roof: 'rgba(223,233,245,0.45)' },
      { seed: 23, base: 0.975, minH: 0.04, maxH: 0.1, col: '#080e24', win: 0.28, wa: 0.9, roof: 'rgba(223,233,245,0.75)' },
    ];
    const scale = Math.min(1, Math.max(0.55, w / 1440));
    for (const L of layers) {
      const r = rng(L.seed);
      let x = -10;
      const ground = h * L.base;
      while (x < w + 10) {
        const bw = (40 + r() * 90) * scale * (L.seed === 23 ? 1.2 : 1);
        const bh = h * (L.minH + r() * (L.maxH - L.minH));
        const top = ground - bh;
        const kind = r();
        g.fillStyle = L.col;
        g.beginPath();
        if (kind < 0.22) {
          // pitched roof house
          g.moveTo(x, ground); g.lineTo(x, top + bw * 0.3); g.lineTo(x + bw / 2, top); g.lineTo(x + bw, top + bw * 0.3); g.lineTo(x + bw, ground);
        } else if (kind < 0.32) {
          // tower with spire
          g.rect(x, top, bw, bh);
          g.moveTo(x + bw * 0.4, top); g.lineTo(x + bw * 0.5, top - bh * 0.35); g.lineTo(x + bw * 0.6, top);
        } else {
          g.rect(x, top, bw, bh);
        }
        g.fill();
        // Snow on roof
        g.fillStyle = L.roof;
        if (kind < 0.22) {
          g.beginPath();
          g.moveTo(x - 1, top + bw * 0.3); g.lineTo(x + bw / 2, top - 1); g.lineTo(x + bw + 1, top + bw * 0.3);
          g.lineTo(x + bw + 1, top + bw * 0.3 + 2.5); g.lineTo(x + bw / 2, top + 2); g.lineTo(x - 1, top + bw * 0.3 + 2.5);
          g.fill();
        } else {
          g.fillRect(x - 1, top - 1.5, bw + 2, 3);
        }
        // Chimney on some near houses
        if (L.seed === 23 && kind < 0.22) {
          g.fillStyle = L.col;
          g.fillRect(x + bw * 0.68, top + bw * 0.05, bw * 0.1, bw * 0.22);
          g.fillStyle = L.roof;
          g.fillRect(x + bw * 0.67, top + bw * 0.04, bw * 0.12, 2);
        }
        // Windows
        const cell = 9 * scale + (L.seed - 21) * 2;
        const ww = cell * 0.45, wh = cell * 0.6;
        const startY = kind < 0.22 ? top + bw * 0.35 : top + cell * 0.8;
        for (let wy = startY; wy < ground - cell; wy += cell * 1.3) {
          for (let wx = x + cell * 0.6; wx < x + bw - cell * 0.6; wx += cell) {
            if (r() > L.win) continue;
            const neon = r();
            g.globalAlpha = L.wa * (0.55 + r() * 0.45);
            g.fillStyle = neon > 0.985 ? '#3df2ff' : neon > 0.97 ? '#ff3d81' : neon > 0.5 ? '#ffc46b' : '#ffb35a';
            g.fillRect(wx, wy, ww, wh);
          }
        }
        g.globalAlpha = 1;
        x += bw + r() * 6 * scale;
      }
      // Ground fill below layer
      g.fillStyle = L.col;
      g.fillRect(0, ground, w, h - ground);
    }

    // One rooftop billboard on the near-mid layer: a red candle chart. The trenches, sparingly.
    const bx = w * (w > h ? 0.58 : 0.66), by = h * (w > h ? 0.8 : 0.83), bwid = Math.max(70, 120 * scale), bht = bwid * 0.5;
    g.fillStyle = '#060a1a';
    g.fillRect(bx, by, bwid, bht);
    g.fillRect(bx + bwid * 0.2, by + bht, 3, h * 0.92 - by - bht);
    g.fillRect(bx + bwid * 0.78, by + bht, 3, h * 0.92 - by - bht);
    g.strokeStyle = 'rgba(255,77,90,0.5)';
    g.lineWidth = 1;
    g.strokeRect(bx + 0.5, by + 0.5, bwid - 1, bht - 1);
    const cr = rng(41);
    let level = by + bht * 0.25;
    const n = 9;
    for (let i = 0; i < n; i++) {
      const cx = bx + bwid * (0.1 + (i / n) * 0.82);
      const drop = bht * (0.04 + cr() * 0.1);
      const up = cr() < 0.2;
      const o = level, cl = up ? level - drop * 0.6 : level + drop;
      g.fillStyle = up ? '#35e07a' : '#ff4d5a';
      g.shadowColor = g.fillStyle as string;
      g.shadowBlur = 6;
      g.fillRect(cx, Math.min(o, cl), bwid * 0.05, Math.max(2, Math.abs(cl - o)));
      g.fillRect(cx + bwid * 0.022, Math.min(o, cl) - 3, 1, Math.abs(cl - o) + 6);
      level = Math.min(by + bht * 0.85, cl);
    }
    g.shadowBlur = 0;

    // Fade the very bottom into the page background
    const fade = g.createLinearGradient(0, h * 0.82, 0, h);
    fade.addColorStop(0, 'rgba(8,14,36,0)');
    fade.addColorStop(1, 'rgba(8,13,32,1)');
    g.fillStyle = fade;
    g.fillRect(0, h * 0.82, w, h * 0.18);
    return c;
  }

  // ── Sleigh silhouette ────────────────────────────────────────────────────
  function drawSleigh(t: number) {
    const period = 22;
    const p = ((t % period) / period) * 1.35 - 0.18; // -0.18..1.17, so it is off screen for a while
    if (p < -0.15 || p > 1.15) return;
    const x = w * (1.1 - p * 1.3);
    // Arc that passes across the moon's face
    const k = (x - moon.x) / (w * 0.6);
    const y = moon.y + moon.r * 0.1 + (x - moon.x) * 0.32 + k * k * h * 0.05;
    const s = Math.max(0.55, moon.r / 230); // scale
    const bob = Math.sin(t * 5) * 1.5 * s;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(-s, s); // flying left
    ctx.rotate(-0.3);
    ctx.fillStyle = '#060a18';
    ctx.strokeStyle = '#060a18';
    ctx.lineCap = 'round';
    // Reins
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(12, -12);
    ctx.quadraticCurveTo(70, -22, 150, -20);
    ctx.stroke();
    // Reindeer: 3 pairs (drawn as one silhouette per pair) + lead
    const deer = [40, 75, 110, 145];
    deer.forEach((dx, i) => {
      const gal = Math.sin(t * 9 + i * 0.9);
      drawDeer(dx, -22 - i * 1.5 + gal * 1.5, gal);
    });
    // Sleigh body
    ctx.beginPath();
    ctx.moveTo(-38, -6);
    ctx.quadraticCurveTo(-42, -30, -30, -34);
    ctx.lineTo(-24, -20);
    ctx.lineTo(8, -18);
    ctx.quadraticCurveTo(16, -18, 16, -10);
    ctx.lineTo(12, -2);
    ctx.lineTo(-30, -2);
    ctx.closePath();
    ctx.fill();
    // Runner
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-40, 4);
    ctx.lineTo(14, 4);
    ctx.quadraticCurveTo(24, 4, 22, -4);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-26, -2); ctx.lineTo(-26, 4);
    ctx.moveTo(4, -2); ctx.lineTo(4, 4);
    ctx.stroke();
    // Sack
    ctx.beginPath();
    ctx.ellipse(-26, -34, 11, 12, -0.3, 0, Math.PI * 2);
    ctx.fill();
    // Santa: big tired shoulders, hat with bobble
    ctx.beginPath();
    ctx.ellipse(-6, -28, 12, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-3, -42, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-9, -46);
    ctx.quadraticCurveTo(-6, -58, -16, -56);
    ctx.lineTo(3, -46);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-17, -55, 2.6, 0, Math.PI * 2);
    ctx.fill();
    // Arm holding reins
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-2, -30);
    ctx.lineTo(10, -16);
    ctx.stroke();
    // Rudolph's nose (lead deer head tip), mapped to screen space so the glow stays round
    const lead = deer[deer.length - 1];
    const leadY = -22 - (deer.length - 1) * 1.5 + Math.sin(t * 9 + (deer.length - 1) * 0.9) * 1.5;
    const np = ctx.getTransform().transformPoint(new DOMPoint(lead + 21.5, leadY - 11));
    ctx.restore();

    const nx = np.x / dpr, ny = np.y / dpr, gr = 7 * s + 4;
    const glow = ctx.createRadialGradient(nx, ny, 0, nx, ny, gr);
    glow.addColorStop(0, 'rgba(255,90,90,1)');
    glow.addColorStop(0.25, 'rgba(255,40,60,0.6)');
    glow.addColorStop(1, 'rgba(255,40,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(nx, ny, gr, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawDeer(x: number, y: number, gal: number) {
    ctx.save();
    ctx.translate(x, y);
    // Body
    ctx.beginPath();
    ctx.ellipse(0, 0, 13, 5.5, -0.05, 0, Math.PI * 2);
    ctx.fill();
    // Neck + head
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(10, -2);
    ctx.lineTo(15, -10);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(17.5, -12, 4.4, 2.6, 0.35, 0, Math.PI * 2);
    ctx.fill();
    // Antlers
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(15, -14); ctx.lineTo(12, -22); ctx.lineTo(8, -24);
    ctx.moveTo(12.8, -19); ctx.lineTo(15, -23);
    ctx.moveTo(16, -14); ctx.lineTo(17, -21); ctx.lineTo(20, -24);
    ctx.stroke();
    // Legs in gallop
    ctx.lineWidth = 1.8;
    const a = gal * 0.7;
    const leg = (lx: number, ang: number) => {
      ctx.beginPath();
      ctx.moveTo(lx, 3);
      const kx = lx + Math.sin(ang) * 6, ky = 3 + Math.cos(ang) * 6;
      ctx.lineTo(kx, ky);
      ctx.lineTo(kx + Math.sin(ang * 1.6 + 0.6) * 5, ky + 4);
      ctx.stroke();
    };
    leg(8, 0.9 + a);
    leg(6, 0.4 - a);
    leg(-8, -0.9 - a);
    leg(-10, -0.4 + a);
    // Tail
    ctx.beginPath();
    ctx.ellipse(-13, -2, 2.4, 1.4, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function frame(now: number) {
    const t = now / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (back) ctx.drawImage(back, 0, 0, w, h);
    // twinkles
    for (const s of twinklers) {
      const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.7 + s.tw));
      ctx.globalAlpha = a;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawSleigh(reduced ? 7.6 : t + 6);
    if (front) ctx.drawImage(front, 0, 0, w, h);
    // snow
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.fillStyle = '#eef4ff';
    for (const f of flakes) {
      if (!reduced) {
        f.y += f.v * dt;
        f.x += Math.sin(t * 0.6 + f.phase) * (6 + f.depth * 14) * dt - 8 * dt;
        if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
        if (f.x < -4) f.x = w + 4;
      }
      ctx.globalAlpha = 0.25 + f.depth * 0.65;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    resolveDrawn();
    if (!reduced && running) raf = requestAnimationFrame(frame);
  }

  let last = performance.now();
  let running = true;
  layout();
  frame(performance.now());

  let resizeTimer = 0;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      layout();
      if (reduced) frame(performance.now());
    }, 120);
  };
  window.addEventListener('resize', onResize);

  // Pause when the hero is off screen.
  const io = new IntersectionObserver(([e]) => {
    if (reduced) return;
    if (e.isIntersecting && !running) {
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    } else if (!e.isIntersecting && running) {
      running = false;
      cancelAnimationFrame(raf);
    }
  });
  io.observe(canvas);

  return {
    drawnOnce,
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('resize', onResize);
    },
  };
}
