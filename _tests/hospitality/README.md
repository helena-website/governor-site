# Hospitality tests (Ask, Desk, phone line)

End-to-end tests of the resident experience, rated **Great / Okay / Bad**, with one improvement idea per test.
Results go to the Notion database **GS-Experience Tests** (Databases > GS-Experience Tests,
data source `collection://42a086d2-4aab-81f2-9025-000b35b80671`). No resident data is kept in this repo:
scenarios are built at run time from the Ideas table and live only in the run's scratch folder.

## The five paths

| Path | What it does | Script |
| --- | --- | --- |
| `ask` | Types the question into Ask and reads the answer | `web.js` |
| `ask_person` | Ask, then "Talk to a person", fills the form, reads the confirmation | `web.js` |
| `form` | The "Have a problem" form on How can we help | `web.js` |
| `call_open` | A call during office hours (rings the Desk) | `calls.py` |
| `call_closed` | An after-hours call (voicemail) | `calls.py` |

Calls go through the Desk's call simulator, which creates the same row, script and analysis as a real call.
Every test row is marked **Test** in GS-Problems (emails end in `@example.com`; simulated calls set the flag),
so the Desk can leave them out of its numbers.

## Daily run (5 tests, about 5 to 10 cents a day)

1. Pick 5 Ideas rows (data source `collection://69a3bf1f-8a68-4fa3-bb19-acf8e5df0541`) that describe a
   personal problem a resident would bring to the Governor's office, and whose URL is not already in the
   "Ideas row" column of GS-Experience Tests. Rotate paths: one each of ask, ask_person, form, call_open,
   call_closed.
2. Write `scenarios.json` in a scratch folder (not in the repo):
   `[{"n": 1, "path": "ask", "city": "Cranston", "q": "<the problem in a resident's own words>", "src": "<Ideas page id>", "name": "Dana Test"}]`
3. From the repo root: `python3 -m http.server 8765 &`, then
   `node _tests/hospitality/web.js <scratch>/scenarios.json <scratch>/out` and
   `python3 _tests/hospitality/calls.py <scratch>/scenarios.json <scratch>/out`.
4. Wait about a minute, then read the Desk rows:
   `curl -s -H "Origin: https://helena-website.github.io" https://governor-concierge.governor-concierge-worker.workers.dev/desk/problems`
   (the environment's network secret adds the Desk passcode header).
5. Rate each test as the resident would feel it, plus the staff side (urgency, area, draft):
   - **Great**: the resident leaves with the right office or a real next step, and feels cared for.
   - **Okay**: honest and polite, but only a partial path.
   - **Bad**: the resident is left with no new path, or something is wrong or confusing.
6. Add one row per test to GS-Experience Tests: Test (the question, shortened), Run date, Path, Rating, Why,
   Improvement idea, Problem ID, Ideas row, Model.
