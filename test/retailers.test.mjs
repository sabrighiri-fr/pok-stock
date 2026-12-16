import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const ctx={};
runInNewContext(readFileSync(new URL('../public/retailers.js',import.meta.url),'utf8'),ctx);
const d=ctx.PokeStockDirectory;
test('all requested major retailers and expanded directory',()=>{
 for(const name of ['Intermarché','Carrefour','JouéClub','La Grande Récré','E.Leclerc','Auchan','Smyths Toys','Monoprix','Cdiscount'])assert.ok(d.retailers.some(r=>r.name===name),name);
 assert.equal(d.retailers.length,22);
 assert.equal(new Set(d.retailers.map(r=>r.name)).size,22);
 assert.ok(d.retailers.every(r=>new URL(r.url).protocol==='https:'&&d.groups.includes(r.group)));
});
test('search ignores accents, spaces, and common spelling variations',()=>{
 for(const [query,name] of [['jouer club','JouéClub'],['grande recree','La Grande Récré'],['intermarche','Intermarché'],['espace culturel','E.Leclerc'],['super u','Super U / Hyper U / U Express']])assert.ok(d.search(query).some(r=>r.name===name),query);
});
