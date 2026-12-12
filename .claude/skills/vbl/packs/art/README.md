# Art pack: materials (`code/materials.js`)

Materials that are alive and redrawn every frame (jelly, slime, glass, ice, liquid chrome, soap bubble, clay, fur), an animation kit that any game can call (squash/stretch, wobble, splat, merge/split, melt, shatter, crack, pop, boil, breathing, blink), textured backdrops, full-frame post passes and one-call style presets. It exists so the game does not look like the model's default (flat shapes, glow, gradient on navy).

- Add it to a game, from the game folder: `../vibers-league/bin/add-pack.sh materials`
- Practice and regression page: `gallery.html` (open it from disk). It opens on the headline looks with their animations running. Views: `?view=live` (default) `| anims | presets | secondary | backdrops | posts | scene&style=<name> | stress&kind=<k>&n=<N>&style=<name>[&refract=0]`. Add `&nav=0` to hide the links.
- Delegate the look to the `vbl-art-director` agent (`.claude/agents/vbl-art-director.md`).

## Headline looks and secondary looks

**Headline** (recommended; `MAT.headline`): every one of these moves on its own and reacts to the game.

| Style | Body / block | Backdrop | What makes it alive | Suits |
|---|---|---|---|---|
| `jelly` | jelly blob / jelly cubes | gingham | 20-point spring ring driven by the object's acceleration; refracts the scene behind it | bouncy physics, food, match-3, cute chaos |
| `slime` | slime blob / slime slabs | lavender tiles | softer springs, sags wide, drips that stretch and fall when airborne, goo bridges between blobs | gross-out, lab, monsters, merge/split mechanics |
| `glass` | glass marble / glass panes | awning stripes | refracts what is behind it every frame, dispersion fringe; panes shatter into shards carrying the real pixels | marbles, potions, breakables, aiming |
| `ice` | (jelly body) / ice blocks | frost | magnified view through the block, frost, growing cracks, glint; third crack shatters it | winter, breakout, smash-the-blocks |
| `chrome` | liquid-metal blob / glass panes | cream tiles | sky/horizon/ground environment band plus the real scene mirrored in, stiff springs, metal goo bridges | liquid metal, sci-fi without neon, T-1000 merge |
| `bubble` | soap bubble / glass panes | deep teal tiles | thin-film rainbow swirling round the rim, film shimmer, pop | floaty, calm, popping, bath time, rhythm |
| `clay` | plasticine lump / clay slabs | plasticine slab | stop-motion: redrawn as a different lump 8 times a second, jitter, pose and melt | silly brawlers, food fight |
| `fur` | fuzz monster / felt patches | pink felt | sways, breathes, hair streams with speed, eyes sit in the fur and blink | creatures, party, chaotic multiplayer |

**Secondary** (kept, not recommended; `MAT.secondary`): `crochet`, `knit`, `felt`, `paper`, `riso`. They are baked textures that only move as a whole, so they read as flat images (see the procedural answer below). Use them only when a brief names the material. Screenshot: `shots/secondary-*.jpg`.

## Wiring

```js
MAT.style('jelly'); on('draw', () => MAT.post());   // once, after the pack (e.g. just above buildModes())
// GAME.draw():
MAT.backdrop();                                     // first line
for (const o of this.objs) MAT.block(x, y, w, h, col, o);   // pass the game object: soft blocks wobble, ice cracks
for (const p of players) { p.r = U*3.6; MAT.body(p); }      // p needs x, y, r (+ col). Motion state is kept on p
MAT.fx();                                           // one-shot effects (splat, shatter, pop, drips)
MAT.hud();                                          // last: dark strip so the template's white score text stays readable
// events, anywhere in update / hooks:
MAT.jump(p); MAT.land(p); MAT.hit(p); MAT.blink(p); MAT.melt(p);
MAT.splat(p.x, p.y, p.r, p.col); MAT.shatter(x, y, r, { w, h }); MAT.crack(block); MAT.pop(x, y, r);
```

Tested end to end: `add-pack.sh materials` into a fresh copy of `templates/game/index.html`, the `GAME.draw()` above, solo and duo play (`shots/game-<style>-phone.jpg`).

## API

All positions are centres, all sizes CSS px (use `U`). `col` is a 6-digit hex. State lives on the object you pass (`obj._m` springs, `obj._soft` soft-body ring, `obj._crack`), so pass the same object every frame.

