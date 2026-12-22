// Santa Mode website. Plain TypeScript + CSS on the game's own interface kit (src/ui/simple). No network, no chain.
import { HAT, art, type ArtName } from '../ui/simple';
import './style.css';
import { buildlog, type LogPicture } from './buildlog';
import { chooseDemo, letterDemo } from './demos';
import { links } from './links';
import { computeRoadmap, formatMoney, type EraView } from './progress';
import { roadmap } from './roadmap';
import { startSky } from './sky';
import { stats } from './stats';

declare global {
  interface Window {
    __ready?: boolean;
  }
}

const PLAY = 'play.html';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const ic = (n: ArtName) => art(n).outerHTML;
const num = (q: string) => {
  const v = new URLSearchParams(location.search).get(q);
  return v ? Number(v) : undefined;
};
const v = computeRoadmap(roadmap, num('raised'), num('shipped'));
const money = (n: number, short = false) => formatMoney(roadmap, n, short);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Phones get the later eras with their lists folded, so the roadmap is not a mile long. */
const phone = matchMedia('(max-width: 820px)').matches;
const date = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

const STATE: Record<EraView['state'], string> = { live: 'In the game', building: 'Being built now', funded: 'Paid for, next in line', funding: 'Filling up', locked: 'Later' };

const btn = (cls: string, href: string, label: string, sub = '') =>
  `<a class="sx-btn ${cls}" href="${href}"><span class="tx"><span class="lb">${label}</span>${sub ? `<span class="sb">${sub}</span>` : ''}</span></a>`;
const logo = (tag = 'div') => `<${tag} class="logo" role="img" aria-label="Santa Mode"><span class="a" aria-hidden="true"><i class="hat">${HAT}</i>Santa</span><span class="b" aria-hidden="true">Mode</span></${tag}>`;

/** A bank of snow in the colour of the next section, drawn over the bottom edge of this one. */
const drift = (color: string, flip = false) =>
  `<svg class="drift${flip ? ' drift--flip' : ''}" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true"><path fill="${color}" d="M0 74C90 38 190 30 300 52s170 46 290 30S800 18 930 26s180 62 290 58 160-40 220-52v89H0z"/></svg>`;

// ------------------------------------------------------------------ sections

function nav() {
  return `
  <header class="nav">
    <a class="nav__brand" href="#top" aria-label="Santa Mode, back to top">${logo('span')}</a>
    <nav aria-label="Sections"><a href="#game">The game</a><a href="#builds">How it builds itself</a><a href="#log">Build log</a><a href="#roadmap">Roadmap</a><a href="#questions">Questions</a></nav>
    ${btn('red small', PLAY, 'Play')}
  </header>`;
}

function hero() {
  const n = v.next;
  return `
  <section class="hero" id="top">
    <video class="hero__v" muted loop playsinline aria-label="The North Pole town builds itself, month by month, from ruins to a glowing Christmas town"></video>
    <div class="hero__in wrap">
      ${logo()}
      <h1>The Santa game that builds itself.</h1>
      <p class="hero__p">Run the North Pole for a year. Fly one night. ${links.contractAddress ? 'An AI crew keeps building the next part, and the coin’s trading fees pay for it.' : 'An AI crew keeps building the next part. When the coin is out, its trading fees will pay for it.'}</p>
      <div class="hero__cta">${btn('red huge', PLAY, 'Play now')}<button type="button" class="sx-btn pale" data-watch><span class="tx"><span class="lb">Explain it to me</span><span class="sb">1 minute film, with Santa</span></span></button></div>
      <p class="hero__fine"><b class="adult">18+</b> Runs in your browser. No download, no wallet.</p>
    </div>
    <a class="now" href="#roadmap">
      <span class="now__a"><i class="dot"></i>${v.building ? 'Being built now' : 'In the game now'}: <b>${esc((v.building ?? v.live ?? v.eras[0]).era.name)}</b></span>
      ${n ? `<span class="now__b">Next: <b>${esc(n.era.name)}</b><span class="now__bar"><i style="width:${(n.fill * 100).toFixed(1)}%"></i></span>${links.contractAddress || v.raised ? `${money(v.raised)} of ${money(n.to)}` : 'the coin is not out yet'}</span>` : '<span class="now__b">Every era is paid for</span>'}
    </a>
    ${drift('var(--paper)')}
  </section>`;
}

