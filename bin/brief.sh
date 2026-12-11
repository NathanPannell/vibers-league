#!/usr/bin/env bash
# Pilot mode: deal a practice brief WITHOUT its twist. Usage: bin/brief.sh [n]   (no n = random, not dealt before)
# Remembers the pick in dryruns/.dealt; bin/twist.sh reveals that brief's twist at 30:00.
set -euo pipefail
cd "$(dirname "$0")/.."
f=dryruns/briefs.md; dealt=dryruns/.dealt; touch "$dealt"
total=$(grep -c '^## [0-9]' "$f")
n="${1:-}"
if [ -z "$n" ]; then
  left=$(for i in $(seq "$total"); do grep -qx "$i" "$dealt" || echo "$i"; done)
  [ -n "$left" ] || { echo "All $total briefs dealt. Clear dryruns/.dealt to reuse them."; exit 1; }
  n=$(echo "$left" | shuf -n1)
fi
echo "$n" >> "$dealt"; echo "$n" > dryruns/.current
awk -v n="$n" '/^## /{on = 0} /^## [0-9]+\./{on = ($2 == n".")} on && !/^\*\*Twist/ && !/^\*\*Why/' "$f"
echo; echo "Clock starts now: $(date +%H:%M:%S). Twist at $(date -d '+30 min' +%H:%M:%S): run bin/twist.sh"
