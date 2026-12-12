#!/usr/bin/env bash
# Bootstrap a brand-new game repo + Vercel project from the kit template, on camera, after the bell.
# Usage: bin/new-game.sh <slug> [folder]     e.g. bin/new-game.sh vbl-orbit ../game
# Creates: folder with template files, private GitHub repo NathanPannell/<slug>, Vercel project <slug>,
# Web Analytics on, share image, verified live URL. Prints the URL and the elapsed time.
set -euo pipefail
slug="${1:?usage: new-game.sh <slug> [folder]}"
kit="$(cd "$(dirname "$0")/.." && pwd)"
dir="${2:-$kit/../game}"
t0=$(date +%s%3N); lap(){ echo "  [$(( ($(date +%s%3N) - t0) / 1000 ))s] $*"; }
[ -e "$dir" ] && { echo "STOP: $dir already exists"; exit 1; }
mkdir -p "$dir" && cp -r "$kit/templates/game/." "$dir/" && cd "$dir"
title=$(echo "$slug" | sed -E 's/^vbl-//; s/-/ /g; s/\b(.)/\u\1/g')
sed -i "s|__TITLE__|$title|g; s|__SLUG__|$slug.|g; s|__DESC__|$title: a quick arcade game for phone and desktop. Solo or 2 players on one screen.|g; s|__VERB__|move|g; s|__GOAL__|Dodge the blocks. Survive as long as you can.|g; s|__URL__|https://$slug.vercel.app|g" index.html
git init -q -b main && git add -A && git commit -qm "Start $title from kit template"
lap "repo initialised"
gh repo create "NathanPannell/$slug" --private --source . --push >/dev/null 2>&1 || { echo "STOP: gh repo create failed (name taken?)"; exit 1; }
lap "GitHub repo NathanPannell/$slug"
out=$(vercel --prod --yes 2>&1) || { echo "$out" | tail -15; echo "STOP: first vercel deploy failed"; exit 1; }
url=$( { echo "$out" | grep -oE '"productionUrl": *"https://[^"]+' | grep -oE 'https://[^"]+'; echo "$out" | grep -oE 'Aliased:? +https://[^ ]+' | grep -oE 'https://[^ ]+'; } | head -1 || true)
[ -n "$url" ] || { echo "$out" | tail -15; echo "STOP: no production URL in vercel output"; exit 1; }
lap "Vercel project, first deploy: $url"
if [ "$url" != "https://$slug.vercel.app" ]; then sed -i "s|https://$slug.vercel.app|$url|g" index.html; fi
vercel project web-analytics enable >/dev/null 2>&1 && lap "Web Analytics on" || lap "WARN: web-analytics enable failed; turn it on in the dashboard"
chrome="/c/Program Files/Google/Chrome/Application/chrome.exe"
if [ -x "$chrome" ]; then
  "$chrome" --headless=new --mute-audio --disable-gpu --hide-scrollbars --screenshot="$(cygpath -m "$PWD")/og.png" --window-size=1200,630 \
    --virtual-time-budget=1500 "file:///$(cygpath -m "$PWD")/index.html" >/dev/null 2>&1 && lap "og.png" || lap "WARN: og.png not made"
fi
"$kit/bin/ship.sh" "Analytics + share image" | sed 's/^/  /'
code=$(curl -s -o /dev/null -w "%{http_code}" "$url/_vercel/insights/script.js")
lap "analytics script HTTP $code"
echo "READY $url  (folder $dir, $(( ($(date +%s%3N) - t0) / 1000 ))s)"
