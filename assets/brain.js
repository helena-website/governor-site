/* The brain, Layer A: search over brain/index.json in the browser. No AI model, no network
   calls beyond loading the index from this site. Every result carries its source.

   Brain.load(pre)            -> Promise, loads brain/index.json and brain/sources.json
   Brain.ask(question, opts)  -> {safety, results, confident, town, route}
   Brain.sources              -> {id: source}
*/
(function () {
  "use strict";

  var STOP = ("a an and are as at be but by can do does for from get got have help how i if in is it its me my need " +
    "of on or our please so that the their them there this to us want was we what when where which who why will " +
    "with you your im ive dont cant would could should about any also am just like know tell find").split(" ");
  var stop = {};
  STOP.forEach(function (w) { stop[w] = 1; });

  // A few everyday words mapped to the words agencies use.
  var SYN = {
    "food": ["snap", "nutrition"], "stamps": ["snap"], "ebt": ["snap"], "snap": ["food"],
    "unemployment": ["ui", "claim"], "laid": ["unemployment"], "fired": ["unemployment"], "jobless": ["unemployment"],
    "license": ["licenses"], "licence": ["license"], "registration": ["register"], "plates": ["plate"],
    "rent": ["renters", "rental"], "evicted": ["eviction", "housing"], "eviction": ["housing"], "homeless": ["shelter", "homeless"],
    "pothole": ["street", "road", "public", "works"], "potholes": ["pothole"], "trash": ["recycling", "garbage", "rubbish"],
    "garbage": ["trash"], "streetlight": ["light", "street"], "medicaid": ["medicare", "health", "coverage"],
    "insurance": ["coverage", "healthsource"], "vet": ["veterans"], "veteran": ["veterans"], "elderly": ["aging", "older"],
    "senior": ["aging", "older"], "parent": ["aging"], "business": ["commerce", "register"], "taxes": ["tax"],
    "school": ["schools", "education", "district"], "heat": ["heating", "energy"], "heating": ["energy"],
    "electric": ["energy"], "childcare": ["child", "care", "ccap"], "daycare": ["child", "care", "ccap"],
    "disabled": ["disability"], "disability": ["rehabilitation"], "birth": ["vital", "records"], "certificate": ["records"],
    "vote": ["voter", "elections"], "voting": ["voter", "elections"], "ballot": ["elections"], "beach": ["parks", "beaches"],
    "fishing": ["licenses", "dem"], "governor": ["office"], "helena": ["governor"], "event": ["invite", "scheduling"]
  };

  function stem(w) {
    if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3);
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + "y";
    if (w.length > 4 && /ed$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }
  function words(s) {
    return (s || "").toLowerCase().replace(/[’']/g, "").split(/[^a-z0-9]+/).filter(function (w) { return w && !stop[w]; });
  }
  function tokens(s) { return words(s).map(stem); }

  var B = { ready: false, passages: [], sources: {}, towns: [], built: "", mode: "" };
  var df = {}, avgdl = 0, N = 0;

  function prepare(index, reg) {
    B.passages = index.passages;
    B.built = index.built;
    B.mode = index.mode;
    reg.sources.forEach(function (s) { B.sources[s.id] = s; if (s.town && s.kind === "town") B.towns.push(s); });
    B.sources.answers = { id: "answers", name: "Constituent Services (approved answers)", kind: "answers" };
    var total = 0;
    B.passages.forEach(function (p) {
      var t = tokens(p.title + " " + p.title + " " + p.text);
      var tf = {};
      t.forEach(function (w) { tf[w] = (tf[w] || 0) + 1; });
      p._tf = tf; p._len = t.length; total += t.length;
      Object.keys(tf).forEach(function (w) { df[w] = (df[w] || 0) + 1; });
    });
    N = B.passages.length;
    avgdl = total / Math.max(N, 1);
    B.ready = true;
  }

  B.load = function (pre) {
    if (B._loading) return B._loading;
    var get = function (u) { return fetch(pre + u, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(u + " " + r.status); return r.json(); }); };
    B._loading = Promise.all([get("brain/index.json"), get("brain/sources.json")]).then(function (a) { prepare(a[0], a[1]); return B; });
    return B._loading;
  };

  // Safety first: these never go to search.
  var EMERGENCY = /\b(911|this is an emergency|medical emergency|on fire|bleeding|overdos\w*|not breathing|heart attack|having a stroke|someone is (hurt|hurting)|in danger|shooting)\b/i;
  var CRISIS = /\b(suicid|kill myself|end my life|hurt myself|self[- ]harm|want to die|988)\b/i;

  function findTown(q) {
    var ql = " " + q.toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ") + " ";
    var best = null;
    B.towns.forEach(function (s) {
      var n = s.town.toLowerCase();
      if (ql.indexOf(" " + n + " ") >= 0 && (!best || n.length > best.town.length)) best = s;
    });
    if (!best && / pvd /.test(ql)) best = B.sources["town-providence"] || null;
    return best;
  }

  B.ask = function (q, opts) {
    opts = opts || {};
    var out = { q: q, safety: null, results: [], confident: false, town: null };
    if (CRISIS.test(q)) { out.safety = "988"; return out; }
    if (EMERGENCY.test(q)) { out.safety = "911"; return out; }
    if (!B.ready) return out;
    var qt = tokens(q), extra = [];
    words(q).forEach(function (w) { (SYN[w] || []).forEach(function (s) { extra.push(stem(s)); }); });
    var town = findTown(q);
    out.town = town;
    var k1 = 1.4, b = 0.7;
    var scored = B.passages.map(function (p) {
      var s = 0;
      function term(w, weight) {
        var f = p._tf[w];
        if (!f) return;
        var idf = Math.log(1 + (N - df[w] + 0.5) / (df[w] + 0.5));
        s += weight * idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * p._len / avgdl));
      }
      qt.forEach(function (w) { term(w, 1); });
      extra.forEach(function (w) { if (qt.indexOf(w) < 0) term(w, 0.5); });
      if (!s) return { p: p, s: 0 };
      if (p.answer) s *= 1.5;
      if (town) {
        if (p.src === town.id) s = s * 2.2 + 2;
        else if (p.src.indexOf("town-") === 0) s *= 0.3;
      }
      return { p: p, s: s };
    }).filter(function (x) { return x.s > 0; }).sort(function (a, c) { return c.s - a.s; });
    // At most one passage per page and two per source, so results point to different places.
    var perUrl = {}, perSrc = {}, res = [];
    for (var i = 0; i < scored.length && res.length < (opts.max || 5); i++) {
      var p = scored[i].p, u = p.url + "|" + p.src;
      if (perUrl[u] || (perSrc[p.src] || 0) >= 2) continue;
      perUrl[u] = 1; perSrc[p.src] = (perSrc[p.src] || 0) + 1;
      res.push({ passage: p, source: B.sources[p.src] || { id: p.src, name: p.src }, score: Math.round(scored[i].s * 10) / 10 });
    }
    out.results = res;
    // Confidence: a strong top score that matched most of the question's words.
    if (res.length) {
      // A town's name counts as matched when the top result is that town.
      var tt = town && res[0].source.id === town.id ? tokens(town.town) : [];
      var top = res[0].passage, hit = qt.filter(function (w) { return top._tf[w] || tt.indexOf(w) >= 0; }).length;
      out.confident = res[0].score >= 4 && hit >= Math.max(1, Math.ceil(qt.length * 0.6));
    }
    out.route = res.length ? res[0].source : null;
    return out;
  };

  B.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  };

  window.Brain = B;
})();
