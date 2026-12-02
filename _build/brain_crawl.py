#!/usr/bin/env python3
"""Build brain/index.json: the passages the brain searches, from the approved sources only.

Run from the repo root:
  python3 _build/brain_crawl.py --local   # this site + approved answers + source cards (no network)
  python3 _build/brain_crawl.py           # also crawl every "web" source in brain/sources.json

The full crawl runs in the GitHub Action "brain-crawl" (the build workspace can't reach
ri.gov sites). It fetches each source's start page plus links one level down on the same
site, up to the source's max_pages, honoring robots.txt. Nothing outside brain/sources.json
is ever fetched: links to other sites are dropped, not followed.

Writes:
  brain/index.json         passages: {id, src, title, url, text}
  brain/crawl-report.json  per source: pages fetched, passages, errors (shown on /brain/)

Standard library only, so the Action needs no installs.
"""
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BRAIN = ROOT / "brain"
UA = "RI-Governor-Concierge-Prototype/0.1 (+https://helena-website.github.io/governor-site/brain/)"
TIMEOUT = 20
PAUSE = 0.5  # seconds between requests to the same site
WORDS_PER_PASSAGE = 110
MIN_WORDS = 12
SKIP_EXT = re.compile(r"\.(pdf|docx?|xlsx?|pptx?|zip|jpe?g|png|gif|svg|webp|mp3|mp4|ics)(\?|$)", re.I)

# This site's own pages, read from the built HTML (no network).
LOCAL_PAGES = ["index.html", "about/index.html", "how-can-we-help/index.html",
               "how-can-we-help/invite-the-governor/index.html", "get-involved/index.html",
               "get-involved/share-an-idea/index.html", "get-involved/join-the-team/index.html",
               "get-involved/boards-and-commissions/index.html"]


