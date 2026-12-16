import { store, read, json } from "../../lib/storage.mjs";
import { env, equal, hash, validSubscription, token, pushReady, sendPush } from "../../lib/push.mjs";
const categories = ["ETB","Display","Booster","Coffret","Collection","Accessoire","Autre"];
const prefs = value => ({
  city: typeof value?.city==="string" ? value.city.trim().slice(0,80) : "",
  categories: Array.isArray(value?.categories)?[...new Set(value.categories.filter(v=>categories.includes(v)))]:[]
});
export default async (req, context) => {
  if (req.method === "GET") return json({ready:pushReady(),publicKey:pushReady()?env("PUSH_VAPID_PUBLIC"):null});
  if (!pushReady()) return json({error:"Notifications non configurées sur le serveur"},503);
  if (!["POST","PATCH","DELETE"].includes(req.method)) return json({error:"Méthode refusée"},405);
  if (req.headers.get("origin") !== new URL(req.url).origin) return json({error:"Origine refusée"},403);
  let body;
  try {
    const raw=await req.text(); if(raw.length>9000)return json({error:"Requête trop grande"},413);
    body=JSON.parse(raw);
  } catch {return json({error:"Requête invalide"},400);}
  const storage=store(context);
  const current=await read(storage,"device");
  if(req.method==="POST") {
    if(!equal(body?.pairingCode,env("PUSH_PAIRING_CODE")))return json({error:"Code personnel incorrect"},403);
    if(!validSubscription(body?.subscription))return json({error:"Abonnement push invalide"},400);
    const deviceToken=token();
    const registration={tokenHash:hash(deviceToken),subscription:body.subscription,prefs:prefs(body.prefs)};
    try { await sendPush(registration.subscription,{title:"PokéStock activé",body:"Cet appareil est prêt à recevoir les alertes vérifiées.",url:"./?page=alerts",tag:"pokestock-test"}); }
    catch {return json({error:"Le test de notification a échoué"},502);}
    await storage.setJSON("device",registration);
    return json({deviceToken});
  }
  if(!current||typeof body?.deviceToken!=="string"||!equal(hash(body.deviceToken),current.tokenHash))return json({error:"Appareil non associé"},403);
  if(req.method==="DELETE"){await storage.delete("device");return json({ok:true});}
  await storage.setJSON("device",{...current,prefs:prefs(body.prefs)});
  return json({ok:true});
};
export const config = {path:"/api/push",method:["GET","POST","PATCH","DELETE"],rateLimit:{action:"rate_limit",aggregateBy:"ip",windowLimit:10,windowSize:60}};
