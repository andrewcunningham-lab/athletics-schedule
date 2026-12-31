/* Sandoval form core (Dec 30, 2026; hub jobs 2026-12-30-courtvision-build-claude and 2026-12-30-throws-form-claude).
   ONE pose engine for every form tool: basketball shooting now, shot put and discus next.
   Input is a list of frames from a pose model (MediaPipe Pose, Apache-2.0): {t: seconds, p: [33 points {x,y,v}] in PIXELS, or null}.
   Everything here is plain math on those points, so it runs the same in the browser and in tests.
   Honest by design: every checkpoint is {st, v, words}. st is "good", "watch", "fix" or "unread". When the camera angle or the
   visibility can't support a read, st is "unread" and the words say why. Nothing is invented. Angles from 2D phone video carry a few
   degrees of slop; the words say "about". */
(function (root) {
  "use strict";
  const L = { nose: 0, lEye: 2, rEye: 5, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16, lHip: 23, rHip: 24, lKn: 25, rKn: 26, lAn: 27, rAn: 28 };
  const SIDE = { R: { sh: L.rSh, el: L.rEl, wr: L.rWr, hip: L.rHip, kn: L.rKn, an: L.rAn }, L: { sh: L.lSh, el: L.lEl, wr: L.lWr, hip: L.lHip, kn: L.lKn, an: L.lAn } };
  const OTHER = { R: "L", L: "R" };
  const VIS = 0.5;
  const ok = q => q && (q.v == null || q.v >= VIS);
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.min(a.v == null ? 1 : a.v, b.v == null ? 1 : b.v) });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // angle at b between b->a and b->c, degrees 0..180
  function angle(a, b, c) {
    const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
    const d = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y); if (!d) return null;
    return Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / d))) * 180 / Math.PI;
  }
  // angle of the line a->b above the horizontal, 0..90 (image y grows downward)
  const elev = (a, b) => Math.atan2(a.y - b.y, Math.abs(b.x - a.x)) * 180 / Math.PI;
  const median = xs => { const s = xs.filter(x => x != null && isFinite(x)).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
  const avg = xs => { const s = xs.filter(x => x != null && isFinite(x)); return s.length ? s.reduce((a, b) => a + b, 0) / s.length : null; };
  const r0 = x => Math.round(x), r2 = x => Math.round(x * 100) / 100;
  const pct = x => Math.round(x * 100);

  // normalized landmarks (0..1) -> pixels
  function toPx(lms, w, h) { return lms ? lms.map(q => ({ x: q.x * w, y: q.y * h, v: q.visibility == null ? (q.v == null ? 1 : q.v) : q.visibility })) : null; }

  // how tall the athlete is in the frame (nose to ankles), the ruler every distance is measured against
  function bodyHeight(frames) {
    return median(frames.map(f => { const p = f.p; if (!p) return null; const an = ok(p[L.lAn]) && ok(p[L.rAn]) ? mid(p[L.lAn], p[L.rAn]) : ok(p[L.lAn]) ? p[L.lAn] : ok(p[L.rAn]) ? p[L.rAn] : null; return an && ok(p[L.nose]) ? an.y - p[L.nose].y : null; })) || null;
  }
  // which way the camera sees the athlete: side-on, facing, or in between
  function cameraView(frames) {
    const r = median(frames.map(f => { const p = f.p; if (!p || !ok(p[L.lSh]) || !ok(p[L.rSh]) || !ok(p[L.lHip]) || !ok(p[L.rHip])) return null;
      const torso = dist(mid(p[L.lSh], p[L.rSh]), mid(p[L.lHip], p[L.rHip])); return torso ? Math.abs(p[L.lSh].x - p[L.rSh].x) / torso : null; }));
    if (r == null) return { view: "unknown", ratio: null };
    return { view: r < 0.32 ? "side" : r > 0.58 ? "front" : "angled", ratio: r2(r) };
  }
  const VIEW_WORDS = { side: "Filmed from the side", front: "Filmed from the front", angled: "Filmed at an angle (between side and front), so the angles are rougher", unknown: "Couldn't tell the camera angle" };
  const at = (frames, t) => { let best = -1, bd = 1e9; for (let i = 0; i < frames.length; i++) { const d = Math.abs(frames[i].t - t); if (d < bd) { bd = d; best = i; } } return best; };
  const range = (frames, t0, t1) => frames.filter(f => f.t >= t0 && f.t <= t1 && f.p);
  const cp = (st, v, words, extra) => Object.assign({ st: st, v: v, words: words }, extra || {});
  const unread = words => cp("unread", null, words);

  // ======================= basketball: find each shot =======================
  // A release is the moment the shooting wrist peaks above the head with the arm (nearly) straight, after rising fast.
  function findShots(frames, opts) {
    opts = opts || {};
    const H = bodyHeight(frames); if (!H) return [];
    const minGap = opts.minGap || 1.2, cand = [];
    for (let i = 0; i < frames.length; i++) {
      const p = frames[i].p; if (!p || !ok(p[L.nose])) continue;
      for (const hand of ["R", "L"]) {
        const s = SIDE[hand], w = p[s.wr], e = p[s.el], sh = p[s.sh]; if (!ok(w) || !ok(e) || !ok(sh)) continue;
        const ow = p[SIDE[OTHER[hand]].wr]; if (ok(ow) && ow.y < w.y - 0.02 * H) continue; // the higher hand is the shooting hand
        if (w.y > p[L.nose].y - 0.07 * H) continue; // wrist well above the head
        const ext = angle(sh, e, w); if (ext == null || ext < 120) continue;
        // a local peak (highest point) within +-0.25 s
        let peak = true; for (let j = i - 1; j >= 0 && frames[i].t - frames[j].t <= 0.25; j--) { const q = frames[j].p; if (q && ok(q[s.wr]) && q[s.wr].y < w.y) { peak = false; break; } }
        if (peak) for (let j = i + 1; j < frames.length && frames[j].t - frames[i].t <= 0.25; j++) { const q = frames[j].p; if (q && ok(q[s.wr]) && q[s.wr].y < w.y) { peak = false; break; } }
        if (!peak) continue;
        // it rose into the shot: at least a third of body height within the previous 0.9 s
        let low = w.y; for (let j = i - 1; j >= 0 && frames[i].t - frames[j].t <= 0.9; j--) { const q = frames[j].p; if (q && ok(q[s.wr])) low = Math.max(low, q[s.wr].y); }
        if (low - w.y < 0.33 * H) continue;
        // the release itself is a moment before the wrist's highest point: the first frame where the arm is (nearly) as straight as it gets
        let ri = i; for (let j = i - 1; j >= 0 && frames[i].t - frames[j].t <= 0.4; j--) { const q = frames[j].p; if (!q || !ok(q[s.wr]) || !ok(q[s.el]) || !ok(q[s.sh])) break; const a = angle(q[s.sh], q[s.el], q[s.wr]); if (a != null && a >= ext - 6 && q[s.wr].y < q[L.nose].y) ri = j; else break; }
        cand.push({ i: ri, t: frames[ri].t, hand: hand, rise: low - w.y });
      }
    }
    cand.sort((a, b) => a.t - b.t);
    const shots = [];
    for (const c of cand) { const last = shots[shots.length - 1]; if (last && c.t - last.t < minGap) { if (c.rise > last.rise) shots[shots.length - 1] = c; continue; } shots.push(c); }
    return shots.map(c => ({ t: r2(c.t), i: c.i, hand: c.hand }));
  }

  // ======================= basketball: read the form on one shot =======================
  // ctx: {view, H, rim: {x, y, w} in pixels (optional), shooter-facing direction is taken from the rim when it's known}
  function readShot(frames, shot, ctx) {
    const H = ctx.H, view = ctx.view, s = SIDE[shot.hand], o = SIDE[OTHER[shot.hand]];
    const rel = frames[shot.i].p, out = {};
    const nose = rel[L.nose];
    // basket direction: +1 if the rim is to the right of the shooter, -1 if left
    const hipAt = p => ok(p[L.lHip]) && ok(p[L.rHip]) ? mid(p[L.lHip], p[L.rHip]) : ok(p[s.hip]) ? p[s.hip] : null;
    const relHip = hipAt(rel);
    let dir = ctx.rim && relHip ? Math.sign(ctx.rim.x - relHip.x) : 0;
    if (!dir && ok(rel[s.wr]) && ok(rel[s.sh])) dir = Math.sign(rel[s.wr].x - rel[s.sh].x) || 1;
    const sideRead = view === "side" || view === "angled";
    const rough = view === "angled" ? " (rough, filmed at an angle)" : "";

    // --- dip / knee bend: deepest knee bend in the second before release
    const pre = range(frames, shot.t - 1.0, shot.t);
    let dipF = null, dipA = 999;
    pre.forEach(f => { const p = f.p, a1 = ok(p[L.lHip]) && ok(p[L.lKn]) && ok(p[L.lAn]) ? angle(p[L.lHip], p[L.lKn], p[L.lAn]) : null, a2 = ok(p[L.rHip]) && ok(p[L.rKn]) && ok(p[L.rAn]) ? angle(p[L.rHip], p[L.rKn], p[L.rAn]) : null, a = avg([a1, a2]); if (a != null && a < dipA) { dipA = a; dipF = f; } });
    if (!dipF || !sideRead && view !== "front") out.dip = unread("Couldn't see the knees clearly before the shot.");
    else { const a = r0(dipA); out.dip = a > 158 ? cp("fix", a, "Barely bends the knees (about " + a + "°). The shot is all arms; more legs gives easy range.", { u: "°" })
      : a > 145 ? cp("watch", a, "Light knee bend (about " + a + "°). A little more dip would add power.", { u: "°" })
      : a < 95 ? cp("watch", a, "Very deep dip (about " + a + "°). That can slow the shot down.", { u: "°" })
      : cp("good", a, "Good knee bend (about " + a + "°).", { u: "°" }); if (view === "front") out.dip.words += " Read from the front; side view is more accurate."; }

    // --- set point: where the ball is when the arm is most bent on the way up (elbow angle at its smallest in the last 0.6 s)
    const up = range(frames, shot.t - 0.6, shot.t);
    let setF = null, setA = 999;
    up.forEach(f => { const p = f.p; if (ok(p[s.sh]) && ok(p[s.el]) && ok(p[s.wr]) && p[s.wr].y < p[s.sh].y) { const a = angle(p[s.sh], p[s.el], p[s.wr]); if (a != null && a < setA) { setA = a; setF = f; } } });
    const eyeY = p => ok(p[L.lEye]) && ok(p[L.rEye]) ? (p[L.lEye].y + p[L.rEye].y) / 2 : ok(p[L.nose]) ? p[L.nose].y : null;
    if (!setF || eyeY(setF.p) == null) out.setPoint = unread("Couldn't find the set point (the ball may have stayed low or the arm was hidden).");
    else { const d = (eyeY(setF.p) - setF.p[s.wr].y) / H; // + means wrist above the eyes
      out.setPoint = d >= 0.02 ? cp("good", r2(d), "Set point is up at the forehead or above. Good, it's harder to block and lines up the shot.", { tSet: r2(setF.t) })
        : d >= -0.06 ? cp("watch", r2(d), "Set point is about eye level. Fine, slightly higher is better.", { tSet: r2(setF.t) })
        : cp("fix", r2(d), "Low set point: the ball starts down by the chin or chest. Slower and easier to block; bring it up to the forehead.", { tSet: r2(setF.t) }); }

    // --- elbow alignment: only from the front (from the side the flare points straight at the camera)
    if (view !== "front") out.elbow = unread("Elbow alignment can't be read from the side. Film a few shots from straight in front (or behind) the shooter to check it.");
    else if (!setF || !ok(setF.p[s.el]) || !ok(setF.p[s.wr]) || !ok(setF.p[L.lSh]) || !ok(setF.p[L.rSh])) out.elbow = unread("Couldn't see the elbow clearly at the set point.");
    else { const p = setF.p, sw = Math.abs(p[L.lSh].x - p[L.rSh].x) || 1, off = Math.abs(p[s.el].x - p[s.wr].x) / sw;
      out.elbow = off > 0.38 ? cp("fix", r2(off), "Elbow flares out from under the ball. Tuck it so the elbow, wrist and rim line up.")
        : off > 0.22 ? cp("watch", r2(off), "Elbow drifts out a little from under the ball.")
        : cp("good", r2(off), "Elbow stays under the ball."); }

    // --- arm extension at release
    if (!ok(rel[s.sh]) || !ok(rel[s.el]) || !ok(rel[s.wr])) out.extension = unread("Couldn't see the shooting arm at release.");
    else { const a = r0(angle(rel[s.sh], rel[s.el], rel[s.wr]));
      out.extension = a >= 160 ? cp("good", a, "Full arm extension at release (about " + a + "°).", { u: "°" })
        : a >= 148 ? cp("watch", a, "Arm almost straight at release (about " + a + "°). Finish all the way up.", { u: "°" })
        : cp("fix", a, "Arm still bent at release (about " + a + "°): pushing the ball instead of shooting up through it.", { u: "°" }); }

    // --- release angle of the arm (side view): shoulder-to-wrist line above the horizontal
    if (!sideRead) out.armAngle = unread("Release angle needs a side view.");
    else if (!ok(rel[s.sh]) || !ok(rel[s.wr])) out.armAngle = unread("Couldn't see the shooting arm at release.");
    else { const a = r0(elev(rel[s.sh], rel[s.wr]));
      out.armAngle = a < 48 ? cp("fix", a, "Flat release: the arm is only about " + a + "° above level. That makes a flat shot; shoot up more." + rough, { u: "°" })
        : a < 58 ? cp("watch", a, "Release is a bit low (arm about " + a + "° above level). A little higher gives more arc." + rough, { u: "°" })
        : a > 85 ? cp("watch", a, "Releasing almost straight up (about " + a + "°). Make sure the ball still goes toward the rim." + rough, { u: "°" })
        : cp("good", a, "Good release angle (arm about " + a + "° above level)." + rough, { u: "°" }); }

    // --- release height: wrist above the head, plus whether the feet left the floor
    const base = median(range(frames, shot.t - 1.6, shot.t - 0.8).map(f => ok(f.p[L.lAn]) && ok(f.p[L.rAn]) ? (f.p[L.lAn].y + f.p[L.rAn].y) / 2 : null));
    const anRel = ok(rel[L.lAn]) && ok(rel[L.rAn]) ? (rel[L.lAn].y + rel[L.rAn].y) / 2 : null;
    const jump = base != null && anRel != null ? (base - anRel) / H : null;
    if (!ok(rel[s.wr]) || !ok(nose)) out.release = unread("Couldn't see the release point.");
    else { const d = (nose.y - rel[s.wr].y) / H, j = jump == null ? "" : jump > 0.06 ? " Released in the air (jump shot)." : jump > 0.02 ? " Small hop." : " Feet stayed on the floor (set shot).";
      out.release = d >= 0.17 ? cp("good", r2(d), "High release: the wrist is well above the head." + j, { jump: jump == null ? null : r2(jump) })
        : d >= 0.09 ? cp("watch", r2(d), "Release is above the head but could be higher." + j, { jump: jump == null ? null : r2(jump) })
        : cp("fix", r2(d), "Low release point, close to the head. Easy to block." + j, { jump: jump == null ? null : r2(jump) }); }

    // --- follow-through hold: how long the shooting arm stays up and straight after release
    let hold = 0; for (let i = shot.i + 1; i < frames.length; i++) { const f = frames[i], p = f.p; if (f.t - shot.t > 2) break; if (!p) continue;
      if (!ok(p[s.wr]) || !ok(p[s.el]) || !ok(p[s.sh]) || !ok(p[L.nose])) break;
      if (p[s.wr].y < p[L.nose].y && angle(p[s.sh], p[s.el], p[s.wr]) >= 140) hold = f.t - shot.t; else break; }
    hold = r2(hold);
    out.followThrough = hold >= 0.45 ? cp("good", hold, "Holds the follow-through (about " + hold.toFixed(1) + " s).", { u: "s" })
      : hold >= 0.2 ? cp("watch", hold, "Short follow-through (about " + hold.toFixed(1) + " s). Hold it until the ball hits the rim.", { u: "s" })
      : cp("fix", hold, "Drops the shooting arm right away. Hold the follow-through (\"reach into the cookie jar\").", { u: "s" });

    // --- guide hand: does the off hand push the ball? (rough read)
    const after = frames[at(frames, shot.t + 0.15)], ap = after && after.p;
    if (!ap || !ok(rel[o.wr]) || !ok(ap[o.wr])) out.guideHand = unread("Couldn't see the guide hand around the release.");
    else { const mv = sideRead ? (ap[o.wr].x - rel[o.wr].x) * dir / H : Math.abs(ap[o.wr].x - rel[o.wr].x) / H;
      out.guideHand = mv > 0.1 ? cp("watch", r2(mv), sideRead ? "The guide hand moves toward the rim with the shot. It may be pushing the ball (rough read); it should come off quietly." : "The guide hand moves sideways at release. It may be pushing or thumbing the ball (rough read).")
        : cp("good", r2(mv), "Guide hand stays quiet at release (rough read)."); }

    // --- balance: drift between takeoff and landing
    const take = dipF ? hipAt(dipF.p) : null;
    let landF = null; if (base != null) for (let i = shot.i + 1; i < frames.length; i++) { const f = frames[i]; if (f.t - shot.t > 1.2) break; const p = f.p; if (p && ok(p[L.lAn]) && ok(p[L.rAn]) && Math.abs((p[L.lAn].y + p[L.rAn].y) / 2 - base) / H < 0.02 && f.t - shot.t > 0.15) { landF = f; break; } }
    const land = landF ? hipAt(landF.p) : null;
    if (!take || !land) out.balance = unread("Couldn't see the takeoff and landing clearly.");
    else if (!sideRead) { const d = Math.abs(land.x - take.x) / H; out.balance = d > 0.12 ? cp("watch", r2(d), "Drifts sideways from takeoff to landing. Aim to land where you took off.") : cp("good", r2(d), "Lands about where the jump started."); }
    else { const d = (land.x - take.x) * dir / H;
      out.balance = d > 0.18 ? cp("watch", r2(d), "Jumps forward into the shot (lands well in front of the takeoff spot)." + rough)
        : d < -0.12 ? cp("watch", r2(d), "Fades back away from the rim on the shot." + rough)
        : cp("good", r2(d), "Balanced: lands about where the jump started." + rough); }

    // --- shot arc: needs the ball's flight, which this version doesn't track
    out.arc = unread("Shot arc needs the ball's flight path, which this version doesn't track yet.");
    return out;
  }

  const CHECKS = [["setPoint", "Set point"], ["elbow", "Elbow under the ball"], ["guideHand", "Guide hand"], ["release", "Release point"], ["armAngle", "Release angle"], ["extension", "Arm extension"], ["followThrough", "Follow-through"], ["dip", "Knee bend"], ["balance", "Balance / landing"], ["arc", "Shot arc"]];
  // what changes over a session: early vs late, makes vs misses (only where the gap is bigger than the camera's slop)
  const GAP = { dip: 8, setPoint: 0.05, elbow: 0.12, extension: 7, armAngle: 6, release: 0.05, followThrough: 0.15, balance: 0.08 }; // guide hand is too rough a read to trend
  const UNIT = { dip: "°", extension: "°", armAngle: "°", followThrough: " s" };
  const NAME = { dip: "knee bend", setPoint: "set point", elbow: "elbow offset", extension: "arm extension", armAngle: "release angle", release: "release height", followThrough: "follow-through", guideHand: "guide-hand push", balance: "drift" };
  function trends(shots) {
    const lines = [], vals = k => shots.map(s => s.cp && s.cp[k] && s.cp[k].st !== "unread" ? s.cp[k].v : null);
    const fmt = (k, x) => UNIT[k] === "°" ? Math.round(x) + "°" : UNIT[k] ? x.toFixed(1) + UNIT[k] : k === "elbow" ? Math.round(x * 100) + "% of shoulder width" : k === "balance" ? (Math.abs(x) < 0.03 ? "landing in place" : (x > 0 ? "landing " : "fading ") + Math.round(Math.abs(x) * 100) + "% of body height " + (x > 0 ? "forward" : "back")) : Math.round(x * 100) + "% of body height";
    Object.keys(GAP).forEach(k => {
      const v = vals(k), n = v.filter(x => x != null).length; if (n < 9) return;
      const third = Math.max(3, Math.floor(shots.length / 3)), a = median(v.slice(0, third)), b = median(v.slice(-third));
      if (a != null && b != null && Math.abs(a - b) >= GAP[k]) lines.push({ k: k, words: cap(NAME[k]) + " changes as the session goes on: " + fmt(k, a) + " on the first " + third + " shots, " + fmt(k, b) + " on the last " + third + " (fatigue?)." });
      const mkv = shots.map((s, i) => s.made === true ? v[i] : null).filter(x => x != null), msv = shots.map((s, i) => s.made === false ? v[i] : null).filter(x => x != null), mk = mkv.length >= 3 ? median(mkv) : null, ms = msv.length >= 3 ? median(msv) : null;
      if (mk != null && ms != null && Math.abs(mk - ms) >= GAP[k]) lines.push({ k: k, words: cap(NAME[k]) + " is different on misses: " + fmt(k, ms) + " on misses vs " + fmt(k, mk) + " on makes." });
    });
    return lines;
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  // ======================= make / miss first guess from motion at the rim and net =======================
  // motion: [{t, rim, net}] average pixel change in a box around the rim and a box under it (the net). Fixed camera assumed.
  function guessOutcome(motion, tRelease) {
    const base = median(motion.map(m => m.net)) || 0.5, baseR = median(motion.map(m => m.rim)) || 0.5;
    const win = motion.filter(m => m.t >= tRelease + 0.25 && m.t <= tRelease + 3);
    if (!win.length) return null;
    const net = Math.max.apply(null, win.map(m => m.net)), rim = Math.max.apply(null, win.map(m => m.rim));
    const netHit = net > base * 3.5 + 2, rimHit = rim > baseR * 3.5 + 2;
    if (netHit) return "made";
    if (rimHit) return "miss";
    return null; // couldn't tell (air ball, ball out of frame, or the rim was set wrong)
  }

  const api = { L: L, toPx: toPx, angle: angle, bodyHeight: bodyHeight, cameraView: cameraView, VIEW_WORDS: VIEW_WORDS,
    basketball: { findShots: findShots, readShot: readShot, CHECKS: CHECKS, trends: trends, guessOutcome: guessOutcome } };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.FormCore = api;
})(typeof window !== "undefined" ? window : this);
