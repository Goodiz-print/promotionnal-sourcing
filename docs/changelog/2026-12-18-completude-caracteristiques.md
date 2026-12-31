# Complétude des fiches : caractéristiques obligatoires et origine

> Date : 2026-12-18

Deux nouvelles familles de manque s'ajoutent aux alertes qualité produit (images,
traductions). Elles **ne bloquent jamais la publication** (décision du client) :
elles servent d'avertissement et de compteurs.

- **Caractéristique obligatoire manquante** (`missing_required_attribute`) : un
  attribut marqué obligatoire (`category_attributes.is_required_for_publication`)
  sur la catégorie du produit ou l'un de ses ancêtres n'est pas renseigné. Pour un
  attribut rattaché à plusieurs niveaux, le lien le plus proche l'emporte. Une
  valeur venue d'un flux compte comme renseignée.
- **Origine non renseignée** (`missing_origin`) : ni pays ni zone d'origine.

Où elles apparaissent :

- tableau de bord fournisseur : encart « produits incomplets » et liste des tâches,
  une ligne par famille avec un lien vers la liste filtrée ;
- « Mes produits » (`GET /:locale/supplier/products`) : `?quality=` accepte
  `missing_required_attribute` et `missing_origin` (produits publiés), badges par
  ligne ;
- formulaire produit : le bandeau nomme les caractéristiques obligatoires
  manquantes (`quality.missingAttributes`) et demande le pays d'origine ;
- back-office : compteurs `productsMissingRequiredAttribute` et
  `productsMissingOrigin` à l'accueil, encart plateforme, filtre qualité de la
  liste admin des produits.

Comportements notables :

- `ProductQualityCounts` gagne `missingRequiredAttribute` et `missingOrigin` ;
  `total` compte un produit une fois sur les familles demandées (toutes par
  défaut) ;
- la notification périodique ne change pas : elle ne compte que les images et
  les traductions (`PRODUCT_QUALITY_ALERT_FILTERS`), un produit à qui ne manque
  que l'origine ou une caractéristique ne déclenche rien ;
- `CatalogueFacetsService.missingRequiredAttributes` rend désormais
  `{ attributeId, slug, name }` (nom traduit) ; la garde `assertPublishable` et
  l'exception `ProductPublicationBlockedException`, jamais branchées, sont
  retirées ;
- performances : les caractéristiques obligatoires de toutes les catégories
  sont calculées une seule fois par requête (CTE matérialisé
  `required_category_attributes`), et les compteurs évaluent chaque condition
  une seule fois par produit (drapeaux puis agrégation) ; une famille non
  demandée n'est pas calculée (elle vaut 0) ;
- le bandeau reflète la catégorie enregistrée (pas celle choisie dans le
  formulaire avant enregistrement) et énumère les caractéristiques dans la
  langue de l'interface (« Contenance et Matière ») ;
- textes dans les 9 langues (`products.quality.*`, `admin.products.quality.*`,
  `admin.dashboard.counters.*`).

Tests : `tests/unit/product_quality.spec.ts`,
`tests/unit/transformers/product_quality_transformers.spec.ts`,
`tests/functional/product_quality_service.spec.ts`,
`tests/functional/supplier_product_quality.spec.ts`,
`tests/functional/product_attribute_service.spec.ts`,
`tests/functional/product_quality_alerts.spec.ts`,
`tests/functional/admin_products.spec.ts`, `tests/inertia/product_quality_alerts.spec.ts`,
`tests/browser/supplier/product_completeness.spec.ts`.
