import { store, read, json } from "../../lib/storage.mjs";
import { equal, hash, validSubscription, token, pairingAvailable, validPairingCode, loadPushKeys, initializePushKeys, sendPush } from "../../lib/push.mjs";
const categories = ["ETB","Display","Booster","Coffret","Collection","Accessoire","Autre"];
const prefs = value => ({
  city: typeof value?.city==="string" ? value.city.trim().slice(0,80) : "",
  categories: Array.isArray(value?.categories)?[...new Set(value.categories.filter(v=>categories.includes(v)))]:[]
});
export function createPushHandler({openStore=store,send=sendPush,verify=validPairingCode,initialize=initializePushKeys,available=pairingAvailable}={}) {
  return async (req,context)=>{
    if(!available())return json({ready:false,publicKey:null},503);
    if(!["GET","POST","PATCH","DELETE"].includes(req.method))return json({error:"Méthode refusée"},405);
    if(req.method!=="GET"&&req.headers.get("origin")!==new URL(req.url).origin)return json({error:"Origine refusée"},403);
    let body;
    if(req.method!=="GET"){
      try{const raw=await req.text();if(raw.length>9000)return json({error:"Requête trop grande"},413);body=JSON.parse(raw);}
      catch{return json({error:"Requête invalide"},400);}
      // Validate before touching storage: unauthenticated callers cannot provision keys.
      if(req.method==="POST"&&!verify(body?.pairingCode))return json({error:"Code personnel incorrect"},403);
    }
    try{
      const storage=openStore(context);
      if(req.method==="GET"){
        const keys=await loadPushKeys(storage);
        return json({ready:true,publicKey:keys?.publicKey??null,needsSetup:!keys});
      }
      if(req.method==="POST"){
        if(body?.action==="setup"){
          const keys=await initialize(storage,body.pairingCode);
          if(!keys)return json({error:"Code personnel incorrect"},403);
          // Never send the private key back to the browser.
          return json({ready:true,publicKey:keys.publicKey,needsSetup:false});
        }
        const keys=await loadPushKeys(storage);
        if(!keys)return json({error:"Initialise d’abord les notifications"},409);
        if(!validSubscription(body?.subscription))return json({error:"Abonnement push invalide"},400);
        const deviceToken=token();
        const registration={tokenHash:hash(deviceToken),subscription:body.subscription,prefs:prefs(body.prefs)};
        try{await send(registration.subscription,{title:"PokéStock activé",body:"Cet appareil est prêt à recevoir les alertes vérifiées.",url:"./?page=alerts",tag:"pokestock-test"},keys);}
        catch{return json({error:"Le test de notification a échoué"},502);}
        await storage.setJSON("device",registration);
        return json({deviceToken});
      }
      const current=await read(storage,"device");
      if(!current||typeof body?.deviceToken!=="string"||!equal(hash(body.deviceToken),current.tokenHash))return json({error:"Appareil non associé"},403);
      if(req.method==="DELETE"){await storage.delete("device");return json({ok:true});}
      await storage.setJSON("device",{...current,prefs:prefs(body.prefs)});
      return json({ok:true});
    }catch{
      return json({error:"Stockage des notifications indisponible"},503);
    }
  };
}
export default createPushHandler();
export const config={path:"/api/push",method:["GET","POST","PATCH","DELETE"],rateLimit:{action:"rate_limit",aggregateBy:"ip",windowLimit:10,windowSize:60}};
