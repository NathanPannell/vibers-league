# VBL runbook: 60-minute game build

The minimal sequence for the day, from dry runs. Every command here was run for real in a dry run. Hackathon mode: commit straight to `main`, no PRs, no CI.

## The organisers' prep guide (VBL 002, received 2026-12-09)

`VBL 002 Viber Prep Guide.pdf` is more specific than the website rules and changes the plan:

- **Prepared work is allowed:** "Code, art, characters or sound you made ahead are all allowed, as long as they fit the brief." Tell them what you brought before the clock starts (DISCLOSURE.md).
- **Repo and hosting are set up ahead:** "Bring your own new repo. Clone it to the computer you will build on", connect hosting to it, keep API keys in an env file. This contradicts the website's "nothing may exist before the bell" (section 8); the guide is newer and specific to this episode. Worth a one-line confirmation to ash@vibersleague.com that the Neon database may be created ahead too.
- **The seed-phrase commit proves the start:** when the clock starts, the viber view shows a seed phrase. Commit it and push right away: `bin/bell.sh "<phrase>"` (2.6 s measured).
- **The room plays on phones, on mobile data, up to 50 at once, via a QR code.** Rules must be obvious on a phone with no narration. Network load is "your single point of failure": the static page plus Vercel functions plus Neon HTTP handled 50 concurrent page loads, reads and writes, all under 0.6 s (dry run 02).
- **The audience votes on you as well as the game:** your personality, thought process and how you explain your ideas. Narrate what you are asking the agent and why (see "Talking points").
- **Remote:** you build from your own computer, in the VIBERS League app by 5:15 PM, clock at 6:00 PM (Vancouver), noise-cancelling headphones, stable wifi. Paste the live URL into the app before the buzzer.
- **Know how to roll back:** `bin/rollback.sh` (4 s measured).
- Finish prep by 2026-12-11; check every login the night before; check plan limits ("a rate limit at minute 40 ends your build").

## The organisers' app guide (VBL Viber App Guide, received 2026-12-12)

How the VIBERS League app works on the night. What it adds to the prep guide:

- **Headphones: wired, or laptop speakers. No Bluetooth** ("they can take over your mic halfway through the show"). This replaces "noise-cancelling headphones" above unless they are wired.
- **Desktop Chrome or Edge, up to date, in a separate browser profile** with no personal tabs or bookmarks. Everything on the shared screen is recorded and may be streamed: never open `.env`, tokens or dashboards with keys on screen.
- **Before opening the link (15+ min early, setup takes ~5 min):** Do Not Disturb on; quit Zoom, Teams, Slack huddles and any dictation/voice tool; laptop plugged in; wired connection if possible.
- **Setup flow:** name → lobby (read the recording release, "I agree. Set me up") → "Start camera and mic", Allow, talk until the bars move → record a **10–45 s intro** in the middle of the portrait frame (speak slowly, show personality; re-record if it says no sound) → close personal tabs, "Share my screen" (Entire screen if the page asks) → "I am ready" → wait for the host with the tab open and sharing.
- **Show order:** opening + intro videos → questions (mic opens only when the host opens it) → brief read aloud, thinking time, **one question each** → clock starts, seed phrase shows under "Seed phrase · Put it in your first commit" → `bin/bell.sh` → two host check-ins (mic opens) → halftime: clock stops, twist read, clock runs → buzzer: hands off, keep sharing → demo (audience tests from a QR code) → vote → ranking. If you win: "Look at your camera", 5-to-1 countdown, smile.
- **Live URL:** paste it in the side panel **and click Save**, before the buzzer. For VBL 002 that is `https://game.nathanpannell.com`. Paste it early (it can be updated) so a late scramble can't miss it.
- **Side panel during the build:** clock, brief (and the twist after halftime), live URL field, mic bar (moves even while closed), "Screen share: Live".
- **If something breaks:** mic stopped → "Restart my mic" (no reload); screen share dropped → "Share screen" again; reload/disconnect → open the same link, "Rejoin the room" (seat kept); "not connected" for over a minute → reload and rejoin; browser re-asks → Allow (camera icon in the address bar if blocked). Room closed → message the host.
- **At the end:** keep the tab open until the host ends the show, then "Close the room".

## Night before (2026-12-11)

