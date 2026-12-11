# Modèle d'import fournisseur étendu (référence Midocean)

> Date : 2026-12-11

Premier lot de l'intégration du catalogue Midocean : le modèle normalisé des
flux fournisseurs et la base savent désormais porter tout ce que son API
expose. Le connecteur Midocean lui-même arrive au lot suivant ; les quatre
connecteurs existants laissent à `null` ce qu'ils n'ont pas. Aucun écran ne
change : ces champs ne sont ni exposés au frontend ni indexés.

- **Types normalisés** (`shared/types/supplier_feed.ts`) :
  - `NormalizedProduct` : `lengthMm`, `widthMm`, `heightMm`, `diameterMm`,
    `dimensionsRaw`, `netWeightG`, `capacityMl`, `gender`, `releasedAt`
    (`AAAA-MM-JJ`), `certificationLabels`, `documents` (`NormalizedDocument` :
    URL, type `ProductDocumentType`, nom) ;
  - `NormalizedVariant` : `colorCode`, `pantone`, `sizeLabel`,
    `nextArrivalDate` (`AAAA-MM-JJ`), `nextArrivalQty` ;
  - `NormalizedPackaging` : `innerCartonQty`, `outerCartonVolumeM3` ;
  - `NormalizedMarkingPosition` : `imageWithAreaUrl`, `imageWithoutAreaUrl`,
    `templateUrl` ; `NormalizedMarkingTechnique` : `isDefault`.
- **Déclarés mais pas encore persistés** : `sizeLabel` (attribut `size`, lot 3),
  `certificationLabels`, `documents`, `imageWithAreaUrl`, `imageWithoutAreaUrl`
  et `templateUrl` (lot 4). L'importeur les ignore.
- **Migrations** (colonnes nullable, sauf mention) :
  - `1794000000057_add_specs_to_products` : `products.length_mm`, `width_mm`,
    `height_mm`, `diameter_mm`, `dimensions_raw` (255), `net_weight_g`,
    `capacity_ml`, `gender` (50, libellé brut du fournisseur) ;
  - `1794000000058_add_color_and_restock_to_product_variants` :
    `product_variants.color_label` (255), `color_code` (50), `pantone` (100),
    `next_arrival_date` (date), `next_arrival_qty` ;
  - `1794000000059_add_is_default_to_product_marking_position_techniques` :
    `product_marking_position_techniques.is_default` (booléen, `NOT NULL`,
    défaut `false`).
- **Importeur commun** (`SupplierCatalogueImporter`) : écrit ces colonnes, ainsi
  que `product_packagings.inner_carton_qty` et `outer_carton_volume_m3`, qui
  existaient sans être alimentées. `released_at` prend la date du flux quand
  elle est fournie ; sinon comportement inchangé (date d'import d'une nouveauté
  à la création, date existante conservée ensuite). Une déclinaison à stock nul
  dont le réassort est à venir (jour de l'import inclus) passe en `on_order`
  (valeur déjà présente dans l'énumération) au lieu de `out_of_stock` ; une
  date de réassort passée est enregistrée sans changer le statut. Les valeurs
  destinées à des colonnes entières (dimensions, poids, contenance, quantités
  par carton) sont arrondies à l'entier : un flux qui donne des décimales ne
  fait plus échouer la fiche. Une seule technique « par défaut » par position :
  la première que le flux marque ainsi (deux libellés rapprochés de la même
  technique comptent pour une).
- **Services** : `ProductVariantService.sync` accepte `colorLabel`, `colorCode`,
  `pantone`, `nextArrivalDate`, `nextArrivalQty` (`ProductVariantInput`), avec
  la règle des autres champs optionnels (absent = inchangé, `null` = effacé ;
  une date invalide est effacée) ; `ProductMarkingService.sync` accepte
  `isDefault` sur une technique de position, une seule par position (deux =
  erreur de validation). Les formulaires fournisseur n'envoient pas ces
  champs : leur comportement ne change pas. Une position de marquage ressaisie
  au formulaire garde sa technique par défaut (rapprochée par nom de position,
  tant que la technique y reste proposée) ; une position renommée la perd
  jusqu'au prochain import.
- **Connecteurs existants** : PF Concept renseigne `colorCode` ; Makito
  `colorCode` et `sizeLabel` (la taille sort du libellé couleur, « NOIR / XL »
  devient « NOIR » + taille « XL ») ; Inspirion `netWeightG` (`weight.net`).
- **Helpers** (`shared/helpers/supplier_feed.ts`) : `isoDate`, `truncated`,
  `productSpecColumns`, `variantFeedFields`, `packagingColumns`,
  `blankProductExtras`, `blankVariantExtras`, `blankPackagingExtras`,
  `blankMarkingPositionExtras` ; `stockStatusFromQuantity` prend un second
  argument `hasNextArrival`. `pickDefined` dans `shared/helpers/collections.ts`.
- **Tests** : `tests/unit/supplier_feed_helpers.spec.ts`,
  `tests/unit/collections.spec.ts`, specs des connecteurs mises à jour,
  `tests/functional/supplier_feed_import.spec.ts` (fiche riche, flux pauvre à
  `null`, réimport identique et réimport appauvri, date de sortie), nouvelles
  specs `tests/functional/product_variant_service.spec.ts` et
  `tests/functional/product_marking_service.spec.ts`.
- Documentation : `docs/supplier-feeds.md`, section « Modèle normalisé ».
