/* Handbook print in the format of the Sandoval Athletic/Activities Handbook PDF (Andrew, Dec 28, 2026: "just match the
   format in the current pdf"). Opens a print copy in a new tab, lays it out in pages with Paged.js (vendor/), then prints.
   Cover, a table of contents with page numbers, sections flowing one after another with underlined titles in EB Garamond,
   and the PDF's footer (handbook name, page number, school year). Every page also says it is uncontrolled when printed,
   with the print date. */
(function(root){
"use strict";
// Cover text from page 1 of the 2026-2027 PDF.
const COVER={district:"Sandoval Jr-Sr High School District #501",title:"Athletic/Activities Handbook",motto:"“Home of the Blackhawks”",
  year:"2026-2027",address:["859 W. Missouri Avenue","Sandoval, IL 62882","(618) 247-3361"],
  admin:["Mr. Matt Dannaman – District Superintendent","Mr. Scott Bunting – Jr-Sr High School Principal","Mr. Andrew Cunningham - Director of Athletics"],
  boardTitle:"School Board Members:",board:"J. Gambill (President), T. Deadmond (Vice President), T. Ingles (Secretary), J. Lyons, A. Hunter, S. Speiser, E. Heinzmann"};
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmtD=s=>{ if(!s)return ""; const d=new Date(String(s).length===10?s+"T12:00:00":s); return isNaN(d)?String(s):d.toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"}); };
const cssStr=s=>'"'+String(s).replace(/["\\]/g,"")+'"';
// Lines like "HISTORY" or "Section 1: ..." inside a section's text print as bold sub-headings, as in the PDF.
function bodyHtml(t){
  return String(t||"").split(/\n{2,}/).map(p=>{
    const lines=p.split("\n"), first=lines[0].trim();
    const sub=(first.length<70&&!/[.,;:]$/.test(first)&&(first===first.toUpperCase()&&/[A-Z]{3}/.test(first)||/^(Section \d+:|Step \d+\.|Track \d+:)/.test(first)))||/^(What|Why|When|Who|Our|The school's|Next|Day of|If|Every|Rules for|Training|Accommodations|Gate)\b[^.]{0,60}$/.test(first)&&lines.length>1;
    const rest=sub?lines.slice(1):lines;
    return (sub?'<h3>'+esc(first)+'</h3>':'')+(rest.length?'<p>'+rest.map(esc).join("<br>")+'</p>':'');
  }).join("");
}
function figs(d){ return (d.figures||[]).map(f=>'<figure><img src="'+esc(new URL(f.src,location.href).href)+'" alt="'+esc(f.alt||"")+'"><figcaption>'+esc(f.caption||"")+'</figcaption></figure>').join(""); }
function build(opts){
  const hb=opts.hb, toc=opts.toc, base=new URL(".",location.href).href;
  const now=new Date().toLocaleDateString("en-US",{month:"long",day:"numeric",year:"numeric"});
  const year=(hb.subtitle||"").match(/\d{4}-\d{4}/)?(hb.subtitle.match(/\d{4}-\d{4}/)[0]):COVER.year;
  let tocH='', bodyH='';
  toc.forEach(s=>{
    const single=s.docs.length===1;
    if(single){ const x=s.docs[0]; tocH+='<li class="g"><a href="#'+x.doc.id+'">'+esc(x.doc.title)+'<span class="dots"></span></a></li>'; }
    else tocH+='<li class="g"><a href="#'+(s.docs[0]?s.docs[0].doc.id:"")+'">'+esc(s.title)+'<span class="dots"></span></a><ul>'+s.docs.map(x=>'<li><a href="#'+x.doc.id+'">'+esc(x.doc.title)+'<span class="dots"></span></a></li>').join("")+'</ul></li>';
    s.docs.forEach((x,j)=>{ const d=x.doc;
      bodyH+=(j===0&&!single?'<div class="grp">'+esc(s.title)+'</div>':'')+'<section class="pol" id="'+d.id+'"><h2>'+esc(d.title)+'</h2>'+
        '<div class="ver">Version '+(d.version||1)+(d.effective?' · Effective '+esc(fmtD(d.effective)):'')+'</div>'+bodyHtml(d.body)+figs(d)+'</section>'; });
  });
  const css=`
@font-face{font-family:"EB Garamond";src:url(${base}vendor/fonts/eb-garamond-latin-400-normal.woff2) format("woff2");font-weight:400;font-style:normal}
@font-face{font-family:"EB Garamond";src:url(${base}vendor/fonts/eb-garamond-latin-400-italic.woff2) format("woff2");font-weight:400;font-style:italic}
@font-face{font-family:"EB Garamond";src:url(${base}vendor/fonts/eb-garamond-latin-700-normal.woff2) format("woff2");font-weight:700;font-style:normal}
@font-face{font-family:"Lustria";src:url(${base}vendor/fonts/lustria-latin-400-normal.woff2) format("woff2")}
@page{size:letter;margin:0.9in 1in 0.85in;
  @top-center{content:${cssStr("Uncontrolled when printed. The current version is online. Printed "+now+".")};font:italic 8pt "EB Garamond",Georgia,serif;color:#666}
  @bottom-left{content:${cssStr(hb.title?"Athletic/Activities Handbook":"")};font:9.5pt "EB Garamond",Georgia,serif}
  @bottom-center{content:counter(page);font:9.5pt "EB Garamond",Georgia,serif}
  @bottom-right{content:${cssStr(year)};font:9.5pt "EB Garamond",Georgia,serif}}
@page toc{@bottom-center{content:none}}
@page cover{@top-center{content:none}@bottom-left{content:none}@bottom-center{content:none}@bottom-right{content:none}}
body{font-family:"EB Garamond","Times New Roman",Georgia,serif;font-size:11.5pt;line-height:1.32;color:#000}
.cover{page:cover;text-align:center;break-after:page}
.cover .d{font-family:Lustria,Georgia,serif;font-size:21pt;margin:0.1in 0 0.45in}
.cover h1{font-family:Lustria,Georgia,serif;font-weight:400;font-size:30pt;margin:0}
.cover .m{font-weight:700;font-size:17pt;margin:4pt 0 0}
.cover img{height:3.1in;margin:0.3in 0 0.15in}
.cover .y{font-weight:700;font-size:25pt;margin:0 0 0.2in}
.cover .a{font-size:11pt;line-height:1.25}
.cover .ad{font-size:11pt;line-height:1.25;margin-top:0.2in}
.cover .bt{text-decoration:underline;margin-top:0.18in;font-size:11pt}
.cover .b{font-size:11pt;line-height:1.25;max-width:5.6in;margin:0 auto}
.toc{page:toc;break-after:page}
.toc h2{text-align:center;font-weight:400;font-size:14pt;margin:0 0 14pt;text-decoration:none}
.toc ul{list-style:none;margin:0;padding:0}
.toc li.g{margin:0 0 7pt}
.toc li.g>a::before{content:"\\25AA";margin-right:9pt}
.toc li.g ul{margin:6pt 0 4pt 0.55in}
.toc li.g ul li{margin:0 0 5pt}
.toc li.g ul li a::before{content:"\\2022";margin-right:8pt}
.toc a{color:#000;text-decoration:none;display:flex}
.toc a .dots{flex:1;border-bottom:1px dotted #777;margin:0 5pt 4pt}
.toc a::after{content:target-counter(attr(href), page)}
.grp{font-size:10pt;letter-spacing:.06em;text-transform:uppercase;color:#444;margin:14pt 0 0}
.pol{margin:0 0 16pt}
.pol h2{font-weight:400;font-size:13pt;text-decoration:underline;margin:10pt 0 2pt;break-after:avoid}
.pol .ver{font-size:8.5pt;color:#555;font-style:italic;margin:0 0 6pt;break-after:avoid}
.pol h3{font-weight:700;font-size:11.5pt;margin:9pt 0 2pt;break-after:avoid}
.pol p{margin:0 0 7pt;orphans:2;widows:2}
figure{margin:8pt 0 10pt;break-inside:avoid;text-align:center}
figure img{max-width:100%;max-height:6.6in}
figcaption{font-size:9pt;font-style:italic;color:#333;margin-top:3pt}
.ack{break-before:page}
.ack h2{font-weight:400;font-size:13pt;text-decoration:underline;text-align:center}
.sig{display:grid;grid-template-columns:2fr 1fr;gap:0.42in 0.4in;margin-top:0.45in}
.sig div{border-top:1px solid #000;padding-top:3pt;font-size:10pt}
`;
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>'+esc(hb.title)+' (print copy)</title><style>'+css+'</style>'+
    '<script>window.PagedConfig={auto:true,after:function(){ setTimeout(function(){ window.print(); },300); }};<\/script>'+
    '<script src="'+base+'vendor/paged.polyfill.min.js"><\/script></head><body>'+
    '<section class="cover"><div class="d">'+esc(COVER.district)+'</div><h1>'+esc(COVER.title)+'</h1><div class="m">'+esc(COVER.motto)+'</div>'+
    '<img src="'+opts.logo+'" alt="Sandoval Blackhawks logo"><div class="y">'+esc(year)+'</div><div class="a">'+COVER.address.map(esc).join("<br>")+'</div>'+
    '<div class="ad">'+COVER.admin.map(esc).join("<br>")+'</div><div class="bt">'+esc(COVER.boardTitle)+'</div><div class="b">'+esc(COVER.board)+'</div></section>'+
    '<section class="toc"><h2>Table of Contents</h2><ul>'+tocH+'</ul></section><div class="start">'+bodyH+'</div>'+
    '<section class="ack"><h2>Acknowledgement</h2><p>I have received and read the '+esc(hb.title)+' ('+esc(hb.subtitle||"")+'). I understand that it is a living document and that the current version of each section is the one online. A printed copy is uncontrolled.</p>'+
    '<div class="sig"><div>Student-athlete signature</div><div>Date</div><div>Student-athlete printed name</div><div>Sport(s)</div><div>Parent/guardian signature</div><div>Date</div><div>Parent/guardian printed name</div><div></div></div></section>'+
    '</body></html>';
}
function open(opts){
  const w=window.open("","_blank"); if(!w)return false;
  w.document.open(); w.document.write(build(opts)); w.document.close(); return true;
}
root.HBPrint={build,open,COVER};
})(window);