| Call | Does |
|---|---|
| `MAT.style(name, {theme, override})` | Sets the look: palette, backdrop, post pass, body and block material. Writes `THEME.bg/accent/players` unless `theme:false`. `override:{p1:'#...'}` replaces palette entries. `MAT.styles`, `MAT.headline`, `MAT.secondary` list the names. |
| `MAT.palette` / `MAT.colors` | `[bg, p1, p2, p3, accent, ink]` / `{bg, p1, p2, p3, accent, ink}` of the current style. |
| `MAT.body(obj, opt)` / `MAT.block(x,y,w,h,col,obj,opt)` | Draw a character / obstacle in the current material, with pose (squash, lean, melt, breathing, blink) applied. `opt.as` forces a material. |
| `MAT.jelly / slime / chrome / bubble (obj, {col, shape, face, sit, static, refract, drip})` | Soft bodies. `obj.r` (blob) or `obj.w/h` (box). `refract:false` skips reading the scene (cheaper). `static:true` for objects recreated each frame. |
| `MAT.ice(obj, {tint, static})` | Ice block (`obj.w/h` or `obj.r`). |
| `MAT.glass(x,y,r,tint)` / `MAT.pane(x,y,w,h,tint)` | Glass marble / slab. Draw after whatever they should bend. |
| `MAT.clay(x,y,r,col,{w,h,shape,face,fps,seed,sx,sy,rot})` | Plasticine. `fps` is the boil rate (8 default, 4 for calm). |
| `MAT.fur(x,y,r,col,{face,seed,state,wind,bounce,sx,sy,look})` | Fuzz ball. `state: obj` makes speed drive wind streaming and gaze (`MAT.body` does this). |
| `MAT.goo(a, b, col, kind)` | Neck between two blobs, thinning as they part. Draw it before the two bodies. Returns 0..1 (how joined). |
| `MAT.jump(o,a)` `MAT.land(o,a)` | Stretch on take-off, squash on landing (spring overshoot; soft bodies also bulge). |
| `MAT.hit(o,a,dir)` / `MAT.poke(o,px,py,power)` / `MAT.wobble(o,a)` | Hit: rotation kick plus wobble / dent from a point / shake. |
| `MAT.blink(o)` / `MAT.melt(o, speed)` | Close the eyes for 0.14 s (they also blink on their own) / melt to a puddle, negative speed reforms. |
| `MAT.splat(x,y,r,col,style,groundY)` | Death: droplets fly on real arcs, land as decals, puddle spreads, fades in 2.2 s. `style`: `jelly slime clay chrome` (clay runs at 8 fps). |
| `MAT.shatter(x,y,r,{w,h,tint})` | Captures what is on screen there and breaks it into ~40 shards that fly and fall. Call while the object is still drawn. |
| `MAT.crack(o, px, py, max=3)` | Adds a crack that grows in; returns `true` (and shatters) on hit `max`. |
| `MAT.pop(x,y,r)` / `MAT.drip(x,y,r,col,groundY)` | Bubble pop (snap ring, film shreds, mist) / one falling drop. |
| `MAT.fx(region?)` | Draw and expire all effects; call once per frame after the objects. `region {x,y,w,h}` limits it to effects spawned there. |
| `MAT.bake(w,h,frames,fps,(t,i)=>{...})` | Record any of the above (drawn around 0,0) into sprite frames. Returns `{frames, ms, bytes, draw(x,y,t,loop)}`. |
| `MAT.stopMotion(fps)` | Quantise all idle animation and effects to N fps: whole-scene stop-motion. `0` turns it off. |
| `MAT.setClock(t)` | Freeze time (tests and benchmarks only); `null` releases it. |
| `MAT.backdrop(style?, {x,y,w,h})` | Full-screen texture, baked once per size and palette. `gingham tiles stripes frost clay felt granny knit paper kraft paperscape`. |
| `MAT.post(style?, region)` | `grain` (animated film grain + vignette), `paper`, `riso`. |
| `MAT.hud(h)`, `MAT.shadow(x,y,rx,ry,a)`, `MAT.tone(col,k)`, `MAT.stats` | HUD strip, contact shadow, shade toward plum/cream, sprite-cache stats. |

## What is procedurally generated, and what is "just a texture"?

Everything is generated by code when the page runs. There are no image files, downloads or CDN assets. The difference between looks is **when** the code runs:

