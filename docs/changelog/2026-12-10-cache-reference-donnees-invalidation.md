# Cache des données de référence : invalidation entre process

> Date : 2026-12-10

Corrections sur le cache des données de référence (#338) :

- **Invalidation propagée entre process** : table `reference_data_versions` (migration `1794000000051`) et `ReferenceDataVersionStore` (`DatabaseReferenceDataVersionStore`). `ReferenceDataCache#invalidate` incrémente le compteur du jeu ; chaque process lit les compteurs au plus toutes les 2 s (`REFERENCE_DATA_VERSION_CHECK_MS`) et oublie les jeux modifiés ailleurs. Couvre les traductions écrites par le worker (`TranslateEntityJob` invalide après `TranslationService`), l'import de flux (catégorie « Non classé »), les événements `ProductChanged` / `OrganizationCatalogueChanged` émis hors du web et les autres instances web. Durée de vie conservée à 5 min comme filet si les compteurs sont illisibles.
- **Rechargement forcé borné** : un identifiant absent ne recharge un jeu qu'au plus une fois par 5 s (`ReferenceDataCache#invalidateIfOlderThan`, `REFERENCE_DATA_MIN_RELOAD_MS`).
- **Chargement en cours** : une invalidation retire aussi un chargement en cours, qui n'est plus servi aux lectures suivantes.
- **Instances partagées** : `$extras` des modèles en cache (et de leurs traductions) figés (`freezeSharedModel`) ; la liste `availableCategories` est figée (`readonly Category[]`).
- **Certifications d'une fiche produit** : les lignes du produit (pivot compris) sont conservées, seules les traductions viennent du cache.
- Tests : `tests/unit/reference_data*.spec.ts`, `tests/unit/translate_entity_job.spec.ts`, `tests/functional/reference_data_service.spec.ts`, `tests/functional/reference_data_version_store.spec.ts`.
