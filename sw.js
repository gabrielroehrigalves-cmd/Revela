// App: rede primeiro, para atualizar sozinho. CDN (detector, fonte): cache primeiro, para abrir rápido e sem internet.
const C='revela-3';
const APP=['./','index.html','dados.js','motor.js','app.js','ui.js','manifest.webmanifest','icon-180.png','icon-512.png'];
const FONTES='https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Caveat:wght@700&family=Pacifico&family=Playfair+Display:wght@700&family=Special+Elite&display=swap';
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(async c=>{
 await c.addAll(APP.map(u=>new Request(u,{cache:'reload'})));
 // fontes: se falharem, a instalação continua
 try{const r=await fetch(FONTES);if(r.ok){await c.put(FONTES,r.clone());await Promise.allSettled([...(await r.text()).matchAll(/url\((https:[^)]+)\)/g)].map(m=>c.add(m[1])))}}catch{}
}).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
const guarda=(req,r)=>{if(r.ok){const x=r.clone();caches.open(C).then(c=>c.put(req,x)).catch(()=>{})}return r};
self.addEventListener('fetch',e=>{
 const q=e.request;if(q.method!=='GET'||!q.url.startsWith('http'))return;
 const rede=o=>fetch(q,o).then(r=>guarda(q,r));
 e.respondWith(new URL(q.url).origin===location.origin?rede({cache:'reload'}).catch(()=>caches.match(q,{ignoreSearch:true})):caches.match(q,{ignoreVary:true}).then(r=>r||rede()));
});
