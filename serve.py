#!/usr/bin/env python3
"""bujiu.onlte.com「不揪」記帳。沒登入只能玩示範資料；登入（onlte SSO）後每個人只碰得到自己的帳。

伺服器只負責身分、檢查欄位、存檔；所有算法在 public/js/calc.js。
環境變數：BJ_BIND、BJ_PORT、BJ_DB、BJ_ORIGIN（寫入時比對）、BJ_ALLOW（只收這些 IP 的連線）、SSO_ME_URL
"""
import datetime, gzip, hashlib, json, os, re, sqlite3, threading, time, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

E = os.environ.get
ORIGIN = E("BJ_ORIGIN", "https://bujiu.onlte.com")
SSO_ME = E("SSO_ME_URL", "http://192.168.8.1:8088/api/internal/sso-me")
DB = E("BJ_DB", "/var/lib/bujiu/bujiu.sqlite")
ALLOW = set(E("BJ_ALLOW", "192.168.8.1,192.168.8.200,127.0.0.1").split(","))
PUBLIC = Path(__file__).resolve().parent / "public"
MAX, MAX_OPS, MAX_BODY = 99_999_999, 1000, 2_000_000
LIMIT = {"entry": 60_000, "rec": 200, "place": 100, "cat": 60, "set": 1}  # 每個人每種最多幾筆
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
         ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json"}
CSP = ("default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; "
       "manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")


class Err(Exception):
    def __init__(self, code, msg, **extra):
        self.code, self.msg, self.extra = code, msg, extra


# ---- 欄位檢查：只收列出來的欄位，其他一律退回 ----

def whole(lo, hi):
    def f(v):
        if type(v) is not int or not lo <= v <= hi: raise ValueError
        return v
    return f


def text(lo, hi):
    def f(v):
        if type(v) is not str: raise ValueError
        v.encode()  # 有孤立的 surrogate 就會在這裡失敗
        v = re.sub(r"[\x00-\x1f\x7f\u2028\u2029]+", " ", v).strip()
        if not lo <= len(v) <= hi: raise ValueError
        return v
    return f


def match(rx):
    def f(v):
        if type(v) is not str or not re.fullmatch(rx, v): raise ValueError
        return v
    return f


def date(v):
    if type(v) is not str or not re.fullmatch(r"20\d\d-\d\d-\d\d", v): raise ValueError
    datetime.date.fromisoformat(v)
    return v


def flag(v):
    if type(v) is not bool: raise ValueError
    return v


one = lambda *a: match("|".join(a))
maybe = lambda f, empty: lambda v: v if v is empty or type(v) is type(empty) and v == empty else f(v)
UID, CID = r"[a-z0-9]{8,24}", r"[a-z0-9]{2,24}"
ref, stamp = match(rf"(?:{UID}(?:\.\d{{6}}(?:\d\d)?)?)?"), whole(0, 2 ** 53)
SHAPE = {
    "entry": {"kind": one("out", "solo", "in"), "amount": whole(1, MAX), "date": date, "cat": match(rf"(?:{CID})?"), "note": text(0, 80), "outing": ref, "place": ref, "rec": ref, "at": stamp, "skip?": flag},
    "rec": {"kind": one("solo", "in"), "name": text(1, 30), "amount": whole(1, MAX), "cat": match(rf"(?:{CID})?"), "every": whole(1, 12), "unit?": one("m", "w"), "start": date, "nth": whole(1, 999), "total": whole(0, 999), "stop": maybe(date, "")},
    "place": {"name": text(1, 30), "cost": whole(1, MAX), "yearly": whole(0, 360), "cat": match(CID), "at": stamp},
    "cat": {"name": text(1, 12), "icon": match(r"[a-z0-9-]{1,24}"), "hide": flag, "at": stamp},
    "set": {"saving": whole(0, MAX), "living": maybe(whole(0, MAX), None), "adhoc": maybe(whole(0, 360), None)},
}
IDS = {"entry": rf"{UID}(?:\.\d{{6}}(?:\d\d)?)?", "rec": UID, "place": UID, "cat": CID, "set": "me"}


def clean(op):
    """檢查一個動作，回傳 (種類, id, 資料的 JSON 或 None)；None＝刪除。"""
    t, i, d = op["t"], op["id"], op["d"]
    if type(t) is not str or t not in SHAPE: raise ValueError
    match(IDS[t])(i)
    if d is None: return t, i, None
    shape = SHAPE[t]
    if type(d) is not dict or set(d) - {k.rstrip("?") for k in shape}: raise ValueError
    out = {}
    for k, f in shape.items():
        name = k.rstrip("?")
        if name in d: out[name] = f(d[name])
        elif not k.endswith("?"): raise ValueError
    if t == "rec" and out["total"] and out["nth"] > out["total"]: raise ValueError
    if t in ("entry", "rec") and out["kind"] != "in" and not out["cat"]: raise ValueError
    return t, i, json.dumps(out, ensure_ascii=False, separators=(",", ":"))


