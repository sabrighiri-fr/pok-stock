import { sourcesFrom } from './stock.mjs';
import { env } from './push.mjs';
const base = {
  kind:'jsonld', scope:'online', retailer:'King Jouet', seller:'King Jouet France',
  checkRobots:true, timeoutMs:3500
};
// Public product URLs only. No account, private API or credential.
const product = (sku, name, category, slug) => {
  const url=`https://www.king-jouet.com/jeu-jouet/jeux-societes/cartes-a-collectionner/ref-${sku}-${slug}.htm`;
  return {...base,id:`king-jouet-${sku}`,sku,product:name,category,url,publicUrl:url};
};
export const defaultSources = [
  product('1007735','Coffret Pokémon – Collection Premium Méga-Amphinobi-ex','Coffret','coffret-pokemon-collection-premium-mega-amphinobi-ex'),
  product('1007706','Classeur Pokémon et booster ME05 Nuit noire','Booster','classeur-pokemon-et-booster-me05-nuit-noire')
];
// Explicit env configuration replaces this initial public two-product pilot.
export function monitorConfig() {
  const enabled=env('STOCK_MONITOR_ENABLED')!=='false';
  if(!enabled)return {enabled:false,sources:[]};
  const configured=env('STOCK_SOURCES_JSON');
  return {enabled:true,sources:sourcesFrom(configured || JSON.stringify(defaultSources))};
}