function what() {
  const cards: [ArtName, string, string][] = [
    ['gift', 'The game', 'You are Santa. You have one year to rebuild the North Pole, and one night to deliver the gifts. The letters come from crypto people. Some of them are lying.'],
    ['gear', 'The builder', 'One person says what they want. A crew of AI agents does the rest: they make the models, write the code, test it and put it in the game.'],
    ['bags', 'The coin', 'Santa Mode gets its own memecoin. Its trading fees go into a build fund. When the fund reaches the next target on the roadmap, the crew builds the next part.'],
  ];
  return `
  <section class="what" id="what">
    <div class="wrap what__grid">
      <div class="film">
        <video id="film" controls preload="none" playsinline poster="/media/explained.webp" src="/media/explained.mp4"><track kind="captions" srclang="en" label="English" src="/media/explained.vtt" default /></video>
        <button type="button" class="film__play" data-watch aria-label="Play the film, 1 minute 12 seconds, with sound"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M20 11l34 21-34 21z"/></svg></button>
      </div>
      <div class="what__txt">
        <h2>So what is this?</h2>
        <ul>${cards.map(([i, t, p]) => `<li>${ic(i)}<div><h3>${t}</h3><p>${p}</p></div></li>`).join('')}</ul>
      </div>
    </div>
    ${drift('var(--snowy)', true)}
  </section>`;
}

const clip = (name: string, alt: string) => `<div class="clip"><video class="loop" muted loop playsinline preload="none" poster="/media/${name}.webp" data-src="/media/${name}.mp4" aria-label="${esc(alt)}"></video></div>`;

function game() {
  const page = (a: string, b: string) => `<div class="cal" aria-hidden="true"><span>${a}</span><b>${b}</b></div>`;
  return `
  <section class="game" id="game">
    <div class="wrap">
      <header class="head"><h2>One run is one year.</h2><p>It starts in January with an empty field. It ends on Christmas morning with a grade. In between, everybody wants something from you.</p></header>

      <div class="step">
        ${clip('play-build', 'Santa stands on a pad, pays, and a building pops up')}
        <div class="step__t">${page('Jan to', 'Nov')}<h3>Stand on it, pay, and it pops up.</h3><p>No menus. You run around as Santa. Stand on a glowing pad and the building goes up in front of you. Elves make gifts, you carry them. A whole year takes about four minutes.</p></div>
      </div>

      <div class="step step--flip">
        ${clip('play-choose', 'Santa with a stack of gifts between the sleigh and the van')}
        <div class="step__t"><h3>Every gift has two places to go.</h3><p>The sleigh is for Christmas. It gives you <b class="c-spirit">Spirit</b>, the magic for the big night. The van pays <b class="c-cash">cash</b> and brings <b class="c-heat">Heat</b>. You need cash to pay the elves. At 100 Heat you are arrested.</p><div id="try-choose"></div></div>
      </div>

      <div class="step">
        ${clip('play-trouble', 'Santa throws snowballs at a thief')}
        <div class="step__t"><h3>Then somebody robs you.</h3><p>The Humbug steals gifts and runs. Saucers take your elves. Lawyers, auditors and influencers turn up with offers. Throw snowballs at the first two. The others need an answer.</p></div>
      </div>

      <div class="step step--mail">
        <div id="try-letters"></div>
        <div class="step__t">${page('1', 'Dec')}<h3>The letters come from the trenches.</h3><p>Holders who held. Devs who got robbed. Cabals who tip very well. You read, and you decide: gift, coal or nothing. There are ${stats.letters} letters in the game, and some of the sweet ones are lying to you.</p></div>
      </div>

      <div class="step">
        ${clip('play-night', 'Santa’s sleigh flies over a city at night and drops a gift down a chimney')}
        <div class="step__t">${page('24', 'Dec')}<h3>Then you deliver it all in one night.</h3><p>Every promise you made is now a chimney. Steer to the light, drop on green, throw coal at anything that chases you, and finish before the sun comes up. First person or third person.</p></div>
      </div>

      <div class="grades">
        <div class="grades__row" aria-hidden="true">${['F', 'D', 'C', 'B', 'A', 'S'].map((g) => `<span class="g g--${g}">${g}</span>`).join('')}</div>
        <div><h3>Then you find out what you are.</h3><p>A grade, a title and ${stats.badges} badges, some of them shameful. Your town stays and next January gets harder. Survive five Christmases and you have finished the game.</p></div>
        ${btn('red', PLAY, 'Play now')}
      </div>
    </div>
    ${drift('var(--blue)')}
  </section>`;
}

