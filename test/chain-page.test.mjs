import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultSources} from '../lib/source-config.mjs';
import {sourcesFrom,collectAll,nextAlertState} from '../lib/stock.mjs';
import {inspectChainPage,inspectChainOnline} from '../lib/chain-page.mjs';
import {collectWithPolicy} from '../lib/policy.mjs';
const [temple,,unipop]=sourcesFrom(JSON.stringify(defaultSources)).slice(8);
const row=(s,cls='dispo',state='en stock')=>`<li class="tdj-stock tdj-stock-${cls}"><span class="tdj-stock-ville" title="${s.sourceLabel}">${s.sourceLabel}</span><span class="tdj-stock-etat">${state}</span></li>`;
const templePage=(rows)=>`<meta property="og:url" content="https://www.letempledujeu.fr/zoom${temple.sku}.html" /><div class="ref">r&eacute;f&eacute;rence : ${temple.sku} / ${temple.merchantRef}</div><h1 itemprop="name" class="jeu_titre">${temple.pageTitle}</h1><ul class="tdj-stocks-villes">${rows}</ul>`;
const [a,b,c]=temple.stores;
test('exact product and each exact store; stock limited has no quantity',()=>{
 const html=templePage(row(a)+row(b,'rupture','indisponible')+row(c,'peu','dernier(s) exemplaire(s)'));
 const results=inspectChainPage(html,temple);
 assert.deepEqual(results.slice(0,4).map(x=>x.status),['in_stock','out_of_stock','in_stock','unknown']);
 assert.equal(results[2].limited,true);assert.ok(results.every(x=>x.quantity===null));
 assert.ok(inspectChainPage(html.replace(temple.merchantRef,'OTHER'),temple).every(x=>x.status==='unknown'));
 assert.ok(inspectChainPage(templePage(row(a)+row(a)),temple).every(x=>x.status==='unknown'));
 assert.equal(inspectChainPage(templePage(row(a,'dispo','indisponible')),temple)[0].status,'unknown');
});
function uniRow(s,ok){return `<li class="flex items-center"><span class="inline-block size-2.5 shrink-0 rounded-full ${ok?'bg-success':'bg-on-surface-secondary/40'}" aria-hidden="true"></span><span class="flex min-w-0 flex-col"><span class="font-bold text-on-surface">${s.sourceLabel}<span class="sr-only">&nbsp;:</span></span><span class="text-sm text-on-surface-secondary">${s.sourceAddress}</span></span><span class="ms-auto whitespace-nowrap text-sm font-bold ${ok?'text-success':'text-on-surface-secondary'}">${ok?'En stock':'Épuisé'}</span></li>`;}
const uniPage=()=>`<link rel="canonical" href="${unipop.url}"><h2 class="main">Disponibilité en boutique</h2><ul role="list">${uniRow(unipop.stores[0],true)}${uniRow(unipop.stores[1],false)}</ul><p class="main">Disponibilité mise à jour à partir du stock de nos boutiques.</p><script type="application/json" data-product-view-payload>${JSON.stringify({product:{id:Number(unipop.sku),title:unipop.pageTitle,handle:new URL(unipop.url).pathname.split('/').pop()}})}</script><div>${uniRow(unipop.stores[1],true)}</div>`;
test('UNIPOP ignores related product recommendations, wrong product or wrong location',()=>{
 const html=uniPage();
 assert.deepEqual(inspectChainPage(html,unipop).map(x=>x.status),['in_stock','out_of_stock']);
 assert.deepEqual(inspectChainPage(html.replace('Westfield Les 4 Temps, niveau 2','Another shop'),unipop).map(x=>x.status),['unknown','out_of_stock']);
 assert.ok(inspectChainPage(html.replace(unipop.sku,'1'),unipop).every(x=>x.status==='unknown'));
});
test('one product request fans out unique physical rows and never alerts other cities',async()=>{
 const rows=await collectAll([temple],async()=>new Response(templePage(row(a)+row(b))));
 assert.equal(rows.length,12);assert.equal(new Set(rows.map(r=>r.id)).size,12);assert.ok(rows.every(r=>r.scope==='store'));
 assert.equal(nextAlertState([],rows,{city:'Morteau'}).eligible.length,0);
 assert.equal(nextAlertState([],rows,{city:'Angers'}).eligible.length,1);
 assert.equal(nextAlertState([],rows,{city:'Basse Goulaine'}).eligible.length,1);
});
test('blocked origin yields unknown for every shop without requesting products again',async()=>{
 let calls=0;
 const {rows,policy}=await collectWithPolicy([temple],{},async()=>{calls++;return new Response('Forbidden',{status:403});});
 assert.equal(calls,1);assert.equal(rows.length,12);
 assert.ok(rows.every(r=>r.status==='unknown'&&r.scope==='store'));
 await collectWithPolicy([temple],policy,async()=>{throw Error('must not fetch')});
 assert.equal(policy[new URL(temple.url).origin].blocked,true);
});
test('reject invalid multi-store source config',()=>{
 assert.throws(()=>sourcesFrom(JSON.stringify([{...temple,stores:[a,a]}])));
 assert.throws(()=>sourcesFrom(JSON.stringify([{...temple,scope:'online'}])));
});

test('online variant: direct exact product and verified FR shipping; unrelated offers excluded',()=>{
 const url=unipop.url+'?variant='+unipop.onlineVariant;
 const offer={'@type':'Offer',url,price:'7.99',priceCurrency:'EUR',availability:'https://schema.org/InStock',shippingDetails:{shippingRate:{currency:'EUR',value:6.9},shippingDestination:{addressCountry:'FR'}}};
 const make=o=>uniPage()+'<script type="application/ld+json">'+JSON.stringify({'@type':'Product','@id':new URL(unipop.url).pathname+'#product',name:unipop.pageTitle,offers:o})+'</script><form method="post" action="/cart/add" id="product_form_'+unipop.sku+'"><input type="hidden" name="id" value="'+unipop.onlineVariant+'"></form>';
 assert.equal(inspectChainOnline(make(offer),unipop).totalCents,1489);
 assert.equal(inspectChainOnline(make({...offer,seller:{name:'Tiers'}}),unipop).status,'unknown');
 assert.equal(inspectChainOnline(make({...offer,shippingDetails:undefined}),unipop).status,'unknown');
 assert.equal(inspectChainOnline(make(offer).replace('value="'+unipop.onlineVariant+'"','value="1"'),unipop).status,'unknown');
});
