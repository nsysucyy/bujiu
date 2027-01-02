"""python3 test/test_serve.py：用假的 SSO 測登入、每人資料隔離、Origin、欄位驗證、重送不重複、額度、刪除。"""
import http.client, json, os, sqlite3, sys, tempfile, threading, unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ORIGIN = "https://bujiu.test"
down = threading.Event()


class SSO(BaseHTTPRequestHandler):
    def do_GET(self):
        t = self.headers.get("Cookie", "").removeprefix("on4g_sso=")
        if down.is_set():
            self.send_response(502); self.send_header("Content-Length", "0"); self.end_headers(); return
        ok = t.startswith("u-")
        b = json.dumps({"authenticated": ok, "username": t[2:], "name": t[2:].title(), "role": "admin" if t == "u-boss" else "user"} if ok else {"authenticated": False}).encode()
        self.send_response(200 if ok else 401); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)

    def log_message(self, *a): pass


def up(h):
    s = ThreadingHTTPServer(("127.0.0.1", 0), h); threading.Thread(target=s.serve_forever, daemon=True).start(); return s


sso, tmp = up(SSO), tempfile.TemporaryDirectory()
os.environ |= {"SSO_ME_URL": f"http://127.0.0.1:{sso.server_port}/", "BJ_DB": tmp.name + "/t.sqlite", "BJ_ORIGIN": ORIGIN, "BJ_ALLOW": "127.0.0.1"}
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import serve
serve.init(); web = up(serve.H)


def call(m, p, user=None, data=None, origin=ORIGIN, ctype="application/json", raw=None):
    c = http.client.HTTPConnection("127.0.0.1", web.server_port, timeout=10)
    h = {"Cookie": "on4g_sso=u-" + user} if user else {}
    if data is not None or raw is not None:
        h["Content-Type"] = ctype
        if origin: h["Origin"] = origin
    c.request(m, p, raw if raw is not None else json.dumps(data) if data is not None else None, h)
    r = c.getresponse(); b = r.read(); c.close()
    return r.status, (json.loads(b) if "json" in r.headers["Content-Type"] else b), r.headers


ENTRY = {"kind": "out", "amount": 380, "date": "2026-12-20", "cat": "food", "note": "火鍋", "outing": "", "place": "", "rec": "", "at": 1766200000000}
REC = {"kind": "solo", "name": "YT Premium", "amount": 199, "cat": "net", "every": 1, "start": "2026-12-03", "nth": 1, "total": 0, "stop": ""}
PLACE = {"name": "KTV", "cost": 450, "yearly": 24, "cat": "fun", "at": 1766200000000}
CAT = {"name": "寵物", "icon": "paw", "hide": False, "at": 1766200000000}
op = lambda t, i, d: {"t": t, "id": i, "d": d}
put = lambda user, *ops, **kw: call("POST", "/api/sync", user, {"user": user, "ops": list(ops)}, **kw)
data = lambda user: call("GET", "/api/data", user)[1]["items"]


