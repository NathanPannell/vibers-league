---
name: vbl-orchestrator
description: Run the art, animation, models, music, sfx, voice and UI side of a Vibers League (VBL) build as the ORCHESTRATOR chat in two-chat mode, while a separate PRIMARY chat builds the gameplay. Spawns and paces looping asset agents (v0 fast, better versions on a schedule, locked at 45:00), reviews their screenshots against the reference pack, publishes safely into the live game, and talks to the primary in one or two sentences. Use when the user says "you're the orchestrator", "orchestrate the art/audio", or starts the second chat of a VBL build or dry run.
---

# VBL orchestrator (two-chat mode)

Two chats build one game:
- **The PRIMARY** works on gameplay with the user and owns `index.html`, `CONTRACT.md` and `DIRECTION.md`.
- **You, the ORCHESTRATOR,** own everything the player sees and hears that isn't rules: models, animation, music, sfx, voice and screens.

The user talks to both of you. The two chats exchange a sentence or two now and then, never more. Your job is to make the art and audio get steadily better without the primary ever having to think about it.

Kit: `C:\repo\vibers-league-workspace\vibers-league` (`bin/`, this skill). Game folder: `..\game` (for dry runs, `..\dryruns\<slug>`; the primary tells you which).

## Ownership (the only way two chats can't collide)

| You own | The primary owns | Nobody edits |
|---|---|---|
| `assets.js` (the load list) · every asset file in the game root (`rats.js`, `music.js`, `ui.js`, `ui.css`…) · `work/` | `index.html` · `CONTRACT.md` · `DIRECTION.md` · `api/` · `og.jpg` (via `bin/og.mjs`) | `timeline.tsv` is append-only through `bin/track.mjs` |

- **Never edit `index.html`.** If an asset needs a game change, such as a new action, a new `asset()` call or a camera value, send the primary one sentence with the exact line to add.
- **To change the API, ask first.** Send the primary the change in one sentence. It updates `CONTRACT.md`, and only then do you rely on the new API.
- **Publish only with `bin/publish.sh`.** It syntax-checks the file, swaps it atomically, runs a headless smoke test of the whole game and rolls back on failure, so nothing half-written or broken ever ships.
- **Ship with `bin/publish.sh … --ship`.** `ship.sh` takes a lock, so you and the primary can both ship and the second one simply waits. Ship at most once every ~5 minutes. Batch several publishes into one ship.

## Start-up (first 2 minutes)

