# Alertes qualité produit (images et traductions)

Signale les fiches produit incomplètes au fournisseur qui les gère et à l'équipe plateforme.

## Règle

Source unique : `shared/helpers/product_quality.ts`.

| Manque                  | Condition                                                       |
| ----------------------- | --------------------------------------------------------------- |
| `missing_image`         | aucune ligne dans `product_images`                              |
| `missing_variant_image` | galerie non vide, mais une variante **active** a `image_id` nul |
| `missing_translation`   | nom ou description vide (espaces ignorés) en `fr` ou en `en`    |

Les langues exigées sont `REQUIRED_CONTENT_LOCALES` (= `BASELINE_CONTENT_LOCALES`). Les 30
autres langues de contenu sont traduites automatiquement et ne déclenchent pas d'alerte.

- `productQualityReport(input)` : manques d'une fiche (transformers de la liste et du formulaire).
- `missingImageSql` / `missingTranslationSql` / `productQualityFilterSql` : mêmes règles en SQL
  (filtres de liste, compteurs). Les filtres `missing_image` regroupent galerie vide et variante
  sans image.
- `publishedProductSql` : produit publié (actif, non `retired`, dernière décision de modération
  autre qu'un rejet) — même définition que le filtre admin `visibility=published`.

## Périmètre

- **Compteurs, filtres `quality` et notifications** : produits publiés seulement. Un brouillon
  n'est pas encore traduit (la traduction automatique part à la publication).
- **Badges de la liste fournisseur et bandeau du formulaire** : toutes les fiches, brouillons
  compris.

## Où les alertes apparaissent

| Écran                                    | Contenu                                                                                    |
| ---------------------------------------- | ------------------------------------------------------------------------------------------ |
| Tableau de bord fournisseur              | encart + tâches, liens vers `supplier/products?quality=…`                                  |
| Mes produits (`supplier.products.index`) | badge par manque, filtre `quality`                                                         |
| Formulaire produit                       | bandeau « Cette fiche est incomplète »                                                     |
| Accueil back-office                      | compteurs `productsMissingImage` / `productsMissingTranslation` + encart (`products.view`) |

Côté back-office, `AdminDashboardService#stats({ withProductQuality })` ne calcule les compteurs
qualité que si le rôle a `products.view` (ability `hasPlatformPermission`) ; sinon les trois champs
(`productsMissingImage`, `productsMissingTranslation`, `productsWithQualityIssues`) valent `null`.
| Produits du back-office | filtres `quality=missing_image` / `missing_translation` |

## Notifications

`NotifyProductQualityJob` (lundi 8 h 10, Europe/Paris, `start/scheduler.ts`) appelle
`ProductQualityAlertService#notifyAll` :

- `product.quality_missing` : owners et admins (`PRODUCT_QUALITY_ALERT_ROLES`) de chaque
  organisation `supplier`/`both` non archivée ayant au moins un produit publié incomplet ;
- `product.platform_quality_missing` : utilisateurs `platform_role = 'admin'`, si le catalogue
  compte au moins un produit publié incomplet.

Données : `missingImage`, `missingTranslation`, `total`, et pour l'alerte fournisseur
`organizationId` et `organizationName` (le texte nomme l'organisation : un membre peut gérer
plusieurs fournisseurs). Le lien mène à la liste filtrée (images d'abord, sinon traductions) et porte
`organization=<id>` (`productQualityAlertQuery`). Si cette organisation n'est pas la courante,
la liste reçoit la prop `switchTarget` (`{ id, name }`, via
`OrganizationContextService#otherOrganizationOf` : membre, non archivée) et affiche
`OrganizationSwitchNotice`, dont le bouton appelle `organization.switch` puis revient sur la
même page. Organisation courante, étrangère ou archivée : `switchTarget` vaut `null`.

Textes : le polonais utilise un pluriel ICU complet (`one`, `few`, `many`, `other`).

Anti-doublon : un destinataire qui a encore une alerte non lue du même type — pour la même
organisation côté fournisseur — n'en reçoit pas de nouvelle. Les membres des organisations sont
lus en une requête, puis les organisations sont traitées l'une après l'autre. Rappel par mail
après 24 h si la notification reste non lue.
