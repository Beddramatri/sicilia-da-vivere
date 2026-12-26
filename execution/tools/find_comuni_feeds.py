"""SOP 01 §4e — Trova i siti dei Comuni con un feed eventi leggibile e PERMESSO da robots.txt.

Scrive architecture/comuni_feeds.json. Uso: python execution/tools/find_comuni_feeds.py  (ogni 2-3 mesi)
"""
from __future__ import annotations

import concurrent.futures as cf
import json
import re
import socket
import sys
import urllib.error
import urllib.request
import urllib.robotparser
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "sync"))
from common import DATA, USER_AGENT, log, slugify, today  # noqa: E402
from comuni_events import FEED_PATH, FEEDS_FILE  # noqa: E402

AGENT = USER_AGENT.split("/")[0]
MAX_CRAWL_DELAY = 10


def hosts(comune: dict) -> list[str]:
    parts = slugify(comune["name"]).split("-")
    names = dict.fromkeys(["".join(parts), "-".join(parts)])
    out = []
    for n in names:
        for pre in ("www.", ""):
            h = f"{pre}comune.{n}.{(comune['provincia'] or '').lower()}.it"
            try:
                socket.getaddrinfo(h, 443)
                out.append(h)
            except OSError:
                pass
    return out


def get(url: str) -> str:
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=10) as r:
        return r.read(1_500_000).decode("utf-8", "replace")


def robots(host: str) -> tuple[bool, float]:
    """(permesso, pausa). 404/410 = nessuna regola; ogni altro errore = non permesso (prudenza)."""
    rp = urllib.robotparser.RobotFileParser()
    try:
        rp.parse(get(f"https://{host}/robots.txt").splitlines())
    except urllib.error.HTTPError as e:
        return e.code in (404, 410), 0
    except Exception:  # noqa: BLE001
        return False, 0
    urls = [f"https://{host}{FEED_PATH}", f"https://{host}/vivere-il-comune/eventi/x/", f"https://{host}/evento/x/"]
    delay = float(rp.crawl_delay(AGENT) or 0)
    return all(rp.can_fetch(AGENT, u) for u in urls) and delay <= MAX_CRAWL_DELAY, delay


def check(comune: dict) -> tuple[str, dict | None]:
    why = "sito non trovato"
    for h in hosts(comune):
        ok, delay = robots(h)
        if not ok:
            return "robots.txt non lo permette o non leggibile", None
        try:
            x = get(f"https://{h}{FEED_PATH}")
        except Exception:  # noqa: BLE001
            why = "feed assente"
            continue
        if "<rss" in x[:600] and re.search(r"<item>.*?<link>[^<]*/event[io]/", x, re.S):
            return "ok", {"comune_id": comune["id"], "host": h, "crawl_delay": delay}
        why = "nessun evento nel feed"
    return why, None


def main() -> int:
    comuni = json.loads((DATA / "comuni.json").read_text(encoding="utf-8"))
    with cf.ThreadPoolExecutor(32) as ex:
        res = list(ex.map(check, comuni))
    sites = sorted((s for _, s in res if s), key=lambda s: s["comune_id"])
    log(f"{len(sites)} siti utilizzabili su {len(comuni)} · {dict(Counter(w for w, _ in res))}")
    if len(sites) < 50:
        log("ERRORE: troppo pochi siti (rete?). Elenco NON aggiornato.")
        return 1
    FEEDS_FILE.write_text(json.dumps({"_nota": "Generato da execution/tools/find_comuni_feeds.py (SOP 01 §4e). Non modificare a mano.",
                                      "checked_at": today().isoformat(), "sites": sites}, ensure_ascii=False, indent=1), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
