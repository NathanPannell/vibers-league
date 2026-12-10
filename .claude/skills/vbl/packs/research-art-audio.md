# Research: art and audio that don't look "vibe coded" (Dec 2026)

Scope: single-file HTML5 canvas/WebGL game, built in 60 minutes, played on phones over mobile data with ~50 concurrent players. Sources were read on 2026-12-09. Where no source backs a claim, it is marked **(unsourced)**.

## 1. Prompting

**Anthropic's own guidance (the strongest source).** The Claude cookbook "Prompting for frontend aesthetics" (Oct 2025) names the problem: without guidance, models produce "on distribution" output, called "AI slop". It gives three levers that carry over directly to game art and audio:
1. Steer each dimension separately (for games: palette, material, lighting, motion, sound).
2. Name concrete references ("IDE themes or cultural aesthetics").
3. List the defaults to avoid by name. For a web page that means "purple gradients on white"; for a game, write your own list, e.g. "no neon bloom, no flat circles, no plain oscillator beeps".
It also suggests locking one theme in its own tagged block (its example is `<always_use_solarpunk_theme>`) and making extreme choices ("100/200 vs 800/900, not 400 vs 600"; dominant colours with sharp accents rather than "timid, evenly-distributed palettes").
- https://platform.claude.com/cookbook/coding-prompting-for-frontend-aesthetics
- https://claude.com/blog/improving-frontend-design-through-skills

**The frontend-design skill** (anthropics/skills) adds a process: write a short plan with 4-6 named hex colours, check it against the brief, revise anything that reads as a generic default, then build and critique from screenshots. Two lines from it apply to games: "Spend your boldness in one place", and take choices from the subject's "materials, and vernacular".
- https://raw.githubusercontent.com/anthropics/skills/main/skills/frontend-design/SKILL.md

**Practitioner evidence with Opus 5.5.** Simon Willison (Oct 2026) got playable three.js games from one prompt each, using lines like "Think hard about how to make sure it is both fun and beautiful", then "Make it a LOT more fun". He also notes Opus 5.5 builds full-colour 3D models in code and can write listenable music.
- https://simonwillison.net/2026/Oct/28/vibe-game-development/
- https://simonwillison.net/2026/Oct/6/scrimshaw-jukebox/ (music as a plain-text score format plus an in-browser synth; "surprisingly good", though it copied its reference, Monkey Island, too closely)

Matt Shumer's prompt for Opus 5 (reported by Decrypt) generated every texture, mesh and sound procedurally at load time and looped each subsystem against a harsh critic that compared it with real footage. The critic score rose from 3.6 to only about 5 out of 10, so a critic loop helps but has limits.
- https://decrypt.co/374560/dumbest-ai-prompt-claude-beat-careful-game-design

**Actionable prompt block** (synthesis of the sources above):
```
<art_direction>
Material: hand-knitted wool / jelly / felt (pick ONE). Palette: 5 hex colours, one dominant + one accent.
Every surface has texture (noise, grain, stitch, fibre), never flat fill. Light from top-left, soft contact shadows under every object.
Avoid: neon glow/bloom, gradient washes, plain circles/rects, pure black backgrounds, sine/square beeps.
Before coding, state palette, material technique and sound palette. After building, screenshot and list 3 things that still look generic, then fix them.
</art_direction>
```

## 2. Procedural material looks in one HTML file

