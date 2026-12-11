# Filtres du catalogue : communs et par catégorie

Chantier décidé dans l'[ADR 0009](adr/0009-filtres-catalogue-par-categorie.md). Ce document décrit ce qui est en place ; il est complété à chaque incrément.

| Incrément | Contenu                                                      | État    |
| --------- | ------------------------------------------------------------ | ------- |
| 1         | Socle : colonnes, contraintes, types, transformers           | livré   |
| 2         | Référentiel : chargement des classeurs, configuration, index | à venir |
| 3         | Moteur : OU dans un filtre, ET entre filtres, compteurs      | à venir |
| 4         | Barre de filtres de l'acheteur                               | à venir |
| 5         | Formulaire fournisseur piloté par la catégorie               | à venir |
| 6         | Connecteurs de flux                                          | à venir |
| 7         | Réglages dans le back-office                                 | à venir |
| 8         | Nettoyage (champs d'index morts, liens couleur / matière)    | à venir |

## Socle de données (incrément 1)

Migrations `1794000000070` à `074`, toutes avec `down()`. Elles n'ajoutent que des colonnes avec un défaut en base : aucune ligne existante ne change de comportement.

### Réglages d'un attribut (`attributes`)

| Colonne           | Valeurs        | Sens                                                                             |
| ----------------- | -------------- | -------------------------------------------------------------------------------- |
| `is_multiple`     | booléen        | liste multiple : un produit peut porter plusieurs valeurs                        |
| `filter_mode`     | `any` / `all`  | deux valeurs cochées se combinent en OU (`any`) ou en ET (`all`)                 |
| `is_variant_axis` | booléen        | proposé sur chaque déclinaison (couleur, nuance, taille)                         |
| `managed_by`      | `admin`/`spec` | `spec` : ligne tenue par le référentiel versionné, réécrite à chaque déploiement |

`is_multiple` et `filter_mode` sont indépendants : couleur et matière sont multiples mais en OU, les tailles disponibles sont en ET.

### Valeurs et liens de catégorie

- `attribute_values.position` : rang d'affichage dans l'attribut. Les valeurs sont lues par `position` puis par identifiant (`CatalogueFacetsService`) ou par slug (écran d'édition admin). Tant que le référentiel n'est pas chargé, toutes les positions valent `0` et l'ordre d'avant est conservé.
- `category_attributes.is_default_visible` : faux = le filtre est rangé sous « plus de filtres ».
- `managed_by` existe aussi sur ces deux tables.

### Valeurs portées par un produit (`product_attributes`)

Une ligne porte **exactement une** valeur parmi quatre :

| Colonne              | Usage                              |
| -------------------- | ---------------------------------- |
| `attribute_value_id` | valeur d'une liste                 |
| `value_number`       | nombre (grammage, contenance…)     |
| `value_string`       | texte libre (champ de fiche)       |
| `value_boolean`      | oui / non ; pas de ligne = inconnu |

La base le garantit : `CHECK product_attributes_single_value_check`. Un attribut scalaire (nombre, texte, oui / non) n'a qu'une ligne par produit : index unique partiel `product_attributes_scalar_unique`.

`source` vaut `manual` (saisie) ou `feed` (import de flux). La migration `…073` passe à `feed` les lignes des produits dont `external_id` est renseigné (`database/product_attribute_source.ts`). Les imports n'écrivent pas encore `feed` sur leurs nouvelles lignes (incrément 6).

### Types et transformers

- `shared/types/attribute.ts` : `ATTRIBUTE_FILTER_MODES`, `CATALOGUE_MANAGERS`, `PRODUCT_ATTRIBUTE_SOURCES` et leurs types.
- Côté acheteur, `AttributeType` expose `isMultiple`, `filterMode`, `isVariantAxis` ; `AttributeValueType` expose `position` ; `CategoryAttributeType` expose `isDefaultVisible`, `isMultiple`, `filterMode`. `managedBy` n'est exposé qu'au back-office (`AttributeAdminType`, `AttributeEditType`, `AttributeValueEditType`, `CategoryAttributeEditType`).
- Factories de test : `AttributeFactory` (états `number`, `boolean`, `multipleAll`, `spec`) et `AttributeValueFactory`.

### Back-office : lignes gérées par le référentiel

Une ligne `managed_by = 'spec'` est réécrite à chaque déploiement : le back-office le signale, sans rien verrouiller.

- **Badge « Géré par le référentiel »** (`inertia/components/admin/managed_by_badge.vue`, `BaseBadge` + icône lucide, infobulle `title`) : rien n'est rendu pour `admin`. Il apparaît par ligne dans la liste des attributs, près du titre et sur chaque valeur `spec` dans l'édition d'un attribut, et par lien `spec` dans les attributs associés d'une catégorie.
- **Encart d'avertissement** (`BaseAlert`, ton `warning`) : en haut de l'édition d'un attribut `spec`, et en tête des attributs associés d'une catégorie dès qu'un lien est `spec`.
- Libellés : `attributes.managedBy.{badge,hint,warning}` et `categories.attributes.managedWarning`, dans les 9 langues de l'interface.
- Tests : `tests/inertia/managed_by_badge.spec.ts`, `tests/inertia/admin_attributes_managed_by.spec.ts`, `tests/inertia/admin_category_attributes.spec.ts`, `tests/browser/admin/referential_badge.spec.ts`.

### Déploiement

Rien à faire à la main. Si la migration `…074` s'arrête sur des lignes en infraction, elle n'a rien modifié : corriger les lignes signalées puis relancer `node ace migration:run`.

### Tests

- `tests/functional/product_attribute_constraints.spec.ts` : refus de deux valeurs scalaires, d'une ligne à deux valeurs ou sans valeur, défauts, rétro-remplissage de `source`.
- `tests/unit/transformers/attribute_transformers.spec.ts` : forme exacte des cinq transformers.
- `tests/functional/catalogue_facets.spec.ts`, `tests/functional/admin_attributes.spec.ts` : réglages résolus et ordre des valeurs.
