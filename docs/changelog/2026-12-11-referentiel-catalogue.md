# Référentiel du catalogue : chargement des classeurs

> Date : 2026-12-11

Incrément 2 du chantier « filtres communs et filtres par catégorie » ([ADR 0009](../adr/0009-filtres-catalogue-par-categorie.md), [`docs/catalogue-filters.md`](../catalogue-filters.md)). Aucun changement visible pour l'acheteur ; en production, la portée par défaut ne charge rien de plus qu'aujourd'hui.

- **Export des classeurs** : `scripts/catalogue/export_spec.py` (Python, bibliothèque standard, lancé à la main) produit 9 instantanés JSON versionnés dans `database/data/catalogue/spec/`, une entrée par ligne. Test `scripts/catalogue/test_export_spec.py`.
- **Décisions** : `database/data/catalogue/spec/decisions.ts` (matières, listes partagées, slugs existants, taille commune `size`, axes de déclinaison).
- **Référentiel voulu** : `shared/helpers/catalogue_spec.ts` (découpe des valeurs, tranches, slugs, types, identité des attributs) et `database/data/catalogue/spec/referential.ts`. En portée `all` : 212 attributs, 302 liens de catégorie, 155 filtres propres aux sous-catégories.
- **Chargement par écart** : `shared/helpers/catalogue_referential_diff.ts` calcule l'écart, `CatalogueReferentialService` l'écrit dans une transaction. Un second passage n'écrit rien. Un attribut ou une valeur encore portés par un produit ne sont jamais supprimés. `AttributeSeeder` et `CategoryAttributeSeeder` passent par ce service.
- **Configuration** : `config/catalogue.ts`, variables `CATALOGUE_REFERENTIAL_SCOPE` (`reviewed` / `all`) et `CATALOGUE_REFERENTIAL_MODE` (`authoritative` / `bootstrap`), documentées dans `.env.example`.
- **Effet en production** : les attributs et liens existants passent à `managed_by = spec` ; `color`, `color-shade` et `material` deviennent `is_multiple`, `color` et `color-shade` `is_variant_axis` ; les valeurs reçoivent leur `position`. Aucun attribut, valeur ni lien n'est ajouté ou retiré.
- **Staging** : poser `CATALOGUE_REFERENTIAL_SCOPE=all` à la main (voir `docs/deploiement.md`).
- **Tests** : `tests/unit/catalogue_spec.spec.ts` (dont la couverture des classeurs : 295 champs, 158 filtres, 85 obligatoires, 45 sous-catégories, aucun slug en double, slugs existants conservés), `tests/unit/catalogue_referential_diff.spec.ts`, `tests/functional/catalogue_referential_service.spec.ts`, `tests/functional/reference_seeder.spec.ts`.
