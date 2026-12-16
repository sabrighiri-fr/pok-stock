import test from "node:test";
import assert from "node:assert/strict";
import { availability, readFeed, readJsonLd, sourcesFrom, nextAlertState, freshRows, collectSource } from "../lib/stock.mjs";
const now = Date.parse("2026-12-16T10:00:00Z");
const base = {id:"sku-1",retailer:"Marchand test",product:"Produit test",sku:"1234567",category:"Booster",kind:"feed",scope:"store",storeId:"123",store:"Magasin test",city:"Morteau",url:"https://example.com/feed",publicUrl:"https://example.com/produit"};
const item = {retailer:base.retailer,sku:base.sku,scope:"store",storeId:base.storeId,availability:"InStock",observedAt:new Date(now).toISOString()};
const src = {...base,kind:"jsonld",seller:"Marchand test"};
const offer={"@type":"Offer",availability:"https://schema.org/InStock",seller:{name:src.seller},inventoryLevel:{value:3},availableAtOrFrom:{identifier:src.storeId,name:src.store,address:{addressLocality:src.city}}};
const page = o=>'<script type="application/ld+json">'+JSON.stringify({"@type":"Product",sku:src.sku,offers:o})+'</script>';
test("explicit statuses only",()=>{
  assert.equal(availability("https://schema.org/InStock"),"in_stock");
  assert.equal(availability("https://schema.org/OutOfStock"),"out_of_stock");
  assert.equal(availability("PreOrder"),"pre_order");
  assert.equal(availability("unknown"),"unknown");
});
test("source config validates known scope and identity",()=>{
  assert.equal(sourcesFrom(JSON.stringify([base])).length,1);
  assert.throws(()=>sourcesFrom(JSON.stringify([{...base,storeId:""}])));
  assert.throws(()=>sourcesFrom(JSON.stringify([{...base,url:"http://example.com"}])));
  assert.throws(()=>sourcesFrom(JSON.stringify([base,base])));
  assert.deepEqual(sourcesFrom(""),[]);
});
test("feed requires exact retailer, store, SKU, scope and fresh observed timestamp",()=>{
  assert.equal(readFeed({items:[item]},base,now),"in_stock");
  for (const mismatch of [{storeId:"other"},{sku:"other"},{scope:"online"},{retailer:"Different"},{observedAt:new Date(now-16*60_000).toISOString()}])
    assert.equal(readFeed({items:[{...item,...mismatch}]},base,now),"unknown");
  assert.equal(readFeed({items:[item,{...item,availability:"OutOfStock"}]},base,now),"unknown");
});
test("local JSON-LD requires verified place and quantity; shipping stock doesn't count",()=>{
  assert.equal(readJsonLd(page(offer),src),"in_stock");
  assert.equal(readJsonLd(page({...offer,availableAtOrFrom:undefined}),src),"unknown");
  assert.equal(readJsonLd(page({...offer,inventoryLevel:undefined}),src),"unknown");
  assert.equal(readJsonLd(page({...offer,inventoryLevel:{value:0}}),src),"unknown");
  assert.equal(readJsonLd(page({...offer,availableAtOrFrom:{...offer.availableAtOrFrom,address:{addressLocality:"Paris"}}}),src),"unknown");
  assert.equal(readJsonLd(page({...offer,seller:{name:"Other"}}),src),"unknown");
});
test("online offers are separate from physical shop",()=>{
  const online={...src,scope:"online"};
  assert.equal(readJsonLd(page(offer),online),"unknown");
  assert.equal(readJsonLd(page({...offer,availableAtOrFrom:undefined}),online),"in_stock");
});
test("deduplication survives outages and resets only on verified stockout",()=>{
  const row={...base,status:"in_stock"};
  assert.equal(nextAlertState([], [row], {city:"Morteau"}).eligible.length,1);
  assert.equal(nextAlertState([], [row], {city:"Paris"}).eligible.length,0);
  assert.equal(nextAlertState([row.id], [row], {}).eligible.length,0);
  assert.equal(nextAlertState([row.id], [{...row,status:"unknown"}], {}).notified.has(row.id),true);
  assert.equal(nextAlertState([row.id], [{...row,status:"out_of_stock"}], {}).notified.has(row.id),false);
});
test("old snapshot loses confirmed availability",()=>{
  assert.equal(freshRows([{status:"in_stock",checkedAt:new Date(now-16*60_000).toISOString()}],now)[0].status,"unknown");
});
test("network failure and HTTP 403 stay unknown; verified feed becomes stock",async()=>{
  const denied=await collectSource(base,async()=>new Response("Forbidden",{status:403}),now);
  assert.equal(denied.status,"unknown");
  const actual=await collectSource(base,async()=>Response.json({items:[item]}),now);
  assert.equal(actual.status,"in_stock");
  assert.equal(actual.store,base.store);
  assert.equal(actual.url,base.publicUrl);
});

