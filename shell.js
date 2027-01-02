/* New layout (Andrew, Dec 19): Eden's Command Deck design on top of the existing scheduler.
   It moves things around; every tool still runs the same code behind the button it always had.
   Weather and the WBGT estimate come from Open-Meteo (free, no key) for Sandoval. */
(function(){
  "use strict";
  var LAT=38.6156, LON=-89.1142; // Sandoval, IL
  var $=function(id){ return document.getElementById(id); };
  var escH=function(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); };
  var PANEL_KEY="sandovalShPanel";
  var OUTDOOR={"School field":1,"Park field":1};


  // ---------- icons: one line set (24 grid, 1.8 stroke, round caps), drawn for this app ----------
  var IC={
    pin:'<path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2"/>',
    today:'<circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
    schedule:'<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 9.8h17M8 3v4M16 3v4"/><path d="M7.5 13.5h2M11 13.5h2M14.5 13.5h2M7.5 16.8h2M11 16.8h2"/>',
    inbox:'<path d="M3.5 13.5l2.6-7.3A2 2 0 0 1 8 5h8a2 2 0 0 1 1.9 1.2l2.6 7.3V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M3.5 13.5h4.6l1.2 2.4h5.4l1.2-2.4h4.6"/>',
    tools:'<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
    cart:'<path d="M3 4h2.2l2.3 10.4a1.6 1.6 0 0 0 1.6 1.3h7.6a1.6 1.6 0 0 0 1.6-1.2L20 8H6.2"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="16.5" cy="19.5" r="1.3"/>',
    door:'<path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M3.5 21h17"/><circle cx="14.5" cy="12.5" r=".9" fill="currentColor"/>',
    whistle:'<circle cx="9" cy="14" r="5.5"/><path d="M13 10.3L20.5 6v4.5l-6.2 1.6M9 14h.01"/>',
    chat:'<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4h0A2.5 2.5 0 0 1 4 13.5z"/>',
    seal:'<path d="M12 3l2.1 1.6 2.6-.3 1 2.4 2.4 1-.3 2.6L21 12l-1.6 2.1.3 2.6-2.4 1-1 2.4-2.6-.3L12 21l-2.1-1.6-2.6.3-1-2.4-2.4-1 .3-2.6L3 12l1.6-2.1-.3-2.6 2.4-1 1-2.4 2.6.3z"/><path d="M8.8 12.2l2.2 2.2 4.2-4.4"/>',
    calcheck:'<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 9.8h17M8 3v4M16 3v4M9 15l2 2 4-4"/>',
    people:'<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c.6-3.3 3-5.2 6-5.2s5.4 1.9 6 5.2"/><path d="M15.5 5.6a3.1 3.1 0 0 1 0 5.8M17.6 14.6c1.8.6 3 2.2 3.4 4.9"/>',
    personcheck:'<circle cx="10" cy="8.5" r="3.4"/><path d="M3.5 19.5c.6-3.4 3.2-5.3 6.5-5.3 1.4 0 2.6.3 3.6.9M15.5 17.5l2 2 3.5-3.8"/>',
    mail:'<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3.8 7l8.2 6 8.2-6"/>',
    boards:'<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M9.2 4v16M14.8 4v16"/><path d="M5.6 8h1.6M11.2 8h1.6M16.8 8h1.6M5.6 11h1.6M11.2 11h1.6"/>',
    dollar:'<circle cx="12" cy="12" r="8.5"/><path d="M14.6 9.2c-.4-1-1.4-1.6-2.6-1.6-1.5 0-2.6.8-2.6 2s1 1.7 2.6 2.1c1.7.4 2.8 1 2.8 2.3s-1.2 2.1-2.8 2.1c-1.3 0-2.4-.6-2.8-1.7M12 6v1.6M12 16.4V18"/>',
    history:'<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4.5v3.8h3.8"/><path d="M12 8v4.3l2.8 1.7"/>',
    export:'<path d="M12 15V3.5M7.8 7.7L12 3.5l4.2 4.2"/><path d="M5 12.5v5A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5v-5"/>',
    archive:'<rect x="3" y="4" width="18" height="4.5" rx="1.5"/><path d="M4.5 8.5V18a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8.5M10 12.5h4"/>',
    ball:'<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5v17M6 6c2.2 1.6 3.4 3.7 3.4 6S8.2 16.4 6 18M18 6c-2.2 1.6-3.4 3.7-3.4 6s1.2 4.4 3.4 6"/>',
    book:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5"/>',
    cross:'<rect x="3" y="6" width="18" height="14" rx="2.5"/><path d="M9 6V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6M12 10v6M9 13h6"/>',
    clipboard:'<rect x="5" y="4.5" width="14" height="16.5" rx="2.5"/><path d="M9 4.5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v.5M8.5 10.5h7M8.5 14h7M8.5 17.5h4"/>',
    box:'<path d="M12 3l8 4.3v9.4L12 21l-8-4.3V7.3z"/><path d="M4 7.3l8 4.4 8-4.4M12 11.7V21M8 5.2l8 4.4"/>',
    whistle2:'<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.7-3.7 3.4-6 7-6s6.3 2.3 7 6"/>',
    upload:'<path d="M14 3H7.5A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V8z"/><path d="M14 3v5h5M12 17v-6M9.5 13.5L12 11l2.5 2.5"/>',
    mirror:'<path d="M4 9h12.5M13 5.5L16.5 9 13 12.5M20 15H7.5M11 11.5L7.5 15l3.5 3.5"/>',
    pencil:'<path d="M15.5 4.5l4 4L8 20H4v-4z"/><path d="M13 7l4 4"/>',
    copies:'<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/>',
    search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    chev:'<path d="M9 6l6 6-6 6"/>',
    dot:'<circle cx="12" cy="12" r="3.5"/>'
  };
  // each tool's icon, and the tile color it gets on the Tools page (Settings-style); never the only cue: the name is always beside it
  var TI={cxBtn:["cart","#ff9f0a"],hpBtn:["door","#5e5ce6"],refBtn:["whistle","#c8102e"],txBtn:["chat","#30b04e"],cfBtn:["seal","#0a84ff"],psBtn:["calcheck","#0a84ff"],
    wrBtn:["people","#ff9f0a"],waBtn:["personcheck","#30b04e"],weBtn:["mail","#0a84ff"],bdBtn:["boards","#8e8e93"],admBoardsBtn:["boards","#8e8e93"],
    spBtn:["dollar","#30b04e"],admSpendBtn:["dollar","#30b04e"],chBtn:["history","#8e8e93"],exportBtn:["export","#0a84ff"],backupBtn:["archive","#8e8e93"],
    cvBtn:["ball","#ff6b00"],hbBtn:["book","#c8102e"],fmBtn:["cross","#ff3b30"],fmCoachBtn:["cross","#ff3b30"],attUpBtn:["clipboard","#5e5ce6"],attBtn:["clipboard","#5e5ce6"],
    eqBtn:["box","#a2845e"],eqCoachBtn:["box","#a2845e"],coachBtn:["whistle2","#1c1c1e"],fileBtn:["upload","#0a84ff"],importBtn:["upload","#0a84ff"],mirrorBtn:["mirror","#5e5ce6"],logoBtn:["seal","#ff9f0a"],renameBtn:["pencil","#ff9f0a"],dupBtn:["copies","#8e8e93"]};
  function svg(k,cls){ return '<svg class="'+(cls||"ic")+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(IC[k]||IC.dot)+'</svg>'; }
  var RAIL_KEY="sbRailFolded2"; // new key: everything starts folded once
  function folded(){ try{ return JSON.parse(localStorage.getItem(RAIL_KEY)||"{}"); }catch(_){ return {}; } }

  // ---------- tools: grouped, each one clicks the button it always had ----------
  var GROUPS=[
    ["Game Ops",["cxBtn","hpBtn","refBtn","txBtn","cfBtn","psBtn","wrBtn","waBtn","weBtn","bdBtn","admBoardsBtn"]],
    ["Money & Records",["spBtn","admSpendBtn","chBtn","exportBtn","backupBtn"]],
    ["Coach & Safety",["cvBtn","hbBtn","fmBtn","fmCoachBtn","attUpBtn","attBtn","eqBtn","eqCoachBtn","coachBtn"]],
    ["Season setup",["fileBtn","mirrorBtn","renameBtn","logoBtn","dupBtn","importBtn"]]
  ];
  function label(b){ var t=b.childNodes[0]&&b.childNodes[0].nodeType===3?b.childNodes[0].textContent:b.textContent; return String(t).replace(/\s+/g," ").trim(); }
  function sub(b){ var s=b.querySelector("small"); return s?s.textContent:""; }
  function visibleTools(){
    return GROUPS.map(function(g){ return [g[0],g[1].map($).filter(function(b){ return b&&!b.hidden; })]; }).filter(function(g){ return g[1].length; });
  }
  function drawTools(){
    var gs=visibleTools();
    var me=S().me, em=me&&me.email?me.email:"";
    $("shTools").innerHTML='<h2 class="sh-h">Tools</h2>'+(em?'<div class="tl-me"><span class="av" aria-hidden="true">'+escH(em.charAt(0).toUpperCase())+'</span><span class="tx"><b>'+escH(em)+'</b><small>Signed in to Sandoval Athletics</small></span><button type="button" class="so" data-signout="1">Sign out</button></div>':'')+(gs.length?gs.map(function(g){
      return '<div class="tl-group"><h3>'+escH(g[0])+'</h3><div class="tl-grid">'+g[1].map(function(b){ var ti=TI[b.id]||["dot","#8e8e93"];
        return '<button class="tl-item" data-tool="'+b.id+'"><span class="tl-ic" style="--t:'+ti[1]+'">'+svg(ti[0])+'</span><span class="tl-tx"><b>'+escH(label(b))+'</b>'+(sub(b)?'<small>'+escH(sub(b))+'</small>':'')+'</span>'+svg("chev","tl-chev")+'</button>'; }).join("")+'</div></div>'; }).join("")
      :'<p class="sh-muted">No tools for this account.</p>');
    if(gs.length)enterOnce($("shTools"),"tools");
    var rail=document.querySelector("#shNav .rail-tools"), f=folded();
    if(rail) rail.innerHTML=gs.map(function(g){ var shut=f[g[0]]!==false; // folded unless opened by hand (Andrew, Dec 31)
      return '<div class="rg'+(shut?' shut':'')+'"><button class="rg-h" type="button" data-fold="'+escH(g[0])+'" aria-expanded="'+(!shut)+'">'+escH(g[0])+svg("chev","rg-chev")+'</button><div class="rg-b">'+
        g[1].map(function(b){ var ti=TI[b.id]||["dot"]; return '<button class="rr" data-tool="'+b.id+'" title="'+escH(label(b))+'">'+svg(ti[0])+'<span>'+escH(label(b))+'</span></button>'; }).join("")+'</div></div>'; }).join("");
    railMe(); railFilter();
  }
  function railMe(){ var m=document.querySelector("#shNav .rail-me"); if(!m)return; var me=S().me, e=me&&me.email?me.email:"";
    m.innerHTML=e?'<span class="av" aria-hidden="true">'+escH(e.charAt(0).toUpperCase())+'</span><span class="em" title="'+escH(e)+'">'+escH(e)+'</span><button type="button" class="so" data-signout="1">Sign out</button>':''; }
  function railFilter(){ var q=($("railQ")&&$("railQ").value||"").trim().toLowerCase(), nav=$("shNav"); if(!nav)return;
    nav.classList.toggle("searching",!!q);
    nav.querySelectorAll(".rr, .nv").forEach(function(b){ var hit=!q||b.textContent.toLowerCase().indexOf(q)>=0; if(b.classList.contains("rr"))b.hidden=!hit; else b.classList.toggle("dim",!!q&&!hit); });
    nav.querySelectorAll(".rg").forEach(function(g){ g.hidden=!!q&&!g.querySelector(".rr:not([hidden])"); }); }
  document.addEventListener("click",function(e){
    if(e.target.closest("#shTools [data-signout]")){ var ab=$("authBtn"); if(ab)ab.click(); return; }
    var t=e.target.closest("[data-tool]"); if(!t)return;
    var b=$(t.dataset.tool); if(b){ e.preventDefault(); b.click(); }
  });

  // ---------- navigation ----------
  var NAV=[["today","today","Today"],["schedule","schedule","Schedule"],["inbox","inbox","Inbox"],["tools","tools","Tools"]];
  function setPanel(p){
    if(p==="inbox"&&!isAD())p="today";
    document.body.dataset.sh=p;
    document.querySelectorAll("#shNav .nv").forEach(function(b){ b.setAttribute("aria-current",b.dataset.p===p?"page":"false"); });
    try{ localStorage.setItem(PANEL_KEY,p); }catch(_){}
    if(p==="today")drawToday();
    if(p==="tools")drawTools();
    if(p==="inbox")drawInbox();
    if(p==="schedule"&&window.Sched)Sched.render();
    window.scrollTo(0,0);
  }
  var S=function(){ return window.Sched?Sched.st():{}; }, H=function(){ return window.Sched?Sched.h:{}; };
  function isAD(){ return !!S().canEdit; }
  function signedIn(){ return !!S().me; }

  function build(){
    var wrap=document.querySelector(".wrap"); if(!wrap)return;
    var logo=document.querySelector(".brand img");
    var nav=document.createElement("nav"); nav.id="shNav"; nav.className="sh-nav"; nav.setAttribute("aria-label","Main");
    nav.innerHTML=(logo?'<div class="rail-logo"><img alt="" src="'+logo.src+'"><span>Blackhawks<small>Athletics</small></span></div>':'')+
      '<label class="rail-search">'+svg("search")+'<input id="railQ" type="search" placeholder="Search" aria-label="Search tools" autocomplete="off"></label>'+
      '<div class="rail-main">'+NAV.map(function(n){ return '<button class="nv" data-p="'+n[0]+'"'+(n[0]==="inbox"?' id="shInboxNav"':'')+' title="'+n[2]+'">'+svg(n[1])+'<span class="nl">'+n[2]+'</span></button>'; }).join("")+'</div>'+
      '<div class="rail-tools"></div><div class="rail-me"></div>';
    document.body.appendChild(nav);
    nav.addEventListener("click",function(e){
      var fo=e.target.closest("[data-fold]"); if(fo){ var f=folded(), k=fo.dataset.fold; f[k]=!fo.parentNode.classList.contains("shut"); try{ localStorage.setItem(RAIL_KEY,JSON.stringify(f)); }catch(_){} fo.parentNode.classList.toggle("shut",!!f[k]); fo.setAttribute("aria-expanded",String(!f[k])); return; }
      if(e.target.closest("[data-signout]")){ var ab=$("authBtn"); if(ab)ab.click(); return; }
      var b=e.target.closest(".nv, .rail-tools [data-tool]"); if(!b)return; if(window.Sched)Sched.closeSheet(); if(b.classList.contains("nv"))setPanel(b.dataset.p); });
    var rq=nav.querySelector("#railQ");
    rq.addEventListener("input",railFilter);
    rq.addEventListener("keydown",function(e){ if(e.key==="Enter"){ var first=nav.querySelector(".rr:not([hidden]), .nv:not(.dim)"); if(first){ first.click(); rq.value=""; railFilter(); rq.blur(); } } if(e.key==="Escape"){ rq.value=""; railFilter(); rq.blur(); } });
    document.addEventListener("keydown",function(e){ if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"&&getComputedStyle(nav).display!=="none"&&innerWidth>900){ e.preventDefault(); rq.focus(); } });
    var panels='<section class="sh-panel" id="shToday"></section><section class="sh-panel" id="shTools"></section>'+
      '<section class="sh-panel" id="shInbox"></section>';
    wrap.insertAdjacentHTML("afterbegin",panels);
    var dr=document.createElement("aside"); dr.id="shDrawer"; dr.className="sh-drawer-col"; dr.setAttribute("aria-label","Game page"); document.body.appendChild(dr);
    var mh=document.querySelector(".mhead");
    var cta=document.createElement("button"); cta.className="sh-cta"; cta.id="shCta"; cta.type="button";
    cta.innerHTML='<span class="cta-ic" aria-hidden="true">'+svg("personcheck")+'</span><span class="cta-tx"><b>Sign up to work a game</b><small>Gate, book, clock or concessions. Use your approved worker email.</small></span><span class="arr" aria-hidden="true">'+svg("chev")+'</span>';
    cta.addEventListener("click",function(){ var w=$("wkBtn"); if(w)w.click(); });
    if(mh)mh.parentNode.insertBefore(cta,mh);
    // Public: Games | Practices switch above the month (Andrew, Dec 21). It drives the scheduler's own switch.
    var ps=document.createElement("div"); ps.id="shPubSwitch"; ps.className="sh-pubsw"; ps.setAttribute("role","group"); ps.setAttribute("aria-label","Show");
    ps.innerHTML='<button type="button" data-m="m-games">Games</button><button type="button" data-m="m-prac">Practices</button>';
    ps.addEventListener("click",function(e){ var b=e.target.closest("[data-m]"); if(!b)return; var t=$(b.dataset.m); if(t)t.click(); syncPubSwitch(); });
    if(mh)mh.parentNode.insertBefore(ps,mh);
    var cv=$("calView"); if(cv){ var nx=document.createElement("aside"); nx.id="shNext"; nx.className="sh-nextcol"; nx.setAttribute("aria-label","Next up"); cv.appendChild(nx); }
    // phone: the old toolbar folds behind one button (Add game stays out)
    var tb=document.querySelector(".tools");
    if(tb){ var tg=document.createElement("button"); tg.type="button"; tg.className="btn sh-tg"; tg.textContent="Filters & options";
      tg.addEventListener("click",function(){ var o=document.body.classList.toggle("sh-tools-open"); tg.textContent=o?"Hide filters & options":"Filters & options"; });
      tb.insertBefore(tg,tb.firstChild); }
  }

  function syncPubSwitch(){ var ps=$("shPubSwitch"); if(!ps)return; ps.querySelectorAll("[data-m]").forEach(function(b){ var t=$(b.dataset.m); b.setAttribute("aria-pressed",t&&t.getAttribute("aria-pressed")==="true"?"true":"false"); });  var mp=$("m-prac"); document.body.classList.toggle("sh-prac",!!(mp&&mp.getAttribute("aria-pressed")==="true")); }
  // ---------- role sync (runs after every render) ----------
  var lastRole="";
  function sync(){
    if(drawerId)try{ drawDrawer(); }catch(_){}
    var staff=signedIn();
    // until sign-in has answered, keep the early guess (index.html) instead of flashing the visitor layout (fix-layout-shift)
    if(!staff&&!window.__authKnown&&document.body.classList.contains("sh-staff"))staff=true;
    document.body.classList.toggle("sh-staff",staff);
    document.body.classList.toggle("sh-public",!staff);
    try{ if(window.__authKnown) localStorage.setItem("sbRole",staff?"staff":"public"); }catch(_){}
    var cta=$("shCta"); if(cta)cta.hidden=staff;
    var psw=$("shPubSwitch"); if(psw)psw.hidden=staff; syncPubSwitch();
    if(!staff)try{ drawNext(); }catch(_){}
    var ib=$("shInboxNav"); if(ib)ib.hidden=!isAD(); if(isAD())watchInbox();
    var ab=$("authBtn"); if(ab&&!staff&&ab.textContent==="Sign in")ab.textContent="Staff sign in";
    var role=(staff?"s":"p")+(isAD()?"a":"")+visibleTools().map(function(g){ return g[1].length; }).join(",");
    if(role!==lastRole){
      lastRole=role;
      if(staff){ var p="today"; try{ p=localStorage.getItem(PANEL_KEY)||"today"; }catch(_){} setPanel(p); }
      else{ delete document.body.dataset.sh; }
      drawTools();
    }
  }

  // ---------- weather + WBGT estimate ----------
  var wx=null, wxAt=0, wxBusy=false;
  var WMO={0:"Clear",1:"Mostly clear",2:"Partly cloudy",3:"Cloudy",45:"Fog",48:"Fog",51:"Light drizzle",53:"Drizzle",55:"Heavy drizzle",56:"Freezing drizzle",57:"Freezing drizzle",
    61:"Light rain",63:"Rain",65:"Heavy rain",66:"Freezing rain",67:"Freezing rain",71:"Light snow",73:"Snow",75:"Heavy snow",77:"Snow grains",80:"Rain showers",81:"Rain showers",82:"Heavy showers",
    85:"Snow showers",86:"Snow showers",95:"Thunderstorms",96:"Thunderstorms, hail",99:"Thunderstorms, hail"};
  var fToC=function(f){ return (f-32)*5/9; }, cToF=function(c){ return c*9/5+32; };
  // Wet bulb from temperature and humidity (Stull 2011), in C.
  function wetBulb(t,rh){ return t*Math.atan(0.151977*Math.sqrt(rh+8.313659))+Math.atan(t+rh)-Math.atan(rh-1.676331)+0.00391838*Math.pow(rh,1.5)*Math.atan(0.023101*rh)-4.686035; }
  // Sun height: cosine of the zenith angle for Sandoval at a given time.
  function cosZenith(date){
    var d=(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())-Date.UTC(date.getUTCFullYear(),0,0))/864e5;
    var g=2*Math.PI/365*(d-1+(date.getUTCHours()-12)/24);
    var decl=0.006918-0.399912*Math.cos(g)+0.070257*Math.sin(g)-0.006758*Math.cos(2*g)+0.000907*Math.sin(2*g)-0.002697*Math.cos(3*g)+0.00148*Math.sin(3*g);
    var eq=229.18*(0.000075+0.001868*Math.cos(g)-0.032077*Math.sin(g)-0.014615*Math.cos(2*g)-0.040849*Math.sin(2*g));
    var tst=date.getUTCHours()*60+date.getUTCMinutes()+eq+4*LON, ha=(tst/4-180)*Math.PI/180, lat=LAT*Math.PI/180;
    return Math.sin(lat)*Math.sin(decl)+Math.cos(lat)*Math.cos(decl)*Math.cos(ha);
  }
  // Outdoor WBGT estimate (fixed Dec 21: the earlier globe-temperature math blew up to 300+ degrees).
  // Ono & Tonouchi (2014), the formula Japan's Ministry of the Environment uses for its heat index:
  // WBGT(C) = 0.735 Ta + 0.0374 RH + 0.00292 Ta*RH + 7.619 SR - 4.557 SR^2 - 0.0572 WS - 4.064
  // Ta air C, RH %, SR sunlight in kW/m2, WS wind m/s. Inputs: air F, humidity %, wind m/s at 10 m, sunlight W/m2.
  function wbgtF(tF,rh,wind10,sw){
    var ta=fToC(tF), sr=Math.min(1.2,Math.max(0,(sw||0)/1000)), ws=Math.max(0,wind10||0), h=Math.max(0,Math.min(100,rh||0));
    var w=0.735*ta+0.0374*h+0.00292*ta*h+7.619*sr-4.557*sr*sr-0.0572*ws-4.064;
    w=Math.min(w,ta+8); // guard against bad inputs: never more than 8 C above the air temperature
    return cToF(w);
  }
  function loadWx(cb){
    if(wx&&Date.now()-wxAt<20*60e3){ cb(); return; }
    if(wxBusy)return; wxBusy=true;
    var u="https://api.open-meteo.com/v1/forecast?latitude="+LAT+"&longitude="+LON+
      "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code"+
      "&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,shortwave_radiation,direct_radiation,diffuse_radiation,weather_code,precipitation_probability"+
      "&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max"+
      "&temperature_unit=fahrenheit&wind_speed_unit=ms&timezone=America%2FChicago&forecast_days=6";
    fetch(u).then(function(r){ if(!r.ok)throw 0; return r.json(); }).then(function(j){ wx=j; wxAt=Date.now(); wxBusy=false; cb(); })
      .catch(function(){ wxBusy=false; wx=wx||{err:1}; cb(); });
  }
  // Local Chicago "YYYY-MM-DDTHH:00" strings from Open-Meteo -> Date (they carry utc_offset_seconds)
  function wxDate(s){ return new Date(Date.parse(s+":00Z")-(wx.utc_offset_seconds||0)*1000); }
  function hourAt(dateIso,mins){ // index of the forecast hour nearest a local date + minutes
    if(!wx||!wx.hourly)return -1; var key=dateIso+"T"+String(Math.min(23,Math.round(mins/60))).padStart(2,"0")+":00";
    return wx.hourly.time.indexOf(key);
  }
  function wbgtAtIndex(i){ var h=wx.hourly; return wbgtF(h.temperature_2m[i],h.relative_humidity_2m[i],h.wind_speed_10m[i],h.shortwave_radiation[i],h.direct_radiation[i],h.diffuse_radiation[i],wxDate(h.time[i])); }
  function hourLabel(s){ var h=+s.slice(11,13); return (h%12||12)+(h<12?" AM":" PM"); }
  function wxHtml(){
    if(!wx)return '<div class="sh-card wx-wait" aria-busy="true"><h3>Sandoval weather</h3><div class="wx-ph"><i></i><i></i><i></i></div><span class="sh-vh">Loading the weather</span></div>';
    if(wx.err||!wx.current)return '<div class="sh-card"><h3>Sandoval weather</h3><p class="sh-muted">Weather couldn\'t load right now. Check the connection and open Today again.</p></div>';
    var c=wx.current, h=wx.hourly, now=new Date(), nowKey=c.time.slice(0,13)+":00", i0=h.time.indexOf(nowKey);
    var wNow=i0>=0?wbgtF(c.temperature_2m,c.relative_humidity_2m,c.wind_speed_10m,h.shortwave_radiation[i0],h.direct_radiation[i0],h.diffuse_radiation[i0],now):null;
    var hrs=""; if(i0>=0){ for(var i=i0+1;i<Math.min(h.time.length,i0+13);i++){ hrs+='<div>'+hourLabel(h.time[i])+'<b>'+Math.round(h.temperature_2m[i])+'°</b>WBGT '+Math.round(wbgtAtIndex(i))+'°'+(h.precipitation_probability[i]>=20?'<br>'+h.precipitation_probability[i]+'% rain':'')+'</div>'; } }
    var d=wx.daily, days=d.time.map(function(t,k){ var dt=new Date(t+"T12:00:00"); return '<div>'+(k===0?"Today":["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][dt.getDay()])+'<b>'+Math.round(d.temperature_2m_max[k])+'° / '+Math.round(d.temperature_2m_min[k])+'°</b>'+escH(WMO[d.weather_code[k]]||"")+(d.precipitation_probability_max[k]>=20?'<br>'+d.precipitation_probability_max[k]+'% rain':'')+'</div>'; }).join("");
    return '<div class="sh-card"><h3>Sandoval weather</h3><div class="wx-now"><div><div class="wx-big">'+Math.round(c.temperature_2m)+'°F</div><div class="sh-muted">'+escH(WMO[c.weather_code]||"")+' • Humidity '+Math.round(c.relative_humidity_2m)+'% • Wind '+Math.round(c.wind_speed_10m*2.237)+' mph</div></div>'+
      (wNow!=null?'<div class="wx-wbgt"><span>WBGT now (estimate)</span><b>'+Math.round(wNow)+'°F</b></div>':'')+'</div>'+
      (hrs?'<div class="wx-hours" aria-label="Next 12 hours">'+hrs+'</div>':'')+'<div class="wx-days" aria-label="Next days">'+days+'</div>'+
      '<p class="wx-note">WBGT is estimated from the forecast for outdoor sun. Take the on-site reading before outdoor games and practices.</p></div>';
  }

  // ---------- Today ----------
  // Live (Andrew, Dec 26): a time changed after the page opened ("6:30" showing as TBA) now shows right away.
  var todayGames=null, tgBusy=false, tgUnsub=null, tgFrom="", tgCbs=[];
  function inboxRedraw(){ if(document.body.dataset.sh==="inbox")drawInbox(); }
  function loadTodayGames(cb){
    if(cb&&tgCbs.indexOf(cb)<0)tgCbs.push(cb);
    var h=H(), t0=H().iso(new Date()), d1=new Date(); d1.setDate(d1.getDate()+13); var t1=h.iso(d1);
    if(tgUnsub&&tgFrom===t0)return;
    if(tgUnsub){ tgUnsub(); tgUnsub=null; }
    tgBusy=true; tgFrom=t0;
    try{
      tgUnsub=S().fdb.collection("games").where("date",">=",t0).where("date","<=",t1).onSnapshot(function(sn){
        todayGames=sn.docs.map(function(d){ var x=d.data(); x.id=d.id; return x; }).filter(function(x){ return x.date>=t0&&x.date<=t1; }).sort(H().sortGames);
        tgBusy=false; tgCbs.forEach(function(f){ try{ f(); }catch(_){} }); },
        function(){ tgBusy=false; todayGames=todayGames||[]; tgCbs.forEach(function(f){ try{ f(); }catch(_){} }); });
    }catch(_){ tgBusy=false; todayGames=[]; cb&&cb(); }
  }
  function gameCard(g){
    var h=H(), st=S(), FAC=h.FAC, ha=g.ha==="A"?"A":"H", ev=h.isEvents(g.team);
    var bits=[];
    if(!ev)bits.push('<span class="pill sh'+ha+'">'+(ha==="H"?"H • Home":"A • Away")+'</span>');
    if(ha==="H"&&!ev)bits.push('<span class="pill ven">'+escH(g.facility?(FAC[g.facility]?FAC[g.facility].l:g.facility):"Venue not set")+'</span>');
    if(ha==="A"&&g.depart)bits.push('Bus departs '+escH(g.depart));
    // Eden's plan #5/#6: countdowns on today's games, next to the clock time (countdown.js keeps them current)
    if(g.date===h.todayIso&&window.SandovalCountdown&&!g.cancelled){ var CD=SandovalCountdown;
      var st0=!h.isAllDay(g.time)&&isFinite(h.mins(g.time))?CD.at(g.date,h.mins(g.time)):0;
      if(ha==="A"&&g.depart&&isFinite(h.mins(g.depart)))bits.push('<span class="cd" data-label="Bus leaves" data-at="'+CD.at(g.date,h.mins(g.depart))+'"'+(st0?' data-label2="Starts" data-at2="'+st0+'"':'')+'></span>');
      else if(st0)bits.push('<span class="cd" data-label="Starts" data-at="'+st0+'"></span>'); }
    if(g.tent)bits.push('May change');
    try{ if(st.canSeeRefs&&h.needsRefs(g)&&st.asg&&st.asg[g.id]!==undefined)bits.push(escH(h.refLabel(g))); }catch(_){}
    if(OUTDOOR[g.facility]&&wx&&wx.hourly&&!h.isAllDay(g.time)){ var i=hourAt(g.date,h.mins(g.time)); if(i>=0)bits.push('WBGT at start ≈ '+Math.round(wbgtAtIndex(i))+'°F (estimate)'); }
    return '<button class="tg'+(g.id===drawerId?' sel':'')+'" data-gid="'+escH(g.id)+'" style="--c:'+(ev?"var(--muted)":ha==="A"?"var(--awayc)":"var(--homec)")+'">'+
      '<div class="r1"><span>'+(g.cancelled?'CANCELLED • ':'')+escH(g.team)+' <span style="font-weight:400">'+escH(h.vs(g))+'</span></span><span>'+escH(g.time||"TBA")+'</span></div>'+
      '<div class="r2">'+bits.join(" ")+'</div></button>';
  }
  var entered={}; // panels that already had their entrance this session (Eden plan 2.2)
  function enterOnce(el,key){ if(!el||entered[key])return; entered[key]=true; el.classList.add("sh-enter"); setTimeout(function(){ el.classList.remove("sh-enter"); },900); }
  function drawToday(){
    var el=$("shToday"); if(!el)return;
    var h=H(), d=new Date(), title=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][d.getDay()]+", "+h.MN[d.getMonth()]+" "+d.getDate();
    var t0=h.todayIso, d1=new Date(); d1.setDate(d1.getDate()+1); var t1=h.iso(d1), all=todayGames||[];
    var gt=all.filter(function(g){ return g.date===t0; }), gm=all.filter(function(g){ return g.date===t1; });
    var list;
    if(todayGames==null)list='<p class="sh-muted">Loading games…</p>';
    else if(wide()){ // laptop Command Deck: the next two weeks, grouped by day
      var days={}; all.forEach(function(g){ (days[g.date]=days[g.date]||[]).push(g); });
      list=Object.keys(days).sort().map(function(dt){ return '<h3 class="deck-day">'+(dt===t0?"Today":dt===t1?"Tomorrow":escH(h.fmtDate(dt)))+'</h3>'+days[dt].map(gameCard).join(""); }).join("")||'<p class="sh-muted">No games in the next two weeks.</p>';
    } else list=(gt.length?gt.map(gameCard).join(""):'<p class="sh-muted">No games today.</p>')+
      '<h3 style="margin:14px 0 8px">Tomorrow</h3>'+(gm.length?gm.map(gameCard).join(""):'<p class="sh-muted">No games tomorrow.</p>');
    // Eden audit #2 S2: a Sandoval game today marks Today as a game day; the rule under the title draws once per day
    var gday=gt.some(function(g){ return !g.cancelled&&!h.isEvents(g.team); }), gdKey="gdAnim"+t0, gdFirst=false;
    if(gday){ try{ gdFirst=!localStorage.getItem(gdKey); if(gdFirst)localStorage.setItem(gdKey,"1"); }catch(_){} }
    el.innerHTML='<h2 class="sh-h'+(gday?' gday'+(gdFirst?' gd-first':''):'')+'">Today<small>'+escH(title)+(gday?' <span class="gd-tag">Game day</span>':'')+'</small></h2>'+wxHtml()+'<div class="sh-card"><h3>'+(wide()?"Games, next two weeks":"Games today")+'</h3>'+list+'</div>';
    enterOnce(el,"today");
    // wide screens open today's first game beside the calendar; with no game today, nothing is held open (Andrew, Dec 31)
    if(paneWide()&&!drawerId&&gt.length)openDrawer(gt[0],true);
    else if(!drawerId)document.body.classList.remove("sh-drawer");
    try{ localStorage.setItem("sbPane",paneWide()&&gt.length?"1":"0"); }catch(_){}
    loadTodayGames(drawToday);
    if(!wx)loadWx(drawToday);
  }
  document.addEventListener("click",function(e){
    var b=e.target.closest(".tg[data-gid]"); if(!b)return;
    var g=(S().games||[]).find(function(x){ return x.id===b.dataset.gid; })||(todayGames||[]).find(function(x){ return x.id===b.dataset.gid; });
    if(g)vtOpen(b,g);
  });
  document.addEventListener("visibilitychange",function(){ if(!document.hidden&&document.body.dataset.sh==="today"){ wxAt=0; loadTodayGames(drawToday); drawToday(); } });


  // ---------- One Game, One Place (laptop: right column; phone: full page) ----------
  var drawerId=null, drawerGame=null;
  function wide(){ return window.matchMedia("(min-width:1200px)").matches; }
  function paneWide(){ return window.matchMedia("(min-width:1500px)").matches; } // room for the game page beside the calendar
  function canEditGame(g){ var st=S(), h=H(); return !!st.canEdit||!!(st.gameTeams&&st.gameTeams.length&&h.canGameFor&&h.canGameFor(g.team)); }
  function pillSt(kind,txt){ return '<span class="dpill '+kind+'">'+(kind==="ok"?"✓ ":kind==="need"?"! ":"")+escH(txt)+'</span>'; }
  function openDrawer(g,quiet){
    drawerId=g.id; drawerGame=g;
    var el=$("shDrawer"); if(!el)return;
    document.body.classList.add("sh-drawer");
    if(el.__gid!==g.id){ el.__html=null; el.scrollTop=0; el.__gid=g.id; } // a different game starts at its top
    drawDrawer(); if(!quiet&&!wide())window.scrollTo(0,0);
    document.querySelectorAll(".tg[data-gid]").forEach(function(b){ b.classList.toggle("sel",b.dataset.gid===g.id); });
    var st=S();
    // fetch what this month's watchers may not have loaded (games outside the month on screen)
    if(st.fdb&&!(st.su&&st.su[g.id])) st.fdb.collection("signups").where("gameId","==",g.id).get().then(function(sn){ var m={}; sn.docs.forEach(function(d){ var x=d.data(); m[x.slot]=x; }); drawerExtra.su[g.id]=m; if(drawerId===g.id)drawDrawer(); }).catch(function(){});
    if(st.fdb&&st.canSeeRefs&&!(st.asg&&st.asg[g.id])) st.fdb.collection("refAssign").doc(g.id).get().then(function(d){ drawerExtra.asg[g.id]=d.exists?d.data():{slots:[]}; if(drawerId===g.id)drawDrawer(); }).catch(function(){});
    if(st.fdb&&st.canEdit&&g.ha==="H"===false||st.fdb&&st.canEdit) st.fdb.collection("confSent").doc(g.id).get().then(function(d){ drawerExtra.cf[g.id]=d.exists?d.data():null; if(drawerId===g.id)drawDrawer(); }).catch(function(){ drawerExtra.cf[g.id]="?"; });
  }
  var drawerExtra={su:{},asg:{},cf:{}};
  // Eden plan 3.4: a small drawing of where the game is, for home games with a venue: court lines for a gym,
  // a diamond for a field. It's set back in perspective; the venue is still written in words above it.
  function venueArt(g,home,ven){
    if(!home||!ven)return "";
    var gym=/gym/i.test(g.facility||ven), c="rgba(255,255,255,.55)", s='<svg viewBox="0 0 200 110" aria-hidden="true" fill="none" stroke="'+c+'" stroke-width="1.6">';
    if(gym) s+='<rect x="6" y="6" width="188" height="98" rx="3"/><line x1="100" y1="6" x2="100" y2="104"/><circle cx="100" cy="55" r="14"/><path d="M6 33h30v44H6M194 33h-30v44h30"/><path d="M36 43a12 12 0 0 1 0 24M164 43a12 12 0 0 0 0 24"/><path d="M6 14a52 52 0 0 1 0 82M194 14a52 52 0 0 0 0 82" stroke-opacity=".7"/>';
    else s+='<path d="M100 100L30 40A100 100 0 0 1 170 40Z" fill="rgba(255,255,255,.04)"/><path d="M100 100L72 72L100 44L128 72Z"/><circle cx="100" cy="72" r="4"/><rect x="97" y="97" width="6" height="6" transform="rotate(45 100 100)"/>';
    // our Blackhawk sits in the center circle of the court
    var ours=ourLogo(), mark=gym&&ours?'<img class="va-logo" alt="" src="'+ours+'">':'';
    return '<div class="venue-art" title="'+escH(ven)+'"><div class="va-stage">'+s+'</svg>'+mark+'</div><span>'+escH(ven)+'</span></div>';
  }
  // ---------- Away games: the trip, from our Blackhawk to their school (Andrew, Dec 31) ----------
  // Their logo comes from the AD: "Add their logo" on the game page saves a small copy in meta/schoolLogos, so coaches
  // and workers see it too. Until then their school shows as a badge with its initials. Nothing is fetched from the web.
  var LOGOS=null, logosBusy=false;
  function logoKey(n){ return String(n||"").toLowerCase().replace(/[^a-z0-9]+/g,""); }
  // "Odin (at Patoka gym)", "Central City Tournament", "St. Elmo/Brownstown": try the plain school name(s) too
  function oppKeys(o){ o=String(o||""); var base=o.replace(/\s*\(.*$/,"").replace(/\s+(tournament|tourney|thanksgiving tournament|regional championship|co-?op)\b.*$/i,"").trim();
    var out=[logoKey(o),logoKey(base)]; base.split(/\s*\/\s*/).forEach(function(p){ out.push(logoKey(p)); }); return out.filter(function(k,i,a){ return k&&a.indexOf(k)===i; }); }
  window.addEventListener("sandoval-logos",function(){ LOGOS=null; if(drawerId)loadLogos(); });
  function ourLogo(){ var i=document.querySelector(".brand img")||document.querySelector(".rail-logo img"); return i?i.src:""; }
  function loadLogos(){ var st=S(); if(LOGOS||logosBusy||!st.fdb)return; logosBusy=true;
    st.fdb.collection("meta").doc("schoolLogos").get().then(function(d){ LOGOS=(d.exists&&d.data())||{}; logosBusy=false; if(drawerId)drawDrawer(); }).catch(function(){ LOGOS={}; logosBusy=false; }); }
  function initials(n){ var w=String(n||"").replace(/\b(high|school|hs|jr|sr|junior|senior|the|of|community|unit|cusd|district|academy)\b/gi," ").split(/[^A-Za-z0-9]+/).filter(Boolean); return (w.length>1?w[0][0]+w[w.length-1][0]:(w[0]||"?").slice(0,2)).toUpperCase(); }
  // Eden audit #2 S3: the bus sits at Sandoval until the last hour before it leaves, then creeps along the road and
  // reaches the other school at departure. motion.js nudges it once a minute. No bus time: it drives the whole way.
  function busPos(g){ var h=H(), CD=window.SandovalCountdown; if(!g.depart||!CD||!isFinite(h.mins(g.depart)))return "";
    var dep=CD.at(g.date,h.mins(g.depart)), f=Math.max(0,Math.min(1,1-(dep-Date.now())/3600000));
    return ' data-dep="'+dep+'" style="--f:'+f.toFixed(3)+'"'; }
  function tripArt(g){
    loadLogos();
    var theirs=LOGOS&&oppKeys(g.opp).map(function(k){ return LOGOS[k]; }).filter(Boolean)[0], ours=ourLogo(), st=S();
    var them=theirs?'<img alt="" src="'+theirs+'">':'<span class="mono" aria-hidden="true">'+escH(initials(g.opp))+'</span>';
    var when=g.depart?'Bus leaves '+escH(g.depart):'Bus time not set';
    var add=st.canEdit&&!theirs?'<button type="button" class="trip-add" data-logo-up="'+escH(g.opp)+'">Add '+escH(g.opp)+'\'s logo</button>':
      st.canEdit&&theirs?'<button type="button" class="trip-add quiet" data-logo-up="'+escH(g.opp)+'">Change their logo</button>':'';
    return '<div class="trip" aria-label="'+escH('Away at '+g.opp+'. '+when+'.')+'"><div class="trip-stage">'+
      '<div class="trip-end us"><div class="medal">'+(ours?'<img alt="" src="'+ours+'">':'<span class="mono">SB</span>')+'</div><b>Sandoval</b></div>'+
      '<div class="trip-road" aria-hidden="true"><i class="lane"></i><i class="bm"'+busPos(g)+'><svg class="bus" viewBox="0 0 48 28"><rect x="2" y="3" width="42" height="18" rx="5" fill="#ffc72c"/><rect x="6" y="7" width="8" height="6" rx="1.5" fill="#1c1c1e"/><rect x="16" y="7" width="8" height="6" rx="1.5" fill="#1c1c1e"/><rect x="26" y="7" width="8" height="6" rx="1.5" fill="#1c1c1e"/><rect x="36" y="7" width="6" height="9" rx="1.5" fill="#1c1c1e"/><rect x="2" y="15" width="42" height="2" fill="#1c1c1e" opacity=".6"/><circle cx="12" cy="22" r="4" fill="#111"/><circle cx="34" cy="22" r="4" fill="#111"/><circle cx="12" cy="22" r="1.6" fill="#888"/><circle cx="34" cy="22" r="1.6" fill="#888"/></svg></i></div>'+
      '<div class="trip-end them"><div class="medal">'+them+'</div><b>'+escH(g.opp)+'</b></div></div>'+
      '<div class="trip-cap"><span>'+when+'</span><span>Away at '+escH(g.opp)+'</span></div>'+add+'</div>';
  }
  // AD only: pick an image, it's shrunk to 128 px and saved for everyone who opens an away game there
  document.addEventListener("click",function(e){ var b=e.target.closest("[data-logo-up]"); if(!b)return; var st=S(); if(!st.canEdit||!st.fdb)return;
    var name=b.dataset.logoUp, inp=document.createElement("input"); inp.type="file"; inp.accept="image/*";
    inp.onchange=function(){ var f=inp.files&&inp.files[0]; if(!f)return; var img=new Image(), url=URL.createObjectURL(f);
      img.onload=function(){ var k=128, r=Math.min(k/img.width,k/img.height,1), cv=document.createElement("canvas"); cv.width=Math.round(img.width*r); cv.height=Math.round(img.height*r);
        cv.getContext("2d").drawImage(img,0,0,cv.width,cv.height); URL.revokeObjectURL(url);
        var d=cv.toDataURL("image/webp",.86); if(d.indexOf("data:image/webp")!==0)d=cv.toDataURL("image/png");
        if(d.length>60000){ alert("That picture is too detailed to save. Try a simpler logo image."); return; }
        var o={}; o[logoKey(name)]=d; st.fdb.collection("meta").doc("schoolLogos").set(o,{merge:true}).then(function(){ LOGOS=LOGOS||{}; LOGOS[logoKey(name)]=d; if(drawerId)drawDrawer(); })
          .catch(function(){ alert("Couldn't save the logo. Check your connection."); }); };
      img.onerror=function(){ alert("That file isn't a picture this browser can open."); }; img.src=url; };
    inp.click(); });
  // Eden plan 3.1: on a phone (and the floating page on a laptop) the game's row grows into the game page, and Close
  // shrinks it back into its row. Browsers without View Transitions, and Reduce Motion, keep the plain slide.
  function vtOk(){ return !!document.startViewTransition&&!paneWide()&&!matchMedia("(prefers-reduced-motion: reduce)").matches; }
  function vtOpen(src,g){
    if(!vtOk()||!src||drawerId)return openDrawer(g);
    src.style.viewTransitionName="sh-game"; document.body.classList.add("sh-vt");
    var t=document.startViewTransition(function(){ src.style.viewTransitionName=""; openDrawer(g); var h=document.querySelector("#shDrawer .dhead"); if(h)h.style.viewTransitionName="sh-game"; });
    t.finished.finally(function(){ var h=document.querySelector("#shDrawer .dhead"); if(h)h.style.viewTransitionName=""; document.body.classList.remove("sh-vt"); });
  }
  function vtClose(){
    var id=drawerId, h=document.querySelector("#shDrawer .dhead");
    if(!vtOk()||!h)return closeDrawer();
    h.style.viewTransitionName="sh-game"; document.body.classList.add("sh-vt");
    var t=document.startViewTransition(function(){ h.style.viewTransitionName=""; closeDrawer(); var el=$("shDrawer"); if(el)el.innerHTML="";
      var row=[].find.call(document.querySelectorAll('.tg[data-gid], .ev[data-id]'),function(r){ return (r.dataset.gid||r.dataset.id)===id&&r.getBoundingClientRect().height>0; });
      if(row){ row.style.viewTransitionName="sh-game"; setTimeout(function(){ row.style.viewTransitionName=""; },600); } });
    t.finished.finally(function(){ document.body.classList.remove("sh-vt"); });
  }
  function closeDrawer(){ drawerId=null; drawerGame=null; document.body.classList.remove("sh-drawer"); var el=$("shDrawer"); if(!el)return;
    // phone: keep the page's content while it slides away to the right, then empty it
    if(paneWide()||matchMedia("(prefers-reduced-motion: reduce)").matches) el.innerHTML=""; else setTimeout(function(){ if(!drawerId) el.innerHTML=""; },400); }
  function drawDrawer(){
    var el=$("shDrawer"), g=drawerGame; if(!el||!g)return;
    var h=H(), st=S(), FAC=h.FAC, ev=h.isEvents(g.team), home=g.ha!=="A";
    var fresh=(st.games||[]).find(function(x){ return x.id===g.id; }); if(fresh){ g=fresh; drawerGame=fresh; }
    var ven=home&&!ev?(g.facility?(FAC[g.facility]?FAC[g.facility].l:g.facility):"Venue not set"):"";
    var head='<div class="dtool"><button class="dtb" id="shClose" type="button">Close</button>'+(canEditGame(g)?'<button class="dtb strong" id="shEdit" type="button">Edit</button>':'<button class="dtb" id="shEdit" type="button">Details</button>')+'</div><div class="dhead"><h2>'+(g.cancelled?"CANCELLED • ":"")+escH(g.team)+' '+escH(h.vs(g))+'</h2>'+
      '<div class="dmeta">'+(ev?"":'<span class="ha '+(home?"H":"A")+'">'+(home?"H":"A")+'</span>'+(home?"Home":"Away"))+(ven?' <span class="pill ven">'+escH(ven)+'</span>':'')+'<span class="dwhen">'+escH(h.fmtDate(g.date))+', '+escH(g.time||"TBA")+(g.tent?' · May change':'')+'</span></div>'+(ev?'':home?venueArt(g,home,ven):tripArt(g))+'</div>';
    var cards=[];
    if(st.canEdit&&!ev){ var c=drawerExtra.cf[g.id];
      var cs=c===undefined?pillSt("wait","Checking…"):c==="?"?pillSt("wait","Couldn't check"):!c?pillSt("need","Not sent"):c.status==="confirmed"?pillSt("ok","Confirmed"):c.status==="sent"?pillSt("wait","Sent, waiting"):pillSt("wait",String(c.status||"Sent"));
      cards.push('<div class="dcard"><div class="dt"><b>Confirmation email</b>'+cs+'</div>'+(c&&c.to?'<div class="sh-muted">To '+escH(c.to)+'</div>':'')+'<button class="dlink" data-tool="cfBtn">Open Game confirmations</button></div>'); }
    if(st.canSeeRefs&&h.needsRefs(g)){ var a=(st.asg&&st.asg[g.id])||drawerExtra.asg[g.id], n=h.slotsFor(g), sl=(a&&a.slots)||[];
      var rows=""; for(var i=0;i<n;i++){ var x=sl[i]; rows+='<div class="drow"><span>'+(x&&x.name?'<b>'+escH(x.name)+'</b>':'<span class="sh-muted">Open slot</span>')+'</span>'+(x&&x.name?(x.confirmed?pillSt("ok","Confirmed"):pillSt("need","Needs confirm")):pillSt("need","Open"))+'</div>'; }
      cards.push('<div class="dcard"><div class="dt"><b>Officials & crew</b>'+(a?"":pillSt("wait","Loading…"))+'</div>'+rows+(st.canEdit?'<button class="dlink" data-tool="refBtn">Open Officials</button>':'')+'</div>'); }
    if(!home&&!ev) cards.push('<div class="dcard"><div class="dt"><b>Bus departure</b>'+(g.depart?pillSt("ok",g.depart):pillSt("need","Not set"))+'</div></div>');
    if(h.hasWork(g)){ var m=(st.su&&st.su[g.id])||drawerExtra.su[g.id]||{}, ps=h.posFor(g).concat(m.nurse?["nurse"]:[]), open=0;
      var cells=ps.map(function(k){ var w=m[k], nm=w&&String(w.name||"").trim(); if(!nm)open++; return '<div class="wcell'+(nm?"":" open")+'"><small>'+escH(h.POSL[k]||k)+'</small><b>'+(nm?escH(nm):"Open")+'</b></div>'; }).join("");
      cards.push('<div class="dcard"><div class="dt"><b>Game workers</b>'+(open?pillSt("need",open+" open"):pillSt("ok","All filled"))+'</div><div class="wgrid">'+cells+'</div>'+(!signedIn()&&open?'<button class="dlink" data-tool="wkBtn">Sign up to work this game</button>':'')+'</div>'); }
    if(OUTDOOR[g.facility]&&wx&&wx.hourly&&!h.isAllDay(g.time)){ var wi=hourAt(g.date,h.mins(g.time)); if(wi>=0)cards.push('<div class="dcard"><div class="dt"><b>Heat at start time</b><span class="dpill wait">WBGT ≈ '+Math.round(wbgtAtIndex(wi))+'°F</span></div><div class="sh-muted">Estimate from the forecast. Take the on-site reading.</div></div>'); }
    if(isAD()&&inbox){ var em=inbox.filter(function(x){ return x.gameId===g.id; }); if(em.length)cards.push('<div class="dcard"><div class="dt"><b>Emails about this game</b>'+pillSt("wait",em.length+"")+'</div>'+em.slice(0,6).map(function(x){ return '<button class="dlink" data-iopen="'+escH(x.id)+'">'+escH((x.fromName||x.fromEmail)+': '+(x.subject||''))+'</button>'; }).join('')+'</div>'); }
    // Redraws happen after every render. Skip them when nothing changed, and keep the scroll spot when something did,
    // so scrolling the game page with a mouse wheel isn't yanked back to the top (Andrew, Jan 1).
    var html=head+cards.join(""); if(el.__html===html)return; var keep=el.scrollTop; el.__html=html;
    el.innerHTML=html; if(keep&&el.scrollTop!==keep)el.scrollTop=keep; // Close and Edit live in the toolbar at the top, like an iPhone detail page
    $("shEdit").onclick=function(){ if(window.Sched)Sched.openSheet(g); };
    $("shClose").onclick=vtClose;
  }
  // Calendar and list clicks on a game open this page instead of the old form. Visitors get it too, read only
  // (Eden audit S2, Dec 31): the same hero, venue drawing and trip card; staff-only cards stay staff-only.
  document.addEventListener("click",function(e){
    var c=e.target.closest(".ev[data-id], tr[data-id]"); if(!c||e.target.closest("#shDrawer"))return;
    var g=(S().games||[]).find(function(x){ return x.id===c.dataset.id; }); if(!g)return;
    e.stopPropagation(); e.preventDefault(); vtOpen(c,g);
  },true);

  // ---------- Edit game form, Wonder look (Andrew, Dec 21) ----------
  // The old controls stay and still do the saving; these buttons and dropdowns set them.
  function setSel(sel,v){ if(!sel||sel.value===v)return; sel.value=v; sel.dispatchEvent(new Event("change",{bubbles:true})); sel.dispatchEvent(new Event("input",{bubbles:true})); }
  function enhanceForm(){
    var ha=$("g-ha"), fac=$("g-fac"); if(!ha||!fac)return;
    if(!$("shHA")){
      var w=document.createElement("div"); w.id="shHA"; w.className="sh-seg"; w.setAttribute("role","group"); w.setAttribute("aria-label","Home or away");
      w.innerHTML='<span class="seg-thumb" aria-hidden="true"></span><button type="button" data-v="H"><b class="ha H">H</b> Home</button><button type="button" data-v="A"><b class="ha A">A</b> Away</button>';
      w.addEventListener("click",function(e){ var b=e.target.closest("[data-v]"); if(b){ setSel(ha,b.dataset.v); syncForm(); } });
      ha.parentNode.insertBefore(w,ha); ha.classList.add("sh-hide");
      var f=document.createElement("div"); f.id="shFac"; f.className="sh-chips"; f.setAttribute("role","group"); f.setAttribute("aria-label","Venue");
      f.innerHTML=["HS gym","GS gym","School field","Park field"].map(function(v){ return '<button type="button" data-v="'+v+'">'+svg("pin","pin")+' '+v+'</button>'; }).join("")+'<button type="button" data-v="">No venue</button>';
      f.addEventListener("click",function(e){ var b=e.target.closest("[data-v]"); if(b){ setSel(fac,b.dataset.v); syncForm(); } });
      fac.parentNode.insertBefore(f,fac); fac.classList.add("sh-hide");
      var lbl=fac.parentNode.querySelector(".lbl"); if(lbl)lbl.textContent="Venue";
      var sb=$("saveBtn"); if(sb)sb.textContent="Save game";
    }
    syncForm();
  }
  function syncForm(){
    var ha=$("g-ha"), fac=$("g-fac");
    document.querySelectorAll("#shHA [data-v]").forEach(function(b){ b.setAttribute("aria-pressed",ha&&b.dataset.v===ha.value?"true":"false"); });
    var hw=$("shHA"); if(hw&&ha)hw.dataset.v=ha.value; // the switch's thumb slides to the chosen side (Eden's plan #7)
    document.querySelectorAll("#shFac [data-v]").forEach(function(b){ b.setAttribute("aria-pressed",fac&&b.dataset.v===fac.value?"true":"false"); });
    var fw=$("shFac"); if(fw)fw.parentNode.hidden=ha&&ha.value==="A"&&!fac.value;
    // officials: a dropdown of the officials list for each slot; the typed box stays hidden and holds the value
    var dl=$("refNames"), names=dl?Array.prototype.map.call(dl.options,function(o){ return o.value; }).filter(Boolean):[];
    for(var i=0;i<3;i++){ var inp=$("of-"+i); if(!inp)continue;
      var sel=$("shOf-"+i);
      if(!sel){ sel=document.createElement("select"); sel.id="shOf-"+i; sel.setAttribute("aria-label","Official "+(i+1)); inp.parentNode.insertBefore(sel,inp); inp.classList.add("sh-hide");
        (function(inp,sel){ sel.addEventListener("change",function(){ inp.value=sel.value; inp.dispatchEvent(new Event("input",{bubbles:true})); inp.dispatchEvent(new Event("change",{bubbles:true})); }); })(inp,sel); }
      var cur=inp.value.trim(), has=names.some(function(n){ return n.toLowerCase()===cur.toLowerCase(); });
      sel.innerHTML='<option value="">Open</option>'+(cur&&!has?'<option selected value="'+escH(cur)+'">'+escH(cur)+' (not on officials list)</option>':'')+names.map(function(n){ return '<option value="'+escH(n)+'"'+(n.toLowerCase()===cur.toLowerCase()?" selected":"")+'>'+escH(n)+'</option>'; }).join("");
    }
  }
  (function(){ var sh=$("sheet"); if(!sh)return;
    new MutationObserver(function(){ if(!sh.hidden)setTimeout(enhanceForm,0); }).observe(sh,{attributes:true,attributeFilter:["hidden"]});
    var os=$("offSlots"); if(os)new MutationObserver(function(){ setTimeout(syncForm,0); }).observe(os,{childList:true});
    document.addEventListener("change",function(e){ if(e.target&&(e.target.id==="g-ha"||e.target.id==="g-fac"))syncForm(); });
  })();

  // ---------- Laptop public: Next up beside the month (Andrew, Dec 21) ----------
  function drawNext(){
    var el=$("shNext"); if(!el)return; var h=H(), st=S(), t0=h.todayIso;
    var up=(st.games||[]).filter(function(g){ return g.date>=t0&&!g.cancelled&&!h.isEvents(g.team); }).sort(h.sortGames).slice(0,6);
    if(!up.length){ el.innerHTML='<div class="sh-card"><h3>Coming up</h3><p class="sh-muted">No more games this month. Use the arrows to see next month.</p></div>'; return; }
    var g=up[0], FAC=h.FAC, ven=function(x){ return x.ha!=="A"&&x.facility?(FAC[x.facility]?FAC[x.facility].l:x.facility):""; };
    el.innerHTML='<div class="sh-next"><div class="deyebrow">Next up</div><h2>'+escH(g.team)+' '+escH(h.vs(g))+'</h2>'+(window.SandovalCountdown&&!h.isAllDay(g.time)&&isFinite(h.mins(g.time))?'<div class="sh-cdl"><span class="cd" data-label="Starts" data-at="'+SandovalCountdown.at(g.date,h.mins(g.time))+'"></span></div>':'')+'<div>'+escH(g.date===t0?"Today":h.fmtDate(g.date))+' • '+escH(g.time||"TBA")+(ven(g)?' • '+escH(ven(g)):'')+(g.ha==="A"&&g.depart?' • Bus '+escH(g.depart):'')+'</div></div>'+
      (up.length>1?'<div class="sh-card"><h3>Coming up</h3>'+up.slice(1).map(function(x){ var ha=x.ha==="A"?"A":"H"; return '<div class="sh-up" style="--c:'+(ha==="A"?"var(--awayc)":"var(--homec)")+'"><div><span class="ha '+ha+'">'+ha+'</span>'+(ven(x)?'<span class="ven">'+svg("pin","pin")+' '+escH(ven(x))+'</span>':'')+'<b>'+escH(x.team)+'</b></div><div class="sh-muted">'+escH(h.vs(x))+' • '+escH(h.fmtDate(x.date))+', '+escH(x.time||"TBA")+'</div></div>'; }).join("")+'</div>':'');
  }

  // ---------- AD Inbox (Andrew, Dec 21) ----------
  // The ad@ inbox sync script copies a summary of each inbox thread into inboxMail every 5 minutes.
  // Here the ADs claim, mark waiting, link a game, leave a note, and mark done. The email itself stays in Gmail.
  var NAMES={"ad@sandoval501.org":"AD account","andrew.cunningham@sandoval501.org":"Andrew","ryan.hargis@sandoval501.org":"Ryan"};
  var inbox=null, inboxErr="", inboxUnsub=null, inboxTab="unclaimed", inboxOpen=null;
  function meEmail(){ var m=S().me; return m&&m.email?String(m.email).toLowerCase():""; }
  function nm(e){ return NAMES[e]||e; }
  function todayStr(){ return H().todayIso; }
  function waiting(x){ return !!(x.waitUntil&&x.waitUntil>todayStr()&&!x.doneAt); }
  function watchInbox(){
    if(inboxUnsub||!isAD()||!S().fdb)return;
    inboxUnsub=S().fdb.collection("inboxMail").where("inInbox","==",true).onSnapshot(function(sn){
      inbox=sn.docs.map(function(d){ var x=d.data(); x.id=d.id; return x; }).sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); });
      inboxErr=""; badge(); if(document.body.dataset.sh==="inbox")drawInbox();
    },function(err){ inboxErr=String(err&&err.message||err); inbox=inbox||[]; if(document.body.dataset.sh==="inbox")drawInbox(); });
  }
  function when(iso){ var d=new Date(iso); if(isNaN(d))return ""; var now=new Date(), same=d.toDateString()===now.toDateString();
    var y=new Date(now); y.setDate(y.getDate()-1);
    if(same)return d.toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}); if(d.toDateString()===y.toDateString())return "Yesterday";
    return (d.getMonth()+1)+"/"+d.getDate(); }
  function gmailLink(id){ return "https://mail.google.com/mail/u/ad@sandoval501.org/#inbox/"+encodeURIComponent(id); }
  function upd(id,data){ var st=S(); if(!st.fdb)return Promise.reject(new Error("Not signed in"));
    return st.fdb.collection("inboxMail").doc(id).update(data).catch(function(e){ alert("Couldn't save that ("+(e&&e.message||e)+")."); }); }
  function gameOptions(cur){
    var h=H(), seen={}, list=[].concat(todayGames||[],S().games||[],SG.games).filter(function(g){ if(seen[g.id])return false; seen[g.id]=1; return g.date>=todayStr(); }).sort(h.sortGames).slice(0,60);
    return '<option value="">No game linked</option>'+list.map(function(g){ return '<option value="'+escH(g.id)+'"'+(g.id===cur?" selected":"")+'>'+escH(g.team+" "+h.vs(g)+" · "+h.fmtDate(g.date))+'</option>'; }).join("");
  }
  function findGame(id){ return (S().games||[]).find(function(g){ return g.id===id; })||(todayGames||[]).find(function(g){ return g.id===id; })||SG.games.find(function(g){ return g.id===id; }); }
  // ---------- Game suggestions (Andrew, Dec 22: options 1, 2 and 4) ----------
  // 1  A game code in the subject ("[Game 4K7Q2M]", added to confirmation emails) links the reply to that game.
  // 2  Who sent it: a school AD (Schools list, or the school's email domain), an official, a Sandoval coach or a worker.
  // 4  Learned senders: when an AD links an email from a new address to a game, that address is remembered for
  //    that school (collection inboxSenders), so the next email from it gets a suggestion too.
  // A suggestion is only a suggestion. It becomes a link when Andrew or Ryan taps Link it.
  var SG={loading:false,ready:false,games:[],schools:[],refs:[],asg:[],coaches:[],dir:[],accts:[],su:[],senders:{},unsub:null};
  var GENERIC=/^(gmail|yahoo|ymail|outlook|hotmail|live|msn|aol|icloud|me|mac|comcast|att|sbcglobal|charter|frontier|protonmail|proton)\.|^sandoval501\.org$/i;
  function nkS(t){ return String(t||"").toLowerCase().replace(/\s*\(.*?\)\s*/g," ").replace(/[^a-z0-9/&]+/g," ").trim(); }
  function addD(d,n){ var x=new Date(d+"T12:00:00"); x.setDate(x.getDate()+n); return H().iso(x); }
  function loadSugg(){
    if(SG.loading||!isAD()||!S().fdb)return; SG.loading=true;
    var f=S().fdb, t=todayStr(), from=addD(t,-10), to=addD(t,90);
    var q=function(p){ return p.then(function(sn){ return sn.docs.map(function(d){ var x=d.data(); x.id=d.id; return x; }); }).catch(function(){ return []; }); };
    var rng=function(c){ return q(f.collection(c).where("date",">=",from).where("date","<=",to).get()); };
    Promise.all([rng("games"),q(f.collection("schools").get()),q(f.collection("refs").get()),rng("refAssign"),q(f.collection("coaches").get()),
      q(f.collection("workerDirectory").get()),q(f.collection("workerAccounts").get()),rng("signups")]).then(function(r){
      SG.games=r[0].filter(function(g){ return !g.cancelled; }); SG.schools=r[1]; SG.refs=r[2]; SG.asg=r[3]; SG.coaches=r[4]; SG.dir=r[5]; SG.accts=r[6]; SG.su=r[7];
      SG.ready=true; if(document.body.dataset.sh==="inbox")drawInbox(); });
    SG.unsub=f.collection("inboxSenders").onSnapshot(function(sn){ SG.senders={}; sn.docs.forEach(function(d){ SG.senders[d.id]=d.data(); });
      if(SG.ready&&document.body.dataset.sh==="inbox")drawInbox(); },function(){});
  }
  function allGames(){ var seen={}; return [].concat(SG.games,S().games||[],todayGames||[]).filter(function(g){ if(!g||seen[g.id])return false; seen[g.id]=1; return true; }); }
  function gLabel(g){ var h=H(); return g.team+" "+h.vs(g)+" · "+h.fmtDate(g.date); }
  function schoolFor(opp){ var k=nkS(opp); if(!k)return null; return SG.schools.find(function(sc){ return [sc.name].concat(sc.aliases||[]).some(function(n){ return nkS(n)===k; }); })||null; }
  function vsSchool(sc){ var names=[sc.name].concat(sc.aliases||[]).map(nkS); return allGames().filter(function(g){ return names.indexOf(nkS(g.opp))>=0; }); }
  function codeGames(subj){ var m=String(subj||"").match(/\[Games? ([A-Za-z0-9]{6}(?:\s*,\s*[A-Za-z0-9]{6})*)\]/); if(!m)return [];
    var codes=m[1].split(/\s*,\s*/), gs=allGames(); return codes.map(function(c){ var hit=gs.filter(function(g){ return g.id.slice(0,6)===c; }); return hit.length===1?hit[0]:null; }).filter(Boolean); }
  // Who is this sender? Returns {why, games} or null.
  function senderMatch(addr){
    addr=String(addr||"").toLowerCase(); if(!addr)return null; var dom=addr.split("@")[1]||"";
    var sc=SG.schools.find(function(x){ return String(x.email||"").toLowerCase()===addr; });
    if(sc)return {why:sc.name+" AD on the Schools list", games:vsSchool(sc), known:true};
    var ref=SG.refs.find(function(x){ return String(x.email||"").toLowerCase()===addr; });
    if(ref){ var rn=nkS(ref.name); var ids=SG.asg.filter(function(a){ return (a.slots||[]).some(function(s){ return s&&nkS(s.name)===rn; }); }).map(function(a){ return a.id; });
      return {why:ref.name+", official", games:allGames().filter(function(g){ return ids.indexOf(g.id)>=0; }), known:true}; }
    var co=SG.coaches.find(function(x){ return String(x.id).toLowerCase()===addr; });
    if(co&&(co.teams||[]).length)return {why:(co.name||"Sandoval coach")+", coach", games:allGames().filter(function(g){ return co.teams.indexOf(g.team)>=0; }), known:true};
    var names=SG.dir.filter(function(d){ return String(d.email||"").toLowerCase()===addr; }).map(function(d){ return nkS(d.name); });
    var uids=SG.accts.filter(function(a){ return String(a.email||"").toLowerCase()===addr; }).map(function(a){ return a.id; });
    if(names.length||uids.length){ var gid=SG.su.filter(function(s){ return uids.indexOf(s.uid)>=0||names.indexOf(nkS(s.name))>=0; }).map(function(s){ return s.gameId; });
      if(gid.length)return {why:"Signed up to work", games:allGames().filter(function(g){ return gid.indexOf(g.id)>=0; }), known:true}; }
    var lr=SG.senders[addr]; if(lr&&lr.school){ var ls=schoolFor(lr.school)||{name:lr.school,aliases:[]};
      return {why:ls.name+", remembered from "+nm(lr.by)+"'s earlier link", games:vsSchool(ls), known:true}; }
    if(dom&&!GENERIC.test(dom)){ var ds=SG.schools.find(function(x){ return String(x.email||"").toLowerCase().split("@")[1]===dom; });
      if(ds)return {why:ds.name+" email address", games:vsSchool(ds), known:false}; }
    return null;
  }
  function pickSoon(gs,skip){ var t=todayStr(), ok=gs.filter(function(g){ return (skip||[]).indexOf(g.id)<0; }).sort(H().sortGames);
    var up=ok.filter(function(g){ return g.date>=t; }), past=ok.filter(function(g){ return g.date<t&&g.date>=addD(t,-7); });
    return (up.length?up:past.slice(-3)).slice(0,3); }
  // What the row shows: {code:game} when the subject has a game code, else {why, list} suggestions.
  function suggest(x){
    if(!SG.ready)return null;
    if(!x.gameId){ var cg=codeGames(x.subject); if(cg.length)return {code:cg}; }
    if(x.gameId)return null;
    var m=null; senders(x).some(function(e){ m=senderMatch(e); return !!m; }); if(!m)return null;
    var list=pickSoon(m.games,x.noSugg); return list.length?{why:m.why,list:list}:null;
  }
  // The newest message is often our own reply (from ad@), so also look at the other people on the thread:
  // extEmails from the sync script, and any address quoted in the preview ("Branden Wright <bw@school.org> wrote:").
  function senders(x){ var seen={}, out=[];
    [x.fromEmail].concat(x.extEmails||[], (x.thread||[]).map(function(m){ return m.email; }).reverse(), String(x.snippet||"").match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)||[]).forEach(function(e){
      e=String(e||"").toLowerCase(); if(!e||seen[e]||/@sandoval501\.org$/.test(e))return; seen[e]=1; out.push(e); });
    var own=String(x.fromEmail||"").toLowerCase(); if(/@sandoval501\.org$/.test(own)&&!/^(ad|andrew\.cunningham|ryan\.hargis)@/.test(own))out.unshift(own);
    return out; }
  // Remember a new sender's school when an AD links one of their emails to a game.
  function learn(x,g){
    var addr=senders(x)[0]||"", dom=addr.split("@")[1]||""; if(!addr||!g||/^sandoval501\.org$/i.test(dom))return;
    var m=senderMatch(addr); if(m&&m.known&&!SG.senders[addr])return;
    var sc=schoolFor(g.opp), name=sc?sc.name:String(g.opp||"").trim(); if(!name)return;
    if(SG.senders[addr]&&SG.senders[addr].school===name)return;
    S().fdb.collection("inboxSenders").doc(addr).set({school:name,by:meEmail(),at:Date.now()}).catch(function(){});
  }
  function linkTo(x,g){ upd(x.id,{gameId:g.id,gameLabel:gLabel(g)}); learn(x,g); }
  function suggHtml(x,sg,open){
    if(!sg)return "";
    if(sg.code)return '<div class="ib-sugg code"><span><b>Game code in the subject:</b> '+sg.code.map(function(g){ return escH(gLabel(g)); }).join("; ")+'</span>'+
      sg.code.map(function(g){ return '<button type="button" class="btn primary" data-slink="'+escH(g.id)+'" data-sx="'+escH(x.id)+'">Link'+(sg.code.length>1?" "+escH(H().fmtDate(g.date)):" it")+'</button>'; }).join("")+'</div>';
    return '<div class="ib-sugg"><span><b>Suggested</b> <span class="sh-muted">('+escH(sg.why)+')</span></span>'+sg.list.map(function(g){
      return '<span class="ib-sg"><span>'+escH(gLabel(g))+'</span><button type="button" class="btn primary" data-slink="'+escH(g.id)+'" data-sx="'+escH(x.id)+'">Link it</button></span>'; }).join("")+
      '<button type="button" class="btn" data-snot="'+escH(sg.list.map(function(g){ return g.id; }).join(","))+'" data-sx="'+escH(x.id)+'">'+(sg.list.length>1?"None of these":"Not this")+'</button></div>';
  }
  // Whole thread (Andrew, Dec 22), oldest first. Until the sync script saves threads, the preview shows instead.
  function threadHtml(x){
    var th=x.thread||[];
    if(!th.length)return '<p class="ib-snip">'+escH(x.snippet||"")+'…</p><p class="sh-muted">From '+escH(x.fromEmail)+'</p>';
    return '<div class="ib-thread">'+th.map(function(m){ var d=new Date(m.date);
      return '<div class="ib-msg"><div class="ib-mh"><b>'+escH(m.name||m.email)+'</b><span class="sh-muted">'+escH(isNaN(d)?"":d.toLocaleString([], {month:"numeric",day:"numeric",hour:"numeric",minute:"2-digit"}))+'</span></div>'+
        (m.name&&m.email&&m.name!==m.email?'<div class="sh-muted ib-me">'+escH(m.email)+'</div>':'')+'<div class="ib-mb">'+escH(m.body||"(no text)")+'</div></div>'; }).join("")+
      ((x.count||0)>th.length?'<p class="sh-muted">Showing the newest '+th.length+' of '+x.count+' messages. Open in Gmail for the rest.</p>':'')+'</div>';
  }
  // ---------- Inbox, lighter (Andrew, Dec 28): junk filtered out, games linked automatically ----------
  var MEMO={}, autoDone={};
  function textOf(x){ return [x.subject,x.snippet].concat((x.thread||[]).map(function(m){ return m.body; })).join(" "); }
  function schoolNamesFor(addrs){ var out=[];
    addrs.forEach(function(a){ var dom=a.split("@")[1]||"";
      SG.schools.forEach(function(sc){ var e=String(sc.email||"").toLowerCase(); if(e&&(e===a||(!GENERIC.test(dom)&&e.split("@")[1]===dom)))out.push(sc.name); });
      var lr=SG.senders[a]; if(lr&&lr.school)out.push(lr.school); });
    return out; }
  function analyze(x){
    var key=x.id+"|"+(x.date||"")+"|"+(x.count||0)+"|"+(x.gameId||"")+"|"+(x.noAuto?1:0)+"|"+SG.ready+"|"+Object.keys(SG.senders).length;
    if(MEMO[x.id]&&MEMO[x.id].key===key)return MEMO[x.id];
    var addrs=senders(x), off=[], wk=[], ct=[];
    addrs.forEach(function(a){ var sm=SG.ready?senderMatch(a):null; if(!sm)return;
      if(/official/.test(sm.why))off=off.concat(sm.games.map(function(g){ return g.id; }));
      else if(/coach/.test(sm.why)){ var co=SG.coaches.find(function(c){ return String(c.id).toLowerCase()===a; }); if(co)ct=ct.concat(co.teams||[]); }
      else if(/work/i.test(sm.why))wk=wk.concat(sm.games.map(function(g){ return g.id; })); });
    var codes=(String(x.subject||"").match(/\[Games? ([A-Za-z0-9]{6}(?:\s*,\s*[A-Za-z0-9]{6})*)\]/)||["",""])[1].split(/\s*,\s*/).filter(Boolean);
    var m=SG.ready?InboxMatch.match(x,{games:allGames(),sent:new Date(x.date||Date.now()),schoolFor:schoolFor,senderSchools:schoolNamesFor(addrs),officialGames:off,coachTeams:ct,workerGames:wk,codes:codes}):{top:null,auto:null,candidates:[],gameTalk:false};
    if(x.noAuto)m.auto=null;
    var c=InboxMatch.classify(x,{known:function(a){ return !!(SG.ready&&senderMatch(a)); },linked:!!(x.gameId||m.auto),gameTalk:m.gameTalk||!!(m.top&&m.top.score>=3)});
    return (MEMO[x.id]={key:key,m:m,c:c});
  }
  function shown(x){ return analyze(x).c.keep; }
  function inTab(x,t){ var me=meEmail();
    if(t==="filtered")return !shown(x)&&!x.doneAt;
    if(!shown(x))return false;
    if(t==="done")return !!x.doneAt; if(x.doneAt)return false;
    if(t==="waiting")return waiting(x);
    if(t==="mine")return x.claimedBy===me&&!waiting(x);
    return !waiting(x)&&(!x.claimedBy||x.claimedBy===me); }
  // Link automatically when one game is clearly ahead. Stored on the email so the game page can list it too.
  function autoLink(list){ if(!SG.ready||!window.firebase)return;
    list.forEach(function(x){ if(x.gameId||x.noAuto||autoDone[x.id])return; var m=analyze(x).m; if(!m.auto)return; autoDone[x.id]=1;
      upd(x.id,{gameId:m.auto.game.id,gameLabel:gLabel(m.auto.game),autoLink:true,autoWhy:m.auto.why.join(", ").slice(0,200)}); }); }
  function gameOf(x){ return x.gameId?(findGame(x.gameId)||{id:x.gameId,label:x.gameLabel}):null; }
  function chipHtml(g,label){ if(!g)return ""; var h=H();
    if(!g.team)return '<span class="ix-game">'+escH(label||"Linked game")+'</span>';
    var ha=g.ha==="A"?"A":"H", d=g.date===todayStr()?"Today":g.date===addD(todayStr(),1)?"Tomorrow":h.fmtDate(g.date);
    return '<span class="ix-game"><span class="ha '+ha+'">'+ha+'</span><b>'+escH(g.team)+'</b> '+escH(h.vs(g))+' · '+escH(d)+(g.time?', '+escH(g.time):'')+'</span>'; }
  function badge(){ var b=$("shInboxNav"); if(!b||!inbox)return; var n=inbox.filter(function(x){ return inTab(x,"needs"); }).length;
    var l=b.querySelector(".nv-count"); if(!l){ l=document.createElement("span"); l.className="nv-count"; b.appendChild(l); } l.textContent=n?String(n):""; l.hidden=!n; }
  function drawInbox(){
    var el=$("shInbox"); if(!el)return;
    if(!isAD()){ el.innerHTML=""; return; }
    watchInbox(); loadSugg(); loadTodayGames(inboxRedraw);
    var me=meEmail(), all=inbox||[]; autoLink(all.filter(function(x){ return !x.doneAt; }));
    if(inboxTab==="unclaimed"||inboxTab==="all")inboxTab="needs";
    var cnt=function(t){ return all.filter(function(x){ return inTab(x,t); }).length; };
    var tabs=[["needs","Needs a look"],["mine","Mine"],["waiting","Waiting"],["done","Done"]].map(function(t){ var n=t[0]==="done"?0:cnt(t[0]);
      return '<button type="button" data-itab="'+t[0]+'" aria-pressed="'+(inboxTab===t[0])+'">'+t[1]+(n?' <span>'+n+'</span>':'')+'</button>'; }).join("");
    var rows=all.filter(function(x){ return inTab(x,inboxTab); }), nf=cnt("filtered");
    var list=inbox==null?'<p class="ix-empty">Loading…</p>':inboxErr?'<p class="ix-empty">The inbox couldn\'t load ('+escH(inboxErr)+').</p>':
      !rows.length?'<p class="ix-empty">'+({needs:"All caught up.",mine:"Nothing you've claimed.",waiting:"Nothing waiting.",done:"Nothing done yet.",filtered:"Nothing filtered out."})[inboxTab]+'</p>':
      rows.map(function(x){ return rowHtml(x,me); }).join("");
    var foot=inboxTab==="filtered"?'<p class="ix-foot">These look automated or like bulk mail, and nothing ties them to a game or to someone the scheduler knows. They stay in Gmail. <button type="button" class="ix-link" data-itab="needs">Back to the inbox</button></p>':
      (nf?'<p class="ix-foot">'+nf+' newsletter'+(nf>1?"s and automated emails are":" or automated email is")+' hidden. <button type="button" class="ix-link" data-itab="filtered">Show '+(nf>1?"them":"it")+'</button></p>':'');
    var x=inboxOpen&&all.find(function(y){ return y.id===inboxOpen; });
    el.innerHTML='<div class="ix'+(x?" reading":"")+(el.clientWidth>=820?" wide":"")+'"><div class="ix-listcol"><div class="ix-head"><h2 class="sh-h">Inbox</h2>'+(inboxTab!=="filtered"&&rows.length>1&&inboxTab!=="done"?'<button type="button" class="ix-link" data-ibulk="1">Mark all '+rows.length+' done</button>':'')+'</div>'+
      (inboxTab==="filtered"?'<div class="ix-tabs"><button type="button" aria-pressed="true">Filtered out <span>'+nf+'</span></button></div>':'<div class="ix-tabs" role="group" aria-label="Inbox view">'+tabs+'</div>')+
      '<div class="ix-list">'+list+'</div>'+foot+'</div>'+(x?'<div class="ix-readcol">'+readHtml(x,me)+'</div>':'')+'</div>';
  }
  function rowHtml(x,me){
    var a=analyze(x), g=gameOf(x), who=x.claimedBy?(x.claimedBy===me?"You have it":nm(x.claimedBy)+" has it"):"";
    var maybe=!g&&a.m.top&&a.m.top.score>=3&&(x.noSugg||[]).indexOf(a.m.top.game.id)<0?a.m.top.game:null;
    return '<div class="ix-item'+(inboxOpen===x.id?" on":"")+'"><button type="button" class="ix-row'+(x.unread?" unread":"")+'" data-iid="'+escH(x.id)+'">'+
      '<span class="ix-l1"><b>'+escH(x.fromName||x.fromEmail)+'</b><span>'+escH(when(x.date))+'</span></span>'+
      '<span class="ix-subj">'+escH(x.subject||"(no subject)")+(x.count>1?' <span class="ix-n">'+x.count+'</span>':'')+'</span>'+
      (g?chipHtml(g.team?g:null,x.gameLabel)||'<span class="ix-game">'+escH(x.gameLabel||"Linked game")+'</span>':maybe?'<span class="ix-game maybe">Maybe: '+escH(gLabel(maybe))+'</span>':'')+
      (who||waiting(x)?'<span class="ix-who">'+escH(who)+(waiting(x)?(who?" · ":"")+"Waiting until "+escH(H().fmtDate(x.waitUntil)):"")+'</span>':'')+
      (inboxTab==="filtered"?'<span class="ix-who">'+escH(a.c.why)+'</span>':'')+'</button>'+
      (inboxTab==="filtered"?'<button type="button" class="ix-done" data-ikeep="'+escH(x.id)+'">Keep</button>':x.doneAt?'<button type="button" class="ix-done" data-idis="'+escH(x.id)+'" data-undo="1">Undo</button>':'<button type="button" class="ix-done" data-idis="'+escH(x.id)+'" aria-label="Mark done">✓ Done</button>')+'</div>';
  }
  function readHtml(x,me){
    var a=analyze(x), g=gameOf(x), h=H();
    var gm=g&&g.team?'<div class="ix-gbox">'+chipHtml(g)+'<div class="ix-gacts"><button type="button" class="ix-link" data-ia="opengame">Open game</button><button type="button" class="ix-link" data-ia="pick">Change</button>'+(x.autoLink?'<button type="button" class="ix-link" data-ia="unlink">Not this game</button>':'')+'</div>'+
      (x.autoLink?'<div class="ix-why">Linked automatically: '+escH(x.autoWhy||"")+'</div>':'')+'</div>':
      g?'<div class="ix-gbox"><span class="ix-game">'+escH(x.gameLabel||"Linked game")+'</span><div class="ix-gacts"><button type="button" class="ix-link" data-ia="pick">Change</button></div></div>':
      '<div class="ix-gbox none">'+(a.m.top&&a.m.top.score>=3?'Maybe '+chipHtml(a.m.top.game)+' <button type="button" class="btn" data-slink="'+escH(a.m.top.game.id)+'" data-sx="'+escH(x.id)+'">Link it</button>':(a.m.notOn?'<span class="sh-muted">Looks like the '+escH(a.m.notOn.what)+' on '+escH(H().fmtDate(a.m.notOn.date))+', which isn\'t on the schedule yet.</span>':'<span class="sh-muted">No game linked.</span>'))+' <button type="button" class="ix-link" data-ia="pick">Pick a game</button></div>';
    var pick=view_pick===x.id?'<div class="ix-form"><select data-if="game">'+gameOptions(x.gameId)+'</select></div>':'';
    var more=view_more===x.id?'<div class="ix-form"><label>Come back to it on <input type="date" data-if="wait" value="'+escH(x.waitUntil||"")+'"></label><button type="button" class="btn" data-ia="wait">Set</button>'+(x.waitUntil?'<button type="button" class="btn" data-ia="nowait">Clear</button>':'')+
      '<label style="flex:1 1 100%">Note for each other <input type="text" data-if="note" maxlength="300" value="'+escH(x.note||"")+'" placeholder="e.g. Called them, waiting on bus time"></label><button type="button" class="btn" data-ia="note">Save note</button></div>':'';
    return '<div class="ix-read"><button type="button" class="ix-back" data-iback="1">‹ Inbox</button><h3 class="ix-rsubj">'+escH(x.subject||"(no subject)")+'</h3>'+gm+pick+
      (x.note?'<p class="ix-note"><b>'+escH(nm(x.noteBy||""))+':</b> '+escH(x.note)+'</p>':'')+threadHtml(x)+more+
      '<div class="ix-bar">'+(x.claimedBy===me?'<button type="button" class="btn" data-ia="release">Release</button>':'<button type="button" class="btn primary" data-ia="claim">'+(x.claimedBy?"Take over from "+escH(nm(x.claimedBy)):"Claim")+'</button>')+
      (x.doneAt?'<button type="button" class="btn" data-ia="undone">Undo done</button>':'<button type="button" class="btn" data-ia="done">✓ Done</button>')+
      '<button type="button" class="btn" data-ia="more">Wait or note</button><a class="btn" href="'+gmailLink(x.id)+'" target="_blank" rel="noopener">Gmail</a></div></div>';
  }
  var view_pick=null, view_more=null;
  document.addEventListener("click",function(e){
    var l=e.target.closest("[data-slink]"); if(l){ e.stopPropagation(); var x0=(inbox||[]).find(function(y){ return y.id===l.dataset.sx; }), g0=allGames().find(function(y){ return y.id===l.dataset.slink; }); if(x0&&g0)linkTo(x0,g0); return; }
    var t=e.target.closest("[data-itab]"); if(t){ inboxTab=t.dataset.itab; inboxOpen=null; drawInbox(); return; }
    var kp=e.target.closest("[data-ikeep]"); if(kp){ upd(kp.dataset.ikeep,{keep:true}); MEMO={}; return; }
    var di=e.target.closest("[data-idis]"); if(di){ e.stopPropagation(); var FV0=firebase.firestore.FieldValue;
      upd(di.dataset.idis,di.dataset.undo?{doneBy:FV0.delete(),doneAt:FV0.delete()}:{doneBy:meEmail(),doneAt:Date.now()}); if(inboxOpen===di.dataset.idis)inboxOpen=null; return; }
    var bk=e.target.closest("[data-ibulk]"); if(bk){ var rs=(inbox||[]).filter(function(x){ return inTab(x,inboxTab); });
      if(!rs.length||!confirm("Mark all "+rs.length+" emails in this list done? They stay in Gmail, and you can undo any from Done."))return;
      var b=S().fdb.batch(), me0=meEmail(), now0=Date.now(); rs.slice(0,450).forEach(function(x){ b.update(S().fdb.collection("inboxMail").doc(x.id),{doneBy:me0,doneAt:now0}); });
      b.commit().catch(function(err){ alert("Couldn't mark those done ("+(err&&err.message||err)+")."); }); inboxOpen=null; return; }
    var back=e.target.closest("[data-iback]"); if(back){ inboxOpen=null; drawInbox(); return; }
    var r=e.target.closest(".ix-row[data-iid]"); if(r){ var id=r.dataset.iid; inboxOpen=id; view_pick=view_more=null;
      var x=(inbox||[]).find(function(y){ return y.id===id; }), me=meEmail();
      if(x&&me&&(x.openedBy||[]).indexOf(me)<0&&window.firebase)upd(id,{openedBy:firebase.firestore.FieldValue.arrayUnion(me)});
      drawInbox(); var rc=document.querySelector(".ix-readcol"); if(rc&&rc.scrollIntoView&&window.innerWidth<960)window.scrollTo(0,0); return; }
    var io=e.target.closest("[data-iopen]"); if(io){ closeDrawer(); inboxOpen=io.dataset.iopen; inboxTab="needs"; setPanel("inbox"); return; }
    var a=e.target.closest("[data-ia]"); if(!a||!inboxOpen)return;
    var id2=inboxOpen, me2=meEmail(), box=a.closest(".ix-read"), FV=window.firebase&&firebase.firestore.FieldValue, now=Date.now();
    var v=function(k){ var f=box&&box.querySelector('[data-if="'+k+'"]'); return f?f.value:""; };
    var x2=(inbox||[]).find(function(y){ return y.id===id2; });
    ({ claim:function(){ upd(id2,{claimedBy:me2,claimedAt:now}); },
       release:function(){ upd(id2,{claimedBy:FV.delete(),claimedAt:FV.delete()}); },
       done:function(){ upd(id2,{doneBy:me2,doneAt:now}); inboxOpen=null; },
       undone:function(){ upd(id2,{doneBy:FV.delete(),doneAt:FV.delete()}); },
       wait:function(){ var d=v("wait"); if(!d){ alert("Pick the date to come back to it."); return; } upd(id2,{waitUntil:d}); },
       nowait:function(){ upd(id2,{waitUntil:FV.delete()}); },
       note:function(){ var n=v("note").trim(); upd(id2,n?{note:n,noteBy:me2}:{note:FV.delete(),noteBy:FV.delete()}); },
       more:function(){ view_more=view_more===id2?null:id2; drawInbox(); },
       pick:function(){ view_pick=view_pick===id2?null:id2; drawInbox(); },
       unlink:function(){ upd(id2,{gameId:FV.delete(),gameLabel:FV.delete(),autoLink:FV.delete(),autoWhy:FV.delete(),noAuto:true}); },
       opengame:function(){ var g=x2&&findGame(x2.gameId); if(g)openDrawer(g); }
    }[a.dataset.ia]||function(){})();
  });
  document.addEventListener("change",function(e){
    var s=e.target.closest('[data-if="game"]'); if(!s||!inboxOpen)return;
    var g=findGame(s.value)||allGames().find(function(y){ return y.id===s.value; }), FV=firebase.firestore.FieldValue, x=(inbox||[]).find(function(y){ return y.id===inboxOpen; });
    view_pick=null;
    if(s.value&&g&&x){ upd(x.id,{autoLink:FV.delete(),autoWhy:FV.delete(),noAuto:true}); linkTo(x,g); } else upd(inboxOpen,{gameId:FV.delete(),gameLabel:FV.delete(),autoLink:FV.delete(),autoWhy:FV.delete(),noAuto:true});
  });
  // ---------- hook in ----------
  function start(){
    build();
    window.__shAfter=function(){ try{ sync(); }catch(e){ console.error(e); } };
    sync();
    // roles load a moment after sign-in; catch tool buttons that appear later
    var mo=new MutationObserver(function(){ clearTimeout(mo.t); mo.t=setTimeout(sync,120); });
    var tb=document.querySelector(".tools"); if(tb)mo.observe(tb,{subtree:true,attributes:true,attributeFilter:["hidden"]});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start); else start();
})();

/* Every sheet gets Close at the top left, like the game page (Eden plan 1.5, Dec 31). It presses the sheet's own
   Close button, so each tool closes exactly as before; that bottom button is then hidden so there's one Close. */
(function(){
  var queued=false;
  function fix(){ queued=false;
    document.querySelectorAll(".sheet:not([hidden])").forEach(function(sh){
      var own=[].filter.call(sh.querySelectorAll("button"),function(b){ return !b.closest(".sh-sbar")&&b.textContent.trim()==="Close"&&!b.closest("[hidden]"); }).pop();
      var bar=sh.querySelector(":scope > .sh-sbar");
      if(!own){ if(bar)bar.remove(); return; }
      if(!bar){ bar=document.createElement("div"); bar.className="sh-sbar"; bar.innerHTML='<button type="button">Close</button>'; sh.insertBefore(bar,sh.firstChild); }
      bar.firstChild.onclick=function(){ own.click(); };
      own.classList.add("sh-moved");
    }); }
  new MutationObserver(function(){ if(!queued){ queued=true; requestAnimationFrame(fix); } }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["hidden"]});
})();
