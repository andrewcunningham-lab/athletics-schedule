/* School logos (Andrew, Dec 31): other schools' logos for the away-game cards, with the AD office's approval.
   Found logos go into logoCandidates as "Waiting" and show nowhere until an AD approves them. Approving copies the
   small picture into meta/schoolLogos, which is the only place the game page reads from. Rejecting or removing takes it
   back off. Logos are never stored in this code (the repo is public); they come in from a file the AD loads here. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var key = function (n) { return String(n || "").toLowerCase().replace(/[^a-z0-9]+/g, ""); };
  var cands = [], approved = {}, view = "wait";
  function fdb() { return window.Sched && Sched.st().fdb; }
  function canEdit() { return window.Sched && Sched.st().canEdit; }
  function draw() {
    var el = $("logoSheet"); if (!el) return;
    var n = { wait: 0, ok: 0, no: 0 }; cands.forEach(function (c) { n[c.status === "approved" ? "ok" : c.status === "rejected" ? "no" : "wait"]++; });
    var list = cands.filter(function (c) { return (c.status === "approved" ? "ok" : c.status === "rejected" ? "no" : "wait") === view; })
      .sort(function (a, b) { return String(a.school).localeCompare(b.school); });
    el.innerHTML = '<h3>School logos</h3><p class="sub">Logos found for the schools on our schedule. None of them show on a game until you approve it. Check that each one is the right school and their current logo.</p>' +
      '<div class="seg" role="group" aria-label="Logo list"><button data-lv="wait" aria-pressed="' + (view === "wait") + '">Waiting (' + n.wait + ')</button><button data-lv="ok" aria-pressed="' + (view === "ok") + '">Approved (' + n.ok + ')</button><button data-lv="no" aria-pressed="' + (view === "no") + '">Not used (' + n.no + ')</button></div>' +
      '<div class="lg-list">' + (list.length ? list.map(function (c) {
        return '<div class="lg-row"><span class="lg-pic">' + (c.image ? '<img alt="" src="' + esc(c.image) + '">' : '') + '</span><span class="lg-tx"><b>' + esc(c.school) + '</b>' +
          (c.source ? '<small>From ' + esc(String(c.source).replace(/^https?:\/\//, "").replace(/\/.*$/, "")) + '</small>' : '') + '</span><span class="lg-act">' +
          (c.status === "approved" ? '<button type="button" class="lg-b" data-lg="no" data-id="' + esc(c.id) + '">Stop using</button>' :
            '<button type="button" class="lg-b pri" data-lg="ok" data-id="' + esc(c.id) + '">Approve</button>' + (c.status === "rejected" ? "" : '<button type="button" class="lg-b" data-lg="no" data-id="' + esc(c.id) + '">Not this one</button>')) +
          '</span></div>'; }).join("") : '<p class="sub">' + (view === "wait" ? "Nothing waiting." : view === "ok" ? "No logos approved yet." : "None set aside.") + '</p>') + '</div>' +
      '<div class="row" style="margin-top:14px"><label class="btn" for="lg-file">Load found logos from a file</label><input type="file" id="lg-file" accept=".json,application/json" hidden></div>' +
      '<p class="sub">The file comes from Claude. Everything in it starts as Waiting. You can also add a logo by hand from any away game.</p><p class="err" id="lg-err"></p>' +
      '<div class="row"><button type="button" class="btn" id="lg-close">Close</button></div>';
  }
  function load() {
    var db = fdb(); if (!db) return;
    Promise.all([db.collection("logoCandidates").get(), db.collection("meta").doc("schoolLogos").get()]).then(function (r) {
      cands = r[0].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); approved = (r[1].exists && r[1].data()) || {}; draw();
    }).catch(function (e) { var er = $("lg-err"); if (er) er.textContent = e && e.code === "permission-denied" ? "The logo list needs the new database rules published first." : "Couldn't load the logos. Check the connection."; });
  }
  function decide(id, ok) {
    var db = fdb(), c = cands.find(function (x) { return x.id === id; }); if (!db || !c) return;
    var m = {}; (c.keys && c.keys.length ? c.keys : [key(c.school)]).forEach(function (k) { m[k] = ok ? c.image : firebase.firestore.FieldValue.delete(); });
    var b = db.batch();
    b.set(db.collection("logoCandidates").doc(id), { status: ok ? "approved" : "rejected", decidedBy: (Sched.st().me || {}).email || "", decidedAt: Date.now() }, { merge: true });
    b.set(db.collection("meta").doc("schoolLogos"), m, { merge: true });
    b.commit().then(function () { c.status = ok ? "approved" : "rejected"; draw(); window.dispatchEvent(new Event("sandoval-logos")); })
      .catch(function () { var er = $("lg-err"); if (er) er.textContent = "Couldn't save that. Check the connection."; });
  }
  function importFile(f) {
    var rd = new FileReader(); rd.onload = function () {
      var er = $("lg-err"), arr; try { arr = JSON.parse(rd.result); if (!Array.isArray(arr)) arr = arr.logos || []; } catch (_) { if (er) er.textContent = "That file isn't a logo list."; return; }
      var ok = arr.filter(function (x) { return x && x.school && /^data:image\/(png|webp|jpeg);base64,/.test(x.image || "") && x.image.length <= 60000; });
      if (!ok.length) { if (er) er.textContent = "No usable logos in that file."; return; }
      var db = fdb(), b = db.batch();
      ok.forEach(function (x) { var id = key(x.school); if (cands.some(function (c) { return c.id === id && c.status === "approved"; })) return;
        b.set(db.collection("logoCandidates").doc(id), { school: String(x.school).slice(0, 80), keys: (x.keys || [key(x.school)]).map(key).slice(0, 12), image: x.image, source: String(x.source || "").slice(0, 300), foundAt: Date.now(), status: "waiting" }); });
      b.commit().then(function () { view = "wait"; load(); }).catch(function (e) { if (er) er.textContent = e && e.code === "permission-denied" ? "The logo list needs the new database rules published first." : "Couldn't save the list."; });
    }; rd.readAsText(f);
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest("#logoBtn")) { if (!canEdit()) return; Sched.showSheet("logoSheet"); draw(); load(); return; }
    var sh = e.target.closest("#logoSheet"); if (!sh) return;
    var v = e.target.closest("[data-lv]"); if (v) { view = v.dataset.lv; draw(); return; }
    var d = e.target.closest("[data-lg]"); if (d) { decide(d.dataset.id, d.dataset.lg === "ok"); return; }
    if (e.target.closest("#lg-close")) Sched.closeSheet();
  });
  document.addEventListener("change", function (e) { if (e.target && e.target.id === "lg-file" && e.target.files[0]) importFile(e.target.files[0]); });
  var css = document.createElement("style");
  css.textContent = ".lg-list{display:flex;flex-direction:column;gap:2px;margin-top:12px}.lg-row{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:14px;background:var(--d2,#1c1c1e)}" +
    ".lg-pic{width:52px;height:52px;flex:none;border-radius:50%;background:radial-gradient(circle at 35% 30%,#3a3a3d,#111113 70%);display:grid;place-items:center}.lg-pic img{width:78%;height:78%;object-fit:contain}" +
    ".lg-tx{flex:1;min-width:0}.lg-tx b{display:block;font-weight:600}.lg-tx small{color:var(--sub);overflow-wrap:anywhere}.lg-act{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}" +
    ".lg-b{border:0;border-radius:999px;padding:7px 12px;font:600 13.5px var(--ui,system-ui);background:rgba(255,255,255,.10);color:inherit;cursor:pointer}.lg-b.pri{background:#c8102e;color:#fff}";
  document.head.appendChild(css);
})();