| How it is made | Which parts | Why it looks the way it does |
|---|---|---|
| **Generated once at load, baked into an offscreen canvas, then repeated** | All backdrops (gingham, tiles, frost, granny, knit, felt, paper...), the 256 px fibre / felt / noise tiles, and every **crochet, knit, paper and felt** object. A crochet ball is one stitch sprite stamped a few hundred times along rows into a canvas, baked once per colour and size bucket. | Per frame it is a single `drawImage`, moved and scaled. Nothing inside it changes, so crochet reads as a picture of crochet. This is why those looks are now secondary. |
| **Baked sprite, live motion** | **Fur** (one strand sprite per colour and size, plus a wind-streamed variant crossfaded by speed) and **clay** (3 differently lumpy sculpts per colour, swapped 8 times a second with jitter). | The texture is fixed, but pose, squash, lean, sway, breathing, eyes, gaze and blinks are computed every frame, and the eyes are drawn inside the same transform with a recess and a ring of strands over their rim. |
| **Fully live, recomputed every frame** | **Jelly, slime, chrome, bubble** (a 20-point spring simulation, the outline path, gradients, highlights and eyes rebuilt each frame), **glass and ice** refraction (they copy the pixels currently behind them and redraw them bent), cracks, goo bridges, drips, every effect (splat, shatter, pop), and the grain post pass. | Nothing is cached except small gradients; that is why they react to motion and to whatever is behind them. |

## Animation library: real-time vs pre-baked

Measured in headless Chrome on the dev PC at phone size (390x844, DPR 2), each in a fresh page (`benchAnim(name)` and `bench(kind)` in the gallery). **Real time** = JS per frame for one instance, averaged over the animation. **Baked** = the same animation recorded at 30 fps with `MAT.bake()`: JS time to record it (GPU raster is deferred, so add roughly that again), memory at DPR 2, and the JS cost of drawing one frame. A mid-range phone is about 4-6x slower than these numbers.

| Animation | Call | Real time, per instance | Bake: time / frames / memory | Baked draw | Bake it? |
|---|---|---|---|---|---|
| squash / stretch (jelly hop) | `MAT.jump/land` | 0.10 ms | 4.8 ms / 30 / 4.0 MB | 0.010 ms | no |
| wobble on hit (jelly) | `MAT.hit`, `MAT.poke` | 0.08 ms | 3.6 ms / 30 / 2.9 MB | 0.005 ms | no |
| splat, jelly | `MAT.splat` | 0.04 ms | 5.2 ms / 66 / 17.7 MB | 0.005 ms | no (lands on the real ground) |
| splat, clay 8 fps | `MAT.splat(..., 'clay')` | 0.03 ms | 5.9 ms / 66 / 17.7 MB | 0.005 ms | no |
| merge / split | `MAT.goo` + 2 slimes | 0.10 ms | 9.5 ms / 60 / 11.7 MB | 0.009 ms | no |
| melt / reform (slime) | `MAT.melt` | 0.09 ms | 6.6 ms / 30 / 4.4 MB | 0.005 ms | no |
| shatter | `MAT.shatter` | **0.60 ms** | 19.7 ms / 39 / 23.8 MB | 0.030 ms | only for many at once; baked shards carry the bake-time pixels, not the real scene |
| crack (ice) | `MAT.crack` + `MAT.ice` | 0.09 ms | 1.5 ms / 15 / 1.6 MB | 0.003 ms | no |
| pop (bubble) | `MAT.pop` | 0.06 ms | 2.4 ms / 14 / 2.6 MB | 0.005 ms | no |
| stop-motion boil (clay) | `MAT.clay`, `MAT.stopMotion` | 0.10 ms (bakes 3 sculpts itself) | 0.6 ms / 11 / 0.9 MB | 0.005 ms | already baked internally |
| idle breathing + blink (fur) | automatic, `MAT.blink` | 0.05 ms | 7.6 ms / 111 / 13.7 MB | 0.006 ms | no |

Conclusion: real time is already 0.03-0.10 ms per instance for everything except shatter, and it stays correct (refraction shows the real scene, splats land on the real ground, timing follows the game). Baking cuts JS draw cost about 10x but costs 1-24 MB per clip at DPR 2, which matters on phones with 50 players' tabs open. `MAT.bake()` is there for one case: dozens of identical copies of one effect at once (a 30-enemy chain explosion). Bake at `scale` 1 (last argument) to quarter the memory.

### Materials per frame budget

Full frame with backdrop, N objects and grain post (`?view=stress`), headless desktop; frame time 13.3 ms means the display rate held.

| Material | N | Frame JS | Frame time | JS per object |
|---|---|---|---|---|
| jelly (refracting) | 12 / 20 | 2.0 / 2.5 ms | 16.5 / 17.7 ms (GPU starts to drop frames) | 0.12 ms |
| jelly, `refract:false` | 20 / 40 | 1.4 / 2.4 ms | 13.3 / 19.5 ms | 0.06 ms |
| slime | 20 / 40 | 1.2 / 3.1 ms | 13.9 / 40 ms | 0.06 ms |
| chrome | 20 / 40 | 1.6 / 3.4 ms | 13.8 / 38 ms | 0.08 ms |
| bubble | 20 / 40 | 1.2 / 2.2 ms | 13.5 / 20 ms | 0.06 ms |
| ice | 20 | 1.0 ms | 13.3 ms | 0.05 ms |
| glass | 12 | 1.0 ms | 13.3 ms | 0.08 ms |
| clay | 30 | 0.6 ms | 13.3 ms | 0.02 ms |
| fur | 30 | 1.3 ms | 13.3 ms | 0.04 ms |

