# Santa Mode — tech rules for everyone building it

Read `docs/GDD.md` first for what the game is.

## Stack

Vite + TypeScript + three.js (WebGLRenderer, post-processing in-house). No other runtime
dependencies, no CDN, nothing downloaded from anybody else. Since 2026-12-22 the models are our own: Blender scripts in
`art/` write `public/models/*.glb` and `public/tex/*.webp` (how: `docs/ART.md`, which also overrides the art rules
below). Effects, interface and sound are still made in code (canvas textures, WebAudio).
Nothing is on chain.

## Who owns what

Many agents are working in this folder at the same time. **Edit only inside your own folder.**
Do not touch `package.json`, config files, `src/core/**`, or another agent's folder. If you need
something there changed, finish your work and say so in your final report.

| Folder | What |
|---|---|
| `src/core/` | shared types and helpers (lead) |
| `src/render/` | renderer, post-processing, sky, lights, fog, snow |
| `art/`, `art/lib/kit.py` | Blender scripts that build every model; run with `node tools/art.mjs <name>` |
| `src/models/` | loads the models, shared surfaces (brick, plank, knit, snow, windows...) |
| `src/assets/life/` | animals, decorations that change with the month |
| `src/assets/hero/` | Santa, sleigh, reindeer, gifts |
| `src/assets/cast/` | elves, Baba Mrazica, aliens + UFO, the Humbug, turret, drone (visitors: `src/assets/tycoon/visitors.ts`) |
| `src/assets/city/` | houses, towers, streets, street props |
| `src/assets/northpole/` | workshop buildings, North Pole terrain and decor |
| `src/sim/` | all game rules, pure TypeScript, no DOM, no three |
| `src/data/` | letters and flavour text |
| `src/night/` | The Night: flight, city layout, deliveries, enemies, its HUD |
| `src/audio/` | synthesised music and sound |
| `src/site/` + `index.html` | the website: explainer, build log, roadmap (see `docs/SITE.md`) |
| `src/app/`, `src/ui/`, `src/workshop/` | game shell, menus, planning screens, North Pole scene (later wave) |

Files that already exist in your folder are stubs: they define the exported names and signatures
other agents are already coding against. Replace the bodies, keep those exports working. Adding
exports and files inside your folder is fine.

Also: no git commands, no `npm install`, do not start or stop servers, do not kill processes.

## Running and looking at your work

- The dev server is already running at `http://127.0.0.1:5190/`. Pages: `showcase.html` (asset
  viewer), `night.html` (The Night alone), `play.html` (the game), `index.html` (the site).
- **Screenshots**: `node tools/shot.mjs "<page?query>" shots/<your-name>/<file>.png` then open the
  PNG with the Read tool and actually look at it. Options are documented at the top of
  `tools/shot.mjs` (`--eval`, `--keys`, `--wait`, `--frames`, `--w/--h`). Pages should set
  `window.__ready = true` when they have rendered. Always quote the URL.
- Asset viewer: `showcase.html?kit=<folder>&item=<name>&state=<name>&angle=<deg>&elev=<deg>&dist=<x>`.
  It lists what your kit's `showcase` export contains, frames the model, and prints draw calls
  and triangles in the corner. Use `preset=city-night` or `preset=north-pole` to see it in the
  game's lighting.
- Type check: `npx tsc --noEmit`. Other agents are mid-edit, so only errors in your own files are
  yours. Tests (sim only): `npx vitest run src/sim`.
- If a page is broken by a file outside your folder, wait a minute and retry; it is probably
  someone mid-edit. If it stays broken, note it in your report.

## Conventions

- 1 unit = 1 metre. Y is up. Models face **+Z**. Origin at the ground centre of the model unless
  the stub says otherwise.
- Animated things return `Animated<State>` from `src/core/model.ts`: `{ root, update(dt, t, state), anchors }`.
- Randomness: `createRng(seed)` from `src/core/rng.ts`. Same seed, same result. Never `Math.random`
  for gameplay or layout.
- Cast and receive shadows on meshes that matter. Lights that should glow use emissive colours
  with intensity above 1 so bloom catches them.

## Art direction

**Premium stop-motion holiday film meets the crypto trenches at 4 a.m.** Think collectible vinyl
figures and a miniature set shot with real lenses: chunky, slightly exaggerated proportions, big
readable silhouettes, soft bevelled shapes, rich materials. Stylised, never low-poly-flat and
never attempting photoreal. It must look expensive in a 20-second clip.

- **Light is the look.** The town is bright, the city is night. Cold blue against warm light: glowing windows, string lights,
  lanterns, Rudolph's nose. Emissive detail everywhere it makes sense. Snow on every top surface.
- **Palette.** Night `#0b1430`, deep blue `#1a2550`, snow `#dfe9f5` (blue in shadow), Santa red
  `#c2182b`, gold `#f2b441`, pine `#1e4d3a`, warm window `#ffc46b`. The trenches bring neon:
  magenta `#ff3d81`, cyan `#3df2ff`, chart green `#35e07a`, chart red `#ff4d5a`. Aliens: acid green
  `#7dff5a` on gunmetal.
- **Character.** Santa is a big tired boss, not a jolly grandpa: heavy shoulders, real beard,
  maybe sunglasses pushed up on the hat. Bad Santa has the gold chain and the cigar. Elves are
  scrappy little workers with attitude and role props. Funny details welcome (a "WAGMI" patch,
  a candle-chart scarf), always readable from a distance.
- **Build quality.** Bevels and rounded forms (lathe, extrude with bevel, capsules, subdivided
  spheres) instead of raw boxes. Layer detail: trim, buttons, fur cuffs, straps, rivets. Use
  `MeshStandardMaterial` / `MeshPhysicalMaterial` with considered roughness, plus small procedural
  canvas textures where they add richness (knit, wood grain, brick, frosted glass).
- **Check from the game's cameras**, not only up close: characters are often seen from 10-40 m.

## Performance budgets

The Night shows about 1000 buildings plus the hero rig. Budget per frame at medium quality, shadows included:
350 draw calls and 900k triangles in the Night, 350 to 370 draw calls in the town with everything built.
`tools/cost.mjs` shows where they go; `docs/ART.md` ("Shadows and draw calls") says how to save them.

- Merge static geometry by material (`BufferGeometryUtils.mergeGeometries`) so a model is few draw calls.
- Share materials and geometries at module level; do not rebuild them per instance.
- A house: at most 6 draw calls and about 3k triangles. A tower: at most 6 draw calls.
- Street props: at most 3 draw calls, and they must work through instancing.
- Hero rig (sleigh + Santa + reindeer): up to about 20 draw calls and 130k triangles. It is on
  screen the whole Night and is the trailer shot.
- Characters on foot: 1 or 2 draw calls each, one skinned mesh, with a far version.
- Workshop buildings: up to about 12 draw calls each (there are at most 12 on screen).
