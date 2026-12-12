# Validité des prix nets fournisseurs (Midocean, lot V)

> Date : 2026-12-11

La date de fin de validité des prix nets (`valid_until` de Midocean), ignorée jusqu'ici par le connecteur, est désormais importée, conservée et utilisée. Aucune donnée globale des flux Midocean n'est plus perdue : elles sont archivées dans une nouvelle table. Détail : [`docs/supplier-feeds.md` § Validité des prix](../supplier-feeds.md#validité-des-prix).

## Base de données (nouvelles migrations, avec `down()`)

- `product_variants.price_valid_until` (`date`, nullable) : fin de validité du prix net de la déclinaison.
- `products.price_valid_until` (`date`, nullable) : la plus proche des fins de validité des déclinaisons **actives**, recalculée par `ProductVariantService.sync` ; `products.marking_price_valid_until` (`date`, nullable) : fin de validité de la grille de marquage.
- Table `supplier_feed_snapshots` : une ligne par fournisseur et par flux (unique `(supplier_id, feed)`), mise à jour à chaque import : `fetched_at`, `source_date`, `valid_from`, `valid_until`, `currency`, `record_count`, `payload` (jsonb). Pour Midocean, `payload` garde la grille complète de `printpricelist` (manutentions et leur description, `pricing_type`, `next_colour_cost_indicator`, `setup_repeat`, `var_costs`, `next_price`) et les libellés multilingues des techniques de `printdata`. Ces données portent des prix nets : jamais transformées vers le front ni indexées.

## Import

- `pricelist.valid_until` → `NormalizedVariant.priceValidUntil` ; `printpricelist.pricelist_valid_until` → `NormalizedProduct.markingPriceValidUntil` (champs à `null` chez les autres connecteurs via `blank*Extras()`). `9999-12-31` (sans échéance) est ramené à `null` (`openEndedDate`).
- À chaque import, la date est écrasée par celle du flux ; un SKU absent de `pricelist` repasse à `null`.
- Un prix déjà expiré est importé quand même, compté dans le bilan (`expiredPrices`, affiché par `supplier:import`) et journalisé en `warn` (SKU concernés, sans prix).
- Les connecteurs remontent l'état de leurs flux par le nouveau callback `onFeedSnapshot` de `fetchCatalogue` ; `SupplierFeedSnapshotService.record` l'écrit (pas en dry-run).

## Affichage

- `priceValidUntil` (`AAAA-MM-JJ` ou `null`) ajouté à `ProductTransformer`, `ProductEditTransformer` et `AdminProductDetailTransformer`.
- Fiche produit vue par les agences (en-tête) et tarification de la fiche du back-office : « Prix valables jusqu'au … », puis « Prix expirés » une fois la date passée (composant `PriceValidityBadge`, clés `products.priceValidity.*` dans les 9 langues). Rien dans Meilisearch ni dans le panier de devis.

## Devis

La validité d'un devis (`quotes.valid_until`, saisie dans le formulaire du fournisseur) ne dépasse jamais la plus proche des `price_valid_until` de ses produits : plafond appliqué par `QuoteService` à la création et à la mise à jour d'un brouillon (helper `capQuoteValidity`). Une date déjà passée ne plafonne rien ; sans validité saisie, le plafond devient la validité du devis.

## Commande `supplier:feed-keys`

`node ace supplier:feed-keys midocean [--locale=fr]` : inventaire en lecture seule du cache local des flux (`tmp/supplier_feeds/`), sans appel à l'API. Liste chaque clé réelle avec sa fréquence et la nature de ses valeurs, les clés absentes de nos types, les valeurs distinctes de `valid_until`, `themes`, `top_seller`, `printable` et `type_of_products`, et les fiches dont les déclinaisons divergent sur `category_level*`. N'affiche jamais une valeur de prix.

## À confirmer sur le flux réel

Que `valid_until` varie d'un SKU à l'autre et que `9999-12-31` y signifie « sans échéance » ; la forme de `themes`, `top_seller`, `printable`, `type_of_products` ; les écarts de catégorie entre déclinaisons. À vérifier en local avec `supplier:feed-keys`.

## Tests

Unitaires (`openEndedDate`, `earliestDate`, `expiredPriceSkus`, `capQuoteValidity`, `priceValidityStatus`, `platformDay`, inventaire des clés, index, mappeur, connecteur et état des flux Midocean, `readCachedJson`, transformers) ; fonctionnels contre PostgreSQL (importeur : date écrite, recalculée, remise à `null`, prix expiré compté, état des flux ; `ProductVariantService` ; `SupplierFeedSnapshotService` ; plafond de `QuoteService` ; commande) ; Vitest (badge, fiche du back-office) ; navigateur (`tests/browser/catalogue/price_validity.spec.ts`).
