#!/usr/bin/env bash
# Insert a feature pack into the game in the current folder (run from ../game).
# Usage: ../vibers-league/bin/add-pack.sh online|leaderboard|ghosts|materials|audio
set -euo pipefail
pack="${1:?usage: add-pack.sh online|leaderboard|ghosts|materials|audio}"
kit="$(cd "$(dirname "$0")/.." && pwd)"
src="$kit/.claude/skills/vbl/packs/code/$pack.js"
[ -f "$src" ] || { echo "STOP: no pack $pack"; exit 1; }
grep -q "// @@PACKS@@" index.html || { echo "STOP: index.html has no // @@PACKS@@ marker"; exit 1; }
grep -q "PACK.*$pack" index.html && { echo "pack $pack already in index.html"; exit 0; }
python - "$src" <<'PY'
import sys
src = open(sys.argv[1], encoding='utf8').read().rstrip() + '\n'
p = 'index.html'; s = open(p, encoding='utf8').read()
s = s.replace('// @@PACKS@@\n', '// @@PACKS@@\n' + src, 1)
open(p, 'w', encoding='utf8').write(s)
PY
if [ -d "$kit/.claude/skills/vbl/packs/code/$pack.files" ]; then cp -r "$kit/.claude/skills/vbl/packs/code/$pack.files/." .; fi
node -e "const s=require('fs').readFileSync('index.html','utf8');for(const m of s.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(m[1]);console.log('pack $pack added, syntax ok')"
