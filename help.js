/* The scheduler's assistant (Andrew, Dec 31, 2026; hub job 2026-12-30-scheduler-agent-claude).
   Ask: matches a question to guide.js (help-core.js): words right away, meaning once the small model (all-MiniLM-L6-v2,
        Apache-2.0, ~23 MB, run on this device by onnxruntime-web, MIT) has loaded. It only shows guide entries; it writes nothing of
        its own, so it can't make things up. No server, no key, no cost.
   Misses: every question it can't answer, every "that didn't help", "none of these" and complaint goes to helpMisses, which the
        ADs read (the list is how the guide gets better). What a coach picks from "did you mean" is kept too (a ready-made phrasing).
   Do: the practice spreadsheet upload (import-core.js): their format, a preview of every row with problems flagged, nothing written
        until they confirm, written through the same paths and rules as the practice form, logged, and undoable as a batch.
   Demo: the tour walks guide.js entries that have a demo stop. First sign-in, the Tour button, and ?demo=1 for the public.
   The assistant has the user's permissions, not more: every read and write goes through the normal Firestore rules.
   It sends nothing (no email, no texts). */
(function () {
  "use strict";
  var G = window.SandovalGuide, HC = window.HelpCore, IC = window.ImportCore; if (!G || !HC) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var S = function () { return window.Sched ? Sched.st() : {}; }, A = function () { return window.Sched && Sched.agent; };
  function role() { var s = S(); return { signed: !!s.me, ad: !!s.canEdit, coach: !!(s.coachTeams && s.coachTeams.length), admin: !!s.isSchoolAdmin, nurse: !!s.isNurse, events: !!s.canEvents }; }
  function roleName(r) { return r.ad ? "ad" : r.admin ? "admin" : r.coach ? "coach" : r.nurse ? "nurse" : r.events ? "events" : r.signed ? "signed" : "public"; }
  function email() { var s = S(); return s.me && s.me.email ? s.me.email.toLowerCase() : ""; }
  function fdb() { return S().fdb; }
  var TS = function () { return firebase.firestore.FieldValue.serverTimestamp(); };

  // ---------------- styles ----------------
  var css = document.createElement("style"); css.textContent =
    "#helpFab{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:60;min-height:48px;padding:0 18px 0 14px;border-radius:999px;border:0;background:rgba(18,17,18,.86);-webkit-backdrop-filter:blur(16px) saturate(180%);backdrop-filter:blur(16px) saturate(180%);color:#fff;font:700 15px var(--ui,system-ui);letter-spacing:-.01em;box-shadow:0 10px 28px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.12);display:flex;align-items:center;gap:8px;cursor:pointer}" +
    "#helpFab span:first-child{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--scarlet,#c8102e);font-size:14px;font-weight:900}" +
    "@media (max-width:900px){ #helpFab{bottom:calc(84px + env(safe-area-inset-bottom))} }" +
    "#helpFab:focus-visible,#helpPanel button:focus-visible,#helpPanel input:focus-visible,#helpPanel select:focus-visible,#tourTip button:focus-visible{outline:3px solid #ffd84d;outline-offset:2px}" +
    "#helpPanel{position:fixed;top:8px;right:8px;bottom:8px;width:min(430px,calc(100vw - 16px));z-index:70;background:rgba(22,20,21,.94);-webkit-backdrop-filter:blur(24px) saturate(180%);backdrop-filter:blur(24px) saturate(180%);color:#f6f1ee;border-radius:24px;display:flex;flex-direction:column;font:15px/1.45 var(--ui,system-ui);letter-spacing:-.005em;box-shadow:0 24px 60px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.08);overflow:hidden;transition:transform 300ms cubic-bezier(0.32,0.72,0,1),opacity 200ms ease}" +
    "@starting-style{ #helpPanel{transform:translateX(24px);opacity:0} }" +
    "@media (max-width:640px){ #helpPanel{top:auto;left:0;right:0;bottom:0;width:100%;height:88svh;border-radius:24px 24px 0 0} @starting-style{ #helpPanel{transform:translateY(40px);opacity:0} } }" +
    "#helpPanel.wide{width:min(880px,calc(100vw - 16px))}#helpPanel[hidden]{display:none}" +
    "#helpPanel .hh{display:flex;align-items:center;gap:10px;padding:14px 14px 10px 20px}#helpPanel .hh b{font:800 22px var(--ui,system-ui);letter-spacing:-.025em;flex:1}" +
    "#helpPanel .hb{flex:1;overflow:auto;padding:6px 16px 16px}#helpPanel .hf{padding:10px 14px calc(12px + env(safe-area-inset-bottom));background:rgba(0,0,0,.25)}" +
    "#helpPanel .hf form{display:flex;gap:8px}#helpPanel input[type=text],#helpPanel select{flex:1;min-height:46px;border-radius:14px;border:0;background:rgba(255,255,255,.1);color:#fff;font:500 16px var(--ui,system-ui);padding:0 14px;max-width:100%}" +
    "#helpPanel input[type=text]::placeholder{color:rgba(246,241,238,.5)}" +
    "#helpPanel .hbtn{min-height:42px;padding:0 16px;border-radius:999px;border:0;background:rgba(255,255,255,.12);color:#fff;font:700 14.5px var(--ui,system-ui);letter-spacing:-.005em;cursor:pointer;transition:transform 160ms cubic-bezier(0.23,1,0.32,1),background-color 160ms ease}#helpPanel .hbtn:active{transform:scale(.97)}#helpPanel .hbtn.pri{background:#c8102e}#helpPanel .hbtn:disabled{opacity:.45}" +
    "@media (hover:hover) and (pointer:fine){ #helpPanel .hbtn:hover{background:rgba(255,255,255,.18)} #helpPanel .hbtn.pri:hover{background:#b00e28} }" +
    "#helpPanel .me{margin:12px 0 6px auto;max-width:82%;background:#c8102e;color:#fff;border-radius:20px 20px 6px 20px;padding:9px 14px;width:fit-content;font-weight:500}" +
    "#helpPanel .bot{margin:6px 0 12px;background:rgba(255,255,255,.07);border-radius:20px 20px 20px 6px;padding:14px 16px;animation:hp-in 220ms cubic-bezier(0.23,1,0.32,1)}" +
    "@keyframes hp-in{from{opacity:0;transform:translateY(6px)}}" +
    "#helpPanel .bot h4{margin:0 0 4px;font:750 17px var(--ui,system-ui);letter-spacing:-.015em}#helpPanel .bot p{margin:4px 0}#helpPanel .bot ol{margin:8px 0 6px 20px;padding:0}#helpPanel .bot li{margin:2px 0}" +
    "#helpPanel .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}#helpPanel .chips{display:flex;gap:6px;overflow-x:auto;margin-bottom:8px;scrollbar-width:none}#helpPanel .chips .hbtn{min-height:34px;font-size:13.5px;white-space:nowrap}" +
    "#helpPanel .mut{color:rgba(246,241,238,.66);font-size:13px}#helpPanel .pick{display:block;width:100%;text-align:left;margin:6px 0;border-radius:14px;background:rgba(255,255,255,.08)}" +
    "#helpPanel table{border-collapse:collapse;width:100%;font-size:14px}#helpPanel th,#helpPanel td{text-align:left;padding:7px 6px;border-bottom:1px solid rgba(255,255,255,.08);vertical-align:top}#helpPanel th{font-weight:700;color:rgba(246,241,238,.66)}" +
    "#helpPanel .tag{display:inline-block;font:800 11px/1 system-ui;padding:5px 8px;border-radius:999px;white-space:nowrap}#helpPanel .tag.add{background:#f6f1ee;color:#000}#helpPanel .tag.warn{background:#ffd84d;color:#000}#helpPanel .tag.skip{border:1.5px dashed rgba(246,241,238,.6);color:#f6f1ee}" +
    "#helpPanel label.f{display:block;margin:8px 0}#helpPanel label.f span{display:block;font:650 13px var(--ui,system-ui);color:rgba(246,241,238,.66);margin-bottom:4px}#helpPanel .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px}" +
    "#tourShade{position:fixed;z-index:80;border-radius:16px;box-shadow:0 0 0 9999px rgba(0,0,0,.55),0 0 0 3px #ffd84d;pointer-events:none;transition:left 300ms cubic-bezier(0.77,0,0.175,1),top 300ms cubic-bezier(0.77,0,0.175,1),width 300ms cubic-bezier(0.77,0,0.175,1),height 300ms cubic-bezier(0.77,0,0.175,1)}" +
    "#tourTip{position:fixed;z-index:81;max-width:min(340px,92vw);background:rgba(255,255,255,.94);-webkit-backdrop-filter:blur(20px) saturate(180%);backdrop-filter:blur(20px) saturate(180%);color:#000;border-radius:20px;padding:16px;font:500 15px/1.45 var(--ui,system-ui);letter-spacing:-.005em;box-shadow:0 18px 44px rgba(0,0,0,.35);transition:left 300ms cubic-bezier(0.77,0,0.175,1),top 300ms cubic-bezier(0.77,0,0.175,1)}" +
    "#tourTip b{display:block;font:800 18px var(--ui,system-ui);letter-spacing:-.02em;margin-bottom:4px}#tourTip .tr{display:flex;gap:8px;margin-top:12px;align-items:center}#tourTip .tr span{flex:1;font:650 12.5px var(--ui,system-ui);color:#555}" +
    "#tourTip button{min-height:40px;padding:0 14px;border-radius:999px;border:0;background:rgba(0,0,0,.07);font:700 14px var(--ui,system-ui);cursor:pointer;transition:transform 160ms cubic-bezier(0.23,1,0.32,1)}#tourTip button:active{transform:scale(.97)}#tourTip button.pri{background:#c8102e;color:#fff}" +
    "@media (prefers-reduced-motion:reduce){ #tourShade,#tourTip,#helpPanel{transition:opacity 200ms ease} #helpPanel .bot{animation:none} @starting-style{ #helpPanel{transform:none} } #helpPanel .hbtn:active,#tourTip button:active{transform:none} }" +
    "@media (prefers-reduced-transparency:reduce){ #helpPanel{background:#161415} #tourTip{background:#fff} #helpFab{background:#121112} }";
  document.head.appendChild(css);

  // ---------------- the button and the panel ----------------
  var fab = document.createElement("button"); fab.id = "helpFab"; fab.type = "button"; fab.innerHTML = '<span aria-hidden="true">?</span><span id="helpFabT">Ask</span>'; document.body.appendChild(fab);
  var panel = document.createElement("aside"); panel.id = "helpPanel"; panel.hidden = true; panel.setAttribute("aria-label", "Assistant");
  panel.innerHTML = '<div class="hh"><b id="helpTitle">Ask the scheduler</b><button class="hbtn" id="helpClose" type="button">Close</button></div><div class="hb" id="helpBody" aria-live="polite"></div>' +
    '<div class="hf"><div class="chips" id="helpChips"></div><form id="helpForm"><input type="text" id="helpQ" autocomplete="off" maxlength="300" placeholder="Ask how to do something" aria-label="Your question"><button class="hbtn pri" type="submit">Ask</button></form><div class="mut" id="helpModel" style="margin-top:6px"></div></div>';
  document.body.appendChild(panel);
  function syncFab() { var r = role(); $("helpFabT").textContent = r.signed ? "Ask" : "How it works"; fab.setAttribute("aria-label", r.signed ? "Ask the scheduler assistant" : "Take the tour of the scheduler"); }
  setInterval(syncFab, 1500); syncFab();
  fab.onclick = function () { if (!role().signed) return startTour(); openPanel(); };
  $("helpClose").onclick = closePanel;
  function openPanel() { panel.hidden = false; fab.hidden = true; chips(); if (!$("helpBody").children.length) hello(); loadModel(); setTimeout(function () { $("helpQ").focus(); }, 50); }
  function closePanel() { panel.hidden = true; panel.classList.remove("wide"); fab.hidden = false; }
  function chips() { var r = role(), c = [];
    if (r.ad || r.coach) c.push('<button class="hbtn" data-h="import">Upload practices</button>');
    c.push('<button class="hbtn" data-h="tour">Take the tour</button>');
    if (r.ad) c.push('<button class="hbtn" data-h="misses">Questions it couldn\'t answer</button>');
    $("helpChips").innerHTML = c.join(""); }
  function say(html) { var d = document.createElement("div"); d.className = "bot"; d.innerHTML = html; $("helpBody").appendChild(d); d.scrollIntoView({ block: "end" }); return d; }
  function me(t) { var d = document.createElement("div"); d.className = "me"; d.textContent = t; $("helpBody").appendChild(d); }
  function hello() { say("<p>Hi! Ask me how to do something in the scheduler, in your own words. For example: <i>where do I put in my practice schedule?</i></p>" + (role().ad || role().coach ? "<p>I can also take a spreadsheet of practices and put them in for you, after showing you a preview.</p>" : "") + '<p class="mut">I answer from the app\'s own guide. If I don\'t know, I\'ll say so, and your question goes to the AD office so the guide gets better.</p>'); }

  // ---------------- the meaning model (loads once, then cached by the browser) ----------------
  var embed = null, vectors = null, modelState = "off", modelErr = "";
  function modelLine() { $("helpModel").textContent = modelState === "loading" ? "Getting smarter search ready (one-time download, about 40 MB)…" : modelState === "ready" ? "" : modelState === "failed" ? "Smart search couldn't load on this device; using word matching." : ""; }
  function loadScript(src) { return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = function () { rej(new Error("load " + src)); }; document.head.appendChild(s); }); }
  function idbGet(k) { return new Promise(function (res) { try { var r = indexedDB.open("sandoval-help", 1); r.onupgradeneeded = function () { r.result.createObjectStore("kv"); }; r.onsuccess = function () { var q = r.result.transaction("kv").objectStore("kv").get(k); q.onsuccess = function () { res(q.result); }; q.onerror = function () { res(null); }; }; r.onerror = function () { res(null); }; } catch (e) { res(null); } }); }
  function idbPut(k, v) { try { var r = indexedDB.open("sandoval-help", 1); r.onupgradeneeded = function () { r.result.createObjectStore("kv"); }; r.onsuccess = function () { r.result.transaction("kv", "readwrite").objectStore("kv").put(v, k); }; } catch (e) {} }
  async function loadModel() {
    if (modelState !== "off") return; modelState = "loading"; modelLine();
    try {
      if (!window.ort) await loadScript("vendor/onnxruntime-web/ort.wasm.min.js");
      ort.env.wasm.wasmPaths = new URL("vendor/onnxruntime-web/", location.href).href; ort.env.wasm.numThreads = 1;
      var session = await ort.InferenceSession.create("vendor/minilm/model.onnx", { executionProviders: ["wasm"] });
      var vocab = await (await fetch("vendor/minilm/vocab.txt")).text();
      embed = await HC.makeEmbedder(ort, session, vocab);
      var cached = await idbGet("vectors-" + G.version);
      if (cached) { vectors = {}; Object.keys(cached).forEach(function (k) { vectors[k] = cached[k].map(function (a) { return new Float32Array(a); }); }); }
      else { vectors = await HC.vectorsFor(G.entries, embed); var plain = {}; Object.keys(vectors).forEach(function (k) { plain[k] = vectors[k].map(function (v) { return Array.from(v); }); }); idbPut("vectors-" + G.version, plain); }
      modelState = "ready";
    } catch (e) { modelState = "failed"; modelErr = String(e && e.message || e).slice(0, 200); embed = null; }
    modelLine();
  }

  // ---------------- asking ----------------
  var lastQ = "";
  $("helpForm").onsubmit = async function (ev) { ev.preventDefault(); var q = $("helpQ").value.trim(); if (!q) return; $("helpQ").value = ""; await ask(q); };
  async function ask(q) {
    me(q); lastQ = q; var r = role();
    var entries = G.entries.filter(function (e) { return !e.who || e.who.indexOf("public") >= 0 || r.signed; });
    var qv = embed && vectors ? await embed(q) : null;
    var res = HC.search(q, entries, { qv: qv, vectors: qv ? vectors : null, role: r }), d = HC.decide(q, res, !!qv);
    var sorry = d.complaint ? "<p>Sorry, that sounds frustrating. I've passed it to the AD office.</p>" : "";
    if (d.complaint) logMiss(q, "complaint", d.best || (d.hit ? { id: d.hit.e.id, score: Math.round(d.hit.score * 1000) / 1000 } : null));
    if (d.kind === "answer") { answer(d.hit.e, sorry, d.also.length ? '<p class="mut" style="margin-top:10px">Or did you mean:</p>' + d.also.map(function (h) { return '<button class="hbtn pick" data-pick="' + h.e.id + '">' + esc(h.e.title) + "</button>"; }).join("") : ""); return; }
    if (d.kind === "choices") { say(sorry + "<p>Did you mean one of these?</p>" + d.hits.map(function (h) { return '<button class="hbtn pick" data-pick="' + h.e.id + '" data-unsure="1">' + esc(h.e.title) + "</button>"; }).join("") + '<button class="hbtn pick" data-none="1">None of these</button>'); return; }
    if (!d.complaint) logMiss(q, "unanswered", d.best);
    say(sorry + "<p>I don't have an answer for that one yet. I've added your question to the list the AD office uses to improve me" + (r.signed ? "" : "") + ".</p><p class=\"mut\">Try other words, take the tour, or ask the AD office.</p><div class=\"row\"><button class=\"hbtn\" data-h=\"tour\">Take the tour</button></div>");
  }
  function answer(e, pre, post) {
    var r = role(), ok = HC.allowed(e, r), go = e.go || {}, btn = "";
    if (ok && (go.click || go.nav || go.mode || go.href || go.agent || go.demo)) btn = '<button class="hbtn pri" data-go="' + e.id + '">' + esc(e.label || "Take me there") + "</button>";
    var who = ok ? "" : '<p class="mut">' + (e.who.indexOf("ad") >= 0 && e.who.length <= 2 ? "That's handled by the AD office, so it isn't on your account. Ask them for this." : "Your account doesn't have this. Ask the AD office if you need it.") + "</p>";
    say((pre || "") + "<h4>" + esc(e.title) + "</h4><p>" + esc(e.answer) + "</p>" + (e.steps && ok ? "<ol>" + e.steps.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol>" : "") + who +
      '<div class="row">' + btn + '<button class="hbtn" data-nohelp="' + e.id + '">That didn\'t help</button></div>' + (post || ""));
  }
  function logMiss(q, kind, best, picked) {
    var r = role(); if (!r.signed || !fdb()) return;
    fdb().collection("helpMisses").add({ q: String(q).slice(0, 300), kind: kind, best: best || null, picked: picked || null, role: roleName(r), by: email(), atMs: Date.now(), at: TS(), smart: !!embed, gv: G.version }).catch(function () {});
  }
  function go(e) {
    var g = e.go || {}; closePanel();
    if (g.agent === "import") { openPanel(); return startImport(); }
    if (g.agent === "misses") { openPanel(); return showMisses(); }
    if (g.demo) return startTour();
    if (g.href) { location.href = g.href; return; }
    var nb = g.nav && document.querySelector('#shNav [data-p="' + g.nav + '"]'); if (nb) nb.click();
    setTimeout(function () { if (g.mode && $(g.mode)) $(g.mode).click(); setTimeout(function () { if (g.click && $(g.click)) $(g.click).click(); }, 80); }, 60);
  }
  panel.addEventListener("click", function (ev) {
    var b = ev.target.closest("button"); if (!b) return;
    var byId = function (id) { return G.entries.find(function (x) { return x.id === id; }); };
    if (b.dataset.go) return go(byId(b.dataset.go));
    if (b.dataset.pick) { var e = byId(b.dataset.pick); if (b.dataset.unsure) logMiss(lastQ, "picked", null, e.id); return answer(e); }
    if (b.dataset.none != null && b.dataset.none !== undefined && b.hasAttribute("data-none")) { logMiss(lastQ, "none-of-these", null); return say("<p>Thanks. I've sent your question to the AD office so I can learn it. You can also try other words.</p>"); }
    if (b.dataset.nohelp) { logMiss(lastQ, "not-helpful", { id: b.dataset.nohelp }); b.disabled = true; return say("<p>Sorry about that. I've passed your question to the AD office.</p>"); }
    if (b.dataset.h === "tour") { closePanel(); return startTour(); }
    if (b.dataset.h === "import") return startImport();
    if (b.dataset.h === "misses") return showMisses();
    if (b.dataset.imp) return impAction(b.dataset.imp, b);
    if (b.dataset.mk) return missKind(b.dataset.mk);
  });

  // ---------------- AD: questions it couldn't answer, and what the assistant did ----------------
  var missFilter = "";
  async function showMisses() {
    if (!role().ad) return say("<p>That list is for the AD office.</p>");
    panel.classList.add("wide"); var box = say("<h4>Questions it couldn't answer</h4><p class=\"mut\">Loading…</p>");
    try {
      var sn = await fdb().collection("helpMisses").orderBy("atMs", "desc").limit(300).get(), all = sn.docs.map(function (d) { return d.data(); });
      var lg = await fdb().collection("agentLog").orderBy("atMs", "desc").limit(50).get(), acts = lg.docs.map(function (d) { return d.data(); });
      var K = { unanswered: "No answer", complaint: "Complaint", "none-of-these": "None of these", "not-helpful": "Didn't help", picked: "Picked from choices" };
      var counts = {}; all.forEach(function (m) { counts[m.kind] = (counts[m.kind] || 0) + 1; });
      var list = all.filter(function (m) { return !missFilter || m.kind === missFilter; }), title = function (id) { var e = G.entries.find(function (x) { return x.id === id; }); return e ? e.title : id || ""; };
      box.innerHTML = "<h4>Questions it couldn't answer</h4><p class=\"mut\">Newest first. Each one is a phrasing the guide is missing. \"Picked from choices\" means it wasn't sure, and shows which answer the person chose.</p>" +
        '<div class="row"><button class="hbtn" data-mk="">All (' + all.length + ")</button>" + Object.keys(K).map(function (k) { return counts[k] ? '<button class="hbtn" data-mk="' + k + '">' + K[k] + " (" + counts[k] + ")</button>" : ""; }).join("") + "</div>" +
        (list.length ? '<table><thead><tr><th>When</th><th>Who</th><th>What they typed</th><th>Kind</th><th>Closest answer</th></tr></thead><tbody>' + list.map(function (m) {
          return "<tr><td>" + new Date(m.atMs).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + "</td><td>" + esc(m.by || "") + "<div class=\"mut\">" + esc(m.role || "") + "</div></td><td>" + esc(m.q) + "</td><td>" + esc(K[m.kind] || m.kind) + "</td><td>" + esc(m.picked ? title(m.picked) : m.best ? title(m.best.id) : "") + "</td></tr>"; }).join("") + "</tbody></table>" : "<p>Nothing here yet.</p>") +
        "<h4 style=\"margin-top:16px\">What the assistant did</h4>" + (acts.length ? "<table><tbody>" + acts.map(function (a) { return "<tr><td>" + new Date(a.atMs).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + "</td><td>" + esc(a.by) + "</td><td>" + esc(a.what) + "</td></tr>"; }).join("") + "</tbody></table>" : '<p class="mut">No uploads yet.</p>');
    } catch (e) { box.innerHTML = "<p>Couldn't load the list: " + esc(e.message) + "</p>"; }
  }
  function missKind(k) { missFilter = k; showMisses(); }

  // ---------------- Do: practice spreadsheet upload ----------------
  var imp = null;
  function startImport() {
    var r = role(); if (!(r.ad || r.coach)) return say("<p>Uploading practices is for coaches and the AD office.</p>");
    panel.classList.add("wide"); imp = { stage: "file" };
    var d = say('<h4>Upload practices from a spreadsheet</h4><p>Excel (.xlsx) or CSV, in your own layout. I\'ll show you every practice before anything is added.</p><input type="file" id="impFile" accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"><p class="mut">Old .xls files: open them in Excel and Save As .xlsx first.</p>');
    d.querySelector("#impFile").onchange = function (ev) { var f = ev.target.files[0]; if (f) readFile(f); };
  }
  async function readFile(f) {
    try {
      var got = await IC.readFile(f.name, await f.arrayBuffer()), rows = got.rows, h = IC.findHeader(rows);
      if (h < 0) return say("<p>I couldn't find a header row (a row with names like Date, Time, Location). Add one at the top and try again.</p>");
      imp = { name: f.name, rows: rows, h: h, header: rows[h], body: rows.slice(h + 1), map: IC.autoMap(rows[h]), noAmPm: "pm", includePast: false, teams: A().teams() };
      imp.fixedTeam = imp.map.team == null ? (imp.teams.length === 1 ? imp.teams[0] : "") : "";
      imp.teamMap = {}; IC.distinct(imp.body, imp.map.team).forEach(function (v) { imp.teamMap[v] = IC.guessTeam(v, imp.teams) || ""; });
      imp.locMap = {}; IC.distinct(imp.body, imp.map.location).forEach(function (v) { var g = IC.guessLocation(v); imp.locMap[v] = g === null ? "Other" : g; });
      mapping();
    } catch (e) { say("<p>" + (e.message === "old-xls" ? "That's an old .xls file. Open it in Excel and Save As .xlsx, then upload that." : "I couldn't read that file. Is it an Excel .xlsx or a CSV?") + "</p>"); }
  }
  function opt(v, l, sel) { return '<option value="' + esc(v) + '"' + (sel ? " selected" : "") + ">" + esc(l) + "</option>"; }
  function mapping() {
    var H = imp.header, cols = function (k) { return '<select data-map="' + k + '">' + opt("", "(none)", imp.map[k] == null) + H.map(function (c, i) { return opt(String(i), (String(c).trim() || "Column " + (i + 1)), imp.map[k] === i); }).join("") + "</select>"; };
    var teamSel = function (v, cur) { return '<select data-team="' + esc(v) + '">' + opt("", "Skip these rows", !cur) + imp.teams.map(function (t) { return opt(t, t, cur === t); }).join("") + "</select>"; };
    var LOC = ["HS gym", "GS gym", "School field", "Park field"], locSel = function (v, cur) { return '<select data-loc="' + esc(v) + '">' + LOC.map(function (l) { return opt(l, l, cur === l); }).join("") + opt("Other", "Other (keep \"" + v + "\")", cur === "Other") + opt("", "Location not set", cur === "") + "</select>"; };
    var tv = Object.keys(imp.teamMap), lv = Object.keys(imp.locMap);
    say("<h4>Which column is which?</h4><p class=\"mut\">" + esc(imp.name) + ": header found on row " + (imp.h + 1) + ", " + imp.body.filter(function (r) { return r.some(function (v) { return String(v).trim(); }); }).length + " rows. I guessed; fix anything that's wrong.</p>" +
      '<div class="grid">' + ["date", "start", "end", "time", "team", "location", "notes"].map(function (k) { return '<label class="f"><span>' + esc(IC.FIELDS[k].label) + "</span>" + cols(k) + "</label>"; }).join("") + "</div>" +
      (imp.map.team == null ? '<label class="f"><span>No team column: which team are these for?</span><select data-fixed="1">' + opt("", "Pick a team", !imp.fixedTeam) + imp.teams.map(function (t) { return opt(t, t, imp.fixedTeam === t); }).join("") + "</select></label>" :
        (tv.length ? '<p><b>Teams in the file</b></p><div class="grid">' + tv.map(function (v) { return '<label class="f"><span>"' + esc(v) + '"</span>' + teamSel(v, imp.teamMap[v]) + "</label>"; }).join("") + "</div>" : "")) +
      (lv.length ? '<p><b>Locations in the file</b></p><div class="grid">' + lv.map(function (v) { return '<label class="f"><span>"' + esc(v) + '"</span>' + locSel(v, imp.locMap[v]) + "</label>"; }).join("") + "</div>" : "") +
      '<label class="f"><span>Times without AM or PM (like 3:30) are</span><select data-ampm="1">' + opt("pm", "After school: 1:00 to 9:59 is PM, 10 and 11 are AM", imp.noAmPm === "pm") + opt("am", "Morning: AM", imp.noAmPm === "am") + "</select></label>" +
      '<label class="f"><span>Dates that have already passed</span><select data-past="1">' + opt("0", "Leave them out", !imp.includePast) + opt("1", "Add them anyway", imp.includePast) + "</select></label>" +
      '<div class="row"><button class="hbtn pri" data-imp="preview">Show me the preview</button><button class="hbtn" data-imp="cancel">Cancel</button></div>');
  }
  panel.addEventListener("change", function (ev) {
    var t = ev.target; if (!imp) return;
    if (t.dataset.map) { imp.map[t.dataset.map] = t.value === "" ? undefined : +t.value; if (imp.map[t.dataset.map] === undefined) delete imp.map[t.dataset.map];
      if (t.dataset.map === "team") { imp.teamMap = {}; IC.distinct(imp.body, imp.map.team).forEach(function (v) { imp.teamMap[v] = IC.guessTeam(v, imp.teams) || ""; }); mapping(); }
      if (t.dataset.map === "location") { imp.locMap = {}; IC.distinct(imp.body, imp.map.location).forEach(function (v) { var g = IC.guessLocation(v); imp.locMap[v] = g === null ? "Other" : g; }); mapping(); } }
    if (t.dataset.team != null && t.hasAttribute("data-team")) imp.teamMap[t.dataset.team] = t.value;
    if (t.dataset.loc != null && t.hasAttribute("data-loc")) imp.locMap[t.dataset.loc] = t.value;
    if (t.dataset.fixed) imp.fixedTeam = t.value;
    if (t.dataset.ampm) imp.noAmPm = t.value;
    if (t.dataset.past) imp.includePast = t.value === "1";
  });
  async function preview() {
    var r = role(); if (imp.map.date == null) return say("<p>Pick which column has the date.</p>");
    if (imp.map.team == null && !imp.fixedTeam) return say("<p>Pick which team these practices are for.</p>");
    var res = IC.readRows(imp.body, imp.header, { map: imp.map, today: A().todayIso(), noAmPm: imp.noAmPm, fixedTeam: imp.fixedTeam, teamMap: imp.teamMap, locMap: imp.locMap, allowedTeams: r.ad ? null : S().coachTeams, includePast: imp.includePast, firstRow: imp.h + 2 });
    var box = say("<p>Checking each practice against games, events and practices already on the schedule…</p>");
    try {
      var ok = res.filter(function (x) { return x.ok; }), ds = ok.map(function (x) { return x.item.date; }).sort(), ex = [];
      if (ds.length) { var sn = await A().pracCol().where("date", ">=", ds[0]).where("date", "<=", ds[ds.length - 1]).get(); ex = sn.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); }
      var have = {}; ex.forEach(function (p) { have[p.date + "|" + p.team + "|" + p.start] = 1; });
      var placed = [];
      for (var i = 0; i < ok.length; i++) { var o = ok[i], x = o.item;
        if (have[x.date + "|" + x.team + "|" + x.start]) { o.ok = false; o.why.push("already on the schedule"); continue; }
        var cf = await A().findConflicts([x]); if (cf.length) { var g = cf[0]; o.ok = false; o.why.push(x.facility + " is booked: " + (g.label || (g.team + " vs " + g.opp + " " + (g.time || "TBA")))); continue; }
        var ov = A().pracOverlaps([x], ex.concat(placed)); if (ov.length) o.warn.push("overlaps " + ov.map(function (p) { return p.team + " " + A().fmt12(p.start) + "–" + A().fmt12(p.end); }).join("; ") + " in the same space");
        placed.push(Object.assign({ id: "file" + i }, x)); }
      imp.res = res; var add = res.filter(function (x) { return x.ok; }), skip = res.filter(function (x) { return !x.ok; }), warn = add.filter(function (x) { return x.warn.length; });
      var loc = function (x) { return x.facility === "Other" ? x.other : x.facility || "Location not set"; };
      box.innerHTML = "<h4>Preview: nothing is added yet</h4><p><b>" + add.length + "</b> will be added" + (warn.length ? " (" + warn.length + " with a heads-up)" : "") + ". <b>" + skip.length + "</b> won't be.</p>" +
        "<table><thead><tr><th>Row</th><th></th><th>Practice</th><th>Why</th></tr></thead><tbody>" + res.map(function (o) {
          var x = o.item, tag = !o.ok ? '<span class="tag skip">Won\'t add</span>' : o.warn.length ? '<span class="tag warn">Add, heads-up</span>' : '<span class="tag add">Add</span>';
          var what = x ? esc(A().fmtDate(x.date) + " · " + A().fmt12(x.start) + "–" + A().fmt12(x.end) + " · " + x.team + " · " + loc(x)) + (x.notes ? '<div class="mut">' + esc(x.notes) + "</div>" : "") : '<span class="mut">' + esc(o.show.slice(0, 90)) + "</span>";
          return "<tr><td>" + o.row + "</td><td>" + tag + "</td><td>" + what + "</td><td>" + esc(o.why.concat(o.warn).join("; ")) + "</td></tr>"; }).join("") + "</tbody></table>" +
        '<div class="row">' + (add.length ? '<button class="hbtn pri" data-imp="go">Add ' + add.length + " practice" + (add.length === 1 ? "" : "s") + "</button>" : "") + '<button class="hbtn" data-imp="back">Change the columns</button><button class="hbtn" data-imp="cancel">Cancel</button></div>';
    } catch (e) { box.innerHTML = "<p>I couldn't check the file against the schedule. Check your connection and try again.</p>"; }
  }
  async function write(btn) {
    var add = (imp.res || []).filter(function (x) { return x.ok; }).map(function (x) { return x.item; }); if (!add.length) return;
    btn.disabled = true; var by = email(), batch = A().pracCol().doc().id, f = fdb();
    try {
      for (var i = 0; i < add.length; i += 400) { var b = f.batch(); add.slice(i, i + 400).forEach(function (x) { b.set(A().pracCol().doc(), Object.assign({}, x, { series: "", importBatch: batch, createdBy: by, createdAt: Date.now() })); }); await b.commit(); }
      if (role().ad) await A().addTeams(Array.from(new Set(add.map(function (x) { return x.team; }))));
      var ds = add.map(function (x) { return x.date; }).sort(), teams = Array.from(new Set(add.map(function (x) { return x.team; })));
      A().logOnly("practices", batch, "add", null, Object.assign({}, add[0], { count: add.length, through: ds[ds.length - 1], source: "assistant upload: " + imp.name }));
      f.collection("agentLog").add({ by: by, action: "import-practices", batch: batch, count: add.length, teams: teams, from: ds[0], through: ds[ds.length - 1], file: String(imp.name).slice(0, 120), what: "Added " + add.length + " practices (" + teams.join(", ") + ", " + A().fmtDate(ds[0]) + " to " + A().fmtDate(ds[ds.length - 1]) + ") from " + imp.name, atMs: Date.now(), at: TS() }).catch(function () {});
      imp.batch = batch; imp.added = add;
      say("<h4>Done: added " + add.length + " practice" + (add.length === 1 ? "" : "s") + "</h4><p>" + esc(teams.join(", ")) + ", " + esc(A().fmtDate(ds[0])) + " to " + esc(A().fmtDate(ds[ds.length - 1])) + ".</p>" +
        '<div class="row"><button class="hbtn" data-imp="show">See them on the schedule</button><button class="hbtn" data-imp="undo">Undo this upload</button></div>');
    } catch (e) { btn.disabled = false; say("<p>" + (/permission/i.test(e.message) ? "You can only add practices for your own teams." : "Couldn't add them. Check your connection and try again.") + "</p>"); }
  }
  async function undo(btn) {
    btn.disabled = true; var batch = imp.batch, f = fdb();
    try {
      var sn = await A().pracCol().where("importBatch", "==", batch).get(), docs = sn.docs;
      for (var i = 0; i < docs.length; i += 400) { var b = f.batch(); docs.slice(i, i + 400).forEach(function (d) { b.delete(A().pracCol().doc(d.id)); }); await b.commit(); }
      A().logOnly("practices", batch, "delete", { count: docs.length, source: "assistant upload undone" }, null);
      f.collection("agentLog").add({ by: email(), action: "undo-import", batch: batch, count: docs.length, what: "Undid the upload of " + docs.length + " practices from " + imp.name, atMs: Date.now(), at: TS() }).catch(function () {});
      say("<p>Undone: removed the " + docs.length + " practices from that upload.</p>");
    } catch (e) { btn.disabled = false; say("<p>Couldn't undo it. Check your connection and try again.</p>"); }
  }
  function impAction(a, btn) {
    if (a === "cancel") { imp = null; panel.classList.remove("wide"); return say("<p>Okay, nothing was added.</p>"); }
    if (a === "preview") return preview();
    if (a === "back") return mapping();
    if (a === "go") return write(btn);
    if (a === "undo") return undo(btn);
    if (a === "show") { var nb = document.querySelector('#shNav [data-p="schedule"]'); if (nb) nb.click(); if ($("m-prac")) $("m-prac").click(); closePanel(); }
  }

  // ---------------- the tour (demo) ----------------
  var tour = null;
  function stops() { var r = role(); return G.entries.filter(function (e) { return e.demo && e.demo.roles.some(function (x) { return x === "public" ? !r.signed : x === "signed" ? r.signed : r[x]; }); }).sort(function (a, b) { return a.demo.n - b.demo.n; }); }
  function visible(el) { if (!el) return false; var b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0; }
  var SANDBOX = !!window.__SANDBOX;
  function startTour() { closePanel(); if (!SANDBOX) return openDemo(); tour = { list: stops(), i: 0 }; if (!tour.list.length) return; showStop(); }
  // the demo: the real scheduler on sample data, in a frame over the real page (Andrew: "sample data in a sandbox, not the real screens")
  function openDemo(as) {
    var r = role(); as = as || (r.ad ? "ad" : r.coach ? "coach" : "public");
    var w = $("demoFrame"); if (w) w.remove();
    w = document.createElement("div"); w.id = "demoFrame";
    w.innerHTML = '<iframe title="Scheduler demo on sample data" src="' + location.pathname + "?demo=1&as=" + as + '&tour=1"></iframe>';
    var st = $("demoFrameCss") || document.head.appendChild(Object.assign(document.createElement("style"), { id: "demoFrameCss" }));
    st.textContent = "#demoFrame{position:fixed;inset:0;z-index:95;background:#000}#demoFrame iframe{width:100%;height:100%;border:0}";
    document.body.appendChild(w); fab.hidden = true;
  }
  addEventListener("message", function (ev) { if (ev.origin === location.origin && ev.data && ev.data.sandovalDemo === "close") { var w = $("demoFrame"); if (w) w.remove(); fab.hidden = false; } });
  function endTour() { tour = null; ["tourShade", "tourTip"].forEach(function (id) { var x = $(id); if (x) x.remove(); }); }
  function showStop() {
    if (!tour) return; var e = tour.list[tour.i]; if (!e) return endTour();
    var D = !role().signed && e.demo.pub ? Object.assign({}, e.demo, e.demo.pub) : e.demo;
    var g = e.go || {}; var nb = role().signed && g.nav && document.querySelector('#shNav [data-p="' + g.nav + '"]'); if (nb && D.at.indexOf("#shNav") !== 0) nb.click();
    setTimeout(function () {
      var el = D.at.split("|").map(function (q) { return document.querySelector(q); }).filter(visible)[0];
      if (!visible(el)) { tour.i += tour.dir === -1 ? -1 : 1; if (tour.i < 0) tour.i = 0; if (tour.i >= tour.list.length) return endTour(); return showStop(); }
      el.scrollIntoView({ block: "center", behavior: "auto" });
      var r = el.getBoundingClientRect(), sh = $("tourShade") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "tourShade" })), tip = $("tourTip") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "tourTip" }));
      tip.setAttribute("role", "dialog"); tip.setAttribute("aria-label", "Tour");
      sh.style.left = (r.left - 6) + "px"; sh.style.top = (r.top - 6) + "px"; sh.style.width = (r.width + 12) + "px"; sh.style.height = (r.height + 12) + "px";
      tip.innerHTML = "<b>" + esc(e.title) + "</b>" + esc(D.say) + '<div class="tr"><span>' + (tour.i + 1) + " of " + tour.list.length + "</span>" + (tour.i ? '<button data-t="back">Back</button>' : "") + '<button data-t="skip">' + (tour.i === tour.list.length - 1 ? "Close" : "Skip tour") + "</button>" + (tour.i < tour.list.length - 1 ? '<button class="pri" data-t="next">Next</button>' : "") + "</div>" + (tour.i === tour.list.length - 1 ? '<p style="margin:8px 0 0;font:600 13px system-ui">Click around: it\'s all sample data. "Leave the demo" in the yellow bar goes back.</p>' : "");
      var tw = Math.min(360, innerWidth * 0.92), below = r.bottom + 12 + 170 < innerHeight;
      tip.style.left = Math.max(8, Math.min(innerWidth - tw - 8, r.left)) + "px"; tip.style.top = (below ? r.bottom + 12 : Math.max(8, r.top - 12 - (tip.offsetHeight || 170))) + "px";
      var nx = tip.querySelector('[data-t="next"]') || tip.querySelector('[data-t="skip"]'); if (nx) nx.focus();
    }, 120);
  }
  document.addEventListener("click", function (ev) { var b = ev.target.closest("#tourTip button"); if (!b || !tour) return; var t = b.dataset.t;
    if (t === "next") { tour.dir = 1; tour.i++; showStop(); } else if (t === "back") { tour.dir = -1; tour.i--; showStop(); } else endTour(); });
  document.addEventListener("keydown", function (ev) { if (tour && ev.key === "Escape") endTour(); if (!panel.hidden && ev.key === "Escape") closePanel(); });
  addEventListener("resize", function () { if (tour) showStop(); });
  // first sign-in on this device: offer the tour once; the public demo with ?demo=1
  var offered = false;
  setInterval(function () {
    if (offered) return; var r = role(), seen = ""; try { seen = localStorage.getItem("sbTourSeen") || ""; } catch (e) {}
    if (SANDBOX) { offered = true; var q = new URLSearchParams(location.search); if (q.get("tour") === "1" || !q.get("as")) setTimeout(startTour, 700); return; }
    if (r.signed && seen.split(",").indexOf(email()) < 0) { offered = true; setTimeout(openDemo, 900); try { localStorage.setItem("sbTourSeen", (seen ? seen + "," : "") + email()); } catch (e) {} }
  }, 1500);
  window.SandovalHelp = { ask: ask, open: openPanel, tour: startTour, importStart: startImport, openDemo: openDemo, _state: function () { return { modelState: modelState, modelErr: modelErr, imp: imp }; } };
})();
