/* Sign-up celebration (Eden's plan #3, Dec 31). After someone signs up to work a game: a checkmark, the sign-up in words,
   and a short burst of scarlet, black and white confetti. It goes away on its own after a few seconds or with a tap,
   and never blocks the schedule. With Reduce Motion on there's no confetti and the card just fades in. Written here
   (about 60 lines) instead of adding a confetti library. */
(function () {
  var RM = matchMedia("(prefers-reduced-motion: reduce)");
  var css = document.createElement("style");
  css.textContent =
    "#shYay{position:fixed;left:50%;top:50%;z-index:96;width:min(340px,calc(100vw - 32px));transform:translate(-50%,-50%);background:var(--card,#1c1c1e);color:var(--ink,#fff);border-radius:22px;padding:22px 20px 18px;margin-top:24px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.45);font:500 15px/1.4 var(--ui,system-ui);transition:opacity 220ms ease,transform 320ms cubic-bezier(0.23,1,0.32,1),display 220ms allow-discrete}" +
    "#shYay[hidden]{opacity:0;transform:translate(-50%,-50%) scale(.96)}" +
    "@starting-style{#shYay{opacity:0;transform:translate(-50%,-50%) scale(.94)}}" +
    "#shYay .ck{width:56px;height:56px;margin:0 auto 10px;border-radius:50%;background:#c8102e;display:grid;place-items:center}" +
    "#shYay .ck path{stroke-dasharray:30;stroke-dashoffset:30;animation:yay-ck 360ms 120ms cubic-bezier(0.23,1,0.32,1) forwards}" +
    "@keyframes yay-ck{to{stroke-dashoffset:0}}" +
    "#shYay b{display:block;font:800 20px/1.2 var(--ui,system-ui);letter-spacing:-.02em;margin-bottom:4px}#shYay .sub{color:var(--sub,#aaa)}#shYay .ok{margin-top:14px;min-height:44px;width:100%;border:0;border-radius:12px;background:color-mix(in srgb,currentColor 10%,transparent);color:inherit;font:600 16px var(--ui,system-ui)}" +
    "#shYayFx{position:fixed;inset:0;z-index:95;pointer-events:none}" +
    "#shYayDim{position:fixed;inset:0;z-index:94;background:rgba(0,0,0,.5);transition:opacity 200ms ease,display 200ms allow-discrete}#shYayDim[hidden]{opacity:0}@starting-style{#shYayDim{opacity:0}}" +
    // Eden's plan #10: the Blackhawk swoops in from the upper right the way it faces, beats its wings twice, lands, and the check pops on
    "#shYay .hawk{position:relative;width:96px;height:86px;margin:-58px auto 6px}#shYay .hawk img{width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 0 1.5px rgba(255,255,255,.85)) drop-shadow(0 8px 14px rgba(0,0,0,.5));transform-origin:60% 70%;animation:yay-swoop 760ms cubic-bezier(0.23,1,0.32,1) both,yay-flap 180ms 120ms ease-in-out 2 alternate,yay-nod 420ms 760ms cubic-bezier(0.23,1,0.32,1) both}" +
    "#shYay .hawk .ck{position:absolute;right:-4px;bottom:-2px;width:34px;height:34px;margin:0;border:3px solid var(--card,#1c1c1e);animation:yay-pop 300ms 620ms cubic-bezier(0.23,1,0.32,1) both}" +
    "@keyframes yay-swoop{from{transform:translate(160px,-150px) rotate(-14deg) scale(.6);opacity:0}35%{opacity:1}to{transform:none}}" +
    "@keyframes yay-flap{to{scale:1 .86}}" +
    "@keyframes yay-nod{40%{rotate:-7deg}to{rotate:0deg}}" +
    "@keyframes yay-pop{from{transform:scale(.4);opacity:0}to{transform:none;opacity:1}}" +
    "@media (prefers-reduced-motion:reduce){#shYay .hawk img,#shYay .hawk .ck{animation:none}}" +
    "@media (prefers-reduced-motion:reduce){#shYay{transition:opacity 200ms ease,display 200ms allow-discrete}@starting-style{#shYay{transform:translate(-50%,-50%)}}#shYay .ck path{animation:none;stroke-dashoffset:0}}";
  document.head.appendChild(css);

  function confetti() {
    var c = document.createElement("canvas"); c.id = "shYayFx"; document.body.appendChild(c);
    var dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; c.width = W * dpr; c.height = H * dpr;
    var x = c.getContext("2d"); x.scale(dpr, dpr);
    var COL = ["#c8102e", "#ffffff", "#111111", "#c8102e", "#ffffff"], P = [];
    for (var i = 0; i < 90; i++) { var a = -Math.PI / 2 + (Math.random() - .5) * 1.9, v = 7 + Math.random() * 8;
      P.push({ x: W / 2, y: H / 2 + 20, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 6 + Math.random() * 6, h: 3 + Math.random() * 4, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: COL[i % COL.length] }); }
    var t0 = performance.now();
    (function f(now) { var t = now - t0; x.clearRect(0, 0, W, H); x.globalAlpha = Math.max(0, 1 - Math.max(0, t - 900) / 500);
      P.forEach(function (p) { p.vy += .32; p.vx *= .985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.strokeStyle = "rgba(0,0,0,.35)"; x.lineWidth = .5; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore(); });
      if (t < 1400) requestAnimationFrame(f); else c.remove(); })(t0);
  }

  var timer;
  window.SandovalCelebrate = function (title, detail) {
    var el = document.getElementById("shYay");
    if (!el) { el = document.createElement("div"); el.id = "shYay"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite"); el.hidden = true; document.body.appendChild(el);
      el.addEventListener("click", function () { el.hidden = true; }); }
    var esc = function (s) { return String(s).replace(/[&<>"]/g, function (ch) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]; }); };
    var logo = document.querySelector(".brand img"), ck = '<div class="ck" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>';
    el.innerHTML = (logo ? '<div class="hawk" aria-hidden="true"><img alt="" src="' + logo.src + '">' + ck.replace('<svg width="28" height="28"', '<svg width="16" height="16"') + "</div>" : ck) +
      "<b>" + esc(title) + "</b><div class=\"sub\">" + esc(detail) + '</div><button type="button" class="ok">Done</button>';
    var dim = document.getElementById("shYayDim"); if (!dim) { dim = document.createElement("div"); dim.id = "shYayDim"; dim.hidden = true; document.body.appendChild(dim); dim.addEventListener("click", function () { el.hidden = true; }); }
    new MutationObserver(function (m, o) { if (el.hidden) { dim.hidden = true; o.disconnect(); } }).observe(el, { attributes: true, attributeFilter: ["hidden"] });
    dim.hidden = false; el.hidden = false; if (!RM.matches) confetti();
    clearTimeout(timer); timer = setTimeout(function () { el.hidden = true; }, 4200);
  };
})();
