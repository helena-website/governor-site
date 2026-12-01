#!/usr/bin/env python3
"""Build the governor.ri.gov prototype from one shared header and footer.

Run from the repo root:  python3 _build/build.py
Writes static HTML into the repo root. All links are relative, so the site works at any
address (GitHub Pages test URL now, a CMS later). GitHub Pages does not publish folders
that start with "_", so this script stays private to the repo.

Forms are mock only: they validate and show a confirmation screen, but send nothing.
Each form's routing is noted on the page and in the README.
"""
import re
from html import escape as esc
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = "Governor Helena Foulkes"
OFFICE = {
    "addr": ["Office of the Governor", "82 Smith Street", "Providence, RI 02903"],
    "phone": "(401) 222-2080", "phone_href": "tel:+14012222080",
    "fax": "(401) 222-8096",
}
# Languages offered by the current governor.ri.gov (GTranslate). English is the default.
LANGS = ["en", "es", "pt", "fr", "ht", "zh-CN", "it", "ar"]

NAV = [("about/", "About"), ("how-can-we-help/", "How can we help you"), ("get-involved/", "Get Involved"), ("news/", "News")]

APRA = "https://governor.ri.gov/apra-request"


def page(path, title, body, desc="", forms=False, pre=None, out_file=None):
    depth = path.count("/")
    if pre is None:
        pre = "../" * depth
    home = pre or "./"
    nav = []
    for href, label in NAV:
        cur = ' aria-current="page"' if path.startswith(href) else ""
        nav.append(f'<li><a href="{pre}{href}"{cur}>{label}</a></li>')
    names = {"en": "English", "es": "Spanish (Español)", "pt": "Portuguese (Português)", "fr": "French (Français)",
             "ht": "Haitian Creole (Kreyòl ayisyen)", "zh-CN": "Chinese (中文)", "it": "Italian (Italiano)", "ar": "Arabic (العربية)"}
    hello = {"en": "Hello", "es": "Hola", "pt": "Olá", "fr": "Bonjour", "ht": "Bonjou", "zh-CN": "你好", "it": "Ciao", "ar": "مرحبا"}
    opts = "".join(f'<option value="{l}" lang="{l}" title="{names[l]}">{hello[l]}</option>' for l in LANGS)
    lang_select = (f'<label class="sr" for="lang-select">Translate this page</label>'
                   f'<select id="lang-select" class="lang-select notranslate" translate="no">{opts}</select>')
    nav_html = "\n          ".join(nav)
    full_title = SITE if not title else f"{title} | {SITE}"
    home_cur = ' aria-current="page"' if path == "" else ""
    body = breadcrumbs(body.replace("{pre}", pre).replace("{home}", home), title, home)
    script = f'\n<script src="{pre}assets/forms.js" defer></script>' if forms else ""
    if "data-fillout-id" in body:
        script += '\n<script src="https://server.fillout.com/embed/v1/" defer></script>'
    html = f"""<!doctype html>
<html lang="en" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>{esc(full_title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto+Slab:wght@200..700&family=Work+Sans:wght@300..700&family=Allura&display=swap">
<link rel="icon" type="image/svg+xml" href="{pre}assets/logo-on-white.svg">
<link rel="stylesheet" href="{pre}assets/site.css">
<script src="{pre}assets/site.js" defer></script>{script}
<script src="{pre}assets/translate.js" defer></script>
</head>
<body>
<a class="skip" href="#main">Skip to main content</a>

<section class="proto-banner" aria-label="Prototype notice">
  <div class="wrap"><strong>Prototype for review.</strong> Not an official State of Rhode Island website.</div>
</section>

<header class="top">
  <div class="gov-strip"><div class="wrap">Official State of Rhode Island website</div></div>
  <div class="masthead">
    <div class="wrap mast-row">
      <a class="brand" href="{home}">
        <img src="{pre}assets/logo-on-blue.svg" alt="" width="64" height="66">
        <span class="brand-text"><span class="brand-kicker">State of Rhode Island</span><span class="brand-name">Governor Helena Foulkes</span><span class="brand-sub">Office of the Governor</span></span>
      </a>
      <div class="top-tools">
        {lang_select}
      </div>
    </div>
  </div>
  <div class="navbar">
    <div class="wrap nav-row">
      <a class="nav-home" href="{home}"{home_cur}>{icon("home", "nav-home-ico")}<span class="sr">Home</span></a>
      <nav id="site-nav" class="site-nav" aria-label="Main">
        <ul>
          {nav_html}
        </ul>
      </nav>
      <button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-nav"><span class="menu-ico" aria-hidden="true"></span>Menu</button>
    </div>
  </div>
  <div id="google_translate_element" hidden></div>
</header>

<main id="main" tabindex="-1">
{body}
</main>

<section class="need-help" id="need-help" aria-labelledby="need-help-h">
  <div class="wrap need-grid">
    <div>
      <h2 id="need-help-h">Need help?</h2>
      <p>A real person on our Constituent Services team reads every message and answers every call.</p>
    </div>
    <div class="need-call">
      <p class="need-phone">{icon("phone", "ico ico-sm")}<a href="{OFFICE["phone_href"]}">{OFFICE["phone"]}</a></p>
      <p>{HOURS}</p>
      <p class="need-tell"><a class="card-cta" href="{pre}how-can-we-help/#problem">Send us a message <span aria-hidden="true">&rarr;</span></a></p>
    </div>
  </div>
  <a class="help-fab" href="#need-help">Need help?</a>
</section>

<footer class="foot">
  <div class="wrap foot-grid">
    <div class="foot-brand">
      <img src="{pre}assets/logo-on-blue.svg" alt="" width="64" height="66">
      <p class="foot-office">{"<br>".join(OFFICE["addr"])}</p>
      <p>Phone: <a href="{OFFICE["phone_href"]}">{OFFICE["phone"]}</a><br>Fax: {OFFICE["fax"]}</p>
      <p><a class="foot-cta" href="{pre}how-can-we-help/">How can we help you?</a></p>
    </div>
    <div>
      <h2 class="foot-h">Related sites</h2>
      <ul>
        <li><a href="https://www.employri.org/">RI Jobs</a></li>
        <li><a href="https://www.ri.gov/">RI.gov</a></li>
        <li><a href="https://www.ri.gov/guide/">State Agencies (A-Z)</a></li>
        <li><a href="{APRA}">APRA Request</a></li>
      </ul>
    </div>
    <div>
      <h2 class="foot-h">Follow</h2>
      <ul class="social">
        <li>Facebook <span class="ph">handle TBD</span></li>
        <li>Instagram <span class="ph">handle TBD</span></li>
        <li>X <span class="ph">handle TBD</span></li>
      </ul>
    </div>
    <div class="foot-sub">
      <h2 class="foot-sub-h" id="sub-h">Get updates from Governor Foulkes</h2>
      <form class="sub-form" id="sub-form" novalidate aria-labelledby="sub-h">
        <p>News and ways to get involved.</p>
        <label for="sub-name">Your name</label>
        <input type="text" id="sub-name" name="name" autocomplete="name" required>
        <label for="sub-email">Email</label>
        <input type="email" id="sub-email" name="email" autocomplete="email" required>
        <p class="sub-err" id="sub-err" role="alert" hidden></p>
        <button class="btn btn-ghost" type="submit">Sign me up</button>
      </form>
      <div class="sub-done" id="sub-done" tabindex="-1" hidden>
        <p class="sub-thanks">Thanks, <span class="sub-name"></span>. You're on the list.</p>
        <p class="sub-note">Prototype: nothing was sent. In production this adds you to the Governor's email list.</p>
      </div>
    </div>
  </div>
  <div class="wrap foot-legal">
    <p><a href="https://www.ri.gov/policies/">Accessibility, data, and privacy policies</a></p>
  </div>
</footer>
</body>
</html>
"""
    out = ROOT / out_file if out_file else ROOT / path / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html, encoding="utf-8")
    print("wrote", out.relative_to(ROOT))


