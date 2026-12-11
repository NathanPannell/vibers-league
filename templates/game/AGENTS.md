# Game folder: Vibers League build (hackathon mode)

This folder is a 60-minute competition build. Speed and a working public URL beat process. These rules override the global workflow (implement / iterate / deliver skills, staging branch, PRs, reviewer, CI, site-metadata skill): none of that applies here.

## The build

- One file: `index.html` (canvas, inline CSS and JS, no build step, no npm). Plus `vercel.json`, `og.png`, this file.
- Commit straight to `main`. No branches, no PRs, no CI.
- Change only the `THEME` object and the `GAME` section unless a feature needs the shell. Keep the stranger checklist working: title screen with how-to, keyboard **and** touch, phone and desktop layout, score + best, game over + instant restart, sound + mute, pause on tab hide, share button, meta tags.
- Colours are 6-digit hex (alpha gets appended). The layout unit is `U`. Per-player state lives in `players[]`.
- Use `rng()` (seeded) instead of `Math.random()` for spawns and layouts, and skip players with `p.remote` in physics and scoring, so the online pack keeps working. Juice helpers: `hitstop`, `flash`, `squash`/`sqScale`, `shake`, `burst`, `floatText`, `music`.
- Feature packs (online 1v1, global leaderboard) and how to add them: the `vbl` skill, `packs/README.md` in the kit.

## Two-chat mode (the default from VBL 002)

Two chats share this folder: the **primary** (gameplay) and the **orchestrator** (art, animation, music, sfx, voice, UI). See the kit's `RUNBOOK.md`, "Two-chat mode".

- **Primary owns:** `index.html`, `CONTRACT.md`, `DIRECTION.md`, `og.jpg`.
- **Orchestrator owns:** `assets.js`, every other top-level `.js`/`.css` file, `work/`.

Never edit the other chat's files.

- **Gameplay calls art and audio only through** `asset('NAME', 'fn', ...)`, with a placeholder fallback. `hasAsset('NAME')` tells you whether a file is loaded.
- **The orchestrator publishes** with `bin/publish.sh` (atomic swap, headless smoke test, rollback).
- **Both chats ship** with `ship.sh`, which takes `.ship.lock`, so a second ship waits for the first.

## Loop (every change)

1. Test locally in the **built-in browser** (`mcp__Claude_Browser__*`; for this folder it replaces the global "use Chrome" rule, because it is faster and emulates phones): `preview_start` name `game`, then `navigate` to the same URL with `?mute=1` (always test muted: the user hears the browser pane), play it, `resize_window` preset `mobile`, `read_console_messages` onlyErrors. The only expected local console error is the 404 for `/_vercel/insights/script.js`.
2. Ship: `../vibers-league/bin/ship.sh "what changed"` (~7 s, waits until prod serves the exact local file). Run it in the background if you keep editing.
3. Look at prod only at checkpoints, on the `?v=<sha>` URL that ship.sh prints.

## Clock

- Ship something playable in the first 5 minutes, then ship at least every 10 minutes. The live URL must never be broken.
- 30:00: the twist card. Write the twist as a comment at the top of `index.html`, build the smallest version that clearly satisfies it, make it visible on the title screen, ship, then polish.
- 55:00: features freeze. Final ship, then check prod: fresh load, one round, phone size, console errors.
- 60:00: nothing new starts. No prompt, no push.

## Don'ts

- No login walls, no API keys in the page, no dependency that can't work for a stranger.
- No placeholder copy left in the shipped page (`__TITLE__`-style tokens, "Dodge the blocks" from the template if the game changed).
- Don't delete repos or Vercel projects.
