import { getStore } from "@netlify/blobs";
// Isolate preview deployments from production personal state.
export const store = context => getStore({name: "pokestock-" + (context?.deploy?.context === "production" ? "production" : "preview-" + (context?.deploy?.id || "local").slice(0,32)), consistency: "strong"});
export const read = (s,key) => s.get(key,{type:"json"});
export const json = (body,status=200) => Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
