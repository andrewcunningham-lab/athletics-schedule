/* Concessions register offline cache (Andrew, Dec 30): the stand laptop can reload the register with the gym internet down.
   Network first (so updates arrive), cache as the fallback. Only covers the register page and what it loads. */
const CACHE="cx-register-v1";
const FILES=["register.html","icons/favicon-32.png","icons/apple-touch-icon.png",
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js","https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js","https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"];
self.addEventListener("install",e=>{ e.waitUntil(caches.open(CACHE).then(c=>Promise.all(FILES.map(f=>c.add(new Request(f,{mode:f.startsWith("http")?"no-cors":"same-origin"})).catch(()=>{})))).then(()=>self.skipWaiting())); });
self.addEventListener("activate",e=>{ e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("cx-register-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=="GET")return;
  const mine=FILES.some(f=>f.startsWith("http")?e.request.url===f:u.origin===location.origin&&u.pathname.endsWith("/"+f));
  if(!mine)return; // Firestore and sign-in traffic is left alone (Firestore keeps its own offline copy)
  e.respondWith(fetch(e.request).then(r=>{ const c=r.clone(); caches.open(CACHE).then(x=>x.put(e.request,c)); return r; }).catch(()=>caches.match(e.request,{ignoreSearch:true})));
});
