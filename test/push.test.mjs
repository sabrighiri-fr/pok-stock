import test from "node:test";
import assert from "node:assert/strict";
import { equal, hash, validSubscription, pushReady } from "../lib/push.mjs";
import scan from "../netlify/functions/scan.mjs";
import push from "../netlify/functions/push.mjs";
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
test("missing environment is disabled and never collects or sends",async()=>{
  assert.equal(pushReady(),false);
  assert.deepEqual(await (await scan(new Request("https://example.com"),{})).json(),{status:"disabled"});
  assert.deepEqual(await (await push(new Request("https://example.com/api/push"),{})).json(),{ready:false,publicKey:null});
});
