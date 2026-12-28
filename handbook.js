/* Handbooks (Andrew, Dec 28, 2026): our own CompassDocs-style handbook tool. First book: THE Sandoval Athletic Handbook.
   - Each policy is its own living document (hbDocs/{id}) with title, owner, version, effective date, next review date and
     who it applies to. Publishing an edit makes a new version; the old one is kept in hbDocVersions/{id}_v{n}.
   - A handbook (handbooks/{id}) is an ordered table of contents that points at those documents, never copies them.
     A new version of a policy shows in every handbook that contains it.
   - Confirmations (hbReaders/{uid}): each reader confirms against the CURRENT version of each policy that applies to them.
     Status per policy: To confirm / Confirmed / Updated since you confirmed. One action confirms everything outstanding.
   This file holds the pure logic (also run by node in the tests); handbook.html is the page. */
(function(root){
"use strict";
const ROLES={athlete:"Student-athlete",parent:"Parent or guardian",coach:"Coach"};
const AUD={athlete:"athletes",parent:"parents",coach:"coaches"};
const AUD_LABEL={athletes:"Athletes",parents:"Parents",coaches:"Coaches"};

function applies(doc,role){ return !!(doc&&role&&(doc.appliesTo||[]).indexOf(AUD[role])>=0); }
// "na" (not required for this reader), "todo", "updated" (confirmed an older version), "done"
function status(doc,reader){
  if(!reader||!applies(doc,reader.role))return "na";
  const c=(reader.confirms||{})[doc.id];
  if(!c)return "todo";
  return (c.v||0)<(doc.version||1)?"updated":"done";
}
// The handbook's documents in table-of-contents order, numbered 1.1, 1.2, 2.1 ... Missing documents are skipped.
function toc(hb,docs){
  const by={}; (docs||[]).forEach(d=>{ by[d.id]=d; });
  return ((hb&&hb.sections)||[]).map((s,i)=>({title:s.title,num:i+1,docs:(s.docs||[]).map(id=>by[id]).filter(Boolean)
    .map((d,j)=>({doc:d,num:(i+1)+"."+(j+1)}))}));
}
function flat(hb,docs){ return toc(hb,docs).reduce((a,s)=>a.concat(s.docs),[]); }
function summary(hb,docs,reader){
  const out={required:0,done:0,todo:0,updated:0,outstanding:[]};
  flat(hb,docs).forEach(x=>{ const st=status(x.doc,reader); if(st==="na")return; out.required++; out[st]++; if(st!=="done")out.outstanding.push(x.doc); });
  return out;
}
// What one "Confirm all" writes: {docId:{v,at}} for every outstanding document.
function confirmAllPatch(hb,docs,reader,at){
  const p={}; summary(hb,docs,reader).outstanding.forEach(d=>{ p[d.id]={v:d.version||1,at:at}; }); return p;
}
// The next version of a document after an edit. Returns {doc, archive} or null when nothing changed.
const EDITABLE=["title","owner","effective","nextReview","appliesTo","body","figures"];
function nextVersion(cur,edits,by,at){
  const changed=EDITABLE.filter(k=>JSON.stringify(edits[k]===undefined?cur[k]:edits[k])!==JSON.stringify(cur[k]));
  if(!changed.length)return null;
  const doc=Object.assign({},cur); EDITABLE.forEach(k=>{ if(edits[k]!==undefined)doc[k]=edits[k]; });
  doc.version=(cur.version||1)+1; doc.updatedBy=by; doc.updatedAt=at; doc.note=String(edits.note||"").slice(0,300);
  const archive=Object.assign({},cur,{docId:cur.id,archivedAt:at}); delete archive.id;
  return {doc:doc,archive:archive,archiveId:cur.id+"_v"+(cur.version||1),changed:changed};
}
// AD progress: one row per reader.
function progress(hb,docs,readers){
  return (readers||[]).map(r=>{ const s=summary(hb,docs,r); return {reader:r,required:s.required,done:s.done,todo:s.todo,updated:s.updated}; })
    .sort((a,b)=>(a.reader.role||"").localeCompare(b.reader.role||"")||String(a.reader.name||"").localeCompare(String(b.reader.name||"")));
}
// Seed file -> Firestore writes. Version 1 of every document; dates left blank for the AD to fill in.
function seedWrites(seed,by,at){
  const docs=seed.docs.map(d=>({id:d.id,data:{title:d.title,owner:d.owner||"Athletic Director",effective:"",nextReview:"",appliesTo:d.appliesTo||[],
    body:d.body,version:1,updatedBy:by,updatedAt:at,note:"Loaded from "+(d.source||"the handbook PDF")}}));
  const hb={id:seed.handbook.id,data:{title:seed.handbook.title,subtitle:seed.handbook.subtitle||"",sections:seed.handbook.sections,updatedBy:by,updatedAt:at}};
  return {docs:docs,handbook:hb};
}
// A prepared update (data/hb-updates.json), such as a board-approved policy, applied in one publish.
// Ops: edit (new version of a section), add (new section placed after another), replace (fix text inside a section).
// Returns {writes:[{col,id,data}], sections} or throws with a reason a person can read.
function applyUpdate(hb,docs,upd,by,at){
  if((hb.applied||[]).indexOf(upd.id)>=0)throw new Error("This update is already published.");
  const by_={}; docs.forEach(d=>{ by_[d.id]=d; });
  const secs=JSON.parse(JSON.stringify(hb.sections)), writes=[];
  upd.changes.forEach(c=>{
    if(c.op==="add"){
      if(by_[c.doc])return; // already in the handbook (an earlier update added it)
      const si=secs.findIndex(s=>s.docs.indexOf(c.after)>=0); if(si<0)throw new Error("Can't find where to add "+c.title+".");
      secs[si].docs.splice(secs[si].docs.indexOf(c.after)+1,0,c.doc);
      writes.push({col:"hbDocs",id:c.doc,data:{figures:c.figures||[],title:c.title,owner:c.owner||"Athletic Director",effective:c.effective||"",nextReview:c.nextReview||"",appliesTo:c.appliesTo||[],body:c.body,version:1,updatedBy:by,updatedAt:at,note:c.note||upd.title}});
      return;
    }
    const cur=by_[c.doc]; if(!cur)throw new Error("Section "+c.doc+" isn't in the handbook.");
    let edits;
    if(c.op==="replace"){ if(cur.body.indexOf(c.find)<0)throw new Error("The text to fix in "+cur.title+" has already changed."); edits={body:cur.body.split(c.find).join(c.with)}; }
    else { edits={}; ["title","body","appliesTo","effective","nextReview","owner","figures"].forEach(k=>{ if(c[k]!==undefined)edits[k]=c[k]; }); }
    edits.note=c.note||upd.title;
    const nv=nextVersion(cur,edits,by,at); if(!nv)return;
    const doc=Object.assign({},nv.doc); delete doc.id;
    writes.push({col:"hbDocVersions",id:nv.archiveId,data:nv.archive},{col:"hbDocs",id:cur.id,data:doc});
  });
  writes.push({col:"handbooks",id:hb.id,merge:true,data:{sections:secs,applied:(hb.applied||[]).concat([upd.id]),updatedBy:by,updatedAt:at}});
  return {writes:writes,sections:secs};
}
// True when publishing the update would change no section (its content is already in the handbook).
function updateIsNoop(hb,docs,upd){
  try{ const r=applyUpdate(hb,docs,upd,"x","x"); return r.writes.length===1&&JSON.stringify(r.sections)===JSON.stringify(hb.sections); }catch(_){ return false; }
}
const api={ROLES,AUD,AUD_LABEL,applies,status,toc,flat,summary,confirmAllPatch,nextVersion,progress,seedWrites,applyUpdate,updateIsNoop};
if(typeof module!=="undefined"&&module.exports)module.exports=api; else root.HB=api;
})(typeof window!=="undefined"?window:this);
