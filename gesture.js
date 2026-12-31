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
    el.style.transition = RM.matches ? "opacity 160ms ease" : "transform " + ms + "ms " + CURVE;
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
  document.addEventListener("pointerup", end, { passive: true });
  document.addEventListener("pointercancel", end, { passive: true });
  // a swipe that moved the panel isn't also a tap on whatever was under the finger
  document.addEventListener("click", function (e) { if (window.__swiped) { e.stopPropagation(); e.preventDefault(); window.__swiped = false; } }, true);
})();