General rule for phones: Canvas 2D with cached offscreen sprites (draw the expensive texture once, then `drawImage` it every frame) is the safest choice. WebGL fragment shaders work well when they are full-screen or per-sprite and stay cheap. Cap the device pixel ratio at about 1.5 (https://discourse.threejs.org/t/transmission-effect-pbr-material-performance/59274).

| Look | Technique | Phone cost | References |
|---|---|---|---|
| **Fur / fuzzy** | 3D: shell texturing (8-16 scaled copies of the mesh; noise alpha-test per layer, darkening toward the root). 2D: bake a sprite with hundreds of short strokes along the outline normal, random length and hue jitter, darker underlayer. | Shells mean N draws (fill-rate heavy), so keep them low. The baked 2D sprite costs almost nothing. | https://piellardj.github.io/fur-threejs/readme, https://masterallarts.pages.dev/learn/threejs-from-zero/s4-07-hair-fur/ |
| **Knit / crochet / yarn** | Tile a "V" stitch (two slanted capsules per cell) on an offscreen canvas, shade each capsule with a lengthwise gradient and fibre-noise lines, use it as a `createPattern` fill. Cheap trick: pixelate, then multiply a tiled knit pattern over the scene. **(Tile recipe unsourced; no Shadertoy knit reference found.)** | Low once baked. | https://itch.io/post/13642328 (pixelate + tiled knit overlay), https://blenderartists.org/t/procedural-knitwear-shader-free-download/1140349 (look reference) |
| **Jelly / gelatin** | 2D: a ring of point masses with Verlet springs plus area-pressure, drawn as a smooth closed curve, with a translucent fill, an inner darker rim, and 1-2 white specular blobs offset toward the light. 3D: vertex-shader sine wobble through `onBeforeCompile`, a low-IOR physical material with clearcoat. | 2D pressure blobs are cheap (about 20 points each). 3D transmission adds a full scene pass. | https://gorillasun.de/blog/soft-body-physics-and-blobs, https://p5js.org/examples/math-and-physics-soft-body, https://discourse.threejs.org/t/jellyblob-wobbly-jellies-and-slime-trail-combat-in-three-js/94682 |
| **Glass / refraction** | Fake it: offset the background texture UVs by the normal (per-channel offsets for dispersion), add a Fresnel rim and specular. Avoid `MeshPhysicalMaterial.transmission` on phones. | Fake refraction is cheap. Real transmission is expensive and has been unreliable on some Android devices. | https://blog.maximeheckel.com/posts/refraction-dispersion-and-other-shader-light-effects/, https://discourse.threejs.org/t/meshtransmissionmaterial-poor-performances-urgent/68566 |
| **Clay** | Matcap shading plus low-frequency noise displacement and fingerprint-like normal dents. Re-jitter the noise every 2-3 frames for stop-motion "boil". In 2D: a soft radial highlight plus a noise-dimpled bevel. | Matcap is the cheapest lit look, but gives no cast shadows (fake a blob shadow). | https://codepen.io/ksenia-k/pen/ExqgveK, https://gist.github.com/jackismissing/f8ef913fd5bdf05284624c63f78d1e68 |
| **Paper cutout / felt** | Each layer is a flat colour shape with a slightly wobbly path, a short soft warm drop shadow onto the layer below, a thin pale lip on lit edges, and a paper-fibre noise overlay. Felt: same, plus dense speckle noise and a fuzzy edge. | Very cheap. | https://aiuxplayground.com/skills/papercraft, https://www.remotion.dev/docs/effects/paper |
| **Risograph / halftone** | Post-process: rotated-grid dot halftone per ink, 2-3 spot inks, 1-3 px per-ink misregistration offset, grain noise. | One full-screen pass; fine on phones at DPR 1-1.5. | https://blog.maximeheckel.com/posts/shades-of-halftone/, https://tympanus.net/codrops/2022/03/07/creating-a-risograph-grain-light-effect-in-three-js/ |

**SDF building blocks** for shapes, soft shadows and outlines in a fragment shader: https://iquilezles.org/articles/distfunctions, https://iquilezles.org/articles/rmshadows

**Libraries.** three.js from a CDN (ES module) is the common choice. For 2D, plain Canvas plus one small WebGL post-pass is enough, and adding no library keeps the download small on mobile data.

## 3. Music and SFX beyond beeps

**Synthesis techniques** (Web Audio, no library). These are standard practice; only the reverb and Tone.js items are backed by a source read here.
- **Reverb from a generated impulse:** fill a stereo AudioBuffer (a different random sequence per channel) with white noise times an exponential decay (1.5-3 s), feed it to a `ConvolverNode`, and mix in at 15-30% wet. Moorer's classic result: decaying noise "makes a surprisingly good sounding reverb". The buffer must use the context's sample rate.
  https://github.com/adelespinasse/reverbGen, https://developer.mozilla.org/en-US/docs/Web/API/ConvolverNode
- **Layering:** pads built from 3-4 detuned saws through a lowpass filter, chords voiced from a scale (not random notes), an ADSR envelope on every voice. Drums: kick is a sine with a fast pitch drop (150 to 45 Hz), snare is bandpassed noise plus a short tone, hats are highpassed noise of 30-80 ms. Swing: delay every second 16th note by about 10-20% of a step. Sidechain feel: duck the pad's gain on each kick with `setTargetAtTime`. **(unsourced: standard synth practice)**
- **SFX:** every hit should combine a pitch envelope, a noise transient and slight random pitch variation (±5%), so repeats don't sound identical.

**Libraries**
- **ZzFX / ZzFXM** (MIT, Frank Force / Keith Clark): one-line parametric SFX, and tracker songs of about 0.5 KB. Compose in the online tracker, paste the array into the game. https://github.com/keithclark/ZzFXM, tracker: https://keithclark.github.io/ZzFXM/tracker/
- **jsfxr** (sfxr port): preset SFX such as pickupCoin. The npm licence field reads "none", so check the repo before relying on it. https://github.com/chr15m/jsfxr
- **Tone.js:** Transport with swing, synths, `Reverb` (convolution with decaying noise). About 75 KB gzipped, which is acceptable over mobile data. https://tonejs.github.io/docs/14.7.58/Reverb, https://depscope.dev/pkg/npm/tone
- **Strudel** (Tidal patterns in JS, `@strudel/web`): great pattern music, but AGPL-3.0, and loading its samples is heavy. Too risky and heavy for this use. https://strudel.cc/technical-manual/project-start

**What LLMs do well and badly.** They handle symbolic note data (JSON, text scores, tracker arrays) better than raw rendered audio, and quality drops as audio complexity rises (https://arxiv.org/html/2506.00003v1, https://dev.to/adams_watercolorli_4ad3/-how-i-built-a-web-editor-that-turns-ai-generated-music-into-playable-midi-12mp). Willison's jukebox worked because the model first designed a text score format, then a synth to play it. Practical rule: have the model write a key, a chord progression (e.g. i-VI-III-VII) and a bass/drum pattern as data, then a separate small synth plays it. Never use random notes.

**CC0 / licensed assets**
- **Kenney** (CC0, credit optional): Music Jingles (85 files), Interface Sounds (100), UI Audio (50), Sci-fi Sounds (70), RPG Audio, Digital Audio. https://kenney.nl/assets/music-jingles, https://kenney.nl/assets/interface-sounds
- **OpenGameArt:** licence is set per asset. CC0 needs no credit. CC-BY and OGA-BY need credit in the form the author specifies. Filter to CC0 for an event. https://opengameart.org/content/oga-by-30-faq
- **Freesound:** CC0, CC-BY 4.0 and CC-BY-NC 4.0. Use the licence filter and pick CC0. With CC-BY, credit the title, user, URL and licence. Avoid NC for a public, sponsored event. https://www.freesound.org/help/faq/
- **Loading:** don't hotlink from these sites. Put 3-8 short OGG/MP3 files (SFX at 5-30 KB each, a loop at 200-600 KB at 64-96 kbps) next to index.html, or base64 them into the single file only if the total is under about 300 KB. Fetch them, decode with `decodeAudioData` once after the first tap (iOS needs a user gesture to unlock audio), and play from buffers. Credit CC-BY assets on the title screen. **(Sizes are typical estimates, unsourced.)**

## 4. Recent examples

- **Simon Willison's Opus 5.5 games** (Oct 2026): Tree Appreciator (one prompt asking for "fun and beautiful"), Emberwick (music and dialogue generated by the model), Battle Drones (models built in code, browsable at https://simonw.github.io/battledrones/models.html). https://simonwillison.net/2026/Oct/28/vibe-game-development/
- **Shumer's Opus 5 shooter**: zero external assets, all textures and sounds procedural, with a critic loop. https://decrypt.co/374560/dumbest-ai-prompt-claude-beat-careful-game-design
- **The Decoder on Opus 5**: games went from "rough color blocks" to 3D prototypes with code-generated textures and music. Article paywalled; intro only. https://the-decoder.com/claude-opus-5-pushes-prompt-to-game-ai-from-rough-color-blocks-to-full-3d-prototypes-with-physics-and-music/
- **Vibe Jam 2026** (levelsio): 90% of code must be AI-written, no loading screens or heavy downloads, which matches mobile constraints. No art or audio category winners were published on the page. https://vibejam.com/2026/
- **Counterpoint** (vendor blog): asking Claude directly for assets often yields placeholders, so wire generated or CC0 files in deliberately. https://sorceress.games/blog/claude-vibe-coding-for-games-you-need-more-than-code

## Recommended default for a 60-minute VBL build

1. Pick ONE material (knit, jelly, paper, riso) and a 5-colour palette, and paste the art_direction block into the prompt.
2. Bake textures to offscreen canvases at load. Add one cheap full-screen grain or halftone pass. Cap DPR at 1.5.
3. Audio: ZzFX for SFX with pitch jitter, a ZzFXM or hand-written chord-progression loop, and a generated-noise ConvolverNode reverb. Optionally add 2-4 Kenney CC0 files bundled next to index.html.
4. Last 5 minutes: take a screenshot and ask the model "what still looks or sounds like a default? fix the top 3".
