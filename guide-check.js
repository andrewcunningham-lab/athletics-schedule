// node guide-check.js : every guide entry has a unique id, at least 5 ways of asking, and points at a button/page that exists.
const G = require("./guide.js"), fs = require("fs");
const html = ["index.html", "shell.js", "help.js"].map(f => fs.readFileSync(__dirname + "/" + f, "utf8")).join("\n"), bad = [], ids = new Set();
const has = id => new RegExp("id=[\"']" + id + "[\"']|\\.id\\s*=\\s*\"" + id + "\"").test(html);
G.entries.forEach(e => {
  if (ids.has(e.id)) bad.push("duplicate id " + e.id); ids.add(e.id);
  if ((e.asks || []).length < 5) bad.push(e.id + ": only " + (e.asks || []).length + " ways of asking (need 5+)");
  if (!e.answer) bad.push(e.id + ": no answer");
  const g = e.go || {}; ["click", "mode"].forEach(k => { if (g[k] && !has(g[k])) bad.push(e.id + ": button #" + g[k] + " not found"); });
  if (g.href && !fs.existsSync(__dirname + "/" + g.href.split("?")[0])) bad.push(e.id + ": page " + g.href + " not found");
  if (e.demo) [e.demo.at].concat(e.demo.pub ? [e.demo.pub.at] : []).forEach(a => { if (!a.split("|").some(q => { const m = q.match(/#([\w-]+)/); return m && has(m[1]); })) bad.push(e.id + ": tour target " + a + " not found"); });
});
console.log(G.entries.length + " entries, " + G.entries.reduce((s, e) => s + e.asks.length, 0) + " ways of asking, " + G.entries.filter(e => e.demo).length + " tour stops");
if (bad.length) { console.log(bad.join("\n")); process.exit(1); } console.log("guide OK");
