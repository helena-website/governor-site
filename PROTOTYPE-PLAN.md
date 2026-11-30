# Concierge prototype plan

Prototyping the rest of "Government as concierge" (Front Door and Constituent Engagement, Phase 1 deck) on top of the governor.ri.gov prototype. The public pages stay as they are; the new work lives on its own pages.

## What the deck asks for, and where it lives here

| Deck | Prototype | Path | Audience |
|---|---|---|---|
| 1 · Listen: "Ask a question and the brain answers now, or routes you" | AI chat (opt-in, never forced) | `/ask/` | Residents |
| Powered by the brain: a closed world of RI state and municipal services | The brain: source list, index, test console | `/brain/` | Staff, reviewers, DOIT |
| 2 · Respond: the service desk, every resident gets a real reply | Staff tool, **Service desk** tab | `/desk/` | Public Engagement staff |
| 3 · Analyze: what people ask for vs. what's available | Staff tool, **Insights** tab | `/desk/#insights` | Public Engagement, Governor |

Getting there: a thin prototype bar at the bottom of every page: **Home · Ask · Brain · Desk**. Nothing else on the public pages changes.

## Decisions (Scott, Nov 30)

- Staff tool has two sections: Service desk and Insights.
- Layer A first: no AI model. The brain is a search index built ahead of time; answers are cited passages from approved sources plus where to go next. Layer B (Claude writing grounded answers through a small proxy that holds the key) comes later, after an account and spend decision.
- The brain covers all 39 cities and towns.
- Prototype bar at the bottom of every page instead of a lab hub page.

## The brain: inputs

Closed world. It only answers from these, and every answer cites its source.

1. This site (services, forms, hours, phone)
2. Today's governor.ri.gov constituent services pages
3. RI.gov State Agencies A-Z
4. The agency service pages linked under "Find state services" (DOH, DHS, DLT, business help, DMV, housing, child support, Healthy Aging, ORS, Veterans), plus one level of pages under each
5. 211 (United Way) and Providence 311: what each covers and how to reach it
6. All 39 cities and towns: each town's official site, home page plus one level down
7. Approved answers: staff-written question and answer pairs (stands in for "internal guidance"); answers staff approve in the desk can be added

Out: the general web, news, social, non-public agency documents, real constituent submissions, anything political or campaign.

Registry: `brain/sources.json` (id, name, kind, owner, URL, crawl depth). Crawl: `_build/brain_crawl.py`, run by the GitHub Action `brain-crawl` (the build workspace can't reach ri.gov sites). Output: `brain/index.json`. Search runs in the browser (`assets/brain.js`).

## Data and privacy in the prototype

- Desk tickets are made-up sample data. Nothing real goes in this public repo.
- Anything a reviewer does (chat escalations, replies, statuses) is saved only in their own browser (localStorage). "Reset demo" clears it.
- The chat sends nothing anywhere.

## Phases

| # | Work | Status |
|---|---|---|
| 0 | Branch, public-page guard (`_build/check_public.py`), prototype bar, this plan | In progress |
| 1 | Brain v0: sources, crawler + Action, index, `/brain/` | In progress |
| 2 | `/ask/` chat on Layer A, "Talk to a person" creates a desk ticket | In progress |
| 3 | `/desk/` Service desk + Insights | In progress |
| 4 | Layer B: Claude answers grounded in the index, through a proxy; ~40 test questions | Needs account and spend decision |
| 5 | Review with Romano, Carvalho, Elisabeth, Anthony; update README | |

## Guardrails

- AI disclosure on the chat; every answer shows its source.
- If the brain isn't confident, it says so and offers a person.
- Emergencies point to 911, and a crisis to 988, before any search.
- Clearly labeled prototype: the state's AI policy is still under review, so production needs DOIT sign-off.
- Non-public agency guidance would need contact through the agency liaison, so the prototype uses public sources only.

## Open questions

- Who keeps each agency's and town's section of the brain current?
- Can the brain use non-public guidance, and what do public-records rules mean for chat logs?
- How the desk plugs into IQ (today's constituent services tool), 211 and 311.
