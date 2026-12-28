/* Sign (Andrew, Dec 28, 2026): our own free DocuSign-style signing for handbook packets. Shared logic for the signing page
   (sign.html) and the AD's Signatures view (handbook.html).
   - A packet is a frozen copy of handbook sections at their current versions. Its fingerprint is the SHA-256 of that exact
     text, so a signed copy can be proven to be the document that was signed, byte for byte.
   - Each signer gets their own link: signReqs/{token}, where the token is 32 random characters. No account needed.
   - The audit trail: sent, opened, signed or declined, each stamped with the server's own time (Firestore request.time,
     enforced by the rules), plus the signer's IP address as reported at signing, the browser, how the signature was made,
     and the fingerprint. The signed PDF ends with a completion certificate that lists all of it. */
(function(root){
"use strict";
const B62="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
function token(n){ const a=new Uint32Array(n||32); (root.crypto||crypto).getRandomValues(a); let s=""; for(const x of a)s+=B62[x%62]; return s; }
// The exact text that is fingerprinted: packet title, then each document's id, version, title and text, in order.
function canonical(p){ return JSON.stringify({title:p.packetTitle!=null?p.packetTitle:p.title,docs:(p.docs||[]).map(d=>({id:d.id,version:d.version||1,title:d.title,body:d.body}))}); }
async function sha256(str){
  const buf=typeof str==="string"?new TextEncoder().encode(str):str;
  const h=await (root.crypto||crypto).subtle.digest("SHA-256",buf);
  return Array.from(new Uint8Array(h)).map(b=>b.toString(16).padStart(2,"0")).join("");
}
const fingerprint=p=>sha256(canonical(p));
const ROLES={athlete:"Student-athlete",parent:"Parent or guardian",coach:"Coach"};
const STATUS={sent:"Sent",opened:"Opened",signed:"Signed",declined:"Declined",voided:"Voided"};
const ms=t=>t&&t.toMillis?t.toMillis():(t&&t.seconds!=null?t.seconds*1000:(t?new Date(t).getTime():0));
const when=t=>{ const m=ms(t); return m?new Date(m).toLocaleString("en-US",{timeZone:"America/Chicago",month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",second:"2-digit",timeZoneName:"short"}):""; };
function statusOf(r,now){ if(r.status==="sent"||r.status==="opened"){ if(ms(r.expiresAt)&&ms(r.expiresAt)<(now||Date.now()))return "expired"; } return r.status; }
// The audit trail as ordered events.
function events(r){
  const e=[];
  if(r.sentAt)e.push({type:"Sent",at:r.sentAt,detail:"Link made by "+(r.sentBy||"")+" for "+(r.signerName||"")+(r.signerEmail?" ("+r.signerEmail+")":"")});
  if(r.openedAt)e.push({type:"Opened",at:r.openedAt,detail:"First opened by the signer"});
  if(r.signedAt)e.push({type:"Signed",at:r.signedAt,detail:"Signed by "+((r.signature||{}).name||"")+" ("+({drawn:"drawn",typed:"typed",uploaded:"uploaded"}[(r.signature||{}).method]||"")+" signature)"});
  if(r.declinedAt)e.push({type:"Declined",at:r.declinedAt,detail:"Reason: "+(r.declineReason||"")});
  if(r.voidedAt)e.push({type:"Voided",at:r.voidedAt,detail:"By "+(r.voidedBy||"")});
  return e.sort((a,b)=>ms(a.at)-ms(b.at));
}
// What the rules allow the signer to write, built here so the page and the tests agree.
function signPatch(r,sig,extra,FV){
  return Object.assign({status:"signed",signedAt:FV.serverTimestamp(),consent:true,signature:sig,acks:extra.acks,fields:extra.fields,ip:extra.ip||"",ua:String(extra.ua||"").slice(0,300),fingerprintSeen:extra.fingerprintSeen},{});
}
// Handbook seam: a signed packet counts as the signer confirming those sections, at those versions.
function confirmsFromSigned(reqs){
  const byEmail={};
  (reqs||[]).filter(r=>r.status==="signed"&&r.signerEmail).forEach(r=>{ const e=String(r.signerEmail).toLowerCase(); byEmail[e]=byEmail[e]||{};
    (r.docs||[]).forEach(d=>{ const c=byEmail[e][d.id]; if(!c||c.v<(d.version||1))byEmail[e][d.id]={v:d.version||1,at:ms(r.signedAt),via:"signature"}; }); });
  return byEmail;
}

// ---------- signed PDF ----------
// Standard PDF fonts only print basic Latin characters, so others are swapped for the nearest plain one.
const SWAP={"●":"-","▪":"-","◆":"-","■":"-","→":"->","≥":">=","≤":"<=","✓":"x","\u200b":"","\u00a0":" ","\u2002":" ","\u2003":" "};
function clean(font,s){ let o=""; for(const ch of String(s||"")){ const c=SWAP[ch]!==undefined?SWAP[ch]:ch; try{ font.encodeText(c); o+=c; }catch(_){ o+="?"; } } return o; }
function wrap(font,size,text,width){
  const out=[];
  String(text).split("\n").forEach(par=>{ const words=par.split(/(\s+)/); let line="";
    words.forEach(w=>{ const t=line+w; if(font.widthOfTextAtSize(t,size)<=width||!line.trim()){ line=t; } else { out.push(line.trimEnd()); line=w.trimStart(); }
      while(font.widthOfTextAtSize(line,size)>width){ let k=line.length; while(k>1&&font.widthOfTextAtSize(line.slice(0,k),size)>width)k--; out.push(line.slice(0,k)); line=line.slice(k); } });
    out.push(line.trimEnd()); });
  return out;
}
async function buildPdf(r,opts){
  const L=root.PDFLib; const {PDFDocument,StandardFonts,rgb}=L;
  const pdf=await PDFDocument.create();
  const reg=await pdf.embedFont(StandardFonts.TimesRoman), bold=await pdf.embedFont(StandardFonts.TimesRomanBold), sans=await pdf.embedFont(StandardFonts.Helvetica), sansB=await pdf.embedFont(StandardFonts.HelveticaBold);
  pdf.setTitle(clean(reg,(r.packetTitle||"Signed packet")+" - "+(r.signerName||""))); pdf.setAuthor("Sandoval CUSD #501"); pdf.setCreator("Sandoval Sign");
  const sd=new Date(ms(r.signedAt)||ms(r.declinedAt)||Date.now()); pdf.setCreationDate(sd); pdf.setModificationDate(sd);
  let logo=null; try{ if(opts&&opts.logo){ const b=opts.logo.split(",")[1]; logo=await pdf.embedPng(Uint8Array.from(atob(b),c=>c.charCodeAt(0))); } }catch(_){}
  const W=612,H=792,M=60, scarlet=rgb(0.784,0.063,0.18), black=rgb(0.07,0.07,0.07), gray=rgb(0.35,0.35,0.35);
  let page,y; const pages=[];
  const head=(t)=>{ page=pdf.addPage([W,H]); pages.push(page); page.drawRectangle({x:0,y:H-58,width:W,height:58,color:black}); page.drawRectangle({x:0,y:H-62,width:W,height:4,color:scarlet});
    if(logo){ const s=40/logo.height; page.drawImage(logo,{x:M-14,y:H-50,width:logo.width*s,height:40}); }
    page.drawText(clean(sansB,"SANDOVAL CUSD #501 · SIGNED DOCUMENT".replace("·","-")),{x:M+46,y:H-30,size:12,font:sansB,color:rgb(1,1,1)});
    page.drawText(clean(sans,t||r.packetTitle||""),{x:M+46,y:H-46,size:9,font:sans,color:rgb(0.85,0.85,0.85)}); y=H-90; };
  const need=h=>{ if(y-h<M+30)head(); };
  const text=(s,f,size,color,gap)=>{ wrap(f,size,clean(f,s),W-2*M).forEach(l=>{ need(size+4); page.drawText(l,{x:M,y:y,size:size,font:f,color:color||black}); y-=size+3; }); y-=gap||0; };
  // documents
  (r.docs||[]).forEach((d,i)=>{ head(); text((i+1)+". "+d.title,bold,14,black,2); text("Version "+(d.version||1)+(d.effective?" - effective "+d.effective:""),reg,9,gray,8);
    String(d.body||"").split(/\n{2,}/).forEach(p=>text(p,reg,10.5,black,5));
    const ack=(r.acks||{})[d.id]; need(30); text(ack?"Signer checked: I have read and agree to this document. ("+when(ack===true?r.signedAt:ack)+")":"Not acknowledged by the signer.",ack?bold:reg,9.5,ack?black:gray,4); });
  // signature page
  head("Signature"); text("Signature",bold,15,black,8);
  const f=r.fields||{}; [["Signer",r.signature&&r.signature.name||r.signerName],["Signing as",ROLES[r.role]||r.role],["Student-athlete",f.athlete],["Sport(s)",f.sports],["Email the link was sent to",r.signerEmail]].forEach(([k,v])=>{ if(v)text(k+": "+v,reg,11,black,1); });
  y-=10;
  if(r.status==="signed"&&r.signature){
    if(r.signature.image){ try{ const img=await pdf.embedPng(Uint8Array.from(atob(r.signature.image.split(",")[1]),c=>c.charCodeAt(0))); const s=Math.min(260/img.width,90/img.height); need(img.height*s+40); page.drawImage(img,{x:M,y:y-img.height*s,width:img.width*s,height:img.height*s}); y-=img.height*s+6; }catch(_){ text("[signature image could not be shown]",reg,10,gray); } }
    else if(r.signature.typed){ need(40); page.drawText(clean(bold,r.signature.typed),{x:M,y:y-24,size:26,font:await pdf.embedFont(StandardFonts.TimesRomanBoldItalic)}); y-=34; }
    page.drawLine({start:{x:M,y:y},end:{x:M+300,y:y},thickness:0.8,color:black}); y-=12; text("Signed electronically "+when(r.signedAt),reg,10,black,4);
  } else if(r.status==="declined"){ text("DECLINED "+when(r.declinedAt)+". Reason: "+(r.declineReason||""),bold,12,scarlet,4); }
  else text("Not signed yet. Status: "+(STATUS[r.status]||r.status),bold,12,gray,4);
  // completion certificate
  head("Completion certificate"); text("Certificate of completion",bold,16,black,4); text("Audit trail for this signing, recorded by Sandoval Sign.",reg,10,gray,10);
  const rows=[["Packet",r.packetTitle],["Documents",(r.docs||[]).map(d=>d.title+" (v"+(d.version||1)+")").join("; ")],["Document fingerprint (SHA-256)",r.fingerprint],
    ["Fingerprint the signer's page computed",r.fingerprintSeen||"(not recorded)"],["Fingerprints match",r.fingerprintSeen?(r.fingerprintSeen===r.fingerprint?"Yes":"NO"):"(not checked)"],
    ["Signer",(r.signature&&r.signature.name)||r.signerName],["Sent to",r.signerEmail||"(link only)"],["Signing as",ROLES[r.role]||r.role],
    ["Signature method",(r.signature&&r.signature.method)||""],["Agreed to sign electronically",r.consent?"Yes":"No"],
    ["Signer IP address (reported by the signer's browser at signing)",r.ip||"(not available)"],["Browser",r.ua||""],["Status",STATUS[r.status]||r.status],["Link expires",when(r.expiresAt)],["Request id",(r.id||"").slice(0,6)+"…"]];
  rows.forEach(([k,v])=>{ text(k,sansB,9,gray,0); text(String(v==null?"":v),sans,10,black,6); });
  y-=6; text("Events (server time)",bold,12,black,4);
  events(r).forEach(e=>text(when(e.at)+"  -  "+e.type+": "+e.detail,sans,9.5,black,2));
  y-=8; text("Times are recorded by the server (Google Firebase), not the signer's device. The fingerprint is computed from the exact text of the documents above; recomputing it from this packet must give the same value.",reg,9,gray,0);
  pages.forEach((p,i)=>p.drawText(clean(sans,"Page "+(i+1)+" of "+pages.length+"   Fingerprint "+String(r.fingerprint||"").slice(0,16)+"…"),{x:M,y:30,size:8,font:sans,color:gray}));
  return await pdf.save();
}
const api={token,canonical,sha256,fingerprint,ROLES,STATUS,ms,when,statusOf,events,signPatch,confirmsFromSigned,buildPdf};
if(typeof module!=="undefined"&&module.exports)module.exports=api; else root.Sign=api;
})(typeof window!=="undefined"?window:globalThis);
