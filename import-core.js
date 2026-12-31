/* Practice spreadsheet import, rule based, no AI (Dec 31, 2026; hub job 2026-12-30-scheduler-agent-claude).
   A coach's own Excel (.xlsx) or CSV, their own column names. Reads the file, finds the header row, guesses which column is which
   (the coach can fix every guess), reads each row, and says exactly what's wrong with any row it can't use.
   Pure functions: the scheduler adds the gym/game conflict checks and the writes. Generic on purpose (games, rosters and worker
   lists are the obvious next uploads): FIELDS + a row reader is all a new kind needs. */
(function (root) {
  "use strict";
  // ---------- CSV ----------
  function parseCSV(t) {
    t = String(t || "").replace(/^\uFEFF/, ""); var rows = [], row = [], f = "", q = false;
    var delim = (t.split(/\r?\n/)[0].match(/\t/g) || []).length > (t.split(/\r?\n/)[0].match(/,/g) || []).length ? "\t" : ",";
    for (var i = 0; i < t.length; i++) { var c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === delim) { row.push(f); f = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; } else f += c; }
    if (f || row.length) { row.push(f); rows.push(row); }
    while (rows.length && !rows[rows.length - 1].some(function (x) { return String(x).trim(); })) rows.pop();
    return rows; // blank rows kept so row numbers match the file
  }
  // ---------- XLSX: a zip of XML files. Reads the first sheet (or the one named), shared strings and inline strings. ----------
  async function inflate(bytes) {
    var ds = new DecompressionStream("deflate-raw"), w = ds.writable.getWriter(); w.write(bytes); w.close();
    return new Uint8Array(await new Response(ds.readable).arrayBuffer());
  }
  async function unzip(buf) {
    var b = new Uint8Array(buf), dv = new DataView(b.buffer, b.byteOffset, b.byteLength), files = {};
    var e = b.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error("not a zip");
    var n = dv.getUint16(e + 10, true), off = dv.getUint32(e + 16, true);
    for (var i = 0; i < n; i++) {
      if (dv.getUint32(off, true) !== 0x02014b50) break;
      var method = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true), nlen = dv.getUint16(off + 28, true), xlen = dv.getUint16(off + 30, true), clen = dv.getUint16(off + 32, true), lho = dv.getUint32(off + 42, true);
      var name = new TextDecoder().decode(b.subarray(off + 46, off + 46 + nlen));
      files[name] = { method: method, csize: csize, lho: lho }; off += 46 + nlen + xlen + clen;
    }
    return { names: Object.keys(files), read: async function (name) { var f = files[name]; if (!f) return null;
      var start = f.lho + 30 + dv.getUint16(f.lho + 26, true) + dv.getUint16(f.lho + 28, true), data = b.subarray(start, start + f.csize);
      var out = f.method === 0 ? data : await inflate(data); return new TextDecoder().decode(out); } };
  }
  const xmlText = s => s.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, d) => String.fromCharCode(+d)).replace(/&amp;/g, "&");
  function colNum(ref) { var m = /^([A-Z]+)/.exec(ref), n = 0; for (var i = 0; i < m[1].length; i++) n = n * 26 + m[1].charCodeAt(i) - 64; return n - 1; }
  async function readXLSX(buf) {
    var z = await unzip(buf), shared = [], ss = await z.read("xl/sharedStrings.xml");
    if (ss) (ss.match(/<si>[\s\S]*?<\/si>/g) || []).forEach(si => { var ts = si.match(/<t[^>]*>[\s\S]*?<\/t>/g) || []; shared.push(ts.map(xmlText).join("")); });
    // which file is the first sheet: workbook order -> relationship -> path
    var sheetPath = "xl/worksheets/sheet1.xml", wb = await z.read("xl/workbook.xml"), rels = await z.read("xl/_rels/workbook.xml.rels"), sheetNames = [];
    if (wb && rels) { var sh = wb.match(/<sheet [^>]*>/g) || []; sheetNames = sh.map(s => (/name="([^"]*)"/.exec(s) || [])[1]);
      var rid = sh.length ? (/r:id="([^"]+)"/.exec(sh[0]) || [])[1] : null, rel = rid ? new RegExp('<Relationship [^>]*Id="' + rid + '"[^>]*>').exec(rels) : null;
      var target = rel ? (/Target="([^"]+)"/.exec(rel[0]) || [])[1] : null; if (target) sheetPath = target.charAt(0) === "/" ? target.slice(1) : "xl/" + target.replace(/^\.\//, ""); }
    var x = await z.read(sheetPath); if (!x) throw new Error("no sheet");
    var rows = []; (x.match(/<row[^>]*>[\s\S]*?<\/row>|<row[^>]*\/>/g) || []).forEach(r => {
      var rn = +((/ r="(\d+)"/.exec(r) || [])[1] || rows.length + 1), cells = [];
      (r.match(/<c [^>]*\/>|<c [^>]*>[\s\S]*?<\/c>/g) || []).forEach(c => {
        var ref = (/ r="([A-Z]+\d+)"/.exec(c) || [])[1], t = (/ t="([^"]+)"/.exec(c) || [])[1], v = (/<v>([\s\S]*?)<\/v>/.exec(c) || [])[1], val = "";
        if (t === "s") val = shared[+v] || ""; else if (t === "inlineStr") val = xmlText((/<is>([\s\S]*?)<\/is>/.exec(c) || ["", ""])[1]);
        else if (t === "b") val = v === "1" ? "TRUE" : "FALSE"; else if (v != null) val = t === "str" ? xmlText(v) : (isNaN(+v) ? xmlText(v) : +v);
        cells[ref ? colNum(ref) : cells.length] = val; });
      for (var i = 0; i < cells.length; i++) if (cells[i] === undefined) cells[i] = "";
      rows[rn - 1] = cells; });
    for (var i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
    return { rows: rows, sheets: sheetNames }; // blank rows kept so row numbers match what the coach sees in Excel
  }
  async function readFile(name, buf) {
    if (/\.xlsx$/i.test(name) || (new Uint8Array(buf.slice(0, 2))[0] === 0x50 && new Uint8Array(buf.slice(0, 2))[1] === 0x4b)) return readXLSX(buf);
    if (/\.xls$/i.test(name)) throw new Error("old-xls");
    return { rows: parseCSV(new TextDecoder().decode(buf)), sheets: [] };
  }

  // ---------- what each column might be ----------
  var FIELDS = {
    date: { label: "Date", re: /^(date|day ?date|practice ?date|dates?|when)$|date/ },
    start: { label: "Start time", re: /^(start|begin|from|start ?time|time ?in)$|start|begin/ },
    end: { label: "End time", re: /^(end|finish|to|until|end ?time|stop|time ?out)$|end|finish/ },
    time: { label: "Time (start-end in one column)", re: /^(time|times|practice ?time|hours)$/ },
    team: { label: "Team", re: /team|squad|level|group|sport/ },
    location: { label: "Location", re: /location|where|gym|place|venue|facility|site|field/ },
    notes: { label: "Notes", re: /note|comment|detail|description|what|focus/ }
  };
  const norm = s => String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  function findHeader(rows) {
    var best = 0, bestScore = -1;
    for (var i = 0; i < Math.min(12, rows.length); i++) { if (!rows[i] || !rows[i].length) continue; var sc = 0; rows[i].forEach(c => { var h = norm(c); if (h && Object.keys(FIELDS).some(k => FIELDS[k].re.test(h))) sc++; }); if (sc > bestScore) { bestScore = sc; best = i; } }
    return bestScore >= 1 ? best : -1;
  }
  function autoMap(header) {
    var map = {}, used = {};
    ["date", "start", "end", "time", "team", "location", "notes"].forEach(k => {
      for (var i = 0; i < header.length; i++) { if (used[i]) continue; var h = norm(header[i]); if (h && FIELDS[k].re.test(h)) { map[k] = i; used[i] = 1; break; } } });
    if (map.start != null && map.end != null) delete map.time;
    return map;
  }

  // ---------- reading values ----------
  const pad = n => (n < 10 ? "0" : "") + n;
  const isoD = (y, m, d) => y + "-" + pad(m) + "-" + pad(d);
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
  const monOf = w => MON[w.slice(0, 4)] || MON[w.slice(0, 3)];
  function validD(y, m, d) { var dt = new Date(y, m - 1, d); return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d; }
  // a date without a year lands in the current school year (July to June)
  function schoolYear(m, today) { var ty = +today.slice(0, 4), tm = +today.slice(5, 7), startY = tm >= 7 ? ty : ty - 1; return m >= 7 ? startY : startY + 1; }
  function parseDate(v, today) {
    if (typeof v === "number") { if (v > 20000 && v < 80000) { var dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5); return isoD(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()); } return null; }
    var s = String(v || "").trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, "$1").replace(/^(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*\.?,?\s*/, ""); if (!s) return null; var m, y, mo, d;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?$/))) { mo = +m[1]; d = +m[2]; y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : schoolYear(mo, today); }
    else if ((m = s.match(/^([a-z]{3,9})\.?\s+(\d{1,2}),?\s*(\d{4})?$/)) && monOf(m[1])) { mo = monOf(m[1]); d = +m[2]; y = m[3] ? +m[3] : schoolYear(mo, today); }
    else if ((m = s.match(/^(\d{1,2})\s+([a-z]{3,9})\.?,?\s*(\d{4})?$/)) && monOf(m[2])) { mo = monOf(m[2]); d = +m[1]; y = m[3] ? +m[3] : schoolYear(mo, today); }
    else return null;
    return validD(y, mo, d) ? isoD(y, mo, d) : null;
  }
  // returns {t:"HH:MM", assumed:"pm"|"am"|null} or null. noAmPm: "pm" (default, after school) or "am"
  function parseTime(v, noAmPm) {
    if (typeof v === "number") { if (v >= 0 && v < 1) { var mins = Math.round(v * 1440); return { t: pad(Math.floor(mins / 60) % 24) + ":" + pad(mins % 60), assumed: null }; } if (v > 1 && v < 80000 && v % 1) return parseTime(v % 1, noAmPm); if (v >= 1 && v <= 12 && v % 1 === 0) return parseTime(String(v), noAmPm); if (v >= 100 && v <= 2359) return parseTime(String(v), noAmPm); return null; }
    var s = String(v || "").trim().toLowerCase().replace(/\s+/g, ""); if (!s) return null;
    if (s === "noon") return { t: "12:00", assumed: null };
    var m = s.match(/^(\d{1,2})(?::?(\d{2}))?(a|p|am|pm|a\.m\.|p\.m\.)?$/); if (!m) return null;
    var h = +m[1], mi = m[2] ? +m[2] : 0, ap = m[3] ? m[3].charAt(0) : null, assumed = null;
    if (h > 23 || mi > 59) return null;
    if (ap) { if (h > 12 || h === 0) return null; h = h % 12 + (ap === "p" ? 12 : 0); }
    else if (h >= 13) { /* 24-hour */ }
    else if (h === 12) { /* noon hour */ }
    else if (h >= 1 && h <= 11) { var pm = noAmPm !== "am"; if (h >= 10 && noAmPm !== "pm-all") pm = false; if (pm) h += 12; assumed = pm ? "pm" : "am"; }
    return { t: pad(h) + ":" + pad(mi), assumed: assumed };
  }
  function parseRange(v, noAmPm) {
    var s = String(v || "").trim(); if (!s) return null;
    var m = s.toLowerCase().replace(/\s+/g, " ").match(/^(.+?)\s*(?:-|–|—|to|until|till)\s*(.+)$/); if (!m) return null;
    var a = m[1].trim(), b = m[2].trim(), sufB = (b.match(/(a|p)\.?m?\.?$/) || [])[0], sufA = (a.match(/(a|p)\.?m?\.?$/) || [])[0];
    if (sufB && !sufA) { var tryA = parseTime(a + sufB, noAmPm), endB = parseTime(b, noAmPm); if (tryA && endB && tryA.t < endB.t) return [tryA, endB]; }
    var x = parseTime(a, noAmPm), y = parseTime(b, noAmPm); if (!x || !y) return null;
    if (y.assumed && x.t > y.t && !x.assumed) { /* 11:00am-1:30 -> 1:30 pm */ }
    return [x, y];
  }
  const tmin = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  const FACMATCH = [["HS gym", /\b(hs|high ?school)\b.*\bgym\b|\bgym\b.*\b(hs|high ?school)\b|^hsg$/], ["GS gym", /\b(gs|grade ?school)\b.*\bgym\b|\bgym\b.*\b(gs|grade ?school)\b|^gsg$/], ["School field", /\bschool\b.*\bfield\b/], ["Park field", /\bpark\b/]];
  function guessLocation(v) { var s = norm(v); if (!s) return ""; for (var i = 0; i < FACMATCH.length; i++) if (FACMATCH[i][1].test(s)) return FACMATCH[i][0]; return null; } // null = needs the coach's choice
  function guessTeam(v, teams) { var s = norm(v); if (!s) return null; var ex = teams.find(t => norm(t) === s); if (ex) return ex; var part = teams.filter(t => norm(t).indexOf(s) >= 0 || s.indexOf(norm(t)) >= 0); return part.length === 1 ? part[0] : null; }

  // ---------- read every row (no checks against the live schedule here) ----------
  // ctx: {map, today:"YYYY-MM-DD", noAmPm, fixedTeam, teamMap:{raw:team|""}, locMap:{raw:"HS gym"|...|"Other"|""}, allowedTeams:[...], includePast}
  function readRows(rows, header, ctx) {
    var M = ctx.map, out = [];
    rows.forEach(function (r, i) {
      var rowNo = (ctx.firstRow || 1) + i, get = k => M[k] != null ? r[M[k]] : "", why = [], warn = [];
      if (!r.some(v => String(v).trim() !== "")) return;
      var date = parseDate(get("date"), ctx.today); if (!date) why.push(String(get("date")).trim() ? "couldn't read the date \"" + String(get("date")).trim() + "\"" : "no date");
      var st = null, en = null;
      if (M.start != null || M.end != null) { st = parseTime(get("start"), ctx.noAmPm); en = parseTime(get("end"), ctx.noAmPm);
        if (!st && M.start != null && typeof get("start") === "string") { var rr = parseRange(get("start"), ctx.noAmPm); if (rr) { st = rr[0]; en = en || rr[1]; } } }
      else if (M.time != null) { var rg = parseRange(get("time"), ctx.noAmPm); if (rg) { st = rg[0]; en = rg[1]; } else { st = parseTime(get("time"), ctx.noAmPm); } }
      if (!st) why.push("no start time I can read"); if (st && !en) why.push("no end time I can read");
      if (st && en && tmin(en.t) <= tmin(st.t)) why.push("the end time (" + en.t + ") isn't after the start (" + st.t + ")");
      if ((st && st.assumed) || (en && en.assumed)) warn.push("no AM/PM given, read as " + [st, en].filter(x => x && x.assumed).map(x => x.assumed.toUpperCase())[0]);
      var rawTeam = M.team != null ? String(get("team")).trim() : "", team = ctx.fixedTeam || (rawTeam ? (ctx.teamMap[rawTeam] != null ? ctx.teamMap[rawTeam] : null) : null);
      if (!team) why.push(rawTeam ? "\"" + rawTeam + "\" isn't one of your teams" : "no team");
      else if (ctx.allowedTeams && ctx.allowedTeams.indexOf(team) < 0 && !ctx.newTeamsOk) why.push(team + " isn't one of your teams");
      var rawLoc = M.location != null ? String(get("location")).trim() : "", facility = "", other = "";
      if (rawLoc) { var lm = ctx.locMap[rawLoc]; if (lm === "Other" || lm == null) { facility = "Other"; other = rawLoc; } else if (lm) facility = lm; }
      else warn.push("no location (shows as \"Location not set\")");
      if (date && date < ctx.today) { if (ctx.includePast) warn.push("this date has passed"); else why.push("the date has passed"); }
      var show = r.map(function (v, ci) { if (ci === M.date && typeof v === "number") { var dd = parseDate(v, ctx.today); return dd ? dd.slice(5).replace("-", "/") + "/" + dd.slice(2, 4) : v; } if (typeof v === "number" && v > 0 && v < 1) { var tt = parseTime(v, ctx.noAmPm); return tt ? tt.t : v; } return v; }).filter(function (v) { return String(v).trim(); }).join(" · ");
      out.push({ row: rowNo, raw: r, show: show, ok: !why.length, why: why, warn: warn, item: why.length ? null : { date: date, team: team, start: st.t, end: en.t, facility: facility, other: other, notes: M.notes != null ? String(get("notes")).trim().slice(0, 300) : "", cancelled: false } });
    });
    // the same practice twice in the file
    var seen = {}; out.forEach(o => { if (!o.ok) return; var k = o.item.date + "|" + o.item.team + "|" + o.item.start; if (seen[k]) { o.ok = false; o.why.push("same practice as row " + seen[k]); o.item = null; } else seen[k] = o.row; });
    return out;
  }
  function distinct(rows, col) { var s = {}; if (col == null) return []; rows.forEach(r => { var v = String(r[col] == null ? "" : r[col]).trim(); if (v) s[v] = (s[v] || 0) + 1; }); return Object.keys(s); }

  var api = { parseCSV: parseCSV, readXLSX: readXLSX, readFile: readFile, unzip: unzip, FIELDS: FIELDS, findHeader: findHeader, autoMap: autoMap, parseDate: parseDate, parseTime: parseTime, parseRange: parseRange, guessLocation: guessLocation, guessTeam: guessTeam, readRows: readRows, distinct: distinct, tmin: tmin };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ImportCore = api;
})(typeof window !== "undefined" ? window : this);
