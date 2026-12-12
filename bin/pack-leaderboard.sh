#!/usr/bin/env bash
# PACK 3: global leaderboard. Neon database (shared with other DB packs) + table + client + API, then ship.
# Usage (from the game folder): ../vibers-league/bin/pack-leaderboard.sh
# Needs: neonctl signed in (NEON_API_KEY or `neonctl auth`), python, a linked Vercel project (.vercel/).
set -euo pipefail
kit="$(cd "$(dirname "$0")/.." && pwd)"
"$kit/bin/neon-up.sh" "$kit/.claude/skills/vbl/packs/code/leaderboard.sql"
"$kit/bin/add-pack.sh" leaderboard | sed 's/^/  /'
"$kit/bin/ship.sh" "Global leaderboard" | sed 's/^/  /'
url=$(grep -oE 'https://[a-z0-9.-]+\.vercel\.app' index.html | head -1)
code=$(curl -s -o /dev/null -w "%{http_code}" "$url/api/scores")
echo "  GET /api/scores → HTTP $code"
[ "$code" = 200 ] || { echo "CHECK: leaderboard API not healthy; the game still works without it"; exit 1; }
echo "LEADERBOARD READY"
