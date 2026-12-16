# PokéStock

Application web personnelle de suivi des stocks Pokémon par ville et magasin. Le prototype original récupéré le 16 décembre 2026 est conservé sur `main` ; cette branche de développement ne modifie pas le déploiement public.

## Ce qui est implémenté dans cette branche

- PWA existante et préférences conservées ; service worker mis à jour avec navigation hors-ligne, mais **jamais** de mise en cache des API de stock.
- Interface stock local / vente en ligne, source cliquable, heure de vérification, état inconnu en cas d'erreur ou de donnée vieille de 15 minutes.
- Fonction Netlify planifiée, `*/5 * * * *` (12 vérifications par heure), désactivée par défaut à l'aide de `STOCK_MONITOR_ENABLED`.
- Collecte de données de disponibilité réellement déclarées par une source autorisée : flux JSON documenté ou données structurées JSON-LD d'une offre précise. Aucun endpoint marchand supposé ni résultat fictif.
- Exclusion systématique des vendeurs tiers, sauf prix total TTC (livraison en France comprise) strictement identique au prix officiel observé sur la même référence. Si le prix officiel ou les frais sont inconnus, aucune exception.
- Zone de départ : Morteau et les points de vente géolocalisés à 40 km à vol d’oiseau (centre public de la commune), plus les offres en ligne.
- Notification Web Push standard (VAPID), code d'association personnel, un seul téléphone associé, test envoyé lors de l'inscription, préférence de ville synchronisée, désinscription. Une disponibilité confirmée peut générer une alerte ; pas de doublon après un succès de notification tant qu'une rupture certaine n'a pas été confirmée. Un échec de collecte ne constitue pas une rupture.
- 14 tests automatisés de logique de stock, prix, zone et validation push. Le test serveur distant et la réception sur un téléphone nécessitent un déploiement et une association réels.

## Installation locale (sans connexion marchande)

```sh
npm ci
npm test
npx netlify dev
```

La version de production actuelle est manuelle : https://playful-dolphin-03984d.netlify.app/. Pour un aperçu sur Netlify, relier le dépôt existant après autorisation de l'accès et tester la branche séparée. La branche ne doit pas être publiée en production tant que les sources et le budget ne sont pas validés. `.netlify/` et les fichiers d'environnement privés sont ignorés par Git.

## Raccordement des sources réelles (obligatoire)

La Fnac indique que la disponibilité physique doit être vérifiée pour un produit ET un magasin sélectionné : https://www.fnac.com/aide?question=comment-verifier-la-disponibilite-d-un-produit-en-magasin. Une disponibilité de livraison d'une place de marché ne prouve pas une disponibilité en rayon.

Le dépôt ne contient pas de flux marchand inventé, ni de jeton privé, ni de configuration active. Confirmer pour chaque enseigne qu'une API ou un flux autorisé fournit l'inventaire exact du point de vente ; ne pas contourner les limites d'accès ou les protections anti-automatisation. Les sept enseignes de l'interface d'origine restent des enseignes prévues, pas des sources connectées.

Configurer `STOCK_SOURCES_JSON` comme variable privée Netlify (scope Functions). Maximum 12 sources par cycle, concurrence 4, délai réseau 6 s par appel, pour tenir dans la limite de durée de planification. **Les valeurs suivantes sont un exemple de contrat de données, pas de réelles URLs ou références Pokémon :**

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

Pour les clés VAPID, générer **une seule paire stable** au moment de la configuration :

```sh
npx web-push generate-vapid-keys
```

Renseigner dans les variables Netlify Functions (ne jamais commiter une valeur secrète) :

- `PUSH_VAPID_PUBLIC` : clé publique
- `PUSH_VAPID_PRIVATE` : clé privée (secret)
- `PUSH_VAPID_SUBJECT` : URL HTTPS de contact valide ou adresse mailto de contact
- `PUSH_PAIRING_CODE` : code aléatoire et privé, suffisamment long ; le communiquer au seul propriétaire par un canal privé.
- `STOCK_MONITOR_ENABLED` : laisser `false` tant que les sources, tests et budget ne sont pas validés.

Sur iPhone compatible Web Push (iOS 16.4 ou ultérieur), ouvrir l'URL HTTPS dans Safari, partager → Sur l'écran d'accueil, ouvrir l'icône, accéder aux réglages de PokéStock et appuyer sur Activer et tester les notifications. Donner l'autorisation iOS quand elle est affichée et utiliser le code personnel. Android : installer avec Chrome puis utiliser le même bouton. Une notification de test doit être reçue. Le dernier téléphone associé reçoit les alertes ; les abonnements sont enregistrés côté serveur et ne sont pas exposés publiquement. Les aperçus ont un espace de données distinct.

## Coûts / activation

Il s'agit d'une version de développement et non d'une surveillance active. La planification toutes les cinq minutes représente 288 appels/jour (8 640 sur 30 jours). Les appels Netlify, données, publications et éventuels fournisseurs de stock consomment des quotas sur les offres à crédits : https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/how-credits-work/. Un coût exact dépend de la durée du scan et des sources utilisées. Aucun service payant ni tâche récurrente n'a été activé par ce travail préparatoire.
