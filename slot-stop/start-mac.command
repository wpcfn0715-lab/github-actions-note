#!/bin/bash
# ダブルクリックで「15分やり過ごす」を開くためのファイル（Mac用）
cd "$(dirname "$0")" || exit 1
PORT=8000
URL="http://localhost:$PORT"

# すでに起動していれば、ブラウザで開くだけ
if curl -s -o /dev/null "$URL"; then
  open "$URL"
  exit 0
fi

if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 が見つかりませんでした。"
  echo "表示される案内に沿って「コマンドライン・デベロッパ・ツール」を入れてから、もう一度開いてください。"
  read -r -p "Enterキーで閉じます"
  exit 1
fi

echo "アプリを起動しました： $URL"
echo "使い終わったら、このウィンドウを閉じてください。"
(sleep 1; open "$URL") &
# 127.0.0.1 = このMacの中からだけ見られる設定（ほかの端末からは見えない）
exec python3 -m http.server "$PORT" --bind 127.0.0.1
