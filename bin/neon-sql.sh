#!/usr/bin/env bash
# Run SQL against this game's Neon database (from the game folder). Usage: ../vibers-league/bin/neon-sql.sh "delete from runs; delete from live"
set -euo pipefail
[ -f .vercel/neon.json ] || { echo "STOP: no .vercel/neon.json (run a database pack first)"; exit 1; }
python - "$1" <<'PY'
import sys, json, urllib.request, urllib.parse
d = json.load(open('.vercel/neon.json')); db = d['db']; host = urllib.parse.urlparse(db).hostname
for q in [x.strip() for x in sys.argv[1].split(';') if x.strip()]:
    r = urllib.request.Request(f'https://{host}/sql', data=json.dumps({'query': q, 'params': []}).encode(), headers={'Content-Type': 'application/json', 'Neon-Connection-String': db})
    j = json.loads(urllib.request.urlopen(r, timeout=30).read())
    print(q[:60], '→', j.get('rowCount'), json.dumps(j.get('rows', [])[:5]))
PY
