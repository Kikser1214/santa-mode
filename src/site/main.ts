// Santa Mode website: everything that moves. The words and the HTML are in page.ts. Plain TypeScript + CSS on the game's
// own interface kit (src/ui/simple). No network, no chain.
import '../ui/simple';
import './style.css';
import { chooseDemo, letterDemo } from './demos';
import { renderPage } from './page';
import { startSky } from './sky';

declare global {
  interface Window {
    __ready?: boolean;
  }
}

const PLAY = 'play.html';
const num = (q: string) => {
  const v = new URLSearchParams(location.search).get(q);
  return v ? Number(v) : undefined;
};
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ------------------------------------------------------------------ mount

const root = document.getElementById('site')!;
// The finished site arrives with its text already in the page (vite.config.ts writes it in). It is drawn here only on the
// dev server and for pretend amounts like ?raised=43000.
const raised = num('raised');
const shipped = num('shipped');
if (!root.childElementCount || raised !== undefined || shipped !== undefined) root.innerHTML = renderPage(raised, shipped);
const $ = <T extends Element>(q: string) => root.querySelector<T>(q)!;
const $$ = <T extends Element>(q: string) => [...root.querySelectorAll<T>(q)];

$('#try-choose').replaceWith(chooseDemo());
// Phones get the later eras with their lists folded, so the roadmap is not a mile long.
if (matchMedia('(max-width: 820px)').matches)
  $$<HTMLDetailsElement>('.era:not(.era--next, .era--live) .era__more').forEach((d) => {
    d.open = false;
    d.classList.add('folds');
  });

// the track runs round the four steps, whatever size they are, and the train follows it
const circuit = $<HTMLElement>('.circuit');
const lay = new ResizeObserver(() => {
  const m = 30;
  const w = circuit.clientWidth - m;
  const h = circuit.clientHeight - m;
  const r = 100;
  const d = `M${m + r} ${m}H${w - r}A${r} ${r} 0 0 1 ${w} ${m + r}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${m + r}A${r} ${r} 0 0 1 ${m} ${h - r}V${m + r}A${r} ${r} 0 0 1 ${m + r} ${m}Z`;
  circuit.querySelectorAll('path[class^=t]').forEach((p) => p.setAttribute('d', d));
  circuit.style.setProperty('--path', `path("${d}")`);
  circuit.style.setProperty('--len', `${2 * (w - m + h - m) - 8 * r + 2 * Math.PI * r}`);
});
lay.observe(circuit);
$('#try-letters').replaceWith(letterDemo(PLAY));

// hero film: a tall cut for phones; a still picture for people who asked for less motion
const heroV = $<HTMLVideoElement>('.hero__v');
const tall = matchMedia('(max-aspect-ratio: 4/5)');
const setHero = () => {
  const name = tall.matches ? 'builds-itself-tall' : 'builds-itself';
  heroV.poster = `/media/${name}.webp`;
  if (reduced) return;
  heroV.src = `/media/${name}.mp4`;
  heroV.play().catch(() => {});
};
setHero();
tall.addEventListener('change', setHero);

const nv = $<HTMLElement>('.nav');
const onScroll = () => nv.classList.toggle('nav--on', scrollY > innerHeight * 0.55);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

// the explainer film
const film = $<HTMLVideoElement>('#film');
$$<HTMLElement>('[data-watch]').forEach((b) =>
  b.addEventListener('click', () => {
    $('.film').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
    film.play().catch(() => {});
  }),
);
film.addEventListener('play', () => $('.film').classList.add('on'));

// small loops load and run only while they are on screen
const seen = new IntersectionObserver(
  (es) => {
    for (const e of es) {
      const m = e.target as HTMLVideoElement;
      if (e.isIntersecting) {
        if (!m.src) m.src = m.dataset.src!;
        m.play().catch(() => {});
      } else m.pause();
    }
  },
  { rootMargin: '120px' },
);
if (reduced) $$<HTMLVideoElement>('.loop').forEach((m) => ((m.src = m.dataset.src!), (m.controls = true)));
else [heroV, ...$$('.loop')].forEach((m) => seen.observe(m));

// a fully clipped picture never counts as visible, so the browser would not fetch it before the button is pressed
const near = new IntersectionObserver(
  (es) => {
    for (const e of es) {
      if (!e.isIntersecting) continue;
      e.target.querySelector<HTMLImageElement>('.era__col')!.loading = 'eager';
      near.unobserve(e.target);
    }
  },
  { rootMargin: '300px' },
);
$$('.era').forEach((e) => near.observe(e));

$$<HTMLElement>('.cmp').forEach((c) => {
  const input = c.querySelector('input')!;
  input.addEventListener('input', () => c.style.setProperty('--x', `${input.value}%`));
});
$$<HTMLButtonElement>('.peek').forEach((b) =>
  b.addEventListener('click', () => {
    const on = b.closest('.era')!.classList.toggle('peeking');
    b.setAttribute('aria-pressed', String(on));
    b.firstElementChild!.textContent = on ? 'Back to blueprint' : 'See the plan in colour';
  }),
);
$$<HTMLButtonElement>('[data-copy]').forEach((b) =>
  b.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(b.dataset.copy!);
      b.textContent = 'Copied';
      setTimeout(() => (b.textContent = 'Copy'), 2000);
    } catch {
      // some in-app browsers refuse: mark the address instead, ready to copy by hand
      const code = b.closest('.coin, dd')?.querySelector('code');
      if (code) getSelection()?.selectAllChildren(code);
    }
  }),
);

// once the first screen is up, fetch the other pictures one after another: a fast thumb must not outrun them
const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
const ahead = async () => {
  for (const m of $$<HTMLImageElement>('img[loading=lazy]:not(.era__col)')) {
    m.loading = 'eager';
    if (!m.complete) await new Promise((done) => (m.addEventListener('load', done, { once: true }), m.addEventListener('error', done, { once: true })));
  }
};
if (!saver) addEventListener('load', () => setTimeout(ahead, 600));

startSky($<HTMLCanvasElement>('.end__sky'));
window.__ready = true;