- [ ] `bin/new-game.sh vbl-002` (or the name you want in the QR code). It creates the repo, the Vercel project, analytics and a live placeholder. Optional: `bin/pack-leaderboard.sh` from the game folder if the database ahead is confirmed OK.
- [ ] Logins green: `gh auth status`, `vercel whoami`, `neonctl me`, Claude Code plan and usage.
- [ ] Practice `bin/bell.sh`, `bin/ship.sh`, `bin/rollback.sh 1` then `bin/rollback.sh 0` on the real repo, then reset its `index.html` to the template.

## Before the bell

- [ ] Tools current (checked 2026-12-09): Node 24.22.3, npm 12.2.3, Vercel CLI 68.9.0, gh 2.106.1, Git 2.56. Upgrade with `winget upgrade --id OpenJS.NodeJS.24` (and `GitHub.cli`, `Git.Git`), `npm i -g npm@latest vercel@latest`. The winget installers raise a Windows admin prompt, so do this well before the bell and watch for it.
- [ ] `vercel project web-analytics --help` works (CLI 50 lacked it). Vercel CLI 68 changed its output (JSON with `productionUrl`, `Aliased` without a colon): anything that parses it must be re-tested after an upgrade. `bin/ship.sh` handles both.
- [ ] `gh auth status` and `vercel whoami` both green.
- [ ] The game folder is `C:\repo\vibers-league-workspace\game` (empty, not created yet). `.claude/launch.json` in this kit already points its `game` server there.
- [ ] Tell the session at the start: "use the built-in browser for testing" (the global CLAUDE.md defaults to Chrome; see Browsers below).
- [ ] Have a game idea shortlist in your head (not in a file in a repo): one-button or arrow-key, 30–90 s rounds, rising difficulty, something that can absorb a twist (second player, theme, new mechanic).

## 00:00: seed commit

From the game folder, as soon as the phrase shows: `../vibers-league/bin/bell.sh "<seed phrase>"`. It writes `SEED.txt` and a comment at the top of `index.html`, commits, pushes and checks GitHub has it. Then `ship.sh` when the first real change is in.

## 00:00 to 01:00: live stub (only if the repo was not set up the night before)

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

## Share card for WhatsApp, iMessage and X (50:00, about 10 s)

`new-game.sh` makes a placeholder `og.png` the night before, which is a picture of the template, not your game. Dry run 03 shipped like that, with a stale description containing a stray backslash. Once the game has its real look, run this from the game folder:

```bash
node ../vibers-league/bin/og.mjs "Game title" "One-sentence pitch a stranger understands" [--at play]
../vibers-league/bin/ship.sh "share card"
node ../vibers-league/bin/og.mjs --check        # what WhatsApp will fetch from prod
```

It screenshots the real game at 1200x630 (the title screen by default; `--at play` for an action shot) and encodes `og.jpg` at 300 KB or less, because WhatsApp shows no picture above that. It also rewrites the title, description, `og:*` and `twitter:*` tags with proper escaping, and gives the image URL a `?v=` so WhatsApp's cache can't keep an old card. `--check` fetches prod the way WhatsApp does and fails on a missing title or description, a template token, a stray backslash, a relative or non-https image, a wrong type or an image over 300 KB. A link already pasted into a chat before the fix keeps its old preview in that chat.

## Iframe harness (any browser): portrait and landscape in one screenshot

- Errors: `read_console_messages` with `onlyErrors`.
- Phone and landscape sizes without resizing the window: run this in the page, then screenshot:

```js
document.open(); document.write('<body style="margin:0;background:#333"><iframe src="/?v=9" style="width:390px;height:700px;border:0;margin:10px"></iframe><iframe src="/?v=9" style="width:700px;height:390px;border:0;margin:10px"></iframe></body>'); document.close();
```

## 30:00 twist

Dry run 01: base game done by ~06:30, twist (2-player) live 2 minutes after 30:00. Time is not the constraint; use the first half for depth, not idling. Structure state as a `players[]` array and keep theme strings and colours in one object at the top, so a 2-player or theming twist is a small change.

Read it twice, write the one-sentence requirement at the top of the file as a comment, then build the smallest version that clearly satisfies it, deploy, and only then polish. The twist must be visible on the title screen so a judge sees it without reading anything else.

## Rollback

`../vibers-league/bin/rollback.sh` puts the previous production deploy back live (4 s, no rebuild) and waits until the URL serves it; `rollback.sh 3` goes three back. After a rollback, new `vercel --prod` deploys don't take over the domain on their own: `rollback.sh 0` promotes the newest deploy again. Usually faster still: fix and `ship.sh` (7 s).

## The room: 50 phones on mobile data