test("marketplace allowed only at exactly the official all-in price on same SKU", async()=>{
  const {inspectFeed}=await import("../lib/stock.mjs");
  const online={...base,scope:"online",seller:"Marchand test"};
  const direct={...item,scope:"online",seller:"Marchand test",availability:"OutOfStock",currency:"EUR",price:"12.99",shippingPrice:"0"};
  const third={...direct,seller:"Vendeur tiers",availability:"InStock"};
  assert.equal(inspectFeed({items:[direct,{...third,price:"13.00"}]},online,now).status,"out_of_stock");
  assert.equal(inspectFeed({items:[direct,{...third,shippingPrice:"1"}]},online,now).status,"out_of_stock");
  assert.equal(inspectFeed({items:[direct,{...third,shippingPrice:undefined}]},online,now).status,"out_of_stock");
  assert.equal(inspectFeed({items:[third]},online,now).status,"unknown");
  assert.equal(inspectFeed({items:[direct,{...third,sku:"other"}]},online,now).status,"out_of_stock");
  assert.equal(inspectFeed({items:[direct,{...third,price:"12.98"}]},online,now).status,"out_of_stock");
  const actual=inspectFeed({items:[direct,third]},online,now);
  assert.equal(actual.status,"in_stock");
  assert.equal(actual.thirdParty,true);
  assert.equal(actual.totalCents,1299);
  assert.equal(actual.seller,"Vendeur tiers");
  const preferred=inspectFeed({items:[{...direct,availability:"InStock"},third]},online,now);
  assert.equal(preferred.thirdParty,false);
  assert.equal(preferred.seller,"Marchand test");
});
test("JSON-LD direct stock and equal-price third party; no guess about shipping or seller",async()=>{
  const {inspectJsonLd}=await import("../lib/stock.mjs");
  const online={...src,scope:"online"};
  const shippingDetails={shippingDestination:{addressCountry:"FR"},shippingRate:{value:"0",currency:"EUR"}};
  const direct={...offer,availableAtOrFrom:undefined,inventoryLevel:undefined,availability:"OutOfStock",price:"12.99",priceCurrency:"EUR",shippingDetails};
  const third={...direct,seller:{name:"Vendeur tiers"},availability:"InStock"};
  assert.equal(inspectJsonLd(page([direct,third]),online).thirdParty,true);
  assert.equal(inspectJsonLd(page([direct,{...third,price:"15"}]),online).status,"out_of_stock");
  assert.equal(inspectJsonLd(page([direct,{...third,shippingDetails:undefined}]),online).status,"out_of_stock");
  assert.equal(inspectJsonLd(page([direct,{...third,seller:undefined}]),online).status,"out_of_stock");
  assert.equal(inspectJsonLd(page([third]),online).status,"unknown");
  assert.equal(inspectJsonLd(page([{...direct,availability:"InStock",shippingDetails:undefined}]),online).status,"in_stock");
});
test("Morteau zone includes a verified nearby store but not a far-away store",async()=>{
  const {resultFor,localInCity}=await import("../lib/stock.mjs");
  const near=resultFor({...base,city:"Pontarlier",latitude:46.90,longitude:6.35},"in_stock",new Date(now).toISOString());
  const far=resultFor({...base,city:"Paris",latitude:48.86,longitude:2.35},"in_stock",new Date(now).toISOString());
  const noCoords=resultFor({...base,city:"Pontarlier"},"in_stock",new Date(now).toISOString());
  assert.equal(localInCity(near,"Morteau"),true);
  assert.equal(localInCity(far,"Morteau"),false);
  assert.equal(localInCity(noCoords,"Morteau"),false);
  assert.equal(nextAlertState([], [near,far], {city:"Morteau"}).eligible.length,1);
});
