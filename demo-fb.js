/* Demo sandbox (Andrew, Dec 30 card + Dec 31: "it needs to run on sample data in a sandbox, not the real screens").
   Only when the address has ?demo=1. It replaces Firebase in THIS page with an in-memory copy filled with sample data, so the
   real scheduler runs its real screens on made-up games, practices and workers. Nothing reaches the real database: the real
   Firebase is never started on a demo page, nothing leaves the page (outside calls are stopped), and a reload starts fresh.
   ?demo=1&as=public|coach|ad picks who you are. The tour (help.js) runs inside it from guide.js. */
(function () {
  "use strict";
  var P = new URLSearchParams(location.search); if (P.get("demo") !== "1") return;
  // reserve the sandbox bar's room before the page draws, so nothing jumps when the bar arrives (fix-layout-shift)
  (function () { var pre = document.createElement("style"); pre.textContent = "body{padding-top:56px!important}"; document.head.appendChild(pre); })();
  var AS = /^(coach|ad)$/.test(P.get("as") || "") ? P.get("as") : "public";
  // keep the demo's settings (view, panel, tour) apart from the real ones on this device
  try { var gi = Storage.prototype.getItem, si = Storage.prototype.setItem, ri = Storage.prototype.removeItem;
    Storage.prototype.getItem = function (k) { return gi.call(this, "demo:" + k); }; Storage.prototype.setItem = function (k, v) { return si.call(this, "demo:" + k, v); }; Storage.prototype.removeItem = function (k) { return ri.call(this, "demo:" + k); }; } catch (e) {}
  // no outside calls from a demo page except the weather and the page's own files
  var realFetch = window.fetch;
  window.fetch = function (u, o) { var url = new URL(typeof u === "string" ? u : u.url, location.href);
    if (url.origin === location.origin || url.hostname === "api.open-meteo.com") return realFetch.apply(this, arguments);
    return Promise.resolve(new Response(JSON.stringify({ ok: true, demo: true }), { status: 200, headers: { "Content-Type": "application/json" } })); };
  if (navigator.sendBeacon) navigator.sendBeacon = function () { return true; };

  // ---------- sample data, dated around today ----------
  var T = new Date(), iso = function (d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  var day = function (n) { var d = new Date(T); d.setDate(d.getDate() + n); return d; };
  var OPP = ["Riverton", "Lakeview", "Oak Grove", "Pine Hill", "Cedar Falls", "Maple Ridge", "Brookside", "Fox Creek"], DB = { games: {}, practices: {}, events: {}, refAssign: {}, signups: {}, coaches: {}, refs: {}, schools: {}, meta: {} };
  var n = 0, id = function (p) { return p + (++n) + "demo" + Math.random().toString(36).slice(2, 8); };
  var TEAMS = [["HS Boys Basketball", "6:30 PM", "HS gym"], ["HS Girls Basketball", "6:00 PM", "HS gym"], ["JH Boys Basketball", "5:00 PM", "GS gym"], ["JH Girls Basketball", "5:00 PM", "GS gym"]];
  for (var w = -3; w <= 6; w++) TEAMS.forEach(function (t, ti) {
    var d = day(w * 7 + ((ti * 2 + 1) % 6) - T.getDay() + 1); if (d.getDay() === 0) d.setDate(d.getDate() + 1);
    var home = (w + ti) % 2 === 0, gid = id("g");
    DB.games[gid] = { date: iso(d), time: t[1], team: t[0], ha: home ? "H" : "A", opp: OPP[(w + 8 + ti * 3) % OPP.length], facility: home ? t[2] : "", depart: home ? "" : "3:45 PM", tent: false, cancelled: false };
    if (home && ti < 2) { DB.refAssign[gid] = { date: iso(d), slots: [{ name: "Sample Official A", confirmed: true }, { name: w > 1 ? "" : "Sample Official B", confirmed: w < 0 }] };
      DB.signups[gid] = { book: { name: "Sample Parent 1" }, clock: w > 2 ? null : { name: "Sample Parent 2" } }; }
  });
  // practices: the two HS basketball teams, Monday to Thursday after school, the next four weeks and the last week
  for (var k = -7; k <= 28; k++) { var d2 = day(k), dw = d2.getDay(); if (dw < 1 || dw > 4) continue;
    var busy = Object.values(DB.games).some(function (g) { return g.date === iso(d2) && g.ha === "H"; });
    DB.practices[id("p")] = { date: iso(d2), team: "HS Girls Basketball", start: "15:30", end: "17:00", facility: busy ? "GS gym" : "HS gym", other: "", notes: "", cancelled: false, series: "demoseries1", createdBy: "demo.coach@sandoval501.org", createdAt: 1 };
    DB.practices[id("p")] = { date: iso(d2), team: "HS Boys Basketball", start: "17:00", end: "18:30", facility: busy ? "GS gym" : "HS gym", other: "", notes: "", cancelled: false, series: "demoseries2", createdBy: "demo.ad@sandoval501.org", createdAt: 1 }; }
  DB.events[id("e")] = { title: "Winter Band Concert (sample)", date: iso(day(9)), facility: "HS gym", allDay: false, start: "18:00", end: "20:00" };
  DB.events[id("e")] = { title: "School Assembly (sample)", date: iso(day(4)), facility: "GS gym", allDay: false, start: "09:00", end: "10:00" };
  DB.coaches["demo.coach@sandoval501.org"] = { name: "Demo Coach", teams: ["HS Girls Basketball"] };
  DB.meta.teams = { list: TEAMS.map(function (t) { return t[0]; }) };
  DB.refs.r1 = { name: "Sample Official A" }; DB.refs.r2 = { name: "Sample Official B" };
  OPP.forEach(function (o, i) { DB.schools["s" + i] = { name: o, email: "", aliases: [] }; });

  // ---------- dev only: worst-case data (break-ui). ?data=worst|empty|one|many swaps the sample above. Never on the live site. ----------
  var DEVHOST = /(^|\.)sandoval-schedule-dev\.|^localhost$|^127\.0\.0\.1$|^app\.test$/.test(location.hostname);
  var DATA = DEVHOST ? (P.get("data") || "demo") : "demo";
  if (DATA === "empty") { DB.games = {}; DB.practices = {}; DB.events = {}; DB.refAssign = {}; DB.signups = {}; }
  if (DATA === "one") { var g1 = Object.keys(DB.games).filter(function (k) { return DB.games[k].date >= iso(T); }).sort(function (a, b) { return DB.games[a].date < DB.games[b].date ? -1 : 1; })[0];
    Object.keys(DB.games).forEach(function (k) { if (k !== g1) delete DB.games[k]; }); var p1 = Object.keys(DB.practices)[0];
    Object.keys(DB.practices).forEach(function (k) { if (k !== p1) delete DB.practices[k]; }); Object.keys(DB.events).slice(1).forEach(function (k) { delete DB.events[k]; }); }
  if (DATA === "worst") {
    // Real shapes: co-op team names, long Catholic/Christian school names, a one-word opponent, TBA times, a busy day, a cancelled game, a date that may change.
    var LONG = ["HS Girls Basketball Co-op (Sandoval / Patoka / Odin)", "JH Girls Volleyball (7th & 8th Combined)", "HS Boys Basketball", "JH Boys Basketball"];
    DB.meta.teams = { list: LONG.concat(["HS Cross Country", "HS Scholastic Bowl", "JH Cheerleading", "HS Bass Fishing", "JH Track & Field", "HS Baseball", "HS Softball", "JH Baseball"]) };
    var gk = Object.keys(DB.games);
    gk.forEach(function (k, i) { var g = DB.games[k]; g.team = LONG[i % 4];
      g.opp = ["Mount Vernon Christian Academy", "Saint Elizabeth Ann Seton Catholic School", "Odin", "Salem Community High School", "Centralia Christ Our Rock Lutheran", "Woodlawn"][i % 6]; });
    var td = iso(T), busyDay = [["HS Girls Basketball Co-op (Sandoval / Patoka / Odin)", "TBA"], ["JH Girls Volleyball (7th & 8th Combined)", "4:15 PM"], ["HS Boys Basketball", "7:45 PM"], ["JH Boys Basketball", "5:00 PM"], ["HS Scholastic Bowl", "3:30 PM"]];
    busyDay.forEach(function (b, i) { var k = id("g"); DB.games[k] = { date: td, time: b[1], team: b[0], ha: i % 2 ? "A" : "H", opp: i === 4 ? "Mount Vernon Christian Academy" : "Saint Elizabeth Ann Seton Catholic School", facility: i % 2 ? "" : (i === 4 ? "GS gym" : "HS gym"), depart: i % 2 ? "2:10 PM" : "", tent: i === 3, cancelled: i === 2 };
      if (i === 0) { DB.refAssign[k] = { date: td, slots: [{ name: "Christopher Montgomery-Vanderbilt III", confirmed: true }, { name: "Jo", confirmed: false }] }; DB.signups[k] = { book: { name: "Aleksandra Wiśniewska-Kowalczyk" }, clock: null }; } });
    DB.events[id("e")] = { title: "Sandoval CUSD #501 Board of Education Special Meeting and Public Budget Hearing", date: td, facility: "HS gym", allDay: true, start: "", end: "" };
    var pk = Object.keys(DB.practices)[2]; if (pk) { DB.practices[pk].team = LONG[0]; DB.practices[pk].notes = "Bring both home and away jerseys. Film session in the library first if the gym floor is still being waxed."; }
    DB.coaches["bartholomew.fitzgerald.assistantcoach@sandoval501.org"] = { name: "Bartholomew Fitzgerald", teams: LONG.slice(0, 2) };
  }
  if (DATA === "many") { // a full year for every team: the realistic upper bound for a 1A school, about 600 games
    var MT = ["HS Boys Basketball", "HS Girls Basketball", "JH Boys Basketball", "JH Girls Basketball", "HS Volleyball", "JH Volleyball", "HS Baseball", "HS Softball", "JH Baseball", "JH Softball", "HS Cross Country", "HS Scholastic Bowl"];
    for (var q = -150; q < 215; q++) { var dq = day(q); if (dq.getDay() === 0) continue; for (var m = 0; m < 2; m++) { var tq = MT[(q * 7 + m * 5 + 120) % MT.length];
      DB.games[id("g")] = { date: iso(dq), time: m ? "6:30 PM" : "4:30 PM", team: tq, ha: (q + m) % 2 ? "A" : "H", opp: OPP[(q + m + 160) % OPP.length], facility: (q + m) % 2 ? "" : "HS gym", depart: (q + m) % 2 ? "3:00 PM" : "", tent: false, cancelled: false }; } }
    DB.meta.teams = { list: MT };
  }
  // the separate pages in the demo (Andrew, Dec 31): Concessions, Hall pass and Shot form open with made-up sample data
  [["Hot dog", 2, 40], ["Nachos", 3, 24], ["Popcorn", 1, 60], ["Candy bar", 1, 48], ["Bottled water", 1, 72], ["Gatorade", 2, 36], ["Pizza slice", 3, 16], ["Pickle", 1, 20]]
    .forEach(function (x, i) { (DB.cxItems = DB.cxItems || {})["cx" + i] = { name: x[0], price: x[1], order: i, stock: x[2], active: true }; });
  DB.cvAthletes = { a1: { name: "Sample Player 1", team: "HS Girls Basketball" }, a2: { name: "Sample Player 2", team: "HS Boys Basketball" } };
  DB.hpPolicy = DB.hpPolicy || {}; DB.hpRosters = DB.hpRosters || {}; DB.hpLive = DB.hpLive || {}; DB.hpSessions = DB.hpSessions || {}; DB.hpEvents = DB.hpEvents || {}; DB.hpAlerts = DB.hpAlerts || {};
  DB.cxNights = DB.cxNights || {}; DB.cxMoves = DB.cxMoves || {}; DB.cvSessions = DB.cvSessions || {};
  window.__DEMO_DATA = DATA;

  // ---------- a Firebase stand-in that keeps everything in this page ----------
  var subs = [];
  function FVdel() { this.__del = 1; } function FVau(v) { this.__au = v; } function FVar(v) { this.__ar = v; }
  function apply(o, d, merge) { var r = merge ? Object.assign({}, o || {}) : {}; Object.keys(d).forEach(function (k) { var v = d[k];
    if (merge === 2 && v && typeof v === "object" && !Array.isArray(v) && !(v instanceof FVdel) && !(v instanceof FVau) && !(v instanceof FVar) && r[k] && typeof r[k] === "object") { r[k] = apply(r[k], v, 2); return; }
    if (v instanceof FVdel) delete r[k]; else if (v instanceof FVau) r[k] = (r[k] || []).concat(v.__au.filter(function (x) { return (r[k] || []).indexOf(x) < 0; }));
    else if (v instanceof FVar) r[k] = (r[k] || []).filter(function (x) { return v.__ar.indexOf(x) < 0; }); else r[k] = v; }); return r; }
  function fire() { setTimeout(function () { subs.slice().forEach(function (s) { try { s(); } catch (e) {} }); }, 0); }
  function snapDoc(c, i) { var x = (DB[c] || {})[i]; return { id: i, exists: !!x, ref: Doc(c, i), metadata: { hasPendingWrites: false, fromCache: false }, data: function () { return x ? JSON.parse(JSON.stringify(x)) : undefined; }, get: function (f) { return x ? x[f] : undefined; } }; }
  function Doc(c, i) { i = i || ("demo" + Math.random().toString(36).slice(2, 12)); return { id: i, path: c + "/" + i,
    get: function () { return Promise.resolve(snapDoc(c, i)); },
    set: function (d, o) { DB[c] = DB[c] || {}; DB[c][i] = apply(DB[c][i], d, o && o.merge ? 2 : false); fire(); return Promise.resolve(); },
    update: function (d) { if (!DB[c] || !DB[c][i]) return Promise.reject(new Error("No document to update")); DB[c][i] = apply(DB[c][i], d, true); fire(); return Promise.resolve(); },
    delete: function () { if (DB[c]) delete DB[c][i]; fire(); return Promise.resolve(); },
    onSnapshot: function (a, b, e) { var cb = typeof a === "function" ? a : b; var f = function () { cb(snapDoc(c, i)); }; subs.push(f); setTimeout(f, 0); return function () { subs = subs.filter(function (s) { return s !== f; }); }; },
    collection: function (nm) { return Col(c + "/" + i + "/" + nm); } }; }
  function Col(c, filters, order, lim) { filters = filters || [];
    var run = function () { var o = DB[c] || {}, ids = Object.keys(o).filter(function (k2) { return filters.every(function (f) { var v = o[k2][f[0]];
        return f[1] === "==" ? v === f[2] : f[1] === "!=" ? v !== f[2] : f[1] === ">=" ? v >= f[2] : f[1] === "<=" ? v <= f[2] : f[1] === ">" ? v > f[2] : f[1] === "<" ? v < f[2] : f[1] === "in" ? f[2].indexOf(v) >= 0 : f[1] === "array-contains" ? (v || []).indexOf(f[2]) >= 0 : true; }); });
      if (order) ids.sort(function (x, y) { var a = o[x][order[0]], b = o[y][order[0]]; return (a > b ? 1 : a < b ? -1 : 0) * (order[1] === "desc" ? -1 : 1); });
      if (lim) ids = ids.slice(0, lim); var docs = ids.map(function (k3) { return snapDoc(c, k3); });
      return { docs: docs, size: docs.length, empty: !docs.length, metadata: { hasPendingWrites: false, fromCache: false }, forEach: function (cb) { docs.forEach(cb); }, docChanges: function () { return docs.map(function (d) { return { type: "added", doc: d }; }); } }; };
    var q = { doc: function (i) { return Doc(c, i); }, add: function (d) { var x = Doc(c); return x.set(d).then(function () { return x; }); },
      where: function (a, b, v) { return Col(c, filters.concat([[a, b, v]]), order, lim); }, orderBy: function (f, dir) { return Col(c, filters, [f, dir], lim); }, limit: function (l) { return Col(c, filters, order, l); }, startAfter: function () { return q; },
      get: function () { return Promise.resolve(run()); }, onSnapshot: function (a, b) { var cb = typeof a === "function" ? a : b; var f = function () { cb(run()); }; subs.push(f); setTimeout(f, 0); return function () { subs = subs.filter(function (s) { return s !== f; }); }; } };
    return q; }
  var USERS = { coach: { email: "demo.coach@sandoval501.org", uid: "democoach", displayName: "Demo Coach" }, ad: { email: "demo.ad@sandoval501.org", uid: "demoad", displayName: "Demo AD" } };
  var user = USERS[AS] ? Object.assign({ emailVerified: true, getIdToken: function () { return Promise.resolve("demo"); } }, USERS[AS]) : null;
  window.__SANDBOX = { as: AS, ad: USERS.ad.email, db: DB };
  var fs = function () { return { collection: function (nm) { return Col(nm); }, doc: function (p) { var s = p.split("/"); return Doc(s[0], s[1]); },
    runTransaction: function (fn) { var tx = { get: function (r) { return r.get(); }, set: function (r, d, o) { r.set(d, o); return tx; }, update: function (r, d) { r.update(d); return tx; }, delete: function (r) { r.delete(); return tx; } }; return Promise.resolve().then(function () { return fn(tx); }); },
    batch: function () { var ops = []; return { set: function (r, d, o) { ops.push(function () { return r.set(d, o); }); }, update: function (r, d) { ops.push(function () { return r.update(d); }); }, delete: function (r) { ops.push(function () { return r.delete(); }); }, commit: function () { return Promise.all(ops.map(function (f) { return f(); })); } }; },
    enablePersistence: function () { return Promise.resolve(); }, settings: function () {} }; };
  fs.FieldValue = { delete: function () { return new FVdel(); }, arrayUnion: function () { return new FVau([].slice.call(arguments)); }, arrayRemove: function () { return new FVar([].slice.call(arguments)); }, serverTimestamp: function () { return Date.now(); }, increment: function (x) { return x; } };
  fs.Timestamp = { now: function () { return { toMillis: function () { return Date.now(); }, toDate: function () { return new Date(); } }; }, fromMillis: function (m) { return { toMillis: function () { return m; }, seconds: Math.floor(m / 1000), toDate: function () { return new Date(m); } }; }, fromDate: function (d) { return fs.Timestamp.fromMillis(d.getTime()); } };
  var listeners = [];
  var auth = function () { return { get currentUser() { return user; }, onAuthStateChanged: function (cb) { listeners.push(cb); setTimeout(function () { cb(user); }, 0); return function () {}; },
    signOut: function () { return Promise.resolve(); }, signInWithPopup: function () { return Promise.resolve({ user: user }); }, signInWithRedirect: function () { return Promise.resolve(); }, getRedirectResult: function () { return Promise.resolve({}); }, setPersistence: function () { return Promise.resolve(); } }; };
  auth.GoogleAuthProvider = function () { this.setCustomParameters = function () {}; this.addScope = function () {}; }; auth.Auth = { Persistence: { LOCAL: 1, SESSION: 2 } };
  window.firebase = { initializeApp: function () { return {}; }, apps: [], firestore: fs, auth: auth, app: function () { return {}; } };

  // ---------- the sandbox's own bar: who you are, and the way out ----------
  function bar() {
    var b = document.createElement("div"); b.id = "demoBar";
    b.innerHTML = '<b>DEMO</b><span class="dl">Sample data. Nothing here is real, and nothing you do is saved.</span><span class="ds">Sample</span><span class="sp"></span>' +
      '<label><span class="dl">Viewing as </span><select id="demoAs" aria-label="Viewing as"><option value="public">Visitor</option><option value="coach">Coach</option><option value="ad">AD office</option></select></label>' +
      '<button type="button" id="demoTour">Tour</button><button type="button" id="demoLeave">Leave<span class="dl"> the demo</span></button>';
    var st = document.createElement("style"); st.textContent = "#demoBar{position:fixed;left:8px;right:8px;top:calc(8px + env(safe-area-inset-top));z-index:90;display:flex;gap:8px;align-items:center;padding:6px 6px 6px 8px;border-radius:999px;background:rgba(255,216,77,.9);-webkit-backdrop-filter:blur(16px) saturate(180%);backdrop-filter:blur(16px) saturate(180%);color:#000;font:650 13px -apple-system,BlinkMacSystemFont,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.18)}#demoBar b{font:800 12px system-ui;letter-spacing:.04em;background:#000;color:#ffd84d;padding:4px 9px;border-radius:999px}#demoBar .sp{flex:1}#demoBar span,#demoBar label{white-space:nowrap}#demoBar .ds{display:none}#demoBar select,#demoBar button{font:700 13px system-ui;min-height:32px;border-radius:999px;border:0;background:rgba(255,255,255,.85);color:#000;padding:0 12px}#demoBar select{padding-right:8px}@media (max-width:640px){#demoBar .dl{display:none}#demoBar .ds{display:inline}}@media (max-width:430px){#demoBar{gap:6px;padding:5px 5px 5px 6px}#demoBar .ds{display:none}#demoBar select,#demoBar button{padding:0 10px}#demoBar select{max-width:118px}}body{padding-top:56px}";
    document.head.appendChild(st); document.body.appendChild(b); document.body.classList.add("sb-demo");
    var sel = document.getElementById("demoAs"); sel.value = AS;
    sel.onchange = function () { var q = new URLSearchParams(location.search); q.set("as", sel.value); q.set("tour", "1"); location.search = q.toString(); };
    document.getElementById("demoTour").onclick = function () { if (window.SandovalHelp) SandovalHelp.tour(); };
    document.getElementById("demoLeave").onclick = function () { if (window.parent !== window) window.parent.postMessage({ sandovalDemo: "close" }, location.origin); else location.href = location.pathname; };
    if (DEVHOST) dataSwitch();
  }
  // dev only: Demo data / Worst case / Empty / One / 600 games. Plain chrome, not part of the design under test.
  function dataSwitch() {
    var L = [["demo", "Demo data"], ["worst", "Worst case"], ["empty", "Empty"], ["one", "One"], ["many", "600 games"]];
    var go = function (v) { var q = new URLSearchParams(location.search); if (v === "demo") q.delete("data"); else q.set("data", v); location.search = q.toString(); };
    var w = document.createElement("div"); w.id = "devData"; w.setAttribute("role", "group"); w.setAttribute("aria-label", "Test data (dev only)");
    L.forEach(function (o) { var b = document.createElement("button"); b.type = "button"; b.textContent = o[1]; b.setAttribute("aria-pressed", String(DATA === o[0])); b.onclick = function () { go(o[0]); }; w.appendChild(b); });
    // phones: one small menu instead of five buttons, so it never sits on top of the tour or the page
    var sel = document.createElement("select"); sel.setAttribute("aria-label", "Test data (dev only)");
    L.forEach(function (o) { var op = document.createElement("option"); op.value = o[0]; op.textContent = (innerWidth <= 430 ? "" : "Data: ") + o[1]; sel.appendChild(op); }); sel.value = DATA; sel.onchange = function () { go(sel.value); }; w.appendChild(sel);
    var st = document.createElement("style"); st.textContent = "#devData{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(16px + env(safe-area-inset-bottom));z-index:79;display:flex;padding:2px;border-radius:10px;background:#e5e5ea;font:600 12.5px -apple-system,system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25)}#devData button{border:0;background:transparent;color:#000;padding:6px 10px;border-radius:8px;font:inherit;white-space:nowrap}#devData button[aria-pressed=true]{background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.15)}#devData select{display:none}" +
      "@media (max-width:900px){#devData{left:12px;transform:none;bottom:calc(92px + env(safe-area-inset-bottom));padding:0;background:transparent;box-shadow:none}#devData button{display:none}#devData select{display:block;font:600 13px -apple-system,system-ui,sans-serif;color:#000;background:#e5e5ea;border:0;border-radius:999px;padding:7px 12px;box-shadow:0 4px 14px rgba(0,0,0,.3)}}" +
      "body:has(#tourTip) #devData,body:has(#scrim:not([hidden])) #devData,body.sh-drawer #devData,body:has(#helpPanel:not([hidden])) #devData{display:none}";
    document.head.appendChild(st);
    // dev only (Eden audit N1): the switch lives inside the demo bar, next to "Viewing as", so it never covers the page
    var bar = document.getElementById("demoBar"), tour = bar && [].filter.call(bar.querySelectorAll("button"), function (x) { return /tour/i.test(x.textContent); })[0];
    if (bar) { w.classList.add("docked"); bar.insertBefore(w, tour || null); } else document.body.appendChild(w);
    var st2 = document.createElement("style"); st2.textContent = "#devData.docked{position:static;transform:none;box-shadow:none;background:transparent;padding:0;display:flex!important}#devData.docked button{display:none}#devData.docked select{display:block;font:700 13px system-ui;min-height:32px;border-radius:999px;border:0;background:rgba(255,255,255,.85);color:#000;padding:0 10px;max-width:150px}@media (max-width:430px){#demoBar:has(#devData){gap:6px}#devData.docked select{max-width:92px;padding:0 6px}#demoBar:has(#devData) #demoTour{display:none}}@media (max-width:360px){#demoBar:has(#devData){gap:4px;padding-left:6px;padding-right:6px}#demoBar:has(#devData) select{max-width:80px;padding-left:6px!important;padding-right:2px!important;font-size:12.5px!important}#devData.docked select{max-width:64px}#demoBar:has(#devData) #demoLeave{padding:0 9px}#demoBar:has(#devData)>b{padding:3px 6px}}body:has(#tourTip) #devData.docked{display:flex!important}";
    document.head.appendChild(st2);
  }

  // moving to another page keeps you in the demo: links and the scheduler's page buttons carry ?demo=1&as=...
  function keepDemo(href) { try { var u = new URL(href, location.href); if (u.origin !== location.origin || !/\.html$|\/$/.test(u.pathname)) return href; ["demo", "as", "data"].forEach(function (k) { if (P.get(k) && !u.searchParams.get(k)) u.searchParams.set(k, P.get(k)); }); return u.pathname + u.search + u.hash; } catch (_) { return href; } }
  document.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("a[href]"); if (a && !a.target) { var h = keepDemo(a.getAttribute("href")); if (h !== a.getAttribute("href")) { e.preventDefault(); location.href = h; } } }, true);
  document.addEventListener("DOMContentLoaded", function () { [["hbBtn", "handbook.html"], ["cxBtn", "register.html"], ["cvBtn", "courtvision.html"], ["hpBtn", "hallpass.html"]].forEach(function (x) { var b = document.getElementById(x[0]); if (b) b.onclick = function () { location.href = keepDemo(x[1]); }; }); });
  window.__keepDemo = keepDemo;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bar); else bar();
})();
