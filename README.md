# 不揪

跟別人出去叫「不揪」，自己過叫「好爽喔」。記帳之後，看三件事：

1. 一個不揪平均多少錢？
2. 自己過比較貴，還是跟別人比較貴？
3. 想去的地方照這個頻率去，會不會爆？

**[bujiu.onlte.com](https://bujiu.onlte.com)**：不用登入就能玩示範資料。

<p>
  <img src="docs/img/book.webp" width="32%" alt="帳本：兩張價目牌寫著不揪一次 423 元、好爽喔一次 92 元，下面是還能被揪幾次">
  <img src="docs/img/compare.webp" width="32%" alt="比一比：各類別跟別人、自己各花多少">
  <img src="docs/img/plan.webp" width="32%" alt="想去：調整每個地方的頻率，氣球太大就會爆">
</p>

## 特色

- **記一筆三步**：金額 → 類別 → 不揪或好爽喔。同一次出門的晚餐、飲料、加油算同一個不揪。
- **分期、訂閱、薪水設一次就好**，之後自動記。
- **沒網路也能記**，連上會自動送出。
- **預算是一顆氣球**：頻率調太高會爆，並告訴你改哪一個。
- **只有自己看得到自己的帳**，網站上沒有給管理員看帳的功能。

## 自己跑一份

只需要 Python 3，不用安裝套件：

```bash
python3 test/dev.py 8014
```

打開 <http://127.0.0.1:8014> 就是示範資料。這是開發用的，資料放在暫存資料夾，關掉就沒了。

要試登入後的樣子，在瀏覽器主控台執行 `document.cookie = "on4g_sso=u-amy"` 再重新整理，就會變成 amy。

## 正式架設

跑 `serve.py`，用環境變數設定：

| 變數 | 說明 |
|---|---|
| `BJ_BIND`、`BJ_PORT` | 要聽的位址和 port |
| `BJ_DB` | sqlite 檔案放哪 |
| `BJ_ORIGIN` | 對外網址，例如 `https://example.com`；寫入時會比對 |
| `BJ_ALLOW` | 只接受這些 IP 連進來，用逗號隔開（通常是反向代理的位址） |
| `SSO_ME_URL` | 問「這個人是誰」的網址 |

登入不是內建的。伺服器會拿訪客的 `on4g_sso` cookie 去問 `SSO_ME_URL`，對方要回這種 JSON：

```json
{ "authenticated": true, "username": "amy", "name": "Amy" }
```

要接自己的登入服務，做一個這樣的網址就行；前端的登入連結寫死在程式裡，搜尋 `sso.onlte.com` 換掉。`username` 是認人的依據，**刪掉的帳號名稱不要再給別人用**，不然會接到前一個人的資料。

`deploy.sh` 和 `deploy/` 是 bujiu.onlte.com 自己用的，裡面的主機和位址要換成你的。

## 測試

```bash
node --test test/calc.test.mjs    # 所有算法
python3 test/test_serve.py        # 伺服器
python3 test/test_backup.py       # 備份
python3 test/test_font.py         # 標題字型有沒有缺字（需要 fonttools、brotli）
node test/ui.js                   # 用瀏覽器走一遍（需要 Playwright，約 10 秒）
```

## 想改東西

- 名詞、公式和設計理由：[`docs/design.md`](docs/design.md)。改算法先改這裡。
- 檔案分工和不能放掉的規則：[`docs/development.md`](docs/development.md)

## 授權

圖示 [Lucide](https://lucide.dev)（ISC，`licenses/lucide.txt`）。標題字型 Mochiy Pop One（SIL OFL 1.1，`public/fonts/OFL.txt`）。

本專案自己的程式碼是 [MIT](LICENSE)。