**Phone budgets** (one post pass included): at most **8 refracting objects** (jelly, chrome, glass, ice; the cost is GPU fill from reading the canvas, not JS), at most **15 non-refracting soft bodies** (slime, bubble, jelly with `refract:false`), up to **30 fur or clay**, up to **40 secondary baked objects**, and around **10 effects alive at once** (shatter counts as 5). Heroes get the expensive material; crowds get `refract:false` or clay.

### How long does it take to make a NEW animation?

Estimates of an agent's time with this API, from building the ones above in this session (writing, one screenshot check, one fix round):

| Kind of animation | Example | Agent time | What it needs |
|---|---|---|---|
| A new pose on the existing springs | squash, stretch, hit, blink, melt | **5-10 min** | Push a spring (`motion(o)`: `vsx`, `vsy`, `vrot`, `blink`, `meltV`). Squash took 2 tries: the first landing impulse made the top taller instead of flatter. |
| A soft-body reaction | wobble, poke, land bulge | **10 min** | Add a velocity pattern to the 20-point ring (`cos 2θ` = flatten, `cos θ` = shove). |
| A one-shot effect | pop, drip, splat | **15-25 min** | An `FXDRAW` entry that is a pure function of age (`ballistic()` gives arcs and landing). Being analytic makes it free to bake, pause and replay. |
| An effect that uses the scene | shatter, crack | **30-45 min** | Shatter needed a second round: 10 big triangles read as a paper fan, a two-ring fracture (40 shards) reads as glass. |
| Two-object interaction | merge / split goo bridge | **15-20 min** | A shape drawn between two bodies before them. |
| A whole new live material | slime, chrome, bubble, ice | **30-60 min** each | A renderer on the shared soft-body driver (`soft(kind, ...)`), its spring constants, a backdrop that shows it off, a preset, 2 screenshot rounds. |
| Baking any of the above | | **2 min** | `const clip = MAT.bake(w, h, frames, fps, t => ...)`; then `clip.draw(x, y, t)`. |

## Screenshots

`shots/`: `*-phone.jpg` = 390x844 at DPR 2, `*-desktop.jpg` = 1280x800. `live-*` (headline looks animating), `anims-*` (the animation library), `presets-*` (one mini scene per headline style), `secondary-*`, `backdrops-*`, `posts-*`, `scene-<style>-phone.jpg` (full phone mock with HUD), `game-<style>-phone.jpg` (the real template with the pack added), `stress-*`.

## Pitfalls found while building it

- **Eyes floating on fur.** Eyes drawn after the body, in screen space, do not follow the sway and sit on top of the hair. They are now drawn inside the body's transform, in a darker recess, with a ring of strands drawn over their rim.
- **Refraction is the real cost.** Jelly, chrome, glass and ice read the pixels behind them every frame. It is cheap in JS and expensive on the GPU; past ~12 of them the frame rate drops. Use `refract:false` for crowds.
- **Effects in split screens.** `MAT.fx()` draws every effect. In galleries or split screens pass a region, or effects show up in the wrong panel.
- **Shatter needs the object on screen.** It copies the pixels; call it before the object stops being drawn, then hide the object.
- **Backdrop louder than the game.** Pick block colours that are not the backdrop's dominant colour.
- **Detail that scales with size.** Fingerprints and smears are capped in px; follow the same rule for new detail.
- **Accidental faces.** A smear below a clay face reads as a frown. Reroll `seed`.
- **Benchmarking with `getImageData`.** Readbacks move Chrome's canvas to the CPU path, so later calls look 50x slower. Bench each item in a fresh page, and trust the stress view's frame time over flushed per-call numbers.
- **Template limits.** The title screen does not call `GAME.draw()`. The template's HUD text is white, which is why `MAT.hud()` exists. The 5-second start hint is light cyan `#cfe` and is hard to read on light backdrops; it lives outside GAME.
- **Glass needs detail behind it.** On a flat background refraction is invisible. Use `stripes`, `gingham` or `tiles`.
- **Baking hitch.** Each new colour+size bakes once (5-30 ms). Sizes are bucketed in ~5% steps. Animate with pose, not `r`. Prefer palette colours over random ones.
