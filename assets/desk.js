/* Service Desk (prototype).

   How it fits together:
   - The page asks the Worker for problems (GET /desk/problems) with the staff passcode in the
     X-Desk-Key header. The Worker checks it against its DESK_KEY secret, reads GS-Problems from
     Notion with its own token, and returns the rows. Saves go back the same way (POST /desk/update).
   - Messages (website form, Ask) arrive already analyzed. Phone calls arrive as a transcript only,
     because the phone line can't search the brain, so this page searches the brain in the browser
     and sends the passages to POST /desk/triage, and Claude writes the answer and draft.
   - The three numbers at the top are worked out here, live, from the same rows.
   The browser never holds the Notion token or the Anthropic key. The passcode stays in this
   browser (localStorage) until someone presses Lock. */
(function () {
  "use strict";
  var app = document.getElementById("desk-app"), gate = document.getElementById("desk-gate");
  if (!app || !gate) return;
  var EP = (app.getAttribute("data-endpoint") || "").replace(/\/$/, "");
  var B = window.Brain, PRE = "../";
  var store = { get: function (k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } },
                set: function (k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} } };
  var key = store.get("desk.key"), me = store.get("desk.agent");
  var $ = function (id) { return document.getElementById(id); };
  var list = $("desk-list"), detail = $("desk-detail"), count = $("desk-count");
  var rows = [], current = null, poll = null, period = "all", triaging = {};

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function when(iso) {
    if (!iso) return "";
    var d = new Date(iso), now = new Date(), mins = Math.round((now - d) / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return mins + " min ago";
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    return d.toLocaleDateString([], { month: "short", day: "numeric" });
  }
  function full(iso) { return iso ? new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : ""; }
  function dur(ms) {
    var m = ms / 60000;
    if (m < 1) return "under 1 min";
    if (m < 90) return Math.round(m) + " min";
    if (m < 60 * 36) return (m / 60).toFixed(1).replace(/\.0$/, "") + " hrs";
    return (m / 1440).toFixed(1).replace(/\.0$/, "") + " days";
  }
  function slug(v) { return String(v || "").toLowerCase().replace(/[^a-z]/g, ""); }
  function pill(v, kind) { return v ? '<span class="pill pill-' + kind + "-" + slug(v) + '">' + esc(v) + "</span>" : ""; }
  function isCall(r) { return r.Channel === "Call"; }
  function transcribing(r) { return /^\(Transcribing/.test(r.Problem || ""); }
  function pending(r) { return !r.Answer; }
  function status(r) { return r.Status || "Open"; }
  function isOpen(r) { return status(r) === "Open" || status(r) === "In progress"; }
  // A call that came in during open hours and nobody has picked up yet: ring the desk for 10 minutes.
  function ringing(r) { return isCall(r) && !r["Call outcome"] && status(r) === "Open" && (Date.now() - new Date(r.Submitted)) < 600000; }
  var ICON = { Call: '<svg viewBox="0 0 24 24" class="ch-ico" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
               Message: '<svg viewBox="0 0 24 24" class="ch-ico" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/></svg>' };

  function api(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ "X-Desk-Key": key }, opts.headers || {});
    return fetch(EP + path, opts).then(function (res) {
      if (res.status === 401) { var e = new Error("Wrong passcode"); e.code = 401; throw e; }
      if (!res.ok) throw new Error("The desk couldn't be reached (" + res.status + ").");
      return res.json();
    });
  }
  function post(path, body) { return api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); }

  function showGate(msg) {
    app.hidden = true; gate.hidden = false;
    $("desk-err").hidden = !msg; $("desk-err").textContent = msg || "";
    $("desk-key").focus();
  }
  function showMe() { $("desk-me").textContent = me ? "You: " + me : "Add your name"; }

  function load(keepSel) {
    if (!rows.length) count.textContent = "Loading…";
    return api("/desk/problems").then(function (j) {
      store.set("desk.key", key);
      gate.hidden = true; app.hidden = false;
      $("desk-out").hidden = !key; // no passcode in use (open Desk): nothing to lock
      var before = rows.filter(function (r) { return r.id === current; })[0];
      rows = j.problems || [];
      renderMetrics(); renderRing(); renderList(); triageCalls();
      var sel = keepSel && current && rows.filter(function (r) { return r.id === current; })[0];
      if (sel && (!before || pending(before) !== pending(sel) || transcribing(before) !== transcribing(sel) || status(before) !== status(sel))) renderDetail(sel, true);
      clearTimeout(poll);
      poll = setTimeout(function () { if (!document.hidden) load(true); else poll = setTimeout(arguments.callee, 20000); }, 20000);
    }).catch(function (e) {
      if (e.code === 401) { var had = key; key = ""; store.set("desk.key", ""); showGate(had ? "That passcode didn't work." : ""); }
      else count.textContent = e.message;
    });
  }

  // ---- The three numbers (Volume, Time to respond, Satisfaction), in Rhode Island time ----
  function ymd(d) { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(d); }
  function inPeriod(r) {
    if (period === "all") return true;
    var a = ymd(new Date(r.Submitted)), b = ymd(new Date());
    return period === "today" ? a === b : a.slice(0, 7) === b.slice(0, 7);
  }
  function renderMetrics() {
    var withTests = !$("m-tests") || $("m-tests").checked;
    var rs = rows.filter(inPeriod).filter(function (r) { return withTests || !r.Test; }), calls = rs.filter(isCall).length;
    $("m-vol").textContent = rs.length;
    $("m-vol-s").textContent = calls + (calls === 1 ? " call" : " calls") + " · " + (rs.length - calls) + (rs.length - calls === 1 ? " message" : " messages");
    var t = rs.filter(function (r) { return r["Responded at"]; }).map(function (r) { return new Date(r["Responded at"]) - new Date(r.Submitted); }).sort(function (a, b) { return a - b; });
    var waiting = rs.filter(function (r) { return !r["Responded at"] && isOpen(r); }).length;
    $("m-ttr").textContent = t.length ? dur(t[Math.floor((t.length - 1) / 2)]) : "–";
    $("m-ttr-s").textContent = (t.length ? "median of " + t.length + " replied" : "no replies yet") + " · " + waiting + " waiting";
    var g = 0, o = 0, b = 0;
    rs.forEach(function (r) { if (r["User Feedback"] === "Good") g++; else if (r["User Feedback"] === "Okay") o++; else if (r["User Feedback"] === "Bad") b++; });
    var n = g + o + b;
    $("m-sat").textContent = n ? Math.round(100 * g / n) + "% good" : "–";
    $("m-sat-s").textContent = n ? g + " good · " + o + " okay · " + b + " bad" : "no ratings yet";
  }

  function renderRing() {
    var ring = rows.filter(ringing), el = $("desk-ring");
    el.hidden = !ring.length;
    el.innerHTML = ring.map(function (r) {
      return '<div class="ring-row">' + ICON.Call + '<span><strong>Incoming call</strong> from ' + esc(r.Name) + " · " + esc(r.Phone || "") + " · " + esc(when(r.Submitted)) + "</span>" +
        '<button type="button" class="btn btn-blue ring-claim" data-id="' + esc(r.id) + '">Claim call</button></div>';
    }).join("");
  }

  function shownRows() {
    var v = $("desk-view").value, ch = $("desk-ch").value, u = $("desk-urg").value;
    return rows.filter(function (r) {
      if (v === "open" && !isOpen(r)) return false;
      if (v === "done" && isOpen(r)) return false;
      if (ch && (r.Channel || "Message") !== ch) return false;
      return !u || r.Urgency === u;
    });
  }
  function renderList() {
    var shown = shownRows();
    count.textContent = shown.length + (shown.length === 1 ? " problem" : " problems");
    if (!shown.length) { list.innerHTML = '<li class="desk-none">Nothing here. Nice work.</li>'; return; }
    list.innerHTML = shown.map(function (r) {
      var snip = transcribing(r) ? "Transcribing the caller's message…" : (r.Problem || "").replace(/\s+/g, " ").slice(0, 120);
      var tags = pending(r) ? '<span class="pill pill-wait">' + (isCall(r) ? "Analyzing call…" : "AI working…") + "</span>" : pill(r.Urgency, "urg") + (r.Area ? '<span class="row-area">' + esc(r.Area) + "</span>" : "");
      return '<li><button type="button" class="desk-row' + (r.id === current ? " is-sel" : "") + (isOpen(r) ? "" : " is-done") + '" data-id="' + esc(r.id) + '">' +
        '<span class="row-top"><span class="row-name">' + (ICON[r.Channel] || ICON.Message) + esc(r.Name || "(no name)") + (r.Test ? '<span class="d-test">Test</span>' : "") + '</span><span class="row-time">' + esc(when(r.Submitted)) + "</span></span>" +
        '<span class="row-snip">' + esc(snip) + "</span>" +
        '<span class="row-tags">' + tags + (isOpen(r) ? "" : pill(status(r), "st")) + "</span></button></li>";
    }).join("");
  }

  // Calls are analyzed by the Worker. If one is still waiting after 3 minutes, search the brain here and ask again.
  function triageCalls() {
    if (!B) return;
    rows.filter(function (r) { return isCall(r) && pending(r) && !transcribing(r) && !triaging[r.id] && Date.now() - new Date(r.Submitted) > 180000; }).forEach(function (r) {
      triaging[r.id] = 1;
      B.load(PRE).then(function () { return B.ask(r.Problem || "", { max: 5 }); }).catch(function () { return { results: [] }; }).then(function (res) {
        var passages = (res.results || []).map(function (x, i) {
          return { n: i + 1, source: x.source.name, title: x.passage.title, url: x.passage.url, text: String(x.passage.text || "").replace(/\s+/g, " ").slice(0, 1500) };
        });
        return post("/desk/triage", { id: r.id, passages: passages, confident: !!res.confident });
      }).then(function () { load(true); }).catch(function () { delete triaging[r.id]; });
    });
  }

  function parseSources(s) {
    var out = {};
    String(s || "").split("\n").forEach(function (l) {
      var m = l.match(/^\[(\d+)\]\s*(.*?)\s*\((https?:\/\/[^)\s]+)\)\s*$/);
      if (m) out[m[1]] = { label: m[2], url: m[3] };
    });
    return out;
  }
  function renderAnswer(t, src) {
    var held = [];
    var h = esc(t || "").replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, function (m, label, u) { held.push('<a href="' + u + '" target="_blank" rel="noopener">' + label + "</a>"); return "\u0000" + (held.length - 1) + "\u0000"; })
      .replace(/(https?:\/\/[^\s<)]+[^\s<).,])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
      .replace(/\[(\d+)\]/g, function (m, n) { return src[n] ? '<a class="cite" href="' + esc(src[n].url) + '" target="_blank" rel="noopener" title="' + esc(src[n].label) + '">' + n + "</a>" : ""; });
    return h.split(/\n{2,}/).map(function (b) {
      var lines = b.split("\n");
      if (lines.every(function (l) { return /^\s*- /.test(l); })) return "<ul>" + lines.map(function (l) { return "<li>" + l.replace(/^\s*- /, "") + "</li>"; }).join("") + "</ul>";
      return "<p>" + lines.join("<br>") + "</p>";
    }).join("").replace(/\u0000(\d+)\u0000/g, function (m, i) { return held[+i]; });
  }

  function subjectFor(r) { return "Your message to the Governor's office (" + (r["Problem ID"] || "") + ")"; }
  function rateLinks(r) {
    if (!r["Feedback code"]) return "";
    var u = function (x) { return EP + "/rate?p=" + encodeURIComponent(r.id) + "&c=" + encodeURIComponent(r["Feedback code"]) + "&r=" + x; };
    return "\n\n---\nHow did we do? One click tells us:\nGood: " + u("Good") + "\nOkay: " + u("Okay") + "\nBad: " + u("Bad");
  }

  function renderDetail(r, soft) {
    current = r.id;
    var src = parseSources(r["Sources used"]);
    var body = soft && detail.querySelector("#d-body"), dirty = body && body.getAttribute("data-dirty");
    var draftNow = dirty ? body.value : (r["Draft reply"] || "");
    var toNow = soft && detail.querySelector("#d-to") ? detail.querySelector("#d-to").value : (r.Email || "");
    var notesNow = soft && detail.querySelector("#d-notes") ? detail.querySelector("#d-notes").value : (r["Call notes"] || "");
    var files = (r.Attachment || []).map(function (f) { return '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.name) + "</a>"; }).join(", ");
    // List only the sources the answer actually cites (numbered to match), so staff aren't sent to unrelated pages.
    var cited = {}; String(r.Answer || "").replace(/\[(\d+)\]/g, function (m, n) { cited[n] = 1; return m; });
    var srcKeys = Object.keys(src).filter(function (n) { return cited[n]; });
    var srcList = srcKeys.map(function (n) { return '<li value="' + n + '"><a href="' + esc(src[n].url) + '" target="_blank" rel="noopener">' + esc(src[n].label) + "</a></li>"; }).join("");
    var call = isCall(r), st = status(r);
    var owner = r["Claimed by"] ? '<span class="d-owner">Owner: <strong>' + esc(r["Claimed by"]) + "</strong></span>" : "";
    var actions = '<div class="d-actions">' + owner +
      (st === "Open" ? '<button type="button" class="btn btn-blue" id="d-claim">' + (ringing(r) ? "Claim call" : "Claim") + "</button>" : "") +
      (isOpen(r) ? '<button type="button" class="desk-btn" id="d-close">Close</button>' : '<button type="button" class="desk-btn" id="d-reopen">Reopen</button>') + "</div>";
    var rated = r["User Feedback"];
    detail.innerHTML =
      '<button type="button" class="desk-back" id="desk-back">&larr; All problems</button>' +
      '<header class="d-head"><p class="d-id">' + (ICON[r.Channel] || ICON.Message) + esc(r["Problem ID"]) + " · " + esc(full(r.Submitted)) + " · " + esc(call ? "Phone call" + (r["Call outcome"] ? " (" + r["Call outcome"] + ")" : ringing(r) ? " (ringing)" : "") : "via " + (r["Came from"] || "Website form")) + "</p>" +
      '<div class="d-tags">' + pill(st, "st") + (pending(r) ? '<span class="pill pill-wait">' + (call ? "Analyzing call…" : "AI working…") + "</span>" : pill(r.Urgency, "urg") + (r.Area ? '<span class="d-area">' + esc(r.Area) + " · " + esc(r["Review Team"] || "") + "</span>" : "")) + "</div></header>" +
      actions +
      '<section class="d-who"><h3>' + esc(r.Name) + "</h3><p>" +
        (r.Email ? '<a href="mailto:' + esc(r.Email) + '">' + esc(r.Email) + "</a>" : (call ? '<span class="d-miss">No email yet. Ask for it on the call and add it below.</span>' : "")) +
        (r.Phone ? ' · <a href="tel:' + esc(r.Phone.replace(/[^\d+]/g, "")) + '">' + esc(r.Phone) + "</a>" : "") +
        (r.City ? " · " + esc(r.City) : "") + "</p></section>" +
      '<section class="d-problem"><h4>' + (call ? "What the caller said" : "Problem") + "</h4>" +
        (transcribing(r) ? '<p class="desk-empty">Transcribing the message. This takes about a minute after the call.</p>' : "<p>" + esc(r.Problem).replace(/\n/g, "<br>") + "</p>") +
        (r.Recording ? '<audio controls preload="none" src="' + esc(r.Recording) + '"></audio>' : "") +
        (files ? '<p class="d-files"><strong>Attachment:</strong> ' + files + "</p>" : "") + "</section>" +
      (r["Quick reply"] && !/^\(none/.test(r["Quick reply"]) ? '<section class="d-quick"><h4>What the resident saw right away</h4><p>' + esc(r["Quick reply"]) + "</p></section>" : "") +
      '<details class="d-ai"' + (pending(r) ? "" : " open") + '><summary><h4>What the AI found</h4>' +
        (r["AI Review"] ? '<span class="d-review">AI review: ' + pill(r["AI Review"], "rev") + "</span>" : "") +
        (pending(r) ? "" : '<span class="d-conf">' + (r["Brain confident"] ? "Brain confident" : "Brain not confident") + "</span>") + "</summary>" +
        (pending(r) ? '<p class="desk-empty">Claude is writing the answer and the draft reply. This page checks again every 20 seconds.</p>' :
          '<div class="d-answer">' + renderAnswer(r.Answer, src) + "</div>" +
          (r["AI Review notes"] ? '<p class="d-notes"><strong>Review notes:</strong> ' + esc(r["AI Review notes"]) + "</p>" : "") +
          (srcList ? '<p class="d-srch">Sources</p><ol class="d-src">' + srcList + "</ol>" : "")) +
      "</details>" +
      (call ? callBlock(r, notesNow, rated) : "") +
      '<section class="d-mail"><h4>Reply by email</h4>' +
        '<div class="mail-box"><label class="mail-row"><span>To</span><input id="d-to" type="email" value="' + esc(toNow) + '" placeholder="' + (call ? "Ask the caller for their email" : "") + '"></label>' +
        '<label class="mail-row"><span>Subject</span><input id="d-subj" value="' + esc(subjectFor(r)) + '"></label>' +
        '<label class="sr" for="d-body">Message</label><textarea id="d-body" rows="12" placeholder="' + (pending(r) ? "The AI draft will appear here in a moment." : "Write a reply.") + '">' + esc(draftNow) + "</textarea>" +
        '<div class="mail-go"><button type="button" class="btn btn-blue" id="d-gmail">Open in Gmail</button>' +
        '<button type="button" class="desk-btn" id="d-sent"' + (r["Responded at"] && !call ? " disabled" : "") + '>Mark as sent</button>' +
        '<button type="button" class="desk-btn" id="d-save">Save draft</button><button type="button" class="desk-btn" id="d-copy">Copy</button>' +
        '<span class="d-status" id="d-mail-st" role="status"></span></div></div>' +
        '<p class="lab-note">Opening in Gmail adds a "How did we do?" line with Good, Okay and Bad links. After you send, press Mark as sent: it stamps the reply time for the Time to respond number. Later, simple cases could send on their own.</p></section>' +
      (call ? "" : callBlock(r, notesNow, rated)) +
      (rated && !call ? '<p class="d-rated">Resident rated this: ' + pill(rated, "rev") + (r["User Feedback (text)"] ? " · “" + esc(r["User Feedback (text)"]) + "”" : "") + "</p>" : "") +
      '<p class="d-notion"><a href="' + esc(r.url) + '" target="_blank" rel="noopener">Open in Notion</a></p>';
    if (dirty) detail.querySelector("#d-body").setAttribute("data-dirty", "1");
    app.classList.add("show-detail");
    list.querySelectorAll(".desk-row").forEach(function (b) { b.classList.toggle("is-sel", b.getAttribute("data-id") === r.id); });
    if (!soft) detail.scrollTop = 0;
  }
  function callBlock(r, notesNow, rated) {
    var call = isCall(r);
    return '<section class="d-call"><h4>' + (call ? "Call notes" : "Call log") + "</h4>" +
      (call ? "" : '<label class="choice"><input type="checkbox" id="d-called"' + (r["Called back"] ? " checked" : "") + "> Called the resident back</label>") +
      '<label class="sr" for="d-notes">Call notes</label><textarea id="d-notes" rows="4" placeholder="What was discussed, next steps…">' + esc(notesNow) + "</textarea>" +
      '<div class="d-rate"><span>' + (call ? "Before you hang up, ask: “How did we do today?”" : "If you spoke with them: “How did we do today?”") + "</span>" +
        ["Good", "Okay", "Bad"].map(function (x) { return '<button type="button" class="rate-b' + (rated === x ? " is-on" : "") + '" data-r="' + x + '">' + x + "</button>"; }).join("") + "</div>" +
      '<div class="mail-go"><button type="button" class="desk-btn" id="d-call-save">Save notes</button><span class="d-status" id="d-call-st" role="status"></span></div></section>';
  }

  function cur() { return rows.filter(function (x) { return x.id === current; })[0]; }
  function save(body, st, quiet) {
    if (st) st.textContent = "Saving…";
    return post("/desk/update", Object.assign({ id: current }, body)).then(function () {
      if (st) st.textContent = "Saved";
      var r = cur();
      if (r) {
        var map = { draft: "Draft reply", called: "Called back", callNotes: "Call notes", email: "Email", status: "Status", feedback: "User Feedback", claimedBy: "Claimed by" };
        Object.keys(map).forEach(function (k) { if (k in body) r[map[k]] = body[k]; });
        if ((body.responded || body.claim) && !r["Responded at"]) r["Responded at"] = new Date().toISOString();
        if (body.claim) { r.Status = "In progress"; if (isCall(r) && !r["Call outcome"]) r["Call outcome"] = "Answered live"; }
        renderMetrics(); renderRing(); renderList();
        if (!quiet) renderDetail(r, true);
      }
    }).catch(function (e) { if (st) st.textContent = e.message; });
  }
  function askName() {
    var n = window.prompt("Your name, so the team knows who owns what:", me || "");
    if (n && n.trim()) { me = n.trim().slice(0, 60); store.set("desk.agent", me); showMe(); }
    return me;
  }
  function claim(id) {
    var r = rows.filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    if (!me && !askName()) return;
    renderDetail(r);
    save({ claim: true, claimedBy: me }, null);
  }

  list.addEventListener("click", function (e) {
    var b = e.target.closest(".desk-row");
    if (!b) return;
    var r = rows.filter(function (x) { return x.id === b.getAttribute("data-id"); })[0];
    if (r) renderDetail(r);
  });
  $("desk-ring").addEventListener("click", function (e) { var b = e.target.closest(".ring-claim"); if (b) claim(b.getAttribute("data-id")); });
  detail.addEventListener("input", function (e) { if (e.target.id === "d-body") e.target.setAttribute("data-dirty", "1"); });
  detail.addEventListener("click", function (e) {
    var id = e.target.id, r = cur();
    if (!r) return;
    if (id === "desk-back") { app.classList.remove("show-detail"); return; }
    if (id === "d-claim") { claim(r.id); return; }
    if (id === "d-close") { save({ status: "Closed" }, null); return; }
    if (id === "d-reopen") { save({ status: "Open" }, null); return; }
    var to = detail.querySelector("#d-to"), bd = detail.querySelector("#d-body"), mst = detail.querySelector("#d-mail-st");
    if (id === "d-gmail") {
      if (!to.value.trim()) { mst.textContent = "Add an email address first"; to.focus(); return; }
      if (to.value.trim() !== (r.Email || "")) save({ email: to.value.trim() }, null, true);
      var u = "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(to.value.trim()) +
        "&su=" + encodeURIComponent(detail.querySelector("#d-subj").value) + "&body=" + encodeURIComponent(bd.value + rateLinks(r));
      window.open(u, "_blank", "noopener");
      mst.textContent = "After you send it, press Mark as sent.";
      return;
    }
    if (id === "d-sent") { save({ status: "Responded", responded: true, draft: bd.value }, mst); return; }
    if (id === "d-save") {
      var b2 = { draft: bd.value };
      if (to.value.trim() !== (r.Email || "")) b2.email = to.value.trim();
      save(b2, mst, true).then(function () { bd.removeAttribute("data-dirty"); });
      return;
    }
    if (id === "d-copy") {
      (navigator.clipboard ? navigator.clipboard.writeText(bd.value + rateLinks(r)) : Promise.reject()).then(function () { mst.textContent = "Copied, with the rating links"; }, function () { mst.textContent = "Select the text and copy it"; });
      return;
    }
    var rb = e.target.closest(".rate-b");
    if (rb) { save({ feedback: rb.getAttribute("data-r") }, detail.querySelector("#d-call-st"), true).then(function () {
      detail.querySelectorAll(".rate-b").forEach(function (x) { x.classList.toggle("is-on", x === rb); }); }); return; }
    if (id === "d-call-save") {
      var called = detail.querySelector("#d-called"), b3 = { callNotes: detail.querySelector("#d-notes").value };
      if (called) { b3.called = called.checked; if (called.checked) b3.responded = true; }
      if (to && to.value.trim() !== (r.Email || "")) b3.email = to.value.trim();
      save(b3, detail.querySelector("#d-call-st"), true);
    }
  });
  ["desk-view", "desk-ch", "desk-urg"].forEach(function (i) { $(i).addEventListener("change", renderList); });
  if ($("m-tests")) {
    $("m-tests").checked = store.get("desk.tests") !== "0";
    $("m-tests").addEventListener("change", function () { store.set("desk.tests", this.checked ? "1" : "0"); renderMetrics(); });
  }
  document.querySelectorAll(".m-period button").forEach(function (b) {
    b.addEventListener("click", function () {
      period = b.getAttribute("data-p");
      document.querySelectorAll(".m-period button").forEach(function (x) { x.classList.toggle("is-on", x === b); });
      renderMetrics();
    });
  });
  $("desk-refresh").addEventListener("click", function () { load(true); });
  $("desk-me").addEventListener("click", askName);
  $("desk-out").addEventListener("click", function () {
    key = ""; rows = []; current = null; clearTimeout(poll); store.set("desk.key", "");
    list.innerHTML = ""; detail.innerHTML = '<p class="desk-empty">Select a problem to see the details.</p>';
    showGate("");
  });
  gate.addEventListener("submit", function (e) { e.preventDefault(); key = $("desk-key").value.trim(); if (key) load(); });

  // ---- Call simulator: walks through the phone line's real script (GET /voice/script) ----
  var sim = $("sim"), simLog = $("sim-log"), simForm = $("sim-form"), script = null, call = {};
  function line(who, t) { var p = document.createElement("p"); p.className = "sim-" + who; p.textContent = t; simLog.appendChild(p); simLog.scrollTop = simLog.scrollHeight; }
  function fillT(t) { return t.replace(/\{(\w+)\}/g, function (m, k) { return call[k] || ""; }); }
  function spoken(n) { var d = String(n).replace(/\D/g, ""); return d.length === 10 ? d.slice(0, 3) + "-" + d.slice(3, 6) + "-" + d.slice(6) : n; }
  function step(n) {
    if (n === 0) {
      simForm.innerHTML = '<label>Calling from<input name="from" value="401-555-' + String(Math.floor(1000 + Math.random() * 9000)) + '"></label>' +
        '<label>Office hours<select name="hours"><option value="real">Use the real clock</option><option value="open">Pretend we are open</option><option value="closed">Pretend we are closed</option></select></label>' +
        '<button class="btn btn-blue" type="submit">Place the call</button>';
    } else if (n === 1) {
      line("line", script.greeting); line("line", script.name);
      simForm.innerHTML = '<label>Say your name<input name="name" required placeholder="First and last name"></label><button class="btn btn-blue" type="submit">Say it</button>';
    } else if (n === 2) {
      line("line", fillT(script.number));
      simForm.innerHTML = '<label>Keypad<input name="digits" inputmode="numeric" placeholder="1, or a different number"></label><button class="btn btn-blue" type="submit">Press</button>';
    } else if (n === 3) {
      line("line", script.problem); line("beep", "(beep)");
      simForm.innerHTML = '<label>Leave your message<textarea name="problem" rows="4" required placeholder="What do you need help with?"></textarea></label><button class="btn btn-blue" type="submit">Hang up after the message</button>';
    }
    simForm.setAttribute("data-step", n);
    var f = simForm.querySelector("input,textarea"); if (f) f.focus();
  }
  simForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var n = +simForm.getAttribute("data-step"), d = new FormData(simForm);
    if (n === 0) { call.phone = d.get("from"); call.hours = d.get("hours"); call.number = spoken(call.phone); step(1); }
    else if (n === 1) { call.name = String(d.get("name")).trim(); call.first = call.name.split(" ")[0]; line("caller", call.name); step(2); }
    else if (n === 2) { var dg = String(d.get("digits") || "").replace(/\D/g, ""); line("caller", dg ? "(presses " + dg + ")" : "(waits)"); if (dg.length >= 10) { call.phone = dg; call.number = spoken(dg); } step(3); }
    else if (n === 3) {
      line("caller", d.get("problem"));
      simForm.innerHTML = '<p class="desk-empty">Saving the call…</p>';
      var open = call.hours === "open" ? true : call.hours === "closed" ? false : undefined;
      post("/desk/simulate-call", { name: call.name, phone: call.phone, problem: d.get("problem"), open: open }).then(function (r) {
        line("line", fillT(r.open ? script.open : script.closed).replace("{next}", "tomorrow morning"));
        line("note", r.open ? "Ringing the desk… " + r.id + " is waiting to be claimed." : r.id + " is saved as an after-hours voicemail for the team.");
        simForm.innerHTML = '<button class="btn btn-blue" type="button" id="sim-done">See it in the desk</button>';
        $("sim-done").addEventListener("click", function () { sim.close(); load(true).then(function () { var x = rows.filter(function (y) { return y["Problem ID"] === r.id; })[0]; if (x) renderDetail(x); }); });
      }).catch(function (er) { line("note", er.message); });
    }
  });
  $("desk-sim").addEventListener("click", function () {
    simLog.innerHTML = ""; call = {};
    var go = function () { step(0); if (sim.showModal) sim.showModal(); else sim.setAttribute("open", ""); };
    if (script) go();
    else fetch(EP + "/voice/script").then(function (r) { return r.json(); }).then(function (j) { script = j; go(); }).catch(function () { count.textContent = "Couldn't load the phone script"; });
  });
  sim.querySelector(".sim-x").addEventListener("click", function () { sim.close(); });

  showMe();
  if (!EP) { showGate("The desk isn't connected."); return; }
  // Try without a passcode first: while the Desk is open (Worker setting DESK_OPEN) it loads for anyone.
  // If the Worker asks for a passcode (401), the gate shows.
  load();
})();
