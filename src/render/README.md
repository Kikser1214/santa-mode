# src/render — the look of the game

Renderer, post chain, sky, weather, snow. Everything is procedural: no texture or model files.
Import from `./render` (the folder index), never from the files inside.

```ts
import { createStage, createAtmosphere, createSnowGround } from '../render';

const stage = createStage(container);                 // 'medium' by default, ?quality=low|medium|high overrides
const atmo = createAtmosphere(stage, 'city-night');   // 'city-night' | 'north-pole' | 'studio'
stage.scene.add(atmo.root, createSnowGround(1200));

function frame(dt: number, t: number) {
  atmo.update(dt, t, { focus: player.position, dawn: clock01, wind });
  stage.render(dt);
}
```

## Stage

`createStage(container, { quality? })` returns:

| member | what |
| --- | --- |
| `scene`, `camera`, `renderer`, `canvas` | the usual |
| `render(dt)` | scene → HDR target → occlusion → (depth of field) → bloom, light shafts → grade/tone map → screen |
| `resize()` | called automatically (ResizeObserver + window resize); safe to call by hand |
| `setQuality(q)` / `quality` | switches tier at runtime, reallocates targets |
| `setScale(k)` | draws fewer pixels (0.5 to 1) without changing the tier |
| `onQuality(cb)` | subscribe to tier changes; returns an unsubscribe function |
| `post` | live `PostSettings`, change any field at any time |
| `stats` | `{ calls, triangles }` of the scene pass (shadows included, post excluded) |
| `dispose()` | frees every target, material, listener and the canvas |

The scene is rendered into a linear half-float target; tone mapping (`post.toneMapping`: 'film' by default, 'aces' and 'agx'
to compare) and the sRGB encode happen in the final pass. So: **do not set `renderer.toneMapping` or
`outputColorSpace`**, and author emissive colours in linear HDR. Anything brighter than about 1.0 blooms.
As a guide, lit windows sit around 2 to 4, string lights and Rudolph's nose 4 to 10.

`post` fields: `exposure`, `toneMapping`, `bloomStrength`, `bloomThreshold`, `bloomKnee`, `bloomRadius`,
`vignette`, `grain`, `saturation`, `contrast`, `shadowTint`, `highlightTint`, `chromaticAberration`,
`fade` + `fadeColor` (0..1 fade to a colour, for transitions). `exposureBias`, `shadowBias`, `highlightBias` and
`shaftDirection` belong to the atmosphere (they ride its clock); use `exposure` and the tints for your own adjustments.
Chromatic aberration is 0 by default: it reads as a glitch.

From the depth buffer (medium and high):
- `ao` (1), `aoRadius` (2.2 m), `aoTint` (blue): contact shadows, half size. `ao = 0` skips the passes.
- `dof` (0 = off and free), `dofFocus`, `dofRange` (metres): for titles and portraits.
  `stage.post.dof = 0.6; stage.post.dofFocus = camera.position.distanceTo(santa)`
- `shafts` (0.5): rays around the sun or moon, skipped while it is out of view.

### Automatic graphics

`autoQuality(stage, graphics, rich)` guesses a tier from the device, then watches the real frame rate: under 46 a second it steps
down (tier first, then pixels). If nothing helps although the game is idle, the screen itself is slow, and it goes back up. The
result is kept for a day. The player's own choice or `?quality=` switches it off. Call `tick(dt, busy)` once per drawn frame.

`thrift.ts` patches two costs of three.js: shader lookups when kinds of meshes share a material, and moving things that are hidden.
Transparent double-sided materials need `forceSinglePass: true`, or three.js looks their shader up twice a frame.

### Quality tiers

| | low | medium | high |
| --- | --- | --- | --- |
| pixel ratio cap / pixel budget | 1 / 1.15 MP | 1.25 / 2.4 MP | 2 / 6.5 MP |
| anti-aliasing | FXAA | MSAA ×4 | MSAA ×4 |
| bloom | quarter res, 4 mips | half res, 5 mips | half res, 6 mips |
| occlusion, depth of field, shafts | off | on | on |
| grain / chromatic aberration | off / off | on / off | on / on |
| shadow map, range | 1024, 110 m | 2048, 180 m | 3072, 260 m |
| snowflakes / stars | 2500 / 900 | 6000 / 2200 | 12000 / 4000 |
| clouds | off | on | on |

## Atmosphere

`createAtmosphere(stage, preset)` → `{ root, update(dt, t, state), dispose(), key, moonDirection, sunDirection,
fogColor, ambientColor }`. Add `root` to the scene. It owns `scene.fog`, `scene.environment` (image-based light
generated from its own sky) and `stage.post.exposureBias`.

`state`: `focus` (player position: snowfall and shadows follow it), `dawn` 0..1, optional `wind`
(m/s, pushes snow and clouds), `shadowRange` (metres), `snow` (0..1 density),
`season` and `melt` (north-pole, see below).

- **city-night**: low moon with halo, stars, drifting cloud, warm city glow on the horizon, fog.
  `dawn` 0 is deep night; from about 0.55 the east warms; at 0.84 the key light hands over from moon to sun;
  1 is full sunrise.
