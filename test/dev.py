#!/usr/bin/env python3
"""python3 test/dev.py [port]：在本機開一份，附假的登入（cookie on4g_sso=u-名字 就是那個人）。資料放暫存目錄，關掉就沒了。
只給開發和 test/ui.js 用，正式機跑的是 serve.py。"""
import json, os, sys, tempfile, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class SSO(BaseHTTPRequestHandler):
    def do_GET(self):
        t = self.headers.get("Cookie", "").removeprefix("on4g_sso=")
        b = json.dumps({"authenticated": True, "username": t[2:], "name": t[2:].title(), "role": "user"} if t.startswith("u-") else {"authenticated": False}).encode()
        self.send_response(200); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)

    def log_message(self, *a): pass


port, sso, tmp = int(sys.argv[1]) if len(sys.argv) > 1 else 8014, ThreadingHTTPServer(("127.0.0.1", 0), SSO), tempfile.TemporaryDirectory()
threading.Thread(target=sso.serve_forever, daemon=True).start()
os.environ |= {"SSO_ME_URL": f"http://127.0.0.1:{sso.server_port}/", "BJ_DB": tmp.name + "/dev.sqlite", "BJ_ORIGIN": f"http://127.0.0.1:{port}", "BJ_ALLOW": "127.0.0.1"}
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import serve
serve.init()
print(f"http://127.0.0.1:{port}", flush=True)
ThreadingHTTPServer(("127.0.0.1", port), serve.H).serve_forever()
