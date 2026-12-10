# Props différées sur les tableaux de bord

> Date : 2026-12-10

Issue #348. Les blocs secondaires des tableaux de bord étaient calculés avant de répondre : la page n'apparaissait qu'une fois toutes les requêtes terminées. Ils passent en **props différées** (`inertia.defer`) : la page (en-tête, disposition des widgets) s'affiche tout de suite, puis Inertia charge les blocs par une requête de rechargement partiel.

## Pages traitées

| Page                              | Route             | Props différées (groupe)                                                | Reste immédiat                         |
| --------------------------------- | ----------------- | ----------------------------------------------------------------------- | -------------------------------------- |
| Tableau de bord de l'organisation | `dashboard.show`  | `dashboard` (`default`)                                                 | `widgets`                              |
| Accueil du back-office            | `admin.dashboard` | `stats` (`counters`), `queue` et `platform` (`health`), `kpis` (`kpis`) | `widgets`, `filters`, `searchDisabled` |

- Un groupe par bloc du back-office : les trois requêtes de rechargement partent en parallèle, les compteurs n'attendent pas les KPI.
- La période des KPI (`filters`) reste calculée et **validée** avant la réponse : une période invalide redirige toujours avec l'erreur, au lieu d'échouer dans une requête différée.
- Les droits ne changent pas : les widgets non autorisés sont déjà exclus de `widgets`, et les fonctions différées renvoient `null` pour un widget masqué (aucun calcul, aucune donnée).
- Toutes les props différées sont déclarées avec `rescue: true` : si un bloc échoue (service indisponible), l'erreur est journalisée par Inertia, le bloc est signalé dans `rescuedProps` et les autres blocs arrivent quand même. Avant, la moindre erreur faisait échouer toute la page.
- Le changement de période des KPI reste un rechargement partiel (`only: ['kpis', 'filters']`).

## Front

- Nouveau composant générique `inertia/components/base/base_deferred.vue` : enveloppe `Deferred` d'Inertia, affiche un `BaseSkeleton` (`role="status"`, texte pour lecteurs d'écran `common.deferred.loading`, traduit dans les 9 langues) puis le contenu ; si le bloc a échoué (`rescue`), une `BaseAlert` (`common.deferred.error`) remplace le squelette au lieu de le laisser tourner sans fin.

## Tests

- Functional (`tests/functional/dashboard.spec.ts`, `admin_dashboard.spec.ts`) : props absentes au premier rendu et annoncées dans `deferredProps`, présentes au rechargement partiel, aucune donnée d'une autre organisation, KPI refusés sans le droit, bloc en erreur signalé sans bloquer les autres.
- Navigateur (`tests/browser/dashboard/deferred.spec.ts`) : le squelette s'affiche tant que la requête différée est retenue, puis le bloc apparaît (organisation et back-office) et survit à un rechargement complet.
