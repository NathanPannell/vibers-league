# Art pack: materials (`code/materials.js`)

Tactile looks for a canvas 2D game: fur, crochet, knit, jelly, glass, clay, paper cut-out and felt, plus textured backdrops, full-frame post passes and one-call style presets. It exists so the game does not look like the model's default (flat shapes, glow, gradient on navy).

- Add it to a game, from the game folder: `../vibers-league/bin/add-pack.sh materials`
- Practice and regression page: `gallery.html` (open it from disk). Views: `?view=materials | presets | backdrops | posts | scene&style=<name> | stress&kind=<k>&n=<N>&style=<name>`. Add `&nav=0` to hide the links.
- Delegate the look to the `vbl-art-director` agent (`.claude/agents/vbl-art-director.md`).

## Wiring (3 lines)

```js
MAT.style('crochet');                  // once, after the pack (e.g. just above buildModes()) or at the top of GAME.init()
// first line of GAME.draw():
MAT.backdrop();
// characters / obstacles in GAME.draw():
MAT.body(p, { sx, sy });               // p needs x, y, r (+ col); jelly keeps spring state on p
MAT.block(x, y, w, h, col, obj);       // obstacle / platform / wall in the current material
MAT.hud();                             // last in GAME.draw(): dark strip so the template's white score text stays readable
on('draw', () => MAT.post());          // once: grain / paper / riso pass over the whole frame
```

## API

All positions are centres, all sizes CSS px (use `U`). `col` is a 6-digit hex.

| Call | Does |
|---|---|
| `MAT.style(name, {theme, override})` | Sets the look: palette, backdrop, post pass, body + block material. Writes `THEME.bg/accent/players` unless `theme:false`. `override:{p1:'#...'}` replaces palette entries. Names: `crochet knit fur felt jelly glass clay paper riso` (`MAT.styles`). |
| `MAT.palette` / `MAT.colors` | `[bg, p1, p2, p3, accent, ink]` / `{bg, p1, p2, p3, accent, ink}` of the current style. |
| `MAT.body(obj, opt)` / `MAT.block(x,y,w,h,col,obj,opt)` | Draw a character / obstacle in the current style's material. `opt.as` forces a material. |
| `MAT.fur(x,y,r,col,{face,seed,sway,sx,sy,look})` | Fuzzy blob, idle sway (skew at the feet) and breathing; optional googly eyes. |
| `MAT.crochet(x,y,r,col,{face,seed,stitch,sx,sy})` | Amigurumi ball: rows of stitches wrapped on a sphere, safety-bead eyes, stitched cheeks. |
| `MAT.knit(x,y,w,h,col,{shape,stripe,edge,stitch,rot})` | Knitted piece (V stitches, ply twist, dye variation) with a crochet picot edge and a soft drop shadow. `shape`: `rect circle tri star diamond blob`. |
| `MAT.jelly(obj,{col,shape,face,sit,static})` | Soft body: 20-point spring ring reacting to obj's acceleration, flat bottom, translucent fill, rim light, bubbles, specular. `obj.r` or `obj.w/h` (box). |
| `MAT.poke(obj, px, py, power)` / `MAT.wobble(obj, amt)` | Dent a jelly from a point / shake it. |
| `MAT.glass(x,y,r,tint,{zoom})` | Glass ball: refracts what is already drawn (inverted, shrunk), tint, dark thick edge, fresnel rim, window reflection, caustic in the shadow. Draw it after its background. |
| `MAT.pane(x,y,w,h,tint)` | Thick glass slab: shifted and magnified view, stronger bevel refraction, streak highlights. |
| `MAT.clay(x,y,r,col,{w,h,shape,face,fps,seed})` | Plasticine: lumpy outline, matte shading, fingerprint ridges, thumb dents, specks; 3 baked boil frames at 8 fps plus jitter. |
| `MAT.paper(x,y,w,h,col,{shape,rot,face,boil})` | Cut paper: faceted scissor edge, white core at the cut, fibre texture, lit lip, offset soft shadow. |
| `MAT.felt(x,y,w,h,col,{shape,thread,face})` | Felt: fibre texture, fuzzy edge, running stitch in embroidery thread. |
| `MAT.shadow(x,y,rx,ry,alpha)` | Soft contact shadow (plum, not black). |
| `MAT.backdrop(style?, {x,y,w,h})` | Full-screen texture, baked once per size + palette. Styles: `knit granny felt paper kraft paperscape clay gingham stripes` (aliases `crochet`, `riso`). |
| `MAT.post(style?, {x,y,w,h,amount})` | Full-frame pass: `grain` (animated film grain + vignette), `paper` (fibre multiply), `riso` (ink misregistration ghost, 15 degree halftone screen, paper tooth). |
| `MAT.hud(h)` | Dark material strip across the top (taller for 2-player on phones). |
| `MAT.tone(col,k,a)` / `MAT.shadeHex(col,k)` | Shade a colour: k<0 toward plum shadow, k>0 toward cream light. |
| `MAT.stats` | `{bakes, bakeMs, size}` of the sprite cache. |

## Looks, screenshots, cost, briefs

