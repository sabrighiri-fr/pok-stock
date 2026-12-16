import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import webpush from "web-push";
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
export function pushReady() {
  return Boolean(env("PUSH_VAPID_PUBLIC") && env("PUSH_VAPID_PRIVATE") && env("PUSH_VAPID_SUBJECT") && env("PUSH_PAIRING_CODE"));
}
export async function sendPush(subscription, data) {
  await webpush.sendNotification(subscription, JSON.stringify(data), {
    TTL: 300, timeout: 5000,
    vapidDetails: {
      subject: env("PUSH_VAPID_SUBJECT"), publicKey: env("PUSH_VAPID_PUBLIC"), privateKey: env("PUSH_VAPID_PRIVATE")
    }
  });
}