/** The build fund, in the same drawing style as the game's icons. */
const JAR = `<span class="sx-i" aria-hidden="true"><svg viewBox="0 0 64 64"><g stroke="#0a1026" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><path d="M14 20c-4 4-5 8-5 14v14c0 7 4 11 11 11h24c7 0 11-4 11-11V34c0-6-1-10-5-14z" fill="#cfe9ff"/><path d="M10 38c8-4 14 3 22 0s15-3 22 0v10c0 7-4 11-11 11H20c-7 0-10-4-10-11z" fill="#f6c35a"/><rect x="13" y="8" width="38" height="12" rx="5" fill="#e0283d"/><circle cx="24" cy="48" r="5" fill="#ffd97a"/><circle cx="40" cy="50" r="5" fill="#ffd97a"/></g><path d="M17 27v6" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg></span>`;

/** Seen from above, driving to the right: engine, a wagon of coins, a wagon of gifts. */
const CARS = [
  '<rect x="-28" y="-14" width="56" height="28" rx="9" fill="#e0283d"/><rect x="-28" y="-16" width="24" height="32" rx="6" fill="#ffc53d"/><circle cx="12" cy="0" r="7" fill="#39425f"/><path d="M28-8c5 4 5 12 0 16" fill="#8d1022"/>',
  '<rect x="-26" y="-14" width="52" height="28" rx="6" fill="#7a4a24"/><circle cx="-13" cy="-3" r="7" fill="#ffd97a"/><circle cx="0" cy="4" r="7" fill="#f6c35a"/><circle cx="13" cy="-3" r="7" fill="#ffd97a"/>',
  '<rect x="-26" y="-14" width="52" height="28" rx="6" fill="#7a4a24"/><rect x="-19" y="-9" width="17" height="17" rx="3" fill="#35b86b"/><rect x="3" y="-8" width="16" height="16" rx="3" fill="#4fb7f2"/><path d="M-10.500-9v17M11-8v16" stroke="#fff3d0" stroke-width="4"/>',
];

