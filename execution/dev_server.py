"""Server di sviluppo locale (SOP 04): serve site/ su / e la cartella data/ del progetto su /data/.
Uso: python execution/dev_server.py [porta]   (default 8080)
"""
import http.server
import sys
from functools import partial
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE, DATA = ROOT / "site", ROOT / "data"


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".webmanifest": "application/manifest+json", ".json": "application/json",
                      ".js": "text/javascript", ".svg": "image/svg+xml"}

    def translate_path(self, path):
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.startswith("/data/"):
            target = (DATA / clean[len("/data/"):]).resolve()
            return str(target) if str(target).startswith(str(DATA)) else str(DATA / "__forbidden__")
        return super().translate_path(path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("%s\n" % (fmt % args))


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), partial(Handler, directory=str(SITE)))
    print(f"Sicilia da vivere -> http://localhost:{port}/", flush=True)
    srv.serve_forever()
