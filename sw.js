// AS Coaching portal: network first for the page, cache as fallback (offline)
const CACHE='as-coaching-v25';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['./','index.html','jour.js','groupes.js','parrain.js','bord.js','confidentialite.html','manifest.webmanifest','icones/coaching-192.png'])).catch(()=>{}))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('as-coaching-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!u.pathname.startsWith(new URL('./',self.registration.scope).pathname)||/\/as-(run|lift|multi|bike|swim|fit|hybrid|mobility|cross|fuel|mind)\//.test(u.pathname))return;
 e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request)))});
