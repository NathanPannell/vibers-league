# Audio pack: music that sounds like game music, sfx with weight

`packs/code/audio.js` upgrades the template's `sfx` and `music` **in place**: every existing call (`sfx.point()`, `sfx.boom()`, `music.start()`, `tone()`) keeps working and now goes through a mixed bus, and the music becomes a real song engine with 5 styles. Pure Web Audio, no library, no files: 49 KB of source, about 15 KB gzipped.

Add it from the game folder:

```bash
../vibers-league/bin/add-pack.sh audio
```

Then pick a style in `THEME` (read when music starts) or in code:

```js
const THEME = { ..., music: true, sound: 'lofi' };   // chip | lofi | chase | toon | boss
AUD.style('boss');                                    // any time; switches at the next bar
```

That's all the wiring a game needs: the template already calls `sfx.start()`, `music.start()` on start, `sfx.level()` on level up, `sfx.boom()` on death and `music.stop()` on game over. The pack adds an `on('over')` hook that plays the win cadence (new best, or a multiplayer result) or the lose cadence.

The delegate for this is the `vbl-sound-designer` agent (`.claude/agents/vbl-sound-designer.md`).

## What it does

**Mix bus:** music → sfx-duck → mix; sfx → mix; a generated-noise `ConvolverNode` reverb (2.2 s stereo impulse, darkening as it decays, 240 Hz high-pass on the send) and a tempo-synced feedback delay on sends; mix → `DynamicsCompressor` (-14 dB, 2.5:1) → mute gain → soft clipper (linear to -4.4 dBFS, never above -1.1 dBFS). Kicks sidechain-duck the pad, arp and lead (`duck` per style). Big sfx (boom, hurt, level, power, point) duck the music for a moment so they read over it.

**Instruments** (small voices, one filter and one envelope per note or chord): detuned `pad` (saw/square/pulse + low-pass swell), `ep` (FM electric piano), `fm` (bell, marimba, kalimba), `pluck`, `bass` (filter-envelope pluck + sine sub, harmonics so phones can hear it), `lead` (two detuned oscillators, delayed vibrato). Pulse waves at 25 % and 12.5 % duty (NES-style) via `PeriodicWave`. Drums are synthesised: kick (pitch drop + click), snare (noise + body), clap (3 bursts), closed and open hats, three toms, woodblock, shaker, crash.

**Scheduling:** a 50 ms timer schedules whole bars up to 250 ms ahead on `AC.currentTime` (no `setTimeout` timing). Every note is created at its exact audio time. Each run of music lives in its own session gain, so stop and pause cut cleanly even with notes already queued.

**Intensity follows `level`** (changes land on the next bar):

| Level | Layers |
|---|---|
| 1 | pad + kick and hats (filter darker) |
| 2 | + snare/clap/toms + bass + section-end drum fills |
| 3 | + arp, crash on each new section |
| 4 | + lead melody, +0.7 dB |
| 5+ | hype: busier hats/percussion, lead doubled an octave, brighter filters, +1.6 dB |