class T(unittest.TestCase):
    def test_anonymous(self):
        self.assertEqual(call("GET", "/")[0], 200)
        self.assertEqual(call("GET", "/healthz")[1], b"ok")
        self.assertEqual(call("GET", "/api/me")[1], {"user": None})
        self.assertEqual(call("GET", "/api/data")[0], 401)
        self.assertEqual(put(None, op("entry", "aaaaaaaa", ENTRY))[0], 401)

    def test_me(self):
        self.assertEqual(call("GET", "/api/me", "amy")[1], {"user": "amy", "name": "Amy"})

    def test_save_edit_delete(self):
        self.assertEqual(put("sam", op("entry", "e1aaaaaa", ENTRY), op("rec", "r1aaaaaa", REC), op("place", "p1aaaaaa", PLACE), op("cat", "c1aaaaaa", CAT), op("set", "me", {"saving": 1000, "living": None, "adhoc": 48}))[0], 200)
        d = data("sam")
        self.assertEqual(d["entry"], [ENTRY | {"id": "e1aaaaaa"}])
        self.assertEqual((d["rec"][0]["name"], d["place"][0]["cost"], d["cat"][0]["icon"], d["set"][0]["saving"]), ("YT Premium", 450, "paw", 1000))
        put("sam", op("entry", "e1aaaaaa", ENTRY | {"amount": 400})); self.assertEqual([e["amount"] for e in data("sam")["entry"]], [400])
        put("sam", op("entry", "e1aaaaaa", None)); self.assertEqual(data("sam")["entry"], [])
        self.assertEqual(put("sam", op("entry", "e1aaaaaa", None))[0], 200, "重送刪除也要成功")

    def test_resend_is_not_duplicate(self):
        for _ in range(3): put("dup", op("entry", "e2aaaaaa", ENTRY))
        self.assertEqual(len(data("dup")["entry"]), 1)

    def test_isolation(self):
        put("ann", op("entry", "same0001", ENTRY)); put("ben", op("entry", "same0001", ENTRY | {"amount": 5}))
        self.assertEqual((data("ann")["entry"][0]["amount"], data("ben")["entry"][0]["amount"]), (380, 5))
        put("ben", op("entry", "same0001", None)); self.assertEqual(len(data("ann")["entry"]), 1)
        self.assertEqual(data("boss")["entry"], [], "管理員也看不到別人的帳")

    def test_origin_and_type(self):
        for kw in ({"origin": "https://fate.onlte.com"}, {"origin": None}, {"ctype": "text/plain"}):
            self.assertEqual(put("cat", op("entry", "x1aaaaaa", ENTRY), **kw)[0], 403)
        self.assertEqual(call("POST", "/api/wipe", "cat", {"sure": "全部刪除"}, origin="https://evil.test")[0], 403)
        self.assertEqual(data("cat")["entry"], [])

    def test_validation(self):
        bad = [("entry", ENTRY | {"amount": a}) for a in (0, -5, 1.5, "380", True, None, 100_000_000)]
        bad += [("entry", ENTRY | {"date": d}) for d in ("2026-02-30", "2026-1-1", "", 20261220, "1999-12-31", "2100-01-01", "2026-12-20T00:00")]
        bad += [("entry", ENTRY | {"kind": "x"}), ("entry", ENTRY | {"note": "字" * 81}), ("entry", ENTRY | {"note": 5}), ("entry", ENTRY | {"cat": "<b>"}), ("entry", ENTRY | {"more": 1}), ("entry", {"kind": "out"}), ("entry", [])]
        bad += [("rec", REC | {"unit": "d"}), ("rec", REC | {"every": 0}), ("rec", REC | {"every": 13}), ("rec", REC | {"kind": "out"}), ("rec", REC | {"nth": 0}), ("rec", REC | {"total": 5, "nth": 6}), ("rec", REC | {"name": " "}), ("rec", REC | {"stop": "x"})]
        bad += [("place", PLACE | {"yearly": 361}), ("place", PLACE | {"cost": 0}), ("place", PLACE | {"name": ""}), ("cat", CAT | {"icon": "A B"}), ("cat", CAT | {"hide": 1}), ("set", {"saving": -1, "living": None, "adhoc": None}), ("nope", ENTRY)]
        for t, d in bad:
            with self.subTest(t=t, d=d): self.assertEqual(put("val", op(t, "me" if t == "set" else "v1aaaaaa", d))[0], 400)
        for i in ("", "short", "a" * 41, "UPPER123", "../../aa", 5, None):
            with self.subTest(id=i): self.assertEqual(put("val", op("entry", i, ENTRY))[0], 400)
        self.assertEqual(put("val", op("set", "other123", {"saving": 0, "living": None, "adhoc": None}))[0], 400)
        self.assertEqual({k: v for k, v in data("val").items() if v}, {})

    def test_all_or_nothing(self):
        s, j, _ = put("atom", op("entry", "a1aaaaaa", ENTRY), op("entry", "a2aaaaaa", ENTRY | {"amount": -1}))
        self.assertEqual((s, j["at"]), (400, 1)); self.assertEqual(data("atom")["entry"], [])

    def test_control_chars_and_surrogates(self):
        put("ctl", op("entry", "k1aaaaaa", ENTRY | {"note": " a\u0000b\nc "})); self.assertEqual(data("ctl")["entry"][0]["note"], "a b c")
        self.assertEqual(call("POST", "/api/sync", "ctl", raw=b'{"user":"ctl","ops":[{"t":"entry","id":"k2aaaaaa","d":' + json.dumps(ENTRY | {"note": "\ud800"}).encode() + b"}]}")[0], 400)

    def test_auto_id_and_skip(self):
        self.assertEqual(put("auto", op("entry", "r1aaaaaa.202612", ENTRY | {"kind": "solo", "rec": "r1aaaaaa", "skip": True}))[0], 200)
        self.assertIs(data("auto")["entry"][0]["skip"], True)

    def test_bad_body(self):
        for raw in (b"", b"[]", b"{", b'{"user":"bod","ops":5}', b'{"user":"bod","ops":[5]}', b'{"user":"bod","ops":[{}]}', b"\xff\xfe", b'{"user":"bod","ops":[{"t":["x"],"id":"aaaaaaaa","d":null}]}'):
            with self.subTest(raw=raw): self.assertEqual(call("POST", "/api/sync", "bod", raw=raw)[0], 400)
        self.assertEqual(call("POST", "/api/sync", "bod", {"user": "bod", "ops": [op("entry", f"n{i:07d}", ENTRY) for i in range(1001)]})[0], 413)

    def test_quota(self):
        old, serve.LIMIT["place"] = serve.LIMIT["place"], 2
        try:
            self.assertEqual(put("quo", op("place", "q1aaaaaa", PLACE), op("place", "q2aaaaaa", PLACE))[0], 200)
            self.assertEqual(put("quo", op("place", "q3aaaaaa", PLACE))[0], 413); self.assertEqual(len(data("quo")["place"]), 2)
            self.assertEqual(put("quo", op("place", "q2aaaaaa", PLACE | {"cost": 9}))[0], 200, "滿了還是可以改舊的")
        finally: serve.LIMIT["place"] = old

    def test_wipe(self):
        put("wip", op("entry", "w1aaaaaa", ENTRY)); put("kep", op("entry", "w1aaaaaa", ENTRY))
        self.assertEqual(call("POST", "/api/wipe", "wip", {"user": "wip"})[0], 400); self.assertEqual(len(data("wip")["entry"]), 1)
        self.assertEqual(call("POST", "/api/wipe", "wip", {"user": "wip", "sure": "全部刪除"})[0], 200)
        self.assertEqual((data("wip")["entry"], len(data("kep")["entry"])), ([], 1))

    def test_sso_down_is_not_logout(self):
        down.set()
        try: self.assertEqual(call("GET", "/api/me", "newbie")[0], 503)
        finally: down.clear()

    def test_page_opened_by_someone_else(self):
        """頁面是 A 開的，後來同一台電腦換 B 登入：A 的帳不能存進 B 的帳本"""
        self.assertEqual(call("POST", "/api/sync", "bea", {"user": "abe", "ops": [op("entry", "aaaaaaaa", ENTRY)]})[0], 409)
        self.assertEqual(call("POST", "/api/sync", "bea", {"ops": [op("entry", "aaaaaaaa", ENTRY)]})[0], 409)
        put("bea", op("entry", "bbbbbbbb", ENTRY)); self.assertEqual(call("POST", "/api/wipe", "bea", {"user": "abe", "sure": "全部刪除"})[0], 409)
        self.assertEqual([e["id"] for e in data("bea")["entry"]], ["bbbbbbbb"])

    def test_offline_files(self):
        s, b, h = call("GET", "/sw.js"); t = b.decode(); self.assertEqual(s, 200); self.assertNotIn("{files}", t)
        files = json.loads(t.split("FILES = ")[1].split(";")[0]); self.assertGreater(len(files), 15); self.assertFalse([f for f in files if "/api/" in f or call("GET", f)[0] != 200])

    def test_static(self):
        s, b, h = call("GET", "/"); page = b.decode()
        self.assertNotIn("{v}", page); self.assertIn("frame-ancestors 'none'", h["Content-Security-Policy"]); self.assertNotIn("unsafe-inline", h["Content-Security-Policy"]); self.assertEqual(h["Cache-Control"], "no-cache")
        import re
        for u in set(re.findall(r'(?:src|href)="(/[^"]+)"', page)):
            with self.subTest(u=u):
                s, b, h = call("GET", u); self.assertEqual(s, 200); self.assertNotIn(b"{v}", b)
                if "?v=" in u: self.assertIn("immutable", h["Cache-Control"])
        img = re.search(r'property="og:image" content="https://bujiu\.onlte\.com(/og\.jpg\?v=[^"]+)"', page)[1]  # 貼到 LINE 的預覽圖
        s, b, h = call("GET", img); self.assertEqual((s, h["Content-Type"], b[:2]), (200, "image/jpeg", b"\xff\xd8"))
        for u in ("/nope", "/../serve.py", "/js/../../serve.py", "/%2e%2e/serve.py"): self.assertEqual(call("GET", u)[0], 404)
        self.assertEqual(call("POST", "/", "amy", {})[0], 405); self.assertEqual(call("DELETE", "/api/data", "amy")[0], 405); self.assertEqual(call("GET", "/api/zzz", "amy")[0], 404)

    def test_only_router(self):
        old, serve.ALLOW = serve.ALLOW, {"10.0.0.1"}
        try:
            with self.assertRaises((http.client.HTTPException, OSError)): call("GET", "/healthz")
        finally: serve.ALLOW = old

    def test_gzip(self):
        c = http.client.HTTPConnection("127.0.0.1", web.server_port, timeout=10)
        put("zip", *[op("entry", f"z{i:07d}", ENTRY) for i in range(300)])
        c.request("GET", "/api/data", headers={"Cookie": "on4g_sso=u-zip", "Accept-Encoding": "gzip"}); r = c.getresponse(); b = r.read(); c.close()
        import gzip
        self.assertEqual(r.headers["Content-Encoding"], "gzip"); self.assertEqual(len(json.loads(gzip.decompress(b))["items"]["entry"]), 300)


if __name__ == "__main__":
    unittest.main(verbosity=1)
