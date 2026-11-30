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


def lab_head(pre_css=True):
    return '<link rel="stylesheet" href="{pre}assets/lab.css">' if pre_css else ""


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
{lab_head()}
<section class="page-head"><div class="wrap"><p class="eyebrow">Prototype</p><h1>The brain</h1>
<p class="lead">One engine that knows Rhode Island's state and municipal services. It powers Ask, the Desk and Insights.</p></div></section>

<section class="band"><div class="wrap lab-grid">
  <div>
    <h2>A closed world</h2>
    <p>The brain answers only from the approved sources below: the Governor's office, {sum(s["kind"] == "agency" for s in reg["sources"])} state agencies, RI.gov's agency directory, 211, Providence 311, all 39 cities and towns, and answers approved by Constituent Services staff. It never searches the general web.</p>
    <p>Every answer shows where it came from. If the brain isn't confident, it says so and hands the question to a person.</p>
    <p class="lab-note"><strong>Not in the brain:</strong> the general web, news, social media, non-public agency documents, real resident messages, and anything political.</p>
    <p class="lab-note"><strong>This version (Layer A)</strong> uses no AI model. It finds the best passages from the sources and shows them as they are. A later version can have AI write the answer from the same passages, with the same sources shown.</p>
  </div>
  <div class="lab-panel">
    <h2 class="lab-h">Try it</h2>
    <form id="brain-try" class="brain-try" role="search">
      <label for="brain-q">Ask the brain a question</label>
      <div class="brain-row"><input id="brain-q" type="search" autocomplete="off" placeholder="e.g. How do I apply for SNAP?"><button class="btn btn-green" type="submit">Search</button></div>
    </form>
    <p class="lab-examples">Try: <button type="button" class="chip">I lost my job</button><button type="button" class="chip">pothole on my street in Warwick</button><button type="button" class="chip">renew my driver's license</button><button type="button" class="chip">invite the Governor to our event</button></p>
    <div id="brain-out" class="brain-out" aria-live="polite"></div>
    <p class="lab-meta" id="brain-meta">Loading the index…</p>
  </div>
</div></section>

<section class="band band-alt"><div class="wrap">
  <h2>What the brain knows</h2>
  <p>{total} sources plus approved answers. <span id="crawl-summary">The web sources haven't been crawled yet, so for now the brain searches this site, the approved answers and a short description of each source.</span></p>
  {"".join(groups)}
  <p class="lab-note">Each source has an owner who keeps it current (to set). The crawl runs on GitHub (brain-crawl) and reads each source's start page plus one level of pages below it, honoring robots.txt.</p>
</div></section>
<script src="{{pre}}assets/brain.js" defer></script>
<script src="{{pre}}assets/brain-page.js" defer></script>
"""


def coming_body(eyebrow, title, lead, points, note):
    lis = "".join(f"<li>{p}</li>" for p in points)
    return f"""
{lab_head()}
<section class="page-head"><div class="wrap"><p class="eyebrow">{eyebrow}</p><h1>{title}</h1>
<p class="lead">{lead}</p></div></section>
<section class="band"><div class="wrap narrow">
  <p class="lab-flag">Coming next. Here's what this page will do.</p>
  <ul class="lab-points">{lis}</ul>
  <p class="lab-note">{note}</p>
  <p><a class="card-cta" href="{{pre}}brain/">See the brain it runs on <span aria-hidden="true">&rarr;</span></a></p>
</div></section>
"""


def build_lab(page):
    page("brain/", "The brain (prototype)", brain_body(),
         desc="Prototype: the closed set of sources behind the Governor's office concierge.")
    page("ask/", "Ask (prototype)", coming_body(
        "Prototype · Listen", "Ask a question",
        "A chat for residents who'd rather ask than browse. Optional: the rest of the site works the same without it.",
        ["Answers right away from the brain, with the source shown on every answer",
         "Points you to the right state agency, your city or town, 211 or 311",
         "Says plainly when it isn't sure, and offers a person instead",
         "\"Talk to a person\" sends your question to the Constituent Services desk",
         "Emergencies go to 911 and a crisis to 988, before anything else",
         "Tells you up front that it's automated"],
        "Prototype: the chat sends nothing anywhere. A question sent to a person shows up in the Desk in your own browser only."),
        desc="Prototype: ask the Governor's office a question.")
    page("desk/", "Desk (prototype)", coming_body(
        "Prototype · Respond and analyze", "Service desk and insights",
        "The staff tool for the Public Engagement team. Two sections: the Service desk, where every request gets a real reply, and Insights.",
        ["<strong>Service desk:</strong> one queue for forms, chat hand-offs, calls and email, each with an owner, a status and a reply",
         "The brain drafts each reply with its sources; staff edit and approve",
         "Route it: answer, refer to an agency, or refer to a city, town or 211, with a named contact",
         "Log a phone call, and ask the brain anything while on the call",
         "<strong>Insights:</strong> the three numbers (volume, time to respond, satisfaction)",
         "What people ask about by topic and town, and what the brain couldn't answer"],
        "Prototype: made-up sample requests only. Anything you do is saved in your own browser."),
        desc="Prototype: the Public Engagement service desk and insights.")
