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
  product('1007706','Classeur Pokémon et booster ME05 Nuit noire','Booster','classeur-pokemon-et-booster-me05-nuit-noire'),
  {
    kind:'auchan-page',scope:'online',retailer:'Auchan',seller:'Auchan',id:'auchan-C1802933',sku:'C1802933',product:'Cartes Pokémon Lunch Box – Coffre aux trésors',category:'Coffret',
    url:'https://www.auchan.fr/pokemon-cartes-pokemon-lunch-box-coffre-aux-tresors/pr-C1802933',publicUrl:'https://www.auchan.fr/pokemon-cartes-pokemon-lunch-box-coffre-aux-tresors/pr-C1802933',checkRobots:true,timeoutMs:3500
  },
  {
    kind:'lgr-page',scope:'online',retailer:'La Grande Récré',seller:'La Grande Récré',id:'lgr-909342',sku:'909342',product:'Coffret Pokémon Carchacrok EX de Cynthia',category:'Coffret',
    url:'https://www.lagranderecre.fr/jeux-de-societe/cartes-a-collectionner/coffret-pokemon-carchacrok-ex-de-cynthia.html',publicUrl:'https://www.lagranderecre.fr/jeux-de-societe/cartes-a-collectionner/coffret-pokemon-carchacrok-ex-de-cynthia.html',checkRobots:true,timeoutMs:3500
  }
];
// Explicit env configuration replaces this four-reference public pilot.
export function monitorConfig() {
  const enabled=env('STOCK_MONITOR_ENABLED')!=='false';
  if(!enabled)return {enabled:false,sources:[]};
  const configured=env('STOCK_SOURCES_JSON');
  return {enabled:true,sources:sourcesFrom(configured || JSON.stringify(defaultSources))};
}
