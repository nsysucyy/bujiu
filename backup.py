#!/usr/bin/env python3
"""python3 backup.py <資料庫> <備份資料夾> [留幾份]：存一份壓縮的備份，預設留 14 份。用 SQLite 自己的備份功能，網站不用停。"""
import datetime, gzip, os, shutil, sqlite3, sys, tempfile
from pathlib import Path


def backup(db, out, keep=14, now=None):
    out = Path(out); out.mkdir(mode=0o700, parents=True, exist_ok=True)
    name = out / f"bujiu-{now or datetime.datetime.now():%Y%m%d-%H%M%S}.sqlite.gz"
    with tempfile.TemporaryDirectory(dir=out) as t:
        src = sqlite3.connect(f"file:{db}?mode=ro", uri=True); dst = sqlite3.connect(t + "/b.sqlite")
        try:
            src.backup(dst); dst.execute("PRAGMA journal_mode=DELETE")
            if (r := dst.execute("PRAGMA integrity_check").fetchone()[0]) != "ok": raise sqlite3.DatabaseError(r)
        finally: src.close(); dst.close()
        with open(t + "/b.sqlite", "rb") as f, os.fdopen(os.open(t + "/b.gz", os.O_WRONLY | os.O_CREAT, 0o600), "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as g: shutil.copyfileobj(f, g)
        os.replace(t + "/b.gz", name)
    for p in sorted(out.glob("bujiu-*.sqlite.gz"))[:-keep]: p.unlink()
    return name


if __name__ == "__main__": print(backup(sys.argv[1], sys.argv[2], *map(int, sys.argv[3:4])))
