#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")"
if [ "$(uname)" = Darwin ]; then
  cd ../Resources
  export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"
  lang=$(defaults read -g AppleLocale 2>/dev/null || echo en)
  mac=1
else
  lang=${LANG:-en}
  mac=0
fi
run() { ./runtime/node ./codex-windows.mjs "$@"; }
case "${1:-}" in
  --init|--check) run "$@"; exit $? ;;
esac
cfg=$(run --init)
dir=$(dirname "$cfg")
case "$lang" in
  zh*) msg="在独立的 Codex 窗口使用 自定义服务、DeepSeek、千问、豆包、Cursor、Antigravity 或 LM Studio 本地模型。首次使用请配置 .env，保存后重新打开。"; edit="配置"; start="启动"; stop="取消"; failed="启动失败，请检查官方桌面版和模型配置。日志位于" ;;
  *) msg="Use custom APIs, DeepSeek, Qwen, Doubao, Cursor, Antigravity or local LM Studio models in a separate Codex window. Configure .env on first use, save it and reopen CodexMM."; edit="Configure"; start="Start"; stop="Cancel"; failed="Check the official desktop installation and provider settings. Log:" ;;
esac
if [ "$mac" = 1 ]; then
  choice=$(osascript -e "button returned of (display dialog \"$msg\" with title \"CodexMM v@APP_VERSION@\" buttons {\"$stop\",\"$edit\",\"$start\"} default button 3 cancel button 1)") || exit 0
else
  choice=$(zenity --question --title="CodexMM v@APP_VERSION@" --text="$msg" --ok-label="$start" --cancel-label="$stop" --extra-button="$edit") || [ "$choice" = "$edit" ] || exit 0
fi
if [ "$choice" = "$edit" ]; then
  if [ "$mac" = 1 ]; then exec open -e "$cfg"; else exec xdg-open "$cfg"; fi
fi
rc=0
run >"$dir/launcher.log" 2>&1 || rc=$?
if [ "$rc" = 42 ]; then
  if [ "$mac" = 1 ]; then exec open -e "$cfg"; else exec xdg-open "$cfg"; fi
elif [ "$rc" != 0 ]; then
  if [ "$rc" = 44 ]; then
    case "$lang" in
      zh*) failed="旧版 CodexMM 仍在后台运行。请保存工作，完全退出后再打开。日志位于" ;;
      *) failed="An older CodexMM instance is running. Save your work, quit it completely and reopen CodexMM. Log:" ;;
    esac
  fi
  if [ "$mac" = 1 ]; then
    osascript -e 'on run argv' -e 'display alert "CodexMM" message (item 1 of argv)' -e 'end run' "$failed $dir/launcher.log"
  else
    zenity --error --no-markup --title=CodexMM --text="$failed $dir/launcher.log"
  fi
fi
exit "$rc"
