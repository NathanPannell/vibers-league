# VBL runbook: 60-minute game build

The minimal sequence for the day, from dry runs. Every command here was run for real in a dry run. Hackathon mode: commit straight to `main`, no PRs, no CI.

## Before the bell (allowed: tools only, no repo, no deployment)

- [ ] Tools current (checked 2026-12-09): Node 24.22.3, npm 12.2.3, Vercel CLI 68.9.0, gh 2.106.1, Git 2.56. Upgrade with `winget upgrade --id OpenJS.NodeJS.24` (and `GitHub.cli`, `Git.Git`), `npm i -g npm@latest vercel@latest`. The winget installers raise a Windows admin prompt, so do this well before the bell and watch for it.
- [ ] `vercel project web-analytics --help` works (CLI 50 lacked it). Vercel CLI 68 changed its output (JSON with `productionUrl`, `Aliased` without a colon): anything that parses it must be re-tested after an upgrade. `bin/ship.sh` handles both.
- [ ] `gh auth status` and `vercel whoami` both green.
- [ ] The game folder is `C:\repo\vibers-league-workspace\game` (empty, not created yet). `.claude/launch.json` in this kit already points its `game` server there.
- [ ] Tell the session at the start: "use the built-in browser for testing" (the global CLAUDE.md defaults to Chrome; see Browsers below).
- [ ] Have a game idea shortlist in your head (not in a file in a repo): one-button or arrow-key, 30–90 s rounds, rising difficulty, something that can absorb a twist (second player, theme, new mechanic).

## 00:00 to 01:00: live stub

**One command (25 s measured):** from the kit folder, `bin/new-game.sh vbl-<name>`. It copies `templates/game` (playable shell with the whole stranger checklist, `THEME` object, `players[]`, solo + same-screen 2-player, `AGENTS.md` for hackathon mode, `vercel.json`) into `../game`, then creates the GitHub repo and the Vercel project, turns on analytics, makes `og.png` and ships with a verified live URL. Then replace the `GAME` section with the real game.

The manual steps below are the fallback if the script fails.

From `C:\repo\vibers-league-workspace` (the repo/project name can differ from the folder name):

```bash
G=vbl-<name>; mkdir game && cd game && git init -q -b main
```

Write a stub `index.html` that already has `<title>`, the meta description and `<script defer src="/_vercel/insights/script.js"></script>`, and this `vercel.json`:

```json
{
  "git": { "deploymentEnabled": false },
  "headers": [
    { "source": "/(.*)", "headers": [ { "key": "Cache-Control", "value": "no-store, max-age=0" } ] }
  ]
}
```

Then:

```bash
git add -A && git commit -qm "Stub"
gh repo create NathanPannell/$G --private --source . --push   # ~6 s
vercel --prod --yes                                           # ~12 s first time: creates + links the project, connects the GitHub repo, aliases $G.vercel.app
vercel project web-analytics enable
```

`vercel --prod --yes` on a fresh folder does the whole setup: no `vercel link` or `vercel git connect` step. Check: `curl -s -o /dev/null -w "%{http_code}" https://$G.vercel.app` gives 200 (no deployment protection on the alias). The analytics script returns 404 until the first deploy *after* analytics was enabled; the next ship fixes it.

