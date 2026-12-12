# Filtres du catalogue : communs et par catégorie

Chantier décidé dans l'[ADR 0009](adr/0009-filtres-catalogue-par-categorie.md). Ce document décrit ce qui est en place ; il est complété à chaque incrément.

| Incrément | Contenu                                                      | État    |
| --------- | ------------------------------------------------------------ | ------- |
| 1         | Socle : colonnes, contraintes, types, transformers           | livré   |
| 2         | Référentiel : chargement des classeurs, configuration, index | livré   |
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

### Déploiement

Rien à faire à la main. Si la migration `…074` s'arrête sur des lignes en infraction, elle n'a rien modifié : corriger les lignes signalées puis relancer `node ace migration:run`.

### Tests

- `tests/functional/product_attribute_constraints.spec.ts` : refus de deux valeurs scalaires, d'une ligne à deux valeurs ou sans valeur, défauts, rétro-remplissage de `source`.
- `tests/unit/transformers/attribute_transformers.spec.ts` : forme exacte des cinq transformers.
- `tests/functional/catalogue_facets.spec.ts`, `tests/functional/admin_attributes.spec.ts` : réglages résolus et ordre des valeurs.

## Référentiel (incrément 2)

Le client a livré deux classeurs : 12 filtres communs, 158 filtres propres à 45 sous-catégories, 295 champs de fiche. Ils sont chargés par la chaîne suivante.

```
classeurs .xlsx ─► export (à la main) ─► instantanés JSON ─► décisions ─► référentiel voulu ─► écart avec la base ─► écritures
```

| Étape             | Où                                                                                                         |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| Classeurs source  | `database/data/catalogue/spec/source/*.xlsx`                                                               |
| Export            | `scripts/catalogue/export_spec.py` (Python, bibliothèque standard)                                         |
| Instantanés       | `database/data/catalogue/spec/*.json`, une entrée par ligne                                                |
| Décisions         | `database/data/catalogue/spec/decisions.ts`                                                                |
| Référentiel voulu | `shared/helpers/catalogue_spec.ts`, `database/data/catalogue/spec/referential.ts`                          |
| Écart             | `shared/helpers/catalogue_referential_diff.ts`                                                             |
| Écritures         | `app/services/catalogue_referential_service.ts`, appelé par `AttributeSeeder` et `CategoryAttributeSeeder` |

L'application et les tests ne lisent que les JSON. Après une modification d'un classeur :

```bash
python3 scripts/catalogue/export_spec.py
```

```bash
python3 -m unittest discover -s scripts/catalogue -p 'test_*.py'
```

Le script ne tourne ni au build ni en CI ; les JSON sont copiés dans le build (`metaFiles` de `adonisrc.ts`).

### Identité des attributs

Règle générale, sans décision à écrire :

- un **oui / non**, un **nombre** ou un **texte** est partagé par toutes les sous-catégories qui portent le même libellé et la même unité ; son slug vient du libellé français et de l'unité (`contenance-l`, `pliable`) ;
- une **liste** est propre à sa sous-catégorie : `<slug de la sous-catégorie>-<slug du libellé>` (les 32 « Type », les formes, les formats) ;
- une **liste multiple** se filtre en ET (`filter_mode = all`) ;
- un **texte** n'est jamais un filtre : les 3 « Dimensions » cochés filtre dans le classeur restent des champs de fiche (158 lignes filtre, 155 filtres).

Les exceptions vivent dans `decisions.ts` :

| Décision                     | Effet                                                                                                                                                                                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| « Matière », « Composition » | aucun attribut créé : lien de la sous-catégorie vers `material` (37 liens, 22 filtres)                                                                                                                                                                 |
| Synonymes de matière         | « 100 % coton », « Coton brossé », « Papier kraft », « Métal » ajoutés à la liste fermée ; 26 libellés hors liste attendent Virgile, rien n'est créé pour eux                                                                                          |
| Listes partagées             | Genre, Âge minimum, Coupe, Type de maille, Étanchéité, Manches : un attribut, valeurs réunies                                                                                                                                                          |
| Slugs déjà en base           | `ink-type`, `ink-color`, `pen-mechanism`, `touch-stylus`, `bottle-cap`, `cap-panels`, `cap-type`, `cap-closure`, `insulated`, `bottle-capacity` (Contenance en ml), `cap-weight` (Grammage en g/m²) : jamais renommés, leurs valeurs gardent leur slug |
| `size`                       | attribut de taille commun avec l'intégration Midocean, valeurs imposées `xxs` … `5xl`, `kids` ; les 5 « Tailles disponibles » pointent dessus                                                                                                          |
| `taille-couvre-chef`         | « Taille » des casquettes, bonnets et chapeaux                                                                                                                                                                                                         |
| Axes de déclinaison          | `color`, `color-shade`, `size`                                                                                                                                                                                                                         |

