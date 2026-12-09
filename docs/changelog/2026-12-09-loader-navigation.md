# Loader de navigation : contenu voilé et spinner sur le lien cliqué

> Date : 2026-12-09

La barre de progression Inertia en haut de l'écran est remplacée (`progress: false` dans `inertia/app.ts`).

- **Contenu voilé** : pendant un changement de page, la zone de contenu passe à 50 % d'opacité et n'est plus cliquable. Un spinner centré reste visible même si la page défile. Ce qui est hors du contenu (sidebar, barre de recherche) reste utilisable. Le voile est en place sur les trois layouts (application, marketing, authentification) via `AppNavigationVeil` (`inertia/components/app/app_navigation_veil.vue`).
- **Spinner sur le lien cliqué** : dans le menu de l'application, l'icône du lien de la page demandée devient un spinner (`aria-busy` sur le lien).
- **Délai de 250 ms** (`NAVIGATION_LOADING_DELAY_MS`) : une navigation rapide n'affiche rien, pour éviter les clignotements.
- **Visites ignorées** (`isPageNavigation`, `shared/helpers/navigation_loading.ts`) : les rechargements partiels (`only` / `except`, par exemple les filtres et la pagination du catalogue), les envois de formulaire (leurs boutons ont déjà leur spinner), les visites `async`, préchargées ou en `showProgress: false`.
- Une visite interrompue par une nouvelle navigation n'efface pas le loader de la suivante.
- Accessibilité : une région `role="status"` toujours présente reçoit le libellé « Chargement de la page… » pendant le chargement (clé `common.nav.loading`, 9 langues), pour être annoncée de façon fiable par les lecteurs d'écran ; `aria-busy` sur le contenu.
- Layouts marketing et authentification : `overflow-x-hidden` / `overflow-hidden` remplacés par `overflow-x-clip` / `overflow-clip`. `hidden` créait un conteneur de défilement qui empêchait `position: sticky` de fonctionner : le spinner restait hors de l'écran sur une page défilée, et l'en-tête collant de la landing ne restait pas en haut (correction au passage).

Composable : `useNavigationLoading` / `useNavigationLoadingListener` (`inertia/composables/use_navigation_loading.ts`).

Tests : `tests/unit/navigation_loading.spec.ts`, `tests/inertia/use_navigation_loading.spec.ts`, `tests/inertia/app_nav.spec.ts`, `tests/browser/navigation/loader.spec.ts`.