Tempo rises a little with level (`accel`, max +15 %). Level up plays a stinger (an arpeggio in the song's key + crash). Game over plays a cadence in the song's key with the style's own instruments: win = bVI–bVII–I with a rising top line, lose = iv–i with a falling one.

**Respects the template:** no scheduling and a muted master while `muted`; the music fades and stops scheduling while `paused` or `state !== 'play'`, then resumes on the next bar. SFX return early when muted. Voice budget: at most 14 sfx at once and the same sfx at most every 30–50 ms (spamming taps doesn't stack into distortion). Every sfx has ±5 % pitch variation; musical sfx (point, coin, combo, start, level, power, ping) use the current song's key and scale, so they harmonise with the music.

## API

| Call | What |
|---|---|
| `AUD.style('lofi')` / `AUD.style()` | pick a style (next bar if playing) / current name |
| `AUD.styles()` | `[{ name, title, bpm, key }]` |
| `AUD.add('name', data)` | add a style from data (throws a readable error on a bad chord or melody token) |
| `AUD.data('lofi')` | the raw data of a style, to copy as a starting point |
| `AUD.intensity(n)` | force the layer level (e.g. 5 for a boss phase); `AUD.intensity(null)` follows `level` again |
| `AUD.vol(music, sfx)` | relative volumes (1 = default) |
| `AUD.stinger()`, `AUD.cadence(win)` | play the level-up stinger / end cadence now |
| `AUD.ping(degree, oct=6)` | one bell note on a scale degree of the current key (custom musical feedback) |
| `AUD.blip(f0, f1, dur, vol, type, rev)` | primitive: oscillator with an exponential pitch slide and decay (`f1 = 0`: no slide) |
| `AUD.noise(dur, filterType, freq, vol, toFreq, rev)` | primitive: filtered noise burst, optional filter sweep to `toFreq` |
| `AUD.duck(amount, hold)` | duck the music under your own big sound |
| `AUD.loud()` | iOS 17+: `navigator.audioSession.type = 'playback'` so sound plays even with the silent switch on. Opt-in, call it from a tap. |
| `AUD.load(name, url)`, `AUD.play(name, {vol, rate, jitter, loop})` | CC0 files next to `index.html`: fetched and decoded once audio exists (after the first tap) |
| `AUD.useFile(name)` | a decoded loop replaces the synth music (still respects mute/pause/state) |
| `sfx.press(i) point(n) hurt() boom() start() level()` | the template's six, now layered |
| `sfx.coin() combo(n) whoosh() land() pop() jump() shoot() power() click() win() lose()` | extras. `combo(n)` climbs the scale with n and sparkles every 5th |
| `AUD.at(t)`, `AUD.render({...})` | for the offline render harness only |

## Writing a style (a song is data)

```js
AUD.add('spooky', {
  title: 'Spooky', bpm: 100, key: 'C', scale: 'harm',   // major minor dorian mixo harm lydian phryg
  vol: 0.9, swing: 0.1, accel: 0.02, duck: 0.15,          // swing = 16th delay (0..0.33); swing8 for 8ths; human = timing jitter (s)
  wobble: 0, crackle: 0, dlyBeats: 0.75,                  // tape wobble (cents), vinyl crackle level, delay time in beats
  inst: {                                                  // type: pad | ep | fm | pluck | bass | lead; vol, rev, dly = send levels
    pad:  { type: 'pad', wave: 'triangle', voices: 2, det: 12, cut: 1400, a: 0.2, s: 0.7, r: 0.4, vol: 0.25, range: [48, 67], rev: 0.4 },
    bass: { type: 'bass', wave: 'sawtooth', sub: 0.6, oct: 2, cut: 500, env: 1, vol: 0.3 },
    arp:  { type: 'fm', ratio: 3.5, idx: 2, idec: 0.4, dec: 1, shift: 12, vol: 0.12, rev: 0.4 },
    lead: { type: 'lead', wave: 'triangle', det: 4, vib: 25, cut: 1800, oct: 4, vol: 0.2, rev: 0.4, dly: 0.25 },
  },
  kit: { kdec: 0.3, k: 0.9, s: 0.4, h: 0.2 },             // per-drum volumes k s c h t w p y; kf0/kf1 kick pitch, lp = drum low-pass
  fill: { s: '..x.x.xx' },                                  // replaces the last N steps of a section's last bar
  hype: { h: 'xxxxxxxxxxxxxxxx' },                          // extra/replacement drum tracks at level 5
  form: ['A', 'B', 'A'],
  sections: {
    A: { chords: '1 6 4 5',                                 // one token per bar; '4+5' = two chords in a bar
         pad: 'x---------------',                           // 16 steps per bar; x = hit, - = hold, . = rest (longer strings span bars)
         bass: 'R...R...5...a...',                          // R root, r soft root, O octave, 3 5 7 chord tones, a = approach next root
         arp: '0.1.2.1.',                                   // digits index the voiced chord, climbing octaves
         drums: { k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.' },   // X accent, x, g ghost, o open hat, 1/2/3 toms
         lead: '5 - - - | 6 - 5 - | 4 - 3 - | 7, - - -' },  // degrees; 4/8/16 tokens per bar; ' up , down octave; b/# accidentals
    B: { like: 'A', chords: '4 5 1 1', lead: null },        // `like` inherits, null switches a part off
  },
});
```

Chord tokens: `1`–`7` are diatonic (built from the scale), plus `7`, `9`, `add9`, `s4`, `s2`; forced quality `M`, `m`, `D7` (dominant 7), `M7`, `m7`, `dim`; chromatic roots `b6`, `b7` (major triads by default); slash bass `1/3`. In a minor key `5M` is the major V that pulls home. Melody accidentals are relative to the scale (in `harm` the 7th is already raised).

Pads are voice-led automatically: each chord takes the inversion inside `range` that moves least from the last one. Keep `range` below the lead's octave so the melody stays clear.

## Styles

| Style | Brief it fits | Key / tempo | Form (8-bar sections) | Signature |
|---|---|---|---|---|
| `chip` | arcade, platformer, anything cheerful | E major, 148 bpm | A B A C(breakdown) B | pulse-wave offbeat stabs, octave-bounce bass, I–V–vi–iii–IV canon, 16th hats in B |
| `lofi` | cozy, puzzle, cooking, garden, calm | F major, 80 bpm, swung | A B A C | FM electric piano 9th chords, kalimba, tape wobble, vinyl crackle, boom-bap |
| `chase` | runner, escape, stealth, sci-fi, night city | A minor, 132 bpm | A A2 B C B | four-on-the-floor, rolling 16th saw bass, i–VI–VII–V(major), dotted-8th delay lead |
| `toon` | silly, animals, physics toys, kids | F major, 116 bpm, shuffle | A B A C | marimba melody, oom-pah bass on 1 and 3 with marimba chords on 2 and 4, woodblock |
| `boss` | boss fight, survival, final level, epic | D minor, 152 bpm | A B C B | galloping bass, string ostinato, tom fills, heroic lead doubled at L5 |

Renders (written by `node render.mjs`, 44.1 kHz 16-bit WAV in `renders/`):

- `<style>_build.wav`: 24 s. Level rises 1→5 one step every 3.6 s (stinger before each), game over at 20 s (boom + lose cadence). Listen for the layers entering.
- `<style>_full.wav`: 20 s at level 5 starting from the form's 2nd section (hear the B material).
- `sfx_<name>.wav`: each sfx alone (in chip's key); `mix_chip.wav`, `mix_lofi.wav`: music at level 4 with 13 sfx on top, then game over.

## Measured levels (final render, 2026-12-09)

Targets: peak < -1 dBFS everywhere; music at full intensity RMS -18 to -14 dBFS; gameplay sfx at least 3 dB above the music's median short-term (100 ms) RMS.

| Style | RMS by level L1 / L2 / L3 / L4 / L5 (dBFS) | `_build` peak | `_full` (L5) peak / RMS | CPU at L5 |
|---|---|---|---|---|
| chip | -21.1 / -17.6 / -17.9 / -17.3 / -16.4 | -1.9 | -2.1 / -17.1 | 67 sources/s, 25 voices max |
| lofi | -22.3 / -18.1 / -17.8 / -17.2 / -16.7 | -1.8 | -2.8 / -16.5 | 24 sources/s, 38 voices max |
| chase | -19.1 / -17.3 / -17.6 / -16.5 / -15.9 | -2.0 | -1.8 / -16.0 | 60 sources/s, 49 voices max |
| toon | -23.3 / -20.4 / -20.5 / -18.1 / -17.6 | -1.6 | -1.5 / -18.0 | 30 sources/s, 24 voices max |
| boss | -19.8 / -17.0 / -16.9 / -15.5 / -14.6 | -2.3 | -2.7 / -16.0 | 75 sources/s, 53 voices max |

The game-over tail (boom + cadence) peaks at -1.2 to -1.5 dBFS: the boom is meant to touch the soft clipper.

| SFX | peak | 100 ms max | vs music | | SFX | peak | 100 ms max | vs music |
|---|---|---|---|---|---|---|---|---|
| point | -2.8 | -11.9 | +6.8 | | press | -3.6 | -20.3 | -1.6 (tick) |
| coin | -5.0 | -13.7 | +5.0 | | click | -3.1 | -23.4 | -4.7 (tick) |
| combo | -2.4 | -13.9 | +4.8 | | pop | -1.8 | -16.5 | +2.2 |
| hurt | -1.6 | -11.7 | +7.0 | | jump | -4.5 | -16.0 | +2.7 |
| boom | -1.5 | -10.7 | +8.0 | | land | -3.9 | -15.1 | +3.6 |
| start | -3.2 | -12.0 | +6.7 | | shoot | -2.5 | -19.5 | -0.8 |
| level | -2.5 | -13.1 | +5.6 | | whoosh | -3.6 | -15.7 | +3.0 |
| power | -1.7 | -12.6 | +6.1 | | win / lose | -1.8 / -2.0 | -12.2 / -11.8 | +6.5 / +6.9 |

Numbers move by about ±0.3 dB (±1 dB for whoosh) between runs, because noise, jitter and humanisation are random. Press, click and shoot are deliberately light (they fire on every tap); they read as transients over the music. The full numbers are in `renders/levels.json`.

## Render and audition

```bash
cd ../vibers-league/.claude/skills/vbl/packs/audio
node render.mjs                         # all styles + sfx, ~2.5 min; prints the table; exit 1 if a check fails
node render.mjs --style-file ../../../../../../game/aud-style.js --only spooky --no-sfx    # a game's own style, ~15 s
node render.mjs --serve                 # audition page: play styles live, change level, fire sfx
```

The harness is `render.html` (OfflineAudioContext renders, WAV encoding, peak/RMS/short-term RMS, a CPU proxy that counts started sources and peak concurrency) driven by `render.mjs` (a no-dependency Node server plus headless Chrome; WAVs come back as POSTs).

## Phone notes

- iOS and Android only start audio from a tap: the template's `audio()` runs on every press, and the pack builds its bus lazily on the first sound after that. Nothing plays on the title screen before a tap.
- **Silent switch:** iOS mutes Web Audio when the ringer switch is off. `AUD.loud()` opts out (iOS 17+). Many players in the room will be on silent, so every sound must also have a visual (flash, shake, particles, `buzz()`).
- Phone speakers roll off below roughly 150–200 Hz. Every bass voice is a filtered saw or pulse (harmonics at 150–600 Hz) with the sine sub only underneath; kicks start their pitch drop at 120–190 Hz. Never write a part that only exists below 100 Hz.
- CPU: no per-sample JS at play time (noise, crackle and reverb impulse are generated once). Worst case measured: 75 sources started per second, 53 playing at once (boss at level 5).

## CC0 sound and music sources

Use files only when synthesis can't get there (a real voice, a crowd, a specific instrument). CC0 needs no credit; still name the source in the disclosure. Do not hotlink: put the files next to `index.html`.

| Source | Licence | What | Credit |
|---|---|---|---|
| Kenney, Music Jingles (85 files): https://kenney.nl/assets/music-jingles | CC0 | short win/lose/level jingles | optional ("Kenney.nl") |
| Kenney, Interface Sounds (100): https://kenney.nl/assets/interface-sounds | CC0 | clicks, confirms, errors | optional |
| Kenney, UI Audio, Sci-fi Sounds, RPG Audio, Digital Audio: search https://kenney.nl/assets (audio category) | CC0 | UI, lasers, footsteps, coins | optional |
| OpenGameArt: https://opengameart.org (advanced search, licence filter = CC0) | per asset; filter to CC0 | loops, sfx | CC0: none. CC-BY / OGA-BY: avoid at the event; if used, credit exactly as the author asks, e.g. `"Title" by Author (opengameart.org/content/...), CC-BY 4.0` on the title screen |
| Freesound: https://freesound.org (search, licence filter "Creative Commons 0") | per sound: CC0, CC-BY 4.0, CC-BY-NC 4.0 | foley, ambience, voices | CC0: none. CC-BY 4.0: `"Title" by user (freesound.org/s/<id>/), CC BY 4.0`. Never use NC at a public, sponsored event |

Licences of OpenGameArt and Freesound files are per asset: check the licence line on the file's own page when you download it, and keep that URL. Pixabay and Sonniss bundles are not CC0 (their own licences); skip them at the event to keep the disclosure simple.

**Adding a file to the game:** download it yourself (this kit never downloads), convert to OGG or MP3 (SFX 5–30 KB, a loop 200–600 KB at 64–96 kbps, mono is fine), and put it next to `index.html`. Then:

```js
AUD.load('hit', 'hit.mp3');                 // anywhere at start-up; fetches + decodes after the first tap
AUD.play('hit', { vol: 0.8, jitter: 0.08 }); // returns null until decoded or when muted
AUD.load('song', 'loop.mp3'); AUD.useFile('song');   // a CC0 loop instead of the synth music
```

Decoding needs the AudioContext, which exists only after the first tap, so `load()` queues until then. MP3 plays everywhere; Safari before 17 can't decode OGG Vorbis.

## Disclosure note

The VBL guide allows prepared code, art and sound that fit the brief, disclosed before the clock. Say something like: "Prepared before the event: a Web Audio music/sfx engine with five song styles written as data (our own code, `audio.js`). Any sound files are CC0 from <source>." If you use a CC-BY file, also put its credit line on the title screen.
