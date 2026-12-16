const text = v => typeof v === "string" ? v.trim() : "";
const norm = v => text(v).normalize("NFKC").toLowerCase();
export const MAX_SOURCES = 12;
const allowed = new Map([
  ["instock", "in_stock"], ["limitedavailability", "in_stock"],
  ["outofstock", "out_of_stock"], ["soldout", "out_of_stock"],
  ["discontinued", "out_of_stock"], ["in_stock", "in_stock"],
  ["out_of_stock", "out_of_stock"]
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
    if (!s || !["feed", "jsonld"].includes(s.kind) || !["store", "online"].includes(s.scope) ||
      !["id", "retailer", "product", "sku", "category"].every(k => text(s[k])) ||
      (s.scope === "store" && !["storeId", "store", "city"].every(k => text(s[k]))) ||
      (s.kind === "jsonld" && !text(s.seller)) || ids.has(s.id) || !/^[a-zA-Z0-9_-]{1,60}$/.test(s.id)) throw Error("Source incomplète ou dupliquée");
    ids.add(s.id);
    return {...s, url: secureUrl(s.url), publicUrl: secureUrl(s.publicUrl), id: text(s.id)};
  });
}
function sameSku(item, source) {
  return [item?.sku, item?.gtin, item?.gtin13, item?.gtin14, item?.gtin12, item?.mpn, item?.productID].some(v => text(String(v ?? "")) === source.sku);
}
function resolve(states) {
  const definitive = [...new Set(states.filter(s => s !== "unknown"))];
  return definitive.length === 1 ? definitive[0] : "unknown";
}
export function readFeed(data, source, now = Date.now()) {
  const items = Array.isArray(data?.items) ? data.items : [];
  return resolve(items.filter(item => {
    const ts = Date.parse(item.observedAt);
    return sameSku(item, source) && norm(item.retailer) === norm(source.retailer) &&
      item.scope === source.scope &&
      (source.scope !== "store" || text(item.storeId) === source.storeId) &&
      Number.isFinite(ts) && ts <= now + 60_000 && now - ts <= 15 * 60_000;
  }).map(item => availability(item.availability)));
}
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
export function readJsonLd(html, source) {
  const objects = [];
  for (const match of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { flatten(JSON.parse(match[1]), objects); } catch { /* malformed and ignored */ }
  }
  const matches = objects.filter(p => isType(p, "Product") && sameSku(p, source));
  const states = [];
  for (const item of matches) for (const offer of [item.offers ?? []].flat()) {
    if (!isType(offer, "Offer")) continue;
    // Never equate a marketplace aggregate, shipping offer, or pickup promise with local shelf stock.
    if (source.scope === "store") {
      if (!exactPlace(offer.availableAtOrFrom, source)) continue;
      // A local JSON-LD offer must also disclose inventory for that exact point of sale.
      const units = offer.inventoryLevel?.value;
      const stock = availability(offer.availability);
      if (typeof units !== "number" || !Number.isFinite(units) || units < 0 || (stock === "in_stock" && units <= 0) || (stock === "out_of_stock" && units !== 0)) continue;
      const methods = [offer.availableDeliveryMethod ?? []].flat().map(v => typeof v === "string" ? v : v?.["@id"]);
      if (methods.length && methods.some(v => typeof v === "string" && !/DeliveryModePickUp|OnSitePickup/i.test(v))) continue;
    } else if (offer.availableAtOrFrom) continue;
    const sellerName = text(offer.seller?.name);
    if (norm(sellerName) !== norm(source.seller)) continue;
    states.push(availability(offer.availability));
  }
  return resolve(states);
}
export function resultFor(source, status, checkedAt, error = null) {
  return {
    id: source.id, retailer: source.retailer, product: source.product, sku: source.sku,
    category: source.category, scope: source.scope,
    store: source.scope === "store" ? source.store : null,
    city: source.scope === "store" ? source.city : null,
    url: source.publicUrl, status, checkedAt, error
  };
}
export async function collectSource(source, fetcher = fetch, now = Date.now()) {
  const checkedAt = new Date(now).toISOString();
  try {
    const headers = {"Accept": source.kind === "feed" ? "application/json" : "text/html", "User-Agent": "PokeStock/1.0 (personal stock monitor)"};
    // An official provider can require an API token; its value is read from private runtime env.
    if (source.authEnv) {
      if (!/^[A-Z][A-Z0-9_]{2,100}$/.test(source.authEnv)) throw Error("auth");
      const token = globalThis.Netlify?.env?.get(source.authEnv);
      if (!token) throw Error("auth");
      headers.Authorization = "Bearer " + token;
    }
    const response = await fetcher(source.url, {headers, signal: AbortSignal.timeout(6000), redirect: "error", cache: "no-store"});
    if (!response.ok) return resultFor(source, "unknown", checkedAt, "Source indisponible (HTTP " + response.status + ")");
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
    const status = source.kind === "feed" ? readFeed(JSON.parse(body), source, now) : readJsonLd(body, source);
    return resultFor(source, status, checkedAt, status === "unknown" ? "Disponibilité exacte non vérifiable" : null);
  } catch {
    return resultFor(source, "unknown", checkedAt, "Source non joignable ou format non reconnu");
  }
}
export async function collectAll(sources, fetcher = fetch) {
  const rows = [];
  for (let i=0; i<sources.length; i+=4) rows.push(...await Promise.all(sources.slice(i,i+4).map(s => collectSource(s, fetcher))));
  return rows;
}
export function nextAlertState(previous, rows, prefs = {}) {
  const notified = new Set(previous || []);
  // Suppress repeats even across temporary failures. Only definitive out of stock re-arms a source.
  for (const row of rows) if (row.status === "out_of_stock") notified.delete(row.id);
  const city = norm(prefs.city), cats = new Set(prefs.categories || []);
  const eligible = rows.filter(row => row.status === "in_stock" && !notified.has(row.id) &&
    (row.scope === "online" || !city || norm(row.city) === city) &&
    (!cats.size || cats.has(row.category)));
  return {notified, eligible};
}
export function freshRows(rows, now = Date.now()) {
  return rows.map(row => {
    const timestamp = Date.parse(row.checkedAt);
    return Number.isFinite(timestamp) && now - timestamp < 15 * 60_000 && timestamp <= now + 60_000
      ? row : {...row, status: "unknown", error: "Dernière vérification trop ancienne"};
  });
}
