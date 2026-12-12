#!/usr/bin/env bash
# Put the previous production deploy back live (instant, no rebuild). Run from the game folder.
# Usage: ../vibers-league/bin/rollback.sh        → previous deploy
#        ../vibers-league/bin/rollback.sh 3      → three deploys back
# Undo: ../vibers-league/bin/rollback.sh 0 promotes the newest deploy again (or just ship.sh a fix).
set -uo pipefail
n="${1:-1}"
mapfile -t deps < <(vercel ls --environment production 2>&1 | grep -oE 'https://[a-z0-9]+(-[a-z0-9]+)+-projects\.vercel\.app')
[ "${#deps[@]}" -gt "$n" ] || { echo "STOP: only ${#deps[@]} production deploys listed"; exit 1; }
target="${deps[$n]}"
url=$(grep -oE 'https://[a-z0-9.-]+\.vercel\.app' index.html | head -1)
live(){ curl -s -H 'Cache-Control: no-cache' "$url/?r=$RANDOM" | sha1sum | cut -c1-12; }
h0=$(live); t0=$(date +%s%3N)
if [ "$n" = 0 ]; then vercel promote "$target" --yes >/dev/null 2>&1; else vercel rollback "$target" --yes >/dev/null 2>&1; fi || { echo "STOP: rollback to $target failed"; exit 1; }
for i in $(seq 40); do [ "$(live)" != "$h0" ] && break; sleep 0.5; done
node "$(dirname "$0")/track.mjs" log rollback $(( $(date +%s%3N) - t0 )) "$target" 2>/dev/null || true
echo "LIVE again: $target in $(( $(date +%s%3N) - t0 )) ms. Note: later ship.sh deploys do not auto-promote after a rollback; run rollback.sh 0 or vercel promote <url>."
