# Certifications des flux fournisseurs (lot 4a)

> Date : 2026-12-12

Les libellés de certification annoncés par les flux (`certificationLabels` : chez Midocean, ceux qu'un document atteste, comme FSC, GOTS, OEKO-TEX ou REACH) sont rapprochés du référentiel des labels et rattachés à la fiche. Détail : [`docs/supplier-feeds.md` § « Certifications »](../supplier-feeds.md#certifications).

## Base de données

- Migration `1794000000079_add_source_to_product_certifications` : colonne `product_certifications.source` (`manual` par défaut, `feed`), avec contrainte `CHECK`. Les lignes existantes deviennent `manual`.

## Rapprochement

- Par slug, synonymes et noms traduits du label, libellé le plus long (`SupplierReferences.certifications`, chargé par `SupplierReferenceService`).
- Non reconnu (« PETA »…) : ignoré, listé au bilan (`unmatchedCertifications`) et affiché par `supplier:import` (« Certifications non reconnues »), dry-run compris.

## Persistance

- `ProductCertificationService.syncFromFeed` ajoute en `feed` les labels annoncés et retire les lignes `feed` que le flux n'annonce plus. Une saisie `manual` n'est jamais retirée, et un label déjà saisi reste `manual` même si le flux l'annonce.
- Formulaire fournisseur : un label ajouté est `manual`, un label gardé conserve son origine. Un label `feed` retiré au formulaire revient au prochain import tant que le flux l'annonce.
- `is_eco` tient compte de tous les labels éco de la fiche, importés ou saisis (`ProductCertificationService.hasEcoCertification`).
- Affichage : section « Conformité » de la fiche produit (`data-testid="product-compliance"` ajouté) ; filtre et index Meilisearch inchangés, ils lisent déjà le pivot.

## Code

- `shared/helpers/certification.ts` : `feedCertificationChanges` (calcul pur des ajouts et retraits).
- `shared/types/certification.ts` : `CERTIFICATION_SOURCES`, `CertificationSource`, `ProductCertificationLink`, `FeedCertificationChanges`.
- `app/services/product_certification_service.ts` (nouveau), injecté dans `SupplierCatalogueImporter`.

## Tests

- `tests/unit/certification_helpers.spec.ts`.
- `tests/functional/product_certification_service.spec.ts`, `tests/functional/supplier_reference_service.spec.ts`.
- `tests/functional/supplier_feed_import.spec.ts` : labels rattachés en `feed`, label inconnu au bilan, réimport (retrait, saisie manuelle gardée), dry-run.
- `tests/functional/product_compliance.spec.ts` : origine des labels au formulaire.
- `tests/browser/products/imported_certifications.spec.ts` : label importé visible dans « Conformité », retrouvé au rechargement.
