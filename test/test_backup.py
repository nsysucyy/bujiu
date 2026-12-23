"""python3 test/test_backup.py：網站開著也能備份、備份打得開、只留最近幾份、壞掉的資料庫不會蓋掉好的備份。"""
import datetime, gzip, os, sqlite3, stat, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import backup


class T(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.dir = Path(self.tmp.name); self.addCleanup(self.tmp.cleanup)
        self.db = sqlite3.connect(self.dir / "a.sqlite", isolation_level=None); self.addCleanup(self.db.close)
        self.db.executescript("PRAGMA journal_mode=WAL; CREATE TABLE items(x); INSERT INTO items VALUES(1),(2);")

    def test_copy_opens_and_is_private(self):
        f = backup.backup(self.dir / "a.sqlite", self.dir / "out"); self.db.execute("INSERT INTO items VALUES(3)")
        (self.dir / "b.sqlite").write_bytes(gzip.decompress(f.read_bytes())); b = sqlite3.connect(self.dir / "b.sqlite")
        self.assertEqual(b.execute("SELECT count(*) FROM items").fetchone()[0], 2); b.close()
        self.assertEqual(stat.S_IMODE(os.stat(f).st_mode), 0o600); self.assertEqual([p.name for p in (self.dir / "out").iterdir()], [f.name])

    def test_keeps_the_newest(self):
        (self.dir / "out").mkdir(); (self.dir / "out/別的檔案.txt").write_text("不要刪")
        made = [backup.backup(self.dir / "a.sqlite", self.dir / "out", 3, datetime.datetime(2026, 12, d)) for d in range(1, 7)]
        self.assertEqual(sorted(p.name for p in (self.dir / "out").glob("bujiu-*")), [p.name for p in made[-3:]]); self.assertTrue((self.dir / "out/別的檔案.txt").exists())

    def test_broken_database(self):
        good = backup.backup(self.dir / "a.sqlite", self.dir / "out"); (self.dir / "bad.sqlite").write_bytes(b"not a database" * 100)
        for f in ("bad.sqlite", "沒有這個檔.sqlite"):
            with self.assertRaises(sqlite3.Error): backup.backup(self.dir / f, self.dir / "out", 1)
        self.assertEqual([p.name for p in (self.dir / "out").iterdir()], [good.name])


if __name__ == "__main__": unittest.main()
