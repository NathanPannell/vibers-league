# Multiplayer learnings (after dry run 2, 2026-12-09)

Flipside (https://vbl-dry-2.vercel.app, archived in `examples/flipside/`) became the testbed for ghosts v2. It ships with the ghosts, online, leaderboard, audio and materials (jelly) packs.

## What we learned
- **Jitter came from extrapolation.** v1 guessed velocity from when packets *arrived*, and arrival times on a phone network are irregular, so ghosts lurched. The fix is the standard one in games: time-stamp samples at the sender and play everyone back a little in the past, interpolating between real samples. Never draw "the latest packet".
- **Showing others in the past is fine for ghosts, misleading for a close race.** At a 0.7–1 s delay, a racer level with you looks a bit behind. The board uses true current scores, so the result is still right.
- **The clock is the best matchmaker** for a 50-phone room: fixed 10 s start slots, with no pairing, rooms or host. The first load-test race filled with all 20 queued bots.
- **Count "waiting" only for future races.** The first version counted people whose race had just started, so 1 Player auto-joined an empty race. Fixed on the server.
- **Load-test bots must behave like phones:** they need real-time sampling and a synced clock. Bots that stamped samples in the future made playback stall about 10% of frames and hid the real result.
- **Load:** 104 req/s from 50 bots was clean (live p95 179 ms). One run had a transient 10 s tail with fetch errors, so a rollback path and a solo-play fallback matter. The game plays offline with no ghosts.

## Not yet verified
- Smoothness measured frame by frame with real phones; the browser probe didn't get a race partner in time. Do it at the next dry run with two phones.
- iOS Safari, and a real phone on mobile data.

## For the day
`bin/pack-ghosts.sh` at the bell. The game defines `ghostPos` and `toScreen`, plus optional `drawGhost` and `drawBody`. Put `?screen=1` on the projector.
