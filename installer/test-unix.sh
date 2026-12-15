#!/bin/bash
set -euo pipefail
export HOME="$(cd "$(mktemp -d)" && pwd -P)/Test User"
mkdir "$HOME"
cfg=$("$1" --init)
test -f "$cfg"
test ! -e "$HOME/.codex"
echo '# keep' >> "$cfg"
"$1" --init
grep -q '# keep' "$cfg"
"$1" --check 0,1 < /dev/null | grep 'CHECK 0 0 settings'
if [[ $(uname) == Darwin ]]; then app="$(dirname "$1")/../Resources"; else app="$(dirname "$1")"; fi
"$app/runtime/node" --check "$app/desktop-live.mjs"
"$app/runtime/node" --check "$app/desktop-settings.mjs"
"$app/runtime/node" --input-type=module -e 'const m=await import(process.argv[1]); if(typeof m.handoffStore!=="function") process.exit(1)' "$app/handoff.mjs"
test ! -e "$app/.env"
test ! -e "$HOME/.codex"
echo "Installed launcher passed initialization and isolation checks"
