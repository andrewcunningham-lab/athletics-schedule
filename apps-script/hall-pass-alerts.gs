/**
 * Sandoval hall pass email alerts (pilot, Dec 30, 2026).
 * Every minute it looks at the hall pass's shared "who's out" list. When a student has been out longer than the
 * alert time set in Hall pass -> Email alerts, everyone on that list gets one email about that trip, so someone can
 * go check. If "summary of the day" is on, it also sends one summary email a day at the time set there.
 * Every email it sends is written to the hpAlerts collection, which the hall pass shows under Email alerts -> Sent alerts.
 * Nothing is sent while alerts are turned off or no addresses are listed; both are set in the hall pass, not here.
 *
 * PILOT: this points at the DEV project (practice roster only). Change PROJECT only when Andrew says to go live.
 *
 * Setup (one time), signed in as the Google account the alert emails should come from:
 *  1. script.google.com -> New project. Name it "Sandoval hall pass alerts".
 *  2. Replace Code.gs with this file. Project Settings -> "Show appsscript.json", replace it with hall-pass-alerts.appsscript.json.
 *  3. That account needs access to the Firebase project named in PROJECT (Firebase console -> Project settings ->
 *     Users and permissions -> add it as Editor), unless it already owns the project.
 *  4. In the editor, pick the function "setup" and click Run. Approve the permissions. This creates the one-minute timer.
 *  5. Optional check: pick "preview" and click Run, then open Execution log to see what it would send right now (sends nothing).
 */
var PROJECT = 'sandoval-schedule-dev';
var TZ = 'America/Chicago';
var BASE = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents';
var NAME = 'Sandoval Hall Pass';

function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'run') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('run').timeBased().everyMinutes(1).create();
  Logger.log('Timer set: run() every minute.');
}
function run() { work(false); }
function preview() { work(true); }

function work(dry) {
  var cfg = val(get('hpPolicy/alerts')) || {};
  if (!cfg.on || !cfg.to || !cfg.to.length) { if (dry) Logger.log('Alerts are off or have no addresses. Nothing to send.'); return; }
  var now = Date.now(), longMin = Math.max(1, Number(cfg.longMin) || 15);
  var out = (val(get('hpLive/state')) || {}).out || {};
  Object.keys(out).forEach(function (code) {
    var t = out[code], m = Math.floor((now - Number(t.outAt)) / 60000);
    if (m < longMin) return;
    var id = 'long_' + code + '_' + t.outAt;
    if (get('hpAlerts/' + id)) return; // already emailed about this trip
    var subject = 'Hall pass: ' + t.name + ' has been out ' + m + ' minutes';
    var body = t.name + ' (#' + code + ') has been out of ' + (t.roomName || 'class') + ' for ' + m + ' minutes.\n\n' +
      'Where: ' + (t.dest || '-') + '\nLeft at: ' + time(t.outAt) + '\nLet out by: ' + (t.by || '-') + '\n\n' +
      'This email goes out once per trip, when it passes ' + longMin + ' minutes.\n' + NAME;
    if (dry) { Logger.log('Would send to ' + cfg.to.join(', ') + ': ' + subject); return; }
    MailApp.sendEmail({ to: cfg.to.join(','), subject: subject, body: body, name: NAME });
    put('hpAlerts/' + id, { kind: 'long', code: code, what: subject, to: cfg.to, sentAtMs: now });
  });
  if (cfg.daily && cfg.dailyAt) {
    var day = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'), hhmm = Utilities.formatDate(new Date(), TZ, 'HH:mm'), id2 = 'daily_' + day;
    if (hhmm >= cfg.dailyAt && !get('hpAlerts/' + id2)) {
      var start = startOfToday(), trips = tripsSince(start), long = trips.filter(function (x) { return x.min != null && x.min >= longMin; });
      var subject2 = 'Hall pass summary for ' + Utilities.formatDate(new Date(), TZ, 'EEE M/d') + ': ' + trips.length + ' passes, ' + long.length + ' long';
      var lines = trips.map(function (x) { return time(x.outAt) + '  ' + x.name + ' (#' + x.code + ')  ' + (x.room || '') + '  ' + (x.dest || '') + '  ' + (x.min == null ? 'still out' : x.min + ' min') + (x.min != null && x.min >= longMin ? '  LONG' : ''); });
      var body2 = trips.length + ' hall passes today, ' + long.length + ' over ' + longMin + ' minutes.\n\n' + (lines.join('\n') || 'No passes today.') + '\n\n' + NAME;
      if (dry) { Logger.log('Would send the daily summary: ' + subject2); return; }
      MailApp.sendEmail({ to: cfg.to.join(','), subject: subject2, body: body2, name: NAME });
      put('hpAlerts/' + id2, { kind: 'daily', what: subject2, to: cfg.to, sentAtMs: Date.now() });
    }
  }
}