def breadcrumbs(body, title, home):
    """Turn the page-head eyebrow into a Quahog-style breadcrumb: Home » Section » This page.
    A "Section · Type" eyebrow (news items) keeps the type as a tag under the breadcrumb."""
    m = re.search(r'<section class="page-head"><div class="wrap">(?:<p class="eyebrow">(.*?)</p>)?', body)
    if not m or not title:
        return body
    eb = m.group(1) or ""
    items = [f'<li><a href="{home}">Home</a></li>']
    items += [f"<li>{a}</li>" for a in re.findall(r'<a href="[^"]*">[^<]*</a>', eb)]
    items.append(f'<li aria-current="page">{title}</li>')
    tag = f'<p class="tag">{eb.split("·", 1)[1].strip()}</p>' if "·" in eb else ""
    crumb = f'<nav class="crumbs" aria-label="Breadcrumb"><ol>{"".join(items)}</ol></nav>'
    return body[:m.start()] + f'<section class="page-head"><div class="wrap">{crumb}{tag}' + body[m.end():]


# ---------- form helpers (static HTML, mock submit in assets/forms.js) ----------

def field(fid, label, kind="text", req=False, hint="", options=None, auto="", full=False, accept="", multiple=False):
    req_attr = " required" if req else ""
    star = ' <span class="req" aria-hidden="true">*</span><span class="sr">(required)</span>' if req else ' <span class="opt">(optional)</span>'
    hint_id = f"{fid}-hint" if hint else ""
    desc = f' aria-describedby="{hint_id}"' if hint else ""
    hint_html = f'<p class="hint" id="{hint_id}">{hint}</p>' if hint else ""
    auto_attr = f' autocomplete="{auto}"' if auto else ""
    cls = "field full" if full else "field"
    if kind in ("checks", "radios"):
        t = "checkbox" if kind == "checks" else "radio"
        items = "".join(
            f'<label class="choice" for="{fid}-{i}"><input type="{t}" id="{fid}-{i}" name="{fid}" value="{esc(o)}"{" required" if (req and t == "radio") else ""}> {esc(o)}</label>'
            for i, o in enumerate(options))
        data = ' data-req-group="1"' if (req and t == "checkbox") else ""
        return f'<fieldset class="{cls} group"{data}{desc}><legend>{label}{star}</legend>{hint_html}<div class="choices">{items}</div></fieldset>'
    if kind == "select":
        opts = '<option value="">Choose one</option>' + "".join(f"<option>{esc(o)}</option>" for o in options)
        ctl = f'<select id="{fid}" name="{fid}"{req_attr}{desc}>{opts}</select>'
    elif kind == "textarea":
        ctl = f'<textarea id="{fid}" name="{fid}" rows="6"{req_attr}{desc}></textarea>'
    elif kind == "file":
        acc = f' accept="{accept}"' if accept else ""
        mul = " multiple" if multiple else ""
        ctl = f'<input type="file" id="{fid}" name="{fid}"{acc}{mul}{req_attr}{desc}>'
    else:
        ctl = f'<input type="{kind}" id="{fid}" name="{fid}"{auto_attr}{req_attr}{desc}>'
    return f'<div class="{cls}"><label for="{fid}">{label}{star}</label>{hint_html}{ctl}</div>'


