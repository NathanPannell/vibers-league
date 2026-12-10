#!/usr/bin/env bash
# THE BELL (VBL 002 prep guide): "When the clock starts, your viber view shows a seed phrase. Make your first
# commit right away, with the seed phrase in it, and push it." Run from the game folder the moment the clock starts.
# Usage: ../vibers-league/bin/bell.sh "the seed phrase"
set -euo pipefail
phrase="${1:?usage: bell.sh \"seed phrase\"}"
t0=$(date +%s%3N)
started="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
printf 'VBL 002 seed phrase: %s\nClock started: %s\n' "$phrase" "$started" > SEED.txt
python - "$phrase" <<'PY'
import sys, re
p = 'index.html'; s = open(p, encoding='utf8').read()
line = f'<!-- VBL seed phrase: {sys.argv[1]} -->\n'
s = re.sub(r'<!-- VBL seed phrase: .*? -->\n', '', s)
s = s.replace('<!DOCTYPE html>\n', '<!DOCTYPE html>\n' + line, 1)
open(p, 'w', encoding='utf8').write(s)
PY
git add -A && git commit -qm "Clock start: seed phrase \"$phrase\"" && git push -q
sha=$(git rev-parse --short HEAD)
remote=$(git remote get-url origin | sed 's/\.git$//')
node "$(dirname "$0")/track.mjs" log bell $(( $(date +%s%3N) - t0 )) "$phrase" 2>/dev/null || true
echo "SEED COMMIT $sha pushed in $(( $(date +%s%3N) - t0 )) ms: $remote/commit/$sha"
git ls-remote origin HEAD | grep -q "$(git rev-parse HEAD)" && echo "verified on GitHub" || echo "CHECK: remote HEAD differs"
