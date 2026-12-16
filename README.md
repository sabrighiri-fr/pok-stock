# PokéStock

Application web personnelle de suivi des stocks Pokémon par ville et magasin. Le prototype original récupéré le 16 décembre 2026 est conservé sur `main` ; la branche de développement contient la version de production de PokéStock.

## Ce qui est implémenté dans cette branche

- PWA existante et préférences conservées ; service worker mis à jour avec navigation hors-ligne, mais **jamais** de mise en cache des API de stock.
- Interface stock local / vente en ligne, source cliquable, heure de vérification, état inconnu en cas d'erreur ou de donnée vieille de 15 minutes.
- Répertoire de 24 enseignes dans l’accueil et Magasins, groupées par secteur, avec recherche et liens directs. Les états de connexion sont distincts des stocks : la présence d’une enseigne ne signifie pas que ses stocks sont raccordés.
- Collecteur et cron `*/5 * * * *` (12 vérifications par heure) configurés pour le pilote de 12 fiches marchandes (King Jouet, Auchan, La Grande Récré, Cultura, Le Coin des Barons, Le Temple du Jeu et UNIPOP). Contrôle quotidien des règles robots, temporisation en cas d’erreur et arrêt si l’accès est refusé.
- Collecte de données de disponibilité réellement déclarées par une source autorisée : flux JSON documenté ou données structurées JSON-LD d'une offre précise. Aucun endpoint marchand supposé ni résultat fictif.
- Exclusion systématique des vendeurs tiers, sauf prix total TTC (livraison en France comprise) strictement identique au prix officiel observé sur la même référence. Si le prix officiel ou les frais sont inconnus, aucune exception.
- Zone de départ : Morteau et les points de vente géolocalisés à 40 km à vol d’oiseau (centre public de la commune), plus les offres en ligne.
- Notification Web Push standard (VAPID), code d'association personnel, un seul téléphone associé, test envoyé lors de l'inscription, préférence de ville synchronisée, désinscription. Une disponibilité confirmée peut générer une alerte ; pas de doublon après un succès de notification tant qu'une rupture certaine n'a pas été confirmée. Un échec de collecte ne constitue pas une rupture.
- 26 tests automatisés de logique de stock, prix, zone et validation push. La réception de la notification de test a été confirmée sur l’écran verrouillé de l’iPhone du propriétaire. Le premier déclenchement de production a été vérifié à 15 h 15 ; le domaine pilote a refusé la requête depuis Netlify et la disponibilité demeure inconnue (voir SOURCES.md).

## Installation locale (sans connexion marchande)

```sh
npm ci
npm test
npx netlify dev
```

La version de production actuelle est manuelle : https://playful-dolphin-03984d.netlify.app/. Pour un aperçu sur Netlify, relier le dépôt existant après autorisation de l'accès et tester la branche séparée. Le pilote est configuré par défaut avec douze fiches et ne nécessite aucun achat de crédits. `.netlify/` et les fichiers d'environnement privés sont ignorés par Git.

## Raccordement des sources réelles (obligatoire)

La Fnac indique que la disponibilité physique doit être vérifiée pour un produit ET un magasin sélectionné : https://www.fnac.com/aide?question=comment-verifier-la-disponibilite-d-un-produit-en-magasin. Une disponibilité de livraison d'une place de marché ne prouve pas une disponibilité en rayon.

Le dépôt ne contient ni flux marchand inventé ni jeton privé. La configuration publique initiale figure dans `lib/source-config.mjs`, avec les preuves de validation dans `SOURCES.md`. Confirmer pour chaque enseigne qu'une API ou un flux autorisé fournit l'inventaire exact du point de vente ; ne pas contourner les limites d'accès ou les protections anti-automatisation. Les autres enseignes restent proposées à titre de catalogue ou de vérification manuelle, pas de sources connectées.

Configurer `STOCK_SOURCES_JSON` comme variable privée Netlify (scope Functions). Le pilote est configuré avec douze fiches, dont six précédemment suspendues en production ; jusqu’à six requêtes produit par cycle tant que ces hôtes restent suspendus, chacune plafonnée à 3,5 s, en groupes de trois origines maximum. Le parseur accepte jusqu’à 12 sources, mais un élargissement nécessite une nouvelle validation de durée et de quota. **Les valeurs suivantes sont un exemple de contrat de données, pas de réelles URLs ou références Pokémon :**

```json
[
  {
    "id": "ref-magasin-001",
    "kind": "feed",
    "scope": "store",
    "retailer": "Enseigne autorisée",
    "product": "Nom exact du produit",
    "sku": "EAN-ou-SKU-exact",
    "category": "Booster",
    "storeId": "identifiant-exact-du-magasin",
    "store": "Nom précis du magasin",
    "city": "Morteau",
    "url": "https://example.com/flux-autorise",
    "publicUrl": "https://example.com/fiche-produit",
    "authEnv": "MERCHANT_API_TOKEN"
  }
]
```

`authEnv` est optionnel ; le jeton correspondant est toujours une variable secrète du serveur. L'URL `publicUrl` doit être publique, sans secret. Le flux JSON doit émettre `items`, avec pour chaque produit : `retailer`, `sku` (ou GTIN/MPN), `scope`, `storeId` pour un magasin, `availability` (InStock ou OutOfStock) et `observedAt` (ISO 8601). Une observation doit dater de moins de quinze minutes, les conflits sont inconnus. Pour les formats réels différents, implémenter un adaptateur spécifique documenté et le valider sur la réponse du marchand.

