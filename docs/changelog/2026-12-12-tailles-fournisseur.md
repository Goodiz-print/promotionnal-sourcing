# Tailles des déclinaisons importées (lot 3)

> Date : 2026-12-12

Les tailles annoncées par les flux fournisseurs (Midocean `size_textile`, Makito `size`) sont désormais rapprochées de l'attribut « Tailles disponibles » (`size`) du référentiel. Détail : [`docs/supplier-feeds.md` § « Rapprochement des référentiels »](../supplier-feeds.md#rapprochement-des-référentiels).

## Référentiel

- Les 5 lignes « Tailles disponibles » du textile (T-shirts, Polos, Sweats et hoodies, Vestes softshells polaires, Vêtements de travail et haute visibilité) sont marquées « Validé » dans les deux classeurs (champ et filtre), et les instantanés JSON sont régénérés. En portée `reviewed` (production, staging, tests), le référentiel crée donc l'attribut `size` (valeurs `xxs` … `5xl`, `kids`) et ses 5 liens de catégorie, filtres sous « plus de filtres ».
- Aucune migration : le chargement du référentiel au déploiement (`ReferenceSeeder`) suffit.

## Rapprochement

- **Égalité stricte** de clé (`sizeKey` : sans casse, accents ni espaces ; « XXL » → 2XL, « XXXL » → 3XL), jamais par mots : « S » ne reconnaît pas « XS ».
- **Taille double** (« M/L », « XL/XXL ») : les deux valeurs.
- **Âge d'enfant** (« 5-6 », « 8 », « 12 ans », 16 ans au plus) : « Tailles enfant ».
- **Non reconnu** (pointures « 38 », « 40-41 », « MUJ », « HOM »…) : ignoré et listé au bilan (`unmatchedSizes`), affiché par `supplier:import` (« Tailles non reconnues »), dry-run compris.

## Persistance

- Facettes de la fiche (`product_attributes`) : toutes les tailles reconnues des déclinaisons. Le filtre du catalogue lit ces lignes.
- Déclinaison (`product_variant_attributes`) : sa taille quand une seule est reconnue. Une taille double reste à la fiche (une valeur par attribut et déclinaison, contrainte unique).
- Réimport : taille remplacée, ou retirée si le flux ne la donne plus.
- Le libellé brut n'a pas de colonne ; chez Midocean, `size_textile` reste archivé dans `product_feed_extras`.

## Code

- `shared/helpers/size_matcher.ts` : `SizeMatcher`, `sizeKey`, `isChildAgeSize`.
- `shared/helpers/supplier_feed_attributes.ts` : `variantColorIds`, `variantAttributeValueIds` (calcul extrait de l'importeur).
- `SupplierReferences.sizes`, chargé par `SupplierReferenceService` ; `SupplierImportSummary.unmatchedSizes` ; constantes `SIZE_ATTRIBUTE_SLUG`, `KIDS_SIZE_SLUG`.

## Tests

- `tests/unit/size_matcher.spec.ts`, `tests/unit/supplier_feed_attributes.spec.ts`.
- `tests/unit/catalogue_spec.spec.ts` : la portée `reviewed` ajoute exactement l'attribut `size` et ses 5 liens.
- `tests/functional/reference_seeder.spec.ts`, `tests/functional/catalogue_referential_service.spec.ts` : la portée `reviewed` crée `size` ; `taille-couvre-chef` (non validé) sert d'exemple d'attribut hors portée.
- `tests/browser/products/catalogue_size_filter.spec.ts` : trois T-shirts importés, filtre « Tailles disponibles » sur « M » sous « plus de filtres », résultat retrouvé au rechargement.
- `tests/functional/supplier_feed_import.spec.ts` : taille de la déclinaison et facettes de la fiche (simple, double, âge, pointure au bilan), réimport avec une autre taille puis sans taille.
