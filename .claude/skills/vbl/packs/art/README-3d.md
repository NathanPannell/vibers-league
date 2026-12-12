# Art pack: 3D world (`code/world3d.js`)

A three.js world rendered **behind** the template's 2D canvas. The 2D canvas keeps the title, modes, HUD, floats and share card, and turns transparent once 3D is up. Materials are hand-tuned shaders in the spirit of the 2D materials pack: jelly, clay, glass/candy, toon with ink outlines, plus a ghost material for other players' replays. They come with animation helpers (squash, wobble, splat, shatter, breathing), blob shadows, a diorama camera, and a one-pass tilt-shift. Every texture, matcap and cubemap is generated in code; nothing is downloaded except three.js.

- Add it from the game folder: `../vibers-league/bin/add-pack.sh world3d`
- Gallery / regression page: `gallery3d.html` (open from disk). Views: `?view=materials | anims | scene`, plus `&look=clay|candy|ink`, `&post=0`, `&ghosts=45` (extra ghost replays), `&stats=1` (cost overlay), `&nav=0`, `&autodpr=0`, `&env=capture`.
- Delegate a 3D build to the `vbl-3d-artist` agent (`.claude/agents/vbl-3d-artist.md`).
- Library: **three.js r186.1, MIT licence**, loaded as one ES module from jsDelivr: `https://cdn.jsdelivr.net/npm/three@0.186.1/+esm` (156 KB transferred, brotli; 0.13 s cold on the dev PC's broadband). Disclose it as a public CDN library. Pinned version; do not switch to `@latest`.

## Wiring (template game)

```js
// one line after the packs marker, just above buildModes():
W3.look('clay'); W3.wireGhosts(); W3.go(() => GAME.build3d());

const GAME = {
  // ...logic in WORLD units (x, z on the ground, y up; 1 unit = one character)
  build3d(){                      // once, when three.js is ready
    W3.cam.diorama({ size: 10, yaw: 0, pitch: 0.85 }); W3.cam.target(0, 0, -4, true); W3.fog(9, 20);
    W3.mesh(W3.geo.rbox(9, 1, 60, 0.4, 5), W3.mat.clay(W3.pal.ground, { boil: 0, strata: 7, scale: 3 }), 0, -0.5, -22);
    this.blockGeo = W3.geo.rbox(1.3, 1, 1.3, 0.22, 5); this.blockMat = W3.mat.clay(W3.pal.p3);
    W3.post({ focus: 0.3, band: 0.25 }); W3.warm();
  },
  draw(){
    if(!W3.ok){ /* tiny 2D fallback: the CDN is loading or failed */ return; }
    for(const o of this.objs){ if(!o.m) o.m = W3.mesh(this.blockGeo, this.blockMat); o.m.position.set(this.laneX(o.lane), 0.56, o.z); W3.shadow(o.m.position.x, o.z, 0.8, 0.5); }
    players.forEach((p, i) => { const b = p.body = this.bodies[i] || (this.bodies[i] = W3.body(W3.mat.jelly(p.col, { face: true }), { tint: p.col }));
      b.visible = p.alive; b.position.set(p.x, p.y, p.z); });
    W3.hud();                     // last: ink band so the template's white score reads over a light world
  },
  ghostPos(p){ return [p.x * 10, p.z * 10, p.lane]; },   // ghosts pack: world x/z * 10
};
// in press(): W3.jump(p.body) · on landing: W3.land(p.body, 0.8) · on death: p.body.visible = false; W3.splat(p.x, 0, p.z, p.col, { as: 'jelly' })
```

This exact lane game was run inside the real template (with the ghosts pack and a mocked `/api/ghosts`): `shots3d/template-title-phone.jpg`, `template-play-phone.jpg`, `template-sharecard-snap-phone.jpg` (the share card's snapshot now contains the 3D frame).

## API

World units: 1 = one character; ground is `y = 0`; light comes from the top left of the **screen** (view space), like the 2D pack. Colours are 6-digit hex; colour management is off, so hex in = pixels out.

| Call | Does |
|---|---|
| `W3.ok` / `W3.failed` / `W3.ready` / `W3.go(fn)` | three.js loaded / CDN failed (stay 2D) / promise / run `fn` now or on load. |
| `W3.look(name, {override, theme})` | `clay` (Aardman set: terracotta board, cream + sage, raspberry, amber), `candy` (pink board, mint sky), `ink` (paper, riso pink / blue / yellow). Sets sky, fog colour, glass env, `W3.pal` = `{sky[2], ground, bg, p1, p2, p3, accent, ink}`, and `THEME.bg/accent/players` (skip with `theme:false`). Callable before load. |
| `W3.mat.jelly(col, {face, alpha, jiggle})` | Translucent gelatin: vertex ripples from impacts, fresnel rim, light leaking to the shadow side, softbox + sharp speculars; `face` paints two bead eyes inside. One material per jelly body (it holds the impact). |
| `W3.mat.clay(col, {boil, lump, prints, strata, scale})` | Painted matte matcap, lumps, thumbprint ridges, sparse specks; `boil` = stop-motion vertex re-jitter at 10 fps (`W3.boilFps`). `strata` = layered cake edge (boards). `scale` > 1 for big surfaces (otherwise they look crumpled). `boil: 0` for static scenery. |
| `W3.mat.glass(col, {flat})` / `W3.mat.candy(col)` | Fake refraction + reflection of a generated cubemap with per-channel IOR (dispersion), dark thick band, fresnel edge, softbox. `flat` = faceted gem with per-facet glints. Candy = saturated hard candy with a peppermint swirl that sits inside. **No transmission pass.** |
| `W3.mat.toon(col, {hatch, ink})` + ink outline | 3 painted bands, plum-shifted shadow, diagonal ink hatching in the shadow band, one hard glint. Outline: `W3.body(mat, { ink: { width: 2.5 } })` or `W3.inked(mesh, {width, col})` (works on instanced meshes): inverted hull offset in clip space (same px width at any distance), wobbling at the boil rate. |
| `W3.mat.ghost(col)` / `W3.mat.matte(col, {gloss})` | Frosted hollow ghost with ink rim and drifting print lines / plain matcap (props, cheapest lit look). |
| `W3.geo.rbox(w,h,d,r,seg)`, `.gummy()`, `.blob(r,detail)`, `.bean(r,h)`, `.gem(r)`, `.chunk()`, `.shard()` | Rounded box, jelly-cube character (feet at y 0), sphere / capsule (feet at y 0), faceted gem, debris. |
| `W3.body(mat, {geo, face, ink, tint, shadow, breathe, size})` | Character group: set `.position` / `.rotation.y`; it breathes, springs, casts a blob shadow (tinted with `tint` for jelly/glass). `b.userData.groundY` for raised floors. |
| `W3.jump(b, k)` / `W3.land(b, k)` / `W3.hit(b, dx, dz, k)` / `W3.poke(b, x, y, z, k)` / `W3.face(b, dx, dz)` | Stretch / squash + jelly impact ripple at the feet / tilt wobble + side ripple / ripple at an object-space point / turn toward a direction. All spring back (underdamped = jelly overshoot). |
| `W3.splat(x, y, z, col, {as: 'jelly'|'clay'|'glass', n, power, decal})` / `W3.shatter(x, y, z, col)` | Instanced debris (one draw call per material kind, 240 max) bouncing on y 0, plus a goo decal on the ground. Glass shatters into flat shards, no decal. `W3.clearFx()` on restart. |
| `W3.shadow(x, z, r, alpha, tintHex, y)` | Per-frame soft contact shadow (instanced, 200 max). Plum, never black. |
| `W3.ghost(x, y, z, {key, name, alpha, col, hop, yaw})` | Per-frame ghost (instanced: one draw call for up to 64). `key` gives it auto-facing and a hop bob from its speed; `name` adds a sprite name tag (one draw call per name, constant px size). |
| `W3.wireGhosts({scale: 10, y: 0, pills: true})` | Wires `packs/code/ghosts.js`: defines `GAME.toScreen`, `GAME.drawGhost`, `GAME.drawBody` so replays and live players become 3D ghosts, death spots become ink splats, and the pack's pale 2D name tags get an ink pill behind them. Needs `GAME.ghostPos(p) → [x*10, z*10, s]`. |
| `W3.cam.diorama({size, yaw, pitch, lag})` / `W3.cam.follow({back, height, look, fov, yaw, lag})` / `W3.cam.target(x, y, z, snap)` | Orthographic diorama (`size` world units fit across the SHORTER screen side, so portrait phones and the landscape projector both frame it) / perspective chase cam. Camera shake follows the template's `shake`. |
| `W3.toScreen(x, y, z)` | World → CSS px on the 2D canvas (null off-screen). Use for floats, labels, 2D tags. |
| `W3.fog(near, far)` | Radial fog around the camera target: the world dissolves into the sky like a diorama island. |
| `W3.post({focus, band, blur, grain, vignette, tilt, bloom, grade, threshold})` / `W3.post(null)` | Bloom (highlights above `threshold` 0.9, blurred at 1/4 res, added back), colour grade (`'warm' \| 'cool' \| 'dusk'`), slight saturation and contrast lift, tilt-shift blur outside a horizontal focus band (`focus` in 0..1 from the bottom), warm plum vignette, film grain. **On by default** (`{ tilt: false }`, bloom and grade from `THEME.polish`) when the template has `THEME.polish`. Set `W3.autoPost = false` before load to skip it. |
| `W3.hud(h)` | Ink gradient band at the top (and bottom while the start hint shows) so the template's white HUD text reads over a light world. |
| `W3.mesh(geo, mat, x, y, z)` / `W3.instanced(geo, mat, list, {ink})` / `W3.add` / `W3.remove` | Add a mesh / static instanced props from `[{x, y, z, s|sx|sy|sz, ry, col}]` (one draw call) / raw three objects. `W3.THREE`, `W3.scene`, `W3.camera`, `W3.renderer` for anything else. |
| `W3.captureEnv(x, y, z)` | Optional: bake the real scene into the glass cubemap once (6 renders at 128 px). On warm, busy scenes it made glass muddy, so the gallery default is the generated cubemap. |
| `W3.stats` / `W3.bench(n)` / `W3.warm()` / `W3.setDpr(v)` / `W3.autoDpr = false` | `{ms, calls, tris, dpr, fps}` every 30 frames / synced ms per frame including GPU / precompile all shaders / cap DPR / disable auto quality. |
| `W3.clear2d()` | Installed as `GAME.backdrop` if the game has none; clears the 2D canvas each frame once 3D is up. A game with its own `GAME.backdrop` must call it. |

Renderer: DPR capped at **1.5**; MSAA only when the device DPR is < 2 (projector, laptops); phones rely on DPR 1.5. **Auto quality:** if play runs under 45 fps for about 1.5 s, it drops to DPR 1, and then drops the post pass. Rendering happens in a microtask after the template's draw and all pack draw hooks, so 3D and 2D are in the same frame.

## Looks and screenshots (`shots3d/`)

`*-phone.jpg` = 390x844 at DPR 2 (3D at 1.5), `*-desktop.jpg` = 1280x800.

| Shot | Shows |
|---|---|
| `materials-phone.jpg`, `materials-desktop.jpg` | Shelf: jelly cube with eyes, boiling clay bean, amber gem + green glass marble, peppermint candy, toon bean with boiling ink line and hatching, frosted ghost with name tag. |
| `anims-phone.jpg`, `anims-desktop.jpg` | Hop (stretch, land squash, ripple), wobble on hit, splat (gummy chunks + goo decal), glass shatter, idle breathing, three ghosts with tags. |
| `scene-clay-phone.jpg`, `scene-clay-desktop.jpg` | The 30-second mock game: jelly hopper on a claymation stepping-stone diorama, amber glass gems, rolling clay boulders, 5 ghost replays with tags, live board, tilt-shift. |
| `scene-splat-phone.jpg` | The death moment: boulder hit, jelly splat, decal, shake, respawn banner. |
| `scene-candy-phone.jpg`, `scene-ink-phone.jpg` | Same scene in `candy` and in `ink` (toon + instanced ink outlines on every tile, tree and boulder). |
| `scene-clay-nopost-phone.jpg` | Without the post pass (what auto quality falls back to). |
| `scene-50ghosts-phone.jpg` | 50 ghosts (45 extra replays + 5 named). |
| `template-*-phone.jpg` | The pack inside the real template: title over the 3D world, play with the HUD band and ghosts-pack tags, share-card snapshot. |

## Measured cost

Dev PC: headless Chrome 158 on an **Intel Iris Xe** (real GPU through ANGLE/D3D11, not SwiftShader). "Synced" = `W3.bench()`, each frame forced to finish on the GPU (CPU + GPU time). Phone rows render the same pixel count a phone does (390x844 CSS at DPR 1.5 = 585x1266).

| Case | Synced ms / frame | JS ms / frame (W3 + game) | Draw calls | Triangles |
|---|---|---|---|---|
| Mock scene, phone, clay, post on | 3.2 | 0.36 + 0.12 | 21 | 64k |
| Mock scene, phone, post off | 2.2 | 0.42 + 0.16 | 23 | 65k |
| Mock scene, phone, 50 ghosts | 3.9 | 0.51 + 0.20 | 24 | 109k |
| Mock scene, phone, `ink` (outlines on every tile) | 2.7 | 0.45 + 0.14 | 27 | 117k |
| Material shelf, phone | 2.1 | 0.26 | 13 | 5.6k |
| Mock scene, 1280x800, MSAA + post | 6.2 | 0.40 | 22 | 65k |
| Mock scene, 1920x1080 projector, MSAA + post | 10.8 | 0.78 | 22 | 65k |

Phone estimate (not measured on a device): a mid-range Android GPU (Adreno 6xx / Mali-G57 class) has roughly a quarter to a third of the Iris Xe's fill rate, so the mock scene costs about **10-16 ms with post and 7-11 ms without**. That is 60 fps on most phones without post and borderline with it, which is why auto quality drops DPR and then the post pass. JS on a phone CPU is about 4-6x the desktop figure: 2-4 ms. Recent iPhones are faster than the Iris Xe. The projector machine is the most expensive case (full HD, MSAA, post): about 11 ms on an Iris Xe, fine on anything with a discrete GPU. Pass `W3.post({ tilt: false })` or `W3.post(null)` if it stutters.

Budgets for phones: **≤ 30 draw calls, ≤ 120k triangles, one post pass, DPR 1.5, no real shadows**. Instance anything repeated (`W3.instanced`); each `W3.body` / `W3.mesh` is one draw call (two with an ink hull); ghosts, shadows, splats and each debris kind are one call each, whatever the count. Jelly and glass are transparent (overdraw): keep them to the hero, pickups and about 10 objects.

## 3D or 2D? (honest)

In 60 minutes on phones, **2D with the materials pack is the safer default**. 3D costs a 156 KB download before the world appears, a camera you have to tune, perspective-dependent hitboxes, and debugging time you don't have. Choose 3D only when depth is the point:

| 3D is worth it | Stay 2D |
|---|---|
| Hoppers and lane dodgers seen from a diorama angle (Crossy Road shape): logic stays a grid, the look is the win | Anything with precise platforming or aim where readability beats charm |
| Marble or ball runs, rolling, stacking towers, "drop it in the hole" physics toys (fake the physics in 2D logic, show it in 3D) | Text- or UI-heavy briefs (quiz, word, typing, rhythm with many lanes) |
| A brief about objects, tables, toys or food (a tabletop diorama sells it instantly) | Twists that change colours or theme every round (2D palettes are quicker to swap) |
| Ghost replays as a crowd: 50 translucent players racing the same course reads well on a projector | Many simultaneous characters each needing unique animation |
| One hero material as the hook: a wobbling jelly in a clay world | Anything you can't make work with a fixed camera in 10 minutes |

Rule of thumb: keep **game logic in 2D math on the ground plane** (x, z, with y only for hops) and treat 3D as a renderer. If the brief needs true 3D physics or free camera control, it is too big for 60 minutes.

## Pitfalls found while building it

- **Scene-captured glass goes muddy.** Refracting a warm terracotta world tints every gem brown. Glass takes its colour from the tint and only luminance structure from the env. The env is a contrasty studio gradient (bright top, softbox windows, a dark horizon line), not the scene.
- **Clay that reads as granite.** High-frequency bump noise plus dense specks made sandpaper. Lumps are now low-frequency, thumbprints are thin ridges, and specks are rare and sized in object space, so they don't grow into squares on big surfaces. Pass `scale` for large slabs.
- **Pale ghosts vanish on a light world.** A cream ghost on a cream board is invisible. Ghosts are frosted with an ink rim, so they read on light and dark looks.
- **The ghosts pack's 2D tags** are light lilac / amber and unreadable over a light 3D world. `wireGhosts` draws an ink pill behind each, using the pack's own overlap rule.
- **White HUD over a light world.** The template's score, BEST and LEVEL text are white. `W3.hud()` draws an ink gradient band. Without it the score disappears.
- **Diagonal camera for lane games.** A diorama yaw of -0.35 made lanes run off the phone screen. Lane and runner games want `yaw: 0, pitch: 0.8-0.9`. Hoppers look best at `yaw -0.3` (portrait) / `-0.55` (landscape).
- **Debris flying off the board** looks broken: there is no floor out there, so shadows hang in the air. Keep `power` ≤ 1.2 near edges.
- **Object.assign drops getters** (`W3.scene` was undefined at first): getters are defined with `defineProperties`.
- **Template limits.** The title and game-over screens draw a dark navy panel over the 3D world (fine, it reads as a dimmed backdrop). The template's `burst()` particles are 2D squares in screen space: use `W3.splat` instead. `floatText` takes screen coords: pass `W3.toScreen(...)`. The share card snapshot is composed in an `over` hook (3D frame under the 2D snap).
- **Not testable here:** real phones (estimates above), thermal throttling over a 60-minute session, iOS Safari's WebGL quirks. Test once on a real phone over mobile data before the show.

## Lit pipeline: the "real game" look (added 2026-12-11)

Matcap materials alone read as "it rendered something in three.js". `W3.lit()` adds what toy-like 3D mobile games use. Reference game: `examples/jelly3d/` (Jelly Dash), live test at https://vbl-jelly3d-test.vercel.app.

| Call | Does |
|---|---|
| `W3.lit({ sun, sky, exposure, shadowRes, shadowSize, sunHeight, catcher, shadowA })` | Once, inside `W3.go`. Adds a sun with real shadow maps that follows the camera, a sky/ground hemisphere light, and studio reflections built from the look's colours (a softbox at the top left plus a rim panel). Matcap bodies cast shadows. `catcher: false` when your ground is made from lit materials; otherwise an invisible plane at `groundY` catches shadows. |
| `W3.mat.toy(col, { rough, coat, flat, vc, wind })` / `W3.mat.gel(col, { trans, thick, depth })` / `W3.mat.plain(col)` | PBR materials: glossy toy plastic with clearcoat, see-through gummy with transmission and depth tint, and matte. Tone mapping happens in each material's own shader, so they match the post pass. |
| `W3.model(url, { height \| size, col, tint, coat, onload })` | Loads a `.glb` from the game folder and returns a Group straight away, with a toy-box fallback inside that is swapped for the model when it loads. The model is scaled to `height`, centred, put on the ground, and set to cast and receive shadows. |
| `W3.body(mat, { model: 'models/hero.glb', height })` | A Blender character as a body: it gets the same jump, land, squash, lean and jiggle as a jelly, and the jelly shows until the file loads (and stays if it fails). |
| `W3.anim(target, 'Run', { speed, fade, once })` | Crossfades a glTF clip (Blender actions exported as NLA tracks) on a `W3.model` or a body made with `{ model }`. Pass `play: 'Idle'` to start one. Skinned models are cloned with SkeletonUtils, so one file can drive many instances. |
| `W3.scatter(kind, [{x, z, s, ry}], { colors, wind })` | Instanced low-poly set dressing in ONE draw call: `tree`, `pine`, `bush`, `rock`, `grass`, `shroom` or `crystal`. Trees, bushes and grass sway in the wind on the GPU. |
| `W3.motes(n, { col, size })` | Drifting glints around the camera target (GPU only). |
| `W3.lean(body, forward, side)` | Every frame: tilts into motion and banks into turns (springy). |
| `W3.cam.intro(sec)` / `W3.cam.punch(k)` / `W3.cam.speed(v)` | Fly-in at round start; FOV and zoom kick on hits and pickups; wider FOV and pulled-back camera at speed. |
| `slowmo(k, sec)` (template) | Runs the game at `k` speed for `sec` real seconds. Use it on deaths and finales. |

**Models on the night (Blender MCP).** Blender must be open with the MCP for Blender add-on connected (3D Viewport sidebar, then Connect).
1. Get a model: `search_assets` + `import_asset` (Poly Pizza for stylised low-poly, CC0 or CC-BY with credit; Poly Haven for CC0), or `generate_3d` from a prompt (1–3 min; may cost a credit; disclose it as an AI tool).
2. Look at it, put it on the ground, and keep it under ~20k triangles.
3. Export: `bpy.ops.export_scene.gltf(filepath='<game>/models/<name>.glb', export_format='GLB', use_selection=True, export_apply=True)`.
4. In the game: `W3.model('models/<name>.glb', { height: 1.2 })`. The fallback box shows until it loads, and stays if the file fails.

Cost in the headless check (software GL, not a phone): about 85 draw calls, 35k triangles and 1.1 ms of JS per frame for Jelly Dash with 3 scenery tiles. Phones should run it with the GPU; auto quality drops DPR, then the post pass.

**Blender test, 2026-12-11 (not the path).** A scripted Blender fox (voxel-remeshed blockout, rig and glTF clips, about 7 minutes) and a cottage were judged amateur next to the code-built clay chef and rats from dry run 3. The scripts are in git history (commit be5277b). `W3.model` and `W3.anim` stay available for .glb files.
- Blender can be started without clicking: `blender.exe --python start-mcp.py`, a script that enables `blender_mcp` and schedules its auto-start (`bin/blender-mcp.sh`).

## Clay kit (clay3d pack): the house style for characters and props (added 2026-12-11)

Characters and props are sculpted **in code** from soft primitives, the way the Rats à la Carte chef and rats were made. Each part sits on a named bone, everything merges into one mesh (one draw call), springs drive the bones, and the materials are premium PBR with a hand-made surface. No Blender, no AI generation.

- **Add:** `bin/add-pack.sh clay3d` after world3d. Copy `packs/art/clay-recipes.js` into the game as `recipes.js` (load it with `<script src="recipes.js">` before the game script) and edit the recipes. Call everything inside `W3.go`, after `W3.lit()`.
- **Iterate in the lab:** `packs/art/clay-lab.html?item=fox&look=clay&act=run&view=back`. It shows the game's own sun, shadows and grade. Screenshot, fix, repeat. Shots: `shots3d/clay-kit.png`.
- **Build:**
  1. `K = CLAY.kit({ look, detail })`.
  2. `K.bone(name, parent, pivot)`.
  3. Add parts: `K.ell(bone, [rx, ry, rz], { at, rot, col, gloss, deform, seg })`, `K.cap`, `K.cyl`, `K.cone({ round })`, `K.torus({ arc })`, `K.lathe(profile)`, `K.tube(bone, pts, r(t))`, `K.lumps`, `K.add(geometry)`.
  4. `K.build({ size })` returns a Group.

  Colours can be functions of position, giving soft painted gradients: `CLAY.mix(a, b, CLAY.ss(e0, e1, y))`.
- **Animate:** `CLAY.act(char, 'idle' | 'run' | 'jump' | 'hit' | 'cheer' | 'sleep', { speed })`. This is procedural, springy animation for any character whose bones use the critter names: body, head, earL/R, armL/R, legL/R, tail1..4, eyeL/R (blinks), mouth. Or set targets yourself with `CLAY.pose(char, bone, { rot, pos, scl })`.
- **In a game:**
  - Hero: `W3.body(W3.mat.jelly(col), { node: char })` keeps the template squash, land and lean on top. Use `char.rotation.y = Math.PI` for a chase camera.
  - Props: `CLAY.scatter(kit, [{ x, z, s }], { wind })` makes instanced, wind-swayed set dressing.
  - Ground: `CLAY.material('velvet' | 'clay', { col })`.
- **Looks:**
  - `plush`: the hero default. Soft-touch and smooth with a fuzzy rim; no lumps or thumbprints, which read as wrinkles on a character you look at all game.
  - `clay`: thumbprints, lumps, speckle, stop-motion boil, soft rim. Good for props and scenery, too wrinkly for the hero.
  - `ceramic`: glaze clearcoat and speckle.
  - `vinyl`: designer toy.
  - `velvet`: flocked sheen, for felt grass and plush.
  - `candy`: glossy with an inner glow, for gems.

  Glossy parts (eyes, nose, gems, knobs) take `gloss: 1`.
- **Budget:**
  - A hero is about 15–20k triangles. A house is about 20k at detail 1 and about 12k at 0.6. Scenery kits are 0.5–3k at detail 0.55.
  - Jelly Dash with 3 tiles of scenery is about 240k triangles and 66 draw calls.
  - Keep the night's scene under ~300k. Lower `detail` first, then instance counts.
- **Timing guide:** a new critter from the fox recipe is about 10 minutes (shape, colours, a lab check from front, back and in its action). A prop is 3–5 minutes.
- **Gotcha (fixed in the packs):** `W3.litify` used to replace a material's `customProgramCacheKey`, so a boned character could reuse the compiled shader of static scenery built earlier. The character then stood frozen, or vanished on NaN uniforms. The key now chains. If you write your own shader material, give it its own key **before** calling `litify`. Always check animation in the game itself, not only in the lab: the lab compiles the character first and hides this kind of bug.
- **Reads from a chase camera:** motion has to be in the screen plane (body bob and roll, arms swinging out to the sides, ear and tail bounce). Fore-aft leg swings alone are invisible from behind.
- **Hero detail checklist (the camera stares at it all game; user feedback 2026-12-11):**
  - Plush surface.
  - Sculpted ears: cupped leaf shape, inner ear, fur tufts, dark tips.
  - Soft egg-shaped fur lobes, never tapered spikes; cone tufts read as thorns.
  - Detail on the side the camera sees: from a chase camera that's the back of the head (crown tuft, darker gradient), the tail (cream flame tip) and the soles (toe beans flash on each stride).
  - Check front, 3/4, back and the in-game strip. Shots: `shots3d/clay-fox-hero.png`. The fox is about 30k triangles.

