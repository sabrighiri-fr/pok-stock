/* Répertoire de sites marchands : la présence d'un site ici n'est PAS un état de stock. */
(() => {
  const groups = ['Grande distribution','Jouets','Culture & loisirs','Boutiques TCG','Vente en ligne'];
  const entry = (name,group,url,aliases='',note='') => ({name,group,url,aliases,note});
  const retailers = [
    entry('Intermarché',groups[0],'https://www.intermarche.com/rayons/jouets-de-noel/albums-et-cartes-a-collectionner/18008','intermarche inter'),
    entry('Carrefour',groups[0],'https://www.carrefour.fr/','carrefour market express contact city'),
    entry('E.Leclerc',groups[0],'https://www.e.leclerc/','leclerc espace culturel centre leclerc'),
    entry('Super U / Hyper U / U Express',groups[0],'https://www.coursesu.com/c/maison-et-loisirs/pokemon','magasins u systeme u'),
    entry('Auchan',groups[0],'https://www.auchan.fr/jouets-jeux-video-loisirs/jeux-jouets/jeu-de-societe/cartes-strategiques/ca-7013358'),
    entry('Monoprix',groups[0],'https://www.monoprix.fr/'),
    entry('JouéClub',groups[1],'https://www.joueclub.fr/contenu/les-cartes-pokemon.html','joue club jouer club jouet club'),
    entry('La Grande Récré',groups[1],'https://www.lagranderecre.fr/cartes-a-collectionner-pokemon.html','grande recre grande recree'),
    entry('King Jouet',groups[1],'https://www.king-jouet.com/jeux-jouets/all-pokemon-asmodee/marque-asmodee/page1.htm','king jouets'),
    entry('Smyths Toys',groups[1],'https://www.smythstoys.com/fr/fr-fr/jouets/jeux-de-societe-et-puzzles/cartes-a-collectionner/cartes-pokemon/c/SM1301061101','smyths toys rus picwictoys'),
    entry('Fnac',groups[2],'https://www.fnac.com/'),
    entry('Cultura',groups[2],'https://www.cultura.com/'),
    entry('Micromania',groups[2],'https://www.micromania.fr/','micromania zing'),
    entry('Philibert',groups[3],'https://www.philibertnet.com/fr/212-pokemon'),
    entry('Playin',groups[3],'https://www.play-in.com/','play-in magic bazar'),
    entry('UltraJeux',groups[3],'https://www.ultrajeux.com/cat-0-4-15-pokemon-booster-francais.html','ultra jeux'),
    entry('Le Temple du Jeu',groups[3],'https://www.letempledujeu.fr/rubrique17.html','temple du jeu','Disponibilités par boutique pour les références suivies'),
    entry('UNIPOP',groups[3],'https://uni-pop.fr/','uni pop la défense châtelet','Deux boutiques en Île-de-France'),
    entry('Le Coin des Barons',groups[3],'https://lecoindesbarons.com/nos-boutiques/'),
    entry('Ça joue !',groups[3],'https://www.morteau-cadeaux.fr/magasin/ca-joue','ca joue morteau','Morteau · stock à demander sur place'),
    entry('Aux Trois Koalas',groups[3],'https://www.auxtroiskoalas.fr/shop','maiche','Maîche · retrait sur rendez-vous, pas de magasin ouvert'),
    entry('Amazon',groups[4],'https://www.amazon.fr/','','Offres du vendeur officiel ; tiers uniquement à prix total identique'),
    entry('Cdiscount',groups[4],'https://www.cdiscount.com/','','Offres du vendeur officiel ; tiers uniquement à prix total identique'),
    entry('Pokémon Center',groups[4],'https://www.pokemoncenter.com/','pokemon centre','Boutique officielle · livraison en France à vérifier')
  ];
  const normalize = value => String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const search = query => {const needle=normalize(query);return retailers.filter(r=>!needle||normalize(`${r.name} ${r.aliases} ${r.group} ${r.note}`).includes(needle));};
  globalThis.PokeStockDirectory=Object.freeze({groups:Object.freeze(groups),retailers:Object.freeze(retailers.map(Object.freeze)),normalize,search});
})();
