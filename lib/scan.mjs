import { updateHistory } from "./history.mjs";
import { nextAlertState, alertKey } from "./stock.mjs";
import { monitorConfig } from "./source-config.mjs";
import { collectWithPolicy } from "./policy.mjs";
import { store, read, json } from "./storage.mjs";
import { loadPushKeys, sendPush } from "./push.mjs";
export default async (req, context) => {
  const checkedAt = new Date().toISOString();
  let sources;
  try { const config=monitorConfig(); if(!config.enabled)return json({status:"disabled"}); sources=config.sources; }
  catch {
    await store(context).setJSON("snapshot",{checkedAt,sourcesConfigured:0,rows:[],status:"invalid_configuration"});
    return json({status:"invalid_configuration"},500);
  }
  const storage=store(context);
  const previousPolicy = await read(storage,"source-policy") || {};
  const collected=await collectWithPolicy(sources,previousPolicy);
  const policy=collected.policy;
  const previousSnapshot=await read(storage,"snapshot");
  const {rows,events,observations}=updateHistory(previousSnapshot,collected.rows);
  if(JSON.stringify(previousPolicy)!==JSON.stringify(policy))await storage.setJSON("source-policy",policy);
  await storage.setJSON("snapshot",{checkedAt,sourcesConfigured:sources.length,rows,events,observations,status:sources.length?(rows.every(r=>r.status==='unknown')?'unverified':'ok'):"no_sources"});
  const registration = await read(storage,"device");
  const pushKeys=registration?await loadPushKeys(storage):null;
  if (registration && pushKeys) {
    const previous = await read(storage,"alerts") || {};
    const state = nextAlertState(previous.deviceHash === registration.tokenHash ? previous.notified : [], rows, registration.prefs);
    if (state.eligible.length) {
      const first=state.eligible[0];
      try {
        await sendPush(registration.subscription,{
          title:first.status==="pre_order"?"PokéStock — précommande ouverte":"PokéStock — disponibilité confirmée",
          body:first.product+" · "+first.retailer+" · "+(first.scope==="store"?first.store+" ("+first.city+")":"en ligne")+
            (Number.isSafeInteger(first.quantity)?" · "+first.quantity+" unité(s)":"") + (first.thirdParty?" · "+first.seller+" (prix égal)":"") +
            (state.eligible.length>1?" · +"+(state.eligible.length-1)+" autre(s)":""),
          url:"./?page=alerts&stock="+encodeURIComponent(first.id),tag:"pokestock-stock"
        },pushKeys);
        state.eligible.forEach(r=>state.notified.add(alertKey(r)));
      } catch(error) {
        if ([404,410].includes(error.statusCode)) {
          const latest=await read(storage,"device");
          if (latest?.tokenHash===registration.tokenHash) await storage.delete("device");
        } else console.warn("Notification non remise, nouvel essai au prochain passage");
      }
    }
    await storage.setJSON("alerts",{deviceHash:registration.tokenHash,notified:[...state.notified]});
  }
  return json({status:"ok",count:rows.length});
};

