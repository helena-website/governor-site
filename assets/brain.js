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
    "fishing": ["licenses", "dem"], "governor": ["office"], "helena": ["governor"], "event": ["invite", "scheduling"],
    // Added Dec 2 from the 20-question test.
    "bus": ["ripta", "transit"], "buses": ["ripta"], "ripta": ["bus", "transit"], "kennedy": ["ripta"], "train": ["rail", "amtrak", "transit"],
    "trains": ["rail"], "pension": ["retirement", "ersri"], "cola": ["pension", "retirement", "ersri"], "retiree": ["retirement", "ersri"],
    "seawall": ["shoreline", "coastal", "crmc"], "shore": ["shoreline", "coastal", "crmc"], "coastal": ["crmc"], "crmc": ["coastal"],
    "developmental": ["bhddh", "disabilities"], "bridge": ["ritba", "bridges"], "toll": ["ritba"], "fee": ["fees"], "fees": ["fee"],
    "income": ["personal", "tax"], "married": ["filing", "status"], "noise": ["complaint", "zoning"], "turbine": ["wind", "zoning"],
    "turbines": ["wind", "zoning"], "doctor": ["primary", "care", "provider"], "pcp": ["primary", "care"], "ebike": ["bike", "bicycle", "electric"],
    "wages": ["wage", "labor", "standards"], "overtime": ["wage", "labor", "standards"], "permit": ["permits", "zoning"]
  };

  // Multi-word phrases residents use, rewritten to the words agencies use before tokenizing.
  var PHRASES = [
    [/\bday ?care\b/g, "daycare childcare child care ccap"], [/\bchild care\b/g, "childcare ccap"],
    [/\bkennedy plaza\b/g, "kennedy plaza ripta bus hub"], [/\bbus (hub|station|terminal)\b/g, "ripta bus hub kennedy plaza"],
    [/\bsocial security\b/g, "social security retirement income modification"], [/\bright of way\b/g, "right-of-way public access shoreline crmc"],
    [/\be-?bikes?\b/g, "ebike electric bicycle bike"], [/\bprimary care\b/g, "primary care pcp"],
    [/\bmarriage penalty\b/g, "married filing jointly personal income tax"], [/\bpremium pay\b/g, "premium pay wage labor standards"],
    [/\bwind turbines?\b/g, "wind turbine zoning planning"], [/\blong[- ]term care\b/g, "long term services supports ltss"],
    [/\b(electric|electricity|gas|heating|utility|energy|power) bills?\b/g, "energy assistance programs heating liheap"],
    [/\bshut ?offs?\b|\bshut-offs?\b|\btermination notice\b/g, "energy assistance programs liheap shutoff"],
    [/\b(street ?lights?|highway lights?|lights? (are |is )?out)\b/g, "street lights road hazard ridot highway lights"],
    [/\bharass\w*|\bstalk\w*/g, "harassment police attorney general"],
    [/\bnon-?profits?\b/g, "nonprofit nonprofits grants"],
    [/\blandlords?\b/g, "landlord tenant rights landlord-tenant"],
    [/\b(second ?hand )?smok(e|ing)\b/g, "smoke smoking secondhand"],
    [/\b(nursing home|nursing facility|rehab facility|assisted living)\b/g, "nursing home assisted living long term care ombudsman"],
    [/\bmeals on wheels\b/g, "meals on wheels home-delivered meals older adults healthy aging"],
    [/\bdual enrollment\b/g, "dual enrollment college courses high school"]
  ];

  // Villages and neighborhoods residents name instead of their city or town.
  var VILLAGES = {
    "conimicut": "Warwick", "apponaug": "Warwick", "oakland beach": "Warwick", "pawtuxet village": "Warwick", "warwick neck": "Warwick", "shawomet": "Warwick",
    "wakefield": "South Kingstown", "peace dale": "South Kingstown", "kingston": "South Kingstown", "matunuck": "South Kingstown",
    "manville": "Lincoln", "lonsdale": "Lincoln", "saylesville": "Lincoln", "albion": "Lincoln",
    "riverside": "East Providence", "rumford": "East Providence", "pascoag": "Burrillville", "harrisville": "Burrillville",
    "chepachet": "Glocester", "greenville": "Smithfield", "esmond": "Smithfield", "slatersville": "North Smithfield",
    "valley falls": "Cumberland", "wickford": "North Kingstown", "quonset": "North Kingstown", "block island": "New Shoreham",
    "galilee": "Narragansett", "point judith": "Narragansett", "watch hill": "Westerly", "misquamicut": "Westerly",
    "ashaway": "Hopkinton", "hope valley": "Hopkinton", "shannock": "Richmond",
    "washington village": "Coventry", "fiskeville": "Cranston", "edgewood": "Cranston", "knightsville": "Cranston",
    "olneyville": "Providence", "fox point": "Providence", "federal hill": "Providence", "elmhurst": "Providence", "pvd": "Providence",
    "island park": "Portsmouth", "prudence island": "Portsmouth", "north scituate": "Scituate", "clayville": "Scituate",
    "forestdale": "North Smithfield", "touisset": "Warren", "adamsville": "Little Compton"
  };
  function rewrite(q) {
    var s = " " + q.toLowerCase().replace(/[’']/g, "") + " ";
    PHRASES.forEach(function (p) { s = s.replace(p[0], p[1]); });
    return s;
  }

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
    if (!best) Object.keys(VILLAGES).forEach(function (v) {
      if (!best && ql.indexOf(" " + v + " ") >= 0) best = B.towns.filter(function (s) { return s.town === VILLAGES[v]; })[0] || null;
    });
    return best;
  }

  B.ask = function (q, opts) {
    opts = opts || {};
    var out = { q: q, safety: null, results: [], confident: false, town: null };
    if (CRISIS.test(q)) { out.safety = "988"; return out; }
    if (EMERGENCY.test(q)) { out.safety = "911"; return out; }
    if (!B.ready) return out;
    var town = findTown(q), qr = rewrite(q);
    var qt = tokens(q), extra = [];
    // opts.noTown: search for the agency that can help, not the town the resident lives in
    // (used for calls, where the caller names their town but the problem is usually a state matter).
    var named = town;
    if (town && opts.noTown) {
      var tw = tokens(town.town);
      qt = qt.filter(function (w) { return tw.indexOf(w) < 0; });
      town = null;
    }
    tokens(qr).forEach(function (w) { if (qt.indexOf(w) < 0 && extra.indexOf(w) < 0) extra.push(w); });
    words(qr).forEach(function (w) { (SYN[w] || []).forEach(function (s) { extra.push(stem(s)); }); });
    if (town) tokens(town.town).forEach(function (w) { if (qt.indexOf(w) < 0) extra.push(w); });
    out.town = named;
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
      if (p.home) s *= 0.5;  // home pages mention everything and answer little
      if (p.directory) s *= 1.3;  // "who handles what": the agency directory entry for this kind of problem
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

  // "While you wait, this may help": the one link most likely to help, for confirmation screens.
  // Prefers an agency-directory match in the top 3, else the top result when the match is confident.
  B.useful = function (r) {
    if (!r || r.safety || !r.results || !r.results.length) return null;
    var top = r.results.slice(0, 3), d = top.filter(function (x) { return x.passage.directory; })[0];
    if (d) return { title: d.passage.title.replace(/^Who handles what:\s*/, ""), url: d.passage.url };
    if (!r.confident) return null;
    var x = r.results[0];
    return { title: x.passage.title || x.source.name, url: x.passage.url, from: x.source.name };
  };
  B.usefulHtml = function (r, inline) {
    var u = B.useful(r);
    if (!u || !/^https?:/.test(u.url || "")) return "";
    if (inline) return '<br><br><strong>While you wait, this may help:</strong> <a href="' + B.esc(u.url) + '" target="_blank" rel="noopener">' + B.esc(u.title) + "</a>";
    return '<div class="sent-help"><p class="sent-label">While you wait, this may help</p><p><a href="' + B.esc(u.url) +
      '" target="_blank" rel="noopener">' + B.esc(u.title) + "</a>" + (u.from && u.from !== u.title ? ' <span class="msg-small">(' + B.esc(u.from) + ")</span>" : "") + "</p></div>";
  };

  // Quick reply (12/2): the Worker's /problem answers with newline-delimited JSON when sent stream=1:
  // {id, fileNote} first, then {t: "..."} pieces of a short AI reply, then {done: true}.
  // Resolves with the first object; onText(textSoFar, done) gets the reply as it arrives.
  B.readProblem = function (res, onText) {
    var cb = onText || function () {}, ended = false;
    var end = function (t) { if (!ended) { ended = true; cb(t, true); } };
    if (!/ndjson/.test(res.headers.get("Content-Type") || "") || !res.body || !window.TextDecoder) {
      return res.json().then(function (j) { setTimeout(function () { end(""); }, 0); return j; });
    }
    var rd = res.body.getReader(), dec = new TextDecoder(), buf = "", text = "", first = null;
    return new Promise(function (resolve, reject) {
      function pump() {
        rd.read().then(function (r) {
          if (!r.done) buf += dec.decode(r.value, { stream: true });
          var lines = buf.split("\n"); buf = r.done ? "" : lines.pop();
          lines.forEach(function (l) {
            var o; try { o = JSON.parse(l); } catch (e) { return; }
            if (!first) { first = o; resolve(o); return; }
            if (o.t) { text += o.t; cb(text, false); }
            if (o.done) end(text);
          });
          if (r.done) { if (!first) reject(new Error("empty")); else end(text); } else pump();
        }).catch(function (e) { if (!first) reject(e); else end(text); });
      }
      pump();
    });
  };
  // Plain text to safe HTML: escape, then link full URLs and Rhode Island phone numbers.
  B.quickHtml = function (t) {
    return B.esc(String(t || "").trim())
      .replace(/https?:\/\/[^\s<"]+[^\s<".,;:!?)]/g, function (u) { return '<a href="' + u + '" target="_blank" rel="noopener">' + u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") + "</a>"; })
      .replace(/\(?(\d{3})\)?[ -.]?(\d{3})-(\d{4})/g, function (m, a, b, c) { return '<a href="tel:+1' + a + b + c + '">' + m + "</a>"; })
      .replace(/\n+/g, "<br>");
  };

  // Phone fields: show dashes as the resident types (4015551234 -> 401-555-1234). A leading 1 is dropped.
  B.phoneDashes = function (el) {
    if (!el || el._dashes) return;
    el._dashes = true;
    el.addEventListener("input", function () {
      var d = el.value.replace(/\D/g, "");
      if (d.length === 11 && d[0] === "1") d = d.slice(1);
      if (d.length > 10) return; // leave longer numbers (extensions, international) as typed
      var v = d.length > 6 ? d.slice(0, 3) + "-" + d.slice(3, 6) + "-" + d.slice(6) : d.length > 3 ? d.slice(0, 3) + "-" + d.slice(3) : d;
      if (v !== el.value) el.value = v;
    });
  };

  B.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  };

  window.Brain = B;
})();
