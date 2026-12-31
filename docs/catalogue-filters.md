# Filtres du catalogue : communs et par catégorie

Chantier décidé dans l'[ADR 0009](adr/0009-filtres-catalogue-par-categorie.md). Ce document décrit ce qui est en place ; il est complété à chaque incrément.

| Incrément | Contenu                                                      | État    |
| --------- | ------------------------------------------------------------ | ------- |
| 1         | Socle : colonnes, contraintes, types, transformers           | livré   |
| 2         | Référentiel : chargement des classeurs, configuration, index | livré   |
| 3         | Moteur : OU dans un filtre, ET entre filtres, compteurs      | livré   |
| 4         | Barre de filtres de l'acheteur                               | livré   |
| 5         | Formulaire fournisseur piloté par la catégorie               | à venir |
| 6         | Connecteurs de flux                                          | à venir |
| 7         | Réglages dans le back-office                                 | livré   |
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

- `reviewed` : le référentiel d'aujourd'hui (couleurs, matières, 11 attributs de 3 sous-catégories) plus les lignes dont le Statut vaut « Validé ». Seules les 5 « Tailles disponibles » du textile sont validées à ce jour (champ et filtre, 12 déc. 2026) : la production reçoit l'attribut `size` et ses 5 liens, utilisés par l'import des flux fournisseurs.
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

## Moteur (incrément 3)

Règle : **OU dans un filtre, ET entre filtres**. Deux valeurs cochées d'un même filtre élargissent la liste, deux filtres différents la resserrent. Exceptions : les certifications et les listes multiples en mode `all` (`filter_mode`), où toutes les valeurs cochées sont exigées.

### Une seule traduction des filtres

```
URL ──read──▶ ProductDirectoryFilters ──toEngineFilter──▶ ProductSearchFilter ──┬─▶ buildProductFilter  (Meilisearch)
                                                                              └─▶ applyProductFilter  (PostgreSQL)
```

- `CatalogueFilterService.read(qs)` lit l'URL (`parseProductDirectoryFilters`, tolérant) puis écarte ce que le référentiel ne connaît pas (`sanitizeAttributeFilters`) : une tranche dont le slug ne désigne aucun attribut, un oui / non qui ne désigne aucun attribut oui / non.
- `toEngineFilter(filters, context, excluded)` (`shared/helpers/catalogue_engine_filter.ts`, pur) est **la** traduction : recherche, relâchements, produits sponsorisés et compteurs passent par elle. Le contexte vient du cache des données de référence (attributs, valeurs, catégories, lus sans copie) et du début de la fenêtre « Nouveautés ».
- `groupAttributeFilters` (`shared/helpers/catalogue_filters.ts`) regroupe les valeurs cochées par attribut, avec son mode (`any` / `all`) ; familles et nuances de couleur forment **un seul** groupe en OU ; un oui / non est désigné par le slug de son attribut ; une valeur absente du référentiel reste une contrainte à part, en ET (un identifiant inconnu ne doit jamais élargir les résultats).
- Le filtre résolu (`ProductSearchFilter`, `shared/types/search.ts`) est rendu deux fois : `buildProductFilter` (`meilisearch_engine.ts`) et `applyProductFilter` (`app/services/product_filter_query.ts`), seul constructeur de requête PostgreSQL, partagé par `ProductCatalogueService` (navigation, produits sponsorisés) et `ProductSearchService.reload` (revérification après le moteur).

### Prédicats

| Filtre                  | Meilisearch                                                               | PostgreSQL                                                   |
| ----------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Liste en OU             | `attributes.<slug> IN [ids]`                                              | une sous-requête `IN (ids)` par attribut                     |
| Liste en ET             | un `attributes.<slug> = id` par valeur                                    | une sous-requête par valeur                                  |
| Couleur                 | `(attributes.color IN [familles] OR attributes.color-shade IN [nuances])` | valeur dans la liste, ou `parent_value_id` dans les familles |
| Oui / non               | `attributes.<slug> = 1`                                                   | `value_boolean = true`                                       |
| Tranche d'attribut      | `(attributes.<slug> >= min AND < max)`, OU entre tranches                 | `value_number` dans l'intervalle                             |
| Catégorie               | `categoryId IN [X + sous-catégories]`                                     | `category_id IN (…)`                                         |
| Provenance              | `originZone IN [zones élargies]`                                          | `origin_zone IN (…)`                                         |
| Fournisseur             | `supplierId IN [ids]`                                                     | `supplier_id IN (…)`                                         |
| Certifications (ET)     | un `certificationIds = id` par label                                      | une sous-requête par label                                   |
| Prix                    | tranches en OU, `priceMin >= priceFrom`, `priceMin <= priceMax`           | mêmes bornes sur `price_min`                                 |
| Quantité minimum, délai | `moq <= moqMax`, `leadTimeDays <= leadTimeMax`                            | `min_quantity`, `lead_time_days`                             |
| Nouveautés              | `releasedAt >= seuil`                                                     | `released_at >= seuil`                                       |

