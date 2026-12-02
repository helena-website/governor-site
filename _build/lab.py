"""Concierge prototype pages: Ask, Brain, Desk. Called from build.py.

These pages are prototypes for review, linked only from the prototype strip at the top of
every page. They are not part of the proposed public site design.
"""
import json
from html import escape as esc
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

KIND_LABEL = [("governor", "Governor's office"), ("agency", "State agencies"),
              ("directory", "Statewide directory"), ("partner", "Other front doors: 211 and 311"),
              ("town", "Cities and towns (all 39)")]


def lab_page(proto_links, path, title, name, sub, body, desc="", scripts=(), cls="", head=""):
    """A prototype space (Ask, Brain, Desk). Shares only the yellow prototype strip with the
    site. No site header, nav or footer: each space is its own experiment."""
    pre = "../" * path.count("/")
    js = "".join(f'\n<script src="{pre}assets/{j}" defer></script>' for j in scripts)
    html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>{esc(title)} (prototype)</title>
<meta name="description" content="{esc(desc)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@600;800&family=Montserrat:wght@400;500;700;800&display=swap">
<link rel="icon" type="image/svg+xml" href="{pre}assets/logo-on-white.svg">
<link rel="stylesheet" href="{pre}assets/site.css">
<link rel="stylesheet" href="{pre}assets/lab.css">{head}{js}
</head>
<body class="lab {cls}">
<a class="skip" href="#main">Skip to main content</a>

<section class="proto-banner" aria-label="Prototype notice">
  <div class="wrap"><strong>Prototype for review.</strong> Not an official State of Rhode Island website.{proto_links(path, pre)}</div>
</section>

<header class="lab-top">
  <div class="wrap"><h1>{esc(name)}</h1><p>{sub}</p></div>
</header>

<main id="main" tabindex="-1" class="lab-main">
{body.replace("{pre}", pre)}
</main>
</body>
</html>
"""
    out = ROOT / path / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html, encoding="utf-8")


def brain_body():
    reg = json.loads((ROOT / "brain" / "sources.json").read_text(encoding="utf-8"))
    answers = json.loads((ROOT / "brain" / "answers.json").read_text(encoding="utf-8"))["answers"]
    groups = []
    for kind, label in KIND_LABEL:
        rows = [s for s in reg["sources"] if s["kind"] == kind]
        items = "".join(
            f'<li data-src="{esc(s["id"])}"><a href="{esc(s["url"])}">{esc(s["name"])}</a>'
            f'<span class="src-status{" ok" if s.get("crawl") == "local" else ""}" data-status-for="{esc(s["id"])}">{"Read from this site" if s.get("crawl") == "local" else "Not crawled yet"}</span>'
            f'<span class="src-about">{esc(s.get("about", ""))}</span></li>' for s in rows)
        groups.append(f'<details class="src-group"{" open" if kind != "town" else ""}><summary><h3>{label}</h3>'
                      f'<span class="src-count">{len(rows)}</span></summary><ul class="src-list">{items}</ul></details>')
    groups.append(f'<details class="src-group"><summary><h3>Approved answers</h3><span class="src-count">{len(answers)}</span></summary>'
                  '<p class="lab-note">Written or approved by Constituent Services staff. In the prototype these are drafts for review, '
                  'standing in for the internal guidance in the plan. Replies staff approve in the Desk can be added.</p>'
                  '<ul class="src-list">' + "".join(f'<li><strong>{esc(a["q"])}</strong><span class="src-about">{esc(a["a"])}</span></li>' for a in answers)
                  + '</ul></details>')
    total = len(reg["sources"])
    return f"""
<section class="band"><div class="wrap narrow">
    <h2>A closed world</h2>
    <p>The brain answers only from the approved sources below: the Governor's office, {sum(s["kind"] == "agency" for s in reg["sources"])} state agencies, RI.gov's agency directory, 211, Providence 311, all 39 cities and towns, and answers approved by Constituent Services staff. It never searches the general web.</p>
    <p>Every answer shows where it came from. If the brain isn't confident, it says so and hands the question to a person.</p>
    <p class="lab-note"><strong>Not in the brain:</strong> the general web, news, social media, non-public agency documents, real resident messages, and anything political.</p>
    <p class="lab-note">To try it, use <a href="{{pre}}ask/">Ask</a>. <strong>This version (Layer A)</strong> uses no AI model. It finds the best passages from the sources and shows them as they are. A later version can have AI write the answer from the same passages, with the same sources shown.</p>