// trips from the append-only log: an "out" paired with the next "in" for the same student in the same room
function tripsSince(ms) {
  var rooms = {};
  (list('hpSessions') || []).forEach(function (d) { rooms[d.id] = d.data.name; });
  var res = UrlFetchApp.fetch(BASE + ':runQuery', { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'hpEvents' }], where: { fieldFilter: { field: { fieldPath: 'atMs' }, op: 'GREATER_THAN_OR_EQUAL', value: { integerValue: String(ms) } } } } }) });
  var ev = JSON.parse(res.getContentText()).filter(function (r) { return r.document; }).map(function (r) { return val(r.document); })
    .sort(function (a, b) { return a.atMs - b.atMs; });
  var open = {}, trips = [];
  ev.forEach(function (e) { var k = e.sessionId + '|' + e.code;
    if (e.type === 'out') { var t = { code: e.code, name: e.name, dest: e.dest, room: rooms[e.sessionId] || '', outAt: e.atMs, min: null }; trips.push(t); open[k] = t; }
    else if (e.type === 'in' && open[k]) { open[k].min = Math.floor((e.atMs - open[k].outAt) / 60000); delete open[k]; } });
  return trips;
}

// ---- Firestore REST helpers ----
function req(method, path, body) {
  var o = { method: method, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } };
  if (body) { o.contentType = 'application/json'; o.payload = JSON.stringify(body); }
  var r = UrlFetchApp.fetch(BASE + '/' + path, o);
  if (r.getResponseCode() === 404) return null;
  if (r.getResponseCode() >= 300) throw new Error(path + ': ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 300));
  return JSON.parse(r.getContentText());
}
function get(path) { return req('get', path); }
function put(path, obj) { return req('patch', path, { fields: enc(obj).mapValue.fields }); }
function list(col) { var r = req('get', col + '?pageSize=300'); return ((r && r.documents) || []).map(function (d) { return { id: d.name.split('/').pop(), data: val(d) }; }); }
function val(doc) { return doc && doc.fields ? dec({ mapValue: { fields: doc.fields } }) : null; }
function dec(v) {
  if ('stringValue' in v) return v.stringValue; if ('integerValue' in v) return Number(v.integerValue); if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue; if ('nullValue' in v) return null; if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
  if ('mapValue' in v) { var o = {}, f = v.mapValue.fields || {}; Object.keys(f).forEach(function (k) { o[k] = dec(f[k]); }); return o; }
  return null;
}
function enc(x) {
  if (x === null || x === undefined) return { nullValue: null };
  if (Array.isArray(x)) return { arrayValue: { values: x.map(enc) } };
  if (typeof x === 'number') return Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x };
  if (typeof x === 'boolean') return { booleanValue: x };
  if (typeof x === 'object') { var f = {}; Object.keys(x).forEach(function (k) { f[k] = enc(x[k]); }); return { mapValue: { fields: f } }; }
  return { stringValue: String(x) };
}
function time(ms) { return Utilities.formatDate(new Date(Number(ms)), TZ, 'h:mm a'); }
function startOfToday() { var s = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); return new Date(s + 'T00:00:00' + Utilities.formatDate(new Date(), TZ, 'XXX')).getTime(); }