def form(fid, title, routes_to, fields, submit="Submit", intro="", fillout=None, dest=""):
    if fillout:
        # Live test form: a Zite (Fillout) embed that writes to a test Notion database.
        return f"""<section class="form-wrap" aria-labelledby="{fid}-h">
  <h2 id="{fid}-h">{title}</h2>
  {f'<p class="lead-sm">{intro}</p>' if intro else ''}
  <p class="proto-note"><strong>Test environment:</strong> this form is live. Submissions go to a test Notion database ({dest}), not to the Governor's office. Please use made-up details.</p>
  <div class="fillout-embed" data-fillout-id="{fillout}" data-fillout-embed-type="standard" data-fillout-inherit-parameters data-fillout-dynamic-resize style="width:100%;min-height:600px"></div>
  <p class="hint">Form not loading? <a href="https://forms.fillout.com/t/{fillout}">Open it in a new page</a>.</p>
</section>"""
    body = "\n".join(fields)
    return f"""<section class="form-wrap" aria-labelledby="{fid}-h">
  <h2 id="{fid}-h">{title}</h2>
  {f'<p class="lead-sm">{intro}</p>' if intro else ''}
  <p class="proto-note"><strong>Prototype:</strong> this form doesn't send anything. In production it routes to {routes_to}.</p>
  <p class="req-key"><span class="req" aria-hidden="true">*</span> Required</p>
  <form class="mock-form" id="{fid}" novalidate data-routes="{esc(routes_to)}">
    <div class="err-summary" role="alert" tabindex="-1" hidden></div>
    <div class="fields">
{body}
    </div>
    <button class="btn btn-primary" type="submit">{submit}</button>
  </form>
  <div class="confirm" id="{fid}-done" tabindex="-1" hidden>
    <h3>Thank you. We got it.</h3>
    <p>We'll review what you sent and get back to you. <span class="ph">Response-time promise TBD</span></p>
    <p class="proto-note">Prototype: nothing was sent. In production this goes to {routes_to}.</p>
  </div>
</section>"""


def updates_optin(fid):
    """Unchecked newsletter opt-in. On every form except Have a problem."""
    return (f'<div class="field full optin"><label class="choice" for="{fid}-updates">'
            f'<input type="checkbox" id="{fid}-updates" name="updates" value="yes"> Send me updates from Governor Foulkes</label></div>')


def contact_fields(prefix=""):
    return [
        field(prefix + "fname", "First name", req=True, auto="given-name"),
        field(prefix + "lname", "Last name", req=True, auto="family-name"),
        field(prefix + "email", "Email", "email", req=True, auto="email"),
        field(prefix + "phone", "Phone", "tel", auto="tel"),
        field(prefix + "town", "City or town", auto="address-level2"),
    ]


# Line icons (Feather-style, MIT). Decorative: always aria-hidden.
ICONS = {
    "chat": '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.5 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7A8.4 8.4 0 0 1 12 3a8.5 8.5 0 0 1 9 8.5z"/>',
    "calendar": '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    "compass": '<circle cx="12" cy="12" r="10"/><path d="M16.2 7.8l-2.1 6.3-6.3 2.1 2.1-6.3z"/>',
    "idea": '<path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/>',
    "team": '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    "capitol": '<path d="M3 21h18M5 21V10M9 21V10M15 21V10M19 21V10M2 10l10-7 10 7z"/>',
    "heart": '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.6 1-1.1a5.5 5.5 0 0 0 0-7.7z"/>',
    "basket": '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
    "briefcase": '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    "store": '<path d="M2 10l2-6h16l2 6z"/><path d="M4 10v10h16V10"/><path d="M10 20v-5h4v5"/>',
    "car": '<path d="M5 17h14v-5l-2-5H7l-2 5z"/><path d="M3 12h18"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/>',
    "home": '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    "family": '<circle cx="8" cy="6" r="3"/><circle cx="17" cy="9" r="2"/><path d="M3 21v-3a5 5 0 0 1 10 0v3M14 21v-2a3 3 0 0 1 6 0v2"/>',
    "sun": '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    "access": '<circle cx="12" cy="4" r="2"/><path d="M5 8l7 1 7-1M12 9v5M12 14l-4 7M12 14l4 7"/>',
    "bell": '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    "arrow": '<path d="M5 12h14M13 6l6 6-6 6"/>',
    "star": '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
    "phone": '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
}