</div></section>

<section class="band band-alt"><div class="wrap">
  <h2>What the brain knows</h2>
  <p>{total} sources plus approved answers. <span id="crawl-summary">The web sources haven't been crawled yet, so for now the brain searches this site, the approved answers and a short description of each source.</span></p>
  <p class="lab-meta" id="brain-meta">Loading the index…</p>
  {"".join(groups)}
  <p class="lab-note">Each source has an owner who keeps it current (to set). The crawl runs on GitHub (brain-crawl) and reads each source's start page plus one level of pages below it, honoring robots.txt.</p>
</div></section>
"""


def coming_body(points, note):
    lis = "".join(f"<li>{p}</li>" for p in points)
    return f"""
<section class="band"><div class="wrap narrow">
  <p class="lab-flag">Coming next. Here's what this page will do.</p>
  <ul class="lab-points">{lis}</ul>
  <p class="lab-note">{note}</p>
  </div></section>
"""


# The Worker that writes AI answers (_worker/). Empty means search mode (Layer A) only.
ASK_ENDPOINT = ""

SPARK = ('<svg class="spark-ico" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2v28M2 16h28M6.1 6.1l19.8 19.8M25.9 6.1 6.1 25.9" '
         'stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>')

STARTERS = [("Lost my job", "I lost my job. What do I do?"), ("Pothole in Warwick", "There's a pothole on my street in Warwick. Who fixes it?"),
            ("Renew a license", "How do I renew my driver's license?"), ("Heating bill help", "Can I get help paying my heating bill?"),
            ("Apply for SNAP", "How do I apply for SNAP?")]


def ask_body():
    starters = "".join(f'<button type="button" class="starter" data-q="{esc(q)}">{esc(label)}</button>' for label, q in STARTERS)
    return f"""
<div class="chat" id="chat">
  <div class="chat-log" id="chat-log" aria-live="polite">
    <div class="chat-empty" id="chat-empty">
      <p class="chat-hello">{SPARK}<span>How can we help you today?</span></p>
    </div>
  </div>
  <div class="chat-dock">
    <form class="chat-compose" id="chat-form">
      <label class="sr" for="chat-q">Ask a question</label>
      <textarea id="chat-q" rows="1" placeholder="Ask about a state or town service…" autocomplete="off"></textarea>
      <div class="compose-bar">
        <span class="compose-mode" id="chat-mode"></span>
        <button type="submit" class="chat-send" aria-label="Send"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      </div>
    </form>
    <div class="chat-starters">{starters}</div>
    <p class="chat-foot">Automated assistant. It answers only from the brain's approved sources and can make mistakes, so check the sources. For an emergency, call 911. Prototype: nothing you type is stored.</p>
  </div>
</div>
"""


def build_lab(page, proto_links):
    lab_page(proto_links, "ask/", "Ask a question", "Ask a question",
             "Ask about any state or city and town service, in your own words. It answers from <a href=\"../brain/\">the brain</a> only, shows its sources, and hands you to a person when it isn't sure.",
             ask_body(), desc="Prototype: ask the Governor's office a question.",
             scripts=("brain.js", "ask.js"), cls="lab-ask",
             head=f'\n<meta name="ask-endpoint" content="{esc(ASK_ENDPOINT)}">\n<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&display=swap">')
    lab_page(proto_links, "brain/", "The Brain", "The Brain",
             "The closed set of approved sources that Ask and the Service Desk answer from. No general web.",
             brain_body(), desc="Prototype: the closed set of sources behind the Governor's office concierge.",
             scripts=("brain.js", "brain-page.js"))
    lab_page(proto_links, "desk/", "Service Desk and Insights", "Service Desk and Insights",
             "The staff tool for Constituent Services. Every request in one queue with a real reply, plus insights on what people ask.",
             coming_body(
        ["<strong>Service desk:</strong> one queue for forms, chat hand-offs, calls and email, each with an owner, a status and a reply",
         "The brain drafts each reply with its sources; staff edit and approve",
         "Route it: answer, refer to an agency, or refer to a city, town or 211, with a named contact",
         "Log a phone call, and ask the brain anything while on the call",
         "<strong>Insights:</strong> the three numbers (volume, time to respond, satisfaction)",
         "What people ask about by topic and town, and what the brain couldn't answer"],
        "Prototype: made-up sample requests only. Anything you do is saved in your own browser."),
             desc="Prototype: the Public Engagement service desk and insights.")
