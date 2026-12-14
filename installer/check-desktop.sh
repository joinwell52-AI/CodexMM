#!/bin/bash
# Only for disposable hosted runners. No account, keys or chats.
set -euo pipefail
[[ "$GITHUB_ACTIONS" = true && "$RUNNER_ENVIRONMENT" = github-hosted ]]
base=https://persistent.oaistatic.com/codex-app-prod
if [[ $(uname) == Darwin ]]; then
  curl --retry 2 -fsSL "$base/Codex.dmg" -o "$RUNNER_TEMP/official.dmg"
  hdiutil attach "$RUNNER_TEMP/official.dmg" -readonly -nobrowse -mountpoint "$RUNNER_TEMP/official"
  for app in "$RUNNER_TEMP/official/"*.app; do
    test ! -e "/Applications/$(basename "$app")"
    ditto "$app" "/Applications/$(basename "$app")"
    ls "$app/Contents/MacOS"
  done
  hdiutil detach "$RUNNER_TEMP/official"
  cd /Applications/CodexMM.app/Contents/Resources
else
  curl --retry 2 -fsSL "$base/linux/deb/latest/chatgpt_amd64.deb" -o /tmp/chatgpt.deb
  sudo apt-get install -y /tmp/chatgpt.deb
  cd /opt/codexmm
fi
./runtime/node --input-type=module -e "import {unixDesktop} from './platform.mjs'; console.log('Detected:', await unixDesktop())"
