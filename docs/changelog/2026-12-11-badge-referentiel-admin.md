# Badge « géré par le référentiel » dans le back-office

> Date : 2026-12-11

Les attributs, valeurs d'attribut et liens catégorie-attribut tenus par le
référentiel versionné (`managed_by = 'spec'`, ADR 0009) sont réécrits à chaque
déploiement. Le back-office le signale désormais ; aucune route, aucun champ ni
aucune règle d'édition ne change (les lignes restent modifiables).

- **Composant `ManagedByBadge`** (`inertia/components/admin/managed_by_badge.vue`) :
  prop `managedBy: CatalogueManager`. Rien pour `admin` ; pour `spec`, un
  `BaseBadge` « Géré par le référentiel » avec icône lucide et infobulle (`title`).
- **Liste des attributs** (`/admin/attributes`) : badge à côté du nom de chaque
  attribut `spec`.
- **Édition d'un attribut** (`/admin/attributes/:id/edit`) : badge sous le titre,
  encart d'avertissement (`BaseAlert`, ton `warning`) au-dessus du formulaire
  (« Cet attribut est géré par le référentiel : vos modifications seront écrasées
  au prochain déploiement. »), et badge sur chaque valeur `spec`.
- **Édition d'une catégorie**, section « Attributs associés » : badge par lien
  `spec`, et encart d'avertissement dès qu'au moins un lien est `spec`.
- **Traductions** (9 langues) : `attributes.managedBy.badge`,
  `attributes.managedBy.hint`, `attributes.managedBy.warning`,
  `categories.attributes.managedWarning`.
- **Tests** : `tests/inertia/managed_by_badge.spec.ts`,
  `tests/inertia/admin_attributes_managed_by.spec.ts`, cas ajoutés à
  `tests/inertia/admin_category_attributes.spec.ts`, parcours navigateur
  `tests/browser/admin/referential_badge.spec.ts`.
