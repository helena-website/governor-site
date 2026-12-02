/* /ask/ page: a Claude-style chat on the brain.

   1. The brain (assets/brain.js) finds the best passages from the approved sources.
   2. If an AI endpoint is set (<meta name="ask-endpoint">), the passages and the question go to
      the Worker, and Claude writes the answer from those passages only, citing them as [1], [2].
      The answer streams in as plain text.
   3. With no endpoint (or if it fails), the page writes the answer itself from the top passages
      (Layer A), so the prototype always works.

   Emergencies (911) and crisis (988) are answered here and never reach the model.
   The first answer of each chat is logged by the Worker (GS-Questions in Notion) and gets a one-click
   "Was this helpful?" survey; the click goes to the Worker's /feedback with this chat's random id.
   "Talk to a person" saves a request in this browser (localStorage "concierge.tickets"), or sends it
   to the Desk through the Worker when one is set. */
(function () {
  "use strict";
  var pre = "../";
  var B = window.Brain;
  var log = document.getElementById("chat-log"), form = document.getElementById("chat-form");
  var q = document.getElementById("chat-q"), empty = document.getElementById("chat-empty");
  var send = form && form.querySelector(".chat-send");
  if (!B || !form) return;
  var meta = document.querySelector('meta[name="ask-endpoint"]');
  var ENDPOINT = meta && meta.content ? meta.content.replace(/\/$/, "") : "";
  var esc = B.esc, answers = {}, history = [], busy = false;
  // A random id for this chat only: no name, no tracking across visits. Links survey clicks to the logged row.
  var CHAT = (window.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).toLowerCase();

  var mode = document.getElementById("chat-mode");
  if (mode) mode.textContent = ENDPOINT ? "AI answers from the brain" : "Search mode: answers quote the brain's sources (AI not connected yet)";

  B.load(pre).catch(function () {});
  fetch(pre + "brain/answers.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { (d && d.answers || []).forEach(function (a) { answers[a.id] = a; }); }).catch(function () {});

  function atBottom() { return window.innerHeight + window.scrollY >= document.body.scrollHeight - 160; }
  function scrollDown(force) { if (force || atBottom()) window.scrollTo({ top: document.body.scrollHeight }); }

  function row(who) {
    if (empty) { empty.remove(); empty = null; document.body.classList.add("chat-started"); }
    var r = document.createElement("div");
    r.className = "msg msg-" + who;
    r.innerHTML = '<div class="msg-body"></div>';
    log.appendChild(r);
    scrollDown(true);
    return r;
  }

  function host(u) { try { return new URL(u, location.href).hostname.replace(/^www\./, ""); } catch (e) { return ""; } }
  function trim(t, n) {
    t = t.replace(/\s+/g, " ").trim();
    if (t.length <= n) return t;
    var cut = t.slice(0, n), dot = cut.lastIndexOf(". ");
    return dot > n * 0.5 ? cut.slice(0, dot + 1) : cut.replace(/\s\S*$/, "") + "…";
  }
  function passageText(p, n) { return p.answer && answers[p.answer] ? answers[p.answer].a : trim(p.text, n || 420); }

  // Tiny renderer for the model's plain text: paragraphs, **bold**, "- " lists, [n] citations, links.
  function render(text, cites) {
    // Markdown links [text](https://...) become links first, held aside so the bare-URL and phone rules skip them.
    var held = [];
    var h = esc(text)
      .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, function (m, t, u) {
        held.push('<a href="' + u + '" target="_blank" rel="noopener">' + t + "</a>"); return "\u0000" + (held.length - 1) + "\u0000";
      })
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\b(https?:\/\/[^\s<)]+[^\s<).,])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
      .replace(/((?:\(\d{3}\) ?|\b\d{3}[ -.])\d{3}[ -.]\d{4})\b/g, function (m) { return '<a href="tel:+1' + m.replace(/\D/g, "") + '">' + m + "</a>"; })
      .replace(/\[(\d+)\]/g, function (m, n) {
        var c = cites[n - 1];
        return c ? '<a class="cite-ref" href="' + esc(c.passage.url) + '" target="_blank" rel="noopener" title="' + esc(c.source.name) + '">' + n + "</a>" : "";
      });
    h = h.replace(/\u0000(\d+)\u0000/g, function (m, i) { return held[i]; });
    var out = [], list = null;
    h.split(/\n/).forEach(function (line) {
      var li = /^\s*(?:[-*•]|\d+\.)\s+(.*)/.exec(line);
      if (li) { if (!list) { list = []; } list.push("<li>" + li[1] + "</li>"); return; }
      if (list) { out.push("<ul>" + list.join("") + "</ul>"); list = null; }
      if (line.trim()) out.push("<p>" + line + "</p>");
    });
    if (list) out.push("<ul>" + list.join("") + "</ul>");
    return out.join("");
  }

  function sourcesHtml(cites) {
    if (!cites.length) return "";
    return '<details class="sources"><summary>' + cites.length + " source" + (cites.length > 1 ? "s" : "") + "</summary><ol>" +
      cites.map(function (x) {
        var p = x.passage;
        return '<li><a href="' + esc(p.url) + '" target="_blank" rel="noopener"><span class="src-name">' + esc(x.source.name) +
          '</span><span class="src-page">' + esc(trim(p.title, 80)) + '</span><span class="src-host">' + esc(/^https?:/.test(p.url) ? host(p.url) : "this site") + "</span></a></li>";
      }).join("") + "</ol></details>";
  }

  var ICON = {
    person: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
  };
  function actions() {
    return '<div class="msg-actions"><button type="button" class="act-person">' + ICON.person + "Talk to a person</button></div>";
  }

  // Layer A: write the answer from the passages without a model.
  function localAnswer(r) {
    if (!r.results.length) return "I don't have anything on that in the sources I'm allowed to use. A person on the Governor's Constituent Services team can help: call (401) 222-2080, Monday to Friday, 8am to 5pm, or use Talk to a person below.";
    var top = r.results[0], lead = r.town ? "Since you mentioned " + r.town.town + ", here's what the town says. " : "";
    if (r.confident) {
      var others = r.results.slice(1, 3).map(function (x, i) { return "- " + x.source.name + " [" + (i + 2) + "]"; });
      return lead + (top.source.id === "answers" ? "Here's what the Governor's Constituent Services team says:" : "From " + top.source.name + ":") +
        "\n" + passageText(top.passage) + " [1]" + (others.length ? "\nAlso worth a look:\n" + others.join("\n") : "");
    }
    return "I'm not sure I have the right answer to that. These are the closest matches in my sources:\n" +
      r.results.map(function (x, i) { return "- " + x.source.name + ": " + trim(x.passage.title, 70) + " [" + (i + 1) + "]"; }).join("\n") +
      "\nIf none of these fit, Talk to a person below and someone on the Constituent Services team will look into it.";
  }

  // Fake streaming for the local answer, so both modes feel the same.
  function typeOut(text, onChunk, done) {
    var parts = text.match(/\S+\s*|\n/g) || [], i = 0;
    (function tick() {
      if (i >= parts.length) return done();
      onChunk(parts.slice(i, i + 3).join("")); i += 3;
      setTimeout(tick, 18);
    })();
  }

  function aiAnswer(text, r, onChunk, done, fail) {
    var passages = r.results.map(function (x, i) {
      return { n: i + 1, source: x.source.name, title: x.passage.title, url: x.passage.url, text: passageText(x.passage, 1500) };
    });
    var hist = history.slice(-6).map(function (m) { return { role: m.role, content: m.content }; });
    fetch(ENDPOINT + "/ask", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: text, town: r.town ? r.town.town : null, passages: passages, history: hist,
                             chat: CHAT, first: history.length === 0, confident: !!r.confident })
    }).then(function (res) {
      if (!res.ok || !res.body) throw new Error("ask " + res.status);
      var reader = res.body.getReader(), dec = new TextDecoder();
      (function pump() {
        reader.read().then(function (c) {
          if (c.done) return done();
          onChunk(dec.decode(c.value, { stream: true })); pump();
        }).catch(fail);
      })();
    }).catch(fail);
  }

  function ask(text, reuse) {
    text = text.trim();
    if (!text || busy) return;
    busy = true; send.disabled = true;
    if (!reuse) {
      var u = row("user");
      u.querySelector(".msg-body").innerHTML = "<p>" + esc(text).replace(/\n/g, "<br>") + "</p>";
    }
    var bot = reuse || row("bot"), body = bot.querySelector(".msg-body");
    bot.setAttribute("data-q", text);
    body.innerHTML = '<div class="thinking"><img class="seal" src="' + pre + 'assets/logo-on-white.svg" alt=""><span class="sr">Thinking</span></div>';

    function finish(answerText, cites, viaAI) {
      var survey = viaAI && history.length === 0 ? '<div class="survey" role="group" aria-label="Was this helpful?"><span>Was this helpful?</span>' +
        RATINGS.map(function (x) { return '<button type="button" class="survey-b" data-r="' + x + '">' + x + "</button>"; }).join("") + "</div>" : "";
      body.innerHTML = '<div class="answer">' + render(answerText, cites) + "</div>" + sourcesHtml(cites) + actions() + survey;
      bot.setAttribute("data-text", answerText);
      history.push({ role: "user", content: text }, { role: "assistant", content: answerText });
      busy = false; send.disabled = false; scrollDown();
    }

    B.load(pre).then(function () {
      var r = B.ask(text, { max: 5 });
      if (r.safety === "911") {
        body.innerHTML = '<div class="safety"><strong>If this is an emergency, call 911 now.</strong> This assistant can\'t help with emergencies.</div>';
        busy = false; send.disabled = false; return;
      }
      if (r.safety === "988") {
        body.innerHTML = '<div class="safety"><strong>You\'re not alone. Call or text 988</strong>, the Suicide and Crisis Lifeline, any time, day or night. If you\'re in danger right now, call 911.</div>';
        busy = false; send.disabled = false; return;
      }
      var cites = r.results, acc = "", started = false;
      function chunk(s) {
        if (!started) { started = true; body.innerHTML = '<div class="answer"></div>'; }
        acc += s;
        body.firstChild.innerHTML = render(acc, cites) + '<span class="caret" aria-hidden="true"></span>';
        scrollDown();
      }
      function local() { acc = ""; started = false; typeOut(localAnswer(r), chunk, function () { finish(acc, cites); }); }
      if (ENDPOINT) aiAnswer(text, r, chunk, function () { finish(acc, cites, true); }, function () { if (!acc) local(); else finish(acc, cites); });
      else setTimeout(local, 350);
    }).catch(function () {
      body.innerHTML = "<p>Sorry, I couldn't load my sources. Please call Constituent Services at (401) 222-2080.</p>";
      busy = false; send.disabled = false;
    });
  }

  // Talk to a person: a small version of the site's "Call us / Tell us about your problem" box.
  var officeOpen = true, nextOpen = "tomorrow";
  var dlg = document.getElementById("person"), pform = document.getElementById("person-form"), pdone = document.getElementById("person-done");
  function openNow() {
    var el = document.getElementById("open-now");
    if (!el || !window.Intl) return;
    var o = {};
    new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "numeric", hour12: false })
      .formatToParts(new Date()).forEach(function (x) { o[x.type] = x.value; });
    var day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(o.weekday), mins = (parseInt(o.hour, 10) % 24) * 60 + parseInt(o.minute, 10);
    var wk = day >= 1 && day <= 5, open = wk && mins >= 480 && mins < 1020;
    var next = wk && mins < 480 ? "today" : day >= 1 && day <= 4 ? "tomorrow" : "Monday";
    officeOpen = open; nextOpen = next;
    el.className = "open-now " + (open ? "is-open" : "is-closed");
    el.querySelector(".open-txt").textContent = open ? "Open now until 5pm" : "Closed now. We open " + next + " at 8am";
  }
  var RATINGS = ["Good", "Okay", "Bad"];
  log.addEventListener("click", function (e) {
    var b = e.target.closest(".survey-b");
    if (!b) return;
    var box = b.closest(".survey"), r = b.getAttribute("data-r");
    box.setAttribute("data-rated", r);
    box.innerHTML = '<span>Thanks for the feedback.</span><button type="button" class="survey-more">Tell us more</button>' +
      '<button type="button" class="survey-x" aria-label="Dismiss">&times;</button>';
    fetch(ENDPOINT + "/feedback", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat: CHAT, rating: r }) }).catch(function () {});
  });
  // "Tell us more": optional words that go with the rating, saved as "User Feedback (text)" in GS-Questions.
  var more = document.getElementById("more"), moreText = document.getElementById("more-text"), moreBox = null;
  var MORE_HINT = {
    Good: "\u201CIt pointed me to the right office, and I got help the same day.\u201D",
    Okay: "\u201CIt helped a little, but I still wasn't sure who to call.\u201D",
    Bad: "\u201CI needed help with my benefits, and the answer didn't point me anywhere.\u201D"
  };
  log.addEventListener("click", function (e) {
    var x = e.target.closest(".survey-x");
    if (x) { var sb = x.closest(".survey"); sb.innerHTML = "<span>Thanks for the feedback.</span>"; return; }
    var m = e.target.closest(".survey-more");
    if (!m || !more) return;
    moreBox = m.closest(".survey");
    moreText.value = ""; moreText.placeholder = MORE_HINT[moreBox.getAttribute("data-rated")] || MORE_HINT.Okay;
    more.querySelector(".more-send").disabled = true;
    if (more.showModal) more.showModal(); else more.setAttribute("open", "");
    moreText.focus();
  });
  if (more) {
    var shut = function () { if (more.close) more.close(); else more.removeAttribute("open"); };
    more.querySelector(".more-x").addEventListener("click", shut);
    more.querySelector(".more-cancel").addEventListener("click", shut);
    more.addEventListener("click", function (e) { if (e.target === more) shut(); });
    moreText.addEventListener("input", function () { more.querySelector(".more-send").disabled = !moreText.value.trim(); });
    document.getElementById("more-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var text = moreText.value.trim();
      if (!text) return;
      if (ENDPOINT) fetch(ENDPOINT + "/feedback", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat: CHAT, text: text, rating: moreBox && moreBox.getAttribute("data-rated") }) }).catch(function () {});
      if (moreBox) moreBox.innerHTML = "<span>Thank you. We read every note.</span>";
      shut();
    });
  }
  // Talk to a person opens a box right under the answer (12/2: was a popup, which rendered badly on phones).
  // A second click on the same button closes it.
  function closeBox() {
    if (!dlg) return;
    dlg.hidden = true;
    log.querySelectorAll(".act-person").forEach(function (x) { x.setAttribute("aria-expanded", "false"); });
  }
  log.addEventListener("click", function (e) {
    var b = e.target.closest(".act-person");
    if (!b || !dlg) return;
    var m = b.closest(".msg");
    if (!dlg.hidden && dlg._for === m) { closeBox(); return; }
    // Log the click on this chat's GS-Questions row (only AI-answered chats are logged).
    if (ENDPOINT && history.length) fetch(ENDPOINT + "/feedback", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat: CHAT, person: true }) }).catch(function () {});
    closeBox();
    pform.hidden = false; pdone.hidden = true; pform.reset(); dlg.classList.remove("is-sent");
    pform.elements.problem.value = (m && m.getAttribute("data-q")) || "";
    openNow();
    dlg._for = m;
    if (m) m.insertAdjacentElement("afterend", dlg);
    dlg.hidden = false; b.setAttribute("aria-expanded", "true");
    dlg.scrollIntoView({ block: "nearest", behavior: "smooth" });
    pform.elements.name.focus({ preventScroll: true });
  });
  if (dlg) {
    if (B.phoneDashes) B.phoneDashes(pform.elements.phone);
    dlg.querySelector(".person-x").addEventListener("click", closeBox);
    pform.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var d = new FormData(pform), id = "CS-" + String(Date.now()).slice(-5);
      var t = { id: id, created: new Date().toISOString(), channel: "Chat", status: "New", name: d.get("name"), email: d.get("email"),
                phone: d.get("phone"), town: d.get("town"), question: d.get("problem"), transcript: history.slice() };
      var btn = pform.querySelector("button[type=submit]");
      var help = "", rr = null, last = null;
      // The short AI reply streams into the confirmation; with none, show the best link instead.
      var paint = function () {
        var el = document.getElementById("ask-quick");
        if (!el || !last) return;
        if (last.text) el.querySelector(".quick-body").innerHTML = B.quickHtml(last.text);
        else if (last.done) { var u = B.usefulHtml ? B.usefulHtml(rr) : ""; if (u) el.outerHTML = u; else el.remove(); }
      };
      var onText = function (text, done) { last = { text: text, done: done }; paint(); };
      var done = function (note) {
        btn.disabled = false;
        dlg.classList.add("is-sent");
        pform.hidden = true; pdone.hidden = false;
        var first = esc(String(t.name || "").split(" ")[0]);
        var next = officeOpen ? "A member of our Constituent Services team will email you at <strong>" + esc(t.email) + "</strong>, usually within one business day."
          : "We're closed right now. A member of our team will email you at <strong>" + esc(t.email) + "</strong> after we open " + (nextOpen === "Monday" ? "on Monday" : nextOpen) + " at 8am.";
        pdone.innerHTML = '<div class="sent-check" aria-hidden="true">&#10003;</div>' +
          '<h3 class="sent-h">Thanks, ' + first + ". We've got it.</h3>" +
          '<p class="sent-ref">Your reference number is <strong>' + esc(id) + "</strong>.</p>" +
          '<div class="sent-next"><p class="sent-label">What happens next</p><p>' + next + "</p>" +
          "<p>If it gets more urgent, call us at <a href=\"tel:+14012222080\">(401) 222-2080</a>, weekdays 8am to 5pm. In an emergency, call 911.</p></div>" + help +
          '<p class="msg-small">' + note + '</p><div class="pf-go"><button type="button" class="btn-send-person" id="person-ok">Done</button></div>';
        document.getElementById("person-ok").addEventListener("click", closeBox);
        document.getElementById("person-ok").focus();
      };
      if (!ENDPOINT) { keep(t); done("Prototype: nothing was sent. This request is saved in your browser."); return; }
      btn.disabled = true;
      // Same path as the website's "Have a problem" form: it lands in GS-Problems for the Service Desk.
      B.load(pre).then(function () { return B.ask(t.question, { max: 5 }); }).catch(function () { return { results: [] }; })
        .then(function (r) {
          rr = r;
          help = r.safety ? "" : '<div class="sent-help" id="ask-quick"><p class="sent-label">While you wait, this may help</p><p class="quick-body"><em>Looking for the right office…</em></p></div>';
          var f = new FormData();
          f.append("name", t.name || ""); f.append("email", t.email || ""); f.append("phone", t.phone || ""); f.append("city", t.town || "");
          f.append("problem", t.question || ""); f.append("from", "Ask"); f.append("chat", CHAT); f.append("confident", r.confident ? "1" : "0");
          f.append("passages", JSON.stringify((r.results || []).map(function (x, i) {
            return { n: i + 1, source: x.source.name, title: x.passage.title, url: x.passage.url, text: passageText(x.passage, 1500) }; })));
          if (r.safety) f.append("safety", r.safety);
          f.append("stream", "1");
          return fetch(ENDPOINT + "/problem", { method: "POST", body: f });
        })
        .then(function (res) { if (!res.ok) throw 0; return B.readProblem(res, onText); })
        .then(function (j) { id = j.id || id; done("Prototype: this went to the test Service Desk."); paint(); })
        .catch(function () { keep(t); done("Prototype: saved in your browser (the desk couldn't be reached)."); });
    });
  }
  function keep(t) {
    try { var all = JSON.parse(localStorage.getItem("concierge.tickets") || "[]"); all.push(t); localStorage.setItem("concierge.tickets", JSON.stringify(all)); } catch (err) {}
  }

  form.addEventListener("submit", function (e) { e.preventDefault(); var t = q.value; if (busy || !t.trim()) return; q.value = ""; grow(); ask(t); });
  q.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  });
  function grow() { q.style.height = "auto"; q.style.height = Math.min(q.scrollHeight, 200) + "px"; send.classList.toggle("ready", !!q.value.trim()); }
  q.addEventListener("input", grow);
  document.querySelectorAll(".starter").forEach(function (b) {
    b.addEventListener("click", function () { ask(b.getAttribute("data-q") || b.textContent); q.focus(); });
  });
})();
