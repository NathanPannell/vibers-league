# Art styles and polish: what the biggest mobile games do, and the fastest way to get there

Research done 2026-12-10, after dry runs 01–04. The user's verdict was "no pixel art, it looks cheap; visually intriguing, high ceiling". This file turns that into choices the gameplay chat can make in the first 5 minutes.

## 1. What the top games look like

The top-grossing mobile games of 2026 include Roblox, Honor of Kings, Gossip Harbor, Royal Match, Whiteout Survival, Last War, Brawl Stars and PUBG Mobile (Sensor Tower, October 2026; PocketGamer.biz monthly charts). Almost none of them use pixel art. Leaving out the realistic or anime 3D that a 60-minute build can't reach, five looks cover them:

| Look | Who | What makes it read as "pro" | Kit route | Fits briefs about |
|---|---|---|---|---|
| **Toy 3D** (chunky, soft-lit, saturated) | Brawl Stars, Stumble Guys, Squad Busters, Clash | Exaggerated shapes, 1 key light + soft shadows, hand-painted feel, thick readable silhouettes | `world3d` pack, clay/candy look (dry run 03 rats) | characters, brawls, races, party |
| **Glossy candy 2D** (rendered-looking shapes) | Royal Match, Candy Crush, Monopoly Go | Every piece has a gradient body, a top highlight, a dark rim and a soft shadow; big bevelled UI | `POLISH.shape()` in the template + UI kit `arcade` | puzzles, match/merge, collecting, falling things |
| **Alive materials** | (the kit's own angle) | Jelly, slime, glass, chrome that wobble and refract | `materials` pack (`MAT.style('jelly')`) | physics, food, squishy chaos |
| **Flat silhouette + atmosphere** | Alto's Odyssey, Monument Valley, Crossy Road (voxel cousin) | Limited palette, layered parallax, haze, one sun, almost no UI | `POLISH.backdrop()` + layers + `grade:'dusk'` + UI kit `zen` | calm, travel, weather, one-button flow |
| **Illustrated cozy 2D** | Gossip Harbor, Hay Day | Painted props, warm light, soft outlines | hardest in 60 min: only with a strong prop artist agent | cozy, shops, farming |

Rule: pick the look from the brief's verb and mood. Propose 2–3 rows to the user and let them pick.

## 1b. One word picks the look: `THEME.look`

`THEME.look` sets the UI flavor, polish pass, palette and backdrop together. Preview any of them with `?look=dusk`. Anything the game sets in THEME itself wins over the look. Contact sheet: `templates/looks-preview.png`.

| `look` | Row above | UI | Grade | Backdrop | Pair with |
|---|---|---|---|---|---|
| `candy` (default) | Glossy candy 2D | arcade | warm | lit indigo | `POLISH.shape` everywhere |
| `toy` | Toy 3D | arcade | warm | plum | `W3.look('clay' or 'candy')`: the 3D pass blooms and grades |
| `material` | Alive materials | clay | warm | plum | `MAT.style('jelly' ...)`, which overrides the palette (see `examples/flipside`) |
| `dusk` | Flat silhouette + atmosphere | zen | dusk | sunset sky, sun, 4 parallax mountain layers | `POLISH.layers({ cam: worldX })` so the layers scroll with the run |
| `cozy` | Illustrated cozy | clay, dark text | warm, soft | pale sky, green hills | light backdrop: `THEME.light` switches the UI lettering to dark |

## 2. The fastest polish, ranked by look gained per minute

From GDC's "Juice it or lose it" (Jonasson & Purho, 2012), "Programmer art in Unity" (Sood) and "One month polish" (Lutze). Every article put post-processing first. Items 1–6 are built into the template now (`POLISH`, on by default):

1. **Light and colour grade** (≈0 min, automatic): a two-tone backdrop lit by a warm key light, a `soft-light` grade (warm, cool or dusk), a vignette, and a slight saturation and contrast lift on the canvas.
2. **Bloom on bright things** (automatic): bright pixels are blurred at ¼ resolution and added back. Glow comes from emissive colours, not from `shadowBlur` everywhere. It switches itself off if frames go over 24 ms.
3. **Contact shadows** (1 line per object): `POLISH.shadow(x, groundY, w)`. Objects sit on the world instead of floating.
4. **Glossy shapes** (swap `fillRect`/`arc` for one call): `POLISH.shape('box'|'ball'|'gem'|'pill', x, y, w, h, col, {sq, rot, glow, ground})`, giving a rim, gradient body, highlight and bounce shade.
5. **Motion**: `POLISH.trail(obj, col, w)` for fast movers, `POLISH.ring(x, y, col)` on impacts, round glowing particles (automatic), plus the existing `squash`, `hitstop`, `shake` and `flash`.
6. **Depth**: floating dust motes (automatic), lanes with alternating light and dark bands, and `POLISH.layers({ kind, cam })`, parallax silhouettes (`mountains`, `hills`, `dunes`, `city`, `forest`) that fade into the haze and scroll slower the farther away they are. They draw automatically when `THEME.layers` is set.
6b. **3D:** the `world3d` pack's post pass now adds bloom on highlights plus the same grade, and it is on by default whenever `THEME.polish` exists. The 2D grade then steps aside so the world isn't graded twice. Before/after: `packs/art/shots3d/post-bloom-grade.png`.

**Cost:** grade and vignette are CSS layers over the canvas, which the GPU compositor blends, so they cost the frame nothing. Bloom is the only canvas pass, and it turns itself off when frames take over 24 ms. In headless software rendering, Flipside measured 34–36 fps with polish against 37 without.
7. **Not automatic, do it per game:** ease everything (nothing appears or moves linearly); one hero animation loop on the main character (breathing, bob, blink); parallax layers with haze in the far ones; sound on every event (the UI kit already ticks the count-up).

## 3. What not to do

- **No pixel art. No default navy with neon glow.** That's the model's default, and it reads as vibe-coded.
- **Don't spread `shadowBlur` glow over everything.** Glow only on what matters: the player, pickups, danger.
- **Don't add HD detail.** Simple shapes plus light, shadow and motion beat detailed drawings (Sood: no high-poly or PBR needed).
- **Don't run a constant barrage of effects.** Effects mark events. If everything flashes, nothing does.
- **Don't change the art direction after 10:00.** Polish what you have.
- **Keep it readable.** Bloom and grade stay subtle. If the player can't tell danger from pickup at phone size in one glance, turn it down.

## 4. The 60-minute recipe

1. **05:00:** pick a row from section 1 with the user, set `THEME.polish.grade` and `THEME.ui` to match, and set the palette from 3–5 colours (not navy).
2. **Gameplay chat:** draw every object with `POLISH.shape` and a shadow from the first version, so there is no "art later" phase for basic shapes.
3. **Art chat:** replace hero objects with real assets (`world3d` models, `MAT` bodies, drawn props). Keep `POLISH` on top.
4. **50:00:** screenshot at 375×812 and compare against the row's reference games. Fix the single biggest gap.

## Sources

- [Sensor Tower: top 10 worldwide mobile games, October 2026](https://sensortower.com/blog/top-10-worldwide-mobile-games-by-revenue-and-downloads-in-october-2026)
- [PocketGamer.biz: October 2026 mobile game charts](https://www.pocketgamer.biz/october-2026-mobile-game-charts-top-lords-takes-off-tencent-falls-11-and-ai-listens-in/)
- [mobilegamer.biz: 2026's top 10 grossing so far](https://mobilegamer.biz/2026s-top-10-grossing-mobile-games-so-far-honor-of-kings-whiteout-survival-lastwar-royal-match-pubg-mobile-more/)
- [Adobe: Supercell Helsinki, stylized content for Clash](https://www.adobe.com/products/substance3d/magazine/supercell-helsinki-creating-stylized-content-for-clash-of-clans-and-clash-royale.html)
- [80.lv: advice for stylized 3D art production](https://80.lv/articles/advice-for-stylized-3d-art-production)
- [Game Developer: "Programmer art" in Unity, 7 techniques](https://www.gamedeveloper.com/programming/-quot-programmer-art-quot-in-unity-7-techniques-to-achieve-impressive-visuals-without-an-artist)
- [Game Developer: One month polish, ugly to pretty as a non-artist](https://gamedeveloper.com/game-platforms/one-month-polish-taking-a-game-from-ugly-to-pretty-as-a-non-artist)
- [Wayline: the "looks good enough" lie](https://www.wayline.io/blog/looks-good-enough-lie-visual-polish)
- [GameAnalytics: squeezing more juice out of your game design](https://www.gameanalytics.com/blog/squeezing-more-juice-out-of-your-game-design)
- [Game feel (Wikipedia)](https://www.wikipedia.org/wiki/Game_feel)
- App Store screenshots: Brawl Stars, Clash Royale, Subway Surfers, Royal Match, Stumble Guys, Alto's Odyssey
