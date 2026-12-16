import { store, read, json } from "../../lib/storage.mjs";
import { freshRows } from "../../lib/stock.mjs";
import { env } from "../../lib/push.mjs";
export default async (req, context) => {
  if (req.method !== "GET") return json({error:"Méthode refusée"},405);
  const enabled = env("STOCK_MONITOR_ENABLED") === "true";
  if(!enabled)return json({enabled:false,checkedAt:null,sourcesConfigured:0,rows:[],status:"disabled"});
  try {
    const snapshot = await read(store(context),"snapshot");
    return json({
      enabled, checkedAt:snapshot?.checkedAt ?? null,
      sourcesConfigured:snapshot?.sourcesConfigured ?? 0,
      rows:enabled ? freshRows(snapshot?.rows ?? []) : [],
      status:enabled ? (snapshot?.status ?? "pending") : "disabled"
    });
  } catch { return json({enabled:false,checkedAt:null,sourcesConfigured:0,rows:[],status:"unavailable"},503); }
};
export const config = {path:"/api/stock",method:"GET"};
