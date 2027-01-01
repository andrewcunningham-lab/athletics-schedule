/* Countdowns (Eden's plan #5 and #6, Dec 31): "Starts in 2 h 14 min" on today's games, and "Bus leaves in 42 min" on
   today's away games, always next to the clock time. Digits roll when they change, like a scoreboard; with Reduce Motion
   on they just change. Any element with class "cd", data-at (a time in ms) and data-label is kept up to date here.
   Once the time has passed, the countdown hides itself. */
(function () {
  var RM = matchMedia("(prefers-reduced-motion: reduce)");
  var css = document.createElement("style");
  css.textContent = ".cd{font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--ink);font-weight:600}.cd .dg{display:inline-block;position:relative;overflow:hidden;vertical-align:bottom;height:1.25em;line-height:1.25em}" +
    ".cd .dg i{display:block;font-style:normal;transition:transform 260ms cubic-bezier(0.23,1,0.32,1),opacity 200ms ease}.cd .dg i.in{position:absolute;inset:0}" +
    "@starting-style{.cd .dg i.in{transform:translateY(80%);opacity:0}}.cd .dg i.out{position:absolute;inset:0;transform:translateY(-80%);opacity:0}" +
    "@media (prefers-reduced-motion:reduce){.cd .dg i{transition:none}}";
  document.head.appendChild(css);
  function fmt(ms) { var m = Math.ceil(ms / 60000); if (m < 60) return m + " min"; var h = Math.floor(m / 60); m = m % 60;
    if (h < 24) return h + " h" + (m ? " " + m + " min" : ""); var d = Math.round(h / 24); return d + (d === 1 ? " day" : " days"); }
  function paint(el, text) {
    var old = el.dataset.shown || ""; if (old === text) return; el.dataset.shown = text;
    if (RM.matches || !old || old.length !== text.length) { el.textContent = text; return; }
    // same length: roll only the characters that changed
    var spans = el.querySelectorAll(":scope > .dg"); if (spans.length !== text.length) { el.innerHTML = [].map.call(text, function (ch) { return '<span class="dg"><i>' + ch + "</i></span>"; }).join(""); return; }
    [].forEach.call(text, function (ch, i) { var s = spans[i], cur = s.querySelector("i:not(.out)"); if (cur && cur.textContent === ch) return;
      if (cur) { cur.classList.add("out"); setTimeout(function () { cur.remove(); }, 280); }
      var n = document.createElement("i"); n.className = "in"; n.textContent = ch; s.appendChild(n); });
  }
  function tick() {
    var now = Date.now();
    document.querySelectorAll(".cd[data-at]").forEach(function (el) {
      var left = +el.dataset.at - now;
      // after the bus has left, the same spot counts down to the start instead
      if (!(left > 0) && el.dataset.at2) { el.dataset.at = el.dataset.at2; el.dataset.label = el.dataset.label2; delete el.dataset.at2; el.dataset.shown = ""; el.textContent = ""; left = +el.dataset.at - now; }
      if (!(left > 0)) { el.hidden = true; el.classList.remove("soon"); var r0 = el.closest(".tg"); if (r0) r0.classList.remove("soon"); return; }
      el.hidden = false; var text = el.dataset.label + " in " + fmt(left);
      // the last 30 minutes: the game row pulses (Eden plan 2.4)
      var soon = left <= 30 * 60000; el.classList.toggle("soon", soon); var row = el.closest(".tg"); if (row) row.classList.toggle("soon", soon);
      if (!el.querySelector(".dg") && el.dataset.shown !== text) { el.innerHTML = [].map.call(text, function (ch) { return '<span class="dg"><i>' + ch + "</i></span>"; }).join(""); el.dataset.shown = text; el.setAttribute("aria-label", text); return; }
      paint(el, text); el.setAttribute("aria-label", text);
    });
  }
  window.SandovalCountdown = { tick: tick, at: function (iso, mins) { var p = iso.split("-"); return new Date(+p[0], +p[1] - 1, +p[2], Math.floor(mins / 60), mins % 60).getTime(); } };
  new MutationObserver(function (r) { if (r.some(function (x) { return [].some.call(x.addedNodes, function (n) { return n.nodeType === 1 && (n.matches(".cd") || n.querySelector && n.querySelector(".cd")); }); })) tick(); })
    .observe(document.documentElement, { childList: true, subtree: true });
  setInterval(tick, 15000);
})();
