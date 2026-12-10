#!/usr/bin/env bash
# PACK: ghosts. Replays of other players' runs, their death spots, live presence with name tags, and a
# projector view (?screen=1) with the live leaderboard. Neon database (shared) + tables + client + API, then ship.
# Usage (from the game folder): ../vibers-league/bin/pack-ghosts.sh   · The GAME section must define ghostPos() and toScreen().
set -euo pipefail
kit="$(cd "$(dirname "$0")/.." && pwd)"
"$kit/bin/neon-up.sh" "$kit/.claude/skills/vbl/packs/code/ghosts.sql"
"$kit/bin/add-pack.sh" ghosts | sed 's/^/  /'
"$kit/bin/ship.sh" "Ghosts pack" | sed 's/^/  /'
url=$(grep -oE 'https://[a-z0-9.-]+\.vercel\.app' index.html | head -1)
code=$(curl -s -o /dev/null -w "%{http_code}" "$url/api/ghosts?op=runs")
echo "  GET /api/ghosts → HTTP $code"
[ "$code" = 200 ] || { echo "CHECK: ghosts API not healthy; the game still works without it"; exit 1; }
echo "GHOSTS READY · projector view: $url/?screen=1"
