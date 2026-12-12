# Réglages des filtres du catalogue dans le back-office

> Date : 2026-12-11

Incrément 7 du chantier « filtres du catalogue » (ADR 0009, `docs/catalogue-filters.md`). Les réglages posés par le socle se modifient depuis les écrans d'administration. Aucune migration.

## Attribut

- Section « Filtre et déclinaisons » du formulaire (création et édition) : **liste multiple** (`isMultiple`), **mode de filtre** OU / ET (`filterMode` : `any` / `all`), **axe de déclinaison** (`isVariantAxis`).
- Routes inchangées : `POST admin/attributes`, `PATCH admin/attributes/:id` acceptent les trois champs, tous optionnels.
- « Liste multiple » et le mode ET sont réservés aux listes de valeurs (`type = enum`) : refus en validation sur un autre type, message traduit dans les 9 langues (`validator.shared.messages.listAttributeOnly`). Les contrôles sont désactivés à l'écran pour ces types.

## Ordre des valeurs

- Nouvelle route `PATCH admin/attributes/:id/values/:valueId/move` (`admin.attribute_values.move`), corps `{ direction: 'up' | 'down' }`, ability `canManageAttributes`.
- Flèches monter / descendre sur chaque valeur de l'écran d'édition. Les valeurs de l'attribut sont renumérotées de `0` à `n − 1` ; sans effet en bout de liste.
- Nouvelle action d'audit `attribute_value.reordered`.

## Lien catégorie-attribut

- Colonne « Affiché par défaut » dans le tableau « Attributs associés » d'une catégorie : bascule `isDefaultVisible`, enregistrée immédiatement. Décochée, le filtre est rangé sous « plus de filtres ».
- `POST admin/categories/:categoryId/attributes` et `PATCH …/:id` acceptent `isDefaultVisible` (optionnel, vrai par défaut à l'ajout).

## Comportements notables

- Une ligne gérée par le référentiel (`managed_by = spec`) reste modifiable et reste `spec` : en mode `authoritative`, le déploiement suivant réécrit la valeur du référentiel (badge et encart existants).
- Passer en mode `bootstrap` (`CATALOGUE_REFERENTIAL_MODE=bootstrap` sur l'application web) est une action manuelle de Malo, décrite dans `docs/catalogue-filters.md` : à partir de là le déploiement ne crée plus que ce qui manque et n'écrase plus les réglages saisis.
- Caches : `attributes` invalidé à la modification d'un attribut, `attributeValues` au déplacement d'une valeur. Aucun rafraîchissement de l'index de recherche.
- Les fichiers versionnés du registre de routes (`.adonisjs/client/registry/*`, `.adonisjs/server/routes.d.ts`) sont régénérés pour la nouvelle route.

## Tests

`tests/unit/attribute_settings.spec.ts`, `tests/unit/collections.spec.ts`, `tests/functional/attribute_service.spec.ts`, `tests/functional/category_attribute_service.spec.ts`, `tests/functional/admin_attribute_settings.spec.ts`, `tests/inertia/admin_attribute_settings.spec.ts`, `tests/inertia/admin_category_attributes.spec.ts`, `tests/browser/admin/attribute_settings.spec.ts`.
