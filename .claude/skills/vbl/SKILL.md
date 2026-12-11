---
name: vbl
description: Run a Vibers League 60-minute solo game build (episode or dry run) - rules that disqualify, the bell-to-60:00 timeline, the one-command bootstrap, the ~7 s ship loop, local testing in the built-in browser, the stranger checklist, the twist and freeze protocol, and the optional feature packs (online multiplayer, global leaderboard). Use when the user says "VBL", "Vibers League", "dry run", "the bell", "start the build", or starts a timed game build from the vibers-league kit. In two-chat mode this is the PRIMARY (gameplay) chat; the art/audio chat uses vbl-orchestrator.
---

# Vibers League build

Kit repo: `C:\repo\vibers-league-workspace\vibers-league` (this skill, `bin/`, `templates/`, `RUNBOOK.md`, `dryruns/`). The game is built in `C:\repo\vibers-league-workspace\game` (dry runs: `..\dryruns\<slug>`). The game folder has its own `AGENTS.md` (copied from the template): read it; it overrides the global workflow (hackathon mode).

## Rules (VBL 002 prep guide, which overrides the website where they differ)

- **Prepared code, art and sound are allowed** if they fit the brief; disclose them before the clock. The guide says to bring a new repo already cloned, with hosting connected and API keys in an env file. The website (section 8) says nothing may exist before the bell; follow the guide for VBL 002 and treat a pre-made database as "confirm with the organisers".
- **At the clock start, commit and push the seed phrase immediately:** `../vibers-league/bin/bell.sh "<phrase>"` from the game folder. That commit proves the build started on the clock.
- **The room plays on their phones over mobile data, up to 50 at once, from a QR code.** No narration reaches them: rules must be obvious on a phone. Network load is the single point of failure.
- The audience votes on the viber (personality, thinking, explanation) and the game: narrate intent and checks.
- Templates and libraries must be public before the date the vibers are named, and disclosed. Personal agent configuration (this skill, CLAUDE.md, saved prompts, MCP servers) is allowed, disclosed, handed over at the dress rehearsal, then frozen: what is used on the night must match.
- No collaborators. Disclose every AI tool, account and plan tier before the clock starts.
- At 60:00: no new prompt, no new push. It must work at a public URL for a stranger, with no login wall and no narration.

## Timeline

| Clock | Do |
|---|---|
| night before | `bin/new-game.sh <slug>` → repo, Vercel project, analytics, share image, verified live URL (25 s). |
| 00:00 | `bin/bell.sh "<seed phrase>"` from the game folder (3 s). `date`. Pick the game in one sentence that fits the brief. |
| 00:02–05 | Replace the `GAME` section and `THEME` with the real core mechanic. Test locally, ship. |
| 05–30 | Depth that survives any twist: a second mechanic, juice, difficulty curve tuned by playing, one feature pack if it fits the brief. Ship every ~10 min. |
| 30:00 | Twist card. Re-read it, write it as a comment at the top of `index.html`, build the smallest version that clearly satisfies it, put it on the title screen, ship. |
| 30–55 | Make the twist good, then polish. |
| 50:00 | Share card: `node ../vibers-league/bin/og.mjs "Title" "Pitch"`, ship, `og.mjs --check` (WhatsApp preview: real picture ≤ 300 KB, correct text). |
| 55:00 | Freeze. Final ship. Check prod: `bin/smoke.mjs --url <prod>`, then a full round yourself at phone size, console errors, everything the user asked for visible at 375x812. Wipe test rows. Paste the URL into the VIBERS League app. Broken? `bin/rollback.sh` (4 s). |
| 60:00 | Stop. |

## Commands

```bash
bin/new-game.sh vbl-<name>                    # from the kit folder; creates ../game
cd ../game && ../vibers-league/bin/bell.sh "seed phrase"   # at 00:00: seed commit, pushed and verified
../vibers-league/bin/ship.sh "msg"                        # every change: syntax check, commit, deploy, wait for live, background push
../vibers-league/bin/rollback.sh [n]                      # previous prod deploy back live; 0 = newest again
```

**Always test muted:** open games in the browser pane with `?mute=1` (the template starts silent with it, and in any automated browser). Every headless Chrome the kit starts uses `--mute-audio`. Local test server: `preview_start` with name `game` (kit `.claude/launch.json`, `python -m http.server 5173` on `../game`).

## Feature packs

Read `packs/README.md` before using one: what each needs at the bell, how long it takes, and what can fail. Never create a pack's backend before the bell.

