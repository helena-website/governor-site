/* /ask/ page: a Claude-style chat on the brain.

   1. The brain (assets/brain.js) finds the best passages from the approved sources.
   2. If an AI endpoint is set (<meta name="ask-endpoint">), the passages and the question go to
      the Worker, and Claude writes the answer from those passages only, citing them as [1], [2].
      The answer streams in as plain text.
   3. With no endpoint (or if it fails), the page writes the answer itself from the top passages
      (Layer A), so the prototype always works.

   Emergencies (911) and crisis (988) are answered here and never reach the model.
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
    var h = esc(text)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\b(https?:\/\/[^\s<)]+[^\s<).,])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
      .replace(/\b(\(?\d{3}\)?[ -.]?\d{3}[ -.]\d{4})\b/g, function (m) { return '<a href="tel:+1' + m.replace(/\D/g, "") + '">' + m + "</a>"; })
      .replace(/\[(\d+)\]/g, function (m, n) {
        var c = cites[n - 1];
        return c ? '<a class="cite-ref" href="' + esc(c.passage.url) + '" target="_blank" rel="noopener" title="' + esc(c.source.name) + '">' + n + "</a>" : "";
      });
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
    copy: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 15V6a2 2 0 0 1 2-2h8" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    retry: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    person: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
  };
  function actions() {
    return '<div class="msg-actions"><button type="button" class="act act-copy" title="Copy">' + ICON.copy + '<span class="sr">Copy</span></button>' +
      '<button type="button" class="act act-retry" title="Retry">' + ICON.retry + '<span class="sr">Retry</span></button>' +
      '<button type="button" class="act-person">' + ICON.person + "Talk to a person</button></div>";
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
      body: JSON.stringify({ question: text, town: r.town ? r.town.town : null, passages: passages, history: hist })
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
    body.innerHTML = '<div class="thinking"><span class="spark" aria-hidden="true"></span><span class="sr">Thinking</span></div>';

    function finish(answerText, cites) {
      body.innerHTML = '<div class="answer">' + render(answerText, cites) + "</div>" + sourcesHtml(cites) + actions();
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
      if (ENDPOINT) aiAnswer(text, r, chunk, function () { finish(acc, cites); }, function () { if (!acc) local(); else finish(acc, cites); });
      else setTimeout(local, 350);
    }).catch(function () {
      body.innerHTML = "<p>Sorry, I couldn't load my sources. Please call Constituent Services at (401) 222-2080.</p>";
      busy = false; send.disabled = false;
    });
  }

  // Copy, retry and Talk to a person.
  log.addEventListener("click", function (e) {
    var m = e.target.closest(".msg");
    if (!m) return;
    if (e.target.closest(".act-copy")) {
      var t = (m.getAttribute("data-text") || "").replace(/\s*\[\d+\]/g, "");
      if (navigator.clipboard) navigator.clipboard.writeText(t).catch(function () {});
      var b = e.target.closest(".act-copy"); b.classList.add("done"); setTimeout(function () { b.classList.remove("done"); }, 1200);
      return;
    }
    if (e.target.closest(".act-retry")) { history.splice(-2, 2); ask(m.getAttribute("data-q") || "", m); return; }
    if (!e.target.closest(".act-person") || log.querySelector(".handoff")) return;
    var r = row("bot");
    r.querySelector(".msg-body").innerHTML =
      "<p>I'll send this to the Governor's Constituent Services team. A real person reads every message and gets back to you, usually within 2 business days.</p>" +
      '<form class="handoff">' +
      '<label>What do you need help with?<textarea name="q" rows="3" required>' + esc(m.getAttribute("data-q") || "") + "</textarea></label>" +
      '<div class="handoff-row"><label>Your name<input name="name" autocomplete="name" required></label>' +
      '<label>Email or phone<input name="contact" autocomplete="email" required></label></div>' +
      '<label><span>City or town <span class="opt">(optional)</span></span><input name="town" autocomplete="address-level2"></label>' +
      '<div class="handoff-go"><button type="submit" class="btn-send-person">Send to a person</button></div></form>';
    var f = r.querySelector("form");
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var d = new FormData(f), id = "CS-" + String(Date.now()).slice(-5);
      var t = { id: id, created: new Date().toISOString(), channel: "Chat", status: "New", question: d.get("q"),
                name: d.get("name"), contact: d.get("contact"), town: d.get("town"), transcript: history.slice() };
      var saved = function (where) {
        f.outerHTML = '<p class="sent"><strong>Sent.</strong> Your reference number is ' + esc(id) + '.</p><p class="msg-small">' + where + "</p>";
      };
      if (ENDPOINT) {
        fetch(ENDPOINT + "/handoff", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(t) })
          .then(function (res) { if (!res.ok) throw 0; return res.json(); })
          .then(function (j) { id = j.id || id; saved("Prototype: this went to the test Service Desk."); })
          .catch(function () { keep(t); saved("Prototype: saved in your browser (the desk couldn't be reached)."); });
      } else { keep(t); saved("Prototype: nothing was sent. This request is saved in your browser."); }
    });
    f.querySelector("[name=name]").focus();
  });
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
