// Rete prima, copia salvata se manca il segnale. Le previsioni le salva app.js.
const C='deepfishing-v13';
const F=['./','index.html','style.css','foto/laspezia.jpg','areas.js','font/permanent-marker.woff2','font/patrick-hand.woff2','logic.js','config.js','group.js','app.js','avvisi.json','manifest.webmanifest','icon-180.png','icon-192.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('deepfishing-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  // no-cache: chiede sempre al sito se c'è una versione nuova, altrimenti per 10 minuti si mescolano file vecchi e nuovi
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok){const x=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(e.request,x)))}return r})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||Response.error())));
});
