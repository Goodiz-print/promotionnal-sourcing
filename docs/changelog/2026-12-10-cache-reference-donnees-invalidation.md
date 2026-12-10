# Cache des données de référence : fraîcheur et robustesse

> Date : 2026-12-10

Corrections sur le cache des données de référence (#338) :

- **Fraîcheur** : durée de vie ramenée de 5 min à 30 s (`REFERENCE_DATA_CACHE_TTL_MS`). Les traductions écrites par le worker et les catégories créées par un import de flux apparaissent côté web en 30 s au plus. `TranslateEntityJob` et `SupplierReferenceService#ensureFallbackCategory` invalident en plus le cache de leur propre process.
- **Rechargement forcé borné** : un identifiant absent ne recharge un jeu qu'au plus une fois par 5 s (`REFERENCE_DATA_MIN_RELOAD_MS`, `ReferenceDataCache#invalidateIfOlderThan`).
- **Instances partagées** : `$extras` des modèles en cache (et de leurs traductions) figés (`freezeSharedModel`).
- **Certifications d’une fiche produit** : les lignes du produit (pivot compris) sont conservées, seules les traductions viennent du cache.
- Tests : `tests/unit/reference_data*.spec.ts`, `tests/unit/translate_entity_job.spec.ts`, `tests/functional/reference_data_service.spec.ts`.