Une catégorie parente inclut ses sous-catégories (`categoryWithDescendants`) ; la provenance « Europe » inclut la France (`expandOriginZones`).

### Filtres de l'URL

| Paramètre                           | Sens                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------- |
| `attributeValueIds`                 | valeurs cochées, tous attributs confondus (regroupées par le référentiel) |
| `attributeFlagIds`                  | **nouveau** : identifiants des attributs oui / non cochés                 |
| `attributeRanges`                   | tranches d'attribut `slug:min:max`                                        |
| `priceBuckets`                      | tranches de prix `< 1 · 1-3 · 3-5 · 5-10 · 10-25 · > 25 €`                |
| `priceFrom`                         | **nouveau** : prix minimum, borne incluse                                 |
| `priceMax`, `moqMax`, `leadTimeMax` | plafonds, bornes incluses                                                 |
| `originZones`                       | `france`, `europe` (France incluse), `other`                              |

Retirés : `madeInEurope` (un ancien lien `madeInEurope=1` ou `=true` est lu comme `originZones=europe`), `markingTechniqueIds` et `moqBuckets` (ignorés ; la quantité minimum est le plafond `moqMax`, proposé à l'écran par les seuils `MOQ_THRESHOLDS` : 25, 50, 100, 250, 500, 1000).

La fenêtre « Nouveautés » est en **mois** : `config/catalogue.ts` (`newProductWindowMonths`, 6 par défaut, variable `CATALOGUE_NEW_PRODUCT_MONTHS`), calculée au seul endroit `app/services/new_product_window.ts`.

### Document d'index

Aucun champ nouveau, **aucune réindexation**. `attributes.<slug>` vaut `[1]` pour un oui (un « non » n'y figure pas) et `embeddingText` cite le nom d'un attribut oui / non vrai. `madeInEurope` et `markingTechniqueIds` ne sont plus interrogés mais restent émis et filtrables jusqu'à l'incrément 8.

### Compteurs

`CatalogueFacetCountService.forCatalogue(filters, locale)` remplace les six appels du contrôleur et rend toutes les barres (`CatalogueFacetsType`) :

- une facette en **OU** (catégorie, provenance, prix, quantité minimum, fournisseur, couleur, attribut en mode `any`, tranches) est comptée avec tous les autres filtres, **sans sa propre sélection** — pour le prix : tranches, `priceFrom` et `priceMax` ;
- une facette en **ET** (certifications, attribut en mode `all`) est comptée avec sa sélection ;
- **un appel groupé** (`facetDistribution` sur plusieurs champs) sert les facettes sans sélection, puis **un appel par facette en OU filtrée** (`countedFacets`, `facetCountCalls`) ; le stock, masqué à l'écran, n'est pas compté ;
- l'arbre des catégories reçoit la distribution de `categoryId` sommée par parent (`categoryTreeCounts`) ; « Europe » compte aussi la France (`enumFacets`).

Les services de facettes ne font plus que la mise en forme (`CatalogueCertificationFacetService`, `CatalogueSupplierFacetService`, `CatalogueFacetBarService.attributes` ; prix, quantité minimum, provenance et attributs par les fonctions pures de `shared/helpers/catalogue_facet_counts.ts`). Moteur inerte ou injoignable : aucune barre n'a de compteur (`hasCounts: false`), toutes les options restent proposées.

Props de la page catalogue : `categoryFacet` (compteurs de l'arbre), `facetBar` (attributs de la catégorie), `commonFacetBar` (couleur, nuances, matière, disponibles sans catégorie), `certificationFacet`, `supplierFacet`, `numericFacets` (`price.buckets`, `moq.thresholds`), `enumFacets`. Chaque attribut de barre porte `isDefaultVisible`, `isMultiple`, `filterMode` et `flagCount` (compteur du « oui »). L'écran qui les consomme est décrit dans « Barre acheteur (incrément 4) ».

### Interprétation d'une phrase, jeu de référence

Les techniques de marquage sortent du vocabulaire, du schéma, de la consigne et des pastilles. « Fabriqué en Europe » pose la seule zone `europe`. Dans le jeu de requêtes de référence, la zone remplace `madeInEurope` et une valeur est désignée par attribut + valeur (`{ attribute: 'color', value: 'blue' }`).

### Ce qui reste

La colonne `made_in_europe` (zone d'origine, badge, formulaire), le référentiel des techniques de marquage, les positions de marquage, le champ d'index texte `markingTechniques`, les clés historiques des événements de recherche.

### Tests

- Unitaires : `tests/unit/{catalogue_filter_groups,catalogue_engine_filter,catalogue_facet_counts,new_product_window,product_search_params,meilisearch_engine}.spec.ts`.
- Services et contrôleur : `tests/functional/{catalogue_filter_service,catalogue_facet_count,catalogue_filter_semantics,catalogue_facet_bar,catalogue_certification_facet,catalogue_supplier_facet,product_search,product_numeric_facets,product_ceiling_filters}.spec.ts`.
- **Parité moteur / PostgreSQL** : `tests/functional/search_filter_parity.spec.ts`, contre un vrai Meilisearch (job CI `test-search`, ignorée sans `MEILISEARCH_HOST`). Les cas (`tests/utils/catalogue_filter_fixtures.ts`) sont les mêmes que ceux de la spec PostgreSQL : OU dans un filtre, ET entre filtres, listes en ET, famille de couleur → nuances, Europe ⊃ France, parent ⊃ sous-catégories, filtre et compteur sur un slug couvert par le seul motif `attributes.*`.
- Écran : `tests/inertia/{products,use_catalogue_filters,catalogue_toolbar}.spec.ts`, `tests/browser/products/catalogue_filters.spec.ts`.

## Barre acheteur (incrément 4)

`inertia/components/catalogue_filters.vue` se construit sur le **registre des filtres communs**, puis ajoute le bloc de la catégorie choisie. Aucune migration, aucune réindexation.

### Registre des filtres communs

`COMMON_FILTER_REGISTRY` (`shared/types/catalogue_filters.ts`) : **l'ordre du tableau est l'ordre d'affichage**, `visibility` range chaque filtre.

| Ordre | Clé              | Place               | Contrôle                                                                 |
| ----- | ---------------- | ------------------- | ------------------------------------------------------------------------ |
| 1     | `category`       | affiché             | arbre catégorie > sous-catégorie, compteurs (`category_tree.vue`)        |
| 2     | `origin`         | affiché             | 3 cases ; « Europe » inclut la France, origine inconnue sous aucune case |
| 3     | `color`          | affiché             | pastilles des familles, « Plus de couleurs » déplie les nuances          |
| 4     | `material`       | affiché             | cases ; avec compteurs, valeurs présentes seulement                      |
| 5     | `price`          | affiché             | tranches + champs « Min » et « Max » (pas de curseur)                    |
| 6     | `moq`            | affiché             | seuils « ≤ N », un seul choix (radios)                                   |
| 7     | `eco`            | affiché             | case                                                                     |
| 8     | `supplier`       | affiché             | liste avec recherche                                                     |
| 9     | `certifications` | « plus de filtres » | cases par domaine, en ET (mention « Tous les critères cochés »)          |
| 10    | `newOnly`        | « plus de filtres » | case                                                                     |
| —     | `stock`          | masqué (#325)       | aucun rendu ; le filtre d'URL et le composable sont conservés            |

Le registre est aussi la **seule déclaration des slugs d'attributs communs** : `color`, `color-shade`, `material` (`COMMON_FILTER_ATTRIBUTE_SLUGS` s'en déduit). `MATERIAL_ATTRIBUTE_SLUG` de `shared/types/certification.ts` et de `shared/helpers/catalogue_spec.ts`, et l'attribut matière de `SearchReferenceService`, le relisent. Déplacer un filtre (ordre, « plus de filtres », masqué) se fait dans le registre, sans toucher aux composants ; `common_filter.vue` rend un filtre d'après sa clé.

### Bloc de la catégorie

Les attributs de `facetBar` s'affichent dans l'ordre reçu. `layoutBarAttributes` (`shared/helpers/catalogue_filter_bar.ts`) les répartit :

- `color`, `color-shade` et `material` peuvent figurer dans `facetBar` **et** dans `commonFacetBar` : ils ne sont gardés qu'**une fois**, à leur place de filtre commun (la version commune l'emporte, celle de la catégorie sert de repli) ;
- `isDefaultVisible` vrai : affiché sous les filtres communs ; faux : rangé sous « plus de filtres », après les filtres communs qui s'y trouvent.

Un contrôle par type (`facetControl`, rendu par `facet_group.vue`) :

| Attribut             | Contrôle                                       | Filtre posé                        |
| -------------------- | ---------------------------------------------- | ---------------------------------- |
| liste (`any`)        | cases                                          | `attributeValueIds`                |
| liste (`all`)        | cases + mention « Tous les critères cochés »   | `attributeValueIds`                |
| oui / non            | une case « Oui » (décochée : pas de filtre)    | `attributeFlagIds`                 |
| nombre à tranches    | une case par tranche                           | `attributeRanges` (`slug:min:max`) |
| nombre sans tranches | champs « Min » et « Max » (`range_inputs.vue`) | un `attributeRanges` par attribut  |

L'intervalle libre d'un nombre sans tranches réutilise `attributeRanges` : aucun paramètre d'URL ni prédicat nouveau, mais le maximum est **exclu** (`[min, max[`, comme une tranche). Les bornes de prix (`priceFrom`, `priceMax`), elles, sont incluses.

### Comportements

- **Sans moteur** (`hasCounts` faux partout) : la barre reste entière, sans compteur ; toutes les options sont proposées. Avec compteurs, une option sans produit est masquée sauf si elle est cochée (`isFacetOptionVisible`), y compris dans l'arbre (la catégorie choisie et son parent restent visibles).
- **Arbre** : `ProductCatalogueService.availableCategories` ajoute les parents des sous-catégories qui ont des produits, jusqu'à la racine. Les sous-catégories ne s'affichent que sous la catégorie dépliée (celle choisie, ou le parent de celle choisie). `featuredCategories` (accueil) écarte ces parents sans produit à eux.
- **« Plus de filtres »** : replié d'emblée, ouvert dès qu'un filtre y est posé (`countMoreFilters`) ; replié, le bouton annonce leur nombre. Son contenu reste dans le DOM.
- **Champs min et max** : appliqués à la touche Entrée ou à la sortie du champ, jamais à chaque frappe ; un minimum supérieur au maximum les échange (`normalizeBounds`).
- **Changer de catégorie** vide les valeurs, oui / non et tranches d'attributs, comme avant.
- **Pastilles** (`shared/helpers/search_chips.ts`) : `priceFrom` et chaque `attributeFlagIds` ont la leur ; `SearchReferenceService.labels` rend les noms des attributs oui / non (`attributeFlags`). Tranches de prix, tranches d'attribut, nouveautés et stock restent sans pastille.

### Tests

- Unitaires : `tests/unit/{catalogue_filter_bar,category_tree,search_chips}.spec.ts`.
- Services : `tests/functional/reference_data_version_store.spec.ts` (catégories disponibles et parents), `tests/functional/search_interpretation.spec.ts` (libellés et pastilles).
- Écran : `tests/inertia/{catalogue_filters,catalogue_filter_components,products,use_catalogue_filters,search_filter_chips}.spec.ts`.
- Navigateur : `tests/browser/products/catalogue_filter_bar.spec.ts` (« Écriture > Stylos », « Bille » puis « Roller », rechargement ; prix minimum et pastille ; « plus de filtres ») et `catalogue_filters.spec.ts`. Le seed de démo n'a pas de produit dans « Écriture > Stylos » : la spec crée ses stylos avec les factories.

## Réglages dans le back-office (incrément 7)

Les colonnes du socle se règlent depuis les écrans d'administration des attributs et des catégories. Aucune migration, aucune réindexation.

| Réglage            | Colonne                                  | Écran                                             | Route                                                                             |
| ------------------ | ---------------------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------- |
| Liste multiple     | `attributes.is_multiple`                 | attribut, section « Filtre et déclinaisons »      | `POST admin/attributes`, `PATCH admin/attributes/:id`                             |
| Mode de filtre     | `attributes.filter_mode`                 | idem (OU = `any`, ET = `all`)                     | idem                                                                              |
| Axe de déclinaison | `attributes.is_variant_axis`             | idem                                              | idem                                                                              |
| Ordre des valeurs  | `attribute_values.position`              | attribut, flèches monter / descendre d'une valeur | `PATCH admin/attributes/:id/values/:valueId/move` (`admin.attribute_values.move`) |
| Affiché par défaut | `category_attributes.is_default_visible` | catégorie, tableau « Attributs associés »         | `POST` et `PATCH admin/categories/:categoryId/attributes[/:id]`                   |

Droits : les abilities existantes, `canManageAttributes` et `canManageCategories` (admin plateforme). Chaque écriture est tracée dans le journal d'audit : `attribute.updated` et `category_attribute.updated` portent les réglages avant / après, `attribute_value.reordered` (nouvelle action) porte l'ordre des identifiants avant / après.

### Règles

- **« Liste multiple » et le mode ET sont réservés aux listes de valeurs** (`type = enum`). Le validateur refuse `isMultiple = true` ou `filterMode = all` sur un nombre, un texte ou un oui / non (`shared/helpers/attribute_settings.ts`, règle `listAttributeOnly` de `app/validators/attribute.ts`, message `validator.shared.messages.listAttributeOnly` dans les 9 langues). À l'écran, les deux contrôles sont désactivés pour ces types, avec la raison. Les valeurs neutres (`false`, `any`) et l'axe de déclinaison sont acceptés pour tout type. Les deux réglages restent indépendants l'un de l'autre : couleur et matière sont multiples en OU.
- **Ordre des valeurs** : `AttributeService.moveValue` échange la valeur avec sa voisine dans l'ordre affiché (`position` puis slug), puis renumérote toutes les valeurs de l'attribut de `0` à `n − 1`. Un attribut jamais ordonné (positions toutes à `0`) le devient donc au premier déplacement. En bout de liste, rien n'est écrit ni tracé. Une valeur ajoutée depuis le back-office naît en position `0` : elle se range ensuite avec les flèches.
- **« Affiché par défaut »** décoché range le filtre sous « plus de filtres » de la barre de l'acheteur. La bascule enregistre immédiatement, comme « obligatoire » et « filtre ». Un lien ajouté depuis le back-office est affiché par défaut.
- **`managed_by` ne change pas** : une ligne `spec` modifiée reste `spec`. Les champs ne sont pas masqués pour elle ; le badge et l'encart d'avertissement préviennent qu'en mode `authoritative` le prochain déploiement réécrira la valeur du référentiel.
- **Caches et index** : une modification d'attribut invalide le cache `attributes`, un déplacement de valeur le cache `attributeValues` (process courant, les autres rechargent à expiration). Les liens de catégorie ne sont pas en cache. Aucun de ces réglages ne touche l'index de recherche : ni les documents ni les réglages Meilisearch ne sont rafraîchis.

### Passer en mode `bootstrap`

Tant que `CATALOGUE_REFERENTIAL_MODE` vaut `authoritative` (défaut), chaque déploiement réécrit les lignes `spec` : un réglage saisi dans le back-office sur une de ces lignes est perdu au déploiement suivant.

Quand le client a validé le référentiel, **Malo** pose `CATALOGUE_REFERENTIAL_MODE=bootstrap` sur l'application web (variable d'environnement Clever Cloud), puis redéploie. C'est une action manuelle, à faire une fois ; rien dans le code ne la déclenche.

À partir de là :

- le déploiement ne crée plus que ce qui manque (attributs, valeurs, liens absents), en `managed_by = admin` ;
- il n'écrase plus et ne retire plus rien : les réglages saisis dans le back-office font foi ;
- les lignes déjà marquées `spec` ne sont plus réécrites, mais gardent leur marquage : le badge et l'encart d'avertissement restent affichés alors qu'ils ne s'appliquent plus. Limite connue, à traiter si le mode `bootstrap` devient définitif.

Revenir à `authoritative` réapplique le référentiel au déploiement suivant et écrase les réglages saisis sur les lignes qu'il décrit.

### Tests

- `tests/unit/attribute_settings.spec.ts`, `tests/unit/collections.spec.ts` (`moveItem`).
- `tests/functional/attribute_service.spec.ts`, `tests/functional/category_attribute_service.spec.ts` : services contre la base.
- `tests/functional/admin_attribute_settings.spec.ts` : routes (nominal, refus d'autorisation, erreurs de validation et message traduit).
- `tests/inertia/admin_attribute_settings.spec.ts`, `tests/inertia/admin_category_attributes.spec.ts`.
- `tests/browser/admin/attribute_settings.spec.ts` : les trois parcours, avec rechargement et relecture en base.

## Saisie fournisseur et flux (incrément 5)

- **Formulaire produit par catégorie** : les caractéristiques affichées sont celles de la catégorie choisie et de ses ancêtres (`CatalogueFacetsService.resolveForCategory`), dans l'ordre du classeur. Les filtres de recherche viennent d'abord, les champs de fiche ensuite. Changer de catégorie recharge seulement la prop `facets` (`router.reload({ only: ['facets'] })`) ; la saisie en cours est conservée.
- **Saisie typée** (`product_facet_field.vue`) : liste multiple en cases à cocher, liste simple en sélecteur, nombre avec son unité, oui / non / « non renseigné », texte.
- **Écriture** (`ProductAttributeService`, ADR 0009) :
  - saisie fournisseur (`source = manual`) : remplace ce que le produit porte pour les attributs autorisés, c'est-à-dire ceux de sa catégorie, de ses ancêtres et les attributs communs. Un attribut hors de la catégorie est ignoré sans erreur ; une valeur hors type (nombre négatif, texte vide) lève `E_PRODUCT_ATTRIBUTE_VALUE_INVALID` (422) ;
  - flux (`source = feed`, import) : remplace seulement les lignes `feed` et ne recouvre jamais un attribut saisi à la main. Une saisie manuelle ensuite remplace les lignes du flux.
- **Requête** : `attributeScalars: [{ attributeId, valueNumber?, valueBoolean?, valueString? }]` s'ajoute à `attributeValueIds`. Une valeur vide retire la ligne.
- **Fiche publique** : les nombres s'affichent sans zéros décimaux suivis de leur unité, les oui / non s'affichent « Oui » / « Non » (`ProductDetailAttributeType` expose `unit` et `valueBoolean`).

- **Repli de provenance** : une fiche sans origine propre (pays absent ou inconnu, pas de « fabriqué en Europe ») prend la zone de la réponse de son fournisseur à l'activation (`supplier_profiles.default_origin_scope`) : France → `france`, Europe → `europe`, hors Europe → `other`, « selon le produit » → aucune zone. L'origine propre garde toujours la priorité. Règle pure : `deriveOriginZone` (`shared/helpers/product_origin.ts`) ; `ProductOriginService.deriveZone` la reçoit de ses cinq appelants (création et mise à jour produit, import de flux, indexation, seed de démo). L'indexation, qui recalcule la zone à chaque passage, lit la provenance des fournisseurs du lot (`defaultScopesForSuppliers`) pour ne pas effacer le repli. Changer la réponse (`SupplierProfileService.upsertForOrganization`) recale la zone des produits de l'organisation en base dans la transaction du profil (`ProductOriginService.refreshOrganization`), puis met en queue leur réindexation (`IndexOrganizationProductsJob`). Rattacher ou détacher une fiche fournisseur (`AdminSupplierLinkService`) recale de même la zone de ses produits (`refreshSupplier`). Les écritures se font par lots de `searchConfig.batchSize`.
- **Démo typée** : `ProductSeeder` écrit les caractéristiques par `ProductAttributeService.replaceManual` (plus de `sync` du pivot) : listes, nombres avec unité (contenance des gourdes en ml, grammage de la casquette en g/m²), oui / non (isotherme). Seuls les attributs de la catégorie du produit sont écrits ; le seeder reste idempotent (remplacement d'ensemble).

Restent à faire dans cet incrément : complétude (familles « caractéristique obligatoire manquante » et « origine non renseignée ») et axes de déclinaison dans les lignes de variante.