def icon(name, cls="ico"):
    return (f'<span class="{cls}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
            f'stroke-linecap="round" stroke-linejoin="round">{ICONS[name]}</svg></span>')


def card(href, title, text, cta="Start", ico=None):
    i = icon(ico) if ico else ""
    return f"""<a class="card" href="{href}">{i}<h3>{title}</h3><p>{text}</p><span class="card-cta">{cta} <span aria-hidden="true">&rarr;</span></span></a>"""


# Open/closed status, filled in by assets/site.js from Eastern time. The text here is the no-JavaScript fallback.
HOURS = '<span class="open-status" data-open="8" data-close="17"><span class="dot" aria-hidden="true"></span><span class="open-text">Open Monday to Friday, 8am to 5pm</span></span>'



# ---------- content ----------

AGENCY_LINKS = [
    ("heart", "Health care, birth and death records, and licenses", "Department of Health", [("Department of Health", "https://health.ri.gov/"), ("Vital records", "https://health.ri.gov/records"),
                ("Facilities licensing", "https://health.ri.gov/licenses"), ("Professional licensing and boards", "https://healthri.mylicense.com/"),
                ("WIC / Women and Infants Nutrition", "https://health.ri.gov/programs/detail.php?pgm_id=36")]),
    ("basket", "Food, health coverage, child care and family support", "Department of Human Services (DHS)", [("Department of Human Services", "https://dhs.ri.gov/"),
                ("SNAP food assistance", "https://dhs.ri.gov/programs-and-services/supplemental-nutrition-assistance-program-snap"),
                ("Medicare / Medicaid", "https://dhs.ri.gov/programs-and-services/medicaid-medicare-programs"),
                ("Energy assistance", "https://dhs.ri.gov/programs-and-services/energy-assistance-programs"),
                ("Child care assistance (CCAP)", "https://dhs.ri.gov/programs-and-services/child-care"),
                ("RI Works", "https://dhs.ri.gov/programs-and-services/ri-works-program"),
                ("SSI / supplemental payments", "https://dhs.ri.gov/programs-and-services/ssi-state-supplemental-payment"),
                ("Family violence advocacy", "https://dhs.ri.gov/resources/family-violence-option-advocacy-program"),
                ("Long-term services and supports", "https://dhs.ri.gov/programs-and-services/long-term-services-and-supports")]),
    ("briefcase", "Losing a job, finding work, or getting hurt at work", "Department of Labor and Training (DLT)", [("Department of Labor and Training", "https://dlt.ri.gov/"),
                ("File an unemployment claim", "https://dltweb.dlt.ri.gov/uipua/"), ("Report unemployment fraud", "https://dlt.ri.gov/ui/reportfraud/"),
                ("Download a 1099-G", "https://dlt.ri.gov/1099/"), ("TDI / TCI", "https://dlt.ri.gov/tdi/"),
                ("Workers' compensation", "https://dlt.ri.gov/wc/"), ("Find a DLT form", "https://dlt.ri.gov/forms/")]),
    ("store", "Starting or growing a business", "RI Commerce, Department of State, Division of Taxation", [
                ("Not sure where to start? RI Business Assistant checklist", "https://www.ri.gov/SOS/businessassistant/"),
                ("Register your business (Department of State)", "https://www.sos.ri.gov/divisions/business-services/ri-business/start-your-rhode-island-business"),
                ("Register for state taxes and a sales permit (Division of Taxation)", "https://tax.ri.gov/online-services/register-your-business-online"),
                ("Talk to a free business advisor (RI Commerce)", "https://commerceri.com/your-business-advisor/"),
                ("Find grants, loans and tax credits (RI Commerce)", "https://commerceri.com/business-assistance/programs-services/"),
                ("Get free one-on-one coaching (RI Small Business Development Center)", "https://web.uri.edu/risbdc/"),
                ("Opening a restaurant? Step-by-step guide (RI Commerce)", "https://openarestaurant.commerceri.com/en/"),
                ("Sell to the government (APEX Accelerator)", "https://riapex.org/")]),
    ("car", "Driver's licenses, plates and vehicles", "Division of Motor Vehicles (DMV)", [("Division of Motor Vehicles", "https://dmv.ri.gov/"), ("Make a reservation", "https://dmv.ri.gov/make-a-reservation"),
                ("Driver's licenses", "https://dmv.ri.gov/licenses/"), ("Find a DMV form", "https://dmv.ri.gov/forms/"),
                ("License plates", "https://dmv.ri.gov/plates/overview/")]),
    ("home", "Finding a home, paying rent, or needing shelter", "RI Housing and partners", [("Homeless resources", "http://www.rihomeless.org/"), ("Seeking shelter? RI CES", "https://www.cesri.info/"),
                ("RI Housing", "https://www.rihousing.com/"), ("Public housing authorities", "https://www.rihousing.com/public-housing-authorities/"),
                ("Renters' assistance", "https://www.rihousing.com/renters/"), ("Homeowners' assistance", "https://www.rihousing.com/hafri/"),
                ("Buying a home", "https://www.rihousing.com/buyers/"), ("Find a home", "https://www.housingsearchri.org/")]),
    ("family", "Getting or paying child support", "Office of Child Support Services", [("Office of Child Support Services", "https://ocss.ri.gov/"), ("Apply for services", "https://ocss.ri.gov/apply-services")]),
    ("sun", "Caring for an older Rhode Islander", "Office of Healthy Aging", [("Office of Healthy Aging", "https://oha.ri.gov/"), ("DigiAGE technology help", "https://oha.ri.gov/digiAGE"),
                ("Get help: 211", "https://www.unitedwayri.org/get-help/2-1-1/"), ("Alliance for Better Long Term Care", "http://alliancebltc.org/")]),
    ("access", "Living and working with a disability", "Office of Rehabilitation Services", [("Office of Rehabilitation Services", "https://ors.ri.gov/"), ("ORS resources", "https://ors.ri.gov/resources/resource-links")]),
    ("star", "Benefits for veterans and their families", "Office of Veterans Services", [("Office of Veterans Services", "http://www.vets.ri.gov/")]),
]

