# Asset contract (two-chat mode)

**Owner: the PRIMARY chat.** The orchestrator reads this file and builds to it. To change it, the orchestrator sends the primary one sentence; only the primary edits it.

Every asset is a plain script (no `import`/`export`) that defines one global. The game calls it only through `asset('NAME', 'fn', ...)`, so a missing or broken file falls back to the game's placeholder. Every call listed here must work from the first published version (v0), even if crudely. Later versions only get better and never change the API.

## Game facts the assets must respect

- **Camera:** e.g. `W3.cam.diorama({ size: 15, pitch: 0.92 })`, looking down at the board from the front. Characters are about 1.2 units long and must read at about 40 px tall on a 390x844 phone.
- **Look:** e.g. `W3.look('clay')`. Everything shares one material style. See DIRECTION.md.
- **Budget per character:** 1 draw call, ≤ 5k triangles. The whole scene: 60 fps on a mid phone (≤ 8 ms per frame in the headless bench).
- **Facing:** `rotation.y = -dir`, so the model faces +x when `dir = 0`. Feet at y = 0.

## Assets

| Global | File | Calls (all must exist from v0) | Notes |
|---|---|---|---|
| `HERO` | hero.js | `build(W3, k, { scale }) → Group` · `pose(g, { t, speed, air, vy, dead, dir })` | k = colour/variant index; `HERO.count`, `HERO.cols[k]` |
| `ENEMY` | enemy.js | `build(W3, k) → Group` · `pose(g, { t, speed, action, phase })` | actions: idle, walk, windup, strike, stunned |
| `MUSIC` | music.js | `init(ctx, dest, { muted })` · `start(seed)` · `stop()` · `intensity(0..1)` · `duck(on)` · `sfx.<name>(...)` | sfx names: pickup, hit, jump, land, warn, win, lose |
| `UI` | ui.js + ui.css | reads `window.__game` (state, result); needs `THEME.customUI = true` | title, lobby, game-over screens |

## Actions the game sends (add a row before you call one)

| Asset | Action | When | Params |
|---|---|---|---|
| ENEMY | windup | 0.6 s before a strike | `phase 0..1` |
