import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectRetailPage } from '../lib/retail-page.mjs';
import { defaultSources } from '../lib/source-config.mjs';
import { collectSource, sourcesFrom } from '../lib/stock.mjs';
const [, ,auchan,lgr]=defaultSources;
const au=(inStock,override={})=>`<script>window.G.productUpdateDetail=${JSON.stringify({product:{id:{ref_fo:auchan.sku},seller:{name:'Auchan e-commerce',type:'auchan'},marketplace:false,delivery_channel:'SHIPPING',store:'shipping',availability:{status:inStock},price:{displayed_tax:34.99},...override}})};</script><meta itemprop="availability" content="https://schema.org/${inStock?'InStock':'OutOfStock'}">`;
const lg=(stock,override={})=>`<script>window.__change['6']=${JSON.stringify({common:{LCID:'fr_FR',type:'simple',URL:{canonical:lgr.publicUrl}},stock:{sku:lgr.sku,webStore:{available:stock,availableInSelectedVariant:stock}},cartBox:{shippingCategories:{allowed:true,disabled:!stock,hasStock:stock,stock:{available:stock,availableInSelectedVariant:stock}}},jsonLd:{'@type':'Product',sku:lgr.sku,offers:{'@type':'Offer',price:59.99,priceCurrency:'EUR',availability:'https://schema.org/'+(stock?'InStock':'OutOfStock'),url:lgr.publicUrl}},price:{currencyCode:'EUR',options:{priceSource:'webStore'},valueWithTax:59.99},...override})};</script>`;
test('Auchan direct exact SKU, delivery, explicit official seller and microdata agree',()=>{
 for(const val of [true,false])assert.equal(inspectRetailPage(au(val),auchan).status,val?'in_stock':'out_of_stock');
 assert.equal(inspectRetailPage(au(true),auchan).itemPriceCents,3499);
 assert.equal(inspectRetailPage(au(true,{marketplace:true}),auchan).status,'unknown');
 assert.equal(inspectRetailPage(au(true,{delivery_channel:'DRIVE'}),auchan).status,'unknown');
 assert.equal(inspectRetailPage(au(true,{seller:{name:'Vendeur tiers',type:'other'}}),auchan).status,'unknown');
 assert.equal(inspectRetailPage(au(true,{id:{ref_fo:'wrong'}}),auchan).status,'unknown');
 assert.equal(inspectRetailPage(au(true).replace('schema.org/InStock','schema.org/OutOfStock'),auchan).status,'unknown');
});
test('Grande Récré requires exact direct-store shipping inventory and matching offer',()=>{
 assert.equal(inspectRetailPage(lg(true),lgr).status,'in_stock');
 assert.equal(inspectRetailPage(lg(false),lgr).status,'out_of_stock');
 assert.equal(inspectRetailPage(lg(true,{cartBox:{}}),lgr).status,'unknown');
 assert.equal(inspectRetailPage(lg(true,{marketplace:true}),lgr).status,'unknown');
 assert.equal(inspectRetailPage(lg(true).replace('schema.org/InStock','schema.org/OutOfStock'),lgr).status,'unknown');
 assert.equal(inspectRetailPage(lg(true).replace(lgr.sku,'another-sku'),lgr).status,'unknown');
});
test('retailer adapters refuse other domains and physical-store scopes',()=>{
 assert.throws(()=>sourcesFrom(JSON.stringify([{...auchan,url:'https://example.com/product',publicUrl:'https://example.com/product'}])));
 assert.throws(()=>sourcesFrom(JSON.stringify([{...lgr,scope:'store',storeId:'x',store:'y',city:'Morteau'}])));
 assert.equal(inspectRetailPage(au(true),{...auchan,scope:'store'}).status,'unknown');
});
test('collectSource adds timestamp, no third-party or invented delivery price',async()=>{
 const row=await collectSource(auchan,async()=>new Response(au(true)));
 assert.equal(row.status,'in_stock');assert.equal(row.thirdParty,false);assert.equal(row.totalCents,null);assert.equal(row.itemPriceCents,3499);assert.equal(row.scope,'online');assert.equal(row.store,null);
});
const cultura=defaultSources[4];
function culturaFixture(front,ld,opts={}){
 const price=opts.directPrice??19.99;
 const product={type_id:'simple',sku:cultura.sku,name:'Produit Pokémon',url_key:new URL(cultura.publicUrl).pathname.slice(3,-5),price_range:{minimum_price:{final_price:{value:price,currency:'EUR'}}},stock_item_extra:{front_availability:front,offer:[{qty:10000}]},mp_info:{offers:opts.offers??null},...opts.override};
 const page={version:2,current:product,new:{total_count:1,items:[product]},used:{total_count:0}};
 const encode=x=>JSON.stringify(x).replaceAll('&','&amp;').replaceAll('"','&quot;');
 const jsonld={'@type':'Product',name:product.name,url:cultura.publicUrl,offers:{'@type':'Offer',url:cultura.publicUrl,priceCurrency:'EUR',price:opts.ldPrice??price,availability:'https://schema.org/'+ld}};
 return '<div>'+encode(page)+'</div><script type="application/ld+json" id="cultura-product-jsonld">'+JSON.stringify(jsonld)+'</script>';
}
test('Cultura separates own online offer from marketplace, never uses store inventory placeholders',()=>{
 const mp=[{product_sku:cultura.sku,shop:{name:'Tiers'},price:23.79,total_price:31.78}];
 const negative=inspectRetailPage(culturaFixture('unavailable','InStock',{offers:mp,ldPrice:23.79}),cultura);
 assert.equal(negative.status,'out_of_stock');assert.equal(negative.itemPriceCents,1999);assert.equal(negative.thirdParty,false);assert.equal(negative.quantity,undefined);assert.equal(negative.totalCents,null);
 assert.equal(inspectRetailPage(culturaFixture('mag_only','InStoreOnly'),cultura).status,'out_of_stock');
 assert.equal(inspectRetailPage(culturaFixture('available','InStock'),cultura).status,'in_stock');
 assert.equal(inspectRetailPage(culturaFixture('available','InStock',{offers:[{product_sku:cultura.sku,shop:{name:'Tiers'},price:19.99}]}),cultura).status,'unknown');
 assert.equal(inspectRetailPage(culturaFixture('unavailable','InStock',{ldPrice:25}),cultura).status,'unknown');
 assert.equal(inspectRetailPage(culturaFixture('other','InStock'),cultura).status,'unknown');
 assert.equal(inspectRetailPage(culturaFixture('available','OutOfStock'),cultura).status,'unknown');
 assert.equal(inspectRetailPage(culturaFixture('available','InStock',{override:{sku:'wrong'}}),cultura).status,'unknown');
 assert.throws(()=>sourcesFrom(JSON.stringify([{...cultura,url:'https://example.com/p',publicUrl:'https://example.com/p'}])));
});
