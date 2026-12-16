import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import webpush from "web-push";
import { OWNER_PAIRING_VERIFIER } from "./push-config.mjs";
export const env = key => globalThis.Netlify?.env?.get(key);
export function equal(a,b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const h = s => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(a), h(b));
}
export const hash = s => createHash("sha256").update(s).digest("hex");
export const token = () => randomBytes(32).toString("base64url");
export function validSubscription(sub) {
  try {
    const u = new URL(sub.endpoint);
    const host = u.hostname;
    const trusted = host === "fcm.googleapis.com" || host === "updates.push.services.mozilla.com" ||
      host === "web.push.apple.com" || host.endsWith(".push.apple.com") ||
      host === "push.services.mozilla.com" || host.endsWith(".push.services.mozilla.com");
    return u.protocol === "https:" && !u.port && !u.username && !u.password && trusted &&
      sub.endpoint.length <= 2048 &&
      typeof sub.keys?.p256dh === "string" && /^[A-Za-z0-9_-]{80,100}$/.test(sub.keys.p256dh) &&
      typeof sub.keys?.auth === "string" && /^[A-Za-z0-9_-]{20,30}$/.test(sub.keys.auth);
  } catch { return false; }
}
const KEY_NAME = "push-vapid"; // private site-scoped Blob, never served by a function
const SUBJECT = "https://playful-dolphin-03984d.netlify.app/";
export function environmentKeys() {
  const keys={publicKey:env("PUSH_VAPID_PUBLIC"),privateKey:env("PUSH_VAPID_PRIVATE"),subject:env("PUSH_VAPID_SUBJECT")};
  return keys.publicKey&&keys.privateKey&&keys.subject&&env("PUSH_PAIRING_CODE") ? keys:null;
}
export function pushReady() {return Boolean(environmentKeys());}
export function validPairingCode(code,verifier=OWNER_PAIRING_VERIFIER) {
  if(typeof code!=="string"||code.length>128||!code)return false;
  const configured=environmentKeys();
  if(configured)return equal(code,env("PUSH_PAIRING_CODE"));
  // The verifier may be public, but the code is a random 192-bit secret.
  return /^[a-f0-9]{64}$/.test(verifier)&&equal(hash(code),verifier);
}
export function pairingAvailable() {return Boolean(environmentKeys()||/^[a-f0-9]{64}$/.test(OWNER_PAIRING_VERIFIER));}
export async function loadPushKeys(storage) {
  const configured=environmentKeys();
  if(configured)return configured;
  return (await storage.get(KEY_NAME,{type:"json"})) ?? null;
}
export async function initializePushKeys(storage,code,{verifier=OWNER_PAIRING_VERIFIER,generate=webpush.generateVAPIDKeys}={}) {
  if(!validPairingCode(code,verifier))return null;
  const existing=await loadPushKeys(storage);
  if(existing)return existing;
  const keys={...generate(),subject:SUBJECT};
  // Atomic create. If two authorized requests race, both use the same stored pair.
  await storage.setJSON(KEY_NAME,keys,{onlyIfNew:true});
  const stored=await loadPushKeys(storage);
  if(!stored)throw Error("La configuration n’a pas pu être enregistrée");
  return stored;
}
export async function sendPush(subscription,data,keys) {
  if(!keys?.publicKey||!keys?.privateKey||!keys?.subject)throw Error("Notifications non configurées");
  await webpush.sendNotification(subscription,JSON.stringify(data),{
    TTL:300,timeout:5000,
    vapidDetails:{subject:keys.subject,publicKey:keys.publicKey,privateKey:keys.privateKey}
  });
}
