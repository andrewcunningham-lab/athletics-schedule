/**
 * Sandoval AD inbox sync (Andrew, Dec 21).
 * Every 5 minutes it copies a short summary of each thread in the ad@sandoval501.org inbox into the scheduler
 * (collection inboxMail), so Andrew and Ryan can claim an email, mark it waiting, link it to a game and leave a note.
 * The email itself stays in Gmail: only the subject, sender, date and the first 240 characters of the newest message
 * are copied, plus (Dec 22) each message's text for the scheduler's thread view. Nothing is sent, labeled, archived or deleted. It only reads.
 *
 * Setup (one time), signed in as ad@sandoval501.org:
 *  1. script.google.com -> New project. Name it "Sandoval AD inbox sync".
 *  2. Replace Code.gs with this file. Project Settings -> "Show appsscript.json", replace it with ad-inbox.appsscript.json.
 *  3. ad@sandoval501.org needs Editor access to both Firebase projects in PROJECTS (sandoval-schedule-dev and sandoval-schedule).
 *  4. Pick "setup" and click Run. Approve the permissions. This creates the 5-minute timer.
 *  5. Optional check: pick "preview" and click Run, then read the Execution log (writes nothing).
 */
var PROJECTS = ['sandoval-schedule-dev', 'sandoval-schedule'];   // dev for testing, live for after the merge
var DAYS_BACK = 30;
var MAX_THREADS = 150;
var SNIPPET = 240;

function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'sync') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sync').timeBased().everyMinutes(5).create();
  sync();
}
function preview() { run_(true); }
function sync() { run_(false); }

function run_(dry) {
  var threads = GmailApp.search('in:inbox newer_than:' + DAYS_BACK + 'd', 0, MAX_THREADS);
  // Gmail's own tabs (Dec 28): which threads Gmail sorted into Promotions, Social or Forums. The scheduler uses this to
  // hide bulk mail from the AD Inbox view. Nothing in Gmail changes.
  var cat = {};
  ['promotions', 'social', 'forums', 'updates'].forEach(function (c) {
    GmailApp.search('in:inbox category:' + c + ' newer_than:' + DAYS_BACK + 'd', 0, MAX_THREADS).forEach(function (x) { cat[x.getId()] = c; });
  });
  var now = new Date().toISOString(), seen = {};
  var rows = threads.map(function (t) {
    var msgs = t.getMessages(), last = msgs[msgs.length - 1], from = String(last.getFrom() || '');
    var m = from.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>/), name = m ? m[1].trim() : '', addr = (m ? m[2] : from).trim().toLowerCase();
    var body = String(last.getPlainBody() || '').replace(/\s+/g, ' ').trim();
    // Everyone outside Sandoval who wrote on the thread, newest first (Dec 22: our own reply is often the newest message).
    var ext = [];
    for (var i = msgs.length - 1; i >= 0 && ext.length < 5; i--) {
      var fm = String(msgs[i].getFrom() || ''), mm = fm.match(/<([^>]+)>/), e = (mm ? mm[1] : fm).trim().toLowerCase();
      if (e && !/@sandoval501\.org$/.test(e) && ext.indexOf(e) < 0) ext.push(e);
    }
    // The whole thread for the scheduler's email view (Andrew, Dec 22): each message's sender, date and text,
    // with the quoted earlier messages cut off so each one shows once. Newest 25 messages, 4,000 characters each.
    var thread = msgs.slice(-25).map(function (mg) {
      var f2 = String(mg.getFrom() || ''), m2 = f2.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>/);
      return { name: (m2 ? m2[1].trim() : '') || (m2 ? m2[2] : f2).trim(), email: (m2 ? m2[2] : f2).trim().toLowerCase(),
        date: mg.getDate().toISOString(), body: cleanBody_(mg.getPlainBody()).slice(0, 4000) };
    });
    seen[t.getId()] = true;
    return { id: t.getId(), data: {
      subject: String(t.getFirstMessageSubject() || '(no subject)').slice(0, 200),
      fromName: (name || addr).slice(0, 120), fromEmail: addr.slice(0, 200),
      date: last.getDate().toISOString(), snippet: body.slice(0, SNIPPET), count: msgs.length,
      extEmails: ext, thread: thread, cat: cat[t.getId()] || 'primary', listUnsub: !!String(last.getHeader('List-Unsubscribe') || ''), unread: t.isUnread(), inInbox: true, syncedAt: now } };
  });
  PROJECTS.forEach(function (p) {
    var base = 'https://firestore.googleapis.com/v1/projects/' + p + '/databases/(default)/documents';
    rows.forEach(function (r) {
      if (dry) { Logger.log(p + ' would save ' + r.id + ': ' + r.data.fromName + ' - ' + r.data.subject); return; }
      patch_(base + '/inboxMail/' + r.id, r.data);
    });
    // Threads that left the inbox (archived or deleted in Gmail) drop off the scheduler's list; claims and notes are kept.
    listInInbox_(base).forEach(function (id) {
      if (seen[id]) return;
      if (dry) { Logger.log(p + ' would mark ' + id + ' as out of the inbox'); return; }
      patch_(base + '/inboxMail/' + id, { inInbox: false, syncedAt: now });
    });
  });
  Logger.log('Threads in inbox: ' + rows.length);
}

// Drops the quoted earlier messages ("On Tue, Dec 22 ... wrote:" and "> " lines) and extra blank lines.
function cleanBody_(t) {
  var lines = String(t || '').replace(/\r/g, '').split('\n'), out = [];
  for (var i = 0; i < lines.length; i++) {
    var l = lines[i], two = l + ' ' + (lines[i + 1] || '');
    if (/^\s*On .*wrote:\s*$/.test(l) || /^\s*On .*wrote:\s*$/.test(two) || /^-{2,}\s*Original Message/i.test(l) || /^_{5,}/.test(l)) break;
    if (/^\s*>/.test(l)) continue;
    out.push(l);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ---- Firestore REST (ad@'s own access to the Firebase project). Only the synced fields are written,
// so claims, waiting dates, game links and notes made in the scheduler are never overwritten. ----
function patch_(url, data) {
  var keys = Object.keys(data), f = {};
  keys.forEach(function (k) { f[k] = enc_(data[k]); });
  var mask = keys.map(function (k) { return 'updateMask.fieldPaths=' + encodeURIComponent(k); }).join('&');
  call_('patch', url + '?' + mask, { fields: f });
}
function listInInbox_(base) {
  var r = call_('post', base + ':runQuery', { structuredQuery: { from: [{ collectionId: 'inboxMail' }],
    where: { fieldFilter: { field: { fieldPath: 'inInbox' }, op: 'EQUAL', value: { booleanValue: true } } }, limit: 500 } }) || [];
  return r.filter(function (x) { return x.document; }).map(function (x) { return x.document.name.split('/').pop(); });
}
function call_(method, url, body) {
  var res = UrlFetchApp.fetch(url, { method: method, contentType: 'application/json', payload: body ? JSON.stringify(body) : undefined,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (res.getResponseCode() === 404) return null;
  if (res.getResponseCode() >= 300) throw new Error('Firestore ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 300));
  return JSON.parse(res.getContentText());
}
function enc_(v) {
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc_) } };
  if (v && typeof v === 'object') { var mf = {}; Object.keys(v).forEach(function (k) { mf[k] = enc_(v[k]); }); return { mapValue: { fields: mf } }; }
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return { integerValue: String(Math.round(v)) };
  return { stringValue: String(v == null ? '' : v) };
}