class TextAndLinks(HTMLParser):
    """Visible main text, title and links. Skips scripts, styles, nav, header, footer, forms."""
    SKIP = {"script", "style", "noscript", "nav", "header", "footer", "form", "svg", "select", "template", "aside"}
    BLOCK = {"p", "li", "h1", "h2", "h3", "h4", "h5", "h6", "td", "th", "div", "section", "article", "br", "dt", "dd"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.skip = 0
        self.title = ""
        self.in_title = False
        self.parts = []
        self.links = []  # (href, link text)
        self.cur = None

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.skip += 1
        if tag == "title":
            self.in_title = True
        if tag == "a":
            href = dict(attrs).get("href")
            if href:
                self.cur = [href, ""]
                self.links.append(self.cur)
        if tag in self.BLOCK:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in self.SKIP and self.skip:
            self.skip -= 1
        if tag == "title":
            self.in_title = False
        if tag == "a":
            self.cur = None
        if tag in self.BLOCK:
            self.parts.append("\n")

    def handle_data(self, data):
        if self.cur is not None:
            self.cur[1] += data
        if self.in_title:
            self.title += data
        elif not self.skip:
            self.parts.append(data)

    def text(self):
        lines = [clean_line(l) for l in "".join(self.parts).split("\n")]
        return "\n".join(l for l in lines if l)


# Widget and menu leftovers that town CMSs put in the page text and titles.
JUNK = re.compile(r"(Arrow (Left|Right)|Slideshow (Left|Right) Arrow|Facebook|Twitter|Instagram|YouTube|LinkedIn|Phone|Email Page|"
                  r"CivicEngage|Skip to Main Content|Create a Website Account|Sign In|Search|Close|Loading|Print|Share)", re.I)


def clean_line(l):
    l = l.replace("\ufffd", " ")
    l = re.sub(r"(\.\s){3,}\.?", " ", l)       # ". . . . ." dividers
    l = re.sub(r"\s+", " ", l).strip()
    if l and len(JUNK.sub("", l).strip(" |•-")) < 2:  # a line that is nothing but widget words
        return ""
    return l


def parse(html):
    p = TextAndLinks()
    try:
        p.feed(html)
    except Exception:  # malformed HTML: keep what was parsed
        pass
    return p


def passages(text, title):
    """Split page text into passages of about WORDS_PER_PASSAGE words, on line boundaries."""
    out, cur, n = [], [], 0
    for line in text.split("\n"):
        w = len(line.split())
        if n and n + w > WORDS_PER_PASSAGE:
            out.append(" ".join(cur))
            cur, n = [], 0
        cur.append(line)
        n += w
    if cur:
        out.append(" ".join(cur))
    return [p for p in out if len(p.split()) >= MIN_WORDS]


def clean_title(t, fallback):
    t = re.sub(r"\s+", " ", t or "").strip()
    t = re.split(r"Arrow ?Left|Facebook|Slideshow", t)[0].strip(" |•-")  # town CMS widget text glued onto titles
    return t[:140] or fallback


def is_home(url):
    return urllib.parse.urlsplit(url).path.strip("/") in ("", "index.html", "index.php", "home")


def add(index, src, title, url, text):
    for i, chunk in enumerate(passages(text, title)):
        e = {"id": f"{src}:{len(index)}", "src": src, "title": title, "url": url, "text": chunk}
        if is_home(url):
            e["home"] = True  # search ranks home pages lower: they mention everything and answer nothing
        index.append(e)


def drop_boilerplate(pages):
    """Lines that repeat on many pages of one site (alert banners, menus, footers) carry no
    answer and swamp search. Drop any line found on 40% or more of a site's pages (4+ pages)."""
    if len(pages) < 4:
        return pages
    seen = {}
    for _, _, text in pages:
        for l in set(text.split("\n")):
            seen[l] = seen.get(l, 0) + 1
    cut = max(2, int(len(pages) * 0.4))
    return [(t, u, "\n".join(l for l in text.split("\n") if seen.get(l, 0) < cut)) for t, u, text in pages]


def ranked(links, prefer):
    """Links whose text or address mentions a preferred word go first, in page order otherwise."""
    if not prefer:
        return links
    hit = lambda l: any(w in (l[0] + " " + l[1]).lower().replace("-", " ") for w in prefer)
    return [l for l in links if hit(l)] + [l for l in links if not hit(l)]


def local_entries(index, sources):
    """This site's pages, the approved answers, and one card per source (so every source,
    including all 39 towns, can be found by name even before a crawl)."""
    base = "../"  # links are relative to /brain/, /ask/ and /desk/, all one level down
    for rel in LOCAL_PAGES:
        p = parse((ROOT / rel).read_text(encoding="utf-8"))
        url = base + rel.replace("index.html", "")
        text = "\n".join(l for l in p.text().split("\n") if not l.startswith(("Prototype for review", "Skip to main content")))
        add(index, "gov-site", clean_title(p.title, "Office of the Governor"), url or base, text)
    for s in sources:
        parts = [f"{s['name']}.", s.get("about", "")]
        if s.get("phone"):
            parts.append(f"Phone: {s['phone']}.")
        if s.get("town"):
            parts.append(f"Residents of {s['town']}, Rhode Island.")
        for l in s.get("links", []):
            parts.append(f"{l['label']}.")
        index.append({"id": f"card:{s['id']}", "src": s["id"], "title": s["name"], "url": s["url"],
                      "text": " ".join(x for x in parts if x), "card": True})
    directory_entries(index)
    answers = json.loads((BRAIN / "answers.json").read_text(encoding="utf-8"))["answers"]
    for a in answers:
        index.append({"id": f"answer:{a['id']}", "src": "answers", "title": a["q"], "url": (a.get("links") or [{}])[0].get("url", ""),
                      "text": a["a"] + " " + " ".join(a.get("alt", [])), "answer": a["id"]})


def directory_entries(index):
    """One passage per agency from brain/agencies.json ("who handles what"), so a question about a
    problem finds the agency that handles it even when no crawled page covers the details."""
    for a in json.loads((BRAIN / "agencies.json").read_text(encoding="utf-8"))["agencies"]:
        helps = a["helps"] + a.get("check", [])
        if not helps:
            continue
        text = f"Who handles what. {a['name']} helps residents with: " + "; ".join(helps) + f". Website: {a['url']}."
        if a.get("phone"):
            text += f" Phone: {a['phone']}."
        index.append({"id": f"dir:{a['id']}", "src": "directory", "title": f"Who handles what: {a['name']}",
                      "url": a["url"], "text": text, "directory": True})


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html"})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        ctype = r.headers.get("Content-Type", "")
        if "html" not in ctype:
            return r.geturl(), None
        raw = r.read(3_000_000)
        charset = r.headers.get_content_charset() or "utf-8"
        return r.geturl(), raw.decode(charset, "replace")


def read_robots(url):
    """Returns (parser or None, note). parser False means the site turns automated readers away.
    Python's RobotFileParser treats a 401/403 on robots.txt as 'disallow everything' without
    saying so; this records which case it was, so the report can tell 'blocked' from 'rules'."""
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            lines = r.read(500_000).decode("utf-8", "replace").splitlines()
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            return False, f"the site refuses automated requests (robots.txt returned HTTP {e.code})"
        return None, f"no robots.txt (HTTP {e.code})"
    except (urllib.error.URLError, OSError, ValueError) as e:
        return None, f"robots.txt unreachable ({getattr(e, 'reason', e)})"
    rp = urllib.robotparser.RobotFileParser()
    rp.parse(lines)
    if not rp.can_fetch(UA, url.rsplit("/", 1)[0] + "/"):
        return False, "robots.txt asks crawlers like this one to stay out"
    return rp, "robots.txt allows it"


def crawl_source(s, index):
    """Start page + same-site links one level down, up to max_pages."""
    rep = {"id": s["id"], "name": s["name"], "url": s["url"], "pages": 0, "passages": 0, "errors": []}
    start = s["url"]
    host = urllib.parse.urlsplit(start).netloc
    robots, rep["robots"] = read_robots(f"{urllib.parse.urlsplit(start).scheme}://{host}/robots.txt")
    if robots is False:
        rep["errors"].append(f"blocked: {rep['robots']}")
        rep["ok"], rep["passages"] = False, 0
        return rep
    queue = [(start, 0)] + [(l["url"], 1) for l in s.get("links", [])]
    seen, before, pages = set(), len(index), []
    max_pages, depth, pause = s.get("max_pages", 10), s.get("depth", 1), s.get("pause", PAUSE)
    prefer = [w.lower() for w in s.get("prefer", [])]
    while queue and rep["pages"] < max_pages:
        url, d = queue.pop(0)
        url = urllib.parse.urldefrag(url)[0]
        if url in seen or SKIP_EXT.search(url):
            continue
        seen.add(url)
        if robots is not None and not robots.can_fetch(UA, url):
            rep["errors"].append(f"robots.txt disallows {url}")
            continue
        try:
            final, html = fetch(url)
        except (urllib.error.URLError, OSError, ValueError) as e:
            rep["errors"].append(f"{url}: {getattr(e, 'reason', e)}"[:200])
            continue
        finally:
            time.sleep(pause)
        if html is None:
            continue
        rep["pages"] += 1
        if rep["pages"] == 1:
            rep["final_url"] = final
            host = urllib.parse.urlsplit(final).netloc or host  # follow a redirect to the site's real host
        p = parse(html)
        pages.append((clean_title(p.title, s["name"]), final, p.text()))
        if d < depth:
            for href, _ in ranked(p.links, prefer):
                nxt = urllib.parse.urljoin(final, href)
                parts = urllib.parse.urlsplit(nxt)
                if parts.scheme in ("http", "https") and parts.netloc == host:
                    queue.append((nxt, d + 1))
    for title, url, text in drop_boilerplate(pages):
        add(index, s["id"], title, url, text)
    rep["passages"] = len(index) - before
    rep["ok"] = rep["pages"] > 0
    return rep


def main():
    local_only = "--local" in sys.argv
    reg = json.loads((BRAIN / "sources.json").read_text(encoding="utf-8"))
    sources = reg["sources"]
    index, report = [], []
    local_entries(index, sources)
    if not local_only:
        for s in sources:
            if s.get("crawl") != "web":
                continue
            rep = crawl_source(s, index)
            report.append(rep)
            print(f"{'ok ' if rep['ok'] else 'ERR'} {s['id']}: {rep['pages']} pages, {rep['passages']} passages")
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
    (BRAIN / "index.json").write_text(json.dumps({"built": now, "mode": "local" if local_only else "crawl",
                                                  "passages": index}, ensure_ascii=False, separators=(",", ":")) + "\n",
                                      encoding="utf-8")
    if not local_only:
        (BRAIN / "crawl-report.json").write_text(json.dumps({"crawled": now, "sources": report}, indent=1,
                                                            ensure_ascii=False) + "\n", encoding="utf-8")
    failed = [r["id"] for r in report if not r["ok"]]
    print(f"wrote brain/index.json: {len(index)} passages ({'local only' if local_only else f'{len(report)} sources crawled, {len(failed)} failed'})")
    if failed:
        print("failed:", ", ".join(failed))


if __name__ == "__main__":
    main()
