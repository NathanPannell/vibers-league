# Pack 1: online 1v1 by link (built, tested 2026-12-09)

**What players see:** an "Online · play a friend" button. Tapping it shows a 4-letter code and "Copy invite link" (opens the share sheet on phones). The friend opens `…/?join=CODE`, and both start the same level together. HUD shows "P1 (you)". After game over either player taps to rematch (the host deals a new seed). Clear messages for a dead link, a failed connection (12 s), an opponent leaving or going silent (6 s).

**At the bell:** nothing to create. From the game folder: `../vibers-league/bin/add-pack.sh online`, then ship.

**How it works:** PeerJS 1.5.4 from unpkg (public library, disclose it) and its free public broker, then a direct WebRTC data channel. Both sides run the same `rng()` seed; each simulates only its own player and streams its primitive fields ~20×/s. The other player has `p.remote = true`.

**Rules for the GAME section:**
- Use `rng()` (not `Math.random`) for anything both players must see the same: spawns, layouts, power-ups.
- Skip `p.remote` players in physics, collisions and scoring; they are driven by the network.
- Keep per-player state in primitive fields (numbers, booleans, strings): those are what get sent. Arrays and objects are not.
- Interactions between players (send garbage, steal a point): `NET.send('hit', {n: 2})` and `on('net', m => { if(m.type === 'hit') … })`.

**Test (as done):** host in the built-in browser, guest in Chrome on `?join=CODE`. Check both `__game.players` agree after the round, rematch from the guest side, `?join=ZZZZ` shows the dead-link message and cleans the URL.

**Failure modes:** on mobile data (how the VBL room plays) WebRTC through carrier NAT with no TURN server fails often, so use this as a bonus mode, not the core. Strict NAT or corporate wifi can block WebRTC with no TURN server (falls back to a message: "play 2 players on one screen"). The PeerJS broker is a free third-party service. A backgrounded tab stops sending, so the opponent is declared out after 6 s.
