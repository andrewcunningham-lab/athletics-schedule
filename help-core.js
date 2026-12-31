/* Sandoval assistant search core (Dec 31, 2026). Plain JS, runs in the browser and in tests.
   Matches a question to guide.js entries two ways and blends them:
   - words: shared words after light stemming, a synonym list and typo tolerance (works instantly, no download)
   - meaning: all-MiniLM-L6-v2 sentence vectors (Apache-2.0, run on the device with onnxruntime-web, MIT), once loaded
   It never writes an answer of its own: it only picks guide entries, so it can't make anything up. */
(function (root) {
  "use strict";
  var STOP = "a an the to of and or for in on at is are am be do does did i me my we our us you your it its this that there how what where when who can could would should will with from about please just get put want need have has any some up out".split(" ");
  var STOPS = {}; STOP.forEach(function (w) { STOPS[w] = 1; });
  // words people use for the same thing (left side becomes right side)
  var SYN = { ref: "official", refs: "official", referee: "official", referees: "official", ump: "official", umps: "official", umpire: "official", umpires: "official", officiating: "official", reffing: "official",
    login: "sign", logon: "sign", log: "sign", signin: "sign", kid: "player", kids: "player", athlete: "player", athletes: "player", student: "player", students: "player",
    xlsx: "spreadsheet", excel: "spreadsheet", csv: "spreadsheet", sheet: "spreadsheet", file: "spreadsheet", upload: "import", uploading: "import", bulk: "import",
    gymnasium: "gym", court: "gym", practise: "practice", prac: "practice", pratice: "practice", practic: "practice", calender: "calendar", schedual: "schedule", sched: "schedule",
    hurt: "injury", injured: "injury", injuries: "injury", concussion: "injury", cancelled: "cancel", canceled: "cancel", canceling: "cancel", cancelling: "cancel", cancellation: "cancel",
    delete: "remove", erase: "remove", volunteer: "work", volunteering: "work", worker: "work", workers: "work", text: "text", texts: "text", texting: "text", sms: "text",
    cancle: "cancel", cancell: "cancel", pracitce: "practice", practce: "practice", pactice: "practice", offical: "official", officals: "official", schedle: "schedule", shedule: "schedule", calander: "calendar", equipement: "equipment", attendence: "attendance", ad: "ad",
    printout: "print", pdf: "print", ics: "calendar", phone: "phone", bus: "bus", buses: "bus", transportation: "bus", varsity: "team", jv: "team", junior: "team", roster: "roster", rosters: "roster" };
  var NEG = /\b(broken|broke|doesn'?t work|won'?t|not working|stupid|hate|annoying|terrible|awful|sucks|useless|confusing|frustrat|ridiculous|keeps|again|why (can'?t|won'?t|doesn'?t|is it|does it))\b/i;
  function stem(w) { if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3); if (w.length > 4 && /ed$/.test(w)) return w.slice(0, -2); if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1); return w; }
  function words(s) {
    return String(s || "").toLowerCase().replace(/[’']/g, "").split(/[^a-z0-9]+/).filter(function (w) { return w && !STOPS[w]; })
      .map(function (w) { return SYN[w] || stem(SYN[stem(w)] || w); });
  }
  function near(a, b) { // one edit apart (typo), for words of 5+ letters
    if (a === b) return true; if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
    var i = 0, j = 0, d = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } }
    return d + (a.length - i) + (b.length - j) <= 1;
  }
  function overlap(q, p) {
    if (!q.length || !p.length) return 0; var hit = 0, used = {};
    q.forEach(function (w) { for (var k = 0; k < p.length; k++) { if (!used[k] && near(w, p[k])) { used[k] = 1; hit++; return; } } });
    return hit / Math.sqrt(q.length * p.length);
  }
  // who may use an entry, from the account's role
  function allowed(entry, role) {
    var w = entry.who || ["public", "signed"]; if (w.indexOf("public") >= 0) return true;
    if (!role.signed) return false; if (w.indexOf("signed") >= 0) return true;
    return (role.ad && w.indexOf("ad") >= 0) || (role.coach && w.indexOf("coach") >= 0) || (role.admin && w.indexOf("admin") >= 0) || (role.nurse && w.indexOf("nurse") >= 0) || (role.events && w.indexOf("events") >= 0);
  }
  function phrasings(e) { return [e.title].concat(e.asks || []); }
  // vectors: {entryId: [Float32Array per phrasing]} when the meaning model is ready; qv = the question's vector
  function dot(a, b) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }
  function search(q, entries, opts) {
    opts = opts || {}; var qw = words(q), out = [];
    entries.forEach(function (e) {
      var kw = 0; phrasings(e).forEach(function (p) { kw = Math.max(kw, overlap(qw, words(p))); });
      var sem = null; if (opts.qv && opts.vectors && opts.vectors[e.id]) { sem = -1; opts.vectors[e.id].forEach(function (v) { sem = Math.max(sem, dot(opts.qv, v)); }); }
      var score = sem == null ? kw : Math.max(sem, 0.7 * sem + 0.3 * kw) + (kw >= 0.99 ? 0.05 : 0);
      out.push({ e: e, score: score, kw: kw, sem: sem, ok: opts.role ? allowed(e, opts.role) : true });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out;
  }
  // the decision: answer, offer choices, or log a miss. Thresholds are set by the test set in shtest/help (see help-eval.js).
  var T = { sure: { sem: 0.6, kw: 0.62 }, maybe: { sem: 0.36, kw: 0.36 } }; // Dec 31: set on two question sets, checked on a third untouched one (fewer "did you mean" lists)
  function decide(q, results, semantic) {
    var t = semantic ? { sure: T.sure.sem, maybe: T.maybe.sem } : { sure: T.sure.kw, maybe: T.maybe.kw };
    var top = results[0], complaint = NEG.test(q);
    if (!top || top.score < t.maybe) return { kind: "miss", complaint: complaint, best: top ? { id: top.e.id, score: round(top.score) } : null };
    var gap = results[1] ? top.score - results[1].score : 1;
    if (top.score >= t.sure && (gap >= 0.06 || top.score >= t.sure + 0.12)) return { kind: "answer", hit: top, also: results.slice(1, 3).filter(function (r) { return r.score >= t.maybe; }), complaint: complaint };
    return { kind: "choices", hits: results.slice(0, 3).filter(function (r) { return r.score >= t.maybe; }), complaint: complaint, best: { id: top.e.id, score: round(top.score) } };
  }
  function round(x) { return Math.round(x * 1000) / 1000; }

  // ---------------- BERT WordPiece tokenizer (uncased) for all-MiniLM-L6-v2 ----------------
  function makeTokenizer(vocabText) {
    var vocab = {}; vocabText.split(/\r?\n/).forEach(function (w, i) { if (w) vocab[w] = i; });
    var UNK = vocab["[UNK]"], CLS = vocab["[CLS]"], SEP = vocab["[SEP]"];
    function basic(t) {
      t = String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      var out = []; t.split(/\s+/).forEach(function (w) { if (!w) return; var cur = "";
        for (var i = 0; i < w.length; i++) { var c = w[i], cc = c.charCodeAt(0);
          var punct = (cc >= 33 && cc <= 47) || (cc >= 58 && cc <= 64) || (cc >= 91 && cc <= 96) || (cc >= 123 && cc <= 126) || /[\u2000-\u206f\u3000-\u303f]/.test(c);
          if (punct) { if (cur) out.push(cur); out.push(c); cur = ""; } else cur += c; }
        if (cur) out.push(cur); });
      return out;
    }
    function piece(w) {
      if (w.length > 100) return [UNK]; var ids = [], start = 0;
      while (start < w.length) { var end = w.length, id = null;
        while (start < end) { var sub = (start > 0 ? "##" : "") + w.slice(start, end); if (vocab[sub] != null) { id = vocab[sub]; break; } end--; }
        if (id == null) return [UNK]; ids.push(id); start = end; }
      return ids;
    }
    return function encode(text, max) {
      max = max || 128; var ids = [CLS]; basic(text).forEach(function (w) { piece(w).forEach(function (i) { ids.push(i); }); });
      if (ids.length > max - 1) ids = ids.slice(0, max - 1); ids.push(SEP); return ids;
    };
  }
  // mean pooling over the tokens + unit length (what sentence-transformers does for this model)
  function pool(hidden, n, dim) { var v = new Float32Array(dim); for (var t = 0; t < n; t++) for (var d = 0; d < dim; d++) v[d] += hidden[t * dim + d];
    var s = 0; for (var d2 = 0; d2 < dim; d2++) { v[d2] /= n; s += v[d2] * v[d2]; } s = Math.sqrt(s) || 1; for (var d3 = 0; d3 < dim; d3++) v[d3] /= s; return v; }
  // ort = onnxruntime (web or node); returns embed(text) -> Float32Array(384)
  async function makeEmbedder(ort, session, vocabText, opts) {
    opts = opts || {};
    var enc = makeTokenizer(vocabText);
    return async function embed(text) {
      var ids = enc(text), n = ids.length, big = function (a) { return BigInt64Array.from(a.map(function (x) { return BigInt(x); })); };
      var feeds = {}; session.inputNames.forEach(function (name) {
        var data = name === "input_ids" ? big(ids) : name === "attention_mask" ? big(ids.map(function () { return 1; })) : big(ids.map(function () { return 0; }));
        feeds[name] = new ort.Tensor("int64", data, [1, n]); });
      var out = await session.run(feeds), o = out.last_hidden_state || out[session.outputNames[0]];
      if (opts.pool === "cls") { var dim = o.dims[2], v = new Float32Array(dim), q = 0; for (var d = 0; d < dim; d++) { v[d] = o.data[d]; q += v[d] * v[d]; } q = Math.sqrt(q) || 1; for (var d2 = 0; d2 < dim; d2++) v[d2] /= q; return v; }
      return pool(o.data, n, o.dims[2]);
    };
  }
  async function vectorsFor(entries, embed) { var v = {}; for (var i = 0; i < entries.length; i++) { var e = entries[i], list = []; var ps = phrasings(e); for (var j = 0; j < ps.length; j++) list.push(await embed(ps[j])); v[e.id] = list; } return v; }

  var api = { words: words, search: search, decide: decide, allowed: allowed, T: T, makeTokenizer: makeTokenizer, makeEmbedder: makeEmbedder, vectorsFor: vectorsFor, NEG: NEG };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.HelpCore = api;
})(typeof window !== "undefined" ? window : this);
