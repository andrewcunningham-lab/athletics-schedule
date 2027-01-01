/* Swipe to close (gestures skill, Dec 31).
   Forms (sheets) come in from the right, so a swipe to the right closes them. On a phone the game page fills the screen,
   and the same swipe closes it, like going back in an iPhone app.
   While the finger is down the panel follows it exactly (no easing). On release it finishes with the iPhone sheet curve:
   it closes if it went 40% of the way or was flicked right, otherwise it snaps back fast. A flick back to the left cancels.
   Scrolling up and down, the weather strip, the calendar and every field keep working as before. */
(function () {
  var RM = matchMedia("(prefers-reduced-motion: reduce)");
  var IGNORE = "input,select,textarea,[contenteditable],.wx-hours,.wx-days,.gridwrap,.sh-pubsw,.seg,[data-no-swipe]";
  var CURVE = "cubic-bezier(0.32,0.72,0,1)";

  function target(el) {
    var s = el.closest(".sheet");
    if (s && !s.hidden) return { el: s, close: function () { var sc = document.getElementById("scrim"); if (sc) sc.click(); }, scrim: document.getElementById("scrim") };
    var d = el.closest(".sh-drawer-col");
    if (d && matchMedia("(max-width:1199px)").matches && d.children.length) return { el: d, close: function () { var b = document.getElementById("shClose"); if (b) b.click(); }, scrim: null };
    return null;
  }

  var g = null; // the gesture in progress
  document.addEventListener("pointerdown", function (e) {
    if (e.pointerType === "mouse" || !e.isPrimary) return;
    if (e.target.closest(IGNORE)) return;
    var t = target(e.target); if (!t) return;
    // start from where the panel is on screen right now, so catching it mid-close doesn't jump
    var m = new DOMMatrixReadOnly(getComputedStyle(t.el).transform);
    g = { t: t, x0: e.clientX, y0: e.clientY, base: m.m41 || 0, on: false, id: e.pointerId, lt: performance.now(), lx: e.clientX, v: 0, w: t.el.getBoundingClientRect().width };
  }, { passive: true });

  document.addEventListener("pointermove", function (e) {
    if (!g || e.pointerId !== g.id) return;
    var dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (!g.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { g = null; return; } // it's a scroll
      if (Math.abs(dx) < 10) return;
      g.on = true; g.t.el.style.transition = "none"; if (g.t.scrim) g.t.scrim.style.transition = "none";
      try { g.t.el.setPointerCapture(e.pointerId); } catch (_) {}
    }
    var now = performance.now(), dt = Math.max(now - g.lt, 8);
    if (e.clientX !== g.lx) { g.v = (e.clientX - g.lx) / dt * 1000; g.lt = now; g.lx = e.clientX; }
    var x = g.base + dx; if (x < 0) x = x * 0.2; // rubber band: past the edge it gives a little, then resists
    g.x = x; g.t.el.style.transform = "translate3d(" + x + "px,0,0)";
    if (g.t.scrim) g.t.scrim.style.opacity = String(Math.max(0, 1 - Math.max(0, x) / g.w));
  }, { passive: true });

  function end(e) {
    if (!g || e.pointerId !== g.id) return;
    var s = g; g = null; if (!s.on) return;
    window.__swiped = true; setTimeout(function () { window.__swiped = false; }, 60);
    var el = s.t.el, x = s.x || 0;
    var cancelled = e.type === "pointercancel";
    var v = performance.now() - s.lt > 50 ? 0 : s.v; // a finger that stopped before lifting isn't flicking
    var close = !cancelled && v > -200 && (x > s.w * 0.4 || v > 500);
    var ms = RM.matches ? 160 : close ? Math.max(180, Math.min(420, (s.w - x) / Math.max(v, 1) * 1000)) : 260;
    el.style.transition = RM.matches ? "opacity var(--t-fast,160ms) ease" : "transform " + ms + "ms " + CURVE; if (RM.matches && !close) el.style.transform = "";
    if (s.t.scrim) s.t.scrim.style.transition = "opacity " + ms + "ms ease";
    if (close) {
      // leave the screen, not the box
      if (RM.matches) el.style.opacity = "0"; else el.style.transform = "translate3d(" + (innerWidth + 40) + "px,0,0)";
      if (s.t.scrim) s.t.scrim.style.opacity = "0";
      setTimeout(function () { el.style.transition = "none"; if (s.t.scrim) s.t.scrim.style.transition = "none"; s.t.close(); void el.offsetWidth; el.style.transition = el.style.transform = el.style.opacity = ""; if (s.t.scrim) s.t.scrim.style.transition = s.t.scrim.style.opacity = ""; }, ms);
    } else {
      el.style.transform = "translate3d(0,0,0)"; if (s.t.scrim) s.t.scrim.style.opacity = "";
      setTimeout(function () { el.style.transition = el.style.transform = ""; if (s.t.scrim) s.t.scrim.style.transition = ""; }, ms);
    }
  }
  // ---------- Pull down to close the phone game page (Eden audit #2 S5) ----------
  // Only when the page is scrolled to its top and the finger moves down. It follows the finger, shrinks a touch, and
  // past 120 px (or a quick flick) it closes with the usual shrink back to the row. Reduce Motion: Close only.
  var pd = null;
  document.addEventListener("touchstart", function (e) {
    if (RM.matches || e.touches.length !== 1) return;
    var d = e.target.closest(".sh-drawer-col"); if (!d || !matchMedia("(max-width:900px)").matches || d.scrollTop > 0 || e.target.closest(IGNORE)) return;
    pd = { d: d, y0: e.touches[0].clientY, x0: e.touches[0].clientX, on: false, t: performance.now(), y: 0 };
  }, { passive: true });
  document.addEventListener("touchmove", function (e) {
    if (!pd) return; var t = e.touches[0], dy = t.clientY - pd.y0, dx = t.clientX - pd.x0;
    if (!pd.on) { if (dy < 8 || Math.abs(dx) > dy || pd.d.scrollTop > 0) { if (Math.abs(dx) > 8 || dy < -4) pd = null; return; } pd.on = true; pd.d.style.transition = "none"; }
    e.preventDefault(); pd.y = dy; var k = Math.min(dy / 600, 1);
    pd.d.style.transform = "translate3d(0," + dy + "px,0) scale(" + (1 - 0.04 * k) + ")"; pd.d.style.borderRadius = Math.min(24, dy / 4) + "px";
  }, { passive: false });
  document.addEventListener("touchend", function () {
    if (!pd) return; var s = pd; pd = null; if (!s.on) return;
    window.__swiped = true; setTimeout(function () { window.__swiped = false; }, 60);
    var v = s.y / Math.max(performance.now() - s.t, 16) * 1000, d = s.d;
    if (s.y > 120 || v > 900) { d.style.transition = "transform var(--t-move,260ms) cubic-bezier(0.4,0,1,1),opacity var(--t-move,260ms) ease"; d.style.transform = "translate3d(0," + (innerHeight * 0.6) + "px,0) scale(.92)"; d.style.opacity = "0";
      setTimeout(function () { var b = document.getElementById("shClose"); d.style.transition = "none"; if (b) b.click(); void d.offsetWidth; d.style.transition = d.style.transform = d.style.opacity = d.style.borderRadius = ""; }, 260); }
    else { d.style.transition = "transform var(--t-normal,200ms) cubic-bezier(0.2,0.9,0.1,1),border-radius var(--t-normal,200ms) ease"; d.style.transform = ""; d.style.borderRadius = ""; setTimeout(function () { d.style.transition = ""; }, 220); }
  }, { passive: true });

  // ---------- Swipe the month (Eden's plan #4): left for the next month, right for the one before. The arrows stay. ----------
  var mg = null;
  document.addEventListener("pointerdown", function (e) {
    if (e.pointerType === "mouse" || !e.isPrimary) return;
    var grid = e.target.closest("#grid"); if (!grid || document.body.classList.contains("sh-drawer") && matchMedia("(max-width:1199px)").matches) return;
    mg = { el: grid, x0: e.clientX, y0: e.clientY, on: false, id: e.pointerId, lt: performance.now(), lx: e.clientX, v: 0, w: grid.getBoundingClientRect().width };
  }, { passive: true });
  document.addEventListener("pointermove", function (e) {
    if (!mg || e.pointerId !== mg.id) return;
    var dx = e.clientX - mg.x0, dy = e.clientY - mg.y0;
    if (!mg.on) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { mg = null; return; } if (Math.abs(dx) < 10) return;
      mg.on = true; mg.el.style.transition = "none"; try { mg.el.setPointerCapture(e.pointerId); } catch (_) {} }
    var now = performance.now(); if (e.clientX !== mg.lx) { mg.v = (e.clientX - mg.lx) / Math.max(now - mg.lt, 8) * 1000; mg.lt = now; mg.lx = e.clientX; }
    mg.x = dx; mg.el.style.transform = "translate3d(" + dx + "px,0,0)"; mg.el.style.opacity = String(1 - Math.min(.5, Math.abs(dx) / mg.w));
  }, { passive: true });
  function mEnd(e) {
    if (!mg || e.pointerId !== mg.id) return; var s = mg; mg = null; if (!s.on) return;
    window.__swiped = true; setTimeout(function () { window.__swiped = false; }, 60);
    var el = s.el, x = s.x || 0, v = performance.now() - s.lt > 50 ? 0 : s.v, dir = 0;
    if (e.type !== "pointercancel") { if ((x < -s.w * 0.25 || v < -500) && v < 200) dir = 1; else if ((x > s.w * 0.25 || v > 500) && v > -200) dir = -1; }
    if (!dir) { el.style.transition = RM.matches ? "none" : "transform 240ms cubic-bezier(0.23,1,0.32,1),opacity 200ms ease"; /* Reduce Motion: snap back, no glide (Eden audit S8) */ el.style.transform = "translate3d(0,0,0)"; el.style.opacity = "";
      setTimeout(function () { el.style.transition = el.style.transform = ""; }, 260); return; }
    var btn = document.getElementById(dir > 0 ? "next" : "prev");
    if (RM.matches) { el.style.transition = el.style.transform = el.style.opacity = ""; if (btn) btn.click(); return; }
    // the month leaves the way the finger pushed it, and the new one comes in from the other side
    el.style.transition = "transform 180ms cubic-bezier(0.23,1,0.32,1),opacity 180ms ease"; el.style.transform = "translate3d(" + (-dir * s.w * 0.6) + "px,0,0) scale(.98)"; el.style.opacity = "0"; // the old month recedes as it leaves (Eden plan 3.5)
    setTimeout(function () { if (btn) btn.click(); var g2 = document.getElementById("grid"); if (!g2) return;
      g2.style.transition = "none"; g2.style.transform = "translate3d(" + (dir * s.w * 0.3) + "px,0,0)"; g2.style.opacity = "0"; void g2.offsetWidth;
      g2.style.transition = "transform 300ms cubic-bezier(0.23,1,0.32,1),opacity 220ms ease"; g2.style.transform = "translate3d(0,0,0)"; g2.style.opacity = "";
      setTimeout(function () { g2.style.transition = g2.style.transform = ""; }, 320); }, 180);
  }
  document.addEventListener("pointerup", mEnd, { passive: true });
  document.addEventListener("pointercancel", mEnd, { passive: true });

  document.addEventListener("pointerup", end, { passive: true });
  document.addEventListener("pointercancel", end, { passive: true });
  // a swipe that moved the panel isn't also a tap on whatever was under the finger
  document.addEventListener("click", function (e) { if (window.__swiped) { e.stopPropagation(); e.preventDefault(); window.__swiped = false; } }, true);
})();
