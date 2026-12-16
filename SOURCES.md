# Validation des sources marchandes — 16 décembre 2026

Les tests ci-dessous ont été réalisés une seule fois (lecture publique), pas à intervalles réguliers. Ils ne constituent pas une confirmation de stock et ne sont pas inclus dans le cron.

| Source | Résultat observé | Décision |
|---|---|---|
| Fnac — [Coffret Dresseur d'Elite Évolutions Prismatiques](https://www.fnac.com/Cartes-a-collectionner-Pokemon-Coffret-Dresseur-d-Elite-EV08-5-Ecarlate-et-Violet-Evolutions-prismatiques/a21027749/w-4?oref=1f966102-290e-d839-1958-787874b2c8e2) | La requête publique du collecteur a répondu HTTP 403. La [FAQ officielle](https://www.fnac.com/aide?question=comment-verifier-la-disponibilite-d-un-produit-en-magasin) exige de sélectionner le magasin sur la fiche du produit. | Non connecté, aucun contournement. Chercher une source de stock de point de vente autorisée. |
| Cultura — [Coffret premium avec figurine Évolutions Prismatiques](https://www.cultura.com/p-coffret-premium-avec-figurine-pokemon-ecarlate-et-violet-evolutions-prismatiques-12169595.html) | HTTP 200 ; l'offre JSON-LD indique `InStoreOnly` sans inventaire ni identification exacte du magasin. | Ne pas transformer cette indication en stock disponible. Il faut une source qui précise le magasin, la référence et l'état de stock. |
| Micromania, E.Leclerc, Carrefour, Amazon, Pokémon Center | Sources non validées à ce stade. | Non connectées. Ne pas afficher de disponibilité présumée. |

Le connecteur sait analyser les offres JSON-LD explicites et les flux autorisés avec SKU/GTIN, identifiant du magasin et observation récente. Il retourne **inconnu** si ces preuves sont absentes. Une offre d'un vendeur partenaire ou un stock en ligne ne démontre pas une disponibilité physique.

## Contrôle complémentaire E.Leclerc

La fiche publique [Pack 2 boosters](https://www.e.leclerc/fp/pokemon-pack-2-boosters-blister-0196214134591) a répondu HTTP 200 et fourni le SKU/GTIN exact et une offre structurée InStock de Stock e-commerce, vendeur tiers. Aucun prix total du vendeur officiel ni stock de magasin exact n’était confirmé dans les données structurées consultées. Avec la règle du propriétaire, cette offre est exclue. Ce contrôle ponctuel ne vaut ni autorisation de collecte régulière ni confirmation de stock local.

## Pilote King Jouet — deux références en ligne

Contrôle du 16 décembre 2026 : `robots.txt` public HTTP 200 ne bloque pas ces deux chemins de fiches produit ; les [CGV](https://www.king-jouet.com/cgv.htm) distinguent l'usage personnel de la reproduction commerciale. Aucun compte, contournement ou appel privé. Les deux fiches publiques HTTP 200 portent une offre JSON-LD `Offer` émise par **King Jouet France**, avec le SKU marchand exact :

- [1007735 — Coffret Collection Premium Méga-Amphinobi-ex](https://www.king-jouet.com/jeu-jouet/jeux-societes/cartes-a-collectionner/ref-1007735-coffret-pokemon-collection-premium-mega-amphinobi-ex.htm) : `OutOfStock`, 49,99 € article seul au contrôle ponctuel.
- [1007706 — Classeur Pokémon et booster ME05 Nuit noire](https://www.king-jouet.com/jeu-jouet/jeux-societes/cartes-a-collectionner/ref-1007706-classeur-pokemon-et-booster-me05-nuit-noire.htm) : `InStock`, 19,99 € article seul au contrôle ponctuel. Aucun prix total avec livraison confirmé.

Ces deux URLs seulement sont configurées pour un pilote personnel à faible volume toutes les cinq minutes (24 requêtes produit/heure maximum). Relecture quotidienne des règles robots, arrêt sur interdiction ou HTTP 401/403, pause minimale 24 h sur HTTP 429, temporisation en cas d'erreur. Aucun stock physique n'est déduit de ces offres ; les chiffres ci-dessus ne sont pas un stock actuel garanti. Les données affichées doivent venir du dernier scan, pas de ce document.

### Vérification manuelle près de Morteau (non connectée)
- [Ça joue !](https://www.morteau-cadeaux.fr/magasin/ca-joue), Morteau : point de vente à contacter.
- [JouéClub Pontarlier Salins](https://www.joueclub.fr/magasin/joueclub-pontarlier-salins.html) : sélection du magasin sur le site marchand.
- [Aux Trois Koalas](https://www.auxtroiskoalas.fr/contact) : boutique en ligne, retrait à Maîche sur rendez-vous après commande, pas de magasin ouvert au public ; deux fiches testées ont redirigé vers le catalogue ou répondu 404, donc aucun suivi actif.

Fnac propose un [flux catalogue via affiliation](https://www.fnac.com/affiliation/outils), à demander à l'enseigne ; ni l'accès ni la fraîcheur toutes les cinq minutes ni l'inventaire physique n'ont été validés. Ce n'est pas une source active.

### Vérification depuis Netlify (16 décembre 2026 à 15 h 15, heure Paris)

Déploiement production `6b229c976585fa735540876c` : le cron `scan` est déclaré par Netlify toutes les cinq minutes. Le premier passage est confirmé par `/api/stock` à `2026-12-16T14:15:19.185Z`. Les deux références restent `unknown` : la lecture des règles robots depuis la fonction hébergée a été refusée (arrêt du domaine par la politique d'accès). Les deux requêtes produit suivantes n'ont pas été réalisées. Le serveur n'enverra aucune notification de disponibilité pour ces lignes et ne tentera pas de contourner ce refus. Il faut obtenir un accès/flux autorisé et tester un scan côté serveur pour reprendre. Le serveur push, déjà associé à l'iPhone, annonce toujours `ready: true`, clé publique présente. L'interface permet également le contrôle manuel, sans présumer de stock.

## Répertoire élargi (pas de nouveau flux de stock)

Le 16 décembre 2026, 22 enseignes ont été référencées dans cinq catégories. Liens de catalogue officiels contrôlés notamment : [Intermarché](https://www.intermarche.com/rayons/jouets-de-noel/albums-et-cartes-a-collectionner/18008), [La Grande Récré](https://www.lagranderecre.fr/cartes-a-collectionner-pokemon.html), [JouéClub](https://www.joueclub.fr/contenu/les-cartes-pokemon.html), [Magasins U](https://www.coursesu.com/c/maison-et-loisirs/pokemon), [Auchan](https://www.auchan.fr/jouets-jeux-video-loisirs/jeux-jouets/jeu-de-societe/cartes-strategiques/ca-7013358), [Smyths Toys](https://www.smythstoys.com/fr/fr-fr/jouets/jeux-de-societe-et-puzzles/cartes-a-collectionner/cartes-pokemon/c/SM1301061101), [Philibert](https://www.philibertnet.com/fr/212-pokemon), [UltraJeux](https://www.ultrajeux.com/cat-0-4-15-pokemon-booster-francais.html), [Le Coin des Barons](https://lecoindesbarons.com/nos-boutiques/), ainsi que les boutiques locales déjà documentées. Ce répertoire est volontairement distinct de la configuration du cron : aucune nouvelle requête marchande, aucun stock ni présence locale présumée, aucun changement des abonnements push ou du filtre des tiers.