- **north-pole**: clearer, colder, more stars, aurora ribbons.
  With `season` (0..1, January to December, month m sits at `(m + 0.5) / 12`) the whole year is in the sky and `dawn` is
  ignored: January polar night with aurora, March pink dawn, June and July golden midnight sun, September orange dusk,
  October violet with a big moon, November storm, December clear and magical. Everything is a ramp over one clock
  (`YEAR` in `atmosphere.ts`): no light is added or removed, no shader is rebuilt. 0 and 1 are not the same sky, so jump
  (do not blend) from December to January. `melt` overrides how much snow is gone.
- **studio**: neutral three-point rig that turns with the camera, dark cove backdrop, and a mid-dark floor
  (any `createSnowGround` in the scene is darkened and dissolved into the backdrop) so models read with
  clean contact shadows. Ignores `dawn`.

Fog in every material also has a height mist (`mist.ts`) and glows towards the sun or moon.

The key light is the only shadow caster (two cascades fitted to the camera). Meshes need the usual
`castShadow` / `receiveShadow`.

## Snow

- `createSnowGround(size)`: a ground plane with soft blue shadowing, large-scale variation, drift normals
  and sparkle glints. World-space, so it never tiles; it fades into the fog before its edge.
- `createSnowMaterial({ color?, sparkle?, edgeRadius?, thaw? })`: the same material for your own meshes. `thaw: true`
  (default) is ground: in summer it opens up into moss, grass and wet stone, and it shows footprints. `thaw: false`
  is for caps on roofs and trees: they only get wet. `T_snow` of the models uses that.
- `createTrails(stage, size = 64)`: footprints and ruts around the focus. `stamp(x, z, yaw, w, l, depth)` once per step
  (or every half length for a rut), `update(dt, focus)` once per frame before `stage.render`. They fill up in `fill`
  seconds. Every snow ground reads the map by itself; one trails object at a time.

## Mirror (`mirror.ts`)

The town stands on flat ground, so one real mirror serves all of it. `createMirror(stage)` draws the scene once more from under
the ground (half size, every other frame, without what is in `mirror.hide`); draw frames with `mirror.around(() => stage.render(dt))`.
- The snow ground looks into it by itself: frozen puddles on trodden ground (puddles of water in summer) and a dull polish on
  packed snow, where lamps and signs lie as colour.
- `glaze(material, { share, blur, key })` makes a standard material mirror too. Used for the plaza (`T_glazed`) and the rink (`T_ice`).
- Off on `low`: no ice, no second drawing. Costs about half a millisecond on `medium`.
- It is on only inside `around`. The city has a renderer of its own and must never see this picture.
- A film that moves the camera must have it in place before the frame starts, or the mirror sees through the old one.

The sky reflections of everything else also know the town in the `YEAR` look: `town` hangs lamps into them, `bounce` lights the
snow below. `town` dims the pools of lamp light by day as well (`lampShared.level`).

## Smoke

`createSmoke(max = 600)`: all smoke, steam and breath in one draw call, lit by the key light and the sky.

```ts
const smoke = createSmoke(600);
scene.add(smoke.mesh);
const chimney = smoke.emitter({ position, rate: 2, size: 1.8, rise: 1.5, color: 0xdfe6f2, warm: 0.5 });
smoke.update(dt, stage.camera);   // every frame; far emitters rest
chimney.set({ rate: 6 }); chimney.burst(12); chimney.stop();
```

Budget: an emitter keeps `rate * life` puffs in the air (life 4.5 s by default). When the total passes `max`, the oldest go first.
`position` is kept by reference, so a moving train only has to move its vector.

## Windows and lamps (`src/models/materials.ts`)

`T_window` draws a small room behind each pane. Vertex colour × instance colour is the light in it; instance colour 0 is a
dark window that mirrors the sky. `T_glow*` and `T_bulb` go dark the same way. Call `tickMaterials(t)` once per frame, or
nobody walks and nothing twinkles.

## Extras

- `createGlowSprite({ color, size, intensity, throughWalls })`: soft additive halo for lanterns, noses, bulbs.
- `createLightCone({ color, length, radius, startRadius, intensity, falloff })`: soft beam, source at the
  mesh origin, pointing down local −Y. `mesh.material.uniforms.uIntensity.value` animates it.
- `createLightPools(pools, opts)`: instanced pools of light on the ground (under lamps, by windows), one draw call.
- `additiveFog(material)`: makes an additive material fade out with distance fog instead of glowing through it.
- `getNoiseTexture()`, `getGlowTexture()`: shared tileable noise (fbm in RGB, white noise in A) and a radial glow.

## Beauty shot

`look.html` → `demo.ts`. Parameters: `cam=chase|orbit|high|moon|side|street|sky`, `dawn=0..1`, `season=0..1`, `preset=`,
`quality=`, `t=` (freeze time, seconds), `reindeer=`, `bad=1`, `snow=`, `beam=1`, `fps=1`.
`look.html?lab=windows|snow|smoke` (`lab.ts`) shows one effect close up (`season=`, `dist=`, `elev=`, `angle=`, `dof=`).
Keys 1/2/3 switch quality. `window.__ready` is set after the first frames.

Debug: `window.__santaStage` is the most recent stage; in the demo `__probeEnv()` checks the environment
map for NaN or black texels.
