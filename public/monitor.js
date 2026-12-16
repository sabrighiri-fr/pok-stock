(() => {
  "use strict";
  const $ = sel => document.querySelector(sel);
  const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const norm = s=>String(s??"").normalize("NFKC").toLowerCase().trim();
  const cityNorm = s=>norm(s).normalize("NFKD").replace(/\p{M}/gu,"").replace(/[^a-z0-9]+/g," ").trim();
  const inLocalZone = r => r.scope==="store"&&(cityNorm(r.city)===cityNorm(city())||(norm(city())==="morteau"&&typeof r.distanceFromMorteauKm==="number"&&r.distanceFromMorteauKm<=40));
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
  const localDirectory=globalThis.PokeStockLocal;
  const labels={in_stock:["En stock","green"],out_of_stock:["Rupture","red"],pre_order:["Précommande","blue"],unknown:["Non vérifié","gray"]};
  const badge=row=>{const [label,color]=row.status==='in_stock'&&row.limited?['Stock limité','green']:labels[row.status]||labels.unknown;return '<span class="tag '+color+'"><span class="dot"></span>'+label+'</span>';};
  const available=r=>r.status==='in_stock'||r.status==='pre_order';
  const money=n=>Number.isSafeInteger(n)?new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"}).format(n/100):null;
  const priceLine=r=>money(r.totalCents)?'Prix total vérifié : '+money(r.totalCents):money(r.itemPriceCents)?'Prix article : '+money(r.itemPriceCents)+' (livraison non comprise)':'Prix non vérifié';
  const place=r=>r.scope==='store'?r.store+' · '+r.city+(norm(city())==='morteau'&&typeof r.distanceFromMorteauKm==='number'?' · '+r.distanceFromMorteauKm+' km':''):r.retailer+' · En ligne';
  const seller=r=>r.seller?'Vendu par '+r.seller+(r.thirdParty?' · tiers au prix total identique':' · vendeur officiel'):'';
  function photo(r,cls){
    const image=safeURL(r.imageUrl);
    // Link directly to the merchant's supplied public product photo. No copied/rehosted image.
    return '<div class="'+cls+'">'+(image?'<img loading="lazy" referrerpolicy="no-referrer" src="'+esc(image)+'" alt="Photo officielle : '+esc(r.product)+'">':'<span class="photo-fallback">Photo non fournie</span>')+'</div>';
  }
  function fixImages(root){root.querySelectorAll('img').forEach(img=>{const fallback=()=>{const span=document.createElement('span');span.className='photo-fallback';span.textContent='Photo non disponible';img.replaceWith(span);};if(img.complete&&!img.naturalWidth)fallback();else img.addEventListener('error',fallback,{once:true});});}
  function card(row){
    return '<article class="card"><div class="stock-title">'+photo(row,'stock-thumb')+'<div><h3>'+esc(row.product)+'</h3>'+badge(row)+'</div></div><p class="stock-place">'+esc(place(row))+'</p><p>'+esc(priceLine(row))+'</p>'+(Number.isSafeInteger(row.quantity)?'<p><strong>'+row.quantity+' unité(s) confirmée(s)</strong></p>':'')+'<p class="live-timestamp">'+(row.status==='unknown'?'Dernière tentative : ':'Vérifié : ')+esc(time(row.checkedAt))+'</p>'+(row.error?'<p>'+esc(row.error)+'</p>':'')+'<button type="button" class="detail-trigger" data-stock-detail="'+esc(row.id)+'">Voir la fiche <span aria-hidden="true">›</span></button></article>';
  }
  function storeActions(s){
    if(!s)return '';
    const source=safeURL(s.source),tel=String(s.phone||'').replace(/[^0-9+]/g,'');
    return '<div class="action-row"><a class="action-link primary" href="'+esc(localDirectory.mapUrl(s.name,s.address||s.city))+'" target="_blank" rel="noopener">Itinéraire / Plan</a>'+(tel?'<a class="action-link" href="tel:'+esc(tel)+'">Appeler</a>':'')+(source?'<a class="action-link outline" href="'+esc(source)+'" target="_blank" rel="noopener">Horaires officiels</a>':'')+'</div>';
  }
  let selectedStock=null,previousFocus=null,alertMode='current',pendingStock=new URLSearchParams(location.search).get('stock');
  function showDetail(id){
    const row=snapshot.rows.find(r=>r.id===id);
    if(!row)return;
    const opening=!selectedStock;if(opening){previousFocus=document.activeElement;$('#stockDetailBack').classList.add('show');document.body.style.overflow='hidden';}
    selectedStock=id;
    const url=safeURL(row.url),local=row.scope==='store';
    const store=local?localDirectory.find(row)||{name:row.store,city:row.city,address:row.address||row.city}:null;
    const events=(snapshot.events||[]).filter(e=>e.id===row.id).slice(0,8);
    $('#stockDetailContent').innerHTML=photo(row,'detail-photo')+'<div class="small-label">'+esc(row.category)+' · '+esc(row.sku)+'</div><h2>'+esc(row.product)+'</h2>'+badge(row)+'<p class="detail-meta"><strong>'+esc(place(row))+'</strong></p><p>'+esc(priceLine(row))+'</p>'+(row.seller?'<p>'+esc(seller(row))+'</p>':'')+'<div class="qty-grid"><div class="qty-cell"><small>Quantité vérifiée</small><strong>'+ (Number.isSafeInteger(row.quantity)?row.quantity:'—')+'</strong></div><div class="qty-cell"><small>Observation précédente</small><strong>'+(Number.isSafeInteger(row.previousQuantity)?row.previousQuantity:'—')+'</strong></div></div><p>'+(Number.isSafeInteger(row.quantity)?'Dernière quantité observée, susceptible d’évoluer.':'Quantité non transmise par la source. Aucun nombre estimé.')+'</p><p>'+esc(row.status==='unknown'?'Dernière tentative : ':'Dernière vérification : ')+esc(time(row.checkedAt))+'</p>'+(row.error?'<p>'+esc(row.error)+'</p>':'')+(local?'<div class="verified-note">Le stock informatique peut précéder la présence en rayon. Appelle avant de te déplacer.</div>':'<div class="verified-note">Offre en ligne uniquement : ne confirme aucun stock en magasin.</div>')+(store?'<div class="divider"></div><h3>'+esc(store.name)+'</h3><p>'+esc(store.address||store.city)+'</p>'+(store.hours?'<p>Horaires habituels : '+esc(store.hours)+'</p>':'')+(store.phone?'<p>'+esc(store.phone)+'</p>':'')+storeActions(store):'')+(url?'<div class="action-row"><a class="action-link '+(local?'outline':'primary')+'" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Fiche produit officielle ↗</a></div>':'')+'<div class="divider"></div><h3>Historique vérifié</h3>'+(events.length?events.map(e=>eventHTML(e,false)).join(''):'<p>Aucun changement confirmé enregistré pour cette référence.</p>');
    fixImages($('#stockDetailContent'));
    if(opening)$('#stockDetail').focus({preventScroll:true});
  }
  function hideDetail(){selectedStock=null;$('#stockDetailBack').classList.remove('show');document.body.style.overflow='';if(previousFocus?.isConnected)previousFocus.focus();previousFocus=null;}
  const eventLabels={restock:'Réassort confirmé',available:'Disponibilité confirmée',pre_order:'Précommande ouverte',sold_out:'Rupture confirmée',quantity:'Quantité modifiée'};
  function eventHTML(e,withButton=true){return '<div class="event-item"><b>'+esc(eventLabels[e.kind]||'Observation vérifiée')+'</b><p>'+esc(e.product)+' · '+esc(place(e))+'</p>'+(Number.isSafeInteger(e.quantity)?'<p>'+esc(Number.isSafeInteger(e.previousQuantity)?String(e.previousQuantity)+' → '+String(e.quantity)+' unité(s)':e.quantity+' unité(s)')+'</p>':'')+'<time>'+esc(time(e.checkedAt))+' · historique, pas un stock actuel</time>'+(withButton&&snapshot.rows.some(r=>r.id===e.id)?'<button type="button" class="detail-trigger" data-stock-detail="'+esc(e.id)+'">Vérifier maintenant <span>›</span></button>':'')+'</div>';}
  function renderLocal(local){
    const el=$('#localStores'),stores=localDirectory.nearby(city());
    $('#localMap').hidden=!stores.length;
    el.innerHTML=stores.length?stores.map(s=>{const rows=local.filter(r=>localDirectory.find(r)?.id===s.id),inStock=rows.filter(r=>r.status==='in_stock').length;return '<article class="card local-card"><div class="card-title"><h3>'+esc(s.name)+'</h3><span class="tag '+(inStock?'green':'gray')+'">'+(inStock?inStock+' référence(s) disponible(s)':'Stock non confirmé')+'</span></div><p>'+esc(s.address)+'</p><p>Horaires habituels : '+esc(s.hours)+' (à confirmer en cas de jour férié)</p><p>'+esc(s.phone)+'</p><span class="stock-confirmation '+(inStock?'confirmed':'')+'">'+(inStock?'Stock vérifié pour les références suivies.':rows.some(r=>r.status==='out_of_stock')?'Référence suivie en rupture ; autres stocks inconnus.':'Aucun stock physique vérifié.')+'</span>'+storeActions(s)+'</article>';}).join(''):'<div class="callout"><p>Pas encore de coordonnées vérifiées dans cette ville.</p></div>';
  }
  function render(){
    const rows=Array.isArray(snapshot.rows)?snapshot.rows:[];
    const national=rows.filter(r=>r.scope==='store');
    const local=rows.filter(inLocalZone),online=rows.filter(r=>r.scope==='online');
    const options=$('#citySelect');
    for(const c of [...new Set(national.map(r=>r.city).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'))){
      if(![...options.options].some(o=>cityNorm(o.value)===cityNorm(c))){
        const opt=document.createElement('option');opt.value=c;opt.textContent=c;options.insertBefore(opt,options.lastElementChild);
      }
    }
    const verified=national.filter(r=>r.status!=='unknown');
    const outlets=new Set(verified.map(r=>r.retailer+'|'+r.storeId)).size;
    const cities=new Set(verified.map(r=>cityNorm(r.city))).size;
    text('#nationalCoverage',outlets+' magasin(s) avec stock vérifiable · '+cities+' ville(s) · alertes limitées à ta ville et aux offres en ligne.');
    const search=cityNorm($('#stockSearch')?.value);
    const matches=r=>!search||cityNorm([r.product,r.retailer,r.city,r.store,r.category].join(' ')).includes(search);
    const all=$('#allCities')?.checked;
    const displayed=(all?national:local).filter(matches).sort((a,b)=>Number(available(b))-Number(available(a)));
    const onlineDisplayed=online.filter(matches).sort((a,b)=>Number(available(b))-Number(available(a)));
    const confirmed=local.filter(r=>r.status==='in_stock');
    const last=snapshot.checkedAt?'<p>Dernière collecte : '+esc(time(snapshot.checkedAt))+'</p>':'';
    text('#statSources',String(snapshot.sourcesConfigured??0));
    text('#statConfirmed',snapshot.checkedAt&&snapshot.enabled?String(confirmed.length+online.filter(r=>r.status==='in_stock').length):'—');
    text('#scanStatus',snapshot.enabled?(snapshot.status==='unverified'?'Sources à vérifier':'Planifié toutes les 5 min'):'Serveur à activer');
    text('#techStatus',snapshot.enabled?'Surveillance serveur':'Non activée');
    text('#techDetails',message()+(snapshot.checkedAt?' Dernière collecte : '+time(snapshot.checkedAt):''));
    const home=$('#monitorHome');home.className='live-list'+(local.length?'':' callout');
    home.innerHTML=local.length?local.map(card).join(''):'<h3>Stock local</h3><p>'+esc(message())+'</p>'+last+'<button class="detail-trigger" type="button" data-local-map>Voir les magasins à proximité <span>›</span></button>';
    const onlineCards=online.length?online.map(card).join(''):'<div class="callout"><p>Pas de disponibilité en ligne vérifiée.</p></div>';
    $('#monitorOnline').innerHTML=onlineCards;
    const stores=$('#monitorStores');stores.className='live-list';
    stores.innerHTML='<div class="section-head"><h2>'+ (all?'Stocks en France':'Stocks à '+esc(city())+(norm(city())==='morteau'?' et sur 40 km':''))+'</h2></div>'+(displayed.length?displayed.map(card).join(''):'<div class="callout"><p>'+esc(search?'Aucun résultat pour cette recherche.':message())+'</p></div>')+'<div class="section-head" style="margin-top:16px"><h2>Stocks en ligne</h2></div>'+(onlineDisplayed.length?onlineDisplayed.map(card).join(''):'<div class="callout"><p>Aucun résultat en ligne pour cette recherche.</p></div>');
    renderLocal(local);
    const inStock=rows.filter(r=>available(r)&&(r.scope==='online'||inLocalZone(r)));
    const events=(Array.isArray(snapshot.events)?snapshot.events:[]).filter(e=>e.scope==='online'||inLocalZone(e));
    const alert=$('#monitorAlerts');alert.className='live-list'+((alertMode==='history'?events.length:inStock.length)?'':' callout');
    alert.innerHTML=alertMode==='history'?(events.length?events.map(e=>eventHTML(e)).join(''):'<h3>Aucun changement enregistré</h3><p>Les prochains réassorts et changements vérifiés apparaîtront ici.</p>'):(inStock.length?'<p class="sub">Disponibilités et précommandes vérifiées actuellement</p>'+inStock.map(card).join(''):'<h3>Aucune disponibilité confirmée</h3><p>'+esc(message())+'</p>');
    for(const id of ['#monitorHome','#monitorOnline','#monitorStores','#monitorAlerts'])fixImages($(id));
    if(selectedStock){if(rows.some(r=>r.id===selectedStock))showDetail(selectedStock);else hideDetail();}
    if(pendingStock&&rows.some(r=>r.id===pendingStock)){showDetail(pendingStock);pendingStock=null;}
    window.PokeStockMap?.update(local,city());
  }
  document.addEventListener('click',e=>{const b=e.target.closest('[data-stock-detail]');if(b){showDetail(b.dataset.stockDetail);return;}if(e.target.closest('[data-local-map]')){document.querySelector('[data-page=stores]').click();requestAnimationFrame(()=>$('#localStores').scrollIntoView({behavior:'smooth'}));}});
  $('#stockSearch')?.addEventListener('input',render);
  $('#allCities')?.addEventListener('change',render);
  $('#closeStockDetail').addEventListener('click',hideDetail);
  $('#stockDetailBack').addEventListener('click',e=>{if(e.target.id==='stockDetailBack')hideDetail();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&selectedStock)hideDetail();});
  for(const [id,mode] of [['#alertCurrent','current'],['#alertHistory','history']])$(id).addEventListener('click',()=>{alertMode=mode;$('#alertCurrent').setAttribute('aria-pressed',mode==='current');$('#alertHistory').setAttribute('aria-pressed',mode==='history');render();});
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
