# Feature packs: things that set a build apart

Rule for VBL 002 (organisers' prep guide): prepared code is allowed and disclosed; repo and hosting are set up the night before. Whether a database may exist before the clock is unconfirmed, so the database packs still create theirs at the bell (6-15 s). Everything must survive 50 phones on mobile data.

Status: **idea** (not built), **built** (code here, tested in a dry run).

| # | Pack | Wow for judges / audience | Needs at the bell | Single file? | Risk | Status |
|---|---|---|---|---|---|---|
| 1 | **Online 1v1 by link** (WebRTC peer-to-peer, PeerJS public broker): "send this link to a friend", play live on two devices | High: real online play from a 60-min build | Nothing | Yes (CDN lib) | Strict NATs (~10%), third-party broker uptime | built: [01-online.md](01-online.md) |
| 2 | **Audience mode**: QR code on screen, the room joins on phones and everyone affects one shared game (votes, taps, spawn hazards for the player) | Very high: the audience votes for 10 of 30 points | Neon project + realtime table, or a relay | Page yes; plus 1–2 functions | Load from 50+ phones, wifi | idea |
| 3 | **Global leaderboard** (Neon Postgres via one Vercel function): top 10, your rank, initials entry | Medium-high, cheap, never breaks the game when offline | Neon project, `DATABASE_URL` env var | Page + 1 function | Spam scores (clamp, rate limit) | built: [03-leaderboard.md](03-leaderboard.md) |
| 4 | **Live leaderboard / spectate** (Neon Realtime live SQL): scores appear on every screen as people play | High on stage | Neon project on Postgres 18 in a supported region, realtime enabled, a sealing function | Page + 1 function | Beta service, unstable protocol | built as the ghosts pack: [02-ghosts.md](02-ghosts.md) (polling, not Neon Realtime) |
| 5 | **Daily seed + ghost replays**: same level for everyone today; race the best run's ghost | High craft, "would I use it" | Optional (ghost upload uses pack 3) | Yes | Low | built as the ghosts pack: [02-ghosts.md](02-ghosts.md) (polling, not Neon Realtime) |
| 6 | **Share card**: on game over, draw the score as a picture (canvas to PNG) and open the native share sheet | Medium, makes it feel finished | Nothing | Yes | Low | built into template: [06-07](06-07-share-and-juice.md) |
| 7 | **Juice kit**: hit-stop, screen shake, particles, squash and stretch, procedural music loop (WebAudio sequencer), haptics | High "craft you can see" | Nothing | Yes | Low | built into template: [06-07](06-07-share-and-juice.md) |
| 8 | **Twist adapters**: hooks that make common twists a 5-minute change: N-player local, theme swap via `THEME`, accessibility (colour-blind palette, one-switch), difficulty presets, timer modes, reverse controls | Saves the second half | Nothing | Yes | Low | partly in template |
| 9 | **AI in the game**: an LLM names your run, writes a level from a prompt, or narrates; via one function | Medium-high, risky on stage | API key in a Vercel env var (create after the bell) | Page + 1 function | Latency, cost, key leakage, disclosure | idea |
| 10 | **Installable + offline PWA**: manifest, icons, service worker, "add to home screen", works offline | Medium | Nothing | Nearly (2 small files) | Service-worker caching can serve stale builds; ship last | idea |

Built so far: **1, 3, 4+5 (ghosts), 6, 7**, plus the **materials** (art) and **audio** packs with their agents (`art/`, `audio/`, `.claude/agents/`). Best fit for the room: ghosts + leaderboard + materials + audio. Next candidate: **2** (audience mode).

Add a code pack to a game from its folder: `../vibers-league/bin/add-pack.sh online` (code in `code/`, inserted at the `// @@PACKS@@` marker). The database packs have bell scripts, `bin/pack-leaderboard.sh` and `bin/pack-ghosts.sh` (sharing one Neon project via `bin/neon-up.sh`), because it creates a database.

Each built pack gets a file here: `NN-name.md` with the bell steps, the code to paste, the test, and the failure modes seen in dry runs.
