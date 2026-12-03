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
    directory = directory_table()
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
{directory}
"""


def directory_table():
    """Idea 1 (12/2): "Who handles what". One row per agency with the common problems it helps with,
    taken from the agency's own website. The same rows are searchable passages in the brain."""
    data = json.loads((ROOT / "brain" / "agencies.json").read_text(encoding="utf-8"))
    rows = []
    for a in data["agencies"]:
        helps = "".join(f"<li>{esc(h)}</li>" for h in a.get("helps", []))
        helps += "".join(f'<li class="dir-check">{esc(h)} <span>to check</span></li>' for h in a.get("check", []))
        phone = esc(a.get("phone") or "")
        rows.append(f'<tr><th scope="row"><a href="{esc(a["url"])}">{esc(a["name"])}</a></th>'
                    f'<td><ul>{helps}</ul></td><td class="dir-phone">{phone}</td></tr>')
    return f"""
<section class="band" id="directory"><div class="wrap">
  <h2>Who handles what</h2>
  <p>The office's agency directory: {len(rows)} agencies and the common problems each one helps residents with, taken from the agency's own website. Ask and the Desk use it to point residents to the right office, even when no other source has the details.</p>
  <p class="lab-note">Items marked <em>to check</em> are duties we expect but couldn't confirm on the agency's site yet. Edit <code>brain/agencies.json</code> to change the list.</p>
  <div class="dir-wrap"><table class="dir-table">
    <colgroup><col class="c-a"><col class="c-h"><col class="c-p"></colgroup>
    <thead><tr><th scope="col">Agency</th><th scope="col">Common areas they help with</th><th scope="col">Phone</th></tr></thead>
    <tbody>{"".join(rows)}</tbody>
  </table></div>
</div></section>
"""


# Desk use cases: (name, how the desk handles it, value). Draft for Scott's review, 12/2.
USE_CASES = [
    ("One queue for every channel",
     "Web form messages, Ask hand-offs, phone calls, email, mail and walk-ins all land in one list, each with an owner and a status.",
     "Nothing gets lost in an inbox or on a sticky note, and anyone on the team can see what's open."),
    ("AI triage",
     "When a request arrives, the desk suggests a topic, the agency, the city or town, an urgency level and who should own it. Staff confirm or change it.",
     "Requests reach the right person faster, without someone hand-sorting every message."),
    ("AI-drafted replies, approved by staff",
     "For each request the brain drafts a reply from the approved sources, with citations. Staff edit and send it. Nothing goes out without a person.",
     "Faster, consistent and accurate answers, with the time saved going to the hard cases."),
    ("Warm referrals to agencies, towns and 211",
     "Refer a case to a named liaison at an agency, a city or town, or 211. The desk keeps it open until the liaison reports back.",
     "Residents aren't just handed a phone number, and the office can show the issue actually got resolved."),
    ("Phone calls, logged live",
     "Staff log a call while they're on it, with an \"Ask the brain\" panel beside the call notes for quick answers.",
     "More questions answered on the first call, and phone work counts in the numbers."),
    ("Constituent history",
     "Opening a request shows that person's earlier requests and how each one was resolved.",
     "Staff have context right away, and residents don't have to repeat themselves."),
    ("Status, response clock and follow-ups",
     "Every request shows how long it has waited. The desk flags anything near the response target and reminds owners about follow-ups.",
     "Nobody waits too long, and the office can meet a published response standard."),
    ("Special requests routed to the right team",
     "Citations, proclamations and invitations to the Governor go to their own queues: scheduling, citations and so on.",
     "Constituent Services stays focused on problems, and these requests still get tracked."),
    ("Escalation flags",
     "Flag cases that are urgent, sensitive, involve an elected official or the press, or need the Governor's attention. Flagged cases go to senior staff.",
     "The right people see the right cases early, before anything is a surprise."),
    ("Approved replies teach the brain",
     "When staff send a good reply to a common question, they can add it to the brain's approved answers in one click.",
     "Ask and the drafts get better every week, from the team's real work."),
    ("Insights",
     "Live view of the three numbers (volume, time to respond, satisfaction), what people ask about by topic and town, and what the brain couldn't answer.",
     "Leadership sees what Rhode Islanders need, where agencies are falling short, and where to fix the website or the brain."),
    ("Privacy and access",
     "Sign-in with helenatransition.com accounts, access by role, an audit trail of who did what, and only the personal details needed.",
     "Resident information is protected and the office can show it handles it responsibly."),
]


