/* Have a problem (live prototype form).

   1. The brain (assets/brain.js) finds the best passages for the problem, the same way Ask does.
   2. The form, any attachment and those passages go to the Worker (POST /problem).
   3. The Worker saves a GS-Problems row in Notion and returns its reference number right away.
      Claude then writes the answer, review, Area, urgency and a draft reply in the background,
      for staff to see in the Service Desk. */
(function () {
  "use strict";
  var B = window.Brain, form = document.getElementById("problem-form");
  if (!form) return;
  var pre = (document.querySelector('link[rel="stylesheet"][href$="assets/site.css"]') || {}).getAttribute("href").replace("assets/site.css", "");
  var ENDPOINT = (form.getAttribute("data-endpoint") || "").replace(/\/$/, "");
  var MAX = 5 * 1024 * 1024;
  // Load the brain once the resident starts typing, so it's ready by the time they send.
  var warm = function () { if (B) B.load(pre).catch(function () {}); form.removeEventListener("focusin", warm); };
  form.addEventListener("focusin", warm);
  if (B && B.phoneDashes) B.phoneDashes(document.getElementById("p-phone"));

  function search(text, city) {
    if (!B) return Promise.resolve({ results: [] });
    return B.load(pre).then(function () { return B.ask(text, { max: 5 }); })
      .catch(function () { return { results: [] }; });
  }

  // Office hours in Rhode Island time (weekdays 8am to 5pm), for the "what happens next" line.
  function hours() {
    var o = {};
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "numeric", hour12: false })
        .formatToParts(new Date()).forEach(function (x) { o[x.type] = x.value; });
    } catch (e) { return { open: true, next: "tomorrow" }; }
    var day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(o.weekday), mins = (parseInt(o.hour, 10) % 24) * 60 + parseInt(o.minute, 10);
    var wk = day >= 1 && day <= 5;
    return { open: wk && mins >= 480 && mins < 1020, next: wk && mins < 480 ? "today" : day >= 1 && day <= 4 ? "tomorrow" : "Monday" };
  }

  window.ProblemForm = {
    submit: function (f) {
      var get = function (id) { var el = f.querySelector("#" + id); return el ? el.value.trim() : ""; };
      var fileEl = f.querySelector("#p-file"), file = fileEl && fileEl.files[0];
      if (file && file.size > MAX) return Promise.reject(new Error("The attachment is over 5 MB. Please send a smaller file."));
      if (file && !/^(image\/|application\/pdf$)/.test(file.type)) return Promise.reject(new Error("Please attach a PDF or an image."));
      if (!ENDPOINT) return Promise.reject(new Error("The service desk isn't connected."));
      var text = get("p-problem"), city = get("p-city");
      // Search on the problem alone: adding the city pulls in town home pages over the agency that can help.
      return search(text).then(function (r) {
        var passages = (r.results || []).map(function (x, i) {
          var t = x.passage.text.replace(/\s+/g, " ").trim().slice(0, 1500);
          return { n: i + 1, source: x.source.name, title: x.passage.title, url: x.passage.url, text: t };
        });
        var d = new FormData();
        d.append("name", get("p-name")); d.append("email", get("p-email")); d.append("phone", get("p-phone"));
        d.append("city", city || (r.town ? r.town.town : "")); d.append("problem", text); d.append("from", "Website form");
        d.append("confident", r.confident ? "1" : "0"); d.append("passages", JSON.stringify(passages));
        if (r.safety) d.append("safety", r.safety);
        if (file) d.append("file", file, file.name);
        d.append("stream", "1");
        // "While you wait": a short AI reply streams in under the confirmation. If none comes, fall back to the best link.
        var slot = "quick-" + Date.now(), last = null, tries = 0;
        var paint = function () {
          var el = document.getElementById(slot);
          if (!el) { if (!r.safety && tries++ < 40) setTimeout(paint, 150); return; }
          if (last.text) el.innerHTML = "<br><br><strong>While you wait, this may help:</strong> " + B.quickHtml(last.text);
          else if (last.done) el.innerHTML = B.usefulHtml ? B.usefulHtml(r, true) : "";
        };
        var onText = function (text, done) { last = { text: text, done: done }; paint(); };
        return fetch(ENDPOINT + "/problem", { method: "POST", body: d }).then(function (res) {
          if (res.status === 429) throw new Error("Too many messages from this connection. Please wait a few minutes, or call (401) 222-2080.");
          if (!res.ok) throw new Error("Something went wrong. Please try again, or call (401) 222-2080.");
          return B.readProblem(res, onText);
        }).then(function (j) {
          var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
          var email = esc(get("p-email")), h = hours();
          var note = h.open ? "A member of our Constituent Services team will email you at <strong>" + email + "</strong>, usually within one business day."
            : "We're closed right now. A member of our team will email you at <strong>" + email + "</strong> after we open " + (h.next === "Monday" ? "on Monday" : h.next) + " at 8am.";
          note += " If it gets more urgent, call (401) 222-2080, weekdays 8am to 5pm.";
          if (r.safety === "911") note = "<strong>If this is an emergency, call 911 now.</strong> " + note;
          else if (r.safety === "988") note = "<strong>You're not alone. Call or text 988</strong>, any time, day or night. " + note;
          if (j.fileNote) note += (note ? " " : "") + "Your attachment couldn't be saved, so please have it ready when we follow up.";
          note += r.safety ? "" : '<span id="' + slot + '" class="quick-slot"><br><br><strong>While you wait, this may help:</strong> <em>Looking for the right office…</em></span>';
          return { id: j.id, note: note };
        });
      });
    }
  };
})();
