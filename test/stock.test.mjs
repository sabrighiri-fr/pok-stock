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
  assert.equal(availability("PreOrder"),"unknown");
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
