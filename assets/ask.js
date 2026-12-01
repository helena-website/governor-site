/* /ask/ page: a chat that answers from the brain (Layer A: no AI model).
   Every answer shows its sources. When the brain isn't sure, it says so and offers a person.
   "Talk to a person" saves a sample request in this browser (localStorage "concierge.tickets"),
   which the Desk prototype will read. Nothing is sent anywhere. */
(function () {
  "use strict";
  var pre = "../";
  var B = window.Brain;
  var log = document.getElementById("chat-log"), form = document.getElementById("chat-form");
  var q = document.getElementById("chat-q"), empty = document.getElementById("chat-empty");
  if (!B || !form) return;
  var esc = B.esc, answers = {}, history = [];

  B.load(pre).catch(function () {});
  fetch(pre + "brain/answers.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { (d && d.answers || []).forEach(function (a) { answers[a.id] = a; }); }).catch(function () {});

  function scrollDown() { window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" }); }

  function bubble(who, html) {
    if (empty) { empty.remove(); empty = null; }
    var row = document.createElement("div");
    row.className = "msg msg-" + who;
    row.innerHTML = '<div class="msg-body">' + html + "</div>";
    log.appendChild(row);
    scrollDown();
    return row;
  }

  function host(u) { try { return new URL(u, location.href).hostname.replace(/^www\./, ""); } catch (e) { return ""; } }
  function srcLink(x, i) {
    var p = x.passage, h = /^https?:/.test(p.url) ? host(p.url) : "this site";
    return '<a class="cite" href="' + esc(p.url) + '" target="_blank" rel="noopener"><span class="cite-n">' + i + "</span>" +
      '<span class="cite-t">' + esc(x.source.name) + '</span><span class="cite-h">' + esc(h) + "</span></a>";
  }
  function trim(t, n) {
    t = t.replace(/\s+/g, " ").trim();
    if (t.length <= n) return t;
    var cut = t.slice(0, n), dot = cut.lastIndexOf(". ");
    return (dot > n * 0.5 ? cut.slice(0, dot + 1) : cut.replace(/\s\S*$/, "") + "…");
  }
  function passageText(p) {
    if (p.answer && answers[p.answer]) return answers[p.answer].a;
    return trim(p.text, 420);
  }
  function personBtn() { return '<div class="msg-actions"><button type="button" class="btn-person">Talk to a person</button></div>'; }

  function answer(text) {
    var r = B.ask(text, { max: 4 });
    if (r.safety === "911") {
      return '<div class="safety"><strong>If this is an emergency, call 911 now.</strong> This assistant can\'t help with emergencies.</div>';
    }
    if (r.safety === "988") {
      return '<div class="safety"><strong>You\'re not alone. Call or text 988</strong>, the Suicide and Crisis Lifeline, any time, day or night. If you\'re in danger right now, call 911.</div>';
    }
    var townNote = r.town ? "<p>Since you mentioned " + esc(r.town.town) + ", I've started with the town's own services.</p>" : "";
    if (!r.results.length) {
      return "<p>I don't have anything on that in the sources I'm allowed to use. A person on the Governor's Constituent Services team can help.</p>" + personBtn();
    }
    var top = r.results[0], cites = "";
    r.results.forEach(function (x, i) { cites += srcLink(x, i + 1); });
    if (r.confident) {
      return townNote + "<p>" + (top.source.id === "answers" ? "Here's the answer from the Governor's Constituent Services team:" : "From " + esc(top.source.name) + ":") + "</p>" +
        '<blockquote class="quote">' + esc(passageText(top.passage)) + ' <a href="' + esc(top.passage.url) + '" target="_blank" rel="noopener">Read more</a></blockquote>' +
        '<p class="cites-h">Sources</p><div class="cites">' + cites + "</div>" +
        '<p class="msg-small">Not what you needed?</p>' + personBtn();
    }
    return townNote + "<p>I'm not sure I have the right answer. These are the closest matches in my sources:</p>" +
      '<div class="cites">' + cites + "</div>" +
      "<p>If none of these fit, a person on the Constituent Services team can look into it.</p>" + personBtn();
  }

  function ask(text) {
    text = text.trim();
    if (!text) return;
    bubble("user", "<p>" + esc(text) + "</p>");
    history.push({ who: "resident", text: text });
    var thinking = bubble("bot", '<p class="typing" aria-label="Thinking"><span></span><span></span><span></span></p>');
    thinking.setAttribute("data-q", text);
    B.load(pre).then(function () {
      setTimeout(function () {
        var html = answer(text);
        thinking.querySelector(".msg-body").innerHTML = html;
        history.push({ who: "assistant", text: thinking.textContent.trim() });
        scrollDown();
      }, 450);
    }).catch(function () {
      thinking.querySelector(".msg-body").innerHTML = "<p>Sorry, I couldn't load my sources. Please call Constituent Services at (401) 222-2080.</p>";
    });
  }

  // Talk to a person: a short form in the chat, saved as a sample Desk request.
  log.addEventListener("click", function (e) {
    var b = e.target.closest(".btn-person");
    if (!b || log.querySelector(".handoff")) return;
    var lastQ = b.closest(".msg").getAttribute("data-q") || "";
    var row = bubble("bot",
      "<p>I'll send this to the Constituent Services team. A real person reads every message and gets back to you, usually within 2 business days.</p>" +
      '<form class="handoff">' +
      '<label>What do you need help with?<textarea name="q" rows="3" required>' + esc(lastQ) + "</textarea></label>" +
      '<label>Your name<input name="name" autocomplete="name" required></label>' +
      '<label>Email or phone<input name="contact" autocomplete="email" required></label>' +
      '<label>City or town <span class="opt">(optional)</span><input name="town" autocomplete="address-level2"></label>' +
      '<button type="submit" class="btn btn-green">Send to a person</button></form>');
    var f = row.querySelector("form");
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var d = new FormData(f), id = "CS-" + String(Date.now()).slice(-5);
      var t = { id: id, created: new Date().toISOString(), channel: "chat", status: "new", question: d.get("q"),
                name: d.get("name"), contact: d.get("contact"), town: d.get("town"), transcript: history.slice() };
      try {
        var all = JSON.parse(localStorage.getItem("concierge.tickets") || "[]");
        all.push(t);
        localStorage.setItem("concierge.tickets", JSON.stringify(all));
      } catch (err) {}
      f.outerHTML = '<p class="sent"><strong>Sent.</strong> Your reference number is ' + esc(id) +
        ".</p><p class=\"msg-small\">Prototype: nothing was sent. This request is saved in your browser and will show up in the Desk.</p>";
      scrollDown();
    });
    f.querySelector("[name=name]").focus();
  });

  form.addEventListener("submit", function (e) { e.preventDefault(); var t = q.value; q.value = ""; grow(); ask(t); });
  q.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  });
  function grow() { q.style.height = "auto"; q.style.height = Math.min(q.scrollHeight, 160) + "px"; }
  q.addEventListener("input", grow);
  document.querySelectorAll(".starter").forEach(function (b) {
    b.addEventListener("click", function () { ask(b.textContent); q.focus(); });
  });
})();
