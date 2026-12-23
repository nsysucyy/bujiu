"""python3 test/test_font.py：介面用到的字，招牌字型裡都要有（需要 fonttools、brotli）。"""
import sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import font

NONE = set("啟－｜")  # 這個字型本來就沒有的字：只能用在一般文字，不能放進招牌字


class T(unittest.TestCase):
    def test_every_character_is_there(self):
        try: from fontTools.ttLib import TTFont
        except ImportError: self.skipTest("沒有 fonttools")
        self.assertEqual(sorted(font.used() - set(map(chr, TTFont(font.OUT).getBestCmap())) - NONE), [])


if __name__ == "__main__": unittest.main()