TOPICS = ["Health & Human Services", "Education & Workforce", "Economy", "Housing", "Public Safety & Justice",
          "Environment & Energy", "Infrastructure / Transportation", "Government Operations / Budget & Technology", "Other"]
PROBLEM_TOPICS = ["Food / health coverage / family support (DHS and SNAP)", "Unemployment or work (DLT)", "Starting or running a business", "Driving or vehicles (DMV)",
                  "Housing", "Health (DOH)", "Child support", "Veterans", "Older Rhode Islanders", "Citation or proclamation request", "Something else"]

NEWS = [
    {"slug": "sample-press-release", "type": "Press Release", "date": "Jan 5, 2027", "title": "Sample press release: headline goes here",
     "summary": "Placeholder text. Shows how a press release looks on the new site.",
     "body": ['<span class="ph">Placeholder text.</span> This is a sample press release so reviewers can see the layout. It is not a real announcement.',
              "Releases open with a dateline and a short summary, then the full text. Each release can include a quote, links and contact details for the press office.",
              "For press inquiries, contact the Governor's Communications Office. <span class=\"ph\">Press contact TBD</span>"]},
    {"slug": "sample-executive-order", "type": "Executive Order", "date": "Jan 5, 2027", "title": "Sample executive order: title goes here",
     "summary": "Placeholder text. Shows how an executive order looks on the new site.",
     "body": ['<span class="ph">Placeholder text.</span> This is a sample executive order page so reviewers can see the layout. It is not a real order.',
              'Each order shows its number, title and date, a short plain-language summary, and a link to the signed PDF. <span class="ph">Order number and PDF TBD</span>']},
    {"slug": "sample-transmittal-message", "type": "Legislative Transmittal Message", "date": "Jan 5, 2027", "title": "Sample transmittal message: bill number and title",
     "summary": "Placeholder text. Shows how a legislative transmittal message looks on the new site.",
     "body": ['<span class="ph">Placeholder text.</span> This is a sample legislative transmittal message so reviewers can see the layout. It is not a real message.',
              "Each message names the bill, the Governor's action and the date, with a link to the signed letter. <span class=\"ph\">Bill and PDF TBD</span>"]},
]


