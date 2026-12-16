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
    imageUrl:'https://cdn.auchan.fr/media/A0220240410000592669PRIMARY_0x0/B2CD/?width=2048&height=2048&fit=pad&format=rw&quality=75',
    url:'https://www.auchan.fr/pokemon-cartes-pokemon-lunch-box-coffre-aux-tresors/pr-C1802933',publicUrl:'https://www.auchan.fr/pokemon-cartes-pokemon-lunch-box-coffre-aux-tresors/pr-C1802933',checkRobots:true,timeoutMs:3500
  },
  {
    kind:'lgr-page',scope:'online',retailer:'La Grande Récré',seller:'La Grande Récré',id:'lgr-909342',sku:'909342',product:'Coffret Pokémon Carchacrok EX de Cynthia',category:'Coffret',
    imageUrl:'https://lagranderecre-lagranderecre-fr-storage.omn.proximis.com/Imagestorage/imagesSynchro/0/0/0e08e16489274ee6745040a328488533696e3d12_909342-1.jpeg',
    url:'https://www.lagranderecre.fr/jeux-de-societe/cartes-a-collectionner/coffret-pokemon-carchacrok-ex-de-cynthia.html',publicUrl:'https://www.lagranderecre.fr/jeux-de-societe/cartes-a-collectionner/coffret-pokemon-carchacrok-ex-de-cynthia.html',checkRobots:true,timeoutMs:3500
  },
  {
    kind:'cultura-page',scope:'online',retailer:'Cultura',seller:'Cultura',id:'cultura-12768529',sku:'12768529',product:'Portfolio et booster Pokémon – Équilibre parfait',category:'Booster',
    imageUrl:'https://cdn.cultura.com/media/pim/12768529_15555269',
    url:'https://www.cultura.com/p-portfolio-booster-pokemon-equilibre-parfait-modele-aleatoire-vendu-a-l-unite-12768529.html',publicUrl:'https://www.cultura.com/p-portfolio-booster-pokemon-equilibre-parfait-modele-aleatoire-vendu-a-l-unite-12768529.html',checkRobots:true,timeoutMs:3500
  },
  {
    kind:'cultura-page',scope:'online',retailer:'Cultura',seller:'Cultura',id:'cultura-12169595',sku:'12169595',product:'Coffret premium avec figurine Pokémon – Évolutions prismatiques',category:'Coffret',
    imageUrl:'https://cdn.cultura.com/media/pim/12169595_10g816rp_1',
    url:'https://www.cultura.com/p-coffret-premium-avec-figurine-pokemon-ecarlate-et-violet-evolutions-prismatiques-12169595.html',publicUrl:'https://www.cultura.com/p-coffret-premium-avec-figurine-pokemon-ecarlate-et-violet-evolutions-prismatiques-12169595.html',checkRobots:true,timeoutMs:3500
  },
  {
    kind:'jsonld',scope:'online',retailer:'Le Coin des Barons',seller:'Le Coin Des Barons',id:'barons-me06-booster',sku:'TCG-POK-BST-00000083',product:'Booster Pokémon ME06 – Règne Delta (FR)',category:'Booster',
    url:'https://lecoindesbarons.com/tradingcard-game/cartes-pokemon/booster-pokemon/pokemon-booster-regne-delta-me06-en-francais/',publicUrl:'https://lecoindesbarons.com/tradingcard-game/cartes-pokemon/booster-pokemon/pokemon-booster-regne-delta-me06-en-francais/',checkRobots:true,timeoutMs:3500
  },
  {
    kind:'jsonld',scope:'online',retailer:'Le Coin des Barons',seller:'Le Coin Des Barons',id:'barons-30-bundle',sku:'TCG-POK-BND-00000056',product:'Bundle Pokémon 30e anniversaire – 6 boosters (FR)',category:'Bundle',
    imageUrl:'https://lecoindesbarons.com/wp-content/uploads/2026/09/Pokemon-–-Bundle-–-30e-Anniversaire-–-6-Boosters-–-en-francais.png',
    url:'https://lecoindesbarons.com/tradingcard-game/cartes-pokemon/bundle-pokemon/pokemon-bundle-30e-anniversaire-6-boosters-en-francais/',publicUrl:'https://lecoindesbarons.com/tradingcard-game/cartes-pokemon/bundle-pokemon/pokemon-bundle-30e-anniversaire-6-boosters-en-francais/',checkRobots:true,timeoutMs:3500
  }
];
// Explicit env configuration replaces this eight-reference public pilot.
export function monitorConfig() {
  const enabled=env('STOCK_MONITOR_ENABLED')!=='false';
  if(!enabled)return {enabled:false,sources:[]};
  const configured=env('STOCK_SOURCES_JSON');
  return {enabled:true,sources:sourcesFrom(configured || JSON.stringify(defaultSources))};
}
