#!/usr/bin/env bash
# Publish one asset file into the game safely (orchestrator side of two-chat mode).
# Usage (from the game folder): ../vibers-league/bin/publish.sh <candidate> <target> "note" [--ship]
#   candidate: the new version, e.g. work/rats/rats.js        target: the served file, e.g. rats.js
# 1. syntax check  2. keep the previous version in work/.prev/  3. atomic swap (tmp + mv)
# 4. headless smoke test of the whole game (bin/smoke.mjs)  5. on failure put the previous version back
# 6. log "publish" to timeline.tsv  7. --ship: ship.sh "asset: note" (waits for the ship lock)
set -uo pipefail
kit="$(cd "$(dirname "$0")" && pwd)"
cand="${1:?candidate file}"; target="${2:?target file}"; note="${3:-$target}"; ship="${4:-}"
[ -f "$cand" ] || { echo "STOP: no $cand"; exit 1; }
case "$target" in index.html|*/index.html) echo "STOP: index.html belongs to the primary chat"; exit 1;; esac
case "$target" in *.js) node -e "new Function(require('fs').readFileSync(process.argv[1],'utf8'))" "$cand" 2>/tmp/pub.err \
  || { echo "SYNTAX ERROR in $cand (plain script, no import/export):"; head -5 /tmp/pub.err; exit 1; };; esac
mkdir -p work/.prev "$(dirname "$target")"
had=; [ -f "$target" ] && { cp "$target" "work/.prev/$(basename "$target")"; had=1; }
cp "$cand" "$target.tmp" && mv -f "$target.tmp" "$target"
out=$(node "$kit/smoke.mjs" . --secs 5 2>&1); code=$?
if [ $code -ne 0 ]; then
  if [ -n "$had" ]; then cp "work/.prev/$(basename "$target")" "$target.tmp" && mv -f "$target.tmp" "$target"; else rm -f "$target"; fi
  echo "ROLLED BACK $target: the smoke test failed with your file in place."
  echo "$out" | tail -8
  echo "(If the errors are not from your file, index.html may be mid-edit by the primary: retry in a minute.)"
  exit 1
fi
node "$kit/track.mjs" log publish "" "$target: $note" 2>/dev/null || true
echo "PUBLISHED $target ($note) · smoke OK"
[ "$ship" = "--ship" ] && exec bash "$kit/ship.sh" "asset: $note"
exit 0