def build():
    # ---- Home ----
    news_cards = "".join(
        f'<li><div class="when">{n["date"]}</div><div><span class="tag">{n["type"]}</span><h3><a href="{{pre}}news/{n["slug"]}/">{n["title"]}</a></h3><p>{n["summary"]}</p></div></li>'
        for n in NEWS)
    page("", "", f"""
<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-card">
      <h1>Let's get to work.</h1>
      <p class="lead">We're here to make state government work for you. Tell us what you need, share an idea, or join us.</p>
      <div class="hero-ctas">
        <a class="btn btn-primary" href="{{pre}}how-can-we-help/">{icon("chat", "btn-ico")}How can we help you?</a>
        <a class="btn btn-secondary" href="{{pre}}get-involved/">Get involved</a>
      </div>
    </div>
    <figure class="hero-photo">
      <img src="{{pre}}assets/img/hero-placeholder.webp" alt="Governor Helena Foulkes" width="665" height="900">
    </figure>
  </div>
</section>

<section class="band" aria-labelledby="help-h">
  <div class="wrap">
    <h2 id="help-h">How can we help you?</h2>
    <p class="lead-sm">Have a problem, or want the Governor at your event? Start here.</p>
    <div class="cards">
      {card("{pre}how-can-we-help/#problem", "I have a problem", "Call or let us know what's going on and we'll get back to you.", "Get help", "chat")}
      {card("{pre}how-can-we-help/#find-help", "Find state services", "Quick links to unemployment, SNAP, the DMV, housing help and more.", "See services", "compass")}
      {card("{pre}how-can-we-help/invite-the-governor/", "Invite the Governor", "Ask the Governor to attend or speak at your event.", "Request the Governor", "calendar")}
    </div>
  </div>
</section>

<section class="band band-tint" aria-labelledby="gi-h">
  <div class="wrap">
    <h2 id="gi-h">Get involved</h2>
    <p class="lead-sm">Rhode Island works better when more of us pitch in.</p>
    <div class="cards">
      {card("{pre}get-involved/share-an-idea/", "Share an idea", "What could the state fix or do better? Tell us.", "Share your idea", "idea")}
      {card("{pre}get-involved/join-the-team/", "Be part of the team", "Interested in a role in a state agency or the Governor's Office?", "Learn more", "team")}
      {card("{pre}get-involved/boards-and-commissions/", "Join a board or commission", "Serve your community on one of the state's boards or commissions.", "Learn more", "capitol")}
    </div>
  </div>
</section>

""", desc="Office of Governor Helena Foulkes. Let's get to work.")

    # ---- About ----
    page("about/", "About", """
<section class="page-head"><div class="wrap"><p class="eyebrow">About</p><h1>Governor Helena Foulkes</h1>
<p class="lead">Governor Helena Foulkes and her team are here to make state government work for every Rhode Islander.</p></div></section>
<section class="band"><div class="wrap about-grid">
  <div class="about-photos">
    <img src="{pre}assets/img/about-family.webp" alt="Governor Helena Foulkes with her husband, Bill" width="1000" height="620">
    <img src="{pre}assets/img/about-placeholder.webp" alt="Governor Foulkes talking with a family at a park" width="1000" height="667">
  </div>
  <div class="prose letter">
    <p class="ph">Draft in the Governor's voice, for her and the communications team to review</p>
    <p>I'm a lifelong Rhode Islander, a wife of 36 years, a mother of four, a grandmother and a cancer survivor. I spent 25 years at CVS, rising through the ranks to become president of its retail division.</p>
    <p>At CVS Pharmacy, I worked to get people the lowest possible prescription drug prices. We took tobacco off our shelves, even though it brought in $2 billion in revenue, because protecting people's health matters more than profits.</p>
    <p>Before taking office, I partnered with the mayor of Central Falls to improve its public schools, and worked on homelessness and domestic violence as a board member and volunteer at nonprofits.</p>
    <p>As your Governor, my job is to make state government work for you. If something isn't working, tell us. If you have an idea, share it. Let's get to work.</p>
    <p class="signature" aria-label="Signed, Helena Foulkes">Helena Foulkes</p>
    <p class="sig-name">Governor Helena Foulkes <span class="ph">Signature image TBD</span></p>
  </div>
</div></section>
""", desc="About Governor Helena Foulkes.")

    # ---- How can we help ----
    groups = []
    for ico, name, agency, links in AGENCY_LINKS:
        lis = "".join(f'<li><a href="{u}">{n}</a></li>' for n, u in links)
        groups.append(f'<details class="acc"><summary>{icon(ico, "ico ico-sm")}<span class="acc-t"><h3>{name}</h3>'
                      f'<span class="acc-sub">{agency}</span></span></summary><ul class="link-list">{lis}</ul></details>')
    problem = form("problem-form", "Tell us about your problem",
                   "the Governor's Constituent Services Office (today this form feeds the office's IQ case system)",
                   contact_fields() + [
                       field("method", "How should we reach you?", "radios", req=True, options=["Email", "Phone"]),
                       field("topic", "What is it about?", "select", req=True, options=PROBLEM_TOPICS),
                       field("message", "What's going on?", "textarea", req=True, full=True,
                             hint="Tell us what happened, which agency you've worked with, and any case or confirmation number. Please don't include your full Social Security number."),
                   ], submit="Send to the Governor's office",
                   intro="Tell us what's going on. A real person on our Constituent Services team reads every message, and we will look into it and get back to you.",
                   fillout="x6gg5xL18gus", dest="Constituent Requests")
    page("how-can-we-help/", "How Can We Help You", f"""
<section class="page-head"><div class="wrap"><p class="eyebrow">Constituent services</p><h1>How can we help you?</h1>
<p class="lead">Our Constituent Services Office is here to serve all Rhode Islanders. Choose what you need below.</p></div></section>

<section class="band" aria-labelledby="choose-h"><div class="wrap">
  <h2 id="choose-h" class="sr">Choose what you need</h2>
  <div class="cards">
    {card("#problem", "I have a problem", "Call or let us know what's going on and we'll get back to you.", "Tell us", "chat")}
    {card("#find-help", "Find state services", "Quick links to the most-requested state services.", "See services", "compass")}
    {card("{pre}how-can-we-help/invite-the-governor/", "Invite the Governor", "Ask the Governor to attend or speak at your event.", "Request the Governor", "calendar")}
  </div>
</div></section>

<section class="band band-tint" id="problem"><div class="wrap narrow">
  <div class="call-box">
    <h2>Call us</h2>
    <p>Call the Constituent Services at <a href="tel:+14012222080">(401) 222-2080</a>. We're available 8am-5pm Monday through Friday. We'll get back to you if we miss your call.</p>
    <p>{HOURS}</p>
  </div>
  {problem}
</div></section>

<section class="band" id="find-help" aria-labelledby="find-h"><div class="wrap narrow">
  <h2 id="find-h">Find state services</h2>
  <p class="lead-sm">Many questions are fastest to solve with the agency directly.</p>
  {"".join(groups)}
</div></section>

""", desc="Get help from the Governor's Constituent Services Office.", forms=True)

    invite = form("invite-form", "Event request", "the Governor's Scheduling Office",
                  [field("host", "Host or organization", req=True, full=True, auto="organization"),
                   field("ename", "Event name", req=True, full=True),
                   field("edate", "Event date", "date", req=True),
                   field("etime", "Start time", "time", req=True),
                   field("eaddr", "Event address", req=True, full=True, auto="street-address"),
                   field("etown", "City or town", req=True),
                   field("attend", "Expected attendance", "number"),
                   field("role", "What are you asking the Governor to do?", "checks", req=True, full=True,
                         options=["Speak", "Attend", "Meet and greet", "Video message"]),
                   field("open", "This event is", "checks", full=True, options=["Open to the public", "Open to press"]),
                   field("purpose", "Tell us about the event", "textarea", req=True, full=True,
                         hint="Purpose, audience, program and who else is speaking."),
                   field("cname", "Contact name", req=True, auto="name"),
                   field("cphone", "Contact phone", "tel", req=True, auto="tel"),
                   field("cemail", "Contact email", "email", req=True, full=True, auto="email"),
                   field("attach", "Attachments", "file", full=True, multiple=True, hint="Invitation, agenda or program, if you have them."),
                   updates_optin("invite"),
                   ], submit="Send the invitation",
                  fillout="uzzqLFEAoAus", dest="Event Requests")
    page("how-can-we-help/invite-the-governor/", "Invite the Governor", f"""
<section class="page-head"><div class="wrap"><p class="eyebrow"><a href="{{pre}}how-can-we-help/">How can we help you</a></p><h1>Invite the Governor</h1>
<p class="lead">Ask Governor Foulkes to attend or speak at your event. Please send requests 4 to 6 weeks ahead, one request per event.</p></div></section>
<section class="band"><div class="wrap narrow">
  {invite}
  <div class="call-box"><h2>Questions?</h2><p>Call the Governor's Scheduling Office at <a href="tel:+14012222080">(401) 222-2080</a>.</p>
  <p>Please don't list the Governor on event materials until the Scheduling Office confirms and the Communications Office approves.</p></div>
</div></section>
""", desc="Invite Governor Foulkes to your event.", forms=True)

    # ---- News ----
    page("news/", "News", f"""
<section class="page-head"><div class="wrap"><p class="eyebrow">News</p><h1>From the Office of the Governor</h1>
<p class="lead">Press Releases, Executive Orders, and Legislative Transmittal Messages</p></div></section>
<section class="band"><div class="wrap">
  <h2 class="sr">Latest</h2>
  <ul class="news">{news_cards}</ul>
</div></section>
""", desc="News from the Office of Governor Helena Foulkes.")
    for n in NEWS:
        paras = "".join(f"<p>{p}</p>" for p in n["body"])
        page(f'news/{n["slug"]}/', n["title"], f"""
<section class="page-head"><div class="wrap"><p class="eyebrow"><a href="{{pre}}news/">News</a> · {n["type"]}</p><h1>{n["title"]}</h1><p class="news-date">{n["date"]}</p></div></section>
<section class="band"><div class="wrap narrow prose">{paras}<p><a class="more" href="{{pre}}news/">All news</a></p></div></section>
""", desc=n["summary"])

    # ---- Get involved ----
    page("get-involved/", "Get Involved", f"""
<section class="page-head"><div class="wrap"><p class="eyebrow">Get involved</p><h1>Rhode Island works better when more of us pitch in.</h1>
<p class="lead">Share an idea, join the team, or serve on a board or commission.</p></div></section>
<section class="band" aria-labelledby="ways-h"><div class="wrap">
  <h2 id="ways-h" class="sr">Ways to get involved</h2>
  <div class="cards">
    {card("{pre}get-involved/share-an-idea/", "Share an idea", "What could the state fix or do better? Tell us the problem and your idea.", "Share your idea", "idea")}
    {card("{pre}get-involved/join-the-team/", "Be part of the team", "Interested in a role in a state agency or the Governor's Office?", "Learn more", "team")}
    {card("{pre}get-involved/boards-and-commissions/", "Join a board or commission", "Serve your community on one of the state's boards or commissions.", "Learn more", "capitol")}
  </div>
</div></section>
""", desc="Get involved with the Office of Governor Helena Foulkes.")

    idea = form("idea-form", "Share your idea", "the Governor's policy team (today the transition's Ideas database in Notion)",
                [field("name", "Name", req=True, auto="name"),
                 field("email", "Email", "email", req=True, auto="email"),
                 field("org", "Organization or business", hint="Leave blank if you're writing as an individual.", auto="organization"),
                 field("town", "City or town", auto="address-level2"),
                 field("topic", "Topic", "select", req=True, full=True, options=TOPICS),
                 field("idea", "Your idea", "textarea", req=True, full=True, hint="What's the problem, and what would you do about it? Specifics help."),
                 field("attach", "Attachment", "file", full=True, hint="PDF, Word or image, up to 10 MB."),
                 updates_optin("idea"),
                 ], submit="Share my idea",
                 fillout="x436s91EDzus", dest="Ideas")
    page("get-involved/share-an-idea/", "Share an idea", f"""
<section class="page-head"><div class="wrap"><p class="eyebrow"><a href="{{pre}}get-involved/">Get involved</a></p><h1>Share an idea</h1>
<p class="lead">What could the state fix quickly? Tell us the problem and your idea to help Rhode Island work better for everyone.</p></div></section>
<section class="band"><div class="wrap narrow">{idea}</div></section>
""", desc="Share an idea with Governor Foulkes.", forms=True)

    team = form("team-form", "Tell us about yourself", "the Governor's Office HR inbox (hr@, address TBD)",
                contact_fields() + [
                    field("interest", "I'm interested in", "radios", req=True, full=True,
                          options=["A specific open position", "Working in the Governor's Office generally", "A role in a state agency", "A general HR question"]),
                    field("position", "Position title", full=True, hint="If you're applying for a specific opening."),
                    field("resume", "Resume or CV", "file", req=True, full=True, accept=".pdf,.doc,.docx", hint="PDF or Word."),
                    field("note", "Anything else we should know?", "textarea", full=True),
                    updates_optin("team"),
                ], submit="Send",
                fillout="mt7vka5a7bus", dest="People")
    page("get-involved/join-the-team/", "Be part of the team", f"""
<section class="page-head"><div class="wrap"><p class="eyebrow"><a href="{{pre}}get-involved/">Get involved</a></p><h1>Be part of the team</h1>
<p class="lead">Help make state government work for every Rhode Islander.</p></div></section>
<section class="band"><div class="wrap narrow">
  <h2>Open positions</h2>
  <p><span class="ph">Open positions list TBD</span> Current state job postings are on <a href="https://www.employri.org/">EmployRI</a>.</p>
  {team}
</div></section>
""", desc="Work in the Office of Governor Helena Foulkes.", forms=True)

    boards = form("boards-form", "Apply to serve", "the Boards and Commissions Director",
                  contact_fields() + [
                      field("which", "Which boards or commissions interest you?", "textarea", req=True, full=True,
                            hint="List any you know of, or the issues you care about. A searchable list of boards and openings is TBD."),
                      field("why", "Why do you want to serve?", "textarea", full=True, hint="Relevant experience and community ties."),
                      field("resume", "Resume or CV", "file", req=True, full=True, accept=".pdf,.doc,.docx", hint="PDF or Word."),
                      updates_optin("boards"),
                  ], submit="Apply",
                  fillout="2fQS7Kjtasus", dest="Boards")
    page("get-involved/boards-and-commissions/", "Join a board or commission", f"""
<section class="page-head"><div class="wrap"><p class="eyebrow"><a href="{{pre}}get-involved/">Get involved</a></p><h1>Join a board or commission</h1>
<p class="lead">Rhode Island's boards and commissions shape decisions in every community. Tell us where you'd like to serve.</p></div></section>
<section class="band"><div class="wrap narrow">{boards}</div></section>
""", desc="Apply to serve on a Rhode Island board or commission.", forms=True)

    # ---- 404 (absolute links, since it can be served at any depth) ----
    page("404/", "Page not found", """
<section class="page-head"><div class="wrap"><h1>Page not found</h1>
<p class="lead">That page isn't here. Try the <a href="{home}">home page</a> or <a href="{pre}how-can-we-help/">How can we help you</a>.</p></div></section>
""", pre="/governor-site/", out_file="404.html")

if __name__ == "__main__":
    build()
