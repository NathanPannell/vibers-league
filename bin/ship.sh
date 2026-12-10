#!/usr/bin/env bash
# Ship the game in the current folder to Vercel production and wait until it is live.
# Usage (from the game folder): ../vibers-league/bin/ship.sh "message"
set -euo pipefail
msg="${1:-ship}"
t0=$(date +%s%3N)
track(){ node "$(dirname "$0")/track.mjs" log "$@" 2>/dev/null || true; }
node -e "const s=require('fs').readFileSync('index.html','utf8');for(const m of s.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(m[1]);" \
  || { echo "SYNTAX ERROR: not shipped"; exit 1; }
git add -A
git commit -qm "$msg" || true
t1=$(date +%s%3N)
out=$(vercel --prod --yes 2>&1) || { echo "$out" | tail -20; echo "DEPLOY FAILED"; exit 1; }
# CLI 68 prints JSON with productionUrl; older CLIs print "Aliased: https://..."
url=$( { echo "$out" | grep -oE '"productionUrl": *"https://[^"]+' | grep -oE 'https://[^"]+';          echo "$out" | grep -oE 'Aliased:? +https://[^ ]+' | grep -oE 'https://[^ ]+'; } | head -1 || true)
[ -n "$url" ] || { echo "DEPLOY FAILED (no alias line); run: vercel --prod --yes"; exit 1; }
t2=$(date +%s%3N); track deploy-vercel $((t2-t1)) "$msg"
want=$(sha1sum index.html | cut -c1-40)
for i in $(seq 1 60); do
  got=$(curl -s -H 'Cache-Control: no-cache' "$url/?ship=$RANDOM" | sha1sum | cut -c1-40)
  [ "$got" = "$want" ] && break
  sleep 0.5
done
[ "$got" = "$want" ] || { echo "TIMEOUT: $url does not serve the local index.html yet"; exit 1; }
track deploy-live $(( $(date +%s%3N) - t2 )) "$msg"
track ship $(( $(date +%s%3N) - t0 )) "$msg"
(git push -q >/dev/null 2>&1 &)
echo "LIVE $url in $(( $(date +%s%3N) - t0 )) ms (open $url/?v=$(git rev-parse --short HEAD))"
