#!/usr/bin/env python3
"""Write brain/sources.json: the closed list of what the brain is allowed to know.

Run from the repo root:  python3 _build/brain_sources.py

The brain answers only from these sources (plus brain/answers.json, the staff-approved
answers). Nothing from the general web. Agency service links come from AGENCY_LINKS in
build.py so the site's "Find state services" list and the brain never drift apart.

Town URLs: the 39 official town and city sites. Each is marked "checked": false until
a crawl reaches it; brain/crawl-report.json lists any that fail so they can be fixed here.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "_build"))
from build import AGENCY_LINKS, OFFICE  # noqa: E402

MUNICIPAL_LIST = "https://municipalfinance.ri.gov/node/21"

# Governor's office: this site, plus today's governor.ri.gov constituent services pages.
GOVERNOR = [
    {"id": "gov-site", "name": "Office of the Governor (this site)", "kind": "governor", "crawl": "local",
     "phone": OFFICE["phone"], "url": "https://helena-website.github.io/governor-site/",
     "about": "Constituent Services, inviting the Governor, sharing an idea, jobs in the office, boards and commissions."},
    {"id": "gov-today", "name": "Office of the Governor (today's governor.ri.gov)", "kind": "governor", "crawl": "web",
     "depth": 1, "max_pages": 20, "url": "https://governor.ri.gov/constituent-services",
     "about": "Today's constituent services pages: contact form, citations, preferred plates, agency quick links."},
]

# Statewide directories and the other front doors the concierge hands off to.
DIRECTORIES = [
    {"id": "ri-guide", "name": "RI.gov State Agencies A-Z", "kind": "directory", "crawl": "web", "depth": 1, "max_pages": 40,
     "url": "https://www.ri.gov/guide/", "about": "Every state agency, what it does and how to reach it."},
    {"id": "211", "name": "211 (United Way of Rhode Island)", "kind": "partner", "crawl": "web", "depth": 1, "max_pages": 10,
     "phone": "211", "url": "https://www.unitedwayri.org/get-help/2-1-1/",
     "about": "Statewide, 24/7, many languages. Human services: housing, food, utilities, health, crisis support."},
    {"id": "pvd-311", "name": "Providence 311", "kind": "partner", "town": "Providence", "crawl": "web", "depth": 1, "max_pages": 10,
     "phone": "311", "url": "https://www.providenceri.gov/pvd311/", "checked": False,
     "about": "City of Providence service requests: potholes, trash and recycling, streetlights, city services. Providence only."},
]

# A few agencies residents ask about that aren't in the site's "Find state services" list.
EXTRA_AGENCIES = [
    ("ridot", "Department of Transportation (RIDOT)", "https://www.dot.ri.gov/", "State highways and state roads, bridges, road conditions, construction."),
    ("dem", "Department of Environmental Management (DEM)", "https://dem.ri.gov/", "Parks and beaches, fishing and hunting licenses, environmental permits and complaints."),
    ("ride", "Department of Education (RIDE)", "https://ride.ri.gov/", "Statewide K-12 education. Day-to-day school issues go to the local school district."),
    ("tax", "Division of Taxation", "https://tax.ri.gov/", "State income tax, sales tax, refunds and business tax registration."),
    ("hsri", "HealthSource RI", "https://healthsourceri.com/", "Health insurance marketplace for individuals, families and small businesses."),
    ("elections", "Department of State: Elections", "https://vote.sos.ri.gov/", "Voter registration, polling places and mail ballots."),
]

# All 39 cities and towns (names per the Division of Municipal Finance list).
TOWNS = [
    ("Barrington", "https://www.barrington.ri.gov/"), ("Bristol", "https://www.bristolri.gov/"),
    ("Burrillville", "https://www.burrillville.org/"), ("Central Falls", "https://www.centralfallsri.us/"),
    ("Charlestown", "https://www.charlestownri.org/"), ("Coventry", "https://www.coventryri.gov/"),
    ("Cranston", "https://www.cranstonri.gov/"), ("Cumberland", "https://www.cumberlandri.org/"),
    ("East Greenwich", "https://www.eastgreenwichri.com/"), ("East Providence", "https://eastprovidenceri.gov/"),
    ("Exeter", "https://www.town.exeter.ri.us/"), ("Foster", "https://www.townoffoster.com/"),
    ("Glocester", "https://www.glocesterri.gov/"), ("Hopkinton", "https://www.hopkintonri.gov/"),
    ("Jamestown", "https://www.jamestownri.gov/"), ("Johnston", "https://www.johnston-ri.us/"),
    ("Lincoln", "https://www.lincolnri.gov/"), ("Little Compton", "https://www.littlecompton.org/"),
    ("Middletown", "https://www.middletownri.gov/"), ("Narragansett", "https://www.narragansettri.gov/"),
    ("New Shoreham", "https://www.new-shoreham.com/"), ("Newport", "https://www.cityofnewport.com/"),
    ("North Kingstown", "https://www.northkingstownri.gov/"), ("North Providence", "https://www.northprovidenceri.gov/"),
    ("North Smithfield", "https://www.nsmithfieldri.org/"), ("Pawtucket", "https://pawtucketri.gov/"),
    ("Portsmouth", "https://www.portsmouthri.gov/"), ("Providence", "https://www.providenceri.gov/"),
    ("Richmond", "https://www.richmondri.gov/"), ("Scituate", "https://www.scituateri.gov/"),
    ("Smithfield", "https://www.smithfieldri.gov/"), ("South Kingstown", "https://www.southkingstownri.gov/"),
    ("Tiverton", "https://www.tiverton.ri.gov/"), ("Warren", "https://www.townofwarren-ri.gov/"),
    ("Warwick", "https://www.warwickri.gov/"), ("West Greenwich", "https://www.wgtownri.org/"),
    ("West Warwick", "https://www.westwarwickri.org/"), ("Westerly", "https://www.westerlyri.gov/"),
    ("Woonsocket", "https://www.woonsocketri.org/"),
]
CITIES = {"Central Falls", "Cranston", "East Providence", "Newport", "Pawtucket", "Providence", "Warwick", "Woonsocket"}


def slug(s):
    return "".join(c if c.isalnum() else "-" for c in s.lower()).strip("-").replace("--", "-")


def main():
    sources = list(GOVERNOR)
    for ico, need, agency, links in AGENCY_LINKS:
        sources.append({"id": "agency-" + slug(agency)[:40], "name": agency, "kind": "agency", "crawl": "web",
                        "depth": 1, "max_pages": 15, "url": links[0][1], "about": need,
                        "links": [{"label": label, "url": url} for label, url in links]})
    for sid, name, url, about in EXTRA_AGENCIES:
        sources.append({"id": "agency-" + sid, "name": name, "kind": "agency", "crawl": "web",
                        "depth": 1, "max_pages": 12, "url": url, "about": about})
    sources += DIRECTORIES
    for town, url in TOWNS:
        kind = "City" if town in CITIES else "Town"
        sources.append({"id": "town-" + slug(town), "name": f"{kind} of {town}", "kind": "town", "town": town,
                        "crawl": "web", "depth": 1, "max_pages": 10, "url": url, "checked": False,
                        "about": f"Local services in {town}: trash and recycling, local streets, property tax, "
                                 f"permits, police and fire (non-emergency), schools, town clerk and records."})
    assert len(TOWNS) == 39 and len({t for t, _ in TOWNS}) == 39
    out = {"note": "The brain only knows these sources and brain/answers.json. Generated by _build/brain_sources.py.",
           "municipal_list": MUNICIPAL_LIST, "sources": sources}
    (ROOT / "brain").mkdir(exist_ok=True)
    (ROOT / "brain" / "sources.json").write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote brain/sources.json: {len(sources)} sources "
          f"({sum(s['kind'] == 'town' for s in sources)} towns, {sum(s['kind'] == 'agency' for s in sources)} agencies)")


if __name__ == "__main__":
    main()
