# Pack 3: global leaderboard (built, tested 2026-12-09)

**What players see:** title shows "World best: NCP 26". Solo game over shows WORLD TOP 10 on the right (wide screens) or a one-line summary at the top (phones). A top-10 score opens a 3-letter initials box (remembered; Skip button). Offline or API down: the board simply doesn't appear.

**At the bell (15 s measured, never before):** from the game folder, after `new-game.sh`:

```bash
../vibers-league/bin/pack-leaderboard.sh
```

It creates a Neon project named after the Vercel project (region `aws-us-east-1`, next to Vercel's default function region), creates the `scores` table over Neon's HTTP SQL endpoint, stores `DATABASE_URL` as a sensitive production env var on Vercel, inserts the client pack and `api/scores.js`, ships, and checks `GET /api/scores` returns 200.

**How it works:** `api/scores.js` is a dependency-free Vercel function that calls `https://<neon-host>/sql` with `fetch` (no npm, no build step). Deploys with the function take 9–12 s instead of 6–7 s. Abuse limits: 3-character A–Z0–9 names, score ≤ `t × MAX_PER_SEC` (60; tune it per game in `api/scores.js`), 40 posts per IP per minute (429 "Too many scores from here"; phones on one carrier can share an IP).

**Test (as done):** `curl /api/scores` → `{"top":[]}`; POST a valid score → rank 1; an implausible one → 400; 50 parallel posts from one IP → 40 succeed, 10 get 429; in the browser, a top-10 run shows the box, Enter saves, the board highlights your row on desktop and shows "You're #1 in the world" on a phone.

**Needs:** `neonctl` signed in (`NEON_API_KEY` is set on this machine), Python, a linked Vercel project. Each run leaves a Neon project to delete afterwards.
