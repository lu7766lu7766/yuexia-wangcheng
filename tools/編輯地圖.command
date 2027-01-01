#!/bin/bash
# 雙擊就打開地圖編輯器（只在這台電腦上開，用完關掉這個視窗就好）
cd "$(dirname "$0")/.." || exit 1

# 找 Node.js：終端機雙擊開的視窗常常找不到，幾個常見位置都看一下
NODES=()
FOUND="$(command -v node 2>/dev/null)"
[ -n "$FOUND" ] && NODES+=("$FOUND")
for n in /opt/homebrew/bin/node /usr/local/bin/node "$HOME"/.volta/bin/node; do
  [ -x "$n" ] && NODES+=("$n")
done
# nvm 裝的版本，新的排前面
if [ -d "$HOME/.nvm/versions/node" ]; then
  while IFS= read -r v; do
    n="$HOME/.nvm/versions/node/$v/bin/node"
    [ -x "$n" ] && NODES+=("$n")
  done < <(ls "$HOME/.nvm/versions/node" | sort -t. -k1.2,1nr -k2,2nr -k3,3nr)
fi

# Apple 晶片一律用原生（arm64）跑，不然會慢很多
if [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = "1" ]; then
  for n in "${NODES[@]}"; do
    if arch -arm64 "$n" -v >/dev/null 2>&1; then
      exec arch -arm64 "$n" tools/map-edit/server.cjs --open "$@"
    fi
  done
fi
for n in "${NODES[@]}"; do
  if "$n" -v >/dev/null 2>&1; then
    exec "$n" tools/map-edit/server.cjs --open "$@"
  fi
done

echo
echo "這台電腦找不到 Node.js，編輯器打不開。"
echo "解決方法："
echo "  1. 打開網站 https://nodejs.org ，下載標示「LTS」的 macOS 安裝檔。"
echo "  2. 一路按「繼續」裝好。"
echo "  3. 回來再雙擊一次「編輯地圖.command」。"
echo
read -r -p "按 Enter 關掉這個視窗。" _
