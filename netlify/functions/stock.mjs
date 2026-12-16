import { store, read, json } from "../../lib/storage.mjs";
import { freshRows } from "../../lib/stock.mjs";
import { monitorConfig } from "../../lib/source-config.mjs";
export default async (req, context) => {
  if (req.method !== "GET") return json({error:"Méthode refusée"},405);
  let config;try{config=monitorConfig();}catch{return json({enabled:false,checkedAt:null,sourcesConfigured:0,rows:[],status:"invalid_configuration"},503);}
  const {enabled,sources}=config;
  if(!enabled)return json({enabled:false,checkedAt:null,sourcesConfigured:0,rows:[],status:"disabled"});
  try {
    const snapshot = await read(store(context),"snapshot");
    return json({
      enabled, checkedAt:snapshot?.checkedAt ?? null,
      sourcesConfigured:snapshot?.sourcesConfigured ?? sources.length,
      rows:enabled ? freshRows(snapshot?.rows ?? []) : [],
      events:enabled ? (snapshot?.events ?? []) : [],
      status:enabled ? (snapshot?.status ?? "pending") : "disabled"
    });
  } catch { return json({enabled:false,checkedAt:null,sourcesConfigured:0,rows:[],status:"unavailable"},503); }
};
export const config = {path:"/api/stock",method:"GET"};
