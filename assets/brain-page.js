/* /brain/ page: the test console and crawl status. */
(function () {
  "use strict";
  var pre = "../";
  var B = window.Brain, form = document.getElementById("brain-try"), q = document.getElementById("brain-q");
  var out = document.getElementById("brain-out"), meta = document.getElementById("brain-meta");
  if (!B || !form) return;
  var esc = B.esc;

  function render(r) {
    if (r.safety === "911") {
      out.innerHTML = '<div class="safety"><strong>If this is an emergency, call 911 now.</strong> The brain doesn\'t handle emergencies.</div>';
      return;
    }
    if (r.safety === "988") {
      out.innerHTML = '<div class="safety"><strong>You\'re not alone. Call or text 988</strong>, the Suicide and Crisis Lifeline, any time. If you\'re in danger right now, call 911.</div>';
      return;
    }
    if (!r.results.length) {
      out.innerHTML = '<p class="brain-none">Nothing in the brain matches that. In Ask, this goes to a person on the Constituent Services team.</p>';
      return;
    }
    var h = '<p class="brain-verdict ' + (r.confident ? "ok" : "unsure") + '">' +
      (r.confident ? "Confident: Ask would answer with the top result." : "Not confident: Ask would show these and offer a person.") +
      (r.town ? " Town detected: " + esc(r.town.town) + "." : "") + "</p><ol class=\"brain-results\">";
    r.results.forEach(function (x) {
      var p = x.passage, text = p.text.length > 420 ? p.text.slice(0, 420) + "…" : p.text;
      h += '<li><p class="res-src"><span class="tag">' + esc(x.source.name) + '</span> <span class="res-score">score ' + x.score + "</span></p>" +
        '<p class="res-title"><a href="' + esc(p.url) + '">' + esc(p.title) + "</a></p><p class=\"res-text\">" + esc(text) + "</p></li>";
    });
    out.innerHTML = h + "</ol>";
  }

  function run(text) {
    if (!text.trim()) return;
    B.load(pre).then(function () { render(B.ask(text)); });
  }
  form.addEventListener("submit", function (e) { e.preventDefault(); run(q.value); });
  document.querySelectorAll(".lab-examples .chip").forEach(function (b) {
    b.addEventListener("click", function () { q.value = b.textContent; run(q.value); });
  });

  B.load(pre).then(function () {
    var built = B.built ? new Date(B.built.replace("Z", ":00Z")) : null;
    meta.textContent = B.passages.length + " passages from " + (B.mode === "crawl" ? "the crawled sources" : "this site, approved answers and source descriptions") +
      (built ? ". Index built " + built.toLocaleString() + "." : ".");
  }).catch(function () { meta.textContent = "Couldn't load the brain's index."; });

  // Crawl status per source, when a crawl has run.
  fetch(pre + "brain/crawl-report.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (rep) {
    if (!rep) return;
    var ok = 0;
    rep.sources.forEach(function (s) {
      var el = document.querySelector('[data-status-for="' + s.id + '"]');
      if (s.ok) ok++;
      if (!el) return;
      var blocked = !s.ok && (s.errors || []).some(function (e) { return /^blocked|robots\.txt disallows/.test(e); });
      el.textContent = s.ok ? s.pages + " pages, " + s.passages + " passages" : blocked ? "Site blocks automated reading" : "Couldn't reach it";
      el.title = s.ok ? "" : (s.robots || (s.errors || [])[0] || "");
      el.className = "src-status " + (s.ok ? "ok" : "err");
    });
    var sum = document.getElementById("crawl-summary");
    if (sum) sum.textContent = "Last crawled " + new Date(rep.crawled.replace("Z", ":00Z")).toLocaleDateString() + ": " + ok + " of " + rep.sources.length + " web sources read. Sources a site won't let us read still appear here by name and description, so the brain can point people to them.";
  }).catch(function () {});
})();
