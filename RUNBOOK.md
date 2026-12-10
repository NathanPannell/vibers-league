# VBL runbook: 60-minute game build

The minimal sequence for the day, from dry runs. Every command here was run for real in a dry run. Hackathon mode: commit straight to `main`, no PRs, no CI.

## Before the bell (allowed: tools only, no repo, no deployment)

- [ ] `npm i -g vercel@latest` and check `vercel project web-analytics enable --help` works. CLI 50.1.3 does **not** have it; `npx vercel@latest` costs ~35 s on the clock.
- [ ] `gh auth status` and `vercel whoami` both green.
- [ ] Chrome open with Claude in Chrome connected. Unmaximise the window so `resize_window` works, or use the iframe harness below.
- [ ] Workspace folder exists; nothing created inside it yet.
- [ ] Have a game idea shortlist in your head (not in a file in a repo): one-button or arrow-key, 30–90 s rounds, rising difficulty, something that can absorb a twist (second player, theme, new mechanic).

## 00:00 to 01:00: live stub

Set the name once:

```bash
G=vbl-<name>; mkdir -p "$G" && cd "$G" && git init -q -b main
```

Write a stub `index.html` that already has `<title>`, the meta description and `<script defer src="/_vercel/insights/script.js"></script>`. Then:

```bash
git add -A && git commit -qm "Stub"
gh repo create NathanPannell/$G --private --source . --push   # ~6 s
vercel --prod --yes                                           # ~12 s: creates project, links, CONNECTS the GitHub repo, aliases $G.vercel.app
vercel project web-analytics enable                           # needs a recent CLI
```

`vercel --prod --yes` on a fresh folder does the whole setup: no `vercel link` or `vercel git connect` step needed. Check: `curl -s -o /dev/null -w "%{http_code}" https://$G.vercel.app` gives 200 (no deployment protection on the alias).

The analytics script returns 404 until the first deploy *after* analytics was enabled. Any later push fixes it.

## Build loop (every change)

Once the repo is connected, **`git push` is the deploy** (production, ~10 s build, ~30 s end to end). Don't also run `vercel --prod`; it makes a duplicate deployment.

```bash
node -e "const s=require('fs').readFileSync('index.html','utf8');new Function(s.match(/<script>([\s\S]*?)<\/script>/)[1]);console.log('syntax ok')" \
  && git commit -qam "<what>" && git push -q
```

Before looking at it in Chrome, wait until the new build is live (otherwise you playtest the old one):

```bash
until curl -s "https://$G.vercel.app/?x=$RANDOM" | grep -q "<a string only the new build has>"; do sleep 3; done
```

Then load `https://$G.vercel.app/?v=<n>`. The query string is a cache buster: plain reloads served stale HTML. Even after curl sees the new build, Chrome can get the old one for a few seconds (edge lag), so check the title or marker on screen and reload once if it's stale.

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

## Verifying in Chrome

- Errors: `read_console_messages` with `onlyErrors`.
- Phone and landscape sizes without resizing the window: run this in the page, then screenshot:

```js
document.open(); document.write('<body style="margin:0;background:#333"><iframe src="/?v=9" style="width:390px;height:700px;border:0;margin:10px"></iframe><iframe src="/?v=9" style="width:700px;height:390px;border:0;margin:10px"></iframe></body>'); document.close();
```

## 30:00 twist

Dry run 01: base game done by ~06:30, twist (2-player) live 2 minutes after 30:00. Time is not the constraint; use the first half for depth, not idling. Structure state as a `players[]` array and keep theme strings and colours in one object at the top, so a 2-player or theming twist is a small change.

Read it twice, write the one-sentence requirement at the top of the file as a comment, then build the smallest version that clearly satisfies it, deploy, and only then polish. The twist must be visible on the title screen so a judge sees it without reading anything else.

## 55:00 freeze

At 55:00 stop features. Final push, wait for the marker, then load prod on a cache-busted URL, play one round, check the console and phone size. At 60:00 nothing else gets pushed.

## After the episode

Nothing to do for dry runs except delete: `gh repo delete NathanPannell/$G --yes` and `vercel project rm $G` (both irreversible, so only for practice repos).
