"""No service worker of ours in a portal's package (P06).

The web build on our own domain has one (scripts/webApp.mjs writes it into dist-web). A portal serves the game
in a frame from its own domain, where a worker could keep an old build in front of the players after an update,
and neither Playgama nor CrazyGames was told about one. The packages are made from dist, which has none; this
is here for the day someone packs dist-web, or adds a worker to the game's own code.
"""
import os
import sys

WORDS = (b"serviceWorker", b"ServiceWorker", b"webmanifest", b"skipWaiting")


def check_no_worker(src):
    found = []
    for root, _, files in os.walk(src):
        for f in sorted(files):
            path = os.path.join(root, f)
            name = os.path.relpath(path, src).replace(os.sep, "/")
            low = f.lower()
            if low.endswith(".webmanifest") or low == "manifest.json" or low in ("sw.js", "service-worker.js"):
                found.append(name)
            elif low.endswith((".js", ".mjs", ".html")):
                with open(path, "rb") as fh:
                    text = fh.read()
                hit = [w.decode() for w in WORDS if w in text]
                if hit:
                    found.append(f"{name} ({', '.join(hit)})")
    if found:
        sys.exit(f"a service worker or a web manifest in {src}/, which must not be in a portal's package: "
                 + "; ".join(found) + ". Pack dist, not dist-web")