def desk_body():
    items = "".join(
        f'<li class="uc"><h3><span class="uc-n">{i}</span>{esc(n)}</h3><p><strong>How it works:</strong> {how}</p><p><strong>Value:</strong> {esc(val)}</p></li>'
        for i, (n, how, val) in enumerate(USE_CASES, 1))
    return f"""
<section class="band desk-uc-band"><div class="wrap">
  <details class="desk-uc">
    <summary><h2>What the desk does</h2><span class="uc-count">{len(USE_CASES)} use cases</span></summary>
    <p class="lab-note">Draft for review. Each use case says how the desk handles it and the value it adds.</p>
    <ol class="uc-list">{items}</ol>
  </details>
</div></section>

<section class="band band-alt desk-band"><div class="wrap">
  <div class="desk-head"><h2>Service desk</h2><p class="lab-note">Problems from the website form, Ask and the phone line. Open for the prototype, so anyone can look around and try it. Test data only. Phone numbers and emails are partly hidden.</p></div>
  <form class="desk-gate" id="desk-gate" hidden>
    <p><strong>Staff only.</strong> Enter the desk passcode.</p>
    <div class="gate-row"><label class="sr" for="desk-key">Passcode</label><input id="desk-key" type="password" autocomplete="current-password" required>
    <button class="btn btn-blue" type="submit">Open desk</button></div>
    <p class="gate-err" id="desk-err" role="alert" hidden></p>
  </form>
  <div class="desk-app" id="desk-app" data-endpoint="{ASK_ENDPOINT}" hidden>
    <div class="desk-metrics">
      <div class="m-period" role="group" aria-label="Period"><button type="button" data-p="today">Today</button><button type="button" data-p="month">This month</button><button type="button" data-p="all" class="is-on">All time</button></div>
      <label class="m-tests"><input type="checkbox" id="m-tests" checked> Include test data</label>
      <div class="m-cards">
        <div class="m-card"><p class="m-k">1 · Volume</p><p class="m-v" id="m-vol">–</p><p class="m-s" id="m-vol-s"></p></div>
        <div class="m-card"><p class="m-k">2 · Time to respond</p><p class="m-v" id="m-ttr">–</p><p class="m-s" id="m-ttr-s"></p></div>
        <div class="m-card"><p class="m-k">3 · Satisfaction</p><p class="m-v" id="m-sat">–</p><p class="m-s" id="m-sat-s"></p></div>
      </div>
    </div>
    <div class="desk-ring" id="desk-ring" hidden></div>
    <div class="desk-bar">
      <label class="desk-filter">Show <select id="desk-view"><option value="open">Open</option><option value="all">All</option><option value="done">Responded and closed</option></select></label>
      <label class="desk-filter">Type <select id="desk-ch"><option value="">Calls and messages</option><option>Call</option><option>Message</option></select></label>
      <label class="desk-filter">Urgency <select id="desk-urg"><option value="">All</option><option>High</option><option>Medium</option><option>Low</option></select></label>
      <span class="desk-count" id="desk-count"></span>
      <span class="desk-right"><button type="button" class="desk-btn" id="desk-sim">Simulate a call</button>
      <button type="button" class="desk-btn" id="desk-refresh">Refresh</button>
      <button type="button" class="desk-link" id="desk-me"></button>
      <button type="button" class="desk-btn" id="desk-out">Lock</button></span>
    </div>
    <div class="desk-panes">
      <ul class="desk-list" id="desk-list" aria-label="Problems"></ul>
      <article class="desk-detail" id="desk-detail" aria-live="polite"><p class="desk-empty">Select a problem to see the details.</p></article>
    </div>
  </div>
  <dialog class="sim" id="sim" aria-labelledby="sim-h">
    <div class="sim-head"><h2 id="sim-h">Simulate an inbound call</h2><button type="button" class="sim-x" aria-label="Close">&times;</button></div>
    <p class="lab-note">Plays the phone line's real script. You answer as the caller. The call lands in the desk exactly like a real one.</p>
    <div class="sim-log" id="sim-log"></div>
    <form class="sim-form" id="sim-form"></form>
  </dialog>
</div></section>
"""


