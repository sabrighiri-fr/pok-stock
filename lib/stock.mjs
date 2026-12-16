import { inspectChainPage, inspectChainOnline } from "./chain-page.mjs";
import { inspectRetailPage } from "./retail-page.mjs";
const text = v => typeof v === "string" ? v.trim() : "";
const norm = v => text(v).normalize("NFKC").toLowerCase();
const cityNorm = v => norm(v).normalize("NFKD").replace(/\p{M}/gu,"").replace(/[^a-z0-9]+/g," ").trim();
const chainKind = s => ["temple-page","unipop-page"].includes(s.kind);
export const MAX_SOURCES = 12;
// Public town centre (GeoNames 2991692), not the user's location.
const MORTEAU = {lat:47.05784,lon:6.60716};
export const NEARBY_KM = 40;
function coords(s) {
  return typeof s.latitude === "number" && typeof s.longitude === "number" &&
    Number.isFinite(s.latitude) && Number.isFinite(s.longitude) &&
    Math.abs(s.latitude)<=90 && Math.abs(s.longitude)<=180;
}
function distanceFromMorteau(s) {
  if(s.scope!=="store"||!coords(s))return null;
  const rad=x=>x*Math.PI/180;
  const a=Math.sin(rad(s.latitude-MORTEAU.lat)/2)**2+
    Math.cos(rad(MORTEAU.lat))*Math.cos(rad(s.latitude))*Math.sin(rad(s.longitude-MORTEAU.lon)/2)**2;
  return Math.round(6371*2*Math.asin(Math.min(1,Math.sqrt(a)))*10)/10;
}
export function localInCity(row,city) {
  return row.scope==="store" && (!city || cityNorm(row.city)===cityNorm(city) ||
    (cityNorm(city)==="morteau" && typeof row.distanceFromMorteauKm==="number" &&
      Number.isFinite(row.distanceFromMorteauKm) && row.distanceFromMorteauKm<=NEARBY_KM));
}
const allowed = new Map([
  ["instock", "in_stock"], ["limitedavailability", "in_stock"],
  ["outofstock", "out_of_stock"], ["soldout", "out_of_stock"],
  ["discontinued", "out_of_stock"], ["in_stock", "in_stock"],
  ["out_of_stock", "out_of_stock"], ["preorder", "pre_order"], ["pre_order", "pre_order"]
]);
export function availability(value) {
  return allowed.get(norm(value).split("/").pop()) || "unknown";
}
function secureUrl(value) {
  const u = new URL(value);
  if (u.protocol !== "https:" || u.username || u.password || u.port || !u.hostname.includes(".") || /^(localhost|\d+\.\d+\.\d+\.\d+)$/.test(u.hostname) || /\.(local|internal|localhost)$/.test(u.hostname)) throw Error("URL HTTPS publique requise");
  return u.href;
}
export function sourcesFrom(value) {
  if (!value) return [];
  const input = JSON.parse(value);
  if (!Array.isArray(input) || input.length > MAX_SOURCES) throw Error("Configuration des sources invalide");
  const ids = new Set();
  return input.map(s => {
    if (!s || !["feed", "jsonld", "auchan-page", "lgr-page", "cultura-page", "temple-page", "unipop-page"].includes(s.kind) || !["store", "online", "chain"].includes(s.scope) ||
      !["id", "retailer", "product", "sku", "category"].every(k => text(s[k])) ||
      (s.scope === "store" && !["storeId", "store", "city"].every(k => text(s[k]))) ||
      ((s.kind === "jsonld" || s.scope === "online") && !text(s.seller)) || ids.has(s.id) || !/^[a-zA-Z0-9_-]{1,60}$/.test(s.id)) throw Error("Source incomplète ou dupliquée");
    const url=secureUrl(s.url),publicUrl=secureUrl(s.publicUrl);
    if(['auchan-page','lgr-page','cultura-page'].includes(s.kind)) {
      const host={'auchan-page':'www.auchan.fr','lgr-page':'www.lagranderecre.fr','cultura-page':'www.cultura.com'}[s.kind];
      if(s.scope!=='online'||new URL(url).hostname!==host||url!==publicUrl||s.authEnv||s.checkRobots!==true)throw Error('Source produit publique invalide');
    }
    if(chainKind(s)!==(s.scope==='chain'))throw Error('Portée chaîne invalide');
    if(chainKind(s)){
      const expected=s.kind==='temple-page'?'new.letempledujeu.fr':'uni-pop.fr';
      if(new URL(url).hostname!==expected||url!==publicUrl||s.authEnv||s.checkRobots!==true||!text(s.pageTitle)||!text(s.seller)||!/^\d+$/.test(s.sku)||
        (s.kind==='temple-page'&&(url!=='https://new.letempledujeu.fr/zoom'+s.sku+'.html'||!text(s.merchantRef)))||
        (s.kind==='unipop-page'&&!/^https:\/\/uni-pop\.fr\/products\/[a-z0-9-]+$/.test(url))||
        !Array.isArray(s.stores)||!s.stores.length||s.stores.length>20)throw Error('Source chaîne invalide');
      if(s.onlineVariant&&(s.kind!=='unipop-page'||!/^\d+$/.test(s.onlineVariant)||ids.has(s.id+'-online')))throw Error('Variante en ligne invalide');
      if(s.onlineVariant)ids.add(s.id+'-online');
      const labels=new Set(),stores=new Set();
      for(const store of s.stores){
        if(!store||!['storeId','sourceLabel','store','city'].every(k=>text(store[k]))||! /^[a-z0-9-]+$/.test(store.storeId)||s.id.length+store.storeId.length+1>60||
          labels.has(store.sourceLabel)||stores.has(store.storeId)||ids.has(s.id+'-'+store.storeId)||
          (s.kind==='unipop-page'&&!text(store.sourceAddress)))throw Error('Magasin chaîne invalide');
        labels.add(store.sourceLabel);stores.add(store.storeId);ids.add(s.id+'-'+store.storeId);
      }
    }
    ids.add(s.id);
    return {...s, url, publicUrl, imageUrl:s.imageUrl?secureUrl(s.imageUrl):null, id: text(s.id)};
  });
}
function sameSku(item, source) {
  return [item?.sku, item?.gtin, item?.gtin13, item?.gtin14, item?.gtin12, item?.mpn, item?.productID].some(v => text(String(v ?? "")) === source.sku);
}
function resolve(states) {
  const definitive = [...new Set(states.filter(s => s !== "unknown"))];
  return definitive.length === 1 ? definitive[0] : "unknown";
}
// Retail marketplace policy: third-party sellers are allowed only at exactly
// the same verified total (EUR, shipping to France included) as the official seller.
const cents = v => {
  if (typeof v !== "string" && typeof v !== "number") return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(String(v))) return null;
  const n = Math.round(Number(v) * 100);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
};
function feedTotal(item) {
  if (item.currency !== "EUR") return null;
  if (item.totalPrice != null) return cents(item.totalPrice);
  const a = cents(item.price), b = cents(item.shippingPrice);
  return a !== null && b !== null && Number.isSafeInteger(a+b) ? a+b : null;
}
function jsonLdTotal(offer, item) {
  const price = cents(offer.price);
  if (offer.priceCurrency !== "EUR" || price === null) return null;
  const details = [offer.shippingDetails ?? []].flat();
  const ships = details.filter(d => [d?.shippingDestination ?? []].flat().some(dest =>
    [dest?.addressCountry ?? []].flat().some(country =>
      norm(typeof country === "string" ? country : country?.name || country?.identifier) === "fr"
    )
  )).map(d => {
    const rate = d.shippingRate;
    return rate?.currency === "EUR" ? cents(rate.value) : null;
  });
  const distinct = [...new Set(ships)];
  // No assumption of free shipping, nor selection of an ambiguous delivery rate.
  if (distinct.length !== 1 || distinct[0] === null || !Number.isSafeInteger(price + distinct[0])) return null;
  return price + distinct[0];
}
function selectOffer(candidates, source) {
  const officialSeller = norm(source.seller || source.retailer);
  const direct = candidates.filter(c => c.seller && norm(c.seller) === officialSeller);
  const directStatus = resolve(direct.map(c => c.status));
  const quantities=[...new Set(direct.filter(c=>c.status===directStatus).map(c=>c.quantity??null))];
  const quantity=quantities.length===1?quantities[0]:null;
  const directPriceSet = [...new Set(direct.filter(c => c.totalCents !== null).map(c => c.totalCents))];
  const officialTotal = directPriceSet.length === 1 ? directPriceSet[0] : null;
  const itemPrices=[...new Set(direct.map(c=>c.itemPriceCents).filter(Number.isSafeInteger))];
  const itemPriceCents=itemPrices.length===1?itemPrices[0]:null;
  if (directStatus === "in_stock") return {
    status:"in_stock", seller:direct[0].seller, thirdParty:false,
    totalCents:officialTotal, referenceTotalCents:officialTotal, itemPriceCents, quantity
  };
  if (directStatus === "pre_order") return {status:directStatus,seller:direct[0].seller,thirdParty:false,totalCents:officialTotal,referenceTotalCents:officialTotal,itemPriceCents,quantity:null};
  if (source.scope === "online" && officialTotal !== null) {
    const eligible = candidates.filter(c => c.seller && norm(c.seller) !== officialSeller &&
      c.status === "in_stock" && c.totalCents === officialTotal)
      .sort((a,b) => a.seller.localeCompare(b.seller));
    if (eligible.length) return {
      status:"in_stock", seller:eligible[0].seller, thirdParty:true,
      totalCents:officialTotal, referenceTotalCents:officialTotal
    };
  }
  return {status:directStatus, seller:direct[0]?.seller ?? null, thirdParty:false,
    totalCents:officialTotal, referenceTotalCents:officialTotal, itemPriceCents, quantity};
}
function verifiedQuantity(value,status) {
  return Number.isSafeInteger(value)&&value>=0&&((status==="in_stock"&&value>0)||(status==="out_of_stock"&&value===0))?value:null;
}
export function inspectFeed(data, source, now = Date.now()) {
  const items = Array.isArray(data?.items) ? data.items : [];
  const candidates = items.filter(item => {
    const ts = Date.parse(item.observedAt);
    return sameSku(item, source) && norm(item.retailer) === norm(source.retailer) &&
      item.scope === source.scope &&
      (source.scope !== "store" || text(item.storeId) === source.storeId) &&
      Number.isFinite(ts) && ts <= now + 60_000 && now - ts <= 15 * 60_000;
  }).map(item => {
    const status=availability(item.availability), quantity=verifiedQuantity(item.quantity,status);
    return {seller:text(item.seller) || (source.scope === "store" ? text(item.retailer) : ""),
      status: item.quantity!=null&&quantity===null&&status!=="pre_order" ? "unknown" : status, quantity,
      totalCents:feedTotal(item),itemPriceCents:item.currency==="EUR"?cents(item.price):null};
  });
  return selectOffer(candidates,source);
}
export function readFeed(data, source, now = Date.now()) { return inspectFeed(data,source,now).status; }
function flatten(value, list = []) {
  if (Array.isArray(value)) value.forEach(v => flatten(v, list));
  else if (value && typeof value === "object") {
    list.push(value);
    if (value["@graph"]) flatten(value["@graph"], list);
    if (value.mainEntity) flatten(value.mainEntity, list);
  }
  return list;
}
const isType = (obj, t) => [obj?.["@type"]].flat().some(x => text(x).split("/").pop() === t);
function exactPlace(value, source) {
  const places = [value].flat().filter(p => p && typeof p === "object");
  return places.some(p => {
    const ids = [p.identifier, p.storeID, p["@id"]].flat().map(x => typeof x === "object" ? x?.value : x).filter(Boolean);
    return ids.some(i => String(i) === source.storeId) &&
      norm(p.name) === norm(source.store) &&
      norm(p.address?.addressLocality) === norm(source.city);
  });
}
export function inspectJsonLd(html, source) {
  const objects = [];
  for (const match of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { flatten(JSON.parse(match[1]), objects); } catch { /* malformed and ignored */ }
  }
  const matches = objects.filter(p => isType(p, "Product") && sameSku(p, source));
  const candidates = [];
  for (const item of matches) for (const offer of [item.offers ?? []].flat()) {
    if (!isType(offer, "Offer")) continue;
    // Never equate a marketplace aggregate, shipping offer, or pickup promise with local shelf stock.
    if (source.scope === "store") {
      if (!exactPlace(offer.availableAtOrFrom, source)) continue;
      // A local JSON-LD offer must also disclose inventory for that exact point of sale.
      const units = offer.inventoryLevel?.value;
      const stock = availability(offer.availability);
      if (stock!=="pre_order" && verifiedQuantity(units,stock)===null) continue;
      const methods = [offer.availableDeliveryMethod ?? []].flat().map(v => typeof v === "string" ? v : v?.["@id"]);
      if (methods.length && methods.some(v => typeof v === "string" && !/DeliveryModePickUp|OnSitePickup/i.test(v))) continue;
    } else if (offer.availableAtOrFrom) continue;
    const sellerName = text(offer.seller?.name);
    if (!sellerName) continue;
    if (source.scope === "store" && norm(sellerName) !== norm(source.seller)) continue;
    const status=availability(offer.availability), quantity=verifiedQuantity(offer.inventoryLevel?.value,status);
    candidates.push({seller:sellerName,status,totalCents:jsonLdTotal(offer,item),itemPriceCents:offer.priceCurrency==="EUR"?cents(offer.price):null,quantity});
  }
  return selectOffer(candidates,source);
}
export function readJsonLd(html,source) {return inspectJsonLd(html,source).status;}
export function resultFor(source, status, checkedAt, error = null, offer = {}) {
  return {
    id: source.id, retailer: source.retailer, product: source.product, sku: source.sku,
    category: source.category, scope: source.scope,
    store: source.scope === "store" ? source.store : null,
    city: source.scope === "store" ? source.city : null,
    latitude:source.scope==="store"&&coords(source)?source.latitude:null, longitude:source.scope==="store"&&coords(source)?source.longitude:null,
    storeId:source.scope==="store"?source.storeId:null, address:source.scope==="store"?source.address||null:null,
    imageUrl:source.imageUrl||null, limited:status==="in_stock"&&offer.limited===true, quantity:status==="in_stock"||status==="out_of_stock"?verifiedQuantity(offer.quantity,status):null,
    distanceFromMorteauKm:distanceFromMorteau(source),
    url: source.publicUrl, status, checkedAt, error, seller:offer.seller ?? null, thirdParty:offer.thirdParty === true, totalCents:offer.totalCents ?? null, referenceTotalCents:offer.referenceTotalCents ?? null, itemPriceCents:offer.itemPriceCents ?? null
  };
}
function storeSource(source,store){return {...source,...store,id:source.id+'-'+store.storeId,scope:'store'};}
const onlineSource=source=>({...source,id:source.id+'-online',scope:'online'});
export function expandResult(source,result){
  if(!chainKind(source))return [result];
  if(result.rows)return result.rows;
  const rows=source.stores.map(s=>resultFor(storeSource(source,s),'unknown',result.checkedAt,result.error||'Stock boutique non vérifiable'));
  if(source.onlineVariant)rows.push(resultFor(onlineSource(source),'unknown',result.checkedAt,result.error||'Stock en ligne non vérifiable'));
  return rows;
}
export async function collectSource(source, fetcher = fetch, now = Date.now()) {
  const checkedAt = new Date(now).toISOString();
  try {
    const headers = {"Accept": source.kind === "feed" ? "application/json" : "text/html", "User-Agent": "PokeStock/1.0 (personal stock monitor)", "Cache-Control":"no-cache"};
    // An official provider can require an API token; its value is read from private runtime env.
    if (source.authEnv) {
      if (!/^[A-Z][A-Z0-9_]{2,100}$/.test(source.authEnv)) throw Error("auth");
      const token = globalThis.Netlify?.env?.get(source.authEnv);
      if (!token) throw Error("auth");
      headers.Authorization = "Bearer " + token;
    }
    const response = await fetcher(source.url, {headers, signal: AbortSignal.timeout(Math.min(6000, Math.max(1000, source.timeoutMs || 6000))), redirect: "error", cache: "no-store"});
    if (!response.ok) {
      const retry=response.headers.get("retry-after");
      const delay=retry && /^\d+$/.test(retry) ? Number(retry)*1000 : Date.parse(retry)-now;
      return {...resultFor(source,"unknown",checkedAt,"Source indisponible (HTTP "+response.status+")"),httpStatus:response.status,retryAfterMs:Number.isFinite(delay)?Math.max(0,delay):0};
    }
    const age=Number(response.headers.get("age")||0), date=Date.parse(response.headers.get("date"));
    if(age>=900 || (Number.isFinite(date) && now-date>=900_000))return resultFor(source,"unknown",checkedAt,"Réponse marchande trop ancienne");
    const declared = Number(response.headers.get("content-length") || 0);
    if (declared > 2_000_000) throw Error("oversize");
    if (!response.body) throw Error("empty");
    const reader = response.body.getReader();
    const parts = []; let size = 0;
    for (;;) {
      const {done, value} = await reader.read(); if (done) break;
      size += value.byteLength; if (size > 2_000_000) { await reader.cancel(); throw Error("oversize"); }
      parts.push(value);
    }
    const body = Buffer.concat(parts).toString("utf8");
    if(chainKind(source)){
      const offers=inspectChainPage(body,source);
      const rows=source.stores.map((s,i)=>resultFor(storeSource(source,s),offers[i].status,checkedAt,offers[i].status==='unknown'?'Stock de cette boutique non vérifiable':null,offers[i]));
      if(source.onlineVariant){const offer=inspectChainOnline(body,source);rows.push(resultFor(onlineSource(source),offer.status,checkedAt,offer.status==='unknown'?'Offre en ligne non vérifiable':null,offer));}
      const known=rows.some(r=>r.status!=='unknown');
      return {...resultFor(source,known?'in_stock':'unknown',checkedAt,known?null:'Disponibilité des boutiques non vérifiable'),rows};
    }
    const offer = source.kind === "feed" ? inspectFeed(JSON.parse(body), source, now) : source.kind === "jsonld" ? inspectJsonLd(body, source) : inspectRetailPage(body, source);
    return resultFor(source, offer.status, checkedAt, offer.status === "unknown" ? "Disponibilité officielle ou prix équivalent non vérifiable" : null, offer);
  } catch {
    return resultFor(source, "unknown", checkedAt, "Source non joignable ou format non reconnu");
  }
}
export async function collectAll(sources, fetcher = fetch) {
  const rows = [];
  for (let i=0; i<sources.length; i+=4) rows.push(...await Promise.all(sources.slice(i,i+4).map(s => collectSource(s, fetcher))));
  return rows.flatMap((r,i)=>expandResult(sources[i],r));
}
export const alertKey = row => row.status==="pre_order"?row.id+":preorder":row.id;
export function nextAlertState(previous, rows, prefs = {}) {
  const notified = new Set(previous || []);
  // Suppress repeats even across temporary failures. Only definitive out of stock re-arms a source.
  for (const row of rows) if (row.status === "out_of_stock") {notified.delete(row.id);notified.delete(row.id+":preorder");}
  const city = norm(prefs.city), cats = new Set(prefs.categories || []);
  const eligible = rows.filter(row => (row.status === "in_stock"||row.status === "pre_order") && !notified.has(alertKey(row)) &&
    (row.scope === "online" || localInCity(row,city)) &&
    (!cats.size || cats.has(row.category)));
  return {notified, eligible};
}
export function freshRows(rows, now = Date.now()) {
  return rows.map(row => {
    const timestamp = Date.parse(row.checkedAt);
    return Number.isFinite(timestamp) && now - timestamp < 15 * 60_000 && timestamp <= now + 60_000
      ? row : {...row, status: "unknown", quantity:null, previousQuantity:null, error: "Dernière vérification trop ancienne"};
  });
}