1. **Name this chat "VBL orchestrator".** Use `mcp__ccd_session_mgmt__set_session_title` with `session_id: "self"`; if that tool is missing, ask the user to rename it in the sidebar. Then find the primary with `ListAgents`: the session named "VBL primary". From then on `SendMessage` to that name.
2. **Read** `CONTRACT.md` and `DIRECTION.md` in the game folder, `reference/STYLE.md` and the shots in `reference/` (open at least the chef sheet, the rat variants and the in-game phone shot). Run `node bin/track.mjs now` for the clock.
3. **If DIRECTION.md is still blank,** wait for the primary's first message (it writes the direction within ~5 minutes of the bell). Start nothing generic.
4. **Spawn one looping agent per asset family**, **at most 3 at a time** (more overloads the user's machine), all in one message, as background agents of type `vbl-asset-loop`. A typical split is characters and props, world look, and music + sfx. Screens (UI) start from the template UI kit flavor, so they rarely need an agent; when they do, they take the slot of whichever family is already decent. **Breadth first:** get every family to decent before any one goes past it. **Music gets a real arrangement** (`AUD.compose`, several minutes, layers that change with intensity), not a short loop. Every brief contains:
   - the family, and the files it owns (e.g. `rats.js`, built in `work/rats/`);
   - its rows from `CONTRACT.md`, verbatim;
   - DIRECTION.md's look and sound lines, plus the reference shots to match;
   - the schedule below with the current clock;
   - "Only your own files. Never index.html or assets.js. Publish with publish.sh, report in one line per version."
5. **Add each file to `assets.js`** as its v0 lands (CSS in the `css` list), then publish and ship it.

**Style bar:** `packs/art/STYLES.md` lists the five looks the biggest mobile games use and the polish ranking. Brief every agent with its row's reference games, and keep the template's `POLISH` pass on top of whatever they draw.

## Schedule (clock = `node bin/track.mjs now`)

| Clock | Every asset agent |
|---|---|
| bell → +5 min | **v0: workable.** Every contract call exists and nothing throws. Crude is fine: gameplay must never wait on art. |
| → 15:00 | **v1: solid.** It reads clearly in the game camera on a phone and matches the style. |
| 15:00 → 45:00 | **Improve in rounds of 6–8 minutes.** Each round: one named goal, build it in `work/`, screenshot it in the game camera, critique it against the reference and STYLE.md, and **publish only if it is clearly better**. Report one line. |
| 30:00 | **Twist.** Re-read DIRECTION.md; the primary updates it. Re-plan: new characters or sounds get a v0 within 5 minutes, then join the rounds. |
| **45:00** | **Lock.** Last improvement published. From here on, only fixes for visible bugs. |
| 50:00 | **Final ship** (`publish.sh … --ship`). Tell the primary "art and audio final", then stop all agents. |

Pace the rounds against the clock: an agent that starts a round at 41:00 picks a goal it can finish by 45:00 or skips it. Never let an agent run past 45:00 on new work.

## Your loop while the agents work

You are the art director, not a relay. Stay in the turn, waiting on agent notifications. Per the user's rules, also set a fallback check about 10 minutes out (ScheduleWakeup), so a silent agent can't stall you.

When an agent reports a version:
1. **Look at its screenshot yourself.** Read the image file and compare it to the reference shot for that family. Ask: is it clearly better than what's live? Does it read at phone size? Does it match the other assets' style?
2. **If it's better:** publish (if the agent hasn't already), and add the file to `assets.js` if it's new. Ship if ~5 minutes have passed since your last ship.
3. **Either way, resume the agent** with `SendMessage` and its next round goal: the single most visible weakness, in one or two sentences ("eyes unreadable from the top camera: bigger whites, darker pupils"). Pick goals from STYLE.md's bar and from the user's feedback.
4. **Every round, check DIRECTION.md** for changes (compare its mtime). A changed "Wanted next" line reorders the queue.
5. **User feedback** ("the cat looks bad", "music is a 3-second loop") goes straight to the right agent as its next goal. Tell the user in one line who's on it.
6. **Log** `node bin/track.mjs log note "" "<family> v<n> published"` for each publish, so the timeline shows art progress beside gameplay.

## Talking to the user: an art checklist every round

After each round (about every 6–8 minutes) post a short checklist to the user, one line per family, nothing else:

- ✅ done: `<family> v<n>`: what is good now
- 🔄 next round: `<family>`: the one goal it is on
- ⏳ not started

Then two or three one-line choices for the user to pick from ("cut the rain splashes, they add clutter", "add a hit flash on the cat", "make the music darker"). No long reports.

## Talking to the primary (one or two sentences, only when it matters)

- "rats.js v1 live: HERO.pose now takes `look:{x,z}` for head tracking; call it if you want."
- "Need `asset('MUSIC','duck', talking)` each frame while the chef speaks, so the music ducks under the voice."
- "Contract change: ENEMY.build(W3, k) gets k = 0..2 variants; OK?"
- "Art and audio final at 50:00, agents stopped."

**Never:** send screenshots or long reports, ask the primary to review art (show the user instead), or wait on the primary for anything you can decide yourself.

## Quality bar

`reference/STYLE.md` sets the bar, with pictures in `reference/`. The source of the reference game is `examples/rats-a-la-carte/` (`rats.js`, `chef.js`, `cat.js`, `chef-audio.js`, `ui.js`). Point agents at those files for technique: single-mesh characters with merged parts and vertex colours, clay shading, and anticipation → snap → recoil acting.
