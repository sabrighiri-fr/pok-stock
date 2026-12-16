const CACHE = "pokestock-shell-v10";
const ASSETS = ["./","./index.html","./manifest.webmanifest","./icon.svg","./icon-192.png","./icon-512.png","./apple-touch-icon.png","./monitor.js?v=10","./retailers.js?v=10","./local-stores.js?v=8","./local-map.js?v=8"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("pokestock-shell-")&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request, url = new URL(request.url);
  // Never cache stock or push API: offline must not display an old stock as confirmed.
  if(request.method!=="GET"||url.origin!==self.location.origin||url.pathname.startsWith("/api/")||url.pathname.startsWith("/.netlify/"))return;
  if(request.mode==="navigate"){
    event.respondWith(fetch(request).catch(()=>caches.match("./index.html")));return;
  }
  const allowed=ASSETS.some(asset=>new URL(asset,self.location).pathname===url.pathname);
  if(!allowed)return;
  event.respondWith(caches.match(request).then(cached=>cached||fetch(request)));
});
function alertTarget(value){
  try {const u=new URL(value||"./?page=alerts",self.location);const id=u.searchParams.get("stock");if(u.origin===self.location.origin&&u.searchParams.get("page")==="alerts"&&id&&/^[a-zA-Z0-9_-]{1,60}$/.test(id))return "./?page=alerts&stock="+encodeURIComponent(id);}catch{}
  return "./?page=alerts";
}
self.addEventListener("push",event=>{
  let data={};try{data=event.data?.json()||{};}catch{}
  event.waitUntil(self.registration.showNotification(data.title||"PokéStock",{
    body:data.body||"Ouvre PokéStock pour consulter les alertes.",
    icon:"./icon-192.png",badge:"./icon-192.png",tag:data.tag||"pokestock-alert",
    data:{url:alertTarget(data.url)}
  }));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const target=new URL(alertTarget(event.notification.data?.url),self.location).href;
    for(const client of await self.clients.matchAll({type:"window",includeUncontrolled:true})){
      if(new URL(client.url).origin===self.location.origin){await client.navigate(target);return client.focus();}
    }
    return self.clients.openWindow(target);
  })());
});