- Built into the template: share card and juice (`hitstop`, `flash`, `squash`, `music`): [packs/06-07-share-and-juice.md](packs/06-07-share-and-juice.md).
- Online 1v1 by link: `../vibers-league/bin/add-pack.sh online` from the game folder, nothing to create: [packs/01-online.md](packs/01-online.md). The GAME section must use `rng()` for shared randomness and skip `p.remote` players.
- Global leaderboard: `../vibers-league/bin/pack-leaderboard.sh` from the game folder, creates the Neon database after the bell (15 s): [packs/03-leaderboard.md](packs/03-leaderboard.md).
- **Ghosts (the room pack):** `../vibers-league/bin/pack-ghosts.sh`: replays of others' runs on the same course, death markers, live players with name tags, a LIVE board, and a projector view at `?screen=1`. GAME must define `ghostPos(p)` and `toScreen(x, y)`: [packs/02-ghosts.md](packs/02-ghosts.md). Load-test with `node ../vibers-league/bin/ghost-load.mjs <url> 50 60`, then wipe rows with `bin/neon-sql.sh`.
- **Look and sound:** delegate to the `vbl-art-director` and `vbl-sound-designer` agents (kit `.claude/agents/`), which use the `materials` and `audio` packs: [packs/art/README.md](packs/art/README.md), [packs/audio/README.md](packs/audio/README.md). Brief them with a concrete material and mood, never "make it look nice".
- **3D, the impressive way:** call `W3.lit()` (sun, shadows, sky light), then build characters and props with the **clay3d kit**: sculpted from code like the Rats chef, in premium materials (clay, glazed ceramic, vinyl, velvet, candy) with springy `CLAY.act` animation. Add `CLAY.scatter` scenery, felt or clay ground, motes, camera intro/punch/speed and `slowmo`. No Blender or AI models on the night. Iterate in `packs/art/clay-lab.html`. Reference: `examples/jelly3d/`; docs: the 'Clay kit' section of [packs/art/README-3d.md](packs/art/README-3d.md).
- **3D:** the `vbl-3d-artist` agent and the `world3d` pack (three.js r186 from a CDN, clay/candy/ink looks, jelly/glass/clay materials, diorama or chase camera, ghosts wired): [packs/art/README-3d.md](packs/art/README-3d.md). 2D + materials is the safer default; 3D pays off for diorama hoppers, lane runners, toy and tabletop briefs.
- **Music:** `AUD.compose({ base: 'boss'|'lofiS'|'chase', seed, minutes })` makes a several-minute arranged song on demand (user's favourites: sampled lofi, boss, chase; never chip or toon).

## The user's taste and how to report (from the dry-run 01–04 post-mortem)

- **Simple beats rich.** One intuitive mechanic, like dry runs 01–02. Take the brief's verb, not its story; no story building.
- **Look:** right after the brief, propose 2D, 2.5D or 3D plus one striking art style or texture that fits it (pick from 2–3 options). Visually intriguing with a high ceiling. **Never pixel art.** Pick from the five looks in [packs/art/STYLES.md](packs/art/STYLES.md) (toy 3D, glossy candy 2D, alive materials, flat silhouette + atmosphere, illustrated cozy). Set `THEME.look` to the matching row (`candy`, `toy`, `material`, `dusk` or `cozy`); it picks the UI flavor, grade, palette and backdrop in one word (preview with `?look=`). Draw every object with `POLISH.shape` plus a contact shadow from the first version. The polish pass (light, grade, bloom, vignette, dust, parallax layers for `dusk`/`cozy`) is on by default, in 3D too.
- **After the twist, one cohesive loop.** The twist changes one word of the loop sentence, not the setting. At most one setting change after 30:00.
- **No clutter.** Score plus at most one line or meter on screen. Communicate events with a sound and a small effect at the moment they happen, not with trackers.
- **Every time you add something, name what it replaces, or push back.**
- **Report in single-sentence bullets,** only changes the user needs to know about. End every round with 2–4 proposed decisions ("cut X", "add Y", "streamline Z") the user can pick from.
- **UI:** pick a template UI kit flavor to match the art (`THEME.ui`): `arcade` (Supercell-style chunky outlined type, yellow Play button; the default), `clay` (puffy, extruded type), `glass` (frosted, Apple-Arcade-like) or `zen` (Alto's-style, nearly invisible). Preview with `?ui=zen`. Packs add card lines with `uiLine()`.

## Two-chat mode: you are the PRIMARY (the default from VBL 002)

The user runs two chats in this kit folder: you, **VBL primary** (gameplay), and **VBL orchestrator** (art, animation, models, music, sfx, voice, UI), which uses the `vbl-orchestrator` skill and its own looping agents. Full startup in `RUNBOOK.md`, "Two-chat mode".

- **Name this chat** "VBL primary" (`mcp__ccd_session_mgmt__set_session_title` with `session_id: "self"`, or ask the user). Find the other with `ListAgents` and message it by name with `SendMessage`. Keep messages to one or two sentences.
- **You own** `index.html`, `CONTRACT.md`, `DIRECTION.md` and `og.jpg`. **Never edit** `assets.js` or any asset file the orchestrator publishes, and never spawn art or audio agents yourself. Art feedback from the user goes to the orchestrator in one sentence, unless it is a gameplay change.
- **In the first ~5 minutes,** write `DIRECTION.md` (brief, core loop in one sentence, characters, look, sound) and the `CONTRACT.md` rows for every asset the game needs. Then tell the orchestrator "direction and contract ready".
- **Call every asset through `asset('NAME', 'fn', ...)`** with a placeholder fallback (a coloured box, a template beep), so gameplay never waits on art. Wire every contract action from the start, even ones not built yet.
- **When the orchestrator says** "X now supports Y", add the one call it gives you.
- **Your focus is the core loop.** One sentence, locked by ~15:00. The twist changes who does what in that sentence; it doesn't add a layer (dry run 03's loop got convoluted by stacking layers).
- **At 30:00,** update `DIRECTION.md` with the twist and send the orchestrator one sentence. At 50:00 you run the share card. The orchestrator ships its final art at 50:00 on its own.
- **Ship as usual.** `ship.sh` waits if the orchestrator is mid-ship.

## Dry runs in pilot mode

The user pilots: they deal the brief with `bin/brief.sh` (prints the brief only, starts the clock), paste it to you, and decide every step; you build what they ask. Never open `dryruns/briefs.md` or run `bin/twist.sh` yourself: the twist must be news to both of you. At 30:00 the user runs `bin/twist.sh` and pastes it. Reference game with every pack wired: `examples/flipside/`.

## After

Write `dryruns/NN.md` (timeline, kinks, ideas) for dry runs. Deleting practice repos and projects is irreversible: ask the user first.
