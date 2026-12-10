# Droits : une seule lecture d'adhésion par requête, props partagées en parallèle

> Date : 2026-12-10

Issue #336. Chaque vérification d'ability relisait l'adhésion (adhésion + rôle) en base, et les props partagées d'Inertia enchaînaient leurs requêtes l'une après l'autre.

- **Cache d'adhésions par requête** (`app/abilities/membership_cache.ts`) : toutes les abilities (`getMembership`, `canDownloadQuoteDocument`, `canSelectQuoteDocument`, fils de discussion RFQ…) passent par `cachedMembership`, mémorisé par organisation et par instance d'utilisateur, rôle préchargé. Un refus (non-membre) est mémorisé aussi. Deux vérifications lancées en parallèle partagent la même requête.
- **Middleware `onboarded`** : lit les adhésions vivantes une fois (`membershipsFor`), les passe à `ensureUsableOrganization(user, preloaded?)` et les retient pour la requête (`rememberMemberships`) : abilities du controller et props partagées ne relisent pas la base.
- **`InertiaMiddleware#share`** : reprend ces adhésions (ou les lit et les retient sur une page publique) ; `canCreateRfq` est servi par le cache ; le compteur de notifications part en parallèle des props d'organisation (sélecteur, menu, panier).
- Pas de changement visible à l'écran ni de route nouvelle.
- Limite : une adhésion modifiée pendant la requête n'est pas relue ; les écrans qui changent des droits redirigent. Le cache est réservé aux requêtes HTTP.

Requêtes SQL mesurées (`tests/functional/membership_reads.spec.ts`, propriétaire d'une agence avec une demande envoyée) :

| Page                             | Requêtes avant | après | Lectures d'adhésion avant | après |
| -------------------------------- | -------------- | ----- | ------------------------- | ----- |
| Catalogue `/products`            | 14             | 12    | 2                         | 1     |
| Tableau de bord `/dashboard`     | 15             | 10    | 3                         | 1     |
| Liste des demandes `/rfqs`       | 23             | 12    | 6                         | 1     |
| Détail d'une demande `/rfqs/:id` | 31             | 18    | 7                         | 1     |

- Tests : `tests/functional/membership_reads.spec.ts` (abilities et pages), `tests/functional/organization_context_usable.spec.ts`, `tests/unit/onboarded_middleware.spec.ts` ; compteur de requêtes au niveau du pilote `pg` : `tests/utils/queries.ts`.
