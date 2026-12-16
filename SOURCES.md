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
