# SSR Inertia limité aux pages publiques

> Date : 2026-12-10

Le rendu serveur (SSR) Inertia n'est plus appliqué qu'aux pages publiques (#347).

- `config/inertia.ts` : `ssr.pages` est une fonction branchée sur le helper pur `shouldRenderOnServer` (`shared/helpers/inertia_ssr.ts`, test `tests/unit/inertia_ssr.spec.ts`).
- Pages pré-rendues (premier segment du nom de page) : `marketing`, `products`, `suppliers`, `auth`, `errors` — SEO et premier affichage d'un visiteur anonyme.
- Pages rendues côté client seulement : `dashboard`, `admin`, `rfqs`, `quotes`, `orders`, `account`, `organization`, `supplier`, `quote_cart`, `notifications`, `onboarding`. Le serveur ne fait plus de rendu Vue pour ces requêtes ; le navigateur monte l'application sur un `#app` vide (court écran vide au premier chargement).
- Pour ajouter une section publique au SSR : l'ajouter à `SSR_PAGE_PREFIXES`.
- Test navigateur `tests/browser/rendering/ssr_scope.spec.ts` : la page de connexion et la fiche produit publique (`products/show`) servent du HTML pré-rendu, le tableau de bord est servi sans HTML pré-rendu et s'affiche après montage client.