Position d'un lien : `10 + (Ordre − 1)` pour un filtre, `100 + rang dans le classeur` pour un champ de fiche. Les tranches d'un filtre numérique sont lues dans son commentaire (« Filtre par tranches : < 400 · 400-600 · > 900 ») ; sans tranches, le filtre sera un intervalle min–max.

En portée `all` : 212 attributs (106 servent de filtre), 302 liens de catégorie. Le test `tests/unit/catalogue_spec.spec.ts` verrouille ces comptes, l'absence de slug en double et la conservation de chaque slug existant.

### Portée et mode

`config/catalogue.ts`, variables validées dans `start/env.ts` :

| Variable                      | Valeurs                       | Défaut                                                                   |
| ----------------------------- | ----------------------------- | ------------------------------------------------------------------------ |
| `CATALOGUE_REFERENTIAL_SCOPE` | `reviewed` / `all`            | `all` en développement, `reviewed` ailleurs (production, staging, tests) |
| `CATALOGUE_REFERENTIAL_MODE`  | `authoritative` / `bootstrap` | `authoritative`                                                          |

- `reviewed` : le référentiel d'aujourd'hui (couleurs, matières, 11 attributs de 3 sous-catégories) plus les lignes dont le Statut vaut « Validé ». Aucune ligne n'est validée à ce jour : la production garde ses 3 sous-catégories.
- `all` : toutes les lignes sauf « Supprimer ».
- `authoritative` : le référentiel fait foi. Ses lignes sont marquées `managed_by = spec`, réécrites si elles diffèrent, retirées si elles disparaissent du référentiel.
- `bootstrap` : seules les lignes manquantes sont créées, en `managed_by = admin`. Rien n'est écrasé ni retiré : l'admin a la main. La bascule est une décision de Malo, à faire quand Virgile aura validé.

Le chargement est **par écart** (un second passage n'écrit rien), dans **une transaction**, et **sans perte** : un attribut ou une valeur encore portés par un produit ou une déclinaison, ou une famille de couleur dont dépend une nuance, ne sont jamais supprimés. L'attribut est seulement détaché de ses catégories, et la ligne gardée est journalisée (`catalogue referential: rows still used by products kept`). Les liens couleur / matière posés au niveau 1 ne sont pas retirés (incrément 8). Après une écriture, les caches `attributes` et `attributeValues` sont invalidés dans tous les process.

Les libellés sont semés en français ; les 8 autres langues passent par la chaîne de traduction existante, lancée à la main.

Effet transitoire en portée `all` (développement, staging) : le formulaire fournisseur liste tous les attributs filtrables tant que l'incrément 5 ne l'a pas piloté par la catégorie.

### Back-office : lignes gérées par le référentiel

Une ligne `managed_by = 'spec'` est réécrite à chaque déploiement : le back-office le signale, sans rien verrouiller.

- **Badge « Géré par le référentiel »** (`inertia/components/admin/managed_by_badge.vue`, `BaseBadge` + icône lucide, infobulle `title`) : rien n'est rendu pour `admin`. Il apparaît par ligne dans la liste des attributs, près du titre et sur chaque valeur `spec` dans l'édition d'un attribut, et par lien `spec` dans les attributs associés d'une catégorie.
- **Encart d'avertissement** (`BaseAlert`, ton `warning`) : en haut de l'édition d'un attribut `spec`, et en tête des attributs associés d'une catégorie dès qu'un lien est `spec`.
- Libellés : `attributes.managedBy.{badge,hint,warning}` et `categories.attributes.managedWarning`, dans les 9 langues de l'interface.
- Tests : `tests/inertia/managed_by_badge.spec.ts`, `tests/inertia/admin_attributes_managed_by.spec.ts`, `tests/inertia/admin_category_attributes.spec.ts`, `tests/browser/admin/referential_badge.spec.ts`.