Pour une page JSON-LD autorisée, utiliser `kind: "jsonld"` et ajouter `seller` (nom exact du vendeur). Le produit doit porter le SKU/GTIN correspondant et une offre propre. Pour un point de vente, l'offre doit en plus contenir un lieu `availableAtOrFrom` qui porte l'identifiant, le nom et la ville exacts, ainsi qu'une quantité `inventoryLevel.value` cohérente. Sans ces informations, le statut reste inconnu.

Pour la vente en ligne, `scope: "online"` et aucune donnée de magasin ne sont nécessaires. Indiquer `seller` comme nom exact du vendeur officiel ; le flux doit transmettre le vendeur effectif (`seller`), la devise EUR, le prix TTC et les frais (`price`, `shippingPrice`), ou `totalPrice` TTC livraison France incluse. En JSON-LD le vendeur exact, le prix/devises et le tarif d'expédition explicite vers la France sont exigés pour autoriser un tiers, et comparés à l'offre officielle du même SKU observée simultanément. Un tiers plus cher, moins cher, ou sans prix total établi est écarté ; si égalité vérifiée, son identité est affichée. Le vendeur officiel reste prioritaire. L'offre est étiquetée en ligne, jamais magasin.

Pour les magasins proches de Morteau, fournir `latitude` et `longitude` du point de vente vérifiées auprès du marchand ; une distance à vol d’oiseau de 40 km maximum est calculée depuis le centre public de Morteau ([GeoNames](https://www.geonames.org/2991692)). Sans coordonnées vérifiées, seul un magasin dans la commune sélectionnée est inclus ; aucune ville n’est renommée. Faire une collecte manuelle de test après configuration, comparer chaque résultat au site marchand en sélectionnant le magasin exact, vérifier les conditions d'accès, puis seulement activer le cron.

## Notifications personnelles

Les clés VAPID sont créées automatiquement et stockées dans un Blob privé lors de la première association autorisée. La méthode ne nécessite pas l'écriture de variables Netlify : l'API a refusé la configuration directe. Le code personnel d'association contient 192 bits aléatoires ; seul son vérificateur SHA-256 figure dans le code source. Le code réel est transmis au propriétaire et n'est jamais inscrit dans le dépôt. La clé privée VAPID n'est jamais renvoyée par une API. Le dernier téléphone associé reçoit les alertes, et son identifiant privé permet de mettre à jour ses préférences ou de se désabonner.

La configuration traditionnelle par variables d'environnement (PUSH_VAPID_PUBLIC, PUSH_VAPID_PRIVATE, PUSH_VAPID_SUBJECT et PUSH_PAIRING_CODE) reste compatible, si toutes les quatre existent. Ne jamais commiter les valeurs privées. La rotation du code d'association exige une nouvelle valeur aléatoire et un nouveau vérificateur.

Le cron déployé utilise les douze fiches publiques définies dans `lib/source-config.mjs`. `STOCK_MONITOR_ENABLED=false` désactive les collectes ; `STOCK_SOURCES_JSON` remplace la configuration par défaut si défini. Ne pas ajouter de flux sans validation.

Sur iPhone compatible Web Push (iOS 16.4 ou ultérieur), ouvrir l'URL HTTPS dans Safari, partager → Sur l'écran d'accueil, ouvrir l'icône, accéder aux réglages de PokéStock et appuyer sur Activer et tester les notifications. Donner l'autorisation iOS quand elle est affichée et utiliser le code personnel. Android : installer avec Chrome puis utiliser le même bouton. Une notification de test doit être reçue. Le dernier téléphone associé reçoit les alertes ; les abonnements sont enregistrés côté serveur et ne sont pas exposés publiquement. Les aperçus ont un espace de données distinct.

## Coûts / activation

Le pilote prévoit une collecte toutes les cinq minutes : 12 fiches, dont quatre multi-boutiques pour 14 points de vente et deux offres UNIPOP en ligne sans requête supplémentaire. Les résultats nationaux sont consultables sans modifier les préférences iPhone. Les données de stock des commerces non raccordés restent inconnues ; aucun déploiement ne garantit l'accès depuis Netlify. La planification toutes les cinq minutes représente 288 appels/jour (8 640 sur 30 jours). Les appels Netlify, données, publications et éventuels fournisseurs de stock consomment des quotas sur les offres à crédits : https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/how-credits-work/. Un coût exact dépend de la durée du scan et des sources utilisées. Aucun service payant supplémentaire ni achat de crédit : le cron consomme les crédits de la formule Netlify gratuite. Une fois le quota épuisé, la plateforme peut suspendre le site. Le retrait local n’est pas assimilé à un stock physique.

### Fiches de stock et carte (16 décembre 2026)

Les fiches ouvertes depuis une référence ou une notification présentent le statut de la source, le produit, son prix, la quantité si explicitement fournie et l'observation précédente. Historique des changements vérifiés (80 événements max), précommandes explicites distinctes des stocks, liens officiels. Les six coordonnées locales sont une aide pour appeler et ouvrir Plans, non des sources d'inventaire. La carte OSM ne se charge qu'à la demande. Les marqueurs gris ne confirment pas de disponibilité ; les géocodages de rue sont approximatifs. Toute nouvelle source partenaire doit être autorisée et vérifiée avant d'être activée. Aucun changement de code d'association ou de clés push.
