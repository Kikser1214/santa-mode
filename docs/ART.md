# Art: how Santa Mode looks and how its models are made

The order of 2026-12-22: real models everywhere, and make it alive. This file overrides the art rules in `TECH.md`.

## The picture we are making

**A hand-built Christmas diorama that never stops moving**, shot like a premium stop-motion film, in which somebody is
clearly up to no good. Every still should look like a frame from a film you would pay to see; every second something
small is happening somewhere that has nothing to do with the player.

- **Shapes.** Chunky, rounded, slightly wonky. Real bevels that catch light. Nothing has a razor edge, nothing is a
  bare box or cone, nothing shows facets on a silhouette. Exaggerate: big hands, big doors, fat chimneys, sagging roofs.
- **Snow is a material with weight.** Thick, soft, draped over everything that faces up, sliding off edges, heaped in
  corners, icicles under eaves. Not white paint.
- **Warm against cold.** Blue world, golden windows. Light spills. Each place has one strong accent colour you would
  know it by from across the map.
- **Paint, not darkness.** Albedo is the colour of the paint in daylight. Nothing darker than `#23242c` except tiny
  accents; the old models failed because everything was near black at night. Rich, clean, saturated colour with
  baked occlusion for depth. Judge it in the game's own light, not only in Blender.
- **Story in the props.** Adult, dry, a bit crooked: a "WAGMI" patch, a shredder that is still running, an elf asleep in a
  crate marked FRAGILE. No real people, coins, exchanges, brands or logos. Nothing sexual. Funny from 30 metres, funnier from 3.
- **Alive.** If it could move, it moves: gears, flags, smoke, bulbs, tails, eyelids. Idle never means still.
- **Read from the game's camera first.** Town: 30 to 40 m away, looking down about 35 to 45 degrees, characters drawn 2.1 times life size.
  Night: a chase camera 12 to 60 m over the roofs at 45 m/s. Detail nobody can see from there is only worth it on Santa, the sleigh and faces.

## The pipeline

Blender 5.2 runs headless from scripts in `art/`. They write `public/models/<name>.glb`, the game loads those.

```
node tools/art.mjs pine                 # runs art/pine.py -> public/models/pine.glb + shots/art/pine.png
node tools/shot.mjs "showcase.html?glb=pine&node=pine_a&preset=north-pole&angle=20&elev=30" shots/<you>/pine.png
```

- `art/lib/kit.py` is the shared toolbox: read it first, all of it. Shapes, `remesh` (clay-style fusing), `snow()` (draped
  blanket), `icicles`, `ao()` (occlusion into vertex paint), `bake_textures()` (high detail onto a light model), `armature` +
  `bind` (skeletons), `preview()` (a contact sheet), `export()`. `art/pine.py` is a small worked example.
  Need another helper? Put it in your own `art/lib/<yourkit>.py`; do not edit `kit.py` (tell the lead about bugs).
- Use all of Blender: modifiers, geometry nodes, sculpt-style remesh and displacement, booleans, curves, cloth simulation,
  Cycles baking. `from kit import *` gives you `bpy`, `bmesh`, `np`, `noise`, `Vector`.
- **Front is -Y in Blender** (it becomes +Z in the game). 1 unit = 1 metre. Origin on the ground, centred.
- **Tiled surfaces**: materials `T_brick T_plank T_shingle T_plaster T_stone T_knit T_felt T_leather T_metal T_bark T_ice T_plain T_gold
  T_snow T_window T_window_off T_glow1 T_glow3 T_glow8 T_bulb`. Make them with `tile('brick')` or `mat('T_gold')`; the game swaps in its shared
  material (`src/models/materials.ts` explains each). Tint with `paint(ob, tile('plank'), 0x8a5a38)`. Textured ones need `uv_box(ob, metres)`
  or `uv_slope` first (one texture tile every 2 m is the normal scale, 1 m for small props).
  **Buildings, props and scenery use only these** (plus vertex colour), so they can be merged and instanced.
