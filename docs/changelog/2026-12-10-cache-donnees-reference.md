# Catalogue : cache des données de référence (catégories, attributs, marquages, certifications)

> Date : 2026-12-10

Issue #338. La fiche produit et la page catalogue relisaient à chaque affichage les catégories, attributs, valeurs, certifications et techniques de marquage, avec leurs traductions. Ces données ne changent que par l'admin : elles sont désormais servies par un cache mémoire.

- **`ReferenceDataService`** (`app/services/reference_data_service.ts`) au-dessus de `ReferenceDataCache` (singleton par process, `providers/reference_data_provider.ts`) : un jeu par type, chargé une fois avec ses traductions de toutes les langues, durée de vie 5 min. Locale résolue au rendu, mêmes replis qu'avant (locale demandée, sinon langue source).
- **Fiche produit** : `findBySlug` ne précharge plus que les liens ; catégorie, attributs, valeurs, labels et techniques sont rattachés depuis le cache (`attachToProduct`). Un identifiant inconnu du cache force un rechargement.
- **Catalogue** : facettes certifications et marquages, libellés des pastilles de filtres actifs et liste des catégories ayant un produit actif servis par le cache.
- **Invalidation** : chaque écriture admin (catégories, attributs, valeurs, certifications, techniques, correction de traduction dans l'écran IA) vide le jeu concerné ; une décision de modération, l'activation d'un produit ou l'archivage d'une organisation (événements `ProductChanged`, `OrganizationCatalogueChanged`) vident la liste des catégories disponibles. L'invalidation est locale au process : les autres instances suivent à l'expiration (5 min). Détail dans `docs/catalogue.md`, « Cache des données de référence ».
- Pas de changement visible à l'écran ni de route nouvelle : les props Inertia de la fiche et du catalogue sont identiques avant et après (comparées hors identifiants et horodatages).

Requêtes SQL mesurées (seed complet, visiteur anonyme, fiche `casquette-6-panneaux-marine`, cache chaud) :

| Page                                      | Avant | Après |
| ----------------------------------------- | ----- | ----- |
| Fiche produit `/products/:slug`           | 27    | 16    |
| Catalogue `/products`                     | 11    | 5     |
| Catalogue avec filtres actifs (pastilles) | 16    | 8     |

Sur les 16 requêtes de la fiche, 14 lisent le produit et ses liens, une lit l'enchère sponsorisée et une enregistre la consultation. Cache froid (premier affichage après démarrage ou invalidation) : 26 requêtes pour la fiche, 7 pour le catalogue.

- Tests : `tests/unit/reference_data_cache.spec.ts` (lecture, expiration, invalidation, échec, chargements simultanés), `tests/unit/reference_data.spec.ts` (helpers), `tests/functional/reference_data_service.spec.ts` (service contre PostgreSQL, repli de locale, invalidation par les événements, aucune lecture des tables de référence sur la fiche et le catalogue à chaud), invalidation vérifiée dans les specs admin (`admin_{categories,attributes,certifications,marking_techniques,ai}.spec.ts`) et de modération (`transversal_moderation_catalogue.spec.ts`). Le compteur de requêtes `tests/utils/queries.ts` gagne `queriesDuring`.