# ---- 資料 ----

db, lock = None, threading.Lock()


def init():
    global db
    db = sqlite3.connect(DB, check_same_thread=False, isolation_level=None)
    db.executescript("""PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
        CREATE TABLE IF NOT EXISTS items(user TEXT NOT NULL, type TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(user, type, id)) WITHOUT ROWID;""")


def load(user):
    items = {t: [] for t in SHAPE}
    with lock: rows = db.execute("SELECT type, id, data FROM items WHERE user=?", (user,)).fetchall()
    for t, i, d in rows:
        if t in items: items[t].append(json.loads(d) | {"id": i})
    return items


def save(user, ops):
    if type(ops) is not list: raise Err(400, "格式不對")
    if len(ops) > MAX_OPS: raise Err(413, "一次送太多了")
    todo = []
    for n, op in enumerate(ops):
        try: todo.append(clean(op))
        except (ValueError, KeyError, TypeError): raise Err(400, "有一筆的內容不對，沒有存", at=n)
    now = int(time.time())
    with lock:
        db.execute("BEGIN IMMEDIATE")
        try:
            for t, i, d in todo:
                if d is None: db.execute("DELETE FROM items WHERE user=? AND type=? AND id=?", (user, t, i))
                else: db.execute("INSERT INTO items VALUES(?,?,?,?,?) ON CONFLICT(user,type,id) DO UPDATE SET data=excluded.data, at=excluded.at", (user, t, i, d, now))
            for t in {t for t, _, d in todo if d is not None}:
                if db.execute("SELECT count(*) FROM items WHERE user=? AND type=?", (user, t)).fetchone()[0] > LIMIT[t]: raise Err(413, "已經到上限了，先刪掉一些再加")
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK"); raise


def wipe(user):
    with lock: db.execute("DELETE FROM items WHERE user=?", (user,))


# ---- 登入 ----

_cache, _clock = {}, threading.Lock()


def whoami(cookies):
    """問 SSO 這個 cookie 是誰，快取 30 秒，回 (帳號, 顯示名稱) 或 None。SSO 連不上丟 OSError，不能當成沒登入。"""
    m = re.search(r"(?:^|;)\s*on4g_sso=([\x21-\x3a\x3c-\x7e]{1,4096})", cookies or "")
    if not m: return None
    key = hashlib.sha256(m[1].encode()).digest()
    with _clock:
        hit = _cache.get(key)
        if hit and time.monotonic() - hit[1] < 30: return hit[0]
    try:
        with urllib.request.urlopen(urllib.request.Request(SSO_ME, headers={"Cookie": "on4g_sso=" + m[1]}), timeout=5) as r: j = json.load(r)
    except urllib.error.HTTPError as e:
        if e.code not in (401, 403): raise
        j = {}
    except ValueError as e:
        raise OSError("SSO 回應格式不對") from e
    who = (j["username"], j.get("name") or j["username"]) if j.get("authenticated") and j.get("username") else None
    with _clock:
        if len(_cache) > 500: _cache.clear()
        _cache[key] = (who, time.monotonic())
    return who


# ---- 網頁 ----

def load_static():
    raw = {"/" + p.relative_to(PUBLIC).as_posix(): p.read_bytes() for p in PUBLIC.rglob("*") if p.is_file()}
    ver = hashlib.sha256(b"".join(k.encode() + raw[k] for k in sorted(raw))).hexdigest()[:10].encode()
    out = {}
    files = json.dumps([f"{k}?v={ver.decode()}" for k in sorted(raw) if k.startswith(("/js/", "/css/", "/icon", "/app.")) or k.endswith(".woff2")]).encode()  # 沒網路時要用到的
    raw["/sw.js"] = raw["/sw.js"].replace(b"= {files}", b"= " + files)
    for k, b in raw.items():  # {v} 換成內容雜湊：Cloudflare 會快取靜態檔，每次改版網址都要變
        if Path(k).suffix in (".html", ".js", ".css", ".webmanifest"): b = b.replace(b"{v}", ver)
        out[k] = (b, gzip.compress(b, 9, mtime=0) if len(b) > 800 and not k.endswith((".woff2", ".png")) else None)
    out["/"] = out["/index.html"]
    return out


STATIC = load_static()


