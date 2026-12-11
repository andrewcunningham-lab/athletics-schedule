/* Game finances (AD only): gate and concessions takes per home game, concession supply runs, and profit/loss.
   Decisions (Andrew, Dec 11, 2026):
   - Each home game records a starting and ending cash box for the gate and for concessions. Take = end - start.
   - Concession supplies are bought in bulk runs. Each run covers the home games from its date until the next run, and
     its cost is split across those games by each game's share of concession sales (evenly if none sold).
   - Per game: gate + concessions - officials - workers - share of supplies. Officials and worker pay come from the
     Spending page's existing per-game crew costs.
   - Views: each game can be opened for its full breakdown; totals by month, by school year, and by team for the season.
   - Only ad@ enters or sees any of this (Firestore rules: gameMoney and concBuys are AD-only).
   Firestore: gameMoney/{gameId} {gateStart, gateEnd, concStart, concEnd, offPaid (cents; offPaid = officials actually paid, replaces the standard rate for that game), note, by, at};
              concBuys/{id} {date, store, cents, note, by, at}.
*/
(function(root){
"use strict";
let ctx=null;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const C=n=>ctx.fdb.collection(n);
const cents=v=>{ const t=String(v==null?"":v).replace(/[$,\s]/g,""); if(t==="")return null; const n=Number(t); return isFinite(n)?Math.round(n*100):NaN; };
const dollars=c=>c==null?"":(c/100).toFixed(2);
const money=c=>{ const n=Math.round(c||0)/100, s=Math.abs(n).toLocaleString("en-US",{style:"currency",currency:"USD"}); return n<0?"−"+s:s; };
const net=c=>`<span class="fin-net ${c<0?"neg":"pos"}">${c<0?"▼ Loss ":"▲ "}${money(c)}</span>`;
const take=(a,b)=>(a!=null&&b!=null)?b-a:null;
const MN=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const fmtD=d=>{ const x=new Date(d+"T12:00:00"); return ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][x.getDay()]+" "+(x.getMonth()+1)+"/"+x.getDate()+"/"+String(x.getFullYear()).slice(2); };

let state={games:[],money:{},buys:[],open:null,filter:null,y:0};

// Spread each supply run's cost over the home games from its date until the next run, by concessions sales.
function allocate(games,buys,money){
  const share={}, src={}, unalloc=[];
  const runs=buys.slice().sort((a,b)=>a.date.localeCompare(b.date)||String(a.id).localeCompare(String(b.id)));
  runs.forEach((r,i)=>{
    const end=runs[i+1]?runs[i+1].date:"9999-12-31";
    const gs=games.filter(g=>g.date>=r.date&&g.date<end);
    if(!gs.length){ unalloc.push(r); return; }
    const sales=gs.map(g=>{ const m=money[g.id]||{}; return Math.max(0,take(m.concStart,m.concEnd)||0); }), tot=sales.reduce((a,b)=>a+b,0);
    let left=r.cents;
    gs.forEach((g,k)=>{ const part=k===gs.length-1?left:Math.round(tot?r.cents*sales[k]/tot:r.cents/gs.length); left-=part;
      share[g.id]=(share[g.id]||0)+part; (src[g.id]=src[g.id]||[]).push({run:r,part}); });
  });
  return {share,src,unalloc};
}

function rowsFor(){
  const {share,src,unalloc}=allocate(state.games,state.buys,state.money);
  const rows=state.games.map(g=>{ const m=state.money[g.id]||{};
    const gate=take(m.gateStart,m.gateEnd), conc=take(m.concStart,m.concEnd), sup=share[g.id]||0;
    const oAct=typeof m.offPaid==="number", o=oAct?m.offPaid:g.o*100;
    return {g,m,gate,conc,o,oAct,oStd:g.o*100,w:g.w*100,sup,src:src[g.id]||[],entered:gate!=null||conc!=null,
      net:(gate||0)+(conc||0)-o-g.w*100-sup}; });
  return {rows,unalloc};
}
// Totals count only games whose money has been entered, so a game with no counts yet doesn't show up as a loss.
function sum(rows){ const t={games:rows.length,entered:0,gate:0,conc:0,o:0,w:0,sup:0,net:0};
  rows.forEach(r=>{ if(!r.entered)return; t.entered++; t.gate+=r.gate||0; t.conc+=r.conc||0; t.o+=r.o; t.w+=r.w; t.sup+=r.sup; t.net+=r.net; }); return t; }
const totCells=t=>`<td class="n" data-label="Gate">${money(t.gate)}</td><td class="n" data-label="Concessions">${money(t.conc)}</td><td class="n" data-label="Supplies">${money(t.sup)}</td><td class="n" data-label="Officials">${money(t.o)}</td><td class="n" data-label="Workers">${money(t.w)}</td><td class="n" data-label="Net">${t.entered?net(t.net):"—"}</td>`;
const totHead=first=>`<thead><tr><th>${first}</th><th class="n">Games entered</th><th class="n">Gate</th><th class="n">Concessions</th><th class="n">Supplies</th><th class="n">Officials</th><th class="n">Workers</th><th class="n">Net</th></tr></thead>`;

function render(){
  const box=$("finBody"); if(!box)return;
  const {rows,unalloc}=rowsFor(), all=sum(rows);
  const f=state.filter, shown=rows.filter(r=>!f||(f.kind==="team"?r.g.team===f.v:r.g.date.slice(0,7)===f.v));
  const byTeam={}, byMonth={}; rows.forEach(r=>{ (byTeam[r.g.team]=byTeam[r.g.team]||[]).push(r); (byMonth[r.g.date.slice(0,7)]=byMonth[r.g.date.slice(0,7)]||[]).push(r); });
  const losing=rows.filter(r=>r.entered&&r.net<0).length;
  box.innerHTML=`
  <div class="spstats fin-stats">
    <div class="spstat"><div class="k">Gate</div><div class="v">${money(all.gate)}</div></div>
    <div class="spstat"><div class="k">Concessions</div><div class="v">${money(all.conc)}</div></div>
    <div class="spstat"><div class="k">Supplies</div><div class="v">${money(all.sup)}</div></div>
    <div class="spstat"><div class="k">Officials + workers</div><div class="v">${money(all.o+all.w)}</div></div>
    <div class="spstat"><div class="k">Net, school year</div><div class="v">${all.entered?`<span class="fin-net ${all.net<0?"neg":"pos"}">${all.net<0?"▼ ":"▲ "}${money(all.net)}</span>`:"—"}</div></div>
    <div class="spstat"><div class="k">Games entered</div><div class="v">${all.entered} of ${all.games}</div></div>
  </div>
  ${losing?`<p class="fin-flag">▼ ${losing} game${losing>1?"s":""} with money entered lost money this school year.</p>`:""}
  <div class="sph">By team, this season</div>
  <div class="list"><table class="sptab fin-tab">${totHead("Team")}<tbody>${Object.entries(byTeam).sort((a,b)=>sum(a[1]).net-sum(b[1]).net).map(([t,rs])=>{ const s=sum(rs); return `<tr class="fin-click${f&&f.kind==="team"&&f.v===t?" on":""}" data-ft="${esc(t)}"><td>${esc(t)}</td><td class="n" data-label="Games entered">${s.entered} of ${s.games}</td>${totCells(s)}</tr>`; }).join("")}
    <tr class="tot"><td>School year total</td><td class="n" data-label="Games entered">${all.entered} of ${all.games}</td>${totCells(all)}</tr></tbody></table></div>
  <div class="sph">By month</div>
  <div class="list"><table class="sptab fin-tab">${totHead("Month")}<tbody>${Object.keys(byMonth).sort().map(k=>{ const s=sum(byMonth[k]), d=new Date(k+"-01T12:00:00"); return `<tr class="fin-click${f&&f.kind==="month"&&f.v===k?" on":""}" data-fm="${k}"><td>${MN[d.getMonth()]} ${d.getFullYear()}</td><td class="n" data-label="Games entered">${s.entered} of ${s.games}</td>${totCells(s)}</tr>`; }).join("")}</tbody></table></div>
  <div class="sph">By game${f?`: ${esc(f.kind==="team"?f.v:(()=>{const d=new Date(f.v+"-01T12:00:00");return MN[d.getMonth()]+" "+d.getFullYear();})())} <button class="btn fin-clear" id="finClear" type="button">Show all games</button>`:""}</div>
  <p class="small muted" style="margin:0 0 6px">Click a game to see its breakdown and enter its cash box counts. Totals above count only games with money entered.</p>
  <div class="list"><table class="sptab fin-tab"><thead><tr><th>Game</th><th class="n">Gate</th><th class="n">Concessions</th><th class="n">Supplies</th><th class="n">Officials</th><th class="n">Workers</th><th class="n">Net</th></tr></thead><tbody>${shown.map(r=>`
    <tr class="fin-click${state.open===r.g.id?" on":""}" data-fg="${esc(r.g.id)}"><td><b>${esc(fmtD(r.g.date))}</b> ${esc(r.g.team)} vs ${esc(r.g.opp||"")}${r.entered?"":' <span class="fin-tag">Not entered</span>'}</td>
      <td class="n" data-label="Gate">${r.gate==null?"—":money(r.gate)}</td><td class="n" data-label="Concessions">${r.conc==null?"—":money(r.conc)}</td><td class="n" data-label="Supplies">${money(r.sup)}</td><td class="n" data-label="Officials">${money(r.o)}${r.oAct?' <span class="fin-tag">actual</span>':""}</td><td class="n" data-label="Workers">${money(r.w)}</td><td class="n" data-label="Net">${r.entered?net(r.net):"—"}</td></tr>
    ${state.open===r.g.id?`<tr class="fin-detail"><td colspan="7">${detail(r)}</td></tr>`:""}`).join("")||'<tr><td colspan="7" class="small muted">No home games.</td></tr>'}</tbody></table></div>
  <div class="sph">Concession supply runs</div>
  <p class="small muted" style="margin:0 0 6px">Each run's cost is spread over the home games from its date until the next run, by each game's concessions sales (evenly if none are entered yet).</p>
  <div class="fin-buyform">
    <label><span class="lbl">Date</span><input type="date" id="fb-date"></label>
    <label><span class="lbl">Store</span><input id="fb-store" maxlength="60" placeholder="Sam's Club"></label>
    <label><span class="lbl">Amount ($)</span><input id="fb-amt" inputmode="decimal" placeholder="0.00"></label>
    <label class="grow"><span class="lbl">Note</span><input id="fb-note" maxlength="140" placeholder="Optional"></label>
    <button class="btn primary" id="fb-add" type="button">Add run</button>
  </div>
  <p class="err" id="fb-err"></p>
  <div class="list"><table class="sptab"><thead><tr><th>Date</th><th>Store</th><th class="n">Amount</th><th>Note</th><th></th></tr></thead><tbody>${state.buys.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(b=>`<tr><td>${esc(fmtD(b.date))}</td><td>${esc(b.store||"")}</td><td class="n" data-label="Amount">${money(b.cents)}</td><td>${esc(b.note||"")}${unalloc.includes(b)?' <span class="fin-tag">No home games after it yet</span>':""}</td><td><button class="btn fin-del" data-fbdel="${esc(b.id)}" type="button">Delete</button></td></tr>`).join("")||'<tr><td colspan="5" class="small muted">No supply runs entered yet.</td></tr>'}</tbody></table></div>`;
}

function detail(r){
  const m=r.m;
  const inp=(k,l)=>`<label><span class="lbl">${l}</span><input data-fk="${k}" inputmode="decimal" value="${esc(dollars(m[k]))}" placeholder="0.00"></label>`;
  return `<div class="fin-det">
    <div class="fin-detcols">
      <div><div class="fin-dh">Gate cash box</div><div class="fin-inrow">${inp("gateStart","Start ($)")}${inp("gateEnd","End ($)")}</div><div class="small">Take: <b>${r.gate==null?"—":money(r.gate)}</b></div></div>
      <div><div class="fin-dh">Concessions cash box</div><div class="fin-inrow">${inp("concStart","Start ($)")}${inp("concEnd","End ($)")}</div><div class="small">Take: <b>${r.conc==null?"—":money(r.conc)}</b></div>
        <div class="fin-dh" style="margin-top:12px">Officials actually paid</div><div class="fin-inrow"><label><span class="lbl">Total ($)</span><input data-fk="offPaid" inputmode="decimal" value="${esc(dollars(m.offPaid))}" placeholder="${esc(dollars(r.oStd))}"></label></div><div class="small muted">Leave blank to use the standard rate (${money(r.oStd)}).</div></div>
      <div><div class="fin-dh">Breakdown</div>
        <table class="fin-mini"><tbody>
          <tr><td>Gate take</td><td class="n">${money(r.gate||0)}</td></tr>
          <tr><td>Concessions take</td><td class="n">${money(r.conc||0)}</td></tr>
          <tr><td>Concession supplies (share)</td><td class="n">−${money(r.sup)}</td></tr>
          <tr><td>Officials ${r.oAct?"(actual paid)":"(standard rate)"}</td><td class="n">−${money(r.o)}</td></tr>
          <tr><td>Workers</td><td class="n">−${money(r.w)}</td></tr>
          <tr class="tot"><td>Net for this game</td><td class="n">${net(r.net)}</td></tr>
        </tbody></table>
        ${r.src.length?`<div class="small muted">Supplies from: ${r.src.map(s=>esc(fmtD(s.run.date)+" "+(s.run.store||"run")+" ("+money(s.part)+" of "+money(s.run.cents)+")")).join("; ")}</div>`:'<div class="small muted">No supply run covers this game.</div>'}
      </div>
    </div>
    <label class="grow"><span class="lbl">Note</span><input data-fk="note" maxlength="200" value="${esc(m.note||"")}" placeholder="Optional (crowd, weather, anything unusual)"></label>
    <div class="row" style="gap:8px;margin-top:8px"><button class="btn primary" id="fg-save" type="button">Save</button><button class="btn" id="fg-close" type="button">Close</button>${m.by?`<span class="small muted">Last saved by ${esc(m.by)}</span>`:""}</div>
    <p class="err" id="fg-err"></p></div>`;
}

async function saveGame(id){
  const d={}; let bad="";
  document.querySelectorAll("#finBody [data-fk]").forEach(el=>{ const k=el.dataset.fk; if(k==="note"){ d.note=el.value.trim().slice(0,200); return; }
    const v=cents(el.value); if(Number.isNaN(v))bad=bad||"Check the amounts: numbers only, like 150 or 150.25."; else d[k]=v; });
  if(!bad&&((d.gateStart==null)!==(d.gateEnd==null)))bad="Enter both the gate start and end, or leave both blank.";
  if(!bad&&((d.concStart==null)!==(d.concEnd==null)))bad="Enter both the concessions start and end, or leave both blank.";
  if(!bad&&d.offPaid!=null&&d.offPaid<0)bad="Officials paid can't be negative.";
  if(d.offPaid==null)delete d.offPaid;
  if(bad){ $("fg-err").textContent=bad; return; }
  d.by=ctx.me()||""; d.at=Date.now();
  try{ await C("gameMoney").doc(id).set(d); state.money[id]=d; ctx.toast("Saved"); render(); if(ctx.onMoney)ctx.onMoney(state.money); }
  catch(e){ $("fg-err").textContent=e&&e.code==="permission-denied"?"Saving was blocked. The money rules may not be published yet.":"Couldn't save. Check your connection."; }
}
async function addBuy(){
  const date=$("fb-date").value, store=$("fb-store").value.trim().slice(0,60), c=cents($("fb-amt").value), note=$("fb-note").value.trim().slice(0,140);
  $("fb-err").textContent="";
  if(!date){ $("fb-err").textContent="Pick the date of the supply run."; return; }
  if(c==null||Number.isNaN(c)||c<=0){ $("fb-err").textContent="Enter the amount spent, like 312.48."; return; }
  const d={date,store,cents:c,note,by:ctx.me()||"",at:Date.now()};
  try{ const ref=await C("concBuys").add(d); state.buys.push(Object.assign({id:ref.id},d)); ctx.toast("Supply run added"); render(); }
  catch(e){ $("fb-err").textContent=e&&e.code==="permission-denied"?"Saving was blocked. The money rules may not be published yet.":"Couldn't save. Check your connection."; }
}
async function delBuy(id){
  const b=state.buys.find(x=>x.id===id); if(!b||!confirm("Delete the "+money(b.cents)+" supply run on "+fmtD(b.date)+"?"))return;
  try{ await C("concBuys").doc(id).delete(); state.buys=state.buys.filter(x=>x.id!==id); ctx.toast("Deleted"); render(); }
  catch(e){ ctx.toast("Couldn't delete. Check your connection."); }
}

function wire(){
  const box=$("finBody"); if(!box||box.dataset.wired)return; box.dataset.wired="1";
  box.addEventListener("click",e=>{
    if(e.target.closest(".fin-detail")){ if(e.target.id==="fg-save")saveGame(state.open); if(e.target.id==="fg-close"){ state.open=null; render(); } return; }
    const g=e.target.closest("[data-fg]"); if(g){ state.open=state.open===g.dataset.fg?null:g.dataset.fg; render(); return; }
    const t=e.target.closest("[data-ft]"); if(t){ state.filter={kind:"team",v:t.dataset.ft}; state.open=null; render(); return; }
    const mo=e.target.closest("[data-fm]"); if(mo){ state.filter={kind:"month",v:mo.dataset.fm}; state.open=null; render(); return; }
    if(e.target.id==="finClear"){ state.filter=null; render(); return; }
    if(e.target.id==="fb-add"){ addBuy(); return; }
    const del=e.target.closest("[data-fbdel]"); if(del)delBuy(del.dataset.fbdel);
  });
}

// games: [{id,date,team,opp,o,w}] in whole dollars for officials (o) and workers (w); y: school year start.
async function load(games,y){
  const box=$("finBody"); if(!box)return; wire();
  if(state.y!==y){ state.open=null; state.filter=null; }
  state.y=y; state.games=games.slice().sort((a,b)=>a.date.localeCompare(b.date)||String(a.team).localeCompare(String(b.team)));
  box.innerHTML='<p class="small muted">Loading game money…</p>';
  try{
    const from=y+"-07-01", to=(y+1)+"-06-30";
    const [ms,bs,prev]=await Promise.all([
      Promise.all(state.games.map(g=>C("gameMoney").doc(g.id).get())),
      C("concBuys").where("date",">=",from).where("date","<=",to).get(),
      C("concBuys").where("date","<",from).orderBy("date","desc").limit(1).get()]);
    state.money={}; ms.forEach((d,i)=>{ if(d.exists)state.money[state.games[i].id]=d.data(); });
    state.buys=bs.docs.concat(prev.docs).map(d=>Object.assign({id:d.id},d.data()));
    render(); if(ctx.onMoney)ctx.onMoney(state.money);
  }catch(e){ box.innerHTML=e&&e.code==="permission-denied"?'<p class="err">The money section needs the new Firebase rules published first.</p>':'<p class="err">Couldn\'t load game money. Check your connection and try again.</p>'; }
}

root.Finance={init(c){ ctx=c; },load,_allocate:allocate};
})(window);
