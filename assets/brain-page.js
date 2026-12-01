/* /brain/ page: index size and crawl status per source. Testing questions happens in Ask. */
(function () {
  "use strict";
  var pre = "../";
  var B = window.Brain, meta = document.getElementById("brain-meta");
  if (!B || !meta) return;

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
