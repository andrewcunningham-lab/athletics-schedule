/* Equipment: check-in/out + true inventory (spec: claude-jarvis-hub jobs/2026-11-30-equipment-inventory, designed with Andrew).
   - Gear lives in SETS per team, each with a fixed MANIFEST (numbered items, or counted gear like "Basketballs x 12").
   - Every handoff takes a log from the giver AND a confirmation from the receiver, each under their own login:
       AD checks a set out -> coach confirms receipt (or flags shortages at the door)
       coach returns the set (all back, or exceptions; drop-off with a photo) -> AD verifies.
   - eqMoves is an append-only log (the Firestore rules forbid editing or deleting it). Mistakes are fixed with a
     correction entry shown beside the original. Receipts are views over that log.
   - Gear enters in BATCHES (order date, vendor, optional cost); age and expected reorder date come from the batch date
     and the accepted-usage standards (Jarvis/Andrew, Nov 29). Uniform rotation is per set and left blank until Andrew
     enters the handbook values.
   Firestore: eqSets/{id}, eqMoves/{id}.
*/
(function(root){
"use strict";
const rid=()=>Math.random().toString(36).slice(2,10);

// ---------- standards (from equipment-lifespan-standards.md; uniforms excluded on purpose) ----------
// years = accepted usage; win = order window: "sep" (basketball) or "jul" (everything else)
const STANDARDS=[
  {key:"bb-game",name:"Game basketballs",years:1,win:"sep",basis:"Replaced yearly as game balls (Andrew, Nov 29, 2026), then cascade to practice"},
  {key:"bb-prac",name:"Practice basketballs",years:4,win:"sep",basis:"Indoor composite lifespan 3–5 years"},
  {key:"vb-game",name:"Game volleyballs",years:1,win:"jul",basis:"Replaced yearly as game balls (Andrew, Nov 29, 2026), then cascade to practice"},
  {key:"vb-prac",name:"Practice volleyballs",years:4,win:"jul",basis:"Program practice norm"},
  {key:"ball-game",name:"Baseballs / softballs (game)",years:1,win:"jul",basis:"Consumable; bought new every season"},
  {key:"ball-prac",name:"Practice baseballs / softballs",years:2,win:"jul",basis:"Wear-based norm"},
  {key:"bat-alloy",name:"Bats: alloy / BBCOR",years:3,win:"jul",basis:"Alloy lifespan 3–5 seasons; team-shared bats are heavy use"},
  {key:"bat-comp",name:"Bats: composite",years:2,win:"jul",basis:"Composite ~1–3 years / 500–1,000 hits; team-shared is heavy use"},
  {key:"helmet",name:"Batting helmets",years:5,win:"jul",basis:"NOCSAE/manufacturer: 5 years max from manufacture; inspect yearly; retire after a major impact",safety:true},
  {key:"c-helmet",name:"Catcher's helmet / mask",years:4,win:"jul",basis:"Programs replace at 3–5 seasons; NOCSAE 10-year outer limit; retire after a direct high-velocity impact",safety:true},
  {key:"c-gear",name:"Catcher's chest protector & leg guards",years:4,win:"jul",basis:"3–5 seasons; chest protector must keep NOCSAE commotio cordis certification",safety:true},
  {key:"c-mitt",name:"Catcher's mitt",years:7,win:"jul",basis:"Leather mitts last 5–10+ seasons with conditioning"},
  {key:"vb-net",name:"Volleyball net",years:5,win:"jul",basis:"District practice: replaced on age/wear cycle, inspected yearly"},
  {key:"vb-stand",name:"Volleyball standards / referee stand",years:10,win:"jul",basis:"Facility equipment norm (condition-based)"},
  {key:"bb-net",name:"Basketball nets",years:1,win:"sep",basis:"Consumable; replaced yearly"},
  {key:"pitch-mach",name:"Pitching machine",years:8,win:"jul",basis:"Program norm (wheels/tires every 3–4 years)"},
  {key:"screen",name:"Protective screens / L-screens",years:5,win:"jul",basis:"Wear-based norm (netting); frames last longer"},
  {key:"tee",name:"Batting tees",years:3,win:"jul",basis:"Wear-based norm"},
  {key:"bases",name:"Field bases",years:4,win:"jul",basis:"Wear-based norm"},
  {key:"tr-throw",name:"Track: shots & discus",years:10,win:"jul",basis:"Metal implements; condition-based"},
  {key:"tr-hurdle",name:"Track: hurdles",years:8,win:"jul",basis:"Program norm"},
  {key:"tr-blocks",name:"Track: starting blocks",years:8,win:"jul",basis:"Program norm"},
  {key:"training",name:"Cones, pinnies, batons, training aids",years:3,win:"jul",basis:"Training gear replaced every 1–3 years"},
  {key:"cheer-mat",name:"Cheer mats",years:8,win:"jul",basis:"Program/facility norm"},
  {key:"wt-bar",name:"Weight room: bars",years:10,win:"jul",basis:"Capital equipment norm"},
  {key:"wt-other",name:"Weight room: plates, racks, benches",years:15,win:"jul",basis:"Capital equipment norm"},
  {key:"aed",name:"AED pads & battery",years:null,win:"jul",basis:"Manufacturer expiry printed on the unit; enter it as the batch's expiry date",safety:true},
  {key:"uniform",name:"Uniforms",years:null,win:"jul",basis:"Rotation set in the Sandoval handbook (enter it on the set)",uniform:true},
  {key:"other",name:"Other (no standard)",years:null,win:"jul",basis:"No accepted usage set"}
];
const STD=k=>STANDARDS.find(s=>s.key===k)||STANDARDS[STANDARDS.length-1];
const isoAdd=(iso,yrs)=>{ const [y,m,d]=iso.split("-").map(Number); return String(y+yrs)+"-"+String(m).padStart(2,"0")+"-"+String(d).padStart(2,"0"); };
// Window dates: July window = Jul 1; September window = Sep 15 (one month before the Shaffer shootout).
const winDate=(y,win)=>win==="sep"?y+"-09-15":y+"-07-01";
// Expected reorder date = order date + accepted usage, snapped forward to the first order window on or after that date.
function reorderDate(set,batch){
  const s=STD(set.category);
  if(s.key==="aed")return batch.expiresOn||null;
  const yrs=s.uniform?(Number(set.rotationYears)||null):s.years;
  if(!yrs||!batch.orderedOn)return null;
  const due=isoAdd(batch.orderedOn,yrs); const y=+due.slice(0,4);
  const w=winDate(y,s.win); return w>=due?w:winDate(y+1,s.win);
}
// The next order window (July or September) on or after `today`, and which sports it's for.
function nextWindows(today){
  const y=+today.slice(0,4); const out=[];
  for(const yy of [y,y+1])for(const w of ["jul","sep"]){ const d=winDate(yy,w); if(d>=today)out.push({win:w,date:d}); }
  return out.sort((a,b)=>a.date.localeCompare(b.date)).slice(0,2);
}
// Counts for a set or for one batch: total on the books, usable now, missing, damaged, retired.
function counts(set,batchId){
  const c={total:0,usable:0,missing:0,damaged:0,retired:0,attention:0};
  (set.items||[]).filter(i=>!batchId||i.batchId===batchId).forEach(i=>{
    if(i.kind==="counted"){ const q=+i.qty||0, m=+i.missing||0, d=+i.damaged||0, r=+i.retired||0;
      c.total+=q; c.missing+=m; c.damaged+=d; c.retired+=r; c.usable+=Math.max(0,q-m-d-r); }
    else { c.total++; const st=i.status||"ok"; if(st==="ok"||st==="attention")c.usable++; if(st in c)c[st]++; }
  });
  return c;
}
// Manifest shorthand: "Jersey #1-25", "Shorts x25", "Basketball x12" -> item rows
function parseManifest(text,batchId){
  const out=[];
  String(text||"").split(/\n|;/).map(s=>s.trim()).filter(Boolean).forEach(line=>{
    let m=line.match(/^(.*?)\s*#\s*(\d+)\s*[-–]\s*(\d+)\s*(?:\((.*)\))?$/);
    if(m){ const a=+m[2],b=+m[3]; if(b>=a&&b-a<200)for(let n=a;n<=b;n++)out.push({id:"i_"+rid(),kind:"individual",label:m[1].trim()+" #"+n,num:n,size:"",batchId,status:"ok"}); return; }
    m=line.match(/^(.*?)\s*[x×]\s*(\d+)$/i);
    if(m){ out.push({id:"i_"+rid(),kind:"counted",label:m[1].trim(),qty:+m[2],missing:0,damaged:0,retired:0,batchId}); return; }
    out.push({id:"i_"+rid(),kind:"individual",label:line,size:"",batchId,status:"ok"});
  });
  return out;
}
// Applies a list of exceptions to a manifest. Exceptions: {itemId, type: missing|damaged|attention|ok|retired, qty (counted), note, responsible}
function applyExceptions(items,exceptions){
  const it=items.map(x=>Object.assign({},x));
  (exceptions||[]).forEach(e=>{ const i=it.find(x=>x.id===e.itemId); if(!i)return;
    if(i.kind==="counted"){ const q=Math.max(0,+e.qty||0); if(e.type==="missing")i.missing=Math.min(i.qty,(+i.missing||0)+q); if(e.type==="damaged")i.damaged=Math.min(i.qty,(+i.damaged||0)+q); if(e.type==="retired")i.retired=Math.min(i.qty,(+i.retired||0)+q);
      if(e.type==="found")i.missing=Math.max(0,(+i.missing||0)-q); }
    else { i.status=e.type==="found"?"ok":e.type; if(e.responsible)i.responsible=e.responsible; if(e.note)i.note=e.note; }
  });
  return it;
}
// Summer audit: items on the books (not retired, not logged missing), set in storage, not ticked as seen = discrepancies.
function auditGaps(set,seen){
  const gaps=[];
  (set.items||[]).forEach(i=>{
    if(i.kind==="counted"){ const want=Math.max(0,(+i.qty||0)-(+i.missing||0)-(+i.retired||0)); const got=+((seen||{})[i.id]||0); if(got<want)gaps.push({itemId:i.id,label:i.label,short:want-got}); }
    else if(i.status!=="retired"&&i.status!=="missing"&&!(seen||{})[i.id])gaps.push({itemId:i.id,label:i.label,short:1});
  });
  return gaps;
}

// ---------- screens ----------
let ctx=null, sets=[], unsub=null, coaches=[];
const $=id=>document.getElementById(id), esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const C=n=>ctx.fdb.collection(n);
const todayIso=()=>{ const d=new Date(),p=n=>String(n).padStart(2,"0"); return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate()); };
const MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const fmtD=s=>{ if(!s)return ""; const [y,m,d]=s.split("-").map(Number); return MON[m-1]+" "+d+", "+y; };
const fmtWhen=t=>{ const d=t&&t.toDate?t.toDate():t&&t.seconds!=null?new Date(t.seconds*1000):new Date(t); if(isNaN(d))return ""; return d.toLocaleString([], {month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"}); };
const STATUS={storage:"In storage",out_pending:"Out: waiting for the coach to confirm",out:"Out to coach",return_pending:"Returned: waiting for your check",
  ok:"OK",missing:"Missing",damaged:"Damaged",attention:"Needs attention",retired:"Retired"};
const me=()=>(ctx.me()||"").toLowerCase();
const CSS=`
.eq h3{margin:0 0 6px}.eq .sub{color:var(--muted);font-size:13px;margin:0 0 10px}
.eqStrip{border:2px solid var(--ink);border-radius:8px;padding:8px 12px;margin:0 0 8px;font-weight:700;cursor:pointer;background:var(--surface)}
.eqStrip small{display:block;font-weight:400;color:var(--muted)}
.eqTeams{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px;margin:8px 0}
.eqCard{border:1px solid var(--line);border-radius:8px;padding:10px;background:var(--surface);cursor:pointer;text-align:left;font:inherit;color:inherit}
.eqCard b{display:block;margin-bottom:4px}
.eqChip{display:inline-block;border:1px solid var(--line);border-radius:12px;padding:1px 8px;font-size:12px;margin:2px 4px 0 0;white-space:nowrap}
.eqChip.k{border-color:var(--ink);font-weight:700}
.eqRow{display:flex;justify-content:space-between;gap:10px;align-items:center;border-bottom:1px solid var(--line);padding:6px 0;flex-wrap:wrap}
.eqRow .r{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.eqBar{height:10px;border:1px solid var(--line);border-radius:5px;overflow:hidden;flex:1;min-width:120px}.eqBar i{display:block;height:100%;background:var(--ink)}
.eqBig{width:100%;padding:14px;font-size:17px;font-weight:800;border-radius:10px;border:2px solid var(--ink);background:var(--ink);color:var(--surface);cursor:pointer;margin:6px 0}
.eqGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px;margin:6px 0}
.eqGrid button{border:1px solid var(--line);border-radius:6px;background:var(--surface);padding:8px 2px;font:inherit;font-weight:700;cursor:pointer;color:inherit}
.eqGrid button.on{border:2px solid var(--ink)}
.eqGrid button small{display:block;font-weight:400;font-size:11px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.eqRcpt{border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin:6px 0;font-size:14px}
.eqRcpt .h{font-weight:700}.eqRcpt .m{color:var(--muted);font-size:12px}
.eqRcpt.corr{border-style:dashed}
.eq textarea{width:100%;box-sizing:border-box;min-height:70px;font:inherit;padding:6px 8px;border:1px solid var(--line);border-radius:6px;background:var(--surface);color:inherit}
.eq .frm{display:grid;gap:8px;max-width:560px}
.eq .frm label{display:grid;gap:3px}
.eq select,.eq input[type=text],.eq input[type=date],.eq input[type=number]{width:100%;box-sizing:border-box}
`;
function sheet(html){ $("eqSheet").innerHTML=`<div class="eq">${html}</div>`; }
const back=fn=>`<button class="btn" data-back>← Back</button>`;
function bindBack(fn){ const b=document.querySelector("#eqSheet [data-back]"); if(b)b.onclick=fn; }
async function log(set,type,extra){
  const m=Object.assign({setId:set.id,team:set.team,setName:set.name,type,by:ctx.me()||"",byName:ctx.myName?ctx.myName():"",at:firebase.firestore.FieldValue.serverTimestamp()},extra||{});
  await C("eqMoves").add(m); return m;
}
async function saveSet(id,patch){ const local=sets.find(x=>x.id===id); patch.updatedAt=firebase.firestore.FieldValue.serverTimestamp(); await C("eqSets").doc(id).update(patch); if(local)Object.assign(local,patch); } // show the change right away
const fail=e=>{ console.error(e); ctx.toast("Couldn't save. If Equipment is new, its Firestore rules need publishing."); };

// ---------- AD: home ----------
function adHome(){
  const q=($("eq-q")&&$("eq-q").value)||"";
  const awaiting=sets.filter(s=>s.status==="return_pending");
  const unacc=sets.reduce((n,s)=>n+counts(s).missing,0);
  const teams=[...new Set(sets.map(s=>s.team))].sort().filter(t=>!q||t.toLowerCase().includes(q.toLowerCase())||sets.some(s=>s.team===t&&s.name.toLowerCase().includes(q.toLowerCase())));
  sheet(`<h3 id="eqTitle">Equipment</h3><p class="sub">Every handoff needs a log from the giver and a confirmation from the receiver. Nothing gets edited after the fact; mistakes get a correction entry.</p>
    ${awaiting.length?`<div class="eqStrip" data-strip="ret">${awaiting.length} return${awaiting.length===1?"":"s"} awaiting your verification<small>${awaiting.map(s=>esc(s.team+": "+s.name)).join(" · ")}</small></div>`:""}
    ${unacc?`<div class="eqStrip" data-strip="miss">${unacc} item${unacc===1?"":"s"} unaccounted for across all teams<small>Tap to see them, with names</small></div>`:""}
    <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><input type="text" id="eq-q" placeholder="Search a team or set" value="${esc(q)}" style="flex:1;min-width:180px"><button class="btn primary" id="eq-new">+ New set</button><button class="btn" id="eq-fc">Inventory &amp; forecast</button><button class="btn" id="eq-audit">Summer audit</button></div>
    <div class="eqTeams">${teams.map(t=>{ const ts=sets.filter(s=>s.team===t); const by=k=>ts.filter(s=>s.status===k).length;
      return `<button class="eqCard" data-team="${esc(t)}"><b>${esc(t)}</b><span class="small muted">${ts.length} set${ts.length===1?"":"s"}</span><br>${by("storage")?`<span class="eqChip">${by("storage")} in storage</span>`:""}${by("out")?`<span class="eqChip">${by("out")} out</span>`:""}${by("out_pending")?`<span class="eqChip k">${by("out_pending")} awaiting coach</span>`:""}${by("return_pending")?`<span class="eqChip k">${by("return_pending")} to verify</span>`:""}</button>`; }).join("")||'<p class="small muted">No equipment sets yet. Tap "+ New set" to add the first one.</p>'}</div>
    <div class="row" style="margin-top:10px"><button class="btn" id="eq-close">Close</button></div>`);
  const qi=$("eq-q"); qi.oninput=()=>{ const v=qi.value, pos=qi.selectionStart; adHome(); const n=$("eq-q"); n.focus(); n.setSelectionRange(pos,pos); };
  $("eq-new").onclick=()=>editSet(null); $("eq-fc").onclick=forecast; $("eq-audit").onclick=auditPick; $("eq-close").onclick=ctx.closeSheet;
  document.querySelectorAll("#eqSheet [data-team]").forEach(b=>b.onclick=()=>teamView(b.dataset.team));
  document.querySelectorAll("#eqSheet [data-strip]").forEach(b=>b.onclick=()=>b.dataset.strip==="ret"?(awaiting.length===1?setDetail(awaiting[0].id):teamList(awaiting,"Returns to verify")):missingList());
}
function teamView(team){ teamList(sets.filter(s=>s.team===team),team); }
function teamList(list,title){
  sheet(`${back()}<h3 style="margin-top:8px">${esc(title)}</h3>${list.map(s=>{ const c=counts(s); return `<div class="eqRow"><div><b>${esc(s.name)}</b><br><span class="small muted">${esc(STATUS[s.status]||s.status)}${s.holder?" · "+esc(s.holder.name||s.holder.email):""}${s.location?" · "+esc(s.location):""}</span></div><div class="r"><span class="eqChip">${c.usable}/${c.total} usable</span>${c.missing?`<span class="eqChip k">${c.missing} missing</span>`:""}<button class="btn" data-set="${esc(s.id)}">Open</button></div></div>`; }).join("")}`);
  bindBack(adHome); document.querySelectorAll("#eqSheet [data-set]").forEach(b=>b.onclick=()=>setDetail(b.dataset.set));
}
function missingList(){
  const rows=[]; sets.forEach(s=>(s.items||[]).forEach(i=>{ if(i.kind==="counted"&&+i.missing)rows.push([s,i.label+" ×"+i.missing,""]); if(i.kind!=="counted"&&i.status==="missing")rows.push([s,i.label,i.responsible||""]); }));
  sheet(`${back()}<h3 style="margin-top:8px">Unaccounted for</h3>${rows.map(([s,l,r])=>`<div class="eqRow"><div><b>${esc(l)}</b><br><span class="small muted">${esc(s.team+": "+s.name)}</span></div><div class="r">${r?`<span class="eqChip k">${esc(r)}</span>`:'<span class="eqChip">no name logged</span>'}<button class="btn" data-set="${esc(s.id)}">Open set</button></div></div>`).join("")||'<p class="small muted">Nothing is missing.</p>'}`);
  bindBack(adHome); document.querySelectorAll("#eqSheet [data-set]").forEach(b=>b.onclick=()=>setDetail(b.dataset.set));
}

// ---------- AD: new / edit set ----------
function editSet(id){
  const s=id?sets.find(x=>x.id===id):null; const teams=ctx.teams();
  sheet(`${back()}<h3 style="margin-top:8px">${s?"Edit set":"New set"}</h3><div class="frm">
    <label><span class="lbl">Team</span><select id="es-team">${teams.map(t=>`<option${s&&s.team===t?" selected":""}>${esc(t)}</option>`).join("")}</select></label>
    <label><span class="lbl">Set name</span><input type="text" id="es-name" value="${esc(s?s.name:"")}" placeholder="Uniforms: Home, or Practice Balls: Bag A"></label>
    <label><span class="lbl">Category (sets the accepted usage)</span><select id="es-cat">${STANDARDS.map(x=>`<option value="${x.key}"${s&&s.category===x.key?" selected":""}>${esc(x.name)}${x.years?" ("+x.years+" yr)":""}</option>`).join("")}</select></label>
    <label id="es-rotW"><span class="lbl">Uniform rotation in years (from the handbook)</span><input type="number" min="1" max="20" id="es-rot" value="${esc(s&&s.rotationYears||"")}" placeholder="Leave blank until set"></label>
    <label><span class="lbl">Storage location</span><input type="text" id="es-loc" value="${esc(s?s.location||"":"")}" placeholder="HS Gym closet, JH storage, AD office…"></label>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="es-pl"${s&&s.players?" checked":""}> Coach assigns items to players (uniforms)</label>
    ${s?"":`<span class="lbl">First batch</span>
    <label><span class="lbl">Order date</span><input type="date" id="es-od" value="${todayIso()}"></label>
    <label id="es-expW" hidden><span class="lbl">Expiry date printed on the unit</span><input type="date" id="es-exp"></label>
    <label><span class="lbl">Vendor (optional)</span><input type="text" id="es-ven"></label>
    <label><span class="lbl">Cost (optional, $)</span><input type="number" min="0" step="0.01" id="es-cost"></label>
    <label><span class="lbl">Manifest, one line each</span><textarea id="es-man" placeholder="Jersey #1-25&#10;Shorts #1-25&#10;Warm-up bag x2&#10;Basketball x12"></textarea><span class="small muted">"Jersey #1-25" makes 25 numbered items. "Basketball x12" makes one counted line of 12.</span></label>`}
    <div class="row" style="gap:8px"><button class="btn primary" id="es-save">${s?"Save":"Create set"}</button></div></div>`);
  const sync=()=>{ const k=$("es-cat").value; $("es-rotW").hidden=k!=="uniform"; if($("es-expW"))$("es-expW").hidden=k!=="aed"; }; $("es-cat").onchange=sync; sync();
  bindBack(()=>s?setDetail(s.id):adHome());
  $("es-save").onclick=async()=>{
    const name=$("es-name").value.trim(); if(!name){ ctx.toast("Give the set a name."); return; }
    const base={team:$("es-team").value,name,category:$("es-cat").value,location:$("es-loc").value.trim(),players:$("es-pl").checked,rotationYears:$("es-cat").value==="uniform"?($("es-rot").value?+$("es-rot").value:null):null};
    try{
      if(s){ await saveSet(s.id,base); await log(Object.assign({},s,base),"edit",{note:"Set details changed"}); setDetail(s.id); return; }
      const bId="b_"+rid(); const items=parseManifest($("es-man").value,bId); if(!items.length){ ctx.toast("Add at least one manifest line."); return; }
      const batch={id:bId,orderedOn:$("es-od").value,vendor:$("es-ven").value.trim(),costCents:$("es-cost").value?Math.round(+$("es-cost").value*100):null,expiresOn:$("es-exp")&&$("es-exp").value||null};
      const ref=await C("eqSets").add(Object.assign(base,{status:"storage",holder:null,items,batches:[batch],pendingReturn:null,createdAt:firebase.firestore.FieldValue.serverTimestamp()}));
      await log({id:ref.id,team:base.team,name},"create",{note:"Set created with "+counts({items}).total+" items",batchId:bId});
      setDetail(ref.id);
    }catch(e){ fail(e); }
  };
}

// ---------- AD + coach: set detail ----------
function ageLine(s){
  const st=STD(s.category); const out=[];
  (s.batches||[]).forEach(b=>{ const c=counts(s,b.id); const rd=reorderDate(s,b); const age=b.orderedOn?Math.max(0,Math.floor((Date.now()-new Date(b.orderedOn+"T12:00:00"))/3.15576e10)):null;
    const yrs=st.uniform?(+s.rotationYears||null):st.years;
    out.push(`<div class="eqRow"><div><b>Ordered ${esc(b.orderedOn?fmtD(b.orderedOn):"(no date)")}</b>${b.vendor?" · "+esc(b.vendor):""}${b.costCents!=null?" · $"+(b.costCents/100).toFixed(2):""}<br><span class="small muted">${c.usable} of ${c.total} usable${c.missing?" · "+c.missing+" missing":""}${c.retired?" · "+c.retired+" retired":""}</span></div>
      <div class="r" style="flex:1;max-width:320px">${yrs&&age!=null?`<span class="small">Year ${age+1} of ~${yrs}</span><span class="eqBar"><i style="width:${Math.min(100,Math.round((age+1)*100/yrs))}%"></i></span>`:""}<span class="small">${rd?"Reorder: "+esc(fmtD(rd)):st.uniform?"Rotation not set":st.key==="aed"?"No expiry entered":"No standard"}</span></div></div>`); });
  return out.join("");
}
async function loadMoves(setId){ const sn=await C("eqMoves").where("setId","==",setId).get(); return sn.docs.map(d=>Object.assign({id:d.id},d.data())).sort((a,b)=>((b.at&&b.at.seconds)||0)-((a.at&&a.at.seconds)||0)); }
const TYPE={create:"Set created",edit:"Set details changed",batch:"Batch added",checkout:"Checked out",receipt:"Receipt confirmed by coach",return:"Returned by coach",verify:"Return verified by AD",assign:"Assigned to player",unassign:"Unassigned",correction:"Correction",retire:"Retired",audit:"Summer audit"};
// Only our own canvas JPEGs are shown as photos; anything else in the field is ignored.
const safePhoto=p=>typeof p==="string"&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(p);
function excText(e,items){ const i=(items||[]).find(x=>x.id===e.itemId); const L=i?i.label:(e.label||""); return `${esc(L)}${e.qty?" ×"+(+e.qty||0):""}: ${esc(STATUS[e.type]||e.type)}${e.responsible?" ("+esc(e.responsible)+")":""}${e.note?" · "+esc(e.note):""}`; }
function receiptsHtml(moves,s){
  return moves.map(m=>`<div class="eqRcpt${m.type==="correction"?" corr":""}"><div class="h">${esc(TYPE[m.type]||m.type)}${m.type==="correction"&&m.ref?" (corrects an earlier entry)":""}</div>
    <div class="m">${m.at?esc(fmtWhen(m.at)):"just now"} · by ${esc(m.byName||m.by)}${m.toName||m.to?" → "+esc(m.toName||m.to):""}</div>
    ${m.manifestCount!=null?`<div>Manifest: ${+m.manifestCount||0} items${m.allBack?" · all back":""}</div>`:""}
    ${m.player?`<div>${esc(m.itemLabel||"")} → ${esc(m.player)}</div>`:""}
    ${(m.exceptions||[]).length?`<div>Exceptions: ${m.exceptions.map(e=>excText(e,s.items)).join("; ")}</div>`:""}
    ${m.note?`<div>${esc(m.note)}</div>`:""}${m.dropoff?`<div><b>Drop-off</b> (left in the office)</div>`:""}
    ${safePhoto(m.photo)?`<img src="${esc(m.photo)}" alt="Photo of the returned gear" style="max-width:220px;border-radius:6px;margin-top:4px">`:""}</div>`).join("")||'<p class="small muted">No history yet.</p>';
}
async function setDetail(id,tries){
  const s=sets.find(x=>x.id===id);
  if(!s){ if((tries||0)<15){ sheet('<p class="small muted">One moment…</p>'); setTimeout(()=>setDetail(id,(tries||0)+1),150); return; } ctx.isAD()?adHome():coachHome(); return; }
  const ad=ctx.isAD(), c=counts(s);
  const lines=(s.items||[]).map(i=>i.kind==="counted"?`<div class="eqRow"><div>${esc(i.label)}</div><div class="r"><span class="eqChip">${Math.max(0,(+i.qty||0)-(+i.missing||0)-(+i.retired||0))} of ${+i.qty||0} on hand</span>${+i.missing?`<span class="eqChip k">${+i.missing||0} missing</span>`:""}${+i.damaged?`<span class="eqChip k">${+i.damaged||0} damaged</span>`:""}${+i.retired?`<span class="eqChip">${+i.retired||0} retired</span>`:""}</div></div>`
    :`<div class="eqRow"><div>${esc(i.label)}${i.size?" ("+esc(i.size)+")":""}${i.player?` → <b>${esc(i.player)}</b>`:""}</div><div class="r"><span class="eqChip${i.status&&i.status!=="ok"?" k":""}">${esc(STATUS[i.status||"ok"])}</span>${i.responsible?`<span class="small">${esc(i.responsible)}</span>`:""}</div></div>`).join("");
  sheet(`${back()}<h3 style="margin-top:8px">${esc(s.team)}: ${esc(s.name)}</h3>
    <p class="sub">${esc(STD(s.category).name)}${s.location?" · Stored: "+esc(s.location):""}</p>
    <div class="eqRcpt"><div class="h">${esc(STATUS[s.status]||s.status)}${s.holder?": "+esc(s.holder.name||s.holder.email):""}</div><div class="m">${c.usable} of ${c.total} usable${c.missing?" · "+c.missing+" missing":""}${c.damaged?" · "+c.damaged+" damaged":""}${c.retired?" · "+c.retired+" retired":""}</div></div>
    <div class="row" style="gap:6px;flex-wrap:wrap;margin:8px 0" id="sd-acts"></div>
    <span class="lbl">Batches and age</span>${ageLine(s)}
    <details style="margin-top:8px"><summary style="cursor:pointer;font-weight:700">Manifest (${c.total} items)</summary>${lines}</details>
    <span class="lbl" style="display:block;margin-top:12px">History and receipts</span><div id="sd-hist"><p class="small muted">Loading…</p></div>`);
  bindBack(()=>ad?teamView(s.team):coachHome());
  const acts=[];
  if(ad){
    if(s.status==="storage")acts.push(["Check out to a coach",()=>checkout(s)]);
    if(s.status==="return_pending")acts.push(["Verify the return",()=>verify(s)]);
    if(s.status==="out_pending")acts.push(["Cancel check-out",()=>cancelCheckout(s)]);
    acts.push(["Add replacement batch",()=>addBatch(s)],["Correction",()=>correction(s)],["Edit set",()=>editSet(s.id)]);
  } else if(s.holder&&s.holder.email===me()){
    if(s.status==="out_pending")acts.push(["Confirm what you received",()=>confirmReceipt(s)]);
    if(s.status==="out"){ if(s.players)acts.push(["Assign to players",()=>assignGrid(s)]); acts.push(["Return set",()=>returnSet(s)]); }
  }
  $("sd-acts").innerHTML=acts.map((a,i)=>`<button class="btn${i===0?" primary":""}" data-a="${i}">${esc(a[0])}</button>`).join("");
  $("sd-acts").querySelectorAll("[data-a]").forEach(b=>b.onclick=acts[+b.dataset.a][1]);
  try{ const mv=await loadMoves(s.id); if($("sd-hist"))$("sd-hist").innerHTML=receiptsHtml(mv,s); }catch(e){ if($("sd-hist"))$("sd-hist").innerHTML='<p class="small muted">Couldn\'t load the history.</p>'; }
}

// ---------- AD: check-out ----------
async function checkout(s){
  let list=[]; try{ const sn=await C("coaches").where("teams","array-contains",s.team).get(); list=sn.docs.map(d=>Object.assign({email:d.id},d.data())).filter(x=>x.role!=="admin"&&x.role!=="events"); }catch(_){}
  sheet(`${back()}<h3 style="margin-top:8px">Check out: ${esc(s.team)}: ${esc(s.name)}</h3><div class="frm">
    ${list.length?`<label><span class="lbl">Coach</span><select id="co-c">${list.map(c=>`<option value="${esc(c.email)}" data-n="${esc(c.name||"")}">${esc(c.name||c.email)} (${esc(c.email)})</option>`).join("")}</select></label>`:`<p>No coach logins are set up for ${esc(s.team)}. Add one under AD tools → Coaches first. A coach has to confirm receipt under their own login.</p>`}
    <p class="small muted">The set shows "Out: waiting for the coach to confirm" until the coach signs in and confirms what they received. Only then is it theirs.</p>
    ${list.length?`<button class="btn primary" id="co-go">Check out ${counts(s).usable} items</button>`:""}</div>`);
  bindBack(()=>setDetail(s.id));
  if($("co-go"))$("co-go").onclick=async()=>{ const o=$("co-c").selectedOptions[0]; const holder={email:o.value,name:o.dataset.n||""};
    try{ await saveSet(s.id,{status:"out_pending",holder}); await log(s,"checkout",{to:holder.email,toName:holder.name,manifestCount:counts(s).usable}); ctx.toast("Checked out. Waiting for "+(holder.name||holder.email)+" to confirm."); setDetail(s.id); }catch(e){ fail(e); } };
}
async function cancelCheckout(s){ if(!confirm("Cancel this check-out? The set goes back to storage."))return;
  try{ await saveSet(s.id,{status:"storage",holder:null}); await log(s,"correction",{note:"Check-out cancelled before the coach confirmed"}); setDetail(s.id); }catch(e){ fail(e); } }

// ---------- exceptions picker (shared by receipt, return, verify, correction) ----------
function exceptionPicker(s,kinds,opts){
  opts=opts||{};
  const items=(s.items||[]).filter(i=>i.kind==="counted"||(i.status!=="retired"&&(opts.includeMissing||i.status!=="missing")));
  return `<div id="xp">${items.map(i=>i.kind==="counted"
    ?`<div class="eqRow"><div>${esc(i.label)} <span class="small muted">(${Math.max(0,i.qty-(+i.missing||0)-(+i.retired||0))} expected)</span></div><div class="r"><select data-xt="${esc(i.id)}"><option value="">All here</option>${kinds.map(k=>`<option value="${k}">${esc(STATUS[k]||k)}</option>`).join("")}</select><input type="number" min="1" data-xq="${esc(i.id)}" placeholder="How many" style="width:90px"></div></div>`
    :`<div class="eqRow"><div>${esc(i.label)}${i.player?` <span class="small muted">(${esc(i.player)})</span>`:""}</div><div class="r"><select data-xt="${esc(i.id)}"><option value="">${i.status==="missing"?"Still missing":"OK"}</option>${kinds.map(k=>`<option value="${k}">${esc(STATUS[k]||k)}</option>`).join("")}</select></div></div>`).join("")}</div>`;
}
function readExceptions(s){
  const out=[]; document.querySelectorAll("#xp [data-xt]").forEach(sel=>{ if(!sel.value)return; const i=s.items.find(x=>x.id===sel.dataset.xt); const q=document.querySelector(`#xp [data-xq="${esc(i.id)}"]`);
    out.push({itemId:i.id,label:i.label,type:sel.value,qty:i.kind==="counted"?Math.max(1,+(q&&q.value)||1):null,responsible:"",note:""}); });
  return out;
}
// Extra per-exception fields (who's responsible, note) after picking
function detailFields(exc){
  return exc.map((e,k)=>`<div class="eqRow"><div><b>${esc(e.label)}${e.qty?" ×"+(+e.qty||0):""}</b>: ${esc(STATUS[e.type]||e.type)}</div><div class="r">${e.type==="missing"?`<input type="text" data-xr="${k}" placeholder="Responsible name">`:""}<input type="text" data-xn="${k}" placeholder="Note"></div></div>`).join("");
}
function readDetails(exc){ exc.forEach((e,k)=>{ const r=document.querySelector(`[data-xr="${k}"]`), n=document.querySelector(`[data-xn="${k}"]`); if(r)e.responsible=r.value.trim(); if(n)e.note=n.value.trim(); }); return exc; }
async function photoData(file){
  if(!file)return null;
  const img=await new Promise((res,rej)=>{ const u=URL.createObjectURL(file); const im=new Image(); im.onload=()=>res(im); im.onerror=rej; im.src=u; });
  const sc=Math.min(1,800/Math.max(img.width,img.height)); const cv=document.createElement("canvas"); cv.width=Math.round(img.width*sc); cv.height=Math.round(img.height*sc);
  cv.getContext("2d").drawImage(img,0,0,cv.width,cv.height); let q=0.6, d=cv.toDataURL("image/jpeg",q); while(d.length>350000&&q>0.2){ q-=0.15; d=cv.toDataURL("image/jpeg",q); } return d;
}

// ---------- coach: confirm receipt ----------
function confirmReceipt(s){
  const n=counts(s).usable;
  sheet(`${back()}<h3 style="margin-top:8px">Confirm what you received</h3><p class="sub">${esc(s.team)}: ${esc(s.name)}. Check it at the door. Anything short gets recorded now, agreed by both of you.</p>
    <button class="eqBig" id="rc-all">Received, as listed: ${n} items</button>
    <details><summary style="cursor:pointer;font-weight:700">Something's short or wrong</summary><p class="small muted">Mark only what's off. Everything else counts as received.</p>${exceptionPicker(s,["missing","damaged","attention"])}<button class="btn primary" id="rc-ex" style="margin-top:8px">Confirm with these exceptions</button></details>`);
  bindBack(()=>setDetail(s.id));
  const go=async exc=>{ try{
      const items=applyExceptions(s.items,exc);
      await log(s,"receipt",{manifestCount:counts(s).usable,exceptions:exc,allBack:!exc.length,note:exc.length?"Shortages flagged at handoff":"Received as listed"});
      await saveSet(s.id,{status:"out",items}); ctx.toast("Confirmed. The set is yours."); setDetail(s.id); }catch(e){ fail(e); } };
  $("rc-all").onclick=()=>go([]);
  $("rc-ex").onclick=()=>{ const exc=readExceptions(s); if(!exc.length){ ctx.toast("Nothing marked. Use the big button instead."); return; } go(exc); };
}

// ---------- coach: assign to players ----------
function assignGrid(s){
  const ind=(s.items||[]).filter(i=>i.kind!=="counted"&&i.status!=="retired");
  sheet(`${back()}<h3 style="margin-top:8px">Assign to players</h3><p class="sub">Tap an item, then type the player. Tap an assigned item to change or clear it.</p>
    <div class="eqGrid">${ind.map(i=>`<button data-it="${esc(i.id)}" class="${i.player?"on":""}">${esc(i.num!=null?"#"+i.num:i.label)}<small>${esc(i.num!=null?i.label.replace(/\s*#\d+$/,""):"")}</small><small>${esc(i.player||"—")}</small></button>`).join("")}</div>`);
  bindBack(()=>setDetail(s.id));
  document.querySelectorAll("#eqSheet [data-it]").forEach(b=>b.onclick=async()=>{ const i=s.items.find(x=>x.id===b.dataset.it);
    const v=prompt("Player for "+i.label+" (leave blank to clear):",i.player||""); if(v==null)return; const player=v.trim();
    const items=s.items.map(x=>x.id===i.id?Object.assign({},x,{player}):x);
    try{ await saveSet(s.id,{items}); await log(s,player?"assign":"unassign",{itemId:i.id,itemLabel:i.label,player:player||i.player||""}); s.items=items; assignGrid(s); }catch(e){ fail(e); } });
}

// ---------- coach: return ----------
function returnSet(s){
  const n=counts(s).usable;
  sheet(`${back()}<h3 style="margin-top:8px">Return set</h3><p class="sub">${esc(s.team)}: ${esc(s.name)}. The AD checks it and confirms; you get the receipt then.</p>
    <label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="rt-drop"> I'm leaving it in the office (drop-off)</label>
    <label id="rt-phW" hidden style="display:grid;gap:3px;margin:6px 0"><span class="lbl">Photo of the bin (your proof it reached the building)</span><input type="file" accept="image/*" capture="environment" id="rt-ph"></label>
    <button class="eqBig" id="rt-all">All back: return ${n} items</button>
    <details><summary style="cursor:pointer;font-weight:700">Some items aren't coming back as-is</summary><p class="small muted">Mark only the exceptions. Everything else is recorded as returned.</p>${exceptionPicker(s,["missing","damaged","attention"])}<button class="btn" id="rt-next" style="margin-top:8px">Next: who and why</button><div id="rt-det"></div></details>`);
  bindBack(()=>setDetail(s.id));
  $("rt-drop").onchange=()=>{ $("rt-phW").hidden=!$("rt-drop").checked; };
  let exc=[];
  const go=async()=>{ const drop=$("rt-drop").checked; let photo=null;
    if(drop){ const f=$("rt-ph").files[0]; if(!f){ ctx.toast("Add a photo of the bin for a drop-off."); return; } try{ photo=await photoData(f); }catch(_){ ctx.toast("Couldn't read that photo."); return; } }
    readDetails(exc);
    try{ const ref=await C("eqMoves").add({setId:s.id,team:s.team,setName:s.name,type:"return",by:ctx.me()||"",byName:ctx.myName?ctx.myName():"",at:firebase.firestore.FieldValue.serverTimestamp(),manifestCount:n,exceptions:exc,allBack:!exc.length,dropoff:drop,photo});
      await saveSet(s.id,{status:"return_pending",pendingReturn:{moveId:ref.id,exceptions:exc,dropoff:drop,by:me()}}); ctx.toast("Returned. The AD will verify it."); setDetail(s.id); }catch(e){ fail(e); } };
  $("rt-all").onclick=()=>{ exc=[]; go(); };
  $("rt-next").onclick=()=>{ exc=readExceptions(s); if(!exc.length){ ctx.toast("Nothing marked. Use \"All back\" instead."); return; }
    $("rt-det").innerHTML=detailFields(exc)+`<button class="eqBig" id="rt-ex">Return ${n-exc.reduce((a,e)=>a+(e.type==="missing"?(e.qty||1):0),0)} of ${n} items</button>`; $("rt-ex").onclick=go; };
}

// ---------- AD: verify ----------
function verify(s){
  const pr=s.pendingReturn||{exceptions:[]}; const n=counts(s).usable;
  const missing=(pr.exceptions||[]).reduce((a,e)=>a+(e.type==="missing"?(e.qty||1):0),0);
  sheet(`${back()}<h3 style="margin-top:8px">Verify the return</h3><p class="sub">${esc(s.team)}: ${esc(s.name)}. ${pr.dropoff?"Drop-off: see the coach's photo in the history below.":""}</p>
    <div class="eqRcpt"><div class="h">The coach reported</div>${(pr.exceptions||[]).length?pr.exceptions.map(e=>`<div>${excText(e,s.items)}</div>`).join(""):"<div>All back</div>"}</div>
    <button class="eqBig" id="vf-ok">Confirm return: ${n-missing} of ${n} items home</button>
    <details><summary style="cursor:pointer;font-weight:700">What I counted is different</summary><p class="small muted">Mark what you found that the coach didn't report. Their report stays on record next to yours.</p>${exceptionPicker(s,["missing","damaged","attention"])}<button class="btn" id="vf-next" style="margin-top:8px">Next</button><div id="vf-det"></div></details>
    <span class="lbl" style="display:block;margin-top:12px">History</span><div id="vf-hist"></div>`);
  bindBack(()=>setDetail(s.id));
  loadMoves(s.id).then(mv=>{ if($("vf-hist"))$("vf-hist").innerHTML=receiptsHtml(mv.slice(0,3),s); }).catch(()=>{});
  let extra=[];
  const go=async()=>{ readDetails(extra); const all=(pr.exceptions||[]).concat(extra);
    const items=applyExceptions(s.items,all).map(i=>i.kind==="counted"?i:Object.assign({},i,{player:""}));
    try{ await log(s,"verify",{ref:pr.moveId||null,manifestCount:n,exceptions:all,allBack:!all.length,note:extra.length?"AD's count differed from the coach's report":"Matches the coach's report",to:pr.by||(s.holder&&s.holder.email)||"",toName:s.holder&&s.holder.name||""});
      await saveSet(s.id,{status:"storage",holder:null,pendingReturn:null,items}); ctx.toast("Return verified. The coach's receipt is on record."); setDetail(s.id); }catch(e){ fail(e); } };
  $("vf-ok").onclick=()=>{ extra=[]; go(); };
  $("vf-next").onclick=()=>{ extra=readExceptions(s); if(!extra.length){ ctx.toast("Nothing marked."); return; } $("vf-det").innerHTML=detailFields(extra)+`<button class="eqBig" id="vf-ex">Confirm with my count</button>`; $("vf-ex").onclick=go; };
}

// ---------- AD: correction, batch, retire ----------
function correction(s){
  sheet(`${back()}<h3 style="margin-top:8px">Correction</h3><p class="sub">Nothing already confirmed is edited. This adds a correction entry beside the original, and changes the item status from here on.</p>
    ${exceptionPicker(s,["found","missing","damaged","attention","retired"],{includeMissing:true})}
    <label style="display:grid;gap:3px;margin-top:8px"><span class="lbl">What happened (required)</span><textarea id="cr-n" placeholder="Jersey #7 turned up in the band room"></textarea></label>
    <button class="btn primary" id="cr-go" style="margin-top:8px">Add correction</button>`);
  bindBack(()=>setDetail(s.id));
  $("cr-go").onclick=async()=>{ const exc=readExceptions(s); const note=$("cr-n").value.trim(); if(!note){ ctx.toast("Say what happened."); return; }
    try{ await log(s,"correction",{exceptions:exc,note}); await saveSet(s.id,{items:applyExceptions(s.items,exc)}); setDetail(s.id); }catch(e){ fail(e); } };
}
function addBatch(s){
  sheet(`${back()}<h3 style="margin-top:8px">Add replacement batch</h3><div class="frm">
    <label><span class="lbl">Order date</span><input type="date" id="ab-od" value="${todayIso()}"></label>
    ${s.category==="aed"?`<label><span class="lbl">Expiry date printed on the unit</span><input type="date" id="ab-exp"></label>`:""}
    <label><span class="lbl">Vendor (optional)</span><input type="text" id="ab-ven"></label>
    <label><span class="lbl">Cost (optional, $)</span><input type="number" min="0" step="0.01" id="ab-cost"></label>
    <label><span class="lbl">Items, one line each</span><textarea id="ab-man" placeholder="Jersey #26-27&#10;Basketball x2"></textarea></label>
    <button class="btn primary" id="ab-go">Add batch</button></div>`);
  bindBack(()=>setDetail(s.id));
  $("ab-go").onclick=async()=>{ const bId="b_"+rid(); const items=parseManifest($("ab-man").value,bId); if(!items.length){ ctx.toast("Add at least one line."); return; }
    const b={id:bId,orderedOn:$("ab-od").value,vendor:$("ab-ven").value.trim(),costCents:$("ab-cost").value?Math.round(+$("ab-cost").value*100):null,expiresOn:$("ab-exp")&&$("ab-exp").value||null};
    try{ await saveSet(s.id,{items:s.items.concat(items),batches:(s.batches||[]).concat([b])}); await log(s,"batch",{batchId:bId,note:counts({items}).total+" items added ("+(b.orderedOn||"no date")+")"}); setDetail(s.id); }catch(e){ fail(e); } };
}

// ---------- AD: inventory & forecast ----------
function forecast(){
  const today=todayIso(); const wins=nextWindows(today);
  const due=[]; sets.forEach(s=>(s.batches||[]).forEach(b=>{ const rd=reorderDate(s,b); if(rd&&rd<=wins[wins.length-1].date){ const c=counts(s,b.id); if(c.total-c.retired>0)due.push({s,b,rd,c}); } }));
  due.sort((a,b)=>a.rd.localeCompare(b.rd));
  const winName=w=>w.win==="sep"?"September window ("+fmtD(w.date)+"): basketball":"July window ("+fmtD(w.date)+"): volleyball, baseball, softball and most others";
  sheet(`${back()}<h3 style="margin-top:8px">Inventory &amp; forecast</h3>
    ${wins.map(w=>{ const list=due.filter(d=>d.rd<=w.date&&STD(d.s.category).win===w.win); return `<div class="eqStrip" style="cursor:default">${esc(winName(w))}<small>${list.length?list.length+" batch"+(list.length===1?"":"es")+" due":"Nothing due"}</small></div>
      ${list.map(d=>{ const st=STD(d.s.category); const age=d.b.orderedOn?today.slice(0,4)-d.b.orderedOn.slice(0,4):"?"; return `<div class="eqRcpt"><div class="h">${esc(d.s.team)}: ${esc(d.s.name)}</div><div class="m">Reorder ${esc(fmtD(d.rd))}${d.rd<today?" (past due)":""}</div>
        <div>Why: ${esc(st.name)}: accepted usage ${st.uniform?esc(d.s.rotationYears+" yr (handbook)"):st.years?st.years+" yr":"by expiry date"} (${esc(st.basis)}). Ordered ${esc(d.b.orderedOn?fmtD(d.b.orderedOn):"?")}, ${age} yr old. ${d.c.usable} of ${d.c.total} usable${d.c.missing?", "+d.c.missing+" lost":""}${d.c.retired?", "+d.c.retired+" retired":""}.</div></div>`; }).join("")}`; }).join("")}
    <span class="lbl" style="display:block;margin-top:12px">Full inventory</span>
    ${[...new Set(sets.map(s=>s.team))].sort().map(t=>`<div style="font-weight:700;margin:10px 0 2px">${esc(t)}</div>`+sets.filter(s=>s.team===t).map(s=>{ const c=counts(s); const yrs=(s.batches||[]).map(b=>b.orderedOn?b.orderedOn.slice(0,4):"?"); return `<div class="eqRow"><div>${esc(s.name)}<br><span class="small muted">${esc(STD(s.category).name)} · ordered ${esc([...new Set(yrs)].join(", "))}${s.location?" · "+esc(s.location):""}</span></div><div class="r"><span class="eqChip">${c.usable}/${c.total} usable</span><button class="btn" data-set="${esc(s.id)}">Open</button></div></div>`; }).join("")).join("")||'<p class="small muted">No sets yet.</p>'}`);
  bindBack(adHome); document.querySelectorAll("#eqSheet [data-set]").forEach(b=>b.onclick=()=>setDetail(b.dataset.set));
}

// ---------- AD: summer audit ----------
function auditPick(){
  const teams=[...new Set(sets.map(s=>s.team))].sort();
  sheet(`${back()}<h3 style="margin-top:8px">Summer audit</h3><p class="sub">Pick a team, then tick off what you physically see. Anything on the books that you don't see, and that isn't logged out or missing, is a discrepancy.</p>
    ${teams.map(t=>`<button class="eqCard" style="margin:4px" data-t="${esc(t)}"><b>${esc(t)}</b></button>`).join("")}`);
  bindBack(adHome); document.querySelectorAll("#eqSheet [data-t]").forEach(b=>b.onclick=()=>audit(b.dataset.t));
}
function audit(team){
  const list=sets.filter(s=>s.team===team&&s.status==="storage"); const away=sets.filter(s=>s.team===team&&s.status!=="storage");
  sheet(`${back()}<h3 style="margin-top:8px">Audit: ${esc(team)}</h3>
    ${away.length?`<p class="small muted">Not counted (logged out): ${away.map(s=>esc(s.name+" ("+(STATUS[s.status]||s.status)+(s.holder?", "+(s.holder.name||s.holder.email):"")+")")).join("; ")}</p>`:""}
    ${list.map(s=>`<div style="font-weight:700;margin:12px 0 4px">${esc(s.name)}${s.location?' <span class="small muted">'+esc(s.location)+'</span>':""}</div>
      <div class="eqGrid">${(s.items||[]).filter(i=>i.kind!=="counted"&&i.status!=="retired"&&i.status!=="missing").map(i=>`<button data-au="${s.id}|${esc(i.id)}">${esc(i.num!=null?"#"+i.num:i.label)}<small>${esc(i.num!=null?i.label.replace(/\s*#\d+$/,""):"")}</small></button>`).join("")}</div>
      ${(s.items||[]).filter(i=>i.kind==="counted").map(i=>`<div class="eqRow"><div>${esc(i.label)} <span class="small muted">(${Math.max(0,i.qty-(+i.missing||0)-(+i.retired||0))} on the books)</span></div><div class="r"><input type="number" min="0" data-ac="${s.id}|${esc(i.id)}" placeholder="Counted" style="width:100px"></div></div>`).join("")}`).join("")||'<p class="small muted">No sets in storage for this team.</p>'}
    ${list.length?`<button class="eqBig" id="au-go">Finish audit</button><div id="au-res"></div>`:""}`);
  bindBack(auditPick);
  document.querySelectorAll("#eqSheet [data-au]").forEach(b=>b.onclick=()=>b.classList.toggle("on"));
  if($("au-go"))$("au-go").onclick=async()=>{
    const res=list.map(s=>{ const seen={}; document.querySelectorAll(`#eqSheet [data-au^="${s.id}|"].on`).forEach(b=>seen[b.dataset.au.split("|")[1]]=1);
      document.querySelectorAll(`#eqSheet [data-ac^="${s.id}|"]`).forEach(x=>{ if(x.value!=="")seen[x.dataset.ac.split("|")[1]]=+x.value; else { const i=s.items.find(y=>y.id===x.dataset.ac.split("|")[1]); seen[i.id]=Math.max(0,i.qty-(+i.missing||0)-(+i.retired||0)); } });
      return {s,gaps:auditGaps(s,seen)}; });
    try{ for(const r of res)await log(r.s,"audit",{exceptions:r.gaps.map(g=>({itemId:g.itemId,label:g.label,type:"missing",qty:g.short>1||r.s.items.find(i=>i.id===g.itemId).kind==="counted"?g.short:null,note:"Not seen in summer audit"})),note:r.gaps.length?r.gaps.length+" discrepanc"+(r.gaps.length===1?"y":"ies"):"Everything accounted for"}); }catch(e){ fail(e); return; }
    $("au-res").innerHTML=res.map(r=>`<div class="eqRcpt"><div class="h">${esc(r.s.name)}</div>${r.gaps.length?r.gaps.map(g=>`<div>${esc(g.label)}${g.short>1?" ×"+g.short:""}: not seen</div>`).join(""):"<div>Everything accounted for</div>"}</div>`).join("")+'<p class="small muted">Saved to each set\'s history. Statuses weren\'t changed; use Correction on a set to mark items missing once you\'ve looked.</p>';
  };
}

// ---------- coach: home ----------
function coachHome(){
  const mine=sets.filter(s=>s.holder&&s.holder.email===me());
  const pend=mine.filter(s=>s.status==="out_pending"), out=mine.filter(s=>s.status==="out"), ret=mine.filter(s=>s.status==="return_pending");
  const row=s=>`<div class="eqRow"><div><b>${esc(s.team)}: ${esc(s.name)}</b><br><span class="small muted">${esc(STATUS[s.status])}</span></div><div class="r"><button class="btn${s.status==="out_pending"?" primary":""}" data-set="${esc(s.id)}">${s.status==="out_pending"?"Confirm receipt":"Open"}</button></div></div>`;
  sheet(`<h3 id="eqTitle">My equipment</h3><p class="sub">Sets checked out to you. Every handoff is confirmed by both of you, and you keep the same receipt the AD does.</p>
    ${pend.length?`<div class="eqStrip" style="cursor:default">${pend.length} set${pend.length===1?"":"s"} waiting for you to confirm what you received</div>`+pend.map(row).join(""):""}
    ${out.length?`<span class="lbl" style="display:block;margin-top:10px">With you</span>`+out.map(row).join(""):""}
    ${ret.length?`<span class="lbl" style="display:block;margin-top:10px">Returned, waiting for the AD</span>`+ret.map(row).join(""):""}
    ${mine.length?"":'<p class="small muted">Nothing is checked out to you.</p>'}
    <div class="row" style="margin-top:10px"><button class="btn" id="eq-close">Close</button></div>`);
  $("eq-close").onclick=ctx.closeSheet; document.querySelectorAll("#eqSheet [data-set]").forEach(b=>b.onclick=()=>setDetail(b.dataset.set));
}

// ---------- wiring ----------
function watch(){
  if(unsub)unsub();
  const q=ctx.isAD()?C("eqSets"):C("eqSets").where("team","in",ctx.coachTeams().slice(0,10));
  unsub=q.onSnapshot(sn=>{ sets=sn.docs.map(d=>Object.assign({id:d.id},d.data())); const t=$("eqTitle"); if(t&&!$("eqSheet").hidden)(ctx.isAD()?adHome:coachHome)(); },
    e=>{ console.error(e); sheet('<h3>Equipment</h3><p>Couldn\'t load equipment. The Firestore rules for Equipment need publishing first.</p><button class="btn" id="eq-close">Close</button>'); $("eq-close").onclick=ctx.closeSheet; });
}
const api={STANDARDS,reorderDate,nextWindows,counts,parseManifest,applyExceptions,auditGaps};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
else root.Equipment=Object.assign(api,{
  init(c){ ctx=c; if(!document.getElementById("eqCss")){ const st=document.createElement("style"); st.id="eqCss"; st.textContent=CSS; document.head.appendChild(st); } },
  open(){ if(!ctx)return; sheet('<h3 id="eqTitle">Equipment</h3><p class="small muted">Loading…</p>'); ctx.showSheet("eqSheet"); if(!ctx.isAD()&&!ctx.coachTeams().length){ sheet('<h3>Equipment</h3><p>Equipment is for coaches and the AD.</p>'); return; }
    watch(); setTimeout(()=>{ if($("eqTitle")&&/Loading/.test($("eqSheet").textContent))(ctx.isAD()?adHome:coachHome)(); },1200); }
});
})(typeof window!=="undefined"?window:globalThis);
