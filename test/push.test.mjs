import test from "node:test";
import assert from "node:assert/strict";
import { equal, hash, validSubscription, pushReady, initializePushKeys, validPairingCode } from "../lib/push.mjs";
import scan from "../lib/scan.mjs";
import { createPushHandler } from "../netlify/functions/push.mjs";
const subscription = {endpoint:"https://fcm.googleapis.com/fcm/send/testing",keys:{p256dh:"A".repeat(87),auth:"A".repeat(22)}};
test("push subscriptions accept real provider hosts, not arbitrary outbound URLs",()=>{
  assert.equal(validSubscription(subscription),true);
  assert.equal(validSubscription({...subscription,endpoint:"https://fcm.googleapis.com.attacker.example/"}),false);
  assert.equal(validSubscription({...subscription,endpoint:"https://127.0.0.1/"}),false);
  assert.equal(validSubscription({...subscription,endpoint:"http://fcm.googleapis.com/"}),false);
  assert.equal(validSubscription({...subscription,keys:{auth:"x",p256dh:"x"}}),false);
});
test("personal pairing token comparison",()=>{
  assert.equal(equal("same","same"),true);
  assert.equal(equal("",""),false);
  assert.equal(equal("test","other"),false);
  assert.equal(hash("secret").length,64);
});
test("explicitly disabled monitor never collects or sends",async()=>{
  assert.equal(pushReady(),false);
  globalThis.Netlify={env:{get:k=>k==="STOCK_MONITOR_ENABLED"?"false":undefined}};
  try {assert.deepEqual(await (await scan(new Request("https://example.com"),{})).json(),{status:"disabled"});} finally {delete globalThis.Netlify;}
  const disabled=createPushHandler({available:()=>false});
  assert.deepEqual(await (await disabled(new Request("https://example.com/api/push"),{})).json(),{ready:false,publicKey:null});
});

test("only owner code initializes one private VAPID pair, never exposes private key",async()=>{
  const code="fixture-only-not-the-owner-code";
  const verifier=hash(code);
  const items=new Map();
  const storage={
    get:async k=>items.get(k)??null,
    setJSON:async(k,v,o)=>{if(o?.onlyIfNew&&items.has(k))return {modified:false};items.set(k,v);return {modified:true}},
    delete:async k=>{items.delete(k)}
  };
  let opens=0,sends=0,generated=0;
  const handler=createPushHandler({
    openStore:()=>{opens++;return storage},
    verify:c=>validPairingCode(c,verifier),
    initialize:(st,c)=>initializePushKeys(st,c,{verifier,generate:()=>{generated++;return {publicKey:"fixture-public",privateKey:"fixture-private"}}}),
    send:async(s,data,keys)=>{sends++;assert.equal(keys.privateKey,"fixture-private");assert.equal(data.title,"PokéStock activé")}
  });
  const url="https://example.com/api/push";
  const post=b=>new Request(url,{method:"POST",headers:{origin:"https://example.com","content-type":"application/json"},body:JSON.stringify(b)});
  const denied=await handler(post({action:"setup",pairingCode:"wrong"}),{});
  assert.equal(denied.status,403);
  assert.equal(opens,0);
  assert.deepEqual(await (await handler(new Request(url),{})).json(),{ready:true,publicKey:null,needsSetup:true});
  for(let i=0;i<2;i++){
    const response=await handler(post({action:"setup",pairingCode:code}),{});
    assert.equal(response.status,200);
    assert.deepEqual(await response.json(),{ready:true,publicKey:"fixture-public",needsSetup:false});
  }
  assert.equal(generated,1);
  assert.equal(items.get("push-vapid").privateKey,"fixture-private");
  const registration=await handler(post({pairingCode:code,subscription,prefs:{city:"Morteau"}}),{});
  assert.equal(registration.status,200);
  const data=await registration.json();
  assert.ok(data.deviceToken.length>32);
  assert.equal(sends,1);
  assert.equal(items.get("device").tokenHash,hash(data.deviceToken));
  const status=await (await handler(new Request(url),{})).json();
  assert.deepEqual(status,{ready:true,publicKey:"fixture-public",needsSetup:false});
  assert.equal(status.privateKey,undefined);
});
test("cross-origin push enrollment is refused",async()=>{
  const handler=createPushHandler({openStore:()=>{throw Error("must not access storage")}});
  const response=await handler(new Request("https://example.com/api/push",{method:"POST",headers:{origin:"https://other.example"},body:"{}"}),{});
  assert.equal(response.status,403);
});
