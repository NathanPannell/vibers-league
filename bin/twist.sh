#!/usr/bin/env bash
# Pilot mode: reveal the twist for the brief bin/brief.sh dealt (run at 30:00).
set -euo pipefail
cd "$(dirname "$0")/.."
n=$(cat dryruns/.current 2>/dev/null) || { echo "No brief dealt yet: run bin/brief.sh"; exit 1; }
awk -v n="$n" '/^## /{on = 0} /^## [0-9]+\./{on = ($2 == n".")} on && /^\*\*Twist/' dryruns/briefs.md
