#!/usr/bin/env python3
"""python3 tools/font.py <MochiyPopOne-Regular.ttf>：只留介面用得到的字，存成 public/fonts/pop.woff2。
使用者自己打的字用系統字型，不會用到這個字型。介面加了新的字就要重跑，test/test_font.py 會檢查有沒有漏。"""
import re, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/fonts/pop.woff2"


def used():
    """介面會出現的中文字和標點。註解、圖示、示範資料的備註不算。"""
    src = "".join(p.read_text() for p in [*sorted(ROOT.glob("public/js/*.js")), ROOT / "public/index.html"] if p.name not in ("icons.js", "demo.js"))
    return {c for c in re.sub(r"/\*[\s\S]*?\*/|(?<![:'\"])//[^\n]*", "", src) if ord(c) > 0x2000}


if __name__ == "__main__":
    chars = used() | set(map(chr, range(0x20, 0x7f))) | set("，。、？！：；「」（）＋×÷−％…")
    OUT.parent.mkdir(exist_ok=True)
    with tempfile.NamedTemporaryFile("w", suffix=".txt") as f:
        f.write("".join(sorted(chars))); f.flush()
        subprocess.run([sys.executable, "-m", "fontTools.subset", sys.argv[1], f"--text-file={f.name}", "--flavor=woff2", f"--output-file={OUT}", "--layout-features=kern,palt", "--no-hinting"], check=True)
    print(len(chars), "字，", OUT.stat().st_size // 1024, "KB")
