/* Motion pass (Eden's "where motion should go" checklist, Dec 31). One small engine instead of edits all over the app:
   the screens keep drawing themselves the way they do, and this file notices what changed and animates only that.
   Rules (from the checklist): transform and opacity only; nothing on things used dozens of times an hour unless it's a
   state change; every effect is skipped under Reduce Motion (the change just happens).
   - Segmented controls get a sliding thumb (V2, I1, K2, C-tabs), remembered across re-draws so it still slides.
   - A changed status, count or name fades up into place (G2-G4, T1-T2, R1, C1-C2, FN1, H2).
   - New rows rise in; rows that stay glide to their new place when others leave (SC2, I2, R2, H1, B1, T3).
   - Day taps, month changes, list/calendar switches crossfade or slide (V3-V5).
   - Sheets: the first 6 groups rise in once per open (K1, U1). Revealed form fields and sidebar groups open with height (F2, L1, V7).
   - Buttons that save or send show a spinner inside the same width while they work (U2, K3); errors shake the field (U3, F3).
   Works on index.html and on the separate pages that load it. */
(function () {
  "use strict";
  var RM = matchMedia("(prefers-reduced-motion: reduce)");
  var still = function () { return RM.matches || !document.documentElement.animate; };
  var EMPH = "cubic-bezier(0.2,0.9,0.1,1)", OUT = "cubic-bezier(0.23,1,0.32,1)", EXIT = "cubic-bezier(0.4,0,1,1)";
  var anim = function (el, kf, o) { if (still() || !el || !el.animate) return null; try { return el.animate(kf, Object.assign({ duration: 200, easing: OUT, fill: "none" }, o || {})); } catch (_) { return null; } };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var txt = function (el) { return (el && el.textContent || "").replace(/\s+/g, " ").trim(); };
  var visible = function (el) { return !!(el && el.getClientRects().length); };

  /* ---------- 1. segmented thumbs ---------- */
  var SEG = ".seg:not(#shHA), .fmSeg, .ix-tabs, .sh-pubsw, .tabs[role=tablist], #demoBar .dseg, .cx-tabs";
  var thumbAt = {}; // group key -> last {x,w}
  function segKey(g) { return g.id || g.getAttribute("aria-label") || (g.parentNode && g.parentNode.id ? g.parentNode.id + ">" + [].indexOf.call(g.parentNode.children, g) : "") || g.className; }
  function onBtn(g) { return $$(":scope > button", g).filter(function (b) { return b.getAttribute("aria-pressed") === "true" || b.getAttribute("aria-selected") === "true" || b.classList.contains("on"); })[0]; }
  function paintThumb(g, slide) {
    var btns = $$(":scope > button", g); if (btns.length < 2 || !visible(g)) return;
    var b = onBtn(g), t = g.querySelector(":scope > .mo-thumb");
    if (!b) { if (t) t.style.opacity = "0"; return; }
    if (!t) { t = document.createElement("span"); t.className = "mo-thumb"; t.setAttribute("aria-hidden", "true"); g.insertBefore(t, g.firstChild); }
    g.classList.add("mo-seg");
    var x = b.offsetLeft, w = b.offsetWidth, y = b.offsetTop, h = b.offsetHeight, k = segKey(g), prev = thumbAt[k];
    t.style.opacity = "1"; t.style.width = w + "px"; t.style.height = h + "px"; t.style.top = y + "px"; t.style.transform = "translateX(" + x + "px)";
    if (slide && prev && (prev.x !== x || prev.w !== w)) anim(t, [{ transform: "translateX(" + prev.x + "px)", width: prev.w + "px" }, { transform: "translateX(" + x + "px)", width: w + "px" }], { duration: 240, easing: EMPH });
    thumbAt[k] = { x: x, w: w };
  }
  function allThumbs(slide) { $$(SEG).forEach(function (g) { paintThumb(g, slide); }); }

  /* ---------- 2. changed values fade up; numbers roll ---------- */
  // selector -> key for each watched element. Key = the nearest id-like ancestor + the element's label.
  var WATCH = [
    "#shDrawer .dcard .dt .pill, #shDrawer .dcard .dt span:last-child", "#shDrawer .wcell b", "#shDrawer .drow > :last-child",
    ".tg[data-gid] .pill, .tg[data-gid] .st, .tg[data-gid] .sh-muted", ".sh-next .pill",
    ".spstat .v", ".ix-tabs button span", ".nv-count", ".tile .q", ".tile .left", ".tot b", ".box", ".chip",
    "#shWx .wx-now b, #shWx .wx-temp, #shWx .wbgt b", ".dt .pill", ".slot .who",
    ".chg b", ".chg span", "#undoBtn", "#delBtn", "#pDel", "#eDel", "#logoSheet .seg button", ".foot > span", "h3 .n, h2 .n"
  ].join(",");
  var seen = new WeakMap(), lastByKey = {};
  function keyOf(el) {
    var a = el.closest("[data-gid],[data-id],[data-iid],[data-add],[id]"), lab = "";
    var row = el.closest(".wcell,.drow,.dcard,.slot,.spstat,.tile,button,tr,li");
    if (row) { var l = row.querySelector("small,.k,b,.dt b"); lab = l && l !== el ? txt(l).slice(0, 40) : ""; }
    var sel = el.className && typeof el.className === "string" ? el.className.split(" ")[0] : el.tagName;
    return (a ? (a.dataset.gid || a.dataset.id || a.dataset.iid || a.dataset.add || a.id) : "") + "|" + lab + "|" + sel;
  }
  var NUM = /^[▲▼●$]?\s*[-+]?\$?[\d,.:]+\s*(%|°F?|min|left|open)?$/;
  function checkValues(root) {
    var n = {};
    $$(WATCH, root).forEach(function (el) {
      var k = keyOf(el), v = txt(el); if (!k) return; n[k] = (n[k] || 0) + 1; k += "#" + n[k];
      var old = lastByKey[k]; lastByKey[k] = v;
      if (old === undefined || old === v || seen.get(el) === v || !visible(el)) { seen.set(el, v); return; }
      seen.set(el, v);
      if (el.matches(".chg b")) anim(el.parentNode, [{ transform: "scale(.96)" }, { transform: "none" }], { duration: 160, easing: EMPH });
      if (NUM.test(v) && NUM.test(old)) anim(el, [{ transform: "translateY(55%)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 200, easing: EMPH });
      else anim(el, [{ transform: "translateY(4px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 220 });
      var row = el.closest(".slot.mine,.wcell,.tile");
      if (row && /mine/.test(row.className)) flash(row);
    });
  }
  function flash(el) { anim(el, [{ boxShadow: "inset 0 0 0 999px rgba(200,16,46,.22)" }, { boxShadow: "inset 0 0 0 999px rgba(200,16,46,0)" }], { duration: 900, easing: "ease-out" }); }

  /* ---------- 3. keyed lists: new rows rise in, the rest glide (FLIP) ---------- */
  var LISTS = [
    { box: "#grid", item: ".ev[data-id],.ev[data-gid]", key: function (e) { return e.dataset.id || e.dataset.gid; }, pop: true, noGlide: true },
    { box: ".ix-list,#shPanel-inbox,.ix-listcol", item: ".ix-row[data-iid]", key: function (e) { return e.dataset.iid; } },
    { box: "#txBody,.tx-inbox,.txthreads", item: "[data-tid],[data-aid],.txthread", key: function (e) { return e.dataset.tid || e.dataset.aid || txt(e).slice(0, 40); }, ping: true },
    { box: ".bcol,.bcols,#boardsBody", item: "[data-card],[data-cid]", key: function (e) { return e.dataset.card || e.dataset.cid; } },
    { box: "#app table tbody", item: "tr", key: function (e) { var s = e.querySelector(".small"); return s && /#\S+/.test(txt(s)) ? txt(s).match(/#\S+/)[0] : ""; } },
    { box: ".sh-today,#shToday", item: ".tg[data-gid]", key: function (e) { return e.dataset.gid; } },
    { box: "#logoSheet .lg-list", item: ".lg-row", key: function (e) { return txt(e.querySelector("b")); } },
    { box: "#helpBody", item: ".bot", key: function (e) { return "b" + [].indexOf.call(e.parentNode.children, e); } },
    { box: ".sh-nav .rg-b,.sh-nav", item: "button[id]", key: function (e) { return visible(e) ? e.id : ""; }, fadeOnly: true, noGlide: true }
  ];
  var listIds = new WeakMap(), pos = {}, quietUntil = 0;
  // rows inside a fixed panel (sidebar, sheets, Ask, the game page) keep screen positions; page rows keep page positions.
  // Mixing these made the sidebar's Inbox row jump around while the page scrolled (Andrew's video, Jan 1).
  var FIXED = ".sh-nav,.sheet,.sh-drawer-col,#helpPanel,#tourTip";
  function offs(e) { return e.closest(FIXED) ? { x: 0, y: 0 } : { x: scrollX, y: scrollY }; }
  function snapPositions() { pos = {}; LISTS.forEach(function (L) { $$(L.box).forEach(function (b) { if (!visible(b)) return; $$(L.item, b).forEach(function (e) { var k = L.key(e), r = e.getBoundingClientRect(); if (k && r.width) { var o = offs(e); pos[L.box + k] = { left: r.left + o.x, top: r.top + o.y }; } }); }); }); }
  function checkLists() {
    var now = Date.now();
    LISTS.forEach(function (L) {
      $$(L.box).forEach(function (b) {
        var items = $$(L.item, b), ids = items.map(L.key), before = listIds.get(b);
        listIds.set(b, ids);
        var wasVis = b.__moVis; b.__moVis = visible(b);
        if (!before || !before.length || now < quietUntil || !b.__moVis || !wasVis) return;
        var n = 0;
        items.forEach(function (e, i) { var k = ids[i]; if (!k) return; var p = pos[L.box + k];
          if (before.indexOf(k) < 0) { if (L.fadeOnly) { anim(e, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 }); return; } if (n++ < 12) { anim(e, L.pop ? [{ transform: "scale(.6)", opacity: 0 }, { transform: "none", opacity: 1 }] : [{ transform: "translateY(8px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260, easing: EMPH, delay: Math.min(n, 12) * 20 }); if (L.ping) ping(e); } }
          else if (p && !L.noGlide) { var r = e.getBoundingClientRect(), o = offs(e), dx = p.left - (r.left + o.x), dy = p.top - (r.top + o.y); if ((Math.abs(dx) > 1 || Math.abs(dy) > 1) && Math.abs(dy) < 600) anim(e, [{ transform: "translate(" + dx + "px," + dy + "px)" }, { transform: "none" }], { duration: 260, easing: EMPH }); } });
      });
    });
    snapPositions();
  }
  function ping(e) { anim(e, [{ boxShadow: "0 0 0 0 rgba(200,16,46,.55)" }, { boxShadow: "0 0 0 10px rgba(200,16,46,0)" }], { duration: 900, easing: "ease-out" }); }

  /* ---------- 4. user-started swaps: day tap, month change, view switch ---------- */
  var pend = null; // {el, kind, dir, t}
  function expect(el, kind, dir) { if (el) pend = { el: el, kind: kind, dir: dir || 0, t: Date.now() }; }
  var MONTHS = ["january","february","march","april","may","june","july","august","september","october","november","december"];
  function monthIndex() { var m = document.getElementById("mtitle"), p = txt(m).toLowerCase().split(" "), i = MONTHS.indexOf(p[0]), y = parseInt(p[1], 10); return i >= 0 && y ? y * 12 + i : null; }
  document.addEventListener("click", function (e) {
    snapPositions();
    var t = e.target;
    if (t.closest("#grid .day") && !t.closest(".ev")) { expect(document.getElementById("dayList"), "fade"); var d = t.closest(".day"); setTimeout(function () { var s = document.querySelector("#grid .day.sel,#grid .day[aria-selected=true]") || d; anim(s, [{ transform: "scale(.8)" }, { transform: "scale(1.06)", offset: .6 }, { transform: "none" }], { duration: 300, easing: "ease-out" }); }, 0); }
    var nav = t.closest("#prev,#next,#prevY,#nextY,#todayBtn");
    if (nav) { var m0 = monthIndex(), ghost = still() ? null : ghostOf(); setTimeout(function () { var m1 = monthIndex(); if (m0 != null && m1 != null && m1 !== m0) { quietUntil = Date.now() + 400; slideGrid(m1 > m0 ? 1 : -1, ghost); } else if (ghost) ghost.remove(); }, 0); }
    if (t.closest("#v-cal,#v-list,#m-games,#m-prac,.sh-pubsw [data-m]")) { quietUntil = Date.now() + 400; var v = document.getElementById("calView"), l = document.getElementById("listView"); setTimeout(function () { [v, l].forEach(function (x) { if (x && !x.hidden) anim(x, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 200 }); }); }, 0); }
    if (t.closest(".ix-tabs button,[data-itab],[data-p],.nv,[data-tool],#shClose")) quietUntil = Date.now() + 500;
    busy(e);
  }, true);
  // V5: a copy of the month you're leaving slides out one way while the new month slides in from the other, both clipped to the calendar
  function ghostOf() { var g = document.getElementById("grid"), w = g && g.parentNode; if (!g || !visible(g)) return null; if (getComputedStyle(w).position === "static") w.style.position = "relative"; var c = g.cloneNode(true); c.removeAttribute("id"); [].forEach.call(c.querySelectorAll("[id]"), function (x) { x.removeAttribute("id"); });
    c.classList.add("mo-ghost"); c.setAttribute("aria-hidden", "true"); c.style.cssText = "position:absolute;left:" + g.offsetLeft + "px;top:" + g.offsetTop + "px;width:" + g.offsetWidth + "px;margin:0;pointer-events:none;z-index:2"; return c; }
  function slideGrid(dir, ghost) {
    var g = document.getElementById("grid"), box = g && g.parentNode; if (!g) return; var w = Math.min(g.offsetWidth, 700) * 0.22;
    if (box) box.style.overflow = "hidden";
    var done = function () { if (box) box.style.overflow = ""; };
    if (ghost && box) { box.appendChild(ghost); var a = anim(ghost, [{ transform: "none", opacity: 1 }, { transform: "translateX(" + (-dir * w) + "px)", opacity: 0 }], { duration: 200, easing: EXIT, fill: "forwards" }); if (a) a.onfinish = a.oncancel = function () { ghost.remove(); }; else ghost.remove(); }
    var b = anim(g, [{ transform: "translateX(" + (dir * w) + "px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 300, easing: EMPH, delay: ghost ? 70 : 0, fill: "backwards" }); if (b) b.onfinish = b.oncancel = done; else done(); }
  function runPending(m) {
    if (!pend || Date.now() - pend.t > 1200) { pend = null; return; }
    if (m.target === pend.el || pend.el.contains(m.target)) { var el = pend.el; pend = null; anim(el, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: EMPH }); }
  }

  /* ---------- 5. sheets: first groups rise once per open; revealed fields and folds open with height ---------- */
  function sheetOpened(s) {
    var kids = $$(":scope > *", s).filter(function (k) { return visible(k) && !/^(H3|H2)$/.test(k.tagName) && !k.classList.contains("sh-sbar"); }).slice(0, 6);
    kids.forEach(function (k, i) { anim(k, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: EMPH, delay: 40 + i * 40 }); });
  }
  function expand(el) {
    if (!visible(el) || el.closest(".mo-noexp")) return; var h = el.offsetHeight; if (!h || h > 500) return;
    var a = anim(el, [{ height: "0px", opacity: 0 }, { height: h + "px", opacity: 1 }], { duration: 260, easing: EMPH }); if (a) { el.style.overflow = "hidden"; a.onfinish = a.oncancel = function () { el.style.overflow = ""; }; }
  }
  function reveal(el) { // a field that appears grows in (F2, F4); a bigger panel (a tab's content) crossfades (K2)
    if (!visible(el)) return;
    if (el.offsetHeight <= 160 && el.querySelector("input,select,textarea")) expand(el);
    else anim(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
  }
  document.addEventListener("click", function (e) { // sidebar groups (L1): open grows, close shrinks
    var f = e.target.closest("[data-fold]"); if (!f || still()) return;
    var key = f.dataset.fold, g = f.parentNode, b = g.querySelector(".rg-b"), wasShut = g.classList.contains("shut"); if (!b) return;
    var now = function () { var f2 = [].filter.call(document.querySelectorAll("[data-fold]"), function (x) { return x.dataset.fold === key; })[0]; g = f2 ? f2.parentNode : g; b = g.querySelector(".rg-b") || b; };
    if (!wasShut) { var h = b.offsetHeight; setTimeout(function () { now(); if (!g.classList.contains("shut")) return; b.style.display = "block"; b.style.overflow = "hidden"; var a = anim(b, [{ height: h + "px", opacity: 1 }, { height: "0px", opacity: 0 }], { duration: 200, easing: EXIT }); var done = function () { b.style.display = b.style.overflow = ""; }; if (a) a.onfinish = a.oncancel = done; else done(); }, 0); }
    else setTimeout(function () { now(); expand(b); }, 0);
  });
  document.addEventListener("toggle", function (e) { var d = e.target; if (d.tagName === "DETAILS" && d.open) { var c = $$(":scope > :not(summary)", d); c.forEach(function (x) { anim(x, [{ opacity: 0, transform: "translateY(-4px)" }, { opacity: 1, transform: "none" }], { duration: 220 }); }); } }, true);

  /* ---------- 6. work in progress and errors ---------- */
  var BUSY = /^(save|send|start|create|apply|remove unchecked|submit|sign up|confirm|post|upload|import|approve|done|close the stand|open the stand)/i;
  var stops = []; // J1: a form error ends every spinner at once, so Save never looks like it is still saving
  function busy(e) {
    var b = e.target.closest(".slot.open, .sheet .btn.primary, .sheet button.primary, .sheet .pri, .big.go, .mbtn.pri"); if (!b || b.disabled || still()) return;
    var label = txt(b); if (!b.classList.contains("slot") && !BUSY.test(label)) return;
    var host = b.classList.contains("slot") ? b.querySelector(".go") || b : b;
    host.style.minWidth = host.offsetWidth + "px"; host.classList.add("mo-busy");
    var stop = function () { host.classList.remove("mo-busy"); host.style.minWidth = ""; ob.disconnect(); clearTimeout(tm); var i = stops.indexOf(stop); if (i >= 0) stops.splice(i, 1); }; stops.push(stop);
    var ob = new MutationObserver(function () { if (!document.contains(host) || txt(b) !== label) stop(); });
    ob.observe(b.parentNode || b, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["disabled", "class"] });
    var tm = setTimeout(stop, 2500);
    setTimeout(function () { var f = b.closest("form,.sheet,.modal,dialog,.fm") || document; if ($$("[id$=err],[id$=Err],.err,.error,.fm-err", f).some(function (x) { return visible(x) && txt(x); })) stop(); }, 150);
  }
  function checkErrors(root) {
    $$("[id$=Err],[id$=-err],.err,.error,.fm-err,.ix-err", root).forEach(function (el) {
      var v = txt(el); if (seen.get(el) === v) return; seen.set(el, v); if (!v || !visible(el)) return;
      var f = el.closest(".row,.field,form,.sheet") || el.parentNode, inp = document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) ? document.activeElement : f && f.querySelector("input:invalid,input");
      anim(inp || el, [{ transform: "translateX(0)" }, { transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "translateX(0)" }], { duration: 260, easing: "linear" });
      anim(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
      stops.slice().forEach(function (f) { f(); });
    });
  }

  /* ---------- the one observer ---------- */
  var queued = false, drawerWasOpen = false;
  var mo = new MutationObserver(function (list) {
    list.forEach(function (m) {
      if (m.type === "attributes" && m.attributeName === "hidden" && m.target.nodeType === 1) {
        var el = m.target;
        if (!el.hidden && el.classList.contains("sheet")) setTimeout(function () { sheetOpened(el); }, 0);
        else if (!el.hidden && !el.classList.contains("sheet") && (el.closest(".sheet,#shFac,form,.fm,.modal,dialog") || el.querySelector("input,select,textarea"))) setTimeout(function () { reveal(el); }, 0);
      }
      if (m.type === "attributes" && m.attributeName === "class" && m.target === document.body) { // G6: the court settles once per open
        var open = document.body.classList.contains("sh-drawer"); if (open && !drawerWasOpen) setTimeout(function () { var v = document.querySelector("#shDrawer .va-stage"); anim(v, [{ transform: "rotateX(55deg)" }, { transform: "rotateX(38deg)" }], { duration: 320, easing: EMPH }); }, 30);
        if (!open && drawerWasOpen) drawerClosed();
        drawerWasOpen = open; }
      if (m.addedNodes && m.addedNodes.length) [].forEach.call(m.addedNodes, buzz);
      if (pend) runPending(m);
    });
    if (queued) return; queued = true;
    requestAnimationFrame(function () { queued = false; allThumbs(true); checkValues(document); checkLists(); checkErrors(document); checkEmpty(document); checkTour(); });
  });
  function start() {
    mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["aria-pressed", "aria-selected", "class", "hidden"] });
    allThumbs(false); checkValues(document); checkLists(); checkErrors(document);
    addEventListener("resize", function () { allThumbs(false); });
    firstVisit(); compactBar(); minuteTick(); setInterval(minuteTick, 60000); separatePage();
    var sk = document.getElementById("skipLink"); if (sk) sk.addEventListener("click", function (e) { var nv = document.querySelector('#shNav [data-p="schedule"]'); if (nv && document.body.classList.contains("sh-staff")) nv.click(); e.preventDefault();
      setTimeout(function () { var f = document.querySelector("#grid .ev, #grid .day, #calView button"); if (f) f.focus(); }, 60); });
  }
  /* V1: the one thing the school wants visitors to do gets one gentle pulse, once per visit */
  function firstVisit() {
    try { if (sessionStorage.getItem("moPulse")) return; } catch (_) {}
    setTimeout(function () { var c = document.getElementById("shCta"); if (!c || c.hidden || !visible(c) || !document.body.classList.contains("sh-public")) return;
      try { sessionStorage.setItem("moPulse", "1"); } catch (_) {}
      anim(c, [{ transform: "scale(1)" }, { transform: "scale(1.02)" }, { transform: "scale(1)" }], { duration: 640, easing: EMPH }); }, 1200);
  }
  /* ---------- audit #3 E1: an empty state fades up the first time it's drawn in a visit (never on a redraw) ---------- */
  var EMPTY = /^(no (games|boards|sessions|equipment|officials|athletes|incidents|changes|replies|logos|coaches|duplicates|items|practices|events)\b.*|nothing (waiting|here|yet)\b.*|nobody is out\.?)$/i, emptySeen = {};
  function checkEmpty(root) {
    $$("p,.sh-muted,.muted,.empty,.lg-empty,div.note", root).forEach(function (el) {
      if (el.children.length > 1 || el.closest("#ixList,.ix-list")) return; var v = txt(el); if (!v || v.length > 80 || !EMPTY.test(v)) return;
      var host = el.closest(".sheet,[id]"), k = (host ? host.id : "") + "|" + v; if (emptySeen[k] || !visible(el)) return; emptySeen[k] = 1;
      anim(el, [{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 200, easing: EMPH });
      var nb = el.nextElementSibling; if (nb && /BUTTON/.test(nb.tagName)) anim(nb, [{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 200, easing: EMPH, delay: 40, fill: "backwards" });
    });
  }
  /* ---------- audit #3 SG3: tour steps slide the way you're going; a thin line shows how far along you are ---------- */
  var tourAt = null;
  function checkTour() {
    var tip = document.getElementById("tourTip"); if (!tip || !visible(tip)) { tourAt = null; return; }
    var sp = tip.querySelector(".tr span"), m = sp && txt(sp).match(/(\d+) of (\d+)/); if (!m) return;
    var i = +m[1], n = +m[2], key = i + "/" + n; if (tip.__mo === key) return; tip.__mo = key;
    var prev = tourAt; tourAt = i;
    var line = sp.querySelector(".mo-prog"); if (!line) { line = document.createElement("i"); line.className = "mo-prog"; line.setAttribute("aria-hidden", "true"); sp.appendChild(line); }
    line.style.transform = "scaleX(" + (i / n) + ")";
    if (prev == null || prev === i) return; var dir = i > prev ? 1 : -1;
    anim(line, [{ transform: "scaleX(" + (prev / n) + ")" }, { transform: "scaleX(" + (i / n) + ")" }], { duration: 200, easing: EMPH });
    [tip.querySelector("b")].concat([].slice.call(tip.childNodes).filter(function (x) { return x.nodeType === 3; }).length ? [] : []).forEach(function (el) { if (el) anim(el, [{ opacity: 0, transform: "translateX(" + (16 * dir) + "px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: EMPH }); });
    anim(tip, [{ opacity: .4 }, { opacity: 1 }], { duration: 200 });
  }
  /* ---------- audit #2 S1: on phones, a compact title bar fades in as the big title scrolls away ---------- */
  function compactBar() {
    if (!document.getElementById("shNav")) return;
    var bar = document.createElement("div"); bar.id = "moBar"; bar.setAttribute("aria-hidden", "true"); document.body.appendChild(bar);
    var ticking = false, lastT = null;
    var big = function () { if (innerWidth > 900 || document.body.classList.contains("sh-drawer") || document.querySelector(".sheet:not([hidden])")) return null;
      return $$(".sh-panel:not([hidden]) .sh-h, #shToday .sh-h, .sh-panel:not([hidden]) h2").filter(visible)[0] || null; };
    var run = function () { ticking = false; var h = big(); if (!h) { bar.style.opacity = "0"; if (lastT) { lastT.style.transform = lastT.style.opacity = ""; lastT = null; } return; }
      if (lastT && lastT !== h) { lastT.style.transform = lastT.style.opacity = ""; } lastT = h;
      var top = h.getBoundingClientRect().top + scrollY, p = Math.max(0, Math.min(1, (scrollY - top + 60) / 48));
      var tt = (h.firstChild && h.firstChild.nodeType === 3 ? h.firstChild.textContent : txt(h)).trim(); if (bar.textContent !== tt) bar.textContent = tt;
      bar.style.opacity = String(p);
      if (!still()) { h.style.transformOrigin = "left bottom"; h.style.transform = p ? "scale(" + (1 - .3 * p) + ")" : ""; h.style.opacity = p ? String(1 - p) : ""; } };
    addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(run); } }, { passive: true });
    document.addEventListener("click", function (e) { // audit #2 T-b: tapping the tab you're on scrolls back to the top
      var nv = e.target.closest("#shNav [data-p]"); if (!nv) return; if (nv.getAttribute("aria-current") === "page" || nv.classList.contains("on") || nv.getAttribute("aria-pressed") === "true") { if (scrollY > 0) scrollTo({ top: 0, behavior: still() ? "auto" : "smooth" }); }
      setTimeout(run, 50); }, true);
  }
  /* ---------- once a minute: the bus creeps toward the other school (S3) and the last-hour countdown fills (S4) ---------- */
  function minuteTick() {
    var now = Date.now();
    $$(".trip-road .bm[data-dep]").forEach(function (b) { var dep = +b.dataset.dep; b.style.setProperty("--f", Math.max(0, Math.min(1, 1 - (dep - now) / 3600000)).toFixed(3)); });
    $$(".cd[data-at]").forEach(function (c) { var at = +c.dataset.at, left = at - now; c.style.setProperty("--cdf", left > 0 && left <= 3600000 ? (1 - left / 3600000).toFixed(3) : left <= 0 ? "1" : "0"); });
  }
  /* ---------- audit #2 G-a, G-b: closing a game puts you back where you were, with focus on its row ---------- */
  var backTo = null;
  document.addEventListener("click", function (e) { var r = e.target.closest("[data-id],[data-gid]"); if (r && (r.closest("#grid,#dayList,#shToday,.sh-list,#listView"))) backTo = { y: scrollY, id: r.dataset.id || r.dataset.gid }; }, true);
  function drawerClosed() { if (!backTo) return; var b = backTo; backTo = null;
    if (innerWidth <= 900 && Math.abs(scrollY - b.y) > 4) scrollTo(0, b.y);
    setTimeout(function () { var r = $$('[data-id="' + b.id + '"],[data-gid="' + b.id + '"]').filter(visible)[0]; if (r) { try { r.focus({ preventScroll: true }); } catch (_) {} } }, 60); }
  /* ---------- audit #2 P-c: a 10 ms tap on Android when a sign-up or save lands (iPhone ignores it) ---------- */
  function buzz(n) { if (n.nodeType !== 1) return; if ((n.id === "shYay" || (n.classList && n.classList.contains("toast") && !/error|fail|couldn/i.test(txt(n))))) { try { navigator.vibrate && navigator.vibrate(10); } catch (_) {} } }
  /* ---------- separate pages: screen changes you asked for crossfade (HP1, P-a); a not-found card fades in (SP1); a sale clears gently (CX1) ---------- */
  var STEP = /^(\+ ?new session|cancel|back|start|set up|save the building|done|open the stand|create|add room|\+ ?add)/i;
  function separatePage() {
    if (document.getElementById("grid")) return;
    var app = document.getElementById("app") || document.getElementById("out"); if (!app) return;
    var first = true; new MutationObserver(function () { if (!first) return; if (!txt(app)) return; first = false; anim(app, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 }); }).observe(app, { childList: true, subtree: true });
    document.addEventListener("click", function (e) {
      var b = e.target.closest("button,[data-a]"); if (!b || b.closest(".tile,.pad,.bills")) return;
      if (b.dataset.a === "paydone") { var lines = document.querySelector(".order .lines"); if (lines && !still()) { var g = lines.cloneNode(true), r = lines.getBoundingClientRect(); g.style.cssText = "position:fixed;left:" + r.left + "px;top:" + r.top + "px;width:" + r.width + "px;margin:0;pointer-events:none;z-index:50"; document.body.appendChild(g); var a = anim(g, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.96)" }], { duration: 200, easing: EXIT, fill: "forwards" }); if (a) a.onfinish = a.oncancel = function () { g.remove(); }; else g.remove(); } return; }
      if (STEP.test(txt(b))) expect(app, "fade");
    }, true);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.SandovalMotion = { thumbs: allThumbs, flash: flash, ping: ping };
})();
