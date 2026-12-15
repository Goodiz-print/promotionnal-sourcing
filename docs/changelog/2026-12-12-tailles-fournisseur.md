# Tailles des déclinaisons importées (lot 3)

> Date : 2026-12-12

Les tailles annoncées par les flux fournisseurs (Midocean `size_textile`, Makito `size`) sont désormais rapprochées de l'attribut « Tailles disponibles » (`size`) du référentiel. Détail : [`docs/supplier-feeds.md` § « Rapprochement des référentiels »](../supplier-feeds.md#rapprochement-des-référentiels).

## Référentiel

- Les 5 lignes « Tailles disponibles » du textile (T-shirts, Polos, Sweats et hoodies, Vestes softshells polaires, Vêtements de travail et haute visibilité) sont marquées « Validé » dans les deux classeurs (champ et filtre), et les instantanés JSON sont régénérés. En portée `reviewed` (production, staging, tests), le référentiel crée donc l'attribut `size` (valeurs `xxs` … `5xl`, `kids`) et ses 5 liens de catégorie, filtres sous « plus de filtres ».
- Aucune migration : le chargement du référentiel au déploiement (`ReferenceSeeder`) suffit.

## Rapprochement

- **Égalité stricte** de clé (`sizeKey` : sans casse, accents ni espaces ; « XXL » → 2XL, « XXXL » → 3XL), jamais par mots : « S » ne reconnaît pas « XS ».
- **Taille multiple** (« M/L », « XL/XXL », « S-M », « S, M ») : chaque valeur. Une valeur connue contenant un tiret (synonyme) est reconnue telle quelle, sans découpe.
- **Âge d'enfant**, 16 ans au plus, en **plage** (« 5-6 », « 4/6 ») ou **avec unité** (« 12 ans », « 4 years ») : « Tailles enfant ». Un nombre seul (« 12 ») n'est pas un âge : ce peut être une taille femme UK/US ; il est signalé au bilan.
- **Non reconnu** (pointures « 38 », « 40-41 », nombre seul « 12 », « MUJ », « HOM »…) : ignoré et listé au bilan. Un libellé reconnu **en partie** (« XL/XX » tronqué, « M/40 ») garde la partie reconnue et est aussi listé au bilan (`unmatchedSizes`), affiché par `supplier:import` (« Tailles non reconnues »), dry-run compris.

## Persistance

- Facettes de la fiche (`product_attributes`) : toutes les tailles reconnues des déclinaisons. Le filtre du catalogue lit ces lignes.
- Déclinaison (`product_variant_attributes`) : sa taille quand une seule est reconnue. Une taille double reste à la fiche (une valeur par attribut et déclinaison, contrainte unique).
- Réimport : taille remplacée, ou retirée si le flux ne la donne plus.
- Le libellé brut n'a pas de colonne ; chez Midocean, `size_textile` reste archivé dans `product_feed_extras`.

## Code

- `shared/helpers/size_matcher.ts` : `SizeMatcher` (`match`, `unmatchedParts`), `sizeKey`, `isChildAgeSize`.
- `shared/helpers/supplier_feed_attributes.ts` : `variantColorIds`, `variantAttributeValueIds`, `unmatchedSizeLabels`, `unmatchedTechniqueLabels` (calculs extraits de l'importeur).
- `SupplierReferences.sizes`, chargé par `SupplierReferenceService` ; `SupplierImportSummary.unmatchedSizes` ; constantes `SIZE_ATTRIBUTE_SLUG`, `KIDS_SIZE_SLUG`.

## Tests

- `tests/unit/size_matcher.spec.ts` (dont nombre seul, tiret, virgule, parties non reconnues), `tests/unit/supplier_feed_attributes.spec.ts` (dont libellés non reconnus au bilan).
- `tests/functional/supplier_reference_service.spec.ts` : `load` rapproche les tailles par slug, synonyme et traduction, ignore les valeurs d'un autre attribut, n'en reconnaît aucune sans attribut `size` ; dry-run sans catégorie de repli créée.
- `tests/functional/supplier_import_command.spec.ts` : `supplier:import --dry-run` affiche « Tailles non reconnues », rien d'écrit ; aucun avertissement quand tout est reconnu.
- `tests/unit/catalogue_spec.spec.ts` : la portée `reviewed` ajoute exactement l'attribut `size` et ses 5 liens.
- `tests/functional/reference_seeder.spec.ts`, `tests/functional/catalogue_referential_service.spec.ts` : la portée `reviewed` crée `size` ; `taille-couvre-chef` (non validé) sert d'exemple d'attribut hors portée.
- `tests/browser/products/catalogue_size_filter.spec.ts` : trois T-shirts importés, filtre « Tailles disponibles » sur « M » sous « plus de filtres », résultat retrouvé au rechargement.
- `tests/functional/supplier_feed_import.spec.ts` : taille de la déclinaison et facettes de la fiche (simple, double, « S-M », âge, nombre seul, pointure et taille tronquée au bilan), réimport avec une autre taille puis sans taille.
