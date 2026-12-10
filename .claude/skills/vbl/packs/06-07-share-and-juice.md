# Packs 6 and 7: share card and juice (built into the template, tested 2026-12-09)

Both are part of `templates/game/index.html`, so every game has them from minute one.

**Share card (6):** the game-over "Share score" button draws a 1080×1080 PNG (game name, result line, a snapshot of the canvas at the moment of death, the site host) and opens the native share sheet with the file. Without file sharing it shares text + URL; without any share API it downloads the PNG and copies the text ("Image saved · link copied"). Change the wording in `resultLine()` / `shareText()`.

**Juice (7):** helpers available to the GAME section:
- `hitstop(0.1)`: freeze the game for a moment on impact (already on every death).
- `flash('#fff', 0.4)`: full-screen flash that fades (red on death).
- `squash(p, 0.35)` and `ctx.scale(...sqScale(p))`: squash and stretch on jumps or landings; decay `p.sq` in update.
- `shake = 10`, `burst(x, y, col, n)`, `floatText('+5', x, y, col)`, `sfx.*`, `buzz([ms])` (only after the first tap).
- `music`: procedural bass/arp/hat loop that speeds up each level, starts on play, stops on game over, respects mute. Turn it off with `THEME.music = false`.
