#!/usr/bin/env python3
"""리치마작 연습 게임 로컬 서버. public/ 안의 파일만 내보낸다. POST /result는 디버그 기록을 results/에 저장. HTTP 8770."""
import json, os, ssl, sys, threading, time
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

ROOT = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(ROOT, "public")
RES = os.path.join(ROOT, "results")
MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json",
        ".wasm": "application/wasm", ".svg": "image/svg+xml", ".gz": "application/octet-stream", ".txt": "text/plain; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".webmanifest": "application/manifest+json"}

class H(BaseHTTPRequestHandler):
    def log_message(self, fmt, *a):
        sys.stdout.write("%s %s %s\n" % (time.strftime("%H:%M:%S"), self.client_address[0], fmt % a)); sys.stdout.flush()

    def _send(self, code, body=b"", ctype="text/plain; charset=utf-8"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/":
            path = "/index.html"
        full = os.path.realpath(os.path.join(PUB, path.lstrip("/")))
        ext = os.path.splitext(full)[1]
        if not full.startswith(PUB + os.sep) or not os.path.isfile(full) or ext not in MIME:
            return self._send(404, b"not found")
        with open(full, "rb") as f:
            self._send(200, f.read(), MIME[ext])

    do_HEAD = do_GET

    def do_POST(self):
        u = urlparse(self.path)
        if u.path != "/result":
            return self._send(404, b"not found")
        n = int(self.headers.get("Content-Length", "0"))
        if n <= 0 or n > 30 * 1024 * 1024:
            return self._send(413, b"too large")
        body = self.rfile.read(n)
        try:
            json.loads(body)
        except Exception:
            return self._send(400, b"bad json")
        q = parse_qs(u.query)
        dev = "".join(c for c in q.get("dev", ["x"])[0] if c.isalnum())[:20]
        kind = "".join(c for c in q.get("kind", ["x"])[0] if c.isalnum() or c == "-")[:20]
        name = "%s-%s-%s-%s.json" % (time.strftime("%Y%m%d-%H%M%S"), dev, kind, "https" if isinstance(self.connection, ssl.SSLSocket) else "http")
        with open(os.path.join(RES, name), "wb") as f:
            f.write(body)
        print("저장:", name, len(body), "bytes", flush=True)
        self._send(200, b"ok")

def main():
    os.makedirs(RES, exist_ok=True)
    http = ThreadingHTTPServer(("0.0.0.0", 8770), H)
    threading.Thread(target=http.serve_forever, daemon=True).start()
    cert = os.path.join(ROOT, "cert")
    if os.path.exists(os.path.join(cert, "cert.pem")):
        https = ThreadingHTTPServer(("0.0.0.0", 8771), H)
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(os.path.join(cert, "cert.pem"), os.path.join(cert, "key.pem"))
        https.socket = ctx.wrap_socket(https.socket, server_side=True)
        threading.Thread(target=https.serve_forever, daemon=True).start()
    print("serving", PUB, "on :8770 (http)", flush=True)
    while True:
        time.sleep(3600)

if __name__ == "__main__":
    main()
