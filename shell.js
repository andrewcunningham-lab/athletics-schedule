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

  // ---------- tools: grouped, each one clicks the button it always had ----------
  var GROUPS=[
    ["Game Ops",["refBtn","txBtn","cfBtn","psBtn","wrBtn","waBtn","weBtn","bdBtn","admBoardsBtn"]],
    ["Money & Records",["spBtn","admSpendBtn","chBtn","exportBtn","backupBtn"]],
    ["Coach & Safety",["fmBtn","fmCoachBtn","attUpBtn","attBtn","eqBtn","eqCoachBtn","coachBtn"]],
    ["Season setup",["fileBtn","mirrorBtn","renameBtn","dupBtn","importBtn"]]
  ];
  function label(b){ var t=b.childNodes[0]&&b.childNodes[0].nodeType===3?b.childNodes[0].textContent:b.textContent; return String(t).replace(/\s+/g," ").trim(); }
  function sub(b){ var s=b.querySelector("small"); return s?s.textContent:""; }
  function visibleTools(){
    return GROUPS.map(function(g){ return [g[0],g[1].map($).filter(function(b){ return b&&!b.hidden; })]; }).filter(function(g){ return g[1].length; });
  }
  function drawTools(){
    var gs=visibleTools();
    $("shTools").innerHTML='<h2 class="sh-h">Tools</h2>'+(gs.length?gs.map(function(g){
      return '<div class="tl-group"><h3>'+escH(g[0])+'</h3><div class="tl-grid">'+g[1].map(function(b){
        return '<button class="tl-item" data-tool="'+b.id+'"><b>'+escH(label(b))+'</b>'+(sub(b)?'<small>'+escH(sub(b))+'</small>':'')+'</button>'; }).join("")+'</div></div>'; }).join("")
      :'<p class="sh-muted">No tools for this account.</p>');
    var rail=document.querySelector("#shNav .rail-tools");
    if(rail) rail.innerHTML=gs.map(function(g){ return '<h4>'+escH(g[0])+'</h4>'+g[1].map(function(b){ return '<button data-tool="'+b.id+'">'+escH(label(b))+'</button>'; }).join(""); }).join("");
  }
  document.addEventListener("click",function(e){
    var t=e.target.closest("[data-tool]"); if(!t)return;
    var b=$(t.dataset.tool); if(b){ e.preventDefault(); b.click(); }
  });

  // ---------- navigation ----------
  var NAV=[["today","☀","Today"],["schedule","▦","Schedule"],["inbox","✉","Inbox"],["tools","☰","Tools"]];
  function setPanel(p){
    if(p==="inbox"&&!isAD())p="today";
    document.body.dataset.sh=p;
    document.querySelectorAll("#shNav .nv").forEach(function(b){ b.setAttribute("aria-current",b.dataset.p===p?"page":"false"); });
    try{ localStorage.setItem(PANEL_KEY,p); }catch(_){}
    if(p==="today")drawToday();
    if(p==="tools")drawTools();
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
    nav.innerHTML=(logo?'<div class="rail-logo"><img alt="" src="'+logo.src+'">Blackhawks</div>':'')+
      NAV.map(function(n){ return '<button class="nv" data-p="'+n[0]+'"'+(n[0]==="inbox"?' id="shInboxNav"':'')+'><i aria-hidden="true">'+n[1]+'</i>'+n[2]+'</button>'; }).join("")+
      '<div class="rail-tools"></div>';
    document.body.appendChild(nav);
    nav.addEventListener("click",function(e){ var b=e.target.closest(".nv"); if(b)setPanel(b.dataset.p); });
    var panels='<section class="sh-panel" id="shToday"></section><section class="sh-panel" id="shTools"></section>'+
      '<section class="sh-panel" id="shInbox"><h2 class="sh-h">AD Inbox</h2><div class="sh-card"><h3>Coming in the next build</h3>'+
      '<p class="sh-muted">The shared ad@ inbox goes here: claim an email, mark it waiting with a come-back date, and link it to a game. Until then, use Gmail as usual.</p></div></section>';
    wrap.insertAdjacentHTML("afterbegin",panels);
    var mh=document.querySelector(".mhead");
    var cta=document.createElement("button"); cta.className="sh-cta"; cta.id="shCta"; cta.type="button";
    cta.innerHTML='<span><b>Sign Up to Work a Game</b><small>Gate, book, clock &amp; concessions • Approved worker email</small></span><span class="arr" aria-hidden="true">→</span>';
    cta.addEventListener("click",function(){ var w=$("wkBtn"); if(w)w.click(); });
    if(mh)mh.parentNode.insertBefore(cta,mh);
  }

  // ---------- role sync (runs after every render) ----------
  var lastRole="";
  function sync(){
    var staff=signedIn();
    document.body.classList.toggle("sh-staff",staff);
    document.body.classList.toggle("sh-public",!staff);
    var cta=$("shCta"); if(cta)cta.hidden=staff;
    var ib=$("shInboxNav"); if(ib)ib.hidden=!isAD();
    var ab=$("authBtn"); if(ab&&!staff&&ab.textContent==="Sign in")ab.textContent="Staff sign-in";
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
  // Outdoor WBGT estimate: 0.7 x natural wet bulb + 0.2 x globe + 0.1 x air. Globe temperature from sun, wind and
  // humidity (Dimiceli et al. 2011). Inputs: air F, humidity %, wind m/s at 10 m, sunlight W/m2 (total, direct, diffuse).
  function wbgtF(tF,rh,wind10,sw,dir,dif,date){
    var ta=fToC(tF), tw=wetBulb(ta,rh), TaK=ta+273.15, sigma=5.67e-8;
    var ws=Math.max(0.5,(wind10||0)*0.75), cz=cosZenith(date), tg=ta;
    if(sw>1&&cz>0.02){
      var czc=Math.max(cz,0.1), fdb=Math.min(1,Math.max(0,(dir||0)/sw)), fdif=Math.min(1,Math.max(0,(dif||0)/sw));
      var ea=(rh/100)*6.112*Math.exp(17.67*ta/(ta+243.5)), epsA=0.575*Math.pow(ea,1/7);
      var B=sw*(fdb/(4*sigma*czc)+1.2/sigma*fdif)+epsA*Math.pow(TaK,4), C=0.315*Math.pow(ws,0.58)/5.3865e-8;
      tg=(B+C*TaK+7680000)/(C+256000)-273.15;
      // natural wet bulb runs a little above the shaded one in sun
      tw=tw+Math.min(2,Math.max(0,(tg-ta)*0.1));
    }
    return cToF(0.7*tw+0.2*tg+0.1*ta);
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
    if(!wx)return '<div class="sh-card"><h3>Sandoval weather</h3><p class="sh-muted">Loading…</p></div>';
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
  var todayGames=null, tgBusy=false;
  function loadTodayGames(cb){
    if(tgBusy)return; tgBusy=true;
    try{
      var h=H(), t0=h.todayIso, d1=new Date(); d1.setDate(d1.getDate()+1); var t1=h.iso(d1);
      S().fdb.collection("games").where("date",">=",t0).where("date","<=",t1).get().then(function(s){
        todayGames=s.docs.map(function(d){ var x=d.data(); x.id=d.id; return x; }).sort(H().sortGames); tgBusy=false; cb(); })
        .catch(function(){ tgBusy=false; todayGames=todayGames||[]; cb(); });
    }catch(_){ tgBusy=false; todayGames=[]; cb(); }
  }
  function gameCard(g){
    var h=H(), st=S(), FAC=h.FAC, ha=g.ha==="A"?"A":"H", ev=h.isEvents(g.team);
    var bits=[];
    if(!ev)bits.push('<span class="pill sh'+ha+'">'+(ha==="H"?"H • Home":"A • Away")+'</span>');
    if(ha==="H"&&!ev)bits.push('<span class="pill ven">'+escH(g.facility?(FAC[g.facility]?FAC[g.facility].l:g.facility):"Venue not set")+'</span>');
    if(ha==="A"&&g.depart)bits.push('Bus departs '+escH(g.depart));
    if(g.tent)bits.push('May change');
    try{ if(st.canSeeRefs&&h.needsRefs(g)&&st.asg&&st.asg[g.id]!==undefined)bits.push(escH(h.refLabel(g))); }catch(_){}
    if(OUTDOOR[g.facility]&&wx&&wx.hourly&&!h.isAllDay(g.time)){ var i=hourAt(g.date,h.mins(g.time)); if(i>=0)bits.push('WBGT at start ≈ '+Math.round(wbgtAtIndex(i))+'°F (estimate)'); }
    return '<button class="tg" data-gid="'+escH(g.id)+'" style="--c:'+(ev?"var(--muted)":ha==="A"?"var(--awayc)":"var(--homec)")+'">'+
      '<div class="r1"><span>'+(g.cancelled?'CANCELLED • ':'')+escH(g.team)+' <span style="font-weight:400">'+escH(h.vs(g))+'</span></span><span>'+escH(g.time||"TBA")+'</span></div>'+
      '<div class="r2">'+bits.join(" ")+'</div></button>';
  }
  function drawToday(){
    var el=$("shToday"); if(!el)return;
    var h=H(), d=new Date(), title=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][d.getDay()]+", "+h.MN[d.getMonth()]+" "+d.getDate();
    var t0=h.todayIso, gt=(todayGames||[]).filter(function(g){ return g.date===t0; }), gm=(todayGames||[]).filter(function(g){ return g.date!==t0; });
    var list=todayGames==null?'<p class="sh-muted">Loading games…</p>':
      (gt.length?gt.map(gameCard).join(""):'<p class="sh-muted">No games today.</p>')+
      '<h3 style="margin:14px 0 8px">Tomorrow</h3>'+(gm.length?gm.map(gameCard).join(""):'<p class="sh-muted">No games tomorrow.</p>');
    el.innerHTML='<h2 class="sh-h">Today • '+escH(title)+'</h2>'+wxHtml()+'<div class="sh-card"><h3>Games today</h3>'+list+'</div>';
    if(todayGames==null)loadTodayGames(drawToday);
    if(!wx)loadWx(drawToday);
  }
  document.addEventListener("click",function(e){
    var b=e.target.closest(".tg[data-gid]"); if(!b)return;
    var g=(S().games||[]).find(function(x){ return x.id===b.dataset.gid; })||(todayGames||[]).find(function(x){ return x.id===b.dataset.gid; });
    if(g&&window.Sched)Sched.openSheet(g);
  });
  document.addEventListener("visibilitychange",function(){ if(!document.hidden&&document.body.dataset.sh==="today"){ todayGames=null; wxAt=0; drawToday(); } });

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
