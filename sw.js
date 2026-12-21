/* Monkey Family : fonctionnement hors ligne de l'appli (les images sont mises en cache par la page elle-même) */
// Isoler le cache du site de test : GitHub Pages partage la même origine avec la production.
const IS_TEST=new URL(self.registration.scope).pathname.includes("/monkey-family-test/");
const CACHE_PREFIX=IS_TEST?"monkey-family-test-shell-":"mf-";
const VERSION=CACHE_PREFIX+"binder-v22";
// Les fichiers Blender des boosters sont inchangés : conserve leur cache statique.
const STATIC_CACHE=CACHE_PREFIX+"pop-cinema-v4-11-static";
const SHELL=["./","index.html","binder-test-v13/index.html","config.js","cloud.js","admin.js","pop.js","pop-cinema.js","pop-booster-v5.js","pop-booster-v6.js","casino.js","mystere.js","slot.js","race.js","scratch.js","cocotier.js","wheel.js","blackjack.js","bonneteau.js","poker.js","plinko.js","flying.js","champ.js","tour.js","rush.js","jump.js","ninja.js","duel.js","degaine.js","stop.js","coffre.js","dozer.js","lib/gsap.min.js","lib/three.min.js","lib/three-r160.module.min.js","lib/supabase.js","manifest.webmanifest","icons/icon-192.png","icons/icon-512.png","icons/badge-96.png"];
// Ressources statiques versionnées : cache prioritaire, renouvelé à chaque version du SW.
// Les documents, scripts et requêtes Supabase ne suivent pas cette stratégie.
const SCOPE=new URL(self.registration.scope);
const shellPath=new Set(SHELL.map(p=>new URL(p,SCOPE).pathname));
function staticAsset(u){
  if(u.search)return false; // les URL versionnées ou particulières gardent leur sémantique réseau
  const p=u.pathname.slice(SCOPE.pathname.length);
  return /^binder-test-v13\/model-[0-6]\.txt$/.test(p)
    || /^packs\/pop-v6\/(meta|geometry-[0-4]|texture-[0-4])\.js$/.test(p)
    || /^packs\/pop-cinema-v1\/v5-(model\.json|mesh\.bin\.gz|geometry-[0-2]\.js|textures-[0-1]\.js)$/.test(p)
    || /^(packs|icons)\//.test(p)&&/\.(webp|png|jpe?g|gif|svg|ico)$/i.test(p)
    || /^lib\//.test(p)&&/\.(js|wasm)$/i.test(p);
}
self.addEventListener("install",e=>{
  e.waitUntil(caches.open(VERSION).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:"reload"})))).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith(CACHE_PREFIX)&&k!==VERSION&&k!==STATIC_CACHE&&k!=="mf-media-v1").map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
async function store(cache,request,response){
  if(response.status===200&&response.type!=="opaque"&&!/no-store/i.test(response.headers.get("Cache-Control")||"")&&!response.headers.has("Content-Range")&&!response.redirected){
    try{await cache.put(request,response.clone());}catch(e){}
  }
  return response;
}
async function fromStatic(request){
  let cache;
  try{
    cache=await caches.open(STATIC_CACHE);
    const hit=await cache.match(request);if(hit)return hit;
    const shell=await caches.open(VERSION);
    const preloaded=await shell.match(request);if(preloaded)return preloaded;
  }catch(e){}
  const response=await fetch(request);
  return cache?store(cache,request,response):response;
}
async function networkFirst(request,navigation){
  // Ne jamais mettre une URL de connexion personnelle (?k=...) dans Cache Storage.
  const u=new URL(request.url);
  const privateURL=u.searchParams.has("k");
  let cache;
  try{cache=await caches.open(VERSION);}catch(e){}
  try{
    const response=await fetch(request,{cache:"no-cache"});
    if(cache&&!privateURL&&!u.search&&(navigation||shellPath.has(u.pathname)))return store(cache,request,response);
    return response;
  }catch(err){
    if(cache&&!privateURL){
      const hit=await cache.match(request);if(hit)return hit;
      if(navigation){const path=u.pathname===new URL("binder-test-v13/index.html",SCOPE).pathname?"binder-test-v13/index.html":"index.html";const page=await cache.match(new URL(path,SCOPE).href);if(page)return page;if(path!=="index.html")throw err;}
    }
    throw err;
  }
}
self.addEventListener("fetch",e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=="GET"||u.origin!==SCOPE.origin||!u.pathname.startsWith(SCOPE.pathname))return;
  // Les réponses partielles audio/vidéo restent gérées par le navigateur (pas de cache 206).
  if(r.headers.has("Range")||r.destination==="audio"||r.destination==="video")return;
  // Aucun accès au cache privé des médias via le Service Worker.
  if(u.pathname.includes("/media/"))return;
  if(staticAsset(u)){e.respondWith(fromStatic(r));return;}
  if(r.mode==="navigate"||shellPath.has(u.pathname)){e.respondWith(networkFirst(r,r.mode==="navigate"));return;}
});

/* notifications envoyées par le serveur (booster prêt, événement) */
self.addEventListener("push",e=>{
  let d={};try{d=e.data?e.data.json():{};}catch(x){d={body:e.data&&e.data.text()};}
  e.waitUntil(self.registration.showNotification(d.title||"Monkey Family",{body:d.body||"",tag:d.tag||"mf",renotify:true,icon:"icons/icon-192.png",badge:"icons/badge-96.png",data:{url:"./",game:String(d.tag||"").startsWith("race")?"race":String(d.tag||"").startsWith("duel")?"duel":String(d.tag||"").startsWith("deg-")?"degaine":String(d.tag||"").startsWith("stop-")?"stop":""}}));
});
self.addEventListener("notificationclick",e=>{
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(ws=>{
    const w=ws.find(x=>x.url.startsWith(self.registration.scope)),g=e.notification.data&&e.notification.data.game;
    // notification de la Monkey Run : on ouvre directement la course (casino.js), sans passer par la salle de jeux
    if(w){if(g)w.postMessage({mf:"open",game:g});return w.focus();}
    return self.clients.openWindow(g?"./#"+g:"./");}));
});
