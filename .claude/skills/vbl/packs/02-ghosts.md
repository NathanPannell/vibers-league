# Pack: ghosts v2 (built, load-tested 2026-12-09)

**v2 adds:** smooth playback of other players, a lobby count on the title screen, and race matchmaking. Worked example: `examples/flipside/` (live at https://vbl-dry-2.vercel.app). Learnings: `dryruns/02b-multiplayer.md`.

- **Modes:** `1 Player · vs ghosts` starts at once, or joins a race if someone is already queued. `Race · live` waits for the next start. Races start every 10 s for whoever is queued; the clock is the matchmaker, so no pairing logic. Racers see each other live, get the same course and ghosts, and get "2nd of 4 in this race" at the end.
- **Smooth movement:** senders stamp 12 Hz samples with a shared server clock (synced from the fastest round trip) and post them in batches every 400 ms. Receivers buffer them and draw each player about 0.7–1.1 s in the past (the delay adapts to the network), with a Catmull-Rom curve between real samples. Replays are recorded at 12 Hz (`path[0] = -12`) and use the same curve; old 6 Hz paths still play.
- **API ops:** `lobby` (playing/waiting, edge-cached 1 s), `queue` (slot + racers), `live` with `room`, `st` and `trail`. Migration for an old DB: the `alter table` lines at the end of `ghosts.sql`.


**What players see:** everyone plays the same course today (solo runs share a room seed). While you play, see-through **replays** of recent and best runs move alongside you; **death markers** (X with initials) show where those runs ended; other people **playing right now** glide past with name tags (yellow); a **LIVE** board top right ranks you against them in real time. Game over: "#N in the room today". Title: "You are ZOL · 12 playing now".

**Projector:** open `…/?screen=1` on the big screen: PLAYING NOW (live scores) and TOP TODAY, refreshed every 1-5 s, plus the URL. No input.

**At the bell (6 s if the Neon project exists, 15 s if not):** from the game folder `../vibers-league/bin/pack-ghosts.sh`. Shares one Neon project per game with the leaderboard pack (`bin/neon-up.sh`, details in `.vercel/neon.json`).

**The GAME section must define:**
- `ghostPos(p)` → `[x, y, s]`: the player's WORLD position (a runner: distance along the course; a top-down or fixed-camera game: screen units / U) and a small int state.
- `toScreen(x, y)` → `[sx, sy]` or `null` when off-screen (a runner: `[playerX + (x - dist)*U, CY + y*U]`).
- Optional `drawGhost(g, sx, sy, alpha)` / `drawBody(b, sx, sy)` to draw them in the game's own art.
- Use `rng()` for the whole world so the room seed gives everyone the same course. `Math.random` only for cosmetics.

**How it works:** one dependency-free function `api/ghosts.js` on Neon HTTP SQL. Each phone posts `{id, name, x, y, s, score}` every 0.5 s and gets back everyone else seen in the last 5 s in the same query (upsert + select on an UNLOGGED table). Runs are recorded at 6 Hz as a flat int array (~5 KB a minute) and posted once at game over; the replay list (top 4 today + 8 most recent) is edge-cached for 3 s so 50 phones share one DB read. (v1 extrapolated from arrival times, which jittered; v2 interpolates, see above.) Offline or API down: the game plays normally with no ghosts.

**Load test (2026-12-09, `node ghost-load.mjs <url> 50 60` from the scratchpad recipe below):** 50 simulated players for 63 s = 5,998 requests (96/s), all 200. Live update p50 111 ms, p95 210 ms. Run post p50 114 ms. Replay list p95 2.3 s before edge caching; cache now HITs.

**Budget:** 50 players × 2 req/s ≈ 360k function calls an hour. Check the Vercel plan's monthly invocation allowance before the night. Lower `LIVE_MS` only if the plan allows it.

**Failure modes:** a player who backgrounds the tab vanishes from live after 5 s (fine). Scores are client-reported (plausibility check only). Name tags skip when ghosts stack.

**Load test v2 (2026-12-09, `node bin/ghost-load.mjs <url> 50 45 20`):** 50 players (20 racing), 5,022 requests at 104/s, all 200. Live p50 112 ms, p95 179 ms; queue p95 142 ms. Races formed of 20, 3, 6 and 4. One earlier 90 s run had a 10 s p95 and 805 client-side fetch errors; the same test straight after was clean, so treat it as a transient blip, but rehearse on mobile data.

**Load-test script:** the kit keeps it at `bin/ghost-load.mjs`: `node ../vibers-league/bin/ghost-load.mjs https://<game>.vercel.app 50 60`, then wipe test rows: `../vibers-league/bin/neon-sql.sh "delete from runs; delete from live"`.