Why `vercel.json`:
- `no-store` stops browsers (yours, the judges') from ever showing a stale page on reload. Vercel's default is already `max-age=0, must-revalidate`, so this is belt and braces, and it also covers `og.png` and any other files.
- `git.deploymentEnabled: false` makes the CLI the only deployer. With the repo connected, every push otherwise starts a second, slower (~30 s) production build of the same code.

## Build loop: local first, ship in ~7 s

1. **Edit and test locally.** `preview_start` with name `game` (`.claude/launch.json` runs `python -m http.server 5173` on `../game`), then in the built-in browser: `navigate` to `http://localhost:5173/`, play, `resize_window` preset `mobile` for the phone check, `read_console_messages` onlyErrors. A full check round trip measured 3.4 s. The only expected console error locally is the 404 for `/_vercel/insights/script.js`.
2. **Ship** from the game folder:

```bash
../vibers-league/bin/ship.sh "what changed"
```

It syntax-checks every inline `<script>`, commits, runs `vercel --prod --yes`, waits until production serves byte-for-byte the local `index.html`, pushes to GitHub in the background, and prints `LIVE <url> in N ms` plus a `?v=<sha>` URL. Measured: 5.6–8.7 s from command to verified live (7 runs). No marker strings and no guessing whether the deploy has landed.

3. **Look at prod** only at checkpoints (every ~10 min, after the twist, at the freeze), on the `?v=<sha>` URL it printed.

Run `ship.sh` with `run_in_background` if you want to keep editing while it deploys. **No background agent for deploys:** spawning one costs more time and tokens than the 7 s deploy, and its report adds a handoff to read. A background shell command gives the same parallelism.

## Browsers

Measured on the same check (open prod, start a round, screenshot, console errors):
- **Built-in browser pane: 3.4 s cold**, tools already loaded, `resize_window` presets really emulate a phone (375×812 with touch), and it can drive the local `localhost:5173` server. It can't drive `file://` pages, so use the launch config.
- **Claude in Chrome: 5.5 s**, plus a ToolSearch round trip in a fresh session. `navigate` with `newTab` can't be batched, and `resize_window` does nothing on a maximised window (the iframe harness below is the workaround).

Use the built-in pane for the loop. Use Chrome once at the freeze if you want a check in a "normal" browser profile.

## Checks a stranger needs (build them into the first real version)

- Title screen with a one-line how-to; first-run hint during the first seconds of play.
- Keyboard (Space/Enter/arrows) **and** pointer (`pointerdown` on the canvas, `touch-action:none`).
- Canvas sized to `innerWidth/innerHeight` × DPR; unit `U = min(W/80, H/100)` so portrait phones aren't tiny.
- Score, best in `localStorage`, game over, restart on tap (ignore taps for ~0.35 s after death).
- WebAudio created on first input; mute button + `M` key, stored in `localStorage`.
- Pause when the tab is hidden; resume on tap.
- Buttons stop `pointerdown` propagation, and keydown blurs a focused button so Space doesn't press it.
- Title, description, OG and Twitter meta, inline SVG favicon.

## Share image (1 s)

```bash
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --hide-scrollbars \
  --screenshot="$(cygpath -m "$PWD")/og.png" --window-size=1200,630 --virtual-time-budget=1500 \
  "file:///$(cygpath -m "$PWD")/index.html"
```

Point `og:image` and `twitter:image` at the absolute `https://$G.vercel.app/og.png`, with `twitter:card` set to `summary_large_image`.

## Iframe harness (any browser): portrait and landscape in one screenshot

- Errors: `read_console_messages` with `onlyErrors`.
- Phone and landscape sizes without resizing the window: run this in the page, then screenshot:

```js
document.open(); document.write('<body style="margin:0;background:#333"><iframe src="/?v=9" style="width:390px;height:700px;border:0;margin:10px"></iframe><iframe src="/?v=9" style="width:700px;height:390px;border:0;margin:10px"></iframe></body>'); document.close();
```

## 30:00 twist

Dry run 01: base game done by ~06:30, twist (2-player) live 2 minutes after 30:00. Time is not the constraint; use the first half for depth, not idling. Structure state as a `players[]` array and keep theme strings and colours in one object at the top, so a 2-player or theming twist is a small change.

Read it twice, write the one-sentence requirement at the top of the file as a comment, then build the smallest version that clearly satisfies it, deploy, and only then polish. The twist must be visible on the title screen so a judge sees it without reading anything else.

## 55:00 freeze

At 55:00 stop features. Final `ship.sh`, then load the printed `?v=<sha>` prod URL, play one round, check the console and the phone size. At 60:00 nothing else gets pushed.

## After the episode

Nothing to do for dry runs except delete: `gh repo delete NathanPannell/$G --yes` and `vercel project rm $G` (both irreversible, so only for practice repos).
