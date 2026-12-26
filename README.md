# 不揪：bujiu.onlte.com

跟別人出去叫「不揪」，自己過叫「好爽喔」。記帳之後看三件事：

1. 一個不揪平均多少錢。
2. 自己過比較貴，還是跟別人比較貴。
3. 想去的地方照這個頻率去，會不會爆。

沒登入看到的是示範資料，可以玩、不會存。登入走 onlte SSO，每個人只碰得到自己的帳。

## 檔案

- `docs/design.md`：名詞定義、公式、哪些是代為決定的。**改算法先改這裡。**
- `public/js/calc.js`：全部算法，純函式、不碰畫面。
- `public/js/data.js`：資料。先改畫面再送伺服器；送不出去的留在這支手機的「待送」，連上自動補送。
- `public/js/`：`book` 帳本、`vs` 比一比、`go` 想去、`fixed` 固定、`settings` 設定、`entry` 記一筆和改一筆、`balloon` 氣球和爆炸貼、`demo` 示範資料。
- `serve.py`：只用 Python 標準函式庫。身分、欄位檢查、sqlite。不做計算。
- `backup.py`：每天 04:53 備份到 NUC `/root/bujiu-backup`，留 14 份。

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

## 開發與測試

```bash
python3 test/dev.py 8014      # 本機開一份，附假的登入
node --test test/calc.test.mjs
python3 test/test_serve.py
python3 test/test_backup.py
python3 test/test_font.py     # 需要 fonttools、brotli
node test/ui.js               # 需要 playwright，約 10 秒
python3 tools/preview.py /tmp/bujiu-preview   # 做一份沒有登入的純靜態試玩版
```

## 上線

1. `./deploy.sh`（NUC :8014，`bujiu.service`）。換版前會先備份；起不來會自動換回上一版。
2. Cloudflare 加 CNAME `bujiu` → `onlte.com`，橘雲。
3. 路由器：`deploy/bujiu.onlte.com.config` 放到 `/tmp`，跑 `/root/zoraxy_safe_restart.sh /tmp/bujiu.onlte.com.config`（全部網站會斷約 10 秒）。
4. 確認 `https://bujiu.onlte.com`、SSO 來回、記一筆，再加進官網 `/index` 目錄與更新日誌、狀態頁監測、on4g-infra 的 `docs/services.md`。

## 備份還原

```bash
systemctl stop bujiu
zcat /root/bujiu-backup/bujiu-<日期>.sqlite.gz > /tmp/b.sqlite
rm -f /var/lib/private/bujiu/bujiu.sqlite-wal /var/lib/private/bujiu/bujiu.sqlite-shm
cat /tmp/b.sqlite > /var/lib/private/bujiu/bujiu.sqlite && rm /tmp/b.sqlite
systemctl start bujiu
```

使用者按「全部刪除」後，14 天內的備份裡還會有，之後輪替掉。

## 已知限制

用 SSO 的帳號名稱認人（`sso-me` 沒有給不會重複的編號）。帳號刪掉後如果有別人用同一個名稱重新註冊，會看到前一個人的帳。刪帳號時要一起清掉：`sqlite3` 裡 `DELETE FROM items WHERE user='<帳號>'`，或在 SSO 保留刪除過的名稱。

## 授權

圖示 [Lucide](https://lucide.dev)（ISC，`licenses/lucide.txt`）。標題字型 Mochiy Pop One（OFL，`public/fonts/OFL.txt`）。
