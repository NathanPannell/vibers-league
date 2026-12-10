#!/usr/bin/env bash
# PACK 3 bell script: create the Neon database for the global leaderboard (AFTER the bell), wire it to Vercel, ship.
# Usage (from the game folder): ../vibers-league/bin/pack-leaderboard.sh
# Region aws-us-east-1 sits next to Vercel functions (iad1 by default).
# Needs: neonctl signed in (NEON_API_KEY or `neonctl auth`), python, a linked Vercel project (.vercel/).
set -euo pipefail
kit="$(cd "$(dirname "$0")/.." && pwd)"
t0=$(date +%s%3N); lap(){ echo "  [$(( ($(date +%s%3N) - t0) / 1000 ))s] $*"; }
[ -f .vercel/project.json ] || { echo "STOP: run from the game folder (no .vercel/project.json)"; exit 1; }
name=$(python -c "import json;print(json.load(open('.vercel/project.json'))['projectName'])")
region="${NEON_REGION:-aws-us-east-1}"
json=$(neonctl projects create --name "$name" --region-id "$region" --output json 2>&1) || { echo "$json" | tail -5; echo "STOP: neon project create failed"; exit 1; }
db=$(echo "$json" | python -c "import json,sys;d=json.load(sys.stdin);print(d['connection_uris'][0]['connection_uri'])")
pid=$(echo "$json" | python -c "import json,sys;print(json.load(sys.stdin)['project']['id'])")
lap "Neon project $name ($pid, $region)"
python - "$db" "$kit/.claude/skills/vbl/packs/code/leaderboard.sql" <<'PY' || { echo "STOP: could not create the table"; exit 1; }
import sys, json, urllib.request, urllib.parse
db, path = sys.argv[1], sys.argv[2]
host = urllib.parse.urlparse(db).hostname
for stmt in [q.strip() for q in open(path, encoding='utf8').read().split(';') if q.strip()]:
    req = urllib.request.Request(f'https://{host}/sql', data=json.dumps({'query': stmt, 'params': []}).encode(),
        headers={'Content-Type': 'application/json', 'Neon-Connection-String': db})
    urllib.request.urlopen(req, timeout=30).read()
PY
lap "table scores (via Neon HTTP SQL)"
printf '%s' "$db" | vercel env add DATABASE_URL production --sensitive --force >/dev/null 2>&1 && lap "Vercel env DATABASE_URL (production)"
"$kit/bin/add-pack.sh" leaderboard | sed 's/^/  /'
"$kit/bin/ship.sh" "Global leaderboard" | sed 's/^/  /'
url=$(grep -oE 'https://[a-z0-9.-]+\.vercel\.app' index.html | head -1)
code=$(curl -s -o /tmp/lb.json -w "%{http_code}" "$url/api/scores")
lap "GET /api/scores → HTTP $code $(head -c 120 /tmp/lb.json)"
[ "$code" = 200 ] || { echo "CHECK: leaderboard API not healthy; the game still works without it"; exit 1; }
echo "LEADERBOARD READY (Neon project $pid; delete it with the practice repos)"
