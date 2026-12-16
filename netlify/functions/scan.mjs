import { collectAll, nextAlertState, sourcesFrom } from "../../lib/stock.mjs";
import { store, read, json } from "../../lib/storage.mjs";
import { env, pushReady, sendPush } from "../../lib/push.mjs";
export default async (req, context) => {
  // Do not fetch a merchant or send an alert until explicitly enabled by the owner.
  if (env("STOCK_MONITOR_ENABLED") !== "true") return json({status:"disabled"});
  const storage = store(context);
  const checkedAt = new Date().toISOString();
  let sources;
  try { sources = sourcesFrom(env("STOCK_SOURCES_JSON")); }
  catch {
    await storage.setJSON("snapshot",{checkedAt,sourcesConfigured:0,rows:[],status:"invalid_configuration"});
    return json({status:"invalid_configuration"},500);
  }
  const rows = await collectAll(sources);
  await storage.setJSON("snapshot",{checkedAt,sourcesConfigured:sources.length,rows,status:sources.length?"ok":"no_sources"});
  const registration = await read(storage,"device");
  if (registration && pushReady()) {
    const previous = await read(storage,"alerts") || {};
    const state = nextAlertState(previous.deviceHash === registration.tokenHash ? previous.notified : [], rows, registration.prefs);
    if (state.eligible.length) {
      const first=state.eligible[0];
      try {
        await sendPush(registration.subscription,{
          title:"PokéStock — disponibilité confirmée",
          body:first.product+" · "+first.retailer+" · "+(first.scope==="store"?first.store+" ("+first.city+")":"en ligne")+
            (first.thirdParty?" · "+first.seller+" (prix égal)":"") +
            (state.eligible.length>1?" · +"+(state.eligible.length-1)+" autre(s)":""),
          url:"./?page=alerts",tag:"pokestock-stock"
        });
        state.eligible.forEach(r=>state.notified.add(r.id));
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
// 12 scans per hour, in UTC, independent of the phone. Publication requires cost consent.
export const config = {schedule:"*/5 * * * *"};