Screenshots are in `shots/` (`*-phone.jpg` = 390x844 at DPR 2, `*-desktop.jpg` = 1280x800). Grids: `materials-*`, `presets-*`, `backdrops-*`, `posts-*`. One full phone game mock per style: `scene-<style>-phone.jpg`.

Costs below come from headless Chrome 158 on the dev PC (desktop CPU, possibly a software GPU), at phone size with DPR 2: JS time per draw call after baking, then per call with a GPU flush (fresh page, `bench()` in the gallery). As a rule of thumb, a mid-range phone is about 4-6x slower.

| Material | Reads as | Per call (JS / with GPU flush) | First bake | Suits |
|---|---|---|---|---|
| fur | Muppet-like fuzz ball with googly eyes, sways | 0.03 ms / 0.27 ms | ~20 ms per colour+size | monsters, creatures, party chaos |
| crochet | amigurumi toy, bead eyes | 0.04 ms / 0.34 ms | ~13 ms | cosy, cute, pets, cooking, garden |
| knit | jumper fabric with picot edge | 0.02 ms / 0.10 ms | ~20 ms | winter, holiday, platforms/walls |
| jelly | gelatin, wobbles when it moves | 0.09 ms / 1.4 ms | none | bouncy physics, food, slime, match-3 |
| glass | glass marble / slab bending the scene | ball 0.26 ms, pane 0.10 ms / 1.0-1.4 ms | none (reads the canvas) | marbles, potions, lab, aiming |
| clay | stop-motion plasticine | 0.03 ms / 0.44 ms | 3 frames x ~3 ms | silly brawlers, food fight |
| paper | cut construction paper | 0.01 ms / 0.08 ms | ~30 ms once (fibre tile), then ~3 ms | pop-up book, theatre, maps |
| felt | felt board with stitched pieces | 0.01 ms / 0.08 ms | ~14 ms once (felt tile), then ~3 ms | storybook, kids TV, board games |
| backdrop | one drawImage | 0.015 ms / 0.17 ms | ~50 ms (granny, phone size; warmed off-frame by `style()`) | always |
| post grain / paper / riso | | 0.02 / 0.02 / 0.11 ms JS; 0.7 / 1.0 / 2.0 ms with flush | tiles only | grain: any; paper: paper; riso: zine, gig poster, score attack |

Stress test (`?view=stress`, phone size, DPR 2, backdrop + N objects + post): frame JS 0.4-1.2 ms for 30 fur / crochet / knit / clay / paper / felt, 1.5 ms for 20 jellies, 2.1 ms for 12 glass balls. Frames stayed at display rate (13.3 ms average). Full phone mock scenes: 0.45-1.5 ms JS per frame.

Budgets for phones: up to ~40 baked objects (fur, crochet, knit, clay, paper, felt), at most ~12 jellies, at most ~6 glass objects, one post pass.

## Pitfalls found while building it

- **Backdrop louder than the game.** A granny-square blanket at phone size drowned obstacles in the same mustard. Backdrops now carry an ink wash; still pick block colours that are not the dominant backdrop colour (`accent` or `p1` over a `bg`-heavy backdrop).
- **Detail that scales with size.** Fingerprints, dents and smears scaled with the sprite and became giant swirls on the full-width HUD strip. They are now capped in px; follow the same rule for new detail.
- **Accidental faces.** A smear or dent lip below a clay face reads as a frown. Face-zone detail is kept off; reroll `seed` if a character still looks sad.
- **Radial fur looks like a sea urchin.** Strands are combed downward inside and only point outward at the rim.
- **Riso tinting the paper.** A multiplied colour ghost turned all paper pink; the ghost is now drawn with `darken`, so it only shows beside shapes. A 45 degree halftone grid reads as a checkerboard; the screen is rotated 15 degrees.
- **Repeating tiles.** Big blotches inside a 256 px tile show up as a grid. Tiles hold only fine fibres; large mottling is drawn once, unrepeated, into the backdrop.
- **Benchmarking with `getImageData`.** Many readbacks move Chrome's canvas to the CPU path, so later calls look 50x slower. Bench each item in a fresh page.
- **Template limits.** The title screen does not call `GAME.draw()`, so it shows `THEME.bg` (set to the style's ink colour) with the template's stars and dark panel, not the backdrop. The template's HUD text is white, which is why `MAT.hud()` exists. With a light backdrop, draw `MAT.hud()` last in `GAME.draw()`.
- **Template hint text.** The template draws the 5-second start hint (`TAP / SPACE = ...`) and the title copy in light cyan `#cfe`. On light backdrops (paper, gingham, clay) the play-state hint is hard to read. It lives outside GAME, so the main session has to change it (for example to `THEME.accent`).
- **Glass needs detail behind it.** On a flat background, refraction is invisible and the ball reads as a bubble outline. Use the `stripes` or `gingham` backdrop, or draw it over scene objects.
- **Baking hitch.** Each new colour+size bakes once (5-30 ms). Size is bucketed in ~5% steps, so animating `r` does not bake every frame. For squash, use `sx/sy` rather than changing `r`. Prefer a few fixed colours over per-object random colours.
