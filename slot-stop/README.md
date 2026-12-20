# 15分やり過ごす（パチスロをやめるためのPWA）

データはすべて端末内（IndexedDB）に保存され、外部には送信しません。

## Macで動かす（かんたん）
`start-mac.command` をダブルクリック。初回は右クリック →「開く」。

## パソコンで動かす（手動）
```
cd slot-stop
python3 -m http.server 8000     # Windows は  py -m http.server 8000
```
ブラウザで http://localhost:8000 を開きます。止めるときはターミナルで Ctrl + C。

## テスト
- ブラウザで http://localhost:8000/tests/test.html を開く（全テスト）
- または `node tests/run-node.mjs`（計算のテストのみ）
