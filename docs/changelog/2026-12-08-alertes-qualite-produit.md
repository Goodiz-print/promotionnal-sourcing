# Alertes « produits incomplets » : images et traductions manquantes

> Date : 2026-12-08

Les produits publiés sans image ou sans nom/description en français et en anglais sont
signalés au fournisseur et à l'équipe plateforme. Règle détaillée dans
[`docs/product-quality.md`](../product-quality.md).

**Règle** (`shared/helpers/product_quality.ts`, testée dans `tests/unit/product_quality.spec.ts`) :

- **image manquante** : galerie vide, ou variante active sans image liée ;
- **traduction manquante** : nom ou description vide en `fr` ou en `en`.

Les compteurs, filtres et notifications ne portent que sur les **produits publiés** (actifs, non
archivés, non rejetés en modération). Les badges et le bandeau du formulaire s'affichent aussi
sur les brouillons.

**Côté fournisseur** (owners et admins de l'organisation, ability `canManageProducts`) :

- tableau de bord (`dashboard.show`) : encart d'alerte et tâches « N produits publiés sans
  image / sans texte FR/EN » ; nouveau champ `dashboard.supplier.productQuality`
  (`missingImage`, `missingTranslation`, `total`) ;
- liste « Mes produits » (`supplier.products.index`) : badge par manque, filtre
  `?quality=missing_image|missing_translation` (produits publiés seulement, valeur inconnue → 422),
  prop `quality` ; chaque produit porte `qualityIssues` ;
- formulaire d'édition (`supplier.products.edit`) : bandeau listant ce qu'il manque
  (prop `product.quality` : `issues`, `missingLocales`).

**Côté back-office** (`admin.dashboard`, permission `products.view`) :

- compteurs `productsMissingImage` et `productsMissingTranslation` (et `productsWithQualityIssues`,
  produits ayant au moins un manque) (widget « compteurs ») avec lien vers la liste filtrée, et
  encart d'alerte ; calculés seulement pour les rôles qui ont `products.view`, `null` sinon ;
- liste des produits : nouveaux filtres `quality=missing_image` et `quality=missing_translation`,
  alignés sur la règle (les filtres `no_image` / `no_translation` existants sont inchangés).

**Notifications** : job `NotifyProductQualityJob` planifié le lundi à 8 h 10 (Europe/Paris),
orchestré par `ProductQualityAlertService#notifyAll` :

- `product.quality_missing` aux owners/admins des organisations fournisseurs (non archivées)
  concernées ;
- `product.platform_quality_missing` aux administrateurs plateforme (totaux du catalogue) ;
- les données portent `organizationId` et `organizationName` (le texte nomme l'organisation,
  pluriel ICU complet en polonais) ;
- le lien ajoute `?organization=<id>` : si ce n'est pas l'organisation courante, la liste
  affiche un encart « Passer sur {nom} » (prop `switchTarget`, route `organization.switch`) ;
- une alerte encore non lue n'est pas redoublée (par organisation côté fournisseur) ; rappel par mail après 24 h si non lue
  (`NOTIFICATION_EMAIL_FALLBACK`).

**Tests** : `tests/functional/product_quality_service.spec.ts`,
`tests/functional/product_quality_alerts.spec.ts`, `tests/functional/supplier_product_quality.spec.ts`,
`tests/functional/organization_context_other.spec.ts`, `tests/functional/admin_dashboard.spec.ts`,
`tests/unit/transformers/product_quality_transformers.spec.ts`,
`tests/inertia/product_quality_alerts.spec.ts`, parcours navigateur
`tests/browser/supplier/product_quality_alerts.spec.ts`.
