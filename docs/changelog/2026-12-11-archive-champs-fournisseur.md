# Archive des champs fournisseur sans colonne (Midocean)

> Date : 2026-12-11

Midocean est le fournisseur de référence du modèle de données : tout ce que ses flux décrivent reste désormais disponible, même sans colonne. L'import Midocean archive, pour chaque fiche, les champs bruts que le mapper ne persiste pas. Détail : [`docs/supplier-feeds.md` § Midocean, « Champs archivés »](../supplier-feeds.md#midocean).

## Base de données

Nouvelle table `product_feed_extras` (migration `1794000000078`), une ligne par fiche :

- `product_id` (unique, suppression en cascade avec la fiche), `supplier_id` ;
- `product` (`jsonb`) : champs de la fiche, et sous-clé `printdata` pour le marquage ;
- `variants` (`jsonb`) : champs de chaque déclinaison par SKU, et sous-clé `stock` pour les deux arrivées brutes ;
- `positions` (`jsonb`) : champs de chaque position de marquage par `position_id` ;
- `content_hash` (`char(64)`) : sha256 de la sérialisation canonique ; horodatages.

## Comportement

- **Calcul par soustraction** : tout champ absent de `MIDOCEAN_PERSISTED_KEYS` est archivé, valeurs vides retirées. Un champ ajouté plus tard par Midocean y entre seul ; un champ promu en colonne (lots 3, 4 et 6) en sort dès qu'on l'ajoute à la liste.
- Archivés notamment : `master_id`, `type_of_products`, code douanier brut, `product_name`, descriptions courte et longue, `category_code`, `product_class`, `volume`, matière brute, `printable`, `themes`, `top_seller`, coupe textile ; par déclinaison `variant_id`, dates de sortie et d'arrêt, statut, catégories, famille de couleur, taille, `pms_color` `SKIP`, toutes les images ; les deux arrivées de stock ; géométrie des zones, photos de toutes les couleurs, code brut des techniques ; manutention et gabarit.
- **Exclus** : aucun prix (`pricelist` et `printpricelist` n'y entrent jamais) ; documents PDF jusqu'au lot 4.
- **Écriture** dans la transaction de la fiche, seulement si l'empreinte change : un import identique ne réécrit rien (`updated_at` inchangé).
- Rien n'est exposé : ni relation sur `Product`, ni transformer, ni champ du document Meilisearch. Aucune route.

## Code

- Helpers génériques `shared/helpers/feed_extras.ts` (`feedExtras`, `compactFeedNode`, `compactFeedValue`, `isEmptyFeedValue`, `feedExtrasHash`) ; `canonicalJson` exporté de `shared/helpers/idempotency.ts`.
- `app/services/supplier_feed/midocean_feed_extras.ts` : `MIDOCEAN_PERSISTED_KEYS`, `MIDOCEAN_PARTIAL_KEYS`, `midoceanExtras`, `midoceanProductWithExtras`.
- `NormalizedProduct.feedExtras` (facultatif) ; `MidoceanCatalogueIndex.stockRows` (lignes brutes de stock).
- `ProductFeedExtrasService` (injecté dans `SupplierCatalogueImporter`) et modèle `ProductFeedExtra`.

## Tests

Helpers en unitaire ; test d'exhaustivité sur la fixture (chaque clé brute est persistée ou archivée, jamais les deux) ; service et importeur contre PostgreSQL (extras écrits, aucune réécriture au second import identique, réécriture sur changement, aucun prix, rien dans le document Meilisearch).
