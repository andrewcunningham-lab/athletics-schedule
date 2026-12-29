/* AD Inbox rework (Andrew, Dec 28, 2026): "These should link to the games themselves without my input and junk email
   that isn't going to be useful within the scheduler should filter out."
   Pure logic (also run by node in the tests):
   - classify(): keep or filter. Conservative: a thread is filtered only when it looks automated or bulk AND nothing ties
     it to a game or to a person the scheduler knows. When in doubt it stays.
   - match(): scores every game near the email's date against what the thread itself says (game code, sender, opponent,
     sport, level, boys/girls, dates like "12/22", "Tuesday", "tonight") and links it automatically only when one game is
     clearly ahead. */
(function(root){
"use strict";
const lc=s=>String(s||"").toLowerCase();
const norm=s=>lc(s).replace(/[’']/g,"").replace(/[^a-z0-9]+/g," ").trim();
const STAFF=/@sandoval501\.org$/i, ADS=/^(ad|andrew\.cunningham|ryan\.hargis)@sandoval501\.org$/i;
// Senders and domains that always stay: the state associations and the officials' assigning service.
const ALWAYS=/@(ihsa\.org|iesa\.org|sijhsaa\.(com|org)|nfhs\.org)$/i;
const AUTO_LOCAL=/^(no-?reply|do-?not-?reply|donotreply|notifications?|notify|mailer-daemon|postmaster|marketing|news(letter)?s?|updates?|promo(tions)?|deals|offers|info|hello|hi|team|support|alerts?|digest|listadmin|reply|bounce[s]?|campaign|email|mail)([+._-].*)?$/i;
const BULK_HOST=/(^|\.)(ccsend\.com|constantcontact\.com|mailchimp(app)?\.com|mcsv\.net|list-manage\.com|sendgrid\.net|hubspot(email)?\.(com|net)|hs-email\.com|klaviyo(mail)?\.com|mailgun\.org|sparkpostmail\.com|amazonses\.com|exacttarget\.com|substack\.com|beehiiv\.com|convertkit\.com|e\.?mail\.[a-z0-9-]+\.[a-z]+|mail\.[a-z0-9-]+\.[a-z]+|email\.[a-z0-9-]+\.[a-z]+|news\.[a-z0-9-]+\.[a-z]+|updates\.[a-z0-9-]+\.[a-z]+|fans\.[a-z0-9-]+\.[a-z]+)$/i;
const BULK_CATS=["promotions","social","forums"];
function addrsOf(x){ const out=[]; const add=e=>{ e=lc(e).trim(); if(e&&out.indexOf(e)<0)out.push(e); };
  add(x.fromEmail); (x.extEmails||[]).forEach(add); (x.thread||[]).forEach(m=>add(m.email)); return out; }
function automated(addr){ const [local,dom]=lc(addr).split("@"); return !!(dom&&(AUTO_LOCAL.test(local)||BULK_HOST.test(dom))); }
// ctx.known(addr) -> true when the address belongs to a school on the Schools list, an official, a coach, a worker or a
// sender an AD linked before. ctx.linked -> the thread is linked (by hand or automatically) to a game.
function classify(x,ctx){
  ctx=ctx||{};
  if(x.keep)return {keep:true,why:"You chose to keep it"};
  if(x.gameId||ctx.linked)return {keep:true,why:"Linked to a game"};
  const addrs=addrsOf(x), outside=addrs.filter(a=>!ADS.test(a));
  if((x.thread||[]).some(m=>ADS.test(lc(m.email))))return {keep:true,why:"You or Ryan replied on this thread"};
  if(outside.some(a=>ctx.known&&ctx.known(a)))return {keep:true,why:"From someone the scheduler knows"};
  if(outside.some(a=>ALWAYS.test(a)))return {keep:true,why:"From IHSA, IESA, SIJHSAA or NFHS"};
  if(outside.some(a=>STAFF.test(a)&&!automated(a)))return {keep:true,why:"From Sandoval staff"};
  if(ctx.gameTalk)return {keep:true,why:"Mentions a team and a game day"};
  const auto=outside.length&&outside.every(automated), bulk=!!x.listUnsub, cat=BULK_CATS.indexOf(lc(x.cat))>=0;
  if(auto||bulk||cat)return {keep:false,why:auto?"Sent from an automated address":bulk?"Bulk mail with an unsubscribe link":"Gmail sorted it into "+x.cat};
  return {keep:true,why:"Looks like a person wrote it"};
}

// ---------- game matching ----------
const SPORTS=[["basketball",/\b(basketball|bball|bb|hoops)\b/],["volleyball",/\b(volleyball|vball|vb)\b/],["baseball",/\bbaseball\b/],["softball",/\bsoftball\b/],
  ["golf",/\bgolf\b/],["track",/\btrack\b/],["cheer",/\bcheer(leading)?\b/],["scholar bowl",/\bscholar bowl\b/],["bowling",/\bbowling\b/]];
const MONTHS=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
const DAYS=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
function iso(d){ return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function plus(d,n){ const x=new Date(d); x.setDate(x.getDate()+n); return x; }
// Dates the text mentions, as yyyy-mm-dd, read against the day the email was sent.
function datesIn(text,sent){
  const t=lc(text), out=new Set(), base=new Date(sent.getFullYear(),sent.getMonth(),sent.getDate());
  const nextYr=/\bnext (year|season|fall|spring|winter|summer)\b/.test(t);
  const yr=(m,d)=>{ let y=base.getFullYear(); const c=new Date(y,m,d); if(nextYr){ if(c<=plus(base,60))y++; } else if(c<plus(base,-120))y++; else if(c>plus(base,240))y--; return new Date(y,m,d); };
  (t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g)||[]).forEach(s=>{ const p=s.split("/").map(Number); if(p[0]>=1&&p[0]<=12&&p[1]>=1&&p[1]<=31)out.add(iso(p[2]?new Date(p[2]<100?2000+p[2]:p[2],p[0]-1,p[1]):yr(p[0]-1,p[1]))); });
  const mre=new RegExp("\\b("+MONTHS.join("|")+")[a-z]*\\.?\\s+(\\d{1,2})(st|nd|rd|th)?\\b","g"); let m;
  while((m=mre.exec(t)))out.add(iso(yr(MONTHS.indexOf(m[1]),Number(m[2]))));
  if(/\b(tonight|today|this evening|this afternoon)\b/.test(t))out.add(iso(base));
  if(/\btomorrow\b/.test(t))out.add(iso(plus(base,1)));
  DAYS.forEach((dn,i)=>{ if(new RegExp("\\b"+dn+"s?\\b").test(t)){ let k=(i-base.getDay()+7)%7; if(new RegExp("\\bnext\\s+"+dn).test(t)&&k<7)k+=k===0?7:0; out.add(iso(plus(base,k))); } });
  return Array.from(out);
}
function teamBits(team){ const t=lc(team); return {sport:(SPORTS.find(s=>t.indexOf(s[0])>=0)||[null])[0],
  level:/jr\.? high|junior high|\bjh\b/.test(t)?"jh":/\bhs\b|high school|varsity/.test(t)?"hs":null, gender:/\bboys?\b/.test(t)?"boys":/\bgirls?\b/.test(t)?"girls":null}; }
function textBits(t){ return {sports:SPORTS.filter(s=>s[1].test(t)).map(s=>s[0]), jh:/\b(jh|jr\.? ?high|junior high|grade school|middle school|7th|8th)\b/.test(t), hs:/\b(hs|high school|varsity|jv|fs|freshman|sophomore)\b/.test(t),
  boys:/\b(boys?|men'?s)\b/.test(t), girls:/\b(girls?|lady|ladies|women'?s)\b/.test(t)}; }
// Only a game with at least one strong tie (code, opponent, sender, official, worker, coach or date) counts; sport,
// level and boys/girls words only help choose between games.
// Opponent names to look for: the game's opponent without "(V/JV)" or "Tournament", plus the school's aliases.
function oppNames(g,schoolFor){ const base=norm(String(g.opp||"").replace(/\(.*?\)/g," ").replace(/\b(tournament|tourney|shootout|classic|invitational|multi day|lutheran|co op|coop)\b/ig," "));
  const out=[]; const add=s=>{ s=norm(s); if(s.length>=3&&out.indexOf(s)<0)out.push(s); }; add(base);
  const sc=schoolFor&&schoolFor(g.opp); if(sc){ add(sc.name); (sc.aliases||[]).forEach(add); } return out; }
// opts: {games, sent(Date), schoolFor(opp), senderSchools:[names], officialGames:[ids], coachTeams:[teams], workerGames:[ids], codes:[6-char prefixes]}
function match(x,opts){
  const sent=opts.sent||new Date(x.date||Date.now());
  const text=lc([x.subject,x.snippet].concat((x.thread||[]).map(m=>String(m.body||"").slice(0,3000))).join("\n"));
  const words=" "+norm(text)+" ", tb=textBits(text), dates=datesIn(text,sent);
  const lo=iso(plus(sent,-7)), hi=iso(plus(sent,60)), sentIso=iso(sent);
  const senderOpp=(opts.senderSchools||[]).map(norm);
  const EVW=(text.match(/\b(shootout|tournament|tourney|classic|invitational)\b/g)||[]).map(w=>w==='tourney'?'tournament':w);
  const scored=(opts.games||[]).filter(g=>g&&!g.cancelled&&(g.date>=lo&&g.date<=hi||dates.indexOf(g.date)>=0)).map(g=>{
    let s=0, strong=0; const why=[]; const bits=teamBits(g.team), names=oppNames(g,opts.schoolFor);
    if((opts.codes||[]).indexOf(String(g.id).slice(0,6))>=0){ s+=10; strong++; why.push("game code in the subject"); }
    if(names.some(n=>words.indexOf(" "+n+" ")>=0)){ s+=3; strong++; why.push("names "+g.opp); }
    if(senderOpp.length&&names.some(n=>senderOpp.indexOf(n)>=0)){ s+=3; strong++; why.push("sent by "+g.opp); }
    if((opts.officialGames||[]).indexOf(g.id)>=0){ s+=3; strong++; why.push("an official assigned to it"); }
    if((opts.workerGames||[]).indexOf(g.id)>=0){ s+=2; strong++; why.push("a worker signed up for it"); }
    if((opts.coachTeams||[]).indexOf(g.team)>=0){ s+=2; strong++; why.push("the "+g.team+" coach"); }
    if(bits.sport&&tb.sports.length){ if(tb.sports.indexOf(bits.sport)>=0){ s+=2; why.push(bits.sport); } else s-=3; }
    if(bits.level==="jh"&&tb.jh&&!tb.hs||bits.level==="hs"&&tb.hs&&!tb.jh){ s+=1; why.push(bits.level==="jh"?"junior high":"high school"); } else if(bits.level==="jh"&&tb.hs&&!tb.jh||bits.level==="hs"&&tb.jh&&!tb.hs)s-=2;
    if(bits.gender&&(tb.boys!==tb.girls)){ if(tb[bits.gender]){ s+=1; why.push(bits.gender); } else s-=2; }
    const gt=lc(g.opp+" "+g.team).replace(/tourney/g,"tournament"), ev=EVW.find(w=>gt.indexOf(w)>=0);
    if(ev){ s+=4; strong++; why.push("mentions the "+ev); }
    if(dates.length){ if(dates.indexOf(g.date)>=0){ s+=3; strong++; why.push("the date"); }
      // the email names a date and this game isn't on it: who sent it isn't enough on its own (a game code or the opponent's name still is)
      else { s-=3; if(!why.some(w=>/^(game code|names )/.test(w)))strong=0; } }
    return {game:g,score:s,why:why,strong:strong,future:g.date>=sentIso};
  }).filter(c=>c.score>0&&c.strong>0).sort((a,b)=>b.score-a.score||(a.future===b.future?a.game.date.localeCompare(b.game.date):a.future?-1:1));
  const top=scored[0], second=scored[1];
  const sure=!!(top&&top.score>=5&&(!second||top.score-second.score>=2));
  const notOn=!top&&EVW.length&&dates.length?{what:EVW[0],date:dates[0]}:null;
  return {top:top||null,auto:sure?top:null,candidates:scored.slice(0,3),dates:dates,gameTalk:!!((tb.sports.length||EVW.length)&&dates.length),notOn:notOn};
}
const api={classify,match,datesIn,teamBits,automated,addrsOf};
if(typeof module!=="undefined"&&module.exports)module.exports=api; else root.InboxMatch=api;
})(typeof window!=="undefined"?window:globalThis);