class H(BaseHTTPRequestHandler):
    protocol_version, server_version, sys_version, timeout = "HTTP/1.1", "bujiu", "", 30

    def log_message(self, *a): pass  # 不記錄誰看了什麼

    def reply(self, code, body, ctype, cache="no-store", packed=None):
        self.send_response(code)
        if "gzip" in self.headers.get("Accept-Encoding", ""):
            if packed is None and ctype.startswith("application/json") and len(body) > 800: packed = gzip.compress(body, 5)
            if packed: body = packed; self.send_header("Content-Encoding", "gzip")
        for k, v in (("Content-Type", ctype), ("Content-Length", str(len(body))), ("Cache-Control", cache), ("Vary", "Accept-Encoding"), ("Content-Security-Policy", CSP),
                     ("X-Content-Type-Options", "nosniff"), ("Referrer-Policy", "no-referrer"), ("Cross-Origin-Resource-Policy", "same-origin")): self.send_header(k, v)
        if code >= 400: self.close_connection = True; self.send_header("Connection", "close")  # 可能還有沒讀完的內容
        self.end_headers()
        if self.command != "HEAD": self.wfile.write(body)

    def js(self, obj, code=200): self.reply(code, json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode(), "application/json")

    def body(self):
        # 其他 *.onlte.com 也算同站，cookie 會跟著送，所以一定要比對 Origin
        if self.headers.get("Origin") != ORIGIN or self.headers.get_content_type() != "application/json": raise Err(403, "來源不允許")
        try: n = int(self.headers.get("Content-Length", ""))
        except ValueError: raise Err(411, "缺少長度")
        if not 0 <= n <= MAX_BODY: raise Err(413, "一次送太多了")
        b = self.rfile.read(n)
        if len(b) != n: raise Err(400, "沒有傳完，請再試一次")
        try: j = json.loads(b)
        except (ValueError, RecursionError): raise Err(400, "格式不對")
        if type(j) is not dict: raise Err(400, "格式不對")
        return j

    def mine(self, who):
        """頁面是誰開的（body 的 user）要跟現在登入的人一樣：公用電腦換人登入後，舊頁面不能把帳存進別人的帳本"""
        b = self.body()
        if b.get("user") != who[0]: raise Err(409, "登入的帳號換了，請重新整理")
        return b

    def user(self):
        try: return whoami(self.headers.get("Cookie"))
        except OSError as e:
            print("SSO 連線失敗:", e, flush=True)
            raise Err(503, "登入服務暫時連不上")

    def handle_all(self):
        if self.client_address[0] not in ALLOW: self.close_connection = True; return  # 只收路由器轉進來的
        path = self.path.split("?")[0]
        try:
            if path.startswith("/api/"): return self.api(path)
            if self.command not in ("GET", "HEAD"): raise Err(405, "不支援")
            if path == "/healthz": return self.reply(200, b"ok", "text/plain")
            hit = STATIC.get(path)
            if not hit: return self.reply(404, "找不到這一頁".encode(), "text/plain; charset=utf-8")
            self.reply(200, hit[0], TYPES.get(Path("/index.html" if path == "/" else path).suffix, "application/octet-stream"), "public, max-age=31536000, immutable" if "?v=" in self.path else "no-cache", hit[1])
        except Err as e: self.js({"error": e.msg} | e.extra, e.code)
        except (BrokenPipeError, ConnectionResetError, TimeoutError): self.close_connection = True
        except Exception as e:
            print("錯誤:", type(e).__name__, e, flush=True)
            self.js({"error": "伺服器出了點問題，這筆還留在你的手機上，等一下會自動再送"}, 500)

    do_GET = do_HEAD = do_POST = do_PUT = do_DELETE = handle_all

    def api(self, path):
        who = self.user()
        if (path, self.command) == ("/api/me", "GET"): return self.js({"user": who[0], "name": who[1]} if who else {"user": None})
        if not who: raise Err(401, "請先登入")
        match (path, self.command):
            case ("/api/data", "GET"): self.js({"user": who[0], "items": load(who[0])})
            case ("/api/sync", "POST"): save(who[0], self.mine(who).get("ops")); self.js({"ok": True})
            case ("/api/wipe", "POST"):
                if self.mine(who).get("sure") != "全部刪除": raise Err(400, "沒有確認，什麼都沒刪")
                wipe(who[0]); self.js({"ok": True})
            case ("/api/me" | "/api/data" | "/api/sync" | "/api/wipe", _): raise Err(405, "不支援")
            case _: raise Err(404, "找不到")


if __name__ == "__main__":
    init()
    at = (E("BJ_BIND", "192.168.8.200"), int(E("BJ_PORT", "8014")))
    print("listening on %s:%d" % at, flush=True)
    ThreadingHTTPServer(at, H).serve_forever()
