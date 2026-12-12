#!/usr/bin/env bash
# Shared by the database packs. From the game folder: ensure ONE Neon project for this game (reuse it if
# .vercel/neon.json exists), apply the given SQL files, and set DATABASE_URL on Vercel production.
# Usage: ../vibers-league/bin/neon-up.sh file.sql [more.sql]
set -euo pipefail
t0=$(date +%s%3N); lap(){ echo "  [$(( ($(date +%s%3N) - t0) / 1000 ))s] $*"; }
[ -f .vercel/project.json ] || { echo "STOP: run from the game folder (no .vercel/project.json)"; exit 1; }
if [ -f .vercel/neon.json ]; then
  db=$(python -c "import json;print(json.load(open('.vercel/neon.json'))['db'])"); pid=$(python -c "import json;print(json.load(open('.vercel/neon.json'))['pid'])")
  lap "reusing Neon project $pid"
else
  name=$(python -c "import json;print(json.load(open('.vercel/project.json'))['projectName'])")
  region="${NEON_REGION:-aws-us-east-1}"     # next to Vercel's default function region (iad1)
  json=$(neonctl projects create --name "$name" --region-id "$region" --output json 2>&1) || { echo "$json" | tail -5; echo "STOP: neon project create failed"; exit 1; }
  db=$(echo "$json" | python -c "import json,sys;print(json.load(sys.stdin)['connection_uris'][0]['connection_uri'])")
  pid=$(echo "$json" | python -c "import json,sys;print(json.load(sys.stdin)['project']['id'])")
  python -c "import json,sys;json.dump({'db':sys.argv[1],'pid':sys.argv[2]},open('.vercel/neon.json','w'))" "$db" "$pid"   # .vercel is gitignored
  lap "Neon project $name ($pid, $region)"
  printf '%s' "$db" | vercel env add DATABASE_URL production --sensitive --force >/dev/null 2>&1 && lap "Vercel env DATABASE_URL (production)"
fi
for f in "$@"; do
python - "$db" "$f" <<'PY' || { echo "STOP: SQL failed in $f"; exit 1; }
import sys, json, urllib.request, urllib.parse
db, path = sys.argv[1], sys.argv[2]
host = urllib.parse.urlparse(db).hostname
for stmt in [q.strip() for q in open(path, encoding='utf8').read().split(';') if q.strip()]:
    req = urllib.request.Request(f'https://{host}/sql', data=json.dumps({'query': stmt, 'params': []}).encode(),
        headers={'Content-Type': 'application/json', 'Neon-Connection-String': db})
    urllib.request.urlopen(req, timeout=30).read()
PY
lap "applied $(basename "$f")"
done
