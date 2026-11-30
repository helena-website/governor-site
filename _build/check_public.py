#!/usr/bin/env python3
"""Check that the public pages are unchanged apart from the prototype links.

The concierge prototype (Ask, Brain, Desk) must not change the public site. This script
hashes every public page with the prototype links removed and compares against
_build/public-baseline.sha256 (taken from main before the prototype work).

  python3 _build/check_public.py            # check, exit 1 on any difference
  python3 _build/check_public.py --update   # re-record the baseline after an approved public change
"""
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = ROOT / "_build" / "public-baseline.sha256"
PUBLIC = ["index.html", "404.html", "about/index.html", "how-can-we-help/index.html",
          "how-can-we-help/invite-the-governor/index.html", "news/index.html",
          "news/sample-press-release/index.html", "news/sample-executive-order/index.html",
          "news/sample-transmittal-message/index.html", "get-involved/index.html",
          "get-involved/share-an-idea/index.html", "get-involved/join-the-team/index.html",
          "get-involved/boards-and-commissions/index.html"]
BAR = re.compile(r'<nav class="proto-links".*?</nav>', re.S)


def digest(rel):
    html = (ROOT / rel).read_text(encoding="utf-8")
    return hashlib.sha256(BAR.sub("", html).encode()).hexdigest()


def main():
    now = {rel: digest(rel) for rel in PUBLIC}
    if "--update" in sys.argv:
        BASE.write_text("".join(f"{h}  {rel}\n" for rel, h in now.items()))
        print(f"baseline updated for {len(now)} pages")
        return 0
    base = dict(reversed(line.split("  ", 1)) for line in BASE.read_text().splitlines())
    bad = [rel for rel in PUBLIC if base.get(rel) != now[rel]]
    for rel in bad:
        print("CHANGED:", rel)
    print("public pages unchanged" if not bad else f"{len(bad)} public page(s) changed")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
