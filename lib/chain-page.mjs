// Public multi-store product pages: explicit product identity + explicit shop stock.
// Never infer store inventory from delivery, add-to-cart or related product cards.
const decode = s => String(s??'').replace(/&(?:nbsp|eacute|egrave|amp|#39|#8217|#x2019);/gi,m=>({'&nbsp;':' ','&eacute;':'é','&egrave;':'è','&amp;':'&','&#39;':"'",'&#8217;':"'",'&#x2019;':"'"})[m.toLowerCase()]??m).replace(/[’‘]/g,"'").normalize('NFKC').replace(/\s+/g,' ').trim();
const matchOne=(value,pattern)=>{const a=[...value.matchAll(pattern)];return a.length===1?a[0]:null;};
const unknown=()=>({status:'unknown',quantity:null});
function temple(html,s) {
  const og=matchOne(html,/<meta\s+property="og:url"\s+content="([^"]+)"\s*\/?\s*>/g);
  const title=matchOne(html,/<h1\s+itemprop="name"[^>]*>([^<]+)<\/h1>/g);
  const ref=matchOne(html,/<div class="ref">([^<]+)<\/div>/g);
  const canonical='https://www.letempledujeu.fr/zoom'+s.sku+'.html';
  if(!og||![canonical,s.url].includes(og[1])||!title||decode(title[1])!==decode(s.pageTitle)||!ref||decode(ref[1])!=='référence : '+s.sku+' / '+s.merchantRef)return null;
  const list=matchOne(html,/<ul class="tdj-stocks-villes">([\s\S]*?)<\/ul>/g);
  if(!list)return null;
  const entries=new Map();
  for(const [,cls,attr,label,state] of list[1].matchAll(/<li class="tdj-stock (tdj-stock-(?:dispo|rupture|peu))">\s*<span class="tdj-stock-ville" title="([^"]+)">([^<]+)<\/span>\s*<span class="tdj-stock-etat">([^<]+)<\/span>\s*<\/li>/g)) {
    const key=decode(label);
    if(decode(attr)!==key||entries.has(key))return null;
    const value=decode(state).toLowerCase();
    const status=cls==='tdj-stock-dispo'&&value==='en stock'?'in_stock':cls==='tdj-stock-rupture'&&value==='indisponible'?'out_of_stock':cls==='tdj-stock-peu'&&/^dernier(?:\(s\)|s)? exemplaire(?:\(s\)|s)?$/.test(value)?'in_stock':'unknown';
    entries.set(key,{status,limited:status==='in_stock'&&cls==='tdj-stock-peu'});
  }
  return entries;
}
function unipop(html,s) {
  const canonical=matchOne(html,/<link\s+rel="canonical"\s+href="([^"]+)"\s*\/?\s*>/g);
  const identity=matchOne(html,/<script type="application\/json" data-product-view-payload>([\s\S]*?)<\/script>/g);
  if(!canonical||canonical[1]!==s.url||!identity)return null;
  let p;try{p=JSON.parse(identity[1]).product;}catch{return null;}
  if(String(p?.id)!==s.sku||decode(p?.title)!==decode(s.pageTitle)||s.url!=='https://uni-pop.fr/products/'+p?.handle)return null;
  // Only the main, explicitly labelled stock section (ignore product recommendations).
  const block=matchOne(html,/<h2[^>]*>Disponibilité en boutique<\/h2>\s*<ul\b[^>]*>([\s\S]*?)<\/ul>\s*<p[^>]*>Disponibilité mise à jour à partir du stock de nos boutiques\.<\/p>/g);
  if(!block)return null;
  const entries=new Map();
  for(const [,indicator,label,address,color,raw] of block[1].matchAll(/<li\b[^>]*>\s*<span class="inline-block size-2\.5 shrink-0 rounded-full (bg-[^"]+)" aria-hidden="true"><\/span>\s*<span class="flex min-w-0 flex-col">\s*<span class="font-bold text-on-surface">([^<]+)<span class="sr-only">&nbsp;:<\/span><\/span>\s*<span class="text-sm text-on-surface-secondary">([^<]+)<\/span>\s*<\/span>\s*<span class="ms-auto whitespace-nowrap text-sm font-bold ([^"]+)">([^<]+)<\/span>\s*<\/li>/g)) {
    const key=decode(label),state=decode(raw);
    if(entries.has(key))return null;
    const known=s.stores.find(x=>x.sourceLabel===key);
    if(!known||decode(address)!==decode(known.sourceAddress))continue;
    const status=indicator==='bg-success'&&color==='text-success'&&state==='En stock'?'in_stock':indicator==='bg-on-surface-secondary/40'&&color==='text-on-surface-secondary'&&state==='Épuisé'?'out_of_stock':'unknown';
    entries.set(key,{status});
  }
  return entries;
}
export function inspectChainPage(html,source){
  const entries=source.kind==='temple-page'?temple(html,source):source.kind==='unipop-page'?unipop(html,source):null;
  return source.stores.map(store=>{
    const found=entries?.get(store.sourceLabel)??unknown();
    return {...found,quantity:null,seller:found.status==='unknown'?null:(Object.hasOwn(store,"seller")?store.seller:source.seller),thirdParty:false};
  });
}

// The merchant's own exact public product, variant and cart form, with a direct
// FR shipping offer. Never use recommendations or aggregate availability.
export function inspectChainOnline(html,s){
  if(s.kind!=='unipop-page'||!s.onlineVariant||!unipop(html,s))return unknown();
  const candidates=[];
  for(const [,raw] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)){
    try{const p=JSON.parse(raw);if(p['@type']==='Product'&&p['@id']===new URL(s.url).pathname+'#product'&&decode(p.name)===decode(s.pageTitle))candidates.push(p);}catch{}
  }
  if(candidates.length!==1)return unknown();
  const o=candidates[0].offers, variant=s.url+'?variant='+s.onlineVariant;
  // Several related cards also have forms; use the exact main form instead.
  const main=[...html.matchAll(/<form method="post" action="\/cart\/add" id="product_form_([0-9]+)"[^>]*>([\s\S]*?)<\/form>/g)].filter(m=>m[1]===s.sku);
  if(main.length!==1||!main[0][2].includes('<input type="hidden" name="id" value="'+s.onlineVariant+'">')||
     o?.['@type']!=='Offer'||o.url!==variant||o.priceCurrency!=='EUR'||o.seller?.name&&decode(o.seller.name)!==s.seller)return unknown();
  const shipping=o.shippingDetails, rate=shipping?.shippingRate;
  const cents=v=>/^\d+(?:\.\d{1,2})?$/.test(String(v))&&Number.isSafeInteger(Math.round(Number(v)*100))?Math.round(Number(v)*100):null;
  const item=cents(o.price),delivery=rate?.currency==='EUR'&&shipping?.shippingDestination?.addressCountry==='FR'?cents(rate.value):null;
  if(item===null||delivery===null)return unknown();
  const status=({'InStock':'in_stock','OutOfStock':'out_of_stock','SoldOut':'out_of_stock','PreOrder':'pre_order'})[String(o.availability).split('/').pop()]||'unknown';
  if(status==='unknown')return unknown();
  return {status,quantity:null,seller:s.seller,thirdParty:false,itemPriceCents:item,totalCents:item+delivery,referenceTotalCents:item+delivery};
}
