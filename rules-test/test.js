// Firestore rules tests (change history, AD-only deletes). Run: firebase emulators:exec --only firestore "node test.js"
const fs = require("fs");
const { initializeTestEnvironment, assertSucceeds, assertFails } = require("@firebase/rules-unit-testing");
const { doc, setDoc, getDoc, getDocs, deleteDoc, updateDoc, writeBatch, collection, serverTimestamp, Timestamp } = require("firebase/firestore");
const AD = "ad@sandoval501.org", COACH = "coach@sandoval501.org", EV = "jh@sandoval501.org", OTHER = "x@sandoval501.org";
let pass = 0, fail = 0;
async function t(name, p) { try { await p; pass++; console.log("ok  ", name); } catch (e) { fail++; console.log("FAIL", name, e && e.message); } }
(async () => {
  const env = await initializeTestEnvironment({ projectId: "demo-rules", firestore: { rules: fs.readFileSync("../firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
  await env.withSecurityRulesDisabled(async c => { const db = c.firestore();
    await setDoc(doc(db, "coaches", COACH), { teams: ["JH Girls Basketball"], games: true, name: "Coach C" });
    await setDoc(doc(db, "coaches", EV), { teams: [], role: "events", name: "Events Editor" });
    await setDoc(doc(db, "games", "g1"), { date: "2026-12-20", time: "6:00 PM", team: "JH Girls Basketball", ha: "H", opp: "Odin" });
    await setDoc(doc(db, "events", "e1"), { title: "Concert", date: "2026-12-20", allDay: true });
  });
  let ANON; const anonFs = () => ANON || (ANON = env.unauthenticatedContext().firestore());
  const as = e => env.authenticatedContext(e.split("@")[0], { email: e, email_verified: true }).firestore();
  const log = (db, col, id, action, by) => { const r = doc(collection(db, "changeLog")); return { r, d: { at: serverTimestamp(), by, byName: "N", col, docId: id, action, before: null, after: null, what: "w" } }; };
  // --- coach game edit
  { const db = as(COACH); const l = log(db, "games", "g1", "edit", COACH); const b = writeBatch(db); b.set(l.r, l.d); b.set(doc(db, "games", "g1"), { date: "2026-12-20", time: "7:00 PM", team: "JH Girls Basketball", ha: "H", opp: "Odin", logId: l.r.id }); await t("coach edits game WITH log", b.commit()); }
  { const db = as(COACH); await t("coach edits game WITHOUT log is refused", assertFails(setDoc(doc(db, "games", "g1"), { date: "2026-12-20", time: "8:00 PM", team: "JH Girls Basketball", ha: "H", opp: "Odin" }))); }
  { const db = as(COACH); await t("coach reusing an old logId is refused", assertFails(updateDoc(doc(db, "games", "g1"), { time: "9:00 PM" }))); }
  { const db = as(COACH); const l = log(db, "games", "OTHERDOC", "edit", COACH); const b = writeBatch(db); b.set(l.r, l.d); b.set(doc(db, "games", "g1"), { date: "2026-12-20", time: "8:00 PM", team: "JH Girls Basketball", ha: "H", opp: "Odin", logId: l.r.id }); await t("log for a different doc is refused", assertFails(b.commit())); }
  { const db = as(COACH); const r = doc(collection(db, "games")); const l = log(db, "games", r.id, "add", COACH); const b = writeBatch(db); b.set(l.r, l.d); b.set(r, { date: "2026-12-21", time: "6:00 PM", team: "JH Girls Basketball", ha: "H", opp: "Webber", logId: l.r.id }); await t("coach adds game WITH log", b.commit()); }
  { const db = as(COACH); await t("coach can't delete a game", assertFails(deleteDoc(doc(db, "games", "g1")))); }
  { const db = as(COACH); const l = log(db, "games", "g1", "edit", COACH); const b = writeBatch(db); b.set(l.r, l.d); b.update(doc(db, "games", "g1"), { depart: "3:15 PM", logId: l.r.id }); await t("coach sets bus time WITH log", b.commit()); }
  // --- events
  { const db = as(EV); const r = doc(collection(db, "events")); const l = log(db, "events", r.id, "add", EV); const b = writeBatch(db); b.set(l.r, l.d); b.set(r, { title: "Book Fair", date: "2026-12-22", allDay: true, logId: l.r.id }); await t("events editor adds event WITH log", b.commit()); }
  { const db = as(EV); await t("events editor adds event WITHOUT log is refused", assertFails(setDoc(doc(collection(db, "events")), { title: "Sneaky", date: "2026-12-22" }))); }
  { const db = as(EV); const l = log(db, "events", "e1", "edit", EV); const b = writeBatch(db); b.set(l.r, l.d); b.set(doc(db, "events", "e1"), { title: "Concert (moved)", logId: l.r.id }, { merge: true }); await t("events editor edits event WITH log", b.commit()); }
  { const db = as(EV); await t("events editor can't delete an event", assertFails(deleteDoc(doc(db, "events", "e1")))); }
  { const db = as(EV); const l = log(db, "events", "e1", "delete", EV); const b = writeBatch(db); b.set(l.r, l.d); b.delete(doc(db, "events", "e1")); await t("events editor can't delete even with a log", assertFails(b.commit())); }
  // --- changeLog itself
  { const db = as(EV); const l = log(db, "events", "e1", "edit", COACH); await t("can't write a log entry in someone else's name", assertFails(setDoc(l.r, l.d))); }
  { const db = as(EV); await t("non-AD can't read the history", assertFails(getDoc(doc(db, "changeLog", "anything")))); }
  { const db = as(AD); let id; await env.withSecurityRulesDisabled(async c => { const r = doc(collection(c.firestore(), "changeLog")); id = r.id; await setDoc(r, { at: new Date(), by: COACH, byName: "N", col: "games", docId: "g1", action: "edit", before: null, after: null, what: "w" }); });
    await t("AD reads the history", assertSucceeds(getDoc(doc(db, "changeLog", id)))); await t("even the AD can't erase an entry", assertFails(deleteDoc(doc(db, "changeLog", id)))); await t("nobody can edit an entry", assertFails(updateDoc(doc(db, "changeLog", id), { what: "x" }))); }
  // --- AD
  { const db = as(AD); await t("AD deletes an event", assertSucceeds(deleteDoc(doc(db, "events", "e1")))); await t("AD deletes a game", assertSucceeds(deleteDoc(doc(db, "games", "g1")))); }
  // --- practices unchanged
  { const db = as(COACH); await t("coach still adds a practice with no log", assertSucceeds(setDoc(doc(db, "practices", "p1"), { team: "JH Girls Basketball", date: "2026-12-22", start: "15:30", end: "17:00" }))); await t("coach still deletes own practice", assertSucceeds(deleteDoc(doc(db, "practices", "p1")))); }
  { const db = as(OTHER); await t("stranger can't add a game", assertFails(setDoc(doc(db, "games", "g9"), { team: "JH Girls Basketball", ha: "H" }))); }
  // --- school logos waiting for approval (Andrew, Dec 31)
  { const img = "data:image/png;base64,iVBORw0KGgo=";
    await t("AD adds a found logo as waiting", assertSucceeds(setDoc(doc(as(AD), "logoCandidates", "odin"), { school: "Odin", image: img, status: "waiting" })));
    await t("AD approves it", assertSucceeds(updateDoc(doc(as(AD), "logoCandidates", "odin"), { status: "approved" })));
    await t("a made-up status is refused", assertFails(updateDoc(doc(as(AD), "logoCandidates", "odin"), { status: "live" })));
    await t("a huge picture is refused", assertFails(setDoc(doc(as(AD), "logoCandidates", "big"), { school: "Big", image: "x".repeat(60001), status: "waiting" })));
    await t("a coach can't see the waiting logos", assertFails(getDoc(doc(as(COACH), "logoCandidates", "odin"))));
    await t("a coach can't add one", assertFails(setDoc(doc(as(COACH), "logoCandidates", "x"), { school: "X", image: img })));
    await t("a visitor can't see them", assertFails(getDoc(doc(anonFs(), "logoCandidates", "odin")))); }
  // --- team and opponent names: 80 characters at most (Andrew, Dec 31)
  { const db = as(AD); const n80 = "Saint Elizabeth Ann Seton Catholic School and Mount Vernon Christian Academy Co-op".padEnd(80, ".").slice(0, 80), n81 = n80 + "x";
    if (n80.length !== 80 || n81.length !== 81) throw new Error("test names are the wrong length");
    await t("an 80-character opponent is fine", assertSucceeds(setDoc(doc(db, "games", "len1"), { date: "2027-01-08", team: "HS Boys Basketball", ha: "A", opp: n80 })));
    await t("an 81-character opponent is refused", assertFails(setDoc(doc(db, "games", "len2"), { date: "2027-01-08", team: "HS Boys Basketball", ha: "A", opp: n81 })));
    await t("an 81-character team name is refused", assertFails(setDoc(doc(db, "games", "len3"), { date: "2027-01-08", team: n81, ha: "H", opp: "Odin" })));
    await t("a name that isn't text is refused", assertFails(setDoc(doc(db, "games", "len4"), { date: "2027-01-08", team: "HS Boys Basketball", ha: "H", opp: 42 })));
    await t("changing to an 81-character name is refused", assertFails(updateDoc(doc(db, "games", "len1"), { opp: n81 })));
    await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), "games", "old1"), { date: "2027-01-09", team: "HS Boys Basketball", ha: "A", opp: n81 + "yy" }); });
    await t("an older game with a long name can still get a new time", assertSucceeds(updateDoc(doc(db, "games", "old1"), { time: "7:00 PM" }))); }
  // --- Administration tier (Dec 19): principals view officials and behavior reports, read only
  { const PR = "principal@sandoval501.org";
    await env.withSecurityRulesDisabled(async c => { const db = c.firestore();
      await setDoc(doc(db, "coaches", PR), { teams: [], role: "admin", name: "Principal" });
      await setDoc(doc(db, "refAssign", "g1"), { slots: [] }); await setDoc(doc(db, "refs", "r1"), { name: "Ref" });
      await setDoc(doc(db, "reports", "rb"), { kind: "behavior", by: COACH, team: "JH Girls Basketball", status: "open" });
      await setDoc(doc(db, "reports", "rm"), { kind: "medical", by: COACH, team: "JH Girls Basketball", status: "open" }); });
    const db = as(PR);
    await t("principal reads officials assignments", assertSucceeds(getDoc(doc(db, "refAssign", "g1"))));
    await t("principal reads the officials list", assertSucceeds(getDoc(doc(db, "refs", "r1"))));
    await t("principal can't change officials", assertFails(setDoc(doc(db, "refAssign", "g1"), { slots: [1] })));
    await t("principal reads a behavior report", assertSucceeds(getDoc(doc(db, "reports", "rb"))));
    await t("principal reads a medical report", assertSucceeds(getDoc(doc(db, "reports", "rm"))));
    await t("principal can't mark a report reviewed", assertFails(updateDoc(doc(db, "reports", "rb"), { status: "reviewed" })));
    await t("principal can't edit a game", assertFails(updateDoc(doc(db, "games", "g1"), { time: "1:00 PM" })));
    await t("stranger still can't read officials", assertFails(getDoc(doc(as(OTHER), "refAssign", "g1")))); }
  // --- Personal AD sign-ins (Dec 21): Andrew and Ryan act as ADs; others don't
  { await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), "games", "pg1"), { date: "2027-01-05", team: "HS Boys Basketball", ha: "H", opp: "Odin" }); });
    for (const em of ["andrew.cunningham@sandoval501.org", "ryan.hargis@sandoval501.org"]) {
      await t(em + " edits a game", assertSucceeds(updateDoc(doc(as(em), "games", "pg1"), { time: "6:00 PM" })));
      await t(em + " reads officials", assertSucceeds(getDoc(doc(as(em), "refAssign", "g1"))));
    }
    await t("ad@ still edits a game", assertSucceeds(updateDoc(doc(as(AD), "games", "pg1"), { time: "6:30 PM" })));
    await t("a look-alike address can't edit", assertFails(updateDoc(doc(as("andrew.cunningham@sandoval501.org.evil.com"), "games", "pg1"), { time: "1:00 PM" }))); }
  // --- AD inbox (Dec 21)
  { await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), "inboxMail", "t1"), { subject: "Volleyball 9/1", fromEmail: "x@salem.org", inInbox: true }); });
    const A = as("ryan.hargis@sandoval501.org");
    await t("AD reads the inbox", assertSucceeds(getDoc(doc(A, "inboxMail", "t1"))));
    await t("AD claims an email", assertSucceeds(updateDoc(doc(A, "inboxMail", "t1"), { claimedBy: "ryan.hargis@sandoval501.org", claimedAt: 1 })));
    await t("AD can't change the email itself", assertFails(updateDoc(doc(A, "inboxMail", "t1"), { subject: "changed" })));
    await t("AD can't create inbox items", assertFails(setDoc(doc(A, "inboxMail", "t2"), { subject: "fake" })));
    await t("AD can't delete inbox items", assertFails(deleteDoc(doc(A, "inboxMail", "t1"))));
    await t("coach can't read the inbox", assertFails(getDoc(doc(as(COACH), "inboxMail", "t1"))));
    await t("principal can't read the inbox", assertFails(getDoc(doc(as("principal@sandoval501.org"), "inboxMail", "t1")))); }
  // --- inbox game suggestions (Dec 22)
  { const A = as(AD);
    await t("AD hides a suggestion", assertSucceeds(updateDoc(doc(A, "inboxMail", "t1"), { noSugg: ["g1"] })));
    await t("AD remembers a sender's school", assertSucceeds(setDoc(doc(A, "inboxSenders", "coach@salem.org"), { school: "Salem", by: AD, at: 1 })));
    await t("Ryan reads remembered senders", assertSucceeds(getDoc(doc(as("ryan.hargis@sandoval501.org"), "inboxSenders", "coach@salem.org"))));
    await t("coach can't read remembered senders", assertFails(getDoc(doc(as(COACH), "inboxSenders", "coach@salem.org"))));
    await t("coach can't add a remembered sender", assertFails(setDoc(doc(as(COACH), "inboxSenders", "x@y.org"), { school: "X" }))); }
  // --- Handbooks (Dec 28)
  { const PAR = "parent.person@gmail.com", pa = env.authenticatedContext("par1", { email: PAR, email_verified: true }).firestore();
    await t("AD loads a policy", assertSucceeds(setDoc(doc(as(AD), "hbDocs", "hb-01"), { title: "Physicals", version: 1, body: "x", appliesTo: ["athletes"] })));
    await t("AD saves the handbook", assertSucceeds(setDoc(doc(as("ryan.hargis@sandoval501.org"), "handbooks", "athletic-2026-27"), { title: "Sandoval Athletic Handbook", sections: [] })));
    await t("anyone reads the handbook", assertSucceeds(getDoc(doc(anonFs(), "hbDocs", "hb-01"))));
    await t("coach can't edit a policy", assertFails(updateDoc(doc(as(COACH), "hbDocs", "hb-01"), { body: "changed" })));
    await t("AD archives a version", assertSucceeds(setDoc(doc(as(AD), "hbDocVersions", "hb-01_v1"), { docId: "hb-01", version: 1, body: "x" })));
    await t("nobody changes an archived version", assertFails(updateDoc(doc(as(AD), "hbDocVersions", "hb-01_v1"), { body: "y" })));
    await t("parent saves own confirmations", assertSucceeds(setDoc(doc(pa, "hbReaders", "par1"), { email: PAR, name: "Pat Parent", role: "parent", athlete: "Sam", confirms: { "hb-01": { v: 1, at: "t" } }, updatedAt: "t" })));
    await t("parent can't write someone else's record", assertFails(setDoc(doc(pa, "hbReaders", "other"), { email: PAR, name: "X", role: "parent", confirms: {} })));
    await t("parent can't use someone else's email", assertFails(setDoc(doc(pa, "hbReaders", "par1"), { email: "x@y.org", name: "X", role: "parent", confirms: {} })));
    await t("parent can't claim to be a coach", assertFails(setDoc(doc(pa, "hbReaders", "par1"), { email: PAR, name: "X", role: "coach", confirms: {} })));
    await t("a listed coach can confirm as a coach", assertSucceeds(setDoc(doc(as(COACH), "hbReaders", "coach"), { email: COACH, name: "C", role: "coach", confirms: {} })));
    await t("extra fields are refused", assertFails(setDoc(doc(pa, "hbReaders", "par1"), { email: PAR, name: "X", role: "parent", confirms: {}, isAD: true })));
    await t("AD reads everyone's confirmations", assertSucceeds(getDoc(doc(as(AD), "hbReaders", "par1"))));
    await t("coach can't read a parent's confirmations", assertFails(getDoc(doc(as(COACH), "hbReaders", "par1")))); }
  // --- Sign (Dec 28)
  { const T = "Abc123Abc123Abc123Abc123Abc123ab", T2 = "Zyx987Zyx987Zyx987Zyx987Zyx987zy", T3 = "Qwe456Qwe456Qwe456Qwe456Qwe456qw", A = as(AD), anon = anonFs();
    const base = { packetTitle: "Forms", docs: [{ id: "hb-54", version: 1, title: "Agreement", body: "x" }], fingerprint: "f1", signerName: "Pat", signerEmail: "pat@gmail.com", role: "parent", status: "sent", sentBy: AD };
    const later = Timestamp.fromMillis(Date.now() + 86400000), past = Timestamp.fromMillis(Date.now() - 1000);
    await t("AD makes a signing link", assertSucceeds(setDoc(doc(A, "signReqs", T), Object.assign({}, base, { sentAt: serverTimestamp(), expiresAt: later }))));
    await t("coach can't make a signing link", assertFails(setDoc(doc(as(COACH), "signReqs", T2), Object.assign({}, base, { sentAt: serverTimestamp(), expiresAt: later }))));
    await t("AD can't make a short, guessable link", assertFails(setDoc(doc(A, "signReqs", "short"), Object.assign({}, base, { sentAt: serverTimestamp(), expiresAt: later }))));
    await t("signer opens their link", assertSucceeds(getDoc(doc(anon, "signReqs", T))));
    await t("nobody but the ADs can list links", assertFails(getDocs(collection(anon, "signReqs"))));
    await t("AD lists links", assertSucceeds(getDocs(collection(A, "signReqs"))));
    await t("signer marks it opened with server time", assertSucceeds(updateDoc(doc(anon, "signReqs", T), { status: "opened", openedAt: serverTimestamp() })));
    const sig = { method: "drawn", name: "Pat Parent", image: "data:image/png;base64,AAAA" };
    await t("signer can't sign with a different fingerprint", assertFails(updateDoc(doc(anon, "signReqs", T), { status: "signed", signedAt: serverTimestamp(), consent: true, signature: sig, fingerprintSeen: "other" })));
    await t("signer can't sign without consent", assertFails(updateDoc(doc(anon, "signReqs", T), { status: "signed", signedAt: serverTimestamp(), consent: false, signature: sig, fingerprintSeen: "f1" })));
    await t("signer can't pick their own signing time", assertFails(updateDoc(doc(anon, "signReqs", T), { status: "signed", signedAt: Timestamp.fromMillis(1), consent: true, signature: sig, fingerprintSeen: "f1" })));
    await t("signer can't change who it's for", assertFails(updateDoc(doc(anon, "signReqs", T), { status: "signed", signedAt: serverTimestamp(), consent: true, signature: sig, fingerprintSeen: "f1", signerEmail: "x@y.org" })));
    await t("signer signs", assertSucceeds(updateDoc(doc(anon, "signReqs", T), { status: "signed", signedAt: serverTimestamp(), consent: true, signature: sig, fingerprintSeen: "f1", acks: { "hb-54": true }, fields: { athlete: "Sam" }, ip: "203.0.113.5", ua: "test" })));
    await t("a signed request can't be changed", assertFails(updateDoc(doc(anon, "signReqs", T), { status: "declined", declinedAt: serverTimestamp(), declineReason: "no" })));
    await t("AD can't void a signed request", assertFails(updateDoc(doc(A, "signReqs", T), { status: "voided", voidedAt: serverTimestamp(), voidedBy: AD })));
    await t("nobody deletes a signing record", assertFails(deleteDoc(doc(A, "signReqs", T))));
    await env.withSecurityRulesDisabled(async c => { const db = c.firestore(); await setDoc(doc(db, "signReqs", T2), Object.assign({}, base, { sentAt: new Date(), expiresAt: past })); await setDoc(doc(db, "signReqs", T3), Object.assign({}, base, { sentAt: new Date(), expiresAt: later })); });
    await t("an expired link can't be signed", assertFails(updateDoc(doc(anon, "signReqs", T2), { status: "signed", signedAt: serverTimestamp(), consent: true, signature: sig, fingerprintSeen: "f1" })));
    await t("signer declines with a reason", assertSucceeds(updateDoc(doc(anon, "signReqs", T3), { status: "declined", declinedAt: serverTimestamp(), declineReason: "Wrong student" })));
    await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), "signReqs", T3), Object.assign({}, base, { sentAt: new Date(), expiresAt: later })); });
    await t("AD voids an unsigned link", assertSucceeds(updateDoc(doc(A, "signReqs", T3), { status: "voided", voidedAt: serverTimestamp(), voidedBy: AD })));
    await t("a voided link can't be signed", assertFails(updateDoc(doc(anon, "signReqs", T3), { status: "signed", signedAt: serverTimestamp(), consent: true, signature: sig, fingerprintSeen: "f1" })));
    await t("signer can't read packets", assertFails(getDoc(doc(anon, "signPackets", "p1")))); }
  // --- Concessions register (Dec 30): coaches + ADs; items never deleted; nights only close; movement log append-only
  { const C = as(COACH), A = as(AD), X = as(OTHER), E = as(EV);
    const item = by => ({ name: "Hot dog", price: 200, icon: "x", img: "", active: true, order: 0, updatedBy: by, updatedAt: serverTimestamp() });
    await t("coach adds a concessions item", assertSucceeds(setDoc(doc(C, "cxItems", "i1"), item(COACH))));
    await t("AD edits an item", assertSucceeds(setDoc(doc(A, "cxItems", "i1"), Object.assign(item(AD), { price: 250 }))));
    await t("nobody deletes an item", assertFails(deleteDoc(doc(A, "cxItems", "i1"))));
    await t("item with a zero price is refused", assertFails(setDoc(doc(C, "cxItems", "i2"), Object.assign(item(COACH), { price: 0 }))));
    await t("stranger can't read items", assertFails(getDoc(doc(X, "cxItems", "i1"))));
    await t("events editor (no teams) can't run the stand", assertFails(getDoc(doc(E, "cxItems", "i1"))));
    await t("signed-out visitor can't read items", assertFails(getDoc(doc(anonFs(), "cxItems", "i1"))));
    const night = by => ({ status: "open", label: "Test", stand: "Main", gameIds: [], date: "2026-12-30", float: 5000, startStock: { i1: 40 }, openedBy: by, openedAtMs: 1, openedAt: serverTimestamp(), device: "d" });
    await t("coach opens a night", assertSucceeds(setDoc(doc(C, "cxNights", "n1"), night(COACH))));
    await t("can't open a night in someone else's name", assertFails(setDoc(doc(C, "cxNights", "n2"), night(AD))));
    const mv = (o) => Object.assign({ nightId: "n1", by: COACH, device: "d", clientAt: 1, at: serverTimestamp(), amount: 0, saleId: "", itemId: "i1", itemName: "Hot dog" }, o);
    await t("coach logs a sale", assertSucceeds(setDoc(doc(C, "cxMoves", "m1"), mv({ type: "sale", qty: -2, amount: 500, price: 250, saleId: "s1" }))));
    await t("a sale must take stock out and take money in", assertFails(setDoc(doc(C, "cxMoves", "m2"), mv({ type: "sale", qty: 2, amount: 500 }))));
    await t("waste with money is refused", assertFails(setDoc(doc(C, "cxMoves", "m3"), mv({ type: "waste", qty: -1, amount: 250 }))));
    await t("coach logs a restock", assertSucceeds(setDoc(doc(C, "cxMoves", "m4"), mv({ type: "restock", qty: 12 }))));
    await t("coach logs a count correction", assertSucceeds(setDoc(doc(C, "cxMoves", "m5"), mv({ type: "correction", qty: -1, note: "Close-out count" }))));
    await t("a movement can't be edited", assertFails(updateDoc(doc(C, "cxMoves", "m1"), { qty: -1 })));
    await t("even the AD can't delete a movement", assertFails(deleteDoc(doc(A, "cxMoves", "m1"))));
    await t("can't log a movement in someone else's name", assertFails(setDoc(doc(C, "cxMoves", "m6"), mv({ type: "restock", qty: 1, by: AD }))));
    await t("can't log to a night that doesn't exist", assertFails(setDoc(doc(C, "cxMoves", "m7"), mv({ type: "restock", qty: 1, nightId: "nope" }))));
    await t("night can't be changed except to close it", assertFails(updateDoc(doc(C, "cxNights", "n1"), { float: 0 })));
    await t("coach closes the night", assertSucceeds(updateDoc(doc(C, "cxNights", "n1"), { status: "closed", close: { closedBy: COACH, countedCash: 5500 }, closedAt: serverTimestamp() })));
    await t("a closed night can't be reopened or changed", assertFails(updateDoc(doc(A, "cxNights", "n1"), { status: "open" })));
    await t("no sales on a closed night", assertFails(setDoc(doc(C, "cxMoves", "m8"), mv({ type: "sale", qty: -1, amount: 250 }))));
    await t("stranger can't log a movement", assertFails(setDoc(doc(X, "cxMoves", "m9"), mv({ type: "restock", qty: 1, by: OTHER })))); }
  // --- Hall pass pilot (Dec 30): coaches + ADs; rosters/sessions never deleted; in/out log append-only
  { const C = as(COACH), A = as(AD), X = as(OTHER);
    const roster = by => ({ name: "Practice roster 1", practice: true, students: [{ code: "1101", name: "Test Student 01", grade: "" }], owner: by, updatedBy: by, updatedAt: serverTimestamp() });
    await t("coach makes a practice roster", assertSucceeds(setDoc(doc(C, "hpRosters", "r1"), roster(COACH))));
    await t("roster can't be saved in someone else's name", assertFails(setDoc(doc(C, "hpRosters", "r2"), roster(AD))));
    await t("nobody deletes a roster", assertFails(deleteDoc(doc(A, "hpRosters", "r1"))));
    await t("stranger can't read rosters", assertFails(getDoc(doc(X, "hpRosters", "r1"))));
    await t("signed-out visitor can't read rosters", assertFails(getDoc(doc(anonFs(), "hpRosters", "r1"))));
    const sess = by => ({ name: "3rd period", kind: "class", rosterId: "r1", policy: { maxOut: 2 }, owner: by, updatedBy: by, createdAtMs: 1, updatedAt: serverTimestamp(), archived: false });
    await t("coach makes a session", assertSucceeds(setDoc(doc(C, "hpSessions", "s1"), sess(COACH))));
    await t("session kind must be class, game or bus", assertFails(setDoc(doc(C, "hpSessions", "s2"), Object.assign(sess(COACH), { kind: "party" }))));
    const ev = o => Object.assign({ sessionId: "s1", rosterId: "r1", by: COACH, device: "d", atMs: 1, at: serverTimestamp(), code: "1101", name: "Test Student 01" }, o);
    await t("door logs a student out", assertSucceeds(setDoc(doc(C, "hpEvents", "e1"), ev({ type: "out", dest: "Bathroom" }))));
    await t("door logs the student back", assertSucceeds(setDoc(doc(C, "hpEvents", "e2"), ev({ type: "in" }))));
    await t("a pass event can't be edited", assertFails(updateDoc(doc(C, "hpEvents", "e1"), { dest: "Office" })));
    await t("even the AD can't delete a pass event", assertFails(deleteDoc(doc(A, "hpEvents", "e1"))));
    await t("pass event in someone else's name is refused", assertFails(setDoc(doc(C, "hpEvents", "e3"), ev({ type: "out", by: AD }))));
    await t("pass event for a session that doesn't exist is refused", assertFails(setDoc(doc(C, "hpEvents", "e4"), ev({ type: "out", sessionId: "nope" }))));
    await t("stranger can't log a pass", assertFails(setDoc(doc(X, "hpEvents", "e5"), ev({ type: "out", by: OTHER }))));
    const live = by => ({ out: { "1101": { name: "Test Student 01", room: "s1", dest: "Bathroom", outAt: 1 } }, updatedBy: by, updatedAt: serverTimestamp() });
    await t("door updates the shared who's-out list", assertSucceeds(setDoc(doc(C, "hpLive", "state"), live(COACH))));
    await t("only the one shared list exists", assertFails(setDoc(doc(C, "hpLive", "other"), live(COACH))));
    await t("shared list can't be saved in someone else's name", assertFails(setDoc(doc(C, "hpLive", "state"), live(AD))));
    await t("stranger can't read the shared list", assertFails(getDoc(doc(X, "hpLive", "state"))));
    await t("nobody deletes the shared list", assertFails(deleteDoc(doc(A, "hpLive", "state"))));
    const bp = by => ({ rules: [{ label: "HS boys", level: "HS", gender: "M", grade: "", dest: "", from: "", to: "", max: 1 }], updatedBy: by, updatedAt: serverTimestamp() });
    await t("coach sets building-wide limits", assertSucceeds(setDoc(doc(C, "hpPolicy", "building"), bp(COACH))));
    await t("stranger can't change building limits", assertFails(setDoc(doc(X, "hpPolicy", "building"), bp(OTHER))));
    const al = (by, o) => Object.assign({ on: true, to: ["office@example.org"], longMin: 15, daily: false, dailyAt: "15:30", updatedBy: by, updatedAt: serverTimestamp() }, o);
    await t("staff turn on email alerts", assertSucceeds(setDoc(doc(C, "hpPolicy", "alerts"), al(COACH))));
    await t("alert list is capped at 20 addresses", assertFails(setDoc(doc(C, "hpPolicy", "alerts"), al(COACH, { to: Array(21).fill("a@example.org") }))));
    await t("alert time must be at least a minute", assertFails(setDoc(doc(C, "hpPolicy", "alerts"), al(COACH, { longMin: 0 }))));
    await t("no other policy docs", assertFails(setDoc(doc(C, "hpPolicy", "other"), al(COACH))));
    await t("stranger can't change email alerts", assertFails(setDoc(doc(X, "hpPolicy", "alerts"), al(OTHER))));
    await t("staff read the sent-alerts log", assertSucceeds(getDoc(doc(C, "hpAlerts", "a1"))));
    await t("nobody in the app writes the sent-alerts log", assertFails(setDoc(doc(A, "hpAlerts", "a1"), { what: "x", sentAtMs: 1 })));
    await t("stranger can't read the sent-alerts log", assertFails(getDoc(doc(X, "hpAlerts", "a1")))); }
  // --- Shot form pilot (Dec 30): practice athletes only; sessions keep stats + form notes; nothing deleted
  { const C = as(COACH), A = as(AD), X = as(OTHER);
    const at = (by, o) => Object.assign({ name: "Practice Shooter 1", practice: true, owner: by, updatedBy: by, createdAtMs: 1, updatedAt: serverTimestamp(), archived: false }, o);
    await t("coach adds a practice athlete", assertSucceeds(setDoc(doc(C, "cvAthletes", "p1"), at(COACH))));
    await t("athlete must be marked practice during the pilot", assertFails(setDoc(doc(C, "cvAthletes", "p2"), at(COACH, { practice: false }))));
    await t("athlete can't be added in someone else's name", assertFails(setDoc(doc(C, "cvAthletes", "p3"), at(AD))));
    await t("nobody deletes an athlete", assertFails(deleteDoc(doc(A, "cvAthletes", "p1"))));
    await t("stranger can't read athletes", assertFails(getDoc(doc(X, "cvAthletes", "p1"))));
    const ss = (by, o) => Object.assign({ athleteId: "p1", mode: "shootaround", view: "side", rimSet: true, shots: [{ t: 1.6, hand: "R", auto: "made", made: true, cp: {} }], owner: by, updatedBy: by, createdAtMs: 1, updatedAt: serverTimestamp(), archived: false }, o);
    await t("coach saves a session", assertSucceeds(setDoc(doc(C, "cvSessions", "s1"), ss(COACH))));
    await t("session for an athlete that doesn't exist is refused", assertFails(setDoc(doc(C, "cvSessions", "s2"), ss(COACH, { athleteId: "nope" }))));
    await t("session is capped at 200 shots", assertFails(setDoc(doc(C, "cvSessions", "s3"), ss(COACH, { shots: Array(201).fill({ t: 1 }) }))));
    await t("AD fixes a make/miss", assertSucceeds(updateDoc(doc(A, "cvSessions", "s1"), { shots: [{ t: 1.6, made: false }], updatedBy: AD })));
    await t("session can't be moved to another athlete", assertFails(updateDoc(doc(A, "cvSessions", "s1"), { athleteId: "p9", updatedBy: AD })));
    await t("nobody deletes a session", assertFails(deleteDoc(doc(A, "cvSessions", "s1"))));
    await t("stranger can't read sessions", assertFails(getDoc(doc(X, "cvSessions", "s1")))); }
  // --- Assistant (Dec 31): misses list + action log; uploads go through the normal practice rules
  { const C = as(COACH), A = as(AD), X = as(OTHER);
    const mi = (by, o) => Object.assign({ q: "where do i put practices", kind: "unanswered", best: null, picked: null, role: "coach", by, atMs: 1, at: serverTimestamp(), smart: true, gv: "x" }, o);
    await t("coach's unanswered question is logged", assertSucceeds(setDoc(doc(C, "helpMisses", "m1"), mi(COACH))));
    await t("anyone signed in can log their own", assertSucceeds(setDoc(doc(X, "helpMisses", "m2"), mi(OTHER, { kind: "complaint" }))));
    await t("can't log in someone else's name", assertFails(setDoc(doc(C, "helpMisses", "m3"), mi(AD))));
    await t("signed-out visitors can't log", assertFails(setDoc(doc(anonFs(), "helpMisses", "m4"), mi(""))));
    await t("question capped at 300 characters", assertFails(setDoc(doc(C, "helpMisses", "m5"), mi(COACH, { q: "x".repeat(301) }))));
    await t("unknown kind refused", assertFails(setDoc(doc(C, "helpMisses", "m6"), mi(COACH, { kind: "other" }))));
    await t("AD reads the misses list", assertSucceeds(getDoc(doc(A, "helpMisses", "m1"))));
    await t("coach can't read the misses list", assertFails(getDoc(doc(C, "helpMisses", "m1"))));
    await t("nobody edits a miss", assertFails(updateDoc(doc(A, "helpMisses", "m1"), { q: "changed" })));
    await t("nobody deletes a miss", assertFails(deleteDoc(doc(A, "helpMisses", "m1"))));
    const al = (by, o) => Object.assign({ by, action: "import-practices", batch: "b1", count: 2, what: "Added 2 practices", atMs: 1, at: serverTimestamp() }, o);
    await t("coach's upload is logged", assertSucceeds(setDoc(doc(C, "agentLog", "a1"), al(COACH))));
    await t("action log can't be written in someone else's name", assertFails(setDoc(doc(C, "agentLog", "a2"), al(AD))));
    await t("unknown action refused", assertFails(setDoc(doc(C, "agentLog", "a3"), al(COACH, { action: "send-email" }))));
    await t("AD reads the action log", assertSucceeds(getDoc(doc(A, "agentLog", "a1"))));
    await t("coach can't read the action log", assertFails(getDoc(doc(C, "agentLog", "a1"))));
    await t("nobody erases the action log", assertFails(deleteDoc(doc(A, "agentLog", "a1"))));
    const pr = (team, o) => Object.assign({ date: "2027-01-05", team, start: "15:30", end: "17:30", facility: "HS gym", other: "", notes: "", cancelled: false, series: "", importBatch: "b1", createdBy: COACH, createdAt: 1 }, o);
    await t("coach's upload adds a practice for their own team", assertSucceeds(setDoc(doc(C, "practices", "up1"), pr("JH Girls Basketball"))));
    await t("upload can't add another team's practice", assertFails(setDoc(doc(C, "practices", "up2"), pr("Varsity Boys Basketball"))));
    await t("coach can undo their own upload (delete)", assertSucceeds(deleteDoc(doc(C, "practices", "up1")))); }
  await env.cleanup(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