- Solo, one-thumb, portrait first. Test at the `mobile` preset every ship. Canvas `text()` squeezes lines to 94% of the width, but keep the how-to lines short anyway.
- Room features beat 1v1: a shared leaderboard, or a mechanic where everyone's play changes everyone's game (dry run 02's room graveyard). The online 1v1 pack depends on WebRTC through phone carriers' NATs with no TURN server: expect failures on mobile data, so keep it as a bonus mode, not the core.
- Leaderboard rate limit is 40 posts per IP per minute because phones on one carrier can share an IP.
- Wipe test rows before the buzzer (scores, any room data) so the room starts clean.

## Talking points (the audience votes on you too)

Say out loud: the one-sentence game and why it fits the brief; what the kit already does and that it was disclosed; each prompt's intent before sending it; what you checked and how (phone preset, bot playtest, load test); the twist requirement in one sentence and the smallest version that satisfies it; what you would do next.

## 55:00 freeze

At 55:00 stop features. Final `ship.sh`, then:

- `node ../vibers-league/bin/smoke.mjs --url https://$G.vercel.app/` (fresh load plus a 6 s round, fails on any page error);
- play one round yourself at phone size and check the console;
- run `og.mjs --check`;
- confirm everything the user asked for is visible at 375x812;
- wipe test rows.

Then paste the URL into the VIBERS League app's side panel and click Save. At 60:00 nothing else gets pushed; hands off, keep the screen shared for demos.

## After the episode

Nothing to do for dry runs except delete: `gh repo delete NathanPannell/$G --yes` and `vercel project rm $G` (both irreversible, so only for practice repos).

## Two-chat mode: primary (gameplay) + orchestrator (art and audio)

This is the default from VBL 002. Two Claude Code chats work in this kit folder on the same game folder:

| Chat | Name it | Owns | Does |
|---|---|---|---|
| 1 | **VBL primary** | `index.html`, `CONTRACT.md`, `DIRECTION.md`, `og.jpg` | gameplay with you: rules, controls, bots, scoring, lobby, tuning, the twist, the share card |
| 2 | **VBL orchestrator** | `assets.js`, every asset file (`*.js` and `*.css` besides index), `work/` | runs looping `vbl-asset-loop` agents for models, animation, music, sfx, voice and UI; publishes and ships them safely |

They exchange one or two sentences, cross-session, only when something changes. You can talk to either one, for example art feedback straight to the orchestrator.

**Setup, once per machine:** both chats must run in the **same permission mode** (bypass), or messages between them are held for approval. The kit's `.claude/settings.json` hooks log both chats' prompts to `timeline.tsv`.

**Starting a build:**

1. **Open chat 1 in this folder and say:**
   > You're the VBL primary for <game folder, e.g. ../game or ../dryruns/vbl-dry-4>. Name this chat "VBL primary". Here's the brief: <brief>.

   It renames itself, deals with the clock and bell as usual, writes `DIRECTION.md` and the first `CONTRACT.md` rows within about 5 minutes, and builds gameplay with placeholders behind `asset()` calls.
2. **Open chat 2 in this folder and say:**
   > You're the VBL orchestrator for <same game folder>. Name this chat "VBL orchestrator".

   It loads the `vbl-orchestrator` skill, finds "VBL primary" with `ListAgents`, reads the direction and contract, spawns up to 5 looping asset agents, and keeps them on the schedule: v0 within 5 minutes, v1 by 15:00, timed improvement rounds, lock at 45:00, final ship at 50:00.
3. **At 30:00** the primary updates `DIRECTION.md` with the twist and sends the orchestrator one sentence. Gameplay and art both re-plan without blocking each other.

**Safety nets:**

- `ship.sh` takes a lock, so the two chats can't deploy at once; the second one waits.
- `ship.sh` syntax-checks every top-level `.js` file.
- `publish.sh` swaps a file atomically, smoke-tests the whole game headless, and rolls back on failure.
- The game reaches every asset through `asset()`, which falls back to the placeholder if a file is missing or throws.

## Pilot-mode dry run (you drive)

1. Open a new Claude Code session in this folder.
2. `bash bin/brief.sh`: deals an unseen practice brief (no twist) and prints the clock.
3. Paste the brief and say "dry run, I'm piloting". From then on, you make the calls.
4. At 30:00: `bash bin/twist.sh`, then paste it.
5. At 60:00: stop, and ask Claude to write `dryruns/NN.md`.

Reference for multiplayer, art and audio: `examples/flipside/` and `dryruns/02b-multiplayer.md`.
