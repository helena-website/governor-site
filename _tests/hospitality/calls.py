"""Hospitality test: phone calls, through the Desk's call simulator (same row, script and analysis as a real call).

Usage: python3 calls.py scenarios.json out
Needs the Desk test passcode: in Claude's cloud environment the network proxy adds the X-Desk-Key header to
requests under /desk/, so nothing secret is in this file. Rows are marked Test, so the Desk can leave them out
of its numbers. After a minute, read the rows back with GET /desk/problems (Answer, AI Review, Urgency, Draft reply).
"""
import json, os, subprocess, sys

WORKER = "https://governor-concierge.governor-concierge-worker.workers.dev"
ORIGIN = "https://helena-website.github.io"

def curl(method, path, body=None):
    cmd = ["curl", "-s", "-X", method, "-H", "Origin: " + ORIGIN, WORKER + path]
    if body is not None:
        cmd[4:4] = ["-H", "Content-Type: application/json", "--data", json.dumps(body)]
    return subprocess.run(cmd, capture_output=True, text=True).stdout

def main():
    scen = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "scenarios.json"))
    out = sys.argv[2] if len(sys.argv) > 2 else "out"
    os.makedirs(out, exist_ok=True)
    script = json.loads(curl("GET", "/voice/script"))
    for t in scen:
        if not t["path"].startswith("call"):
            continue
        is_open = t["path"] == "call_open"
        name = t.get("name") or "Caller Test"
        first = name.split()[0]
        phone = "(401) 555-%04d" % (2000 + t["n"])
        said = [script["greeting"], script["name"], script["number"].replace("{first}", first).replace("{number}", phone), script["problem"],
                (script["open"] if is_open else script["closed"]).replace("{first}", first).replace("{number}", phone).replace("{next}", "(next business morning)")]
        r = curl("POST", "/desk/simulate-call", {"name": name, "phone": phone, "problem": t["q"], "open": is_open, "test": True})
        try:
            r = json.loads(r)
        except ValueError:
            r = {"error": r[:200]}
        json.dump({"n": t["n"], "path": t["path"], "q": t["q"], "script": said, "row": r}, open(os.path.join(out, "%d.json" % t["n"]), "w"), indent=1)
        print(t["n"], t["path"], r.get("id") or r.get("error"))

if __name__ == "__main__":
    main()
