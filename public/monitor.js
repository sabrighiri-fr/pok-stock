(() => {
  "use strict";
  const $ = sel => document.querySelector(sel);
  const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const norm = s=>String(s??"").normalize("NFKC").toLowerCase().trim();
  const inLocalZone = r => r.scope==="store"&&(norm(r.city)===norm(city())||(norm(city())==="morteau"&&typeof r.distanceFromMorteauKm==="number"&&r.distanceFromMorteauKm<=40));
  const city = ()=>$('#citySelect')?.value || "Morteau";
  const safeURL = value => { try { const u=new URL(value);return u.protocol==="https:"?u.href:null; } catch{return null;} };
  const time = iso => {const t=new Date(iso);return Number.isFinite(t.getTime())?t.toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"short"}):"non vérifiée";};
  const text = (id,value)=>{const el=$(id);if(el)el.textContent=value;};
  let snapshot = {enabled:false,rows:[],status:"unavailable"};
  let pushConfig;
  let busy = false;
  const tokenKey="pokestock_push_device_token";
  const prefs=()=>({city:city(),categories:[]});
  function message() {
    if(snapshot.status==="disabled") return "La surveillance serveur n'est pas activée.";
    if(snapshot.status==="no_sources"||snapshot.status==="invalid_configuration")return "Aucune source marchande vérifiée n’est raccordée.";
    if(snapshot.status==="pending")return "En attente de la première collecte.";
    if(snapshot.status==="unverified")return "Les sources configurées ne répondent pas avec un stock vérifiable.";
    if(snapshot.status==="unavailable")return "Serveur indisponible : aucune disponibilité ne peut être confirmée.";
    return "Aucun stock local confirmé pour cette sélection. Les données non vérifiables restent inconnues.";
  }
  function card(row){
    const labels={in_stock:["En stock","green"],out_of_stock:["Rupture","red"],unknown:["Non vérifié","gray"]};
    const [label,color]=labels[row.status]||labels.unknown;
    const url=safeURL(row.url);
    const price=Number.isSafeInteger(row.totalCents)?new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"}).format(row.totalCents/100):null;
    const seller=row.seller?'<p>Vendu par <strong>'+esc(row.seller)+'</strong>'+(row.thirdParty?' · vendeur tiers, prix total identique au vendeur officiel':' · vendeur officiel')+'</p>':'';
    const itemPrice=Number.isSafeInteger(row.itemPriceCents)?new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"}).format(row.itemPriceCents/100):null;
    const priceLine=price?'<p>Prix total vérifié : '+esc(price)+'</p>':itemPrice?'<p>Prix article : '+esc(itemPrice)+' (livraison non comprise)</p>':'';
    return '<div class="card"><div class="card-title"><strong>'+esc(row.product)+'</strong><span class="tag '+color+'">'+label+'</span></div><p class="stock-place">'+esc(row.retailer)+' · '+esc(row.scope==="store"?row.store+" — "+row.city+(norm(city())==="morteau"&&typeof row.distanceFromMorteauKm==="number"?" · "+row.distanceFromMorteauKm+" km":""):"Vente en ligne, pas un stock magasin")+'</p>'+seller+priceLine+'<p class="live-timestamp">'+(row.status==='unknown'?'Dernière tentative : ':'Vérifié : ')+esc(time(row.checkedAt))+'</p>'+(row.error?'<p>'+esc(row.error)+'</p>':'')+(url?'<p><a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Voir la source officielle ↗</a></p>':'')+'</div>';
  }
  function render(){
    const rows=Array.isArray(snapshot.rows)?snapshot.rows:[];
    const local=rows.filter(inLocalZone);
    const online=rows.filter(r=>r.scope==="online");
    const confirmed=local.filter(r=>r.status==="in_stock");
    const last=snapshot.checkedAt?'<p>Dernière collecte : '+esc(time(snapshot.checkedAt))+'</p>':'';
    text("#statSources",String(snapshot.sourcesConfigured??0));
    text("#statConfirmed",snapshot.checkedAt&&snapshot.enabled?String(confirmed.length+online.filter(r=>r.status==="in_stock").length):"—");
    text("#scanStatus",snapshot.enabled?(snapshot.status==="unverified"?"Sources à vérifier":"Planifié toutes les 5 min"):"Serveur à activer");
    text("#techStatus",snapshot.enabled?"Surveillance serveur":"Non activée");
    text("#techDetails",message()+(snapshot.checkedAt?" Dernière collecte : "+time(snapshot.checkedAt):""));
    const home=$("#monitorHome");home.className="live-list"+(local.length?"":" callout");
    home.innerHTML=local.length?local.map(card).join(""):'<h3>Stock local</h3><p>'+esc(message())+'</p>'+last;
    const onlineCards=online.length?online.map(card).join(""):'<div class="callout"><p>Pas de disponibilité en ligne vérifiée.</p></div>';
    $("#monitorOnline").innerHTML=onlineCards;
    const manual=norm(city())==="morteau"?'<div class="card"><div class="card-title"><strong>Vérifier en magasin</strong><span class="tag gray">Manuel</span></div><p>Pas de flux de stock physique connecté. Demande le stock au point de vente avant de te déplacer.</p><p><a href="https://www.morteau-cadeaux.fr/magasin/ca-joue" target="_blank" rel="noopener noreferrer">Ça joue ! — Morteau ↗</a></p><p><a href="https://www.joueclub.fr/magasin/joueclub-pontarlier-salins.html" target="_blank" rel="noopener noreferrer">JouéClub — Pontarlier Salins ↗</a></p><p><a href="https://www.auxtroiskoalas.fr/shop" target="_blank" rel="noopener noreferrer">Aux Trois Koalas — retrait sur rendez-vous à Maîche ↗</a></p></div>':'';
    const stores=$("#monitorStores");stores.className="live-list";
    stores.innerHTML='<div class="section-head"><h2>Stocks à '+esc(city())+(norm(city())==="morteau"?" et sur 40 km":"")+'</h2></div>'+
      (local.length?local.map(card).join(""):'<div class="callout"><p>'+esc(message())+'</p></div>')+
      '<div class="section-head" style="margin-top:16px"><h2>Stocks en ligne</h2></div>'+
      onlineCards+manual;
    const inStock=rows.filter(r=>r.status==="in_stock"&&(r.scope==="online"||inLocalZone(r)));
    const alert=$("#monitorAlerts");alert.className="live-list"+(inStock.length?"":" callout");
    alert.innerHTML=inStock.length?'<p class="sub">Disponibilités confirmées actuellement</p>'+inStock.map(card).join(""):'<h3>Aucune disponibilité confirmée</h3><p>'+esc(message())+'</p>';
  }
  async function getStock(){
    try {
      const response=await fetch("/api/stock",{cache:"no-store",headers:{"Accept":"application/json"}});
      if(!response.ok)throw Error();
      const data=await response.json();
      if(!Array.isArray(data.rows))throw Error();
      snapshot=data;
    } catch {snapshot={enabled:false,rows:[],status:"unavailable"};}
    render();
    window.dispatchEvent(new CustomEvent('pokestock-stock-snapshot',{detail:snapshot}));
  }
  function status(s){text("#pushStatus",s);}
  function controls(active){
    $("#pushEnable").hidden=active;
    $("#pushEnable").disabled=busy||!pushConfig?.ready;
    $("#pushDisable").hidden=!active;
    $("#pushDisable").disabled=busy;
  }
  async function pushStatus(){
    if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window)){
      status("Non disponible dans ce navigateur. Sur iPhone, ouvre l’application depuis l’écran d’accueil.");return;
    }
    try {
      const res=await fetch("/api/push",{cache:"no-store"});pushConfig=await res.json();
      if(!res.ok||!pushConfig.ready){status("Serveur de notifications non configuré.");controls(false);return;}
      const reg=await navigator.serviceWorker.ready;
      const sub=await reg.pushManager.getSubscription();
      const paired=Boolean(sub&&localStorage.getItem(tokenKey));
      status(paired?"Appareil associé — alertes de "+city()+" et en ligne.":"Prêt à associer cet appareil.");
      controls(paired);
    } catch {status("Serveur de notifications inaccessible.");controls(false);}
  }
  function decodeKey(value){
    const base64=(value+"=".repeat((4-value.length%4)%4)).replace(/-/g,"+").replace(/_/g,"/");
    return Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
  }
  $("#pushEnable").addEventListener("click",async()=>{
    if(busy||!pushConfig?.ready)return;busy=true;controls(false);
    let newSub=null;
    try {
      const code=prompt("Code personnel d’association PokéStock");
      if(!code){status("Association annulée.");return;}
      const permission=await Notification.requestPermission();
      if(permission!=="granted"){status("Notifications non autorisées sur cet appareil.");return;}
      const reg=await navigator.serviceWorker.ready;
      if(!pushConfig.publicKey){
        const setupResponse=await fetch("/api/push",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"setup",pairingCode:code})});
        const setupResult=await setupResponse.json();
        if(!setupResponse.ok||!setupResult.publicKey)throw Error(setupResult.error||"Configuration des notifications impossible");
        pushConfig={...pushConfig,...setupResult};
      }
      let subscription=await reg.pushManager.getSubscription();
      if(!subscription){subscription=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeKey(pushConfig.publicKey)});newSub=subscription;}
      const response=await fetch("/api/push",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({pairingCode:code,subscription:subscription.toJSON(),prefs:prefs()})});
      const result=await response.json();
      if(!response.ok||!result.deviceToken)throw Error(result.error||"Association impossible");
      localStorage.setItem(tokenKey,result.deviceToken);
      status("Appareil associé : une notification de test a été envoyée.");
      newSub=null;
    } catch(err){if(newSub) await newSub.unsubscribe().catch(()=>{});status(err.message||"Impossible d’activer les notifications.");}
    finally{busy=false;controls(Boolean(localStorage.getItem(tokenKey)));}
  });
  $("#pushDisable").addEventListener("click",async()=>{
    if(busy)return;busy=true;controls(true);
    try {
      const reg=await navigator.serviceWorker.ready;
      const sub=await reg.pushManager.getSubscription();
      const deviceToken=localStorage.getItem(tokenKey);
      let removed=false;
      try{const response=await fetch("/api/push",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({deviceToken})});removed=response.ok;}catch{}
      if(sub)await sub.unsubscribe();
      localStorage.removeItem(tokenKey);
      status(removed?"Notifications désactivées.":"Notifications coupées sur ce téléphone ; synchronisation serveur en attente.");
    } catch {status("Impossible de désactiver : réessaie.");}
    finally {busy=false;controls(Boolean(localStorage.getItem(tokenKey)));}
  });
  async function syncPrefs(){
    render();
    const deviceToken=localStorage.getItem(tokenKey);if(!deviceToken)return;
    try{const response=await fetch("/api/push",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({deviceToken,prefs:prefs()})});if(!response.ok)throw Error();status("Alertes : "+city()+" et en ligne.");}
    catch{status("Choix de ville non synchronisé : réessaie.");}
  }
  window.addEventListener("pokestock-preferences",syncPrefs);
  const refresh=()=>{if(document.visibilityState==="visible")getStock();};
  document.addEventListener("visibilitychange",refresh);
  window.addEventListener("online",refresh);
  getStock();pushStatus();
  setInterval(refresh,300000);
})();