function builds() {
  const steps: [string, string, string][] = [
    [ic('bags'), 'The coin trades', 'Trades pay a small fee. That fee is the money for the game. There is no other plan.'],
    [JAR, 'The fund fills up', 'The fees go into the build fund. The team counts them and moves the bar on this page by hand.'],
    [ic('gear'), 'The crew gets to work', 'The fund reaches a target, and the AI agents get the job. The boss checks every result.'],
    [ic('gift'), 'You play it', 'The new part goes into the game. The bar starts on the next one.'],
  ];
  const crew: [string, string, string][] = [
    ['boss', 'The boss', 'The one human. Says what they want. Says no a lot.'],
    ['lead', 'The lead', 'Splits the job, hands it out, checks everything.'],
    ['maker', 'Model makers', 'Write scripts. Blender turns them into buildings, elves and fur.'],
    ['coder', 'Coders', 'Rules, flying, menus, music. All of it.'],
    ['tester', 'Testers', 'Play it badly on purpose and complain in writing.'],
  ];
  return `
  <section class="blue builds" id="builds">
    <div class="wrap">
      <header class="head"><h2>How a game builds itself</h2><p>It goes round in a circle. Every time round, the game is bigger.</p></header>
      <div class="circuit">
        <svg class="circuit__t" aria-hidden="true"><path class="t1" /><path class="t2" /><path class="t3" /></svg>
        <ol class="loop4">${steps.map(([i, t, p], k) => `<li><span class="loop4__i">${i}<b aria-hidden="true">${k + 1}</b></span><div><h3>${t}</h3><p>${p}</p></div><svg class="arr" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3v30M8 22l12 13 12-13"/></svg></li>`).join('')}</ol>
        <div class="train" aria-hidden="true">${CARS.map((c, k) => `<svg style="--k:${k}" viewBox="-34 -20 68 40"><g stroke="#0a1026" stroke-width="3" stroke-linejoin="round">${c}</g></svg>`).join('')}</div>
      </div>
      <p class="again">…and round again.</p>

      <div class="crew">
        <h3>Who is “the crew”?</h3>
        <ul>${crew.map(([k, t, p]) => `<li class="crew--${k}"><img src="/site/crew-${k}.webp" alt="" loading="lazy" width="240" height="240" /><b>${t}</b><p>${p}</p></li>`).join('')}</ul>
      </div>
      <dl class="count" aria-label="Built so far">
        <div><dt>lines of code</dt><dd>${stats.codeLines.toLocaleString('en-US')}</dd></div>
        <div><dt>3D model files</dt><dd>${stats.models}</dd></div>
        <div><dt>letters to Santa</dt><dd>${stats.letters}</dd></div>
        <div><dt>automatic tests</dt><dd>${stats.tests}</dd></div>
      </dl>
    </div>
    ${drift('var(--paper)', true)}
  </section>`;
}

function picture(p: LogPicture) {
  if (p.kind === 'image') return `<div class="shot"><img src="${p.src}" alt="${esc(p.alt)}" loading="lazy" width="1280" height="720" /></div>`;
  return `<div class="shot cmp" style="--x:50%">
    <img src="${p.before}" alt="${esc(p.alt)}" loading="lazy" width="1280" height="720" />
    <img class="cmp__b" src="${p.after}" alt="" loading="lazy" width="1280" height="720" />
    <span class="cmp__l">${esc(p.beforeLabel)}</span><span class="cmp__r">${esc(p.afterLabel)}</span><i class="cmp__line" aria-hidden="true"></i>
    <input type="range" min="0" max="100" value="50" aria-label="Slide between ${esc(p.beforeLabel)} and ${esc(p.afterLabel)}" />
  </div>`;
}

function log() {
  return `
  <section class="log" id="log">
    <div class="wrap">
      <header class="head"><h2>The build log</h2><p>What the crew was told, and what it made of it. Newest first.</p></header>
      <ol>${buildlog
        .map(
          (b) => `
        <li class="entry${b.picture ? '' : ' entry--short'}">
          <div class="entry__t"><time datetime="${b.date}">${date(b.date)}</time><p class="order"><span>The boss</span>${esc(b.order)}</p><h3>${esc(b.title)}</h3>${b.lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>
          ${b.picture ? picture(b.picture) : ''}
        </li>`,
        )
        .join('')}</ol>
    </div>
    ${drift('var(--blue)')}
  </section>`;
}

const LOCO = `<svg class="loco" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#0a1026" stroke-width="3" stroke-linejoin="round"><path d="M14 8h36v12H14z" fill="#ffc53d"/><path d="M18 20h28v26H18z" fill="#e0283d"/><path d="M23 25h18v10H23z" fill="#bfefff"/><path d="M12 44h40l-5 12H17z" fill="#8d1022"/><circle cx="32" cy="41" r="4" fill="#ffe9a8"/></g></svg>`;

function eraRow(e: EraView) {
  const { era, state } = e;
  const next = e === v.next;
  const paid = state === 'live' || state === 'building' || state === 'funded';
  const goal = era.goal === 0 ? 'The launch' : paid ? `Paid for at ${money(e.to)}` : `Starts at ${money(e.to)}`;
  return `
  <li class="era era--${state}${next ? ' era--next' : ''}" id="era-${era.id}">
    <div class="era__pic">
      <img class="era__blue" src="/site/era-${era.id}-blue.webp" alt="${esc(era.picture)}" loading="lazy" width="1200" height="1200" />
      <img class="era__col" src="/site/era-${era.id}.webp" alt="${state === 'live' ? esc(era.picture) : ''}" loading="lazy" width="1200" height="1200" />
      ${state === 'live' ? '' : `<button type="button" class="peek" aria-pressed="false"><span>See the plan in colour</span></button>`}
    </div>
    <div class="rail" aria-hidden="true"><i style="height:${(e.fill * 100).toFixed(2)}%"></i><b>${era.id}</b>${next ? `<span class="rail__loco" style="top:max(64px, ${(e.fill * 100).toFixed(2)}%)">${LOCO}</span>` : ''}</div>
    <div class="era__t">
      <p class="era__s"><span class="chip">${next && !paid ? 'Next' : STATE[state]}</span><span>${goal}</span></p>
      <h3><span class="sr">Era ${era.id}: </span>${esc(era.name)}</h3>
      <p class="era__tag">${esc(era.tagline)}</p>
      <p>${esc(era.pitch)}</p>
      <details class="era__more${phone && !next && state !== 'live' ? ' folds"' : '" open'}><summary>What’s in it</summary><ul>${era.ships.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></details>
      ${next ? `<div class="era__fund"><div class="cane"><i style="width:${(e.fill * 100).toFixed(1)}%"></i></div><p><b>${money(e.remaining)}</b> to go</p></div>` : ''}
    </div>
  </li>`;
}

function road() {
  return `
  <section class="blue road" id="roadmap">
    <div class="wrap">
      <header class="head"><h2>The roadmap</h2><p><b>Colour is in the game. Blueprint is not built yet.</b> Eight eras, from one city to the end of time. Each one gets built when the fund reaches its target.</p></header>

      <div class="fund">
        <div class="fund__n"><p>In the build fund</p><b id="raised" data-n="${v.raised}">${money(v.raised)}</b><span>${v.raised === 0 ? 'The fund starts when the coin does.' : v.next ? `${money(v.next.remaining)} until the crew starts on ${esc(v.next.era.name)}` : 'The whole roadmap is paid for.'}</span></div>
        <div class="bar" role="progressbar" aria-label="Build fund" aria-valuemin="0" aria-valuemax="${v.total}" aria-valuenow="${Math.min(v.raised, v.total)}" aria-valuetext="${esc(`${money(v.raised)} of ${money(v.total)}`)}">
          ${v.eras.map((e) => `<a class="bar__s bar__s--${e.state}" href="#era-${e.era.id}"><span class="cane"><i style="width:${(e.fill * 100).toFixed(1)}%"></i></span><b>${esc(e.era.name)}</b><small>${e.era.goal === 0 ? 'launch' : money(e.to, true)}</small></a>`).join('')}
        </div>
        <p class="fund__f">Updated ${date(roadmap.updated)}. The team types this number in by hand. Nothing here reads a blockchain.${roadmap.goalsFinal ? '' : ' <b>These targets are a first draft. The final ones will be here before the coin starts.</b>'}</p>
      </div>

      <ol class="eras">${v.eras.map(eraRow).join('')}</ol>
    </div>
    ${drift('var(--snowy)', true)}
  </section>`;
}

const QA: [string, string][] = [
  ['Do I need the coin to play?', 'No. The game has no wallet in it and never asks for one. Open it and play.'],
  ['Is anything on chain?', 'The game is not. Gifts, badges and your save stay in your browser. The coin will be, like any memecoin. The two only meet in one place: the build fund.'],
  ['What do the fees pay for?', 'Building the next era on the roadmap. The bar shows how much is in the fund and what it unlocks. The build log shows what was made. Night One was finished before the coin, without any money from it.'],
  ['When does the next era come out?', 'When the fund reaches its target and the work is done. No dates. The bar moves or it does not.'],
  ['Who decides what gets built?', 'The team, for now. Votes by players are planned for Era 5.'],
  ['Is it really made by AI?', 'Yes: the code, the 3D models, the letters, the music and this page. Santa’s voice in the film is AI too. One person gives the orders and sends the bad ideas back.'],
  ['Will the coin make me money?', 'Do not count on it. It is a memecoin. It comes with no promise of profit, value or use, and buying it is not an investment in this game.'],
  ['Why 18+?', 'Crime, crude jokes, and a Santa who makes bad decisions on purpose. Everybody in it is made up. No real people or projects.'],
  ['What do I need to run it?', 'A browser with a mouse, a keyboard or a touch screen. A computer is best. The game turns its own graphics down if your machine gets slow, and you can overrule it behind the gear.'],
];

function questions() {
  return `
  <section class="qa" id="questions">
    <div class="wrap"><header class="head"><h2>Straight answers</h2></header>
    <div class="qa__g">${QA.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></div>
  </section>`;
}

function footer() {
  const slot = (k: string, x: string | null, link: boolean) =>
    `<div><dt>${k}</dt><dd>${x ? (link ? `<a href="${esc(x)}" rel="noopener">${esc(x.replace(/^https?:\/\//, ''))}</a>` : `<code>${esc(x)}</code><button type="button" data-copy="${esc(x)}">Copy</button>`) : 'Not announced yet'}</dd></div>`;
  return `
  <footer class="end">
    <canvas class="end__sky" aria-hidden="true"></canvas>
    <div class="wrap end__in">
      ${logo()}
      <p class="end__p">Somebody has to get coal.</p>
      ${btn('red huge', PLAY, 'Play now')}
      <!-- CONTRACT + SOCIAL SLOTS: values live in src/site/links.ts. Leave null until real. -->
      <dl class="slots">${slot('Contract', links.contractAddress, false)}${slot('X', links.x, true)}${slot('Telegram', links.telegram, true)}${slot('All the code', links.github, true)}</dl>
      <p class="slots__n">${links.contractAddress ? 'This page is the only place to copy the address from.' : 'There is no coin address yet. If somebody sends you one, it is fake. The real one will be on this page.'}</p>
      <div class="legal">
        <p><b class="adult">18+</b> Santa Mode is a parody for adults. Every character is made up; no real people or projects are shown.</p>
        <p>The token is a memecoin for fun. It carries no promise of profit, value or utility, and buying it is not an investment in this game. Nothing in the game is on chain. Nothing here is financial advice.</p>
        <p>© 2026 Santa Mode</p>
      </div>
    </div>
  </footer>`;
}

// ------------------------------------------------------------------ mount

const root = document.getElementById('site')!;
root.innerHTML = `<a class="skip" href="#what">Skip to content</a>${nav()}<main>${hero()}${what()}${game()}${builds()}${log()}${road()}${questions()}</main>${footer()}`;
const $ = <T extends Element>(q: string) => root.querySelector<T>(q)!;
const $$ = <T extends Element>(q: string) => [...root.querySelectorAll<T>(q)];

$('#try-choose').replaceWith(chooseDemo());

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
    await navigator.clipboard.writeText(b.dataset.copy!).catch(() => {});
    b.textContent = 'Copied';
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