- **Baked textures** (`uv_unwrap` + `bake_textures`) are for characters and hero objects: knit, stitches, wrinkles, skin, fur strands.
  1024 px for Santa and faces you meet, 512 for the rest. Keep glowing or metal pieces as separate parts with tiled materials.
- **Characters** keep their skeleton names, joint positions and pose code. `armature()` makes bones that rest with no rotation, so the
  existing euler poses work on the new body. Weight with smooth falloffs (`ramp`) so elbows bend like cloth, not like a toy.
- **In the game**: add your files to `MODELS` in your kit's `index.ts`, then use `model()`, `rigged()`, `parts()`, `instances()`, `setLit()`
  from `src/models`. After loading they are synchronous. Keep every exported function, state, anchor and measurement that
  other code relies on: the game must keep playing exactly the same.
- **Smoke and steam**: never draw puffs. Return `vents: Vent[]` (`src/core/model.ts`: an empty object where it comes out, size, rise, rate,
  warmth) next to `root` and `update`; the scene draws all smoke in one call. Moving vents work (a train). The scene switches a
  building's vents off when it is not working. Sounds, fireworks and footprints belong to the scene too.
- Old procedural code that nothing uses any more: remove it from files you own once the new thing works.
- Scripts are the source. Never hand-edit a `.glb`. Same script, same result: seed every random.

## Budgets

The town and the Night each stay under about **350 draw calls and 900k triangles including shadows** at medium, 60 fps on a mid laptop.
All models together under **14 MB** on disk (town set under 8 MB, it is downloaded before the first screen).

| | triangles | draws |
| --- | --- | --- |
| Santa / Baba / Humbug | 14k | 4 |
| Elf, visitor | 5k | 3 |
| Reindeer | 6k | 3 |
| Sleigh with cargo | 18k | 6 |
| Town building | 12k | 9 + moving parts |
| City house, near / far version (`<name>` / `<name>_lod`) | 3k / 350 | 5 / 3 |
| Tree, near / far | 1.8k / 250 | 3 |
| Street prop | 800 | 3 |

## Faces

The joke is what somebody does (vanity, greed, tiredness), never what they look like by birth. A big nose is fine on an elf
or a villain, a hooked or drooping one is not on a lawyer, banker or trader. No wide grins with bared teeth and thick lips on
a dark face, and the crook of a group does not get the darkest skin. Check every new face once in neutral light
(`preset=studio`), because the game's coloured light hides this kind of mistake.

## Working together

Same folder rules as `TECH.md`: **edit only what your brief lists**. No git commands, no installs, no starting or stopping servers, no killing
processes you did not start. The dev server is at `http://127.0.0.1:5190/`; a saved file reloads its pages, so somebody else's half-finished edit can
break a page for a minute: wait and retry. `tools/art.mjs` and `tools/shot.mjs` queue behind each other so the graphics card
survives; run at most two at once and keep renders small.

**Look at your work.** Render, open the PNG, be the harshest critic in the room, fix, repeat. At least three rounds on anything a player
sees often, from the game's camera as well as close up. "It has all the parts" is not done. "I would put this in the trailer" is done.

## Shadows and draw calls

- A shadow has no colour, so a model with eight materials must not cost eight shadow draws (sixteen: the sun has two
  shadow views). `mergeCasters(root)` from `src/models` joins the pieces of every multi-material node into one body on
  layer 1, which only the sun's shadow camera sees. Buildings, van, dock and bench (`tycoon/kit.ts`) and every `Batch` and
  `Sets` of the landscape already do it. Call it on your own `model(...)` copies; animated nodes stay separate on their own.
- Code that walks through a model and reads its geometry should skip these bodies: `isCaster(mesh)`.
- Props that never move go through `fuseStatics([...], parent)` (`src/assets/northpole/world.ts`): ten props, one set of draws.
- What does a frame cost, and who causes it? `node tools/cost.mjs "play.html?quality=medium" 2 40` (add `LEAF=1` for mesh names).
