import test from 'node:test';
import assert from 'node:assert/strict';
import { collectWithPolicy } from '../lib/policy.mjs';
import { defaultSources, monitorConfig } from '../lib/source-config.mjs';
import { inspectJsonLd } from '../lib/stock.mjs';
const now=Date.parse('2026-12-16T14:10:00Z');
const [a,b]=defaultSources;
const robot=txt=>new Response(txt,{headers:{'Content-Type':'text/plain'}});
const page=(s,availability='InStock')=>`<script type="application/ld+json">${JSON.stringify({'@type':'Product',sku:s.sku,offers:{'@type':'Offer',price:19.99,priceCurrency:'EUR',availability,seller:{name:s.seller}}})}</script>`;
test('pilot targets two exact online references, not physical shops',()=>{
 assert.equal(monitorConfig().sources.length,2);
 const row=inspectJsonLd(page(b),b);
 assert.equal(row.status,'in_stock');assert.equal(row.seller,b.seller);assert.equal(row.itemPriceCents,1999);assert.equal(row.totalCents,null);
});
test('robots disallow stops collection completely',async()=>{
 const calls=[];
 const {rows}=await collectWithPolicy([a,b],{},async url=>{calls.push(url);return robot('User-agent: *\nDisallow: /jeu-jouet/');},now);
 assert.equal(calls.length,1);assert.equal(rows.every(r=>r.status==='unknown'),true);
});
test('explicit refusal stops the origin and subsequent scans',async()=>{
 const calls=[];
 const first=await collectWithPolicy([a,b],{},async url=>{calls.push(url);return url.endsWith('/robots.txt')?robot('User-agent: *\nAllow: /'):new Response('Forbidden',{status:403});},now);
 assert.equal(calls.length,2);assert.equal(first.rows.every(r=>r.status==='unknown'),true);
 await collectWithPolicy([a,b],first.policy,async()=>{throw Error('must not fetch')},now+300000);
 assert.equal(first.policy[new URL(a.url).origin].blocked,true);
});
test('online official data collected; cached robots reused and stale merchant data rejected',async()=>{
 const calls=[];
 const get=async url=>{calls.push(url);return url.endsWith('/robots.txt')?robot('User-agent: *\nAllow: /'):new Response(page(url===a.url?a:b),{headers:{age:url===a.url?'901':'0'}});};
 const first=await collectWithPolicy([a,b],{},get,now);
 assert.equal(first.rows[0].status,'unknown');assert.equal(first.policy[new URL(a.url).origin].pauseUntil>now,true);assert.equal(calls.length,2);
 const second=await collectWithPolicy([a,b],first.policy,async url=>{calls.push(url);return new Response(page(url===a.url?a:b))},now+3600001);
 assert.equal(second.rows.every(r=>r.status==='in_stock'),true);assert.equal(calls.length,4);
});
