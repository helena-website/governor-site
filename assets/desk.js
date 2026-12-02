/* Service Desk (prototype).

   The page asks the Worker for problems (GET /desk/problems) with the staff passcode in the
   X-Desk-Key header. The Worker checks it against its DESK_KEY secret, reads GS-Problems from
   Notion with its own token, and returns the rows. Saving a draft or a call goes back the same
   way (POST /desk/update). The browser never holds the Notion token or the Anthropic key; the
   passcode is kept in this browser only (localStorage) until someone presses Lock. */
(function () {
  "use strict";
  var app = document.getElementById("desk-app"), gate = document.getElementById("desk-gate");
  if (!app || !gate) return;
  var EP = (app.getAttribute("data-endpoint") || "").replace(/\/$/, "");
  var KEY_STORE = "desk.key", key = "";
  try { key = localStorage.getItem(KEY_STORE) || ""; } catch (e) {}
  var list = document.getElementById("desk-list"), detail = document.getElementById("desk-detail");
  var urg = document.getElementById("desk-urg"), count = document.getElementById("desk-count");
  var rows = [], current = null, poll = null;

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
  function pill(v, kind) { return v ? '<span class="pill pill-' + kind + "-" + esc(v.toLowerCase().replace(/[^a-z]/g, "")) + '">' + esc(v) + "</span>" : ""; }
  function pending(r) { return !r.Answer; }

  function api(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ "X-Desk-Key": key }, opts.headers || {});
    return fetch(EP + path, opts).then(function (res) {
      if (res.status === 401) { var e = new Error("Wrong passcode"); e.code = 401; throw e; }
      if (!res.ok) throw new Error("The desk couldn't be reached (" + res.status + ").");
      return res.json();
    });
  }

  function showGate(msg) {
    app.hidden = true; gate.hidden = false;
    var err = document.getElementById("desk-err");
    err.hidden = !msg; err.textContent = msg || "";
    document.getElementById("desk-key").focus();
  }

  function load(keepSel) {
    count.textContent = "Loading…";
    return api("/desk/problems").then(function (j) {
      try { localStorage.setItem(KEY_STORE, key); } catch (e) {}
      gate.hidden = true; app.hidden = false;
      var before = rows.filter(function (r) { return r.id === current; })[0];
      rows = j.problems || [];
      renderList();
      // Re-draw the open problem only when the AI has just finished it, so typing isn't interrupted.
      var sel = keepSel && current && rows.filter(function (r) { return r.id === current; })[0];
      if (sel && (!before || pending(before) !== pending(sel))) renderDetail(sel, true);
      schedulePoll();
    }).catch(function (e) {
      if (e.code === 401) { key = ""; try { localStorage.removeItem(KEY_STORE); } catch (x) {} showGate("That passcode didn't work."); }
      else count.textContent = e.message;
    });
  }

  // While the AI is still working on a problem, check again every 15 seconds (up to 2 minutes).
  var polls = 0;
  function schedulePoll() {
    clearTimeout(poll);
    if (rows.some(pending) && polls < 8) { polls++; poll = setTimeout(function () { load(true); }, 15000); }
    else polls = 0;
  }

  function renderList() {
    var f = urg.value, shown = rows.filter(function (r) { return !f || r.Urgency === f; });
    count.textContent = shown.length + (shown.length === 1 ? " problem" : " problems");
    if (!shown.length) { list.innerHTML = '<li class="desk-none">No problems yet.</li>'; return; }
    list.innerHTML = shown.map(function (r) {
      var snip = (r.Problem || "").replace(/\s+/g, " ").slice(0, 120);
      return '<li><button type="button" class="desk-row' + (r.id === current ? " is-sel" : "") + (r["Called back"] ? " is-done" : "") + '" data-id="' + esc(r.id) + '">' +
        '<span class="row-top"><span class="row-name">' + esc(r.Name || "(no name)") + '</span><span class="row-time">' + esc(when(r.Submitted)) + "</span></span>" +
        '<span class="row-snip">' + esc(snip) + "</span>" +
        '<span class="row-tags">' + (pending(r) ? '<span class="pill pill-wait">AI working…</span>' : pill(r.Urgency, "urg") + (r.Area ? '<span class="row-area">' + esc(r.Area) + "</span>" : "")) + "</span>" +
        "</button></li>";
    }).join("");
  }

  // Sources are saved as "[1] Source: title (url)" lines. Turn the answer's [n] into links to them.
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
    var blocks = h.split(/\n{2,}/).map(function (b) {
      var lines = b.split("\n");
      if (lines.every(function (l) { return /^\s*- /.test(l); })) return "<ul>" + lines.map(function (l) { return "<li>" + l.replace(/^\s*- /, "") + "</li>"; }).join("") + "</ul>";
      return "<p>" + lines.join("<br>") + "</p>";
    });
    return blocks.join("").replace(/\u0000(\d+)\u0000/g, function (m, i) { return held[+i]; });
  }

  function subjectFor(r) { return "Your message to the Governor's office (" + (r["Problem ID"] || "") + ")"; }

  function renderDetail(r, soft) {
    current = r.id;
    var src = parseSources(r["Sources used"]);
    var editing = soft && detail.querySelector("#d-body") && detail.querySelector("#d-body").getAttribute("data-dirty");
    var draftNow = editing ? detail.querySelector("#d-body").value : (r["Draft reply"] || "");
    var notesNow = soft && detail.querySelector("#d-notes") ? detail.querySelector("#d-notes").value : (r["Call notes"] || "");
    var files = (r.Attachment || []).map(function (f) { return '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.name) + "</a>"; }).join(", ");
    var srcList = Object.keys(src).map(function (n) { return '<li><a href="' + esc(src[n].url) + '" target="_blank" rel="noopener">' + esc(src[n].label) + "</a></li>"; }).join("");
    detail.innerHTML =
      '<button type="button" class="desk-back" id="desk-back">&larr; All problems</button>' +
      '<header class="d-head"><p class="d-id">' + esc(r["Problem ID"]) + " · " + esc(full(r.Submitted)) + " · via " + esc(r["Came from"] || "Website form") + "</p>" +
      '<div class="d-tags">' + (pending(r) ? '<span class="pill pill-wait">AI working…</span>' : pill(r.Urgency, "urg") + (r.Area ? '<span class="d-area">' + esc(r.Area) + " · " + esc(r["Review Team"] || "") + "</span>" : "")) + "</div></header>" +
      '<section class="d-who"><h3>' + esc(r.Name) + "</h3><p>" +
        (r.Email ? '<a href="mailto:' + esc(r.Email) + '">' + esc(r.Email) + "</a>" : "") +
        (r.Phone ? ' · <a href="tel:' + esc(r.Phone.replace(/[^\d+]/g, "")) + '">' + esc(r.Phone) + "</a>" : "") +
        (r.City ? " · " + esc(r.City) : "") + "</p></section>" +
      '<section class="d-problem"><h4>Problem</h4><p>' + esc(r.Problem).replace(/\n/g, "<br>") + "</p>" + (files ? '<p class="d-files"><strong>Attachment:</strong> ' + files + "</p>" : "") + "</section>" +
      '<details class="d-ai"' + (pending(r) ? "" : " open") + '><summary><h4>What the AI found</h4>' +
        (r["AI Review"] ? '<span class="d-review">AI review: ' + pill(r["AI Review"], "rev") + "</span>" : "") +
        '<span class="d-conf">' + (r["Brain confident"] ? "Brain confident" : "Brain not confident") + "</span></summary>" +
        (pending(r) ? '<p class="desk-empty">Claude is writing the answer and the draft reply. This page checks again every 15 seconds.</p>' :
          '<div class="d-answer">' + renderAnswer(r.Answer, src) + "</div>" +
          (r["AI Review notes"] ? '<p class="d-notes"><strong>Review notes:</strong> ' + esc(r["AI Review notes"]) + "</p>" : "") +
          (srcList ? '<p class="d-srch">Sources</p><ol class="d-src">' + srcList + "</ol>" : "")) +
      "</details>" +
      '<section class="d-mail"><h4>Reply by email</h4>' +
        '<div class="mail-box"><label class="mail-row"><span>To</span><input id="d-to" value="' + esc(r.Email) + '"></label>' +
        '<label class="mail-row"><span>Subject</span><input id="d-subj" value="' + esc(subjectFor(r)) + '"></label>' +
        '<label class="sr" for="d-body">Message</label><textarea id="d-body" rows="12" placeholder="' + (pending(r) ? "The AI draft will appear here in a moment." : "Write a reply.") + '">' + esc(draftNow) + "</textarea>" +
        '<div class="mail-go"><button type="button" class="btn btn-blue" id="d-gmail">Open in Gmail to send</button>' +
        '<button type="button" class="desk-btn" id="d-save">Save draft</button><button type="button" class="desk-btn" id="d-copy">Copy</button>' +
        '<span class="d-status" id="d-mail-st" role="status"></span></div></div>' +
        '<p class="lab-note">AI drafted this from the answer above. Review and edit before sending. Later, simple cases could send on their own.</p></section>' +
      '<section class="d-call"><h4>Call log</h4>' +
        '<label class="choice"><input type="checkbox" id="d-called"' + (r["Called back"] ? " checked" : "") + "> Called the resident back</label>" +
        '<label class="sr" for="d-notes">Call notes</label><textarea id="d-notes" rows="4" placeholder="What was discussed, next steps…">' + esc(notesNow) + "</textarea>" +
        '<div class="mail-go"><button type="button" class="desk-btn" id="d-call-save">Save call</button><span class="d-status" id="d-call-st" role="status"></span></div></section>' +
      '<p class="d-notion"><a href="' + esc(r.url) + '" target="_blank" rel="noopener">Open in Notion</a></p>';
    if (editing) detail.querySelector("#d-body").setAttribute("data-dirty", "1");
    app.classList.add("show-detail");
    list.querySelectorAll(".desk-row").forEach(function (b) { b.classList.toggle("is-sel", b.getAttribute("data-id") === r.id); });
    if (!soft) detail.scrollTop = 0;
  }

  function save(body, st) {
    st.textContent = "Saving…";
    return api("/desk/update", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ id: current }, body)) })
      .then(function () {
        st.textContent = "Saved";
        var r = rows.filter(function (x) { return x.id === current; })[0];
        if (r) { if ("draft" in body) r["Draft reply"] = body.draft; if ("called" in body) r["Called back"] = body.called; if ("callNotes" in body) r["Call notes"] = body.callNotes; renderList(); }
      })
      .catch(function (e) { st.textContent = e.message; });
  }

  list.addEventListener("click", function (e) {
    var b = e.target.closest(".desk-row");
    if (!b) return;
    var r = rows.filter(function (x) { return x.id === b.getAttribute("data-id"); })[0];
    if (r) renderDetail(r);
  });
  detail.addEventListener("input", function (e) { if (e.target.id === "d-body") e.target.setAttribute("data-dirty", "1"); });
  detail.addEventListener("click", function (e) {
    var id = e.target.id;
    if (id === "desk-back") { app.classList.remove("show-detail"); return; }
    if (id === "d-gmail") {
      var u = "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(detail.querySelector("#d-to").value) +
        "&su=" + encodeURIComponent(detail.querySelector("#d-subj").value) + "&body=" + encodeURIComponent(detail.querySelector("#d-body").value);
      window.open(u, "_blank", "noopener");
      return;
    }
    if (id === "d-save") { var bd = detail.querySelector("#d-body"); save({ draft: bd.value }, detail.querySelector("#d-mail-st")).then(function () { bd.removeAttribute("data-dirty"); }); return; }
    if (id === "d-copy") {
      var t = detail.querySelector("#d-body").value, st = detail.querySelector("#d-mail-st");
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { st.textContent = "Copied"; }, function () { st.textContent = "Select the text and copy it"; });
      return;
    }
    if (id === "d-call-save") save({ called: detail.querySelector("#d-called").checked, callNotes: detail.querySelector("#d-notes").value }, detail.querySelector("#d-call-st"));
  });
  urg.addEventListener("change", renderList);
  document.getElementById("desk-refresh").addEventListener("click", function () { polls = 0; load(true); });
  document.getElementById("desk-out").addEventListener("click", function () {
    key = ""; rows = []; current = null; clearTimeout(poll);
    try { localStorage.removeItem(KEY_STORE); } catch (e) {}
    list.innerHTML = ""; detail.innerHTML = '<p class="desk-empty">Select a problem to see the details.</p>';
    showGate("");
  });
  gate.addEventListener("submit", function (e) {
    e.preventDefault();
    key = document.getElementById("desk-key").value.trim();
    if (key) load();
  });

  if (!EP) { showGate("The desk isn't connected."); return; }
  if (key) load(); else showGate("");
})();
