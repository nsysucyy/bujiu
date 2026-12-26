# 開發筆記

## 檔案

- `docs/design.md`：名詞定義、公式、哪些是代為決定的。**改算法先改這裡。**
- `public/js/calc.js`：全部算法，純函式、不碰畫面。
- `public/js/data.js`：資料。先改畫面再送伺服器；送不出去的留在這支手機的「待送」，連上自動補送。
- `public/js/`：`book` 帳本、`vs` 比一比、`go` 想去、`fixed` 固定、`settings` 設定、`entry` 記一筆和改一筆、`balloon` 氣球和爆炸貼、`demo` 示範資料。
- `serve.py`：只用 Python 標準函式庫。身分、欄位檢查、sqlite。不做計算。
- `backup.py`：備份帳本，只留最近 14 份。

靜態檔的 `?v={v}` 由伺服器換成內容雜湊，改版不用手動加號碼。

## 不能放掉的規則

- 寫入一定比對 `Origin`：其他 `*.onlte.com` 的請求也會帶 SSO cookie。
- 寫入要帶 `user`（這一頁是誰開的），跟現在登入的人不同就退 409：公用電腦換人登入後，舊頁面不能把帳記進別人的帳本。
- 使用者打的字一律用文字節點放進畫面（`dom.js` 的 `h`），不碰 `innerHTML`。CSP 不准 inline script／style，不要加 `unsafe-inline`。
- 網站上沒有看別人帳的功能，管理員也一樣。不要加。
- 固定扣款不算進「一次平均」，不然一筆手機分期就會讓比較失真。
- 「想去」頁氣球那塊的高度，爆和沒爆要一樣高，不然連按 ＋ 會按錯（`test/ui.js` 有測）。
- `sw.js` 不可以碰 `/api/`；帳本副本在電腦上預設不留（公用電腦）。
- 加了新的介面文字要重跑 `tools/font.py`，不然招牌字會缺字（`test/test_font.py` 會檢查）。

## 試玩版

`python3 tools/preview.py out/preview` 會做一份沒有登入的純靜態試玩版。
