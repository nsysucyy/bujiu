#!/usr/bin/env python3
"""python3 tools/preview.py <輸出資料夾>：做一份純靜態的試玩版（示範資料、沒有登入），可以放在任何地方給人先玩。"""
import re, shutil, sys
from pathlib import Path

ROOT, out = Path(__file__).resolve().parent.parent, Path(sys.argv[1]).resolve()
if out.exists() and any(out.iterdir()) and not (out / ".bujiu-preview").exists(): sys.exit(f"{out} 裡有別的東西，換一個資料夾")
shutil.rmtree(out, ignore_errors=True)
for f in ("css/style.css", "fonts/pop.woff2", "fonts/OFL.txt", "icon.svg", *(f"js/{p.name}" for p in (ROOT / "public/js").glob("*.js"))):
    (out / f).parent.mkdir(parents=True, exist_ok=True); shutil.copy(ROOT / "public" / f, out / f)
for f in [*out.glob("js/*.js"), out / "css/style.css"]: f.write_text(f.read_text().replace("?v={v}", "").replace("url(/fonts/", "url(../fonts/"))
css = out / "css/style.css"  # 檢視器用 data-theme 指定深淺色
css.write_text(css.read_text() + ":root[data-theme=light]:not([data-look]){color-scheme:light}:root[data-theme=dark]:not([data-look]){color-scheme:dark}\n")
page = (ROOT / "public/index.html").read_text().replace("?v={v}", "").replace('<html lang="zh-Hant">', '<html lang="zh-Hant" data-demo>')
page = re.sub(r'<link rel="(?:manifest|apple-touch-icon)"[^>]*>\n', "", page).replace('href="/', 'href="').replace('src="/', 'src="')
page = page.replace("<title>不揪</title>", """<title>不揪記帳試玩</title>
<meta name="claude:search" content="記帳小工具的試玩版，資料是編的。跟別人出去叫不揪，自己過叫好爽喔，各算一次平均多少錢；調整想去的地方的頻率，看預算氣球會不會爆。畫面像夜市攤位的粉紅、藍色價目牌。Expense tracker, budget planner, 記帳本。">""")
(out / "index.html").write_text(page); (out / ".bujiu-preview").touch()
print(out, sum(p.stat().st_size for p in out.rglob("*") if p.is_file()) // 1024, "KB")
