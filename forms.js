/* Incident forms: Medical incident and Incident report (behavior), filed by coaches and the AD from a phone.
   Decisions (Andrew, Nov 30, 2026):
   - Both forms ask every question on the district's paper "Accident/Incident Report Form" (Sandoval CUSD 501), in its
     order, so any report prints as that form. "Class" and "Teacher" become sport/team and coach.
   - Medical adds removal from play, a suspected concussion, emergency care, parent notification and referral. A suspected
     concussion opens the return-to-learn / return-to-play tracker from the concussion protocol draft.
   - Behavior adds the type of behavior, ejection by an official, the coach's action and parent contact.
   - Who sees what: behavior reports go to the AD only (he brings in admin himself). Medical reports go to the AD and the
     school nurse (coaches entry with role "nurse"). The coach who filed a report can see it. Ryan sees both through ad@.
   - Alerts: email to ad@ for both kinds, and to the nurse for medical. No student name or health details in any email.
   - Records are locked once submitted. Anything later is a dated follow-up underneath. The saved PDF is the official copy;
     signing in counts as the signature.
   Firestore: reports/{id} (locked except the AD's review status), reportNotes/{id} (append-only).
*/
(function(root){
"use strict";

// ---------- protocol steps (Sandoval Concussion RTL/RTP Protocol, draft Nov 30, 2026) ----------
const TRACK=[
  {key:"rtl1",grp:"Return to learn",label:"1. Rest at home"},
  {key:"rtl2",grp:"Return to learn",label:"2. Schoolwork at home"},
  {key:"rtl3",grp:"Return to learn",label:"3. Part-time school"},
  {key:"rtl4",grp:"Return to learn",label:"4. Full-time school"},
  {key:"rtp1",grp:"Return to play",label:"1. Symptom-limited activity"},
  {key:"rtp2",grp:"Return to play",label:"2. Light aerobic exercise"},
  {key:"rtp3",grp:"Return to play",label:"3. Sport-specific exercise"},
  {key:"gate1",grp:"Gate before Step 4",label:"Return to learn finished"},
  {key:"gate2",grp:"Gate before Step 4",label:"Written clearance from physician, athletic trainer, PA or APRN"},
  {key:"gate3",grp:"Gate before Step 4",label:"IHSA/IESA Post-concussion Consent Form signed"},
  {key:"rtp4",grp:"Return to play",label:"4. Non-contact team drills"},
  {key:"rtp5",grp:"Return to play",label:"5. Full-contact practice"},
  {key:"rtp6",grp:"Return to play",label:"6. Return to competition"}
];
const KIND={medical:"Medical incident",behavior:"Incident report"};
const REMOVED_BY=["Coach","Official","Athletic trainer","Parent or guardian","Student","Other"];

// Latest mark per tracker step wins (marks are append-only; "undo" is a new mark).
function trackerState(notes){
  const st={};
  (notes||[]).filter(n=>n.type==="step").sort((a,b)=>ms(a.at)-ms(b.at)).forEach(n=>{ st[n.step]=n.done?{date:n.date,by:n.byName||n.by,at:n.at}:null; });
  return st;
}
function nextStep(st){ const t=TRACK.find(s=>!st[s.key]); return t||null; }
function canStartRtp4(st){ return !!(st.gate1&&st.gate2&&st.gate3); }
const ms=t=>t&&t.toMillis?t.toMillis():t&&t.seconds!=null?t.seconds*1000:t?+new Date(t):0;

// Required fields per kind. Returns a list of human-readable problems.
function validate(r){
  const p=[];
  if(!r.student)p.push("Student's name");
  if(!r.team)p.push("Sport / team");
  if(!r.date)p.push("Date");
  if(!r.time)p.push("Time of incident");
  if(!r.location)p.push("Location");
  if(!r.describe)p.push(r.kind==="medical"?"Describe the injury or illness":"Describe the incident");
  if(r.kind==="medical"){
    const m=r.med||{};
    if(!m.removed)p.push("Removed from play?");
    if(m.removed==="yes"&&!m.removedBy)p.push("Who removed the student");
    if(!m.concussion)p.push("Concussion suspected?");
    if(!m.ems)p.push("911 / EMS called?");
    if(!m.parent)p.push("Parent or guardian notified?");
    if(!m.referred)p.push("Referred for evaluation?");
  } else {
    const b=r.beh||{};
    if(!b.type)p.push("Type of behavior");
    if(!b.ejected)p.push("Ejected by an official?");
    if(!b.parent)p.push("Parent or guardian contacted?");
  }
  return p;
}

// ---------- screens ----------
let ctx=null, reports=[], unsub=null, notes=[], unsubN=null, openId=null, draft=null;
const $=id=>document.getElementById(id), esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const C=n=>ctx.fdb.collection(n);
const pad=n=>String(n).padStart(2,"0");
const todayIso=()=>{ const d=new Date(); return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()); };
const nowHM=()=>{ const d=new Date(); return pad(d.getHours())+":"+pad(d.getMinutes()); };
const MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const fmtD=s=>{ if(!s)return ""; const [y,m,d]=s.split("-").map(Number); return MON[m-1]+" "+d+", "+y; };
const fmt12=t=>{ const m=String(t||"").match(/^(\d{1,2}):(\d{2})/); if(!m)return t||""; let h=+m[1]; const ap=h>=12?"PM":"AM"; h=h%12||12; return h+":"+m[2]+" "+ap; };
const fmtWhen=t=>{ const v=ms(t); if(!v)return ""; return new Date(v).toLocaleString([], {month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"}); };
const me=()=>(ctx.me()||"").toLowerCase();
const yn=v=>v==="yes"?"Yes":v==="no"?"No":v==="na"?"Not participating":"";
const isAD=()=>!!ctx.isAD(), isNurse=()=>!!(ctx.isNurse&&ctx.isNurse());
// Administration (superintendent and principals, role "admin"): view-only medical and behavior reports (Andrew, Dec 19). Never files, reviews or adds notes.
const isAdmView=()=>!isAD()&&!isNurse()&&!!(ctx.isSchoolAdmin&&ctx.isSchoolAdmin());
function canFile(){ return isAD()||ctx.coachTeams().length>0; }
function canReviewTracker(r){ return isAD()||(isNurse()&&r.kind==="medical"); }

const CSS=`
.fm h3{margin:0 0 6px}.fm .sub{color:var(--muted);font-size:13px;margin:0 0 10px}
.fmBig{width:100%;padding:14px;font-size:17px;font-weight:800;border-radius:10px;border:2px solid var(--ink);background:var(--ink);color:var(--surface);cursor:pointer;margin:6px 0}
.fmPick{display:grid;gap:10px;margin:10px 0}
.fmPick button{text-align:left;border:2px solid var(--line);border-radius:10px;padding:14px;background:var(--surface);font:inherit;color:inherit;cursor:pointer}
.fmPick button b{display:block;font-size:17px}.fmPick button span{color:var(--muted);font-size:13px}
.fmRow{display:flex;justify-content:space-between;gap:10px;align-items:center;border-bottom:1px solid var(--line);padding:8px 0;flex-wrap:wrap}
.fmChip{display:inline-block;border:1px solid var(--line);border-radius:12px;padding:1px 8px;font-size:12px;margin:2px 4px 0 0;white-space:nowrap}
.fmChip.k{border-color:var(--ink);font-weight:700}
.fm label{display:block;margin:10px 0 0}.fm label .lbl{display:block;font-weight:700;font-size:14px;margin-bottom:3px}
.fm input[type=text],.fm input[type=date],.fm input[type=time],.fm select,.fm textarea{width:100%;box-sizing:border-box;font-size:16px;padding:9px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:inherit}
.fm textarea{min-height:84px}
.fmSeg{display:flex;gap:6px;flex-wrap:wrap}.fmSeg button{flex:1;min-width:84px;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--surface);font:inherit;font-weight:700;color:inherit;cursor:pointer}
.fmSeg button[aria-pressed=true]{border:2px solid var(--ink);background:var(--ink);color:var(--surface)}
.fmSec{margin:16px 0 4px;padding-top:8px;border-top:2px solid var(--ink);font-weight:800}
.fmNote{border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin:6px 0;font-size:14px}.fmNote .m{color:var(--muted);font-size:12px}
.fmWarn{border:2px solid var(--ink);border-radius:8px;padding:8px 12px;margin:8px 0;font-weight:700}
.fm dl{margin:0}.fm dt{font-weight:700;font-size:13px;margin-top:8px;color:var(--muted)}.fm dd{margin:2px 0 0;white-space:pre-wrap}
.fmStep{display:flex;justify-content:space-between;align-items:center;gap:8px;border-bottom:1px solid var(--line);padding:6px 0}
.fmStep .d{font-size:13px;color:var(--muted)}.fmStep.done b::before{content:"\\2713  "}
.fmGrp{font-weight:700;margin-top:10px;font-size:13px;text-transform:uppercase;letter-spacing:.04em}
.fmErr{color:var(--ink);font-weight:700;margin-top:8px}
`;
function sheet(html){ $("fmSheet").innerHTML=`<div class="fm">${html}</div>`; $("fmSheet").scrollTop=0; }
function back(){ return '<button class="btn" data-back>&larr; Back</button>'; }
function bindBack(fn){ const b=document.querySelector("#fmSheet [data-back]"); if(b)b.onclick=fn; }

function visible(){
  return reports.slice().sort((a,b)=>ms(b.at)-ms(a.at));
}
function row(r){
  const conc=r.kind==="medical"&&r.med&&r.med.concussion==="yes";
  return `<div class="fmRow"><div><b>${esc(KIND[r.kind])}: ${esc(r.team)}</b><br><span class="small muted">${esc(fmtD(r.date))}${r.time?" · "+esc(fmt12(r.time)):""} · ${esc(r.student)} · filed by ${esc(r.byName||r.by)}</span></div>
    <div>${r.status==="reviewed"?'<span class="fmChip">Reviewed</span>':'<span class="fmChip k">Needs review</span>'}${conc?'<span class="fmChip k">Concussion protocol</span>':""}<button class="btn" data-open="${esc(r.id)}">Open</button></div></div>`;
}
let filter="open";
function home(){
  const all=visible();
  const list=isAD()||isNurse()||isAdmView()?all.filter(r=>filter==="all"||(filter==="open"?r.status!=="reviewed":filter==="conc"?(r.med&&r.med.concussion==="yes"):r.kind===filter)):all;
  const title=isAD()?"Incident reports":isNurse()?"Medical reports":isAdmView()?"Incident reports (view only)":"My incident reports";
  const sub=isAD()?"Medical incidents and behavior reports from coaches. Medical ones also go to the school nurse.":isNurse()?"Every medical incident a coach or the AD files. You get an email for each new one.":isAdmView()?"Medical incidents and behavior reports from coaches and the ADs. View only.":"Reports you've filed. Once you submit, a report is locked; add anything later as a follow-up.";
  const tabs=isAD()?[["open","Needs review"],["all","All"],["medical","Medical"],["behavior","Behavior"],["conc","Concussion protocol"]]:isNurse()?[["open","Needs review"],["all","All"],["conc","Concussion protocol"]]:isAdmView()?[["open","Needs review"],["all","All"],["medical","Medical"],["behavior","Behavior"],["conc","Concussion protocol"]]:[];
  sheet(`<h3 id="fmTitle">${title}</h3><p class="sub">${sub}</p>
    ${canFile()?'<button class="fmBig" id="fm-new">Report an incident</button>':""}
    ${tabs.length?`<div class="fmSeg" style="margin:8px 0">${tabs.map(([k,l])=>`<button data-f="${k}" aria-pressed="${filter===k}">${l}</button>`).join("")}</div>`:""}
    ${list.map(row).join("")||'<p class="small muted">No reports here.</p>'}
    <div class="row" style="margin-top:12px;gap:8px;flex-wrap:wrap"><button class="btn" id="fm-blank">Print a blank form</button><button class="btn" id="fm-close">Close</button></div>`);
  if($("fm-new"))$("fm-new").onclick=pickType;
  $("fm-close").onclick=ctx.closeSheet; $("fm-blank").onclick=()=>printReport(null);
  document.querySelectorAll("#fmSheet [data-f]").forEach(b=>b.onclick=()=>{ filter=b.dataset.f; home(); });
  document.querySelectorAll("#fmSheet [data-open]").forEach(b=>b.onclick=()=>detail(b.dataset.open));
}

function pickType(){
  sheet(`${back()}<h3 style="margin-top:8px">What happened?</h3>
    <div class="fmPick"><button data-k="medical"><b>Medical incident</b><span>An injury, illness or possible concussion. Goes to the AD and the school nurse.</span></button>
    <button data-k="behavior"><b>Incident report</b><span>Player behavior: conduct, an ejection, a fight. Goes to the AD.</span></button></div>`);
  bindBack(home);
  document.querySelectorAll("#fmSheet [data-k]").forEach(b=>b.onclick=()=>{ draft=newDraft(b.dataset.k); form(); });
}
function newDraft(kind){
  const teams=isAD()?ctx.teams():ctx.coachTeams();
  return {kind,team:teams.length===1?teams[0]:"",student:"",grade:"",coach:ctx.myName()||"",date:todayIso(),time:nowHM(),location:"",event:"",
    describe:"",facts:"",comments:"",witnesses:"",med:{},beh:{},enteredFromPaper:false};
}
// Today's games and practices for a team, to fill in location and event.
function eventsFor(team,date){
  const out=[];
  (ctx.games()||[]).filter(g=>g.team===team&&g.date===date&&!g.cancelled).forEach(g=>out.push({label:"Game "+(g.ha==="A"?"@ ":"vs ")+g.opp+(g.time?" · "+g.time:""),loc:g.ha==="A"?("@ "+g.opp):(g.facility||"")}));
  (ctx.practices()||[]).filter(p=>p.team===team&&p.date===date&&!p.cancelled).forEach(p=>out.push({label:"Practice"+(p.start?" · "+fmt12(p.start):""),loc:p.facility==="Other"?(p.other||""):(p.facility||"")}));
  return out;
}
async function rosterNames(team){
  try{ const s=await C("rosters").doc(encodeURIComponent(team)).get(); return s.exists?(s.data().players||[]):[]; }catch(_){ return []; }
}
function seg(name,val,opts){ return `<div class="fmSeg" data-seg="${name}">${opts.map(([v,l])=>`<button type="button" data-v="${v}" aria-pressed="${val===v}">${l}</button>`).join("")}</div>`; }
function field(lbl,html){ return `<label><span class="lbl">${lbl}</span>${html}</label>`; }

function form(){
  const d=draft, teams=isAD()?ctx.teams():ctx.coachTeams(), m=d.med, b=d.beh;
  const evs=d.team?eventsFor(d.team,d.date):[];
  sheet(`${back()}<h3 style="margin-top:8px">${KIND[d.kind]}</h3>
    <p class="sub">Sandoval CUSD 501 Accident/Incident Report. Once you submit, it's locked; anything later is added as a follow-up.</p>
    ${field("Sport / team",`<select id="f-team"><option value="">Pick a team</option>${teams.map(t=>`<option${t===d.team?" selected":""}>${esc(t)}</option>`).join("")}</select>`)}
    ${field("Student's name",`<input type="text" id="f-student" list="f-roster" value="${esc(d.student)}" autocomplete="off"><datalist id="f-roster"></datalist>`)}
    ${field("Grade",`<input type="text" id="f-grade" value="${esc(d.grade)}" inputmode="numeric">`)}
    ${field("Coach",`<input type="text" id="f-coach" value="${esc(d.coach)}">`)}
    ${field("Date",`<input type="date" id="f-date" value="${esc(d.date)}">`)}
    ${field("Time of incident",`<input type="time" id="f-time" value="${esc(d.time)}">`)}
    ${evs.length?field("Today's schedule",`<select id="f-ev"><option value="">Pick to fill in the location</option>${evs.map((e,i)=>`<option value="${i}"${d.event===e.label?" selected":""}>${esc(e.label)}</option>`).join("")}</select>`):""}
    ${field("Location",`<input type="text" id="f-loc" value="${esc(d.location)}">`)}
    ${field(d.kind==="medical"?"Describe the injury or illness":"Describe the incident",`<textarea id="f-desc">${esc(d.describe)}</textarea>`)}
    ${field("Pertinent facts surrounding the accident/incident",`<textarea id="f-facts">${esc(d.facts)}</textarea>`)}
    ${d.kind==="medical"?`<div class="fmSec">Medical</div>
      ${field("Removed from play?",seg("removed",m.removed,[["yes","Yes"],["no","No"],["na","Not participating"]]))}
      <div id="f-remWrap"${m.removed==="yes"?"":" hidden"}>
        ${field("Who removed the student?",`<select id="f-remBy"><option value="">Pick one</option>${REMOVED_BY.map(x=>`<option${m.removedBy===x?" selected":""}>${x}</option>`).join("")}</select>`)}
        ${field("Time removed",`<input type="time" id="f-remTime" value="${esc(m.removedTime||"")}">`)}</div>
      ${field("Concussion suspected?",seg("concussion",m.concussion,[["yes","Yes"],["no","No"]]))}
      <div id="f-concNote" class="fmWarn"${m.concussion==="yes"?"":" hidden"}>No return to play today. Submitting starts the concussion protocol: return to learn, then return to play, with written clearance and the parent consent form before team practice.</div>
      ${field("911 / EMS called?",seg("ems",m.ems,[["yes","Yes"],["no","No"]]))}
      ${field("Parent or guardian notified?",seg("parent",m.parent,[["yes","Yes"],["no","No"]]))}
      <div id="f-parWrap"${m.parent==="yes"?"":" hidden"}>${field("Who was notified, how and when",`<input type="text" id="f-parWho" value="${esc(m.parentWho||"")}" placeholder="Name, phone or in person, time">`)}</div>
      ${field("Student released to",`<input type="text" id="f-released" value="${esc(m.releasedTo||"")}" placeholder="Parent or guardian, EMS, back to class…">`)}
      ${field("Referred for evaluation (physician, athletic trainer, PA or APRN)?",seg("referred",m.referred,[["yes","Yes"],["no","No"]]))}`
    :`<div class="fmSec">Behavior</div>
      ${field("Type of behavior",`<input type="text" id="f-btype" value="${esc(b.type||"")}">`)}
      ${field("Ejected by an official?",seg("ejected",b.ejected,[["yes","Yes"],["no","No"]]))}
      ${field("What the coach did",`<textarea id="f-baction">${esc(b.action||"")}</textarea>`)}
      ${field("Parent or guardian contacted?",seg("bparent",b.parent,[["yes","Yes"],["no","No"]]))}
      <div id="f-bparWrap"${b.parent==="yes"?"":" hidden"}>${field("Who was contacted, how and when",`<input type="text" id="f-bparWho" value="${esc(b.parentWho||"")}">`)}</div>`}
    <div class="fmSec">Other</div>
    ${field("Comments",`<textarea id="f-comm">${esc(d.comments)}</textarea>`)}
    ${field("Witness(es) to incident",`<input type="text" id="f-wit" value="${esc(d.witnesses)}">`)}
    ${isAD()?`<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="f-paper"${d.enteredFromPaper?" checked":""}> Entered from a paper form</label>`:""}
    <p class="small muted" style="margin-top:12px">Signature of person handling incident: your sign-in (${esc(me())}) and the time you submit.</p>
    <div id="f-err" class="fmErr"></div>
    <button class="fmBig" id="f-submit">Submit report</button>`);
  bindBack(()=>{ collect(); pickType(); });
  const re=()=>{ collect(); form(); };
  $("f-team").onchange=re; $("f-date").onchange=re;
  if($("f-ev"))$("f-ev").onchange=()=>{ const e=evs[+$("f-ev").value]; collect(); if(e){ draft.event=e.label; if(e.loc)draft.location=e.loc; } form(); };
  document.querySelectorAll("#fmSheet [data-seg]").forEach(g=>g.querySelectorAll("button").forEach(btn=>btn.onclick=()=>{
    const k=g.dataset.seg, v=btn.dataset.v; collect();
    if(k==="bparent")draft.beh.parent=v; else if(["ejected"].includes(k))draft.beh[k]=v; else draft.med[k]=v;
    form(); const el=document.querySelector(`#fmSheet [data-seg="${k}"]`); if(el&&el.scrollIntoView)el.scrollIntoView({block:"center"});
  }));
  if(d.team)rosterNames(d.team).then(ps=>{ const dl=$("f-roster"); if(dl)dl.innerHTML=ps.map(p=>`<option value="${esc((p.first||"")+" "+(p.last||""))}">`).join(""); });
  $("f-submit").onclick=submit;
}
function collect(){
  const v=id=>$(id)?$(id).value.trim():undefined, d=draft;
  const set=(k,id)=>{ const x=v(id); if(x!==undefined)d[k]=x; };
  set("team","f-team"); set("student","f-student"); set("grade","f-grade"); set("coach","f-coach"); set("date","f-date"); set("time","f-time");
  set("location","f-loc"); set("describe","f-desc"); set("facts","f-facts"); set("comments","f-comm"); set("witnesses","f-wit");
  if($("f-paper"))d.enteredFromPaper=$("f-paper").checked;
  if(d.kind==="medical"){ const m=d.med; if(v("f-remBy")!==undefined)m.removedBy=v("f-remBy"); if(v("f-remTime")!==undefined)m.removedTime=v("f-remTime");
    if(v("f-parWho")!==undefined)m.parentWho=v("f-parWho"); if(v("f-released")!==undefined)m.releasedTo=v("f-released"); }
  else { const b=d.beh; if(v("f-btype")!==undefined)b.type=v("f-btype"); if(v("f-baction")!==undefined)b.action=v("f-baction"); if(v("f-bparWho")!==undefined)b.parentWho=v("f-bparWho"); }
}
async function submit(){
  collect(); const d=draft, probs=validate(d);
  if(probs.length){ $("f-err").textContent="Still needed: "+probs.join(", ")+"."; return; }
  $("f-submit").disabled=true; $("f-submit").textContent="Submitting…";
  const doc=Object.assign({},d,{by:me(),byName:ctx.myName()||"",status:"open",at:firebase.firestore.FieldValue.serverTimestamp()});
  if(d.kind==="medical")delete doc.beh; else delete doc.med;
  try{
    const ref=await C("reports").add(doc);
    draft=null; ctx.toast("Report submitted");
    alertNew(ref.id,d.kind,d.team);
    openId=ref.id; reports.push(Object.assign({id:ref.id},doc,{at:new Date()}));
    detail(ref.id);
  }catch(e){ console.error(e); $("f-submit").disabled=false; $("f-submit").textContent="Submit report";
    $("f-err").textContent=/permission/i.test(String(e&&e.code||e))?"The app isn't set up to save reports yet (its Firestore rules need publishing). Nothing was saved; tell the AD.":"Couldn't submit. Check your connection and try again; nothing was lost on this screen."; }
}
// Email alert with no student name or health details. Uses the email script's "incident" action (ad@, plus the nurse
// for medical). If the script hasn't been updated yet, falls back to its older "notify" action (ad@ only).
async function alertNew(id,kind,team){
  try{
    const d=await C("meta").doc("notify").get(); const url=d.exists&&d.data().url; if(!url)return;
    const token=await ctx.idToken();
    const post=body=>fetch(url,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify(Object.assign({idToken:token},body))}).then(r=>r.json()).catch(()=>({}));
    const j=await post({action:"incident",reportId:id});
    if(j&&j.ok)return; // sent, or already sent for this report: never send a second email
    await post({action:"notify",subject:"New "+(kind==="medical"?"medical incident":"incident report")+": "+team+", needs your review",
      body:"A "+(kind==="medical"?"medical incident":"behavior incident report")+" was filed on the athletics schedule.\n\nTeam: "+team+"\n\nOpen the schedule to read it: "+location.origin+location.pathname+"?report="+encodeURIComponent(id)});
  }catch(_){}
}

// ---------- one report ----------
function detail(id){
  openId=id; const r=reports.find(x=>x.id===id);
  if(!r){ sheet(`${back()}<p style="margin-top:10px">This report isn't available to you, or it's still loading.</p>`); bindBack(home); return; }
  if(unsubN)unsubN();
  let q=C("reportNotes").where("reportId","==",id);
  if(isAdmView()){} // sees all follow-ups, read only
  else if(!isAD()&&!(isNurse()&&r.kind==="medical"))q=q.where("owner","==",me());
  else if(!isAD())q=q.where("kind","==","medical");
  unsubN=q.onSnapshot(sn=>{ notes=sn.docs.map(x=>Object.assign({id:x.id},x.data())); if(openId===id&&$("fmRep"))drawDetail(r); },e=>{ console.error(e); notes=[]; drawDetail(r); });
  notes=[]; drawDetail(r);
}
function drawDetail(r){
  const m=r.med||{}, b=r.beh||{}, conc=r.kind==="medical"&&m.concussion==="yes";
  const st=trackerState(notes), canMark=canReviewTracker(r);
  const fl=notes.filter(n=>n.type!=="step").sort((a,b)=>ms(a.at)-ms(b.at));
  const dd=(k,v)=>v?`<dt>${k}</dt><dd>${esc(v)}</dd>`:"";
  let grp="";
  const track=conc?`<div class="fmSec">Concussion protocol</div>
    ${canStartRtp4(st)?"":'<p class="small" style="margin:4px 0"><b>Return-to-play Step 4 (team practice) waits for all three gate items.</b></p>'}
    ${TRACK.map(s=>{ const h=s.grp!==grp?`<div class="fmGrp">${esc(s.grp)}</div>`:""; grp=s.grp; const x=st[s.key];
      const blocked=["rtp4","rtp5","rtp6"].includes(s.key)&&!canStartRtp4(st)&&!x;
      return h+`<div class="fmStep${x?" done":""}"><div><b>${esc(s.label)}</b>${x?`<div class="d">Done ${esc(fmtD(x.date))} · ${esc(x.by)}</div>`:blocked?'<div class="d">Waiting on the gate</div>':""}</div>
        ${canMark?(x?`<button class="btn" data-undo="${s.key}">Undo</button>`:`<span style="display:flex;gap:6px"><input type="date" data-sd="${s.key}" value="${todayIso()}" style="width:auto"><button class="btn" data-mark="${s.key}"${blocked?" disabled":""}>Done</button></span>`):""}</div>`; }).join("")}`:"";
  sheet(`<div id="fmRep">${back()}<h3 style="margin-top:8px">${esc(KIND[r.kind])}: ${esc(r.team)}</h3>
    <p class="sub">Filed ${esc(fmtWhen(r.at))} by ${esc(r.byName||r.by)}${r.enteredFromPaper?" (entered from a paper form)":""}. ${r.status==="reviewed"?`Reviewed by ${esc(r.reviewedByName||r.reviewedBy||"")} ${esc(fmtWhen(r.reviewedAt))}.`:"<b>Needs review.</b>"}</p>
    <dl>${dd("Student",r.student)}${dd("Grade",r.grade)}${dd("Sport / team",r.team)}${dd("Coach",r.coach)}${dd("Date",fmtD(r.date))}${dd("Time of incident",fmt12(r.time))}${dd("Schedule",r.event)}${dd("Location",r.location)}
    ${dd(r.kind==="medical"?"Injury or illness":"Incident",r.describe)}${dd("Pertinent facts",r.facts)}
    ${r.kind==="medical"?dd("Removed from play",yn(m.removed)+(m.removed==="yes"?(m.removedBy?" · by "+m.removedBy:"")+(m.removedTime?" at "+fmt12(m.removedTime):""):""))+dd("Concussion suspected",yn(m.concussion))+dd("911 / EMS called",yn(m.ems))+dd("Parent or guardian notified",yn(m.parent)+(m.parentWho?" · "+m.parentWho:""))+dd("Released to",m.releasedTo)+dd("Referred for evaluation",yn(m.referred))
      :dd("Type of behavior",b.type)+dd("Ejected by an official",yn(b.ejected))+dd("What the coach did",b.action)+dd("Parent or guardian contacted",yn(b.parent)+(b.parentWho?" · "+b.parentWho:""))}
    ${dd("Comments",r.comments)}${dd("Witnesses",r.witnesses)}</dl>
    ${track}
    <div class="fmSec">Follow-ups</div>
    ${fl.map(n=>`<div class="fmNote">${esc(n.text)}<div class="m">${esc(n.byName||n.by)} · ${esc(fmtWhen(n.at))}</div></div>`).join("")||'<p class="small muted">None yet.</p>'}
    <label><span class="lbl">Add a follow-up</span><textarea id="fm-note" placeholder="Doctor's note received, parent called back, clearance…"></textarea></label>
    <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px"><button class="btn" id="fm-addNote">Add follow-up</button>
      ${isAD()?(r.status==="reviewed"?'<button class="btn" id="fm-reopen">Mark needs review</button>':'<button class="btn primary" id="fm-review">Mark reviewed</button>'):""}
      <button class="btn" id="fm-print">Print / save PDF</button></div></div>`);
  bindBack(()=>{ if(unsubN){unsubN();unsubN=null;} openId=null; home(); });
  if(isAdmView()){ $("fm-note").closest("label").hidden=true; $("fm-addNote").hidden=true; } // view only
  $("fm-addNote").onclick=async()=>{ const t=$("fm-note").value.trim(); if(!t)return; try{ await addNote(r,{type:"note",text:t}); $("fm-note").value=""; ctx.toast("Follow-up added"); }catch(e){ console.error(e); ctx.toast("Couldn't add it. Check your connection."); } };
  $("fm-print").onclick=()=>printReport(r);
  if($("fm-review"))$("fm-review").onclick=()=>setStatus(r,"reviewed");
  if($("fm-reopen"))$("fm-reopen").onclick=()=>setStatus(r,"open");
  document.querySelectorAll("#fmSheet [data-mark]").forEach(btn=>btn.onclick=async()=>{ const k=btn.dataset.mark, dt=(document.querySelector(`#fmSheet [data-sd="${k}"]`)||{}).value||todayIso(); try{ await addNote(r,{type:"step",step:k,done:true,date:dt}); }catch(e){ ctx.toast("Couldn't save. Check your connection."); } });
  document.querySelectorAll("#fmSheet [data-undo]").forEach(btn=>btn.onclick=async()=>{ try{ await addNote(r,{type:"step",step:btn.dataset.undo,done:false}); }catch(e){ ctx.toast("Couldn't save."); } });
}
async function addNote(r,x){
  const n=Object.assign({reportId:r.id,kind:r.kind,team:r.team,owner:r.by,by:me(),byName:ctx.myName()||"",at:firebase.firestore.FieldValue.serverTimestamp()},x);
  await C("reportNotes").add(n);
}
async function setStatus(r,s){
  const patch=s==="reviewed"?{status:"reviewed",reviewedBy:me(),reviewedByName:ctx.myName()||"",reviewedAt:firebase.firestore.FieldValue.serverTimestamp()}:{status:"open",reviewedBy:"",reviewedByName:"",reviewedAt:null};
  try{ await C("reports").doc(r.id).update(patch); Object.assign(r,patch,s==="reviewed"?{reviewedAt:new Date()}:{}); ctx.toast(s==="reviewed"?"Marked reviewed":"Marked needs review"); drawDetail(r); }catch(e){ console.error(e); ctx.toast("Couldn't save."); }
}

// ---------- print / PDF: the district form layout ----------
function printHtml(r){
  const m=(r&&r.med)||{}, b=(r&&r.beh)||{}, v=x=>x?esc(x):"&nbsp;";
  const line=(l,x)=>`<div class="ln"><span class="l">${l}</span><span class="v">${v(x)}</span></div>`;
  const box=(l,x,h)=>`<div class="bx"><div class="l">${l}</div><div class="v" style="min-height:${h||60}px">${v(x)}</div></div>`;
  const st=r?trackerState(notes):{}; const fl=r?notes.filter(n=>n.type!=="step").sort((a,c)=>ms(a.at)-ms(c.at)):[];
  const kind=r?KIND[r.kind]:"Accident/Incident Report";
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(r?KIND[r.kind]+" - "+r.team+" - "+r.date:"Accident/Incident Report Form")}</title><style>
  body{font:12pt "Times New Roman",serif;color:#000;margin:.6in .7in}h1{text-align:center;font-size:16pt;margin:0}h2{text-align:center;font-size:14pt;margin:2px 0 14px}
  .row{display:flex;gap:14px}.row>*{flex:1}.ln{display:flex;gap:6px;margin:8px 0;align-items:flex-end}.ln .l{white-space:nowrap}.ln .v{flex:1;border-bottom:1px solid #000;min-height:18px;padding:0 4px}
  .bx{margin:10px 0}.bx .v{border:1px solid #000;padding:6px;white-space:pre-wrap}.sec{font-weight:bold;margin-top:14px;border-bottom:2px solid #000}
  .sig{margin-top:22px}.foot{text-align:center;font-style:italic;margin-top:20px}.k{font-size:10pt;color:#333}
  table{border-collapse:collapse;width:100%;font-size:10.5pt}td,th{border:1px solid #000;padding:3px 6px;text-align:left}@media print{button{display:none}}</style></head><body>
  <button onclick="window.print()" style="float:right;font-size:14px;padding:6px 12px">Print / Save as PDF</button>
  <h1>Sandoval CUSD 501</h1><h2>Accident/Incident Report Form${r?`<div class="k">${esc(kind)}</div>`:""}</h2>
  <div class="row">${line("Name:",r&&r.student)}${line("Date:",r&&fmtD(r.date))}</div>
  <div class="row">${line("Grade",r&&r.grade)}${line("Class (sport/team)",r&&r.team)}${line("Teacher (coach)",r&&r.coach)}</div>
  <div class="row">${line("Time of Incident",r&&fmt12(r.time))}${line("Location",r&&r.location)}</div>
  ${box("Describe injury, incident, and/or illness:",r&&r.describe)}
  ${box("Pertinent facts surrounding the accident/incident:",r&&r.facts,80)}
  ${r&&r.kind==="medical"?`<div class="sec">Medical</div>
    ${line("Removed from play:",yn(m.removed)+(m.removedBy?" · by "+m.removedBy:"")+(m.removedTime?" at "+fmt12(m.removedTime):""))}
    <div class="row">${line("Concussion suspected:",yn(m.concussion))}${line("911 / EMS called:",yn(m.ems))}</div>
    ${line("Parent/guardian notified:",yn(m.parent)+(m.parentWho?" · "+m.parentWho:""))}
    <div class="row">${line("Released to:",m.releasedTo)}${line("Referred for evaluation:",yn(m.referred))}</div>`:""}
  ${r&&r.kind==="behavior"?`<div class="sec">Behavior</div>
    <div class="row">${line("Type of behavior:",b.type)}${line("Ejected by an official:",yn(b.ejected))}</div>
    ${box("What the coach did:",b.action,40)}
    ${line("Parent/guardian contacted:",yn(b.parent)+(b.parentWho?" · "+b.parentWho:""))}`:""}
  ${box("Comments:",r&&r.comments,40)}
  ${line("Witness(es) to incident:",r&&r.witnesses)}
  <div class="sig">${r?line("Signature of person handling incident:",(r.byName?r.byName+" ":"")+"("+r.by+"), signed in, submitted "+fmtWhen(r.at)):line("Signature of person handling incident:","")}</div>
  ${r&&r.kind==="medical"&&r.med&&r.med.concussion==="yes"?`<div class="sec">Concussion protocol</div><table><tr><th>Step</th><th>Done</th><th>Marked by</th></tr>${TRACK.map(s=>{ const x=st[s.key]; return `<tr><td>${esc(s.grp+": "+s.label)}</td><td>${x?esc(fmtD(x.date)):""}</td><td>${x?esc(x.by):""}</td></tr>`; }).join("")}</table>`:""}
  ${fl.length?`<div class="sec">Follow-ups</div>${fl.map(n=>`<p>${esc(n.text)}<br><span class="k">${esc(n.byName||n.by)} · ${esc(fmtWhen(n.at))}</span></p>`).join("")}`:""}
  ${r&&r.status==="reviewed"?`<p class="k">Reviewed by ${esc(r.reviewedByName||r.reviewedBy)} ${esc(fmtWhen(r.reviewedAt))}</p>`:""}
  <div class="foot">It's A Great Day To Be A Blackhawk!</div></body></html>`;
}
function printReport(r){
  const w=window.open("","_blank"); if(!w){ ctx.toast("Allow pop-ups to print."); return; }
  w.document.open(); w.document.write(printHtml(r)); w.document.close();
}

// ---------- wiring ----------
function watch(){
  if(unsub)unsub();
  let q=C("reports");
  if(isAD())q=q.orderBy("at","desc").limit(300);
  else if(isNurse())q=q.where("kind","==","medical");
  else if(isAdmView())q=q.orderBy("at","desc").limit(300);
  else q=q.where("by","==",me());
  unsub=q.onSnapshot(sn=>{ reports=sn.docs.map(d=>Object.assign({id:d.id},d.data())); if($("fmSheet").hidden)return; if(openId){ const r=reports.find(x=>x.id===openId); if(r&&$("fmRep"))drawDetail(r); } else if($("fmTitle"))home(); },
    e=>{ console.error(e); sheet('<h3>Incident reports</h3><p>Couldn\'t load reports. The Firestore rules for incident reports need publishing first.</p>'+(canFile()?'':'')+'<button class="btn" id="fm-close">Close</button>'); $("fm-close").onclick=ctx.closeSheet; });
}
const api={TRACK,KIND,trackerState,nextStep,canStartRtp4,validate,printHtml:(r,n)=>{ const keep=notes; notes=n||[]; const h=printHtml(r); notes=keep; return h; }};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
else root.Forms=Object.assign(api,{
  init(c){ ctx=c; if(!document.getElementById("fmCss")){ const st=document.createElement("style"); st.id="fmCss"; st.textContent=CSS; document.head.appendChild(st); } },
  allowed(){ return !!ctx&&(isAD()||isNurse()||isAdmView()||ctx.coachTeams().length>0); },
  open(reportId){ if(!ctx)return; ctx.showSheet("fmSheet");
    if(!this.allowed()){ sheet('<h3>Incident reports</h3><p>Incident reports are for coaches, the AD and the school nurse. Sign in with your school account.</p><button class="btn" id="fm-close">Close</button>'); $("fm-close").onclick=ctx.closeSheet; return; }
    openId=null; sheet('<h3 id="fmTitle">Incident reports</h3><p class="small muted">Loading…</p>'); watch();
    if(reportId){ openId=reportId; const t=setInterval(()=>{ if(reports.find(x=>x.id===reportId)){ clearInterval(t); detail(reportId); } },300); setTimeout(()=>{ clearInterval(t); if(openId===reportId&&!$("fmRep"))detail(reportId); },4000); }
    else setTimeout(()=>{ if($("fmTitle")&&/Loading/.test($("fmSheet").textContent))home(); },1500); }
});
})(typeof window!=="undefined"?window:globalThis);