# The Worker that writes AI answers (_worker/). Empty means search mode (Layer A) only.
ASK_ENDPOINT = "https://governor-concierge.governor-concierge-worker.workers.dev"

SEAL = '<img class="seal" src="{pre}assets/logo-on-white.svg" alt="" width="40" height="41">'

STARTERS = [("Lost my job", "I lost my job. What do I do?"), ("Pothole in Warwick", "There's a pothole on my street in Warwick. Who fixes it?"),
            ("Renew a license", "How do I renew my driver's license?"), ("Heating bill help", "Can I get help paying my heating bill?"),
            ("Apply for SNAP", "How do I apply for SNAP?")]


def more_dialog():
    """'Tell us more' after a Good/Okay/Bad rating (12/2, modeled on Claude's Send feedback box)."""
    return """<dialog class="more" id="more" aria-labelledby="more-h">
  <form method="dialog" class="more-form" id="more-form">
    <div class="more-head"><h2 id="more-h">Tell us more</h2><button type="button" class="more-x" aria-label="Close">&times;</button></div>
    <p class="more-sub">Help us serve Rhode Islanders better. Tell us where we fell short, or what we got right.</p>
    <label class="sr-only" for="more-text">Your feedback</label>
    <textarea id="more-text" name="text" rows="5" maxlength="2000"></textarea>
    <p class="more-note">Your words go to the team in the Governor's office that runs this service, along with this chat. Please leave out private details like your Social Security number. If you still need help, use Talk to a person.</p>
    <div class="more-go"><button type="button" class="more-cancel">Cancel</button><button type="submit" class="more-send" disabled>Send</button></div>
  </form>
</dialog>"""


def person_dialog():
    return f"""<section class="person" id="person" aria-labelledby="person-h" hidden>
  <div class="person-head"><h2 id="person-h">Talk to a person</h2><button type="button" class="person-x" aria-label="Close">&times;</button></div>
  <div class="person-call">
    <p><strong>Call Constituent Services</strong> at <a href="tel:+14012222080">(401) 222-2080</a>, Monday to Friday, 8am to 5pm.</p>
    <p class="open-now" id="open-now"><span class="dot" aria-hidden="true"></span><span class="open-txt"></span></p>
  </div>
  <form class="person-form" id="person-form">
    <p class="person-or">Or send us a message. A real person reads every one and gets back to you.</p>
    <div class="pf-row"><label>Name *<input name="name" autocomplete="name" required></label>
    <label>Email *<input name="email" type="email" autocomplete="email" required></label></div>
    <div class="pf-row"><label>Phone<input name="phone" type="tel" autocomplete="tel"></label>
    <label>Your city or town *<input name="town" autocomplete="address-level2" required></label></div>
    <label>What's the problem? *<textarea name="problem" rows="3" required></textarea></label>
    <div class="pf-go"><button type="submit" class="btn-send-person">Submit</button></div>
  </form>
  <div class="person-done" id="person-done" hidden></div>
</section>"""


def ask_body():
    starters = "".join(f'<button type="button" class="starter" data-q="{esc(q)}">{esc(label)}</button>' for label, q in STARTERS)
    return f"""
<div class="chat" id="chat">
  <div class="chat-log" id="chat-log" aria-live="polite">
    <div class="chat-empty" id="chat-empty">
      <p class="chat-hello">{SEAL}<span>How can we help you today?</span></p>
    </div>
  </div>
  <div class="chat-dock">
    <form class="chat-compose" id="chat-form">
      <label class="sr" for="chat-q">Ask a question</label>
      <textarea id="chat-q" rows="1" placeholder="Ask about a state or town service…" autocomplete="off"></textarea>
      <div class="compose-bar">
        <span class="compose-mode" id="chat-mode" hidden></span>
        <button type="submit" class="chat-send" aria-label="Send"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      </div>
    </form>
    <div class="chat-starters">{starters}</div>
    <p class="chat-foot">AI can make mistakes. This chat only uses official Rhode Island state, city and town websites (<a href="{{pre}}brain/">see the list</a>). In an emergency, call 911.</p>
  </div>
</div>
{person_dialog()}
{more_dialog()}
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
             desk_body().replace("{ASK_ENDPOINT}", esc(ASK_ENDPOINT)),
             desc="Prototype: the Public Engagement service desk and insights.", scripts=("brain.js", "desk.js"), cls="lab-desk")
