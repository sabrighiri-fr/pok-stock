const CACHE = "pokestock-shell-v6";
const ASSETS = ["./","./index.html","./manifest.webmanifest","./icon.svg","./icon-192.png","./icon-512.png","./apple-touch-icon.png","./monitor.js","./retailers.js"];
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
self.addEventListener("push",event=>{
  let data={};try{data=event.data?.json()||{};}catch{}
  event.waitUntil(self.registration.showNotification(data.title||"PokéStock",{
    body:data.body||"Ouvre PokéStock pour consulter les alertes.",
    icon:"./icon-192.png",badge:"./icon-192.png",tag:data.tag||"pokestock-alert",
    data:{url:"./?page=alerts"}
  }));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const target=new URL("./?page=alerts",self.location).href;
    for(const client of await self.clients.matchAll({type:"window",includeUncontrolled:true})){
      if(new URL(client.url).origin===self.location.origin){await client.navigate(target);return client.focus();}
    }
    return self.clients.openWindow(target);
  })());
});
