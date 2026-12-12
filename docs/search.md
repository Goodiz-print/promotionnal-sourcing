# Recherche (Meilisearch)

Moteur de recherche hybride (mots-clés + vecteurs) des produits, décidé par l'[ADR 0002](adr/0002-recherche-meilisearch-hybride.md) (#112). Le catalogue public (recherche par terme) et le sélecteur de produit des demandes de devis interrogent Meilisearch quand il est disponible ; la navigation sans terme (catégories, filtres, tri par prix) reste servie par PostgreSQL. Il n'y a plus de repli de recherche sur PostgreSQL : moteur indisponible, la recherche l'est aussi, avec un message explicite.

## Principe

- **PostgreSQL est la source de vérité.** Meilisearch est un index de lecture qu'on peut jeter et reconstruire.
- **Rien n'est écrit dans Meilisearch depuis une requête HTTP** : toute écriture qui change l'index met un job en queue.
- **Le document est reconstruit depuis la base à chaque passage**, jamais depuis un état mémorisé : synchroniser deux fois, dans le désordre ou après un échec donne le même index.
- **Sans `MEILISEARCH_HOST`, tout est inerte** (dev, test, CI) : `NullSearchEngine` est lié, aucun job n'est mis en queue, aucune connexion n'est tentée.

## Configuration

| Variable              | Rôle                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------- |
| `MEILISEARCH_HOST`    | URL de l'instance (ex. `http://localhost:7700`). Absente = indexation désactivée.       |
| `MEILISEARCH_API_KEY` | Clé autorisant l'écriture dans l'index (clé master ou clé dédiée). Jamais dans l'image. |

`config/search.ts` : `index` = `products_<NODE_ENV>` (un Meilisearch partagé entre environnements ne mélange pas leurs fiches), `adminIndex` = `admin_products_<NODE_ENV>` (recherche du back-office, voir « Recherche produit du back-office »), `batchSize` (500), `taskTimeoutMs`. Instance locale : `docker compose up -d` (voir `docs/deploiement.md`).

## Document d'index (`ProductSearchDocument`)

`id`, `slug`, `reference` (référence interne `PFC-000123` ; la référence du fournisseur n'est volontairement pas indexée), `categoryId`, `supplierId`, `madeInEurope` (plus interrogé depuis l'incrément 3 des filtres, encore émis jusqu'à l'incrément 8), `originCountry`, `originZone` (provenance dérivée, voir « Provenance et Nouveautés »), `releasedAt` (date de sortie en **timestamp Unix secondes**, ou `null`), `isEco` (filtre « Éco-responsable » dérivé, voir « Conformité »), `stockStatus` (statut de stock agrégé au niveau produit, dérivé, voir « Stock »), `priceMin` (palier le plus bas en **nombre**, ou `null`) et `moq` (quantité minimum de commande, voir « Tranches numériques »), `attributeValueIds` (facettes, toutes valeurs confondues), `certificationIds` (labels de conformité, voir « Certifications »), `attributes` (facettes **aplaties par slug** : `attributes.color`, `attributes.color-shade`, `attributes.material`… — voir ci-dessous), `names` et `descriptions` **par langue de contenu** (`names.fr`, `names.en`…), et `embeddingText` (le texte que Meilisearch vectorise : voir « Vectorisation »).

Réglages (`productIndexSettings`) : attributs cherchables `names`, `descriptions`, `reference` — un seul attribut par famille couvre toutes les langues, **ajouter une langue ne change aucun réglage** (les 32 langues de contenu sont actives, #97 ; la recherche reste multilingue sur toutes les sous-clés, la locale de l'utilisateur n'entre pas dans la requête) ; attributs filtrables `categoryId`, `supplierId`, `madeInEurope`, `originCountry`, `originZone`, `releasedAt`, `isEco`, `stockStatus`, `priceMin`, `moq`, `attributeValueIds`, `certificationIds`, **plus le motif `attributes.*`**, déclaré une fois en fin de liste (`ATTRIBUTE_FACETS_RULE` : réglage granulaire Meilisearch ≥ 1.14, `filter.equality` pour `=` / `IN` et les distributions, `filter.comparison` pour les tranches numériques, `facetSearch` coupé) — tout attribut, présent ou à venir, est filtrable sans réappliquer les réglages ni réindexer (ADR 0009) ; `faceting.maxValuesPerFacet` relevé à `1000` (comptage exact des buckets prix/MOQ transverses) ; embedder `default` (voir « Vectorisation »), retiré des réglages quand il est coupé. Les réglages sont réappliqués au premier envoi d'un processus, à chaque `search:reindex`, à la fin de chaque déploiement (`node ace search:sync-settings`, sans réindexation ; à lancer aussi à la main après un changement de réglage), et quand un nom ou un synonyme du référentiel change (`SearchSyncService.queueSettings()`). Un changement de `category_attributes.is_filter` ne les touche plus : `is_filter` décide seulement des facettes affichées et demandées au moteur.

Seuls les produits **visibles** sont indexés : actifs, d'une fiche fournisseur **rattachée** à une organisation non archivée ni rejetée, non rejetés par la modération — la même règle que la fiche publique, lue dans la colonne stockée `products.is_publicly_visible` (scope `Product.publiclyVisible`, #337, voir `docs/catalogue.md`). Une fiche importée **sans organisation** (en attente de l'accord du fournisseur) n'est pas publiée : ses produits ne sont ni dans l'index ni dans les résultats (#240, voir « Fiches non rattachées »).

### Facettes attributs (dont couleur N1/N2) — ÉTAPE 1 du modèle produit

`attributeValueIds` porte **toutes** les valeurs de facette d'un produit, sans
distinction d'attribut : la couleur **famille** (N1) et **nuance** (N2), la
matière, et les attributs propres aux catégories (voir `docs/catalogue.md`,
§ « Attributs filtrables par catégorie »). Le filtre `attributeValueIds = X AND
attributeValueIds = Y` exige donc **toutes** les valeurs cochées — le ET fiable
s'applique tel quel aux nouvelles facettes, sans changement du moteur. Le
**backfill** se fait par `node ace search:reindex` : les nouveaux identifiants de
valeur entrent dans l'index au passage, aucun nouveau champ n'est à déclarer.

### Facettes aplaties par slug et distributions (2e PR — livré)

En plus de `attributeValueIds`, chaque document porte un objet **aplati par slug
d'attribut** `attributes.<slug>` (`attributes.color`, `attributes.color-shade`,
`attributes.material`, `attributes.cap-panels`…), construit par
`ProductIndexService.flattenedFacets` :

- une valeur énumérée porte son **identifiant** (`attribute_values.id`) sous le
  slug de son attribut ;
- la couleur **famille** (N1) est émise sous `attributes.color` **même quand le
  produit ne porte qu'une nuance** (N2) : elle est dérivée du `parent_value_id`
  de la nuance ;
- un attribut numérique porte sa **valeur brute**.

Ces champs sont tous déclarés `filterableAttributes` (donc facettables) par un
**motif unique** `attributes.*` (`ATTRIBUTE_FACETS_RULE` dans
`meilisearch_engine.ts`, `FACET_FIELD_PATTERN` dans `shared/types/search.ts`) :
aucune liste de slugs n'est dérivée de la base, un nouvel attribut est filtrable
dès qu'un document le porte. `SearchEngine.facetDistribution({ query, filter, facets })`
renvoie alors les **distributions de facettes** (compteurs par valeur) de
Meilisearch (`search` avec `facets` et `limit: 0`).

`CatalogueFacetBarService.attributes(categoryId, locale)` rend les attributs
filtrables de la barre, **sans compteur** : ceux de la catégorie
(`CatalogueFacetsService.resolveFilters`, propres + hérités des ancêtres ; vide
sans catégorie) et les attributs communs (couleur, nuances, matière). Les
compteurs viennent de `CatalogueFacetCountService` (un appel groupé au moteur,
plus un appel par facette en OU filtrée, comptée sans sa propre sélection) et
sont fusionnés par `attributeFacetBar` ; moteur inerte ou injoignable, les
attributs sont renvoyés sans compteur (`hasCounts: false`, `count: null`). Voir
« Moteur (incrément 3) » dans [`catalogue-filters.md`](catalogue-filters.md).

Depuis l'incrément 3 des filtres, les valeurs cochées sont filtrées sur
`attributes.<slug>` : **OU** entre les valeurs d'un même attribut (`IN`), **ET**
entre attributs, familles et nuances de couleur en un seul groupe. Le
**backfill** est `node ace search:reindex` (réapplique les réglages — dont les
`attributes.<slug>` filtrables dérivés de la base — et réécrit tous les
documents avec leur objet `attributes`). Frontend : `inertia/pages/products/index.vue`,
`inertia/components/catalogue_filters.vue` + `inertia/components/catalogue/facet_group.vue`
(pastille hex des couleurs, compteurs, tranches numériques).

### Provenance et Nouveautés — ÉTAPE 2 du modèle produit (écarts 9 et 5)

Deux facettes de fiche s'ajoutent aux réglages `filterableAttributes` :

- **`originZone`** (provenance à 3 états, écart 9) : `france` / `europe` / `other`,
  ou `null` quand l'origine est inconnue (exclue des cases France/Europe). C'est
  une colonne **dérivée** (`products.origin_zone`), jamais saisie : calculée par
  `ProductOriginService.deriveZone(originCountry, madeInEurope)` (France si `FR`,
  Europe si pays ∈ UE/EEE ou `made_in_europe`, autre si pays connu hors Europe,
  `null` sinon — liste `EU_EEA_COUNTRY_CODES` dans `shared/types/country.ts`). Elle
  est **persistée au save produit** (`SupplierProductService`) et **rattrapée
  (backfill) au passage d'indexation** (`ProductIndexService.documentsFor` recale
  `origin_zone` sur la dérivation courante — idempotent, n'écrit que les lignes
  qui changent). Les zones cochées se combinent en **OU** dans le filtre
  (`originZone IN ['europe', 'france']`), en ET avec les autres critères ; la
  case « Europe » inclut la France (`expandOriginZones`). L'ancienne case
  « Fabriqué en Europe » (`madeInEurope`) est retirée : un ancien lien est lu
  comme la zone « Europe ».
- **`releasedAt`** (filtre « Nouveautés », écart 5) : date de sortie en timestamp
  Unix (secondes). Le filtre est un intervalle `releasedAt >= <seuil>`, le seuil
  étant « il y a N mois » (`config/catalogue.ts`, 6 par défaut,
  `CATALOGUE_NEW_PRODUCT_MONTHS` ; calculé par `new_product_window.ts`). `null` =
  pas de date, jamais une nouveauté.

Côté catalogue, ces deux filtres transitent par `ProductDirectoryFilters`
(`originZones: OriginZone[]`, `newOnly: boolean`) : avec terme de recherche ils
passent au moteur (`buildProductFilter`) **et** sont revérifiés sur PostgreSQL au
rechargement ; sans terme, `ProductCatalogueService.list` applique les mêmes
clauses directement en base. **Backfill** : `node ace search:reindex` recalcule et
réécrit `origin_zone` puis republie tous les documents avec `originZone` /
`releasedAt`. Frontend : cases France/Europe/Hors Europe et bascule « Nouveautés »
dans `inertia/components/catalogue_filters.vue`.

### Conformité — ÉTAPE 3 du modèle produit (écart 4)

Une facette de fiche s'ajoute aux réglages `filterableAttributes` :

- **`isEco`** (filtre « Éco-responsable ») : booléen **dérivé** (`products.is_eco`),
  jamais saisi. Calculé par `ProductEcoService.deriveIsEco` : vrai si
  `recycled_content_percent > 0`, **ou** le produit porte une matière
  éco-responsable (bio / recyclé / naturel — `ECO_MATERIAL_SLUGS` dans
  `shared/types/certification.ts`), **ou** au moins un label de conformité éco
  (`certifications.is_eco`). Comme `origin_zone`, il est **persisté au save
  produit** (`SupplierProductService.refreshIsEco`, après synchronisation des
  facettes et des labels) et **rattrapé (backfill) au passage d'indexation**
  (`ProductIndexService.documentsFor` recale `is_eco` sur la dérivation courante,
  en même temps qu'`origin_zone` — idempotent). Le filtre est une clause booléenne
  (`isEco = true`), jamais une négation : ne pas cocher la case ne filtre rien.

Côté catalogue, ce filtre transite par `ProductDirectoryFilters` (`ecoOnly:
boolean`) : avec terme de recherche il passe au moteur (`buildProductFilter`) **et**
est revérifié sur PostgreSQL au rechargement ; sans terme,
`ProductCatalogueService.list` applique la même clause directement en base.
**Backfill** : `node ace search:reindex` recalcule et réécrit `is_eco` puis
republie tous les documents. Frontend : case « Éco-responsable » dans
`inertia/components/catalogue_filters.vue`. Les **certifications**, elles, sont
depuis l'ÉTAPE 6 une **facette filtrable** à part entière (voir « Certifications »
ci-dessous).

### Certifications — ÉTAPE 6 du modèle produit (écart 4)

Une facette de fiche s'ajoute aux réglages `filterableAttributes` :

- **`certificationIds`** : identifiants des labels de conformité du produit
  (pivot `product_certifications`). **Donnée directe**, jamais dérivée : remplie
  par `ProductIndexService.toDocument` depuis `product.certifications` (déjà
  préchargé). Champ **plat** (pas sous `attributes.<slug>`) car les certifications
  sont **transverses aux catégories**, contrairement aux attributs EAV
  (dépendants de la catégorie). Le filtre est un **ET exact** comme
  `attributeValueIds` (une clause `certificationIds = X` par label coché), cohérent
  avec le différenciateur « filtres multi-critères fiables en ET logique ».

Côté catalogue, ce filtre transite par `ProductDirectoryFilters`
(`certificationIds: number[]`) : avec terme de recherche il passe au moteur
(`buildProductFilter`) **et** est revérifié sur PostgreSQL au rechargement ; sans
terme, `ProductCatalogueService.list` applique les mêmes clauses M2M directement
en base. La **barre de filtres certifications** est **globale** (transverse aux
catégories) : assemblée par `CatalogueCertificationFacetService` et exposée par le
contrôleur **sans catégorie sélectionnée**, elle part du référentiel fermé
(`certifications`) enrichi des compteurs de `facetDistribution` sur
`certificationIds`. **Backfill** : aucun (donnée directe) — `node ace search:reindex`
réapplique les réglages et réécrit `certificationIds` pour peupler la facette.
Frontend : cases groupées par domaine dans
`inertia/components/catalogue/certification_facet.vue`.

### Stock — plan L98 (stock par variante)

Une facette de fiche s'ajoute aux réglages `filterableAttributes` :

- **`stockStatus`** : statut de stock **agrégé au niveau produit**
  (`products.stock_status`, enum `in_stock` / `out_of_stock` / `on_order`, ou
  `null`). Le stock est porté par les **variantes** (`product_variants.stock_status`
  - `stock_quantity`, saisis par le fournisseur) ; la facette l'agrège avec la
    sémantique **« priorité au disponible »** (`ProductStockService.deriveStatus`,
    logique pure) : `in_stock` si **au moins une** variante **active** est
    `in_stock` ; sinon `on_order` ; sinon `out_of_stock` ; sinon `null` (aucune
    variante active n'a de statut → exclu de la facette). Seules les variantes
    `is_active = true` comptent. Comme `is_eco` / `origin_zone`, c'est une **colonne
    dérivée persistée**, recalée au passage d'indexation
    (`ProductIndexService.backfillDerivedColumns`, idempotent — n'écrit que si la
    valeur change). Champ **plat** (transverse aux catégories). Le filtre combine
    les statuts cochés en **OU** (`(stockStatus = 'in_stock' OR stockStatus =
'on_order')`), comme `originZone`.

Côté catalogue, ce filtre transite par `ProductDirectoryFilters`
(`stockStatuses: ProductStockStatus[]`) : avec terme de recherche il passe au
moteur (`buildProductFilter`) **et** est revérifié sur PostgreSQL au rechargement
(`ProductSearchService.reload`) ; sans terme, `ProductCatalogueService.list`
applique `whereIn('stockStatus', …)` directement en base. **Backfill** : `node ace
search:reindex` recale `products.stock_status` (agrégation) puis réécrit
`stockStatus` pour peupler la facette. Frontend : cases à cocher (transverse,
toujours affichée) dans `inertia/components/catalogue_filters.vue`.

### Tranches numériques (EAV, prix, MOQ) — plan L125

Filtrage par **intervalle numérique**, sémantique `[min, max[` partout (borne
basse **incluse**, borne haute **exclue** — pas de double comptage aux limites ;
une borne `null` est **ouverte**). Logique factorisée dans
`shared/helpers/numeric_ranges.ts` (`rangeContains`, `sumRangeCount`,
`bucketsToRanges`) — même code pour le comptage, le filtre moteur et le repli
PostgreSQL.

Deux champs numériques de fiche s'ajoutent aux `filterableAttributes` :

- **`priceMin`** : prix du **palier le plus bas** (`products.price_min`, maintenu
  par `ProductVariantService.refreshPriceRange`), émis en **nombre** (le décimal
  est sérialisé en chaîne en base). `null` = sans palier ni prix.
- **`moq`** : quantité minimum de commande (`products.min_quantity`). `null` = non
  renseignée.

Données **directes** (pas de dérivation, pas de backfill) : `node ace
search:reindex` suffit à peupler les facettes. Les réglages relèvent aussi
`faceting.maxValuesPerFacet` à `1000` pour que le comptage par bucket de ces
facettes **transverses** reste exact au-delà de 100 valeurs distinctes.

Trois sortes de tranches, toutes en `[min, max[` :

- **Prix** : facette **transverse** à **buckets** (liste fermée **partagée**
  `PRICE_BUCKETS` dans `shared/types/product.ts` : `< 1 · 1-3 · 3-5 · 5-10 ·
10-25 · > 25 €` — pas en base, pas via `category_attribute_ranges`).
  Disponible **sans catégorie sélectionnée**, avec compteurs mis en forme par
  `numericFacets` (`shared/helpers/catalogue_facet_counts.ts`) à partir de la
  distribution de `priceMin` obtenue par `CatalogueFacetCountService` ;
  `hasCounts: false` si le moteur est indisponible. Le libellé n'est jamais
  stocké : rendu côté UI depuis les bornes + unité/devise + locale.
- **Quantité minimum** : plus de tranches ; un plafond `moqMax`, proposé à
  l'écran par les seuils `MOQ_THRESHOLDS` (« ≤ 25 », « ≤ 50 »…), chacun avec le
  nombre de produits commandables à cette quantité.
- **Attributs EAV** : les tranches de `category_attribute_ranges` (dépendantes de
  la catégorie), déjà **comptées** dans la barre de facettes, sont désormais
  **filtrables** sur `attributes.<slug>` (champ tableau ; sur un attribut numérique
  mono-valué, `>= min AND < max` équivaut à `[min, max[`).

Le filtre (`buildProductFilter`) construit une clause `(field >= min AND field <
max)` par tranche, combine les tranches d'un même champ en **OU** (groupées) et le
tout en **ET** avec les autres critères. Côté `ProductDirectoryFilters` :
`priceBuckets` (index dans la liste fermée partagée — le serveur ne fait jamais
confiance à la query string pour les bornes ; les tranches de quantité
`moqBuckets` sont retirées, remplacées par le plafond `moqMax`) et `attributeRanges`
(`{ slug, minValue, maxValue }`, encodé `slug:min:max` en query). Avec terme de
recherche, ces tranches passent au moteur **et** sont revérifiées sur PostgreSQL
au rechargement (`ProductSearchService.reload`) ; sans terme,
`ProductCatalogueService.list` applique les mêmes intervalles en base
(`applyProductRangeFilters`, partagé : `price_min`, `min_quantity`,
`product_attributes.value_number`). Frontend : `numeric_facet_group.vue` (prix /
MOQ) et tranches cliquables de `facet_group.vue` (EAV).

**Limite — devises** : les buckets de prix sont définis pour la **devise
d'affichage par défaut (EUR)**. Pas de conversion multi-devises : le filtre porte
sur `price_min` brut. Si `products.currency` varie, un produit est classé par la
valeur numérique de `price_min` quelle que soit sa devise. Conversion
multi-devises : hors périmètre.

## Vectorisation (embedder de Meilisearch)

**Meilisearch calcule lui-même les vecteurs** (ADR 0002, décision 3), à partir du champ `embeddingText` de chaque document (`documentTemplate: '{{ doc.embeddingText }}'`) à l'indexation, et du texte `q` à la recherche. L'application ne fait aucun appel à un modèle d'embeddings, n'a pas de copie des vecteurs en base et ne gère ni lots ni rejeux d'embeddings.

| `AI_PROVIDER`              | Embedder Meilisearch | Où tourne le modèle                                             | Clé                           |
| -------------------------- | -------------------- | --------------------------------------------------------------- | ----------------------------- |
| `huggingface` (**défaut**) | `huggingFace`        | Dans Meilisearch (modèle téléchargé)                            | Aucune                        |
| `mistral`                  | `rest`               | API Mistral                                                     | `MISTRAL_API_KEY`             |
| `openai-compatible`        | `rest`               | Endpoint OpenAI `/embeddings` (OpenAI, Together, Ollama, vLLM…) | `AI_API_KEY` ou `AI_BASE_URL` |

- **Modèle par défaut** : `intfloat/multilingual-e5-base` (multilingue, 768 dimensions, ~1 Go), modifiable par `HF_EMBED_MODEL` (`MISTRAL_EMBED_MODEL`, `AI_EMBED_MODEL` pour les autres providers). C'est un point de départ, à trancher par `search:evaluate`.
- **Texte vectorisé** (`ProductIndexService.embeddingText`) : nom dans la **langue source**, puis ses traductions dans les **langues du site** (`embeddingNames`, `shared/helpers/search_document.ts`), marque, catégorie, facettes « attribut : valeur », début de description (300 caractères) dans la langue source. Les noms traduits y entrent parce que la mesure le demande (voir « Entre langues ») ; le vecteur est donc recalculé une fois quand ils arrivent.
- **Activation** (`config/search.ts`, `embedder`) : **active par défaut** (le provider `huggingface` n'a rien à configurer). `AI_EMBEDDINGS_ENABLED=false` la coupe (mots-clés seuls) ; `=true` avec un provider API sans identifiants échoue au démarrage ; en `NODE_ENV=test`, coupée sauf demande explicite. Coupée, elle est retirée des réglages de l'index.
- **Les réglages sont appliqués à la création de l'index** : activer, couper ou changer d'embedder ou de modèle se fait par `node ace search:reindex` (index temporaire créé avec les nouveaux réglages, puis échangé).
- **Coût** : la reconstruction complète recalcule tous les vecteurs — du temps de calcul sur l'instance Meilisearch avec `huggingface`, ~20 $ pour 1 M de fiches avec `mistral-embed` (à confirmer). Les mises à jour de fiches ne recalculent que si le texte vectorisé change.
- **Premier usage avec `huggingface`** : Meilisearch télécharge le modèle (~1 Go) depuis Hugging Face ; la première tâche d'indexation est longue (délai d'attente : 10 minutes). L'instance doit joindre Hugging Face en sortie (cf. `docs/deploiement.md`).
- **En local, préférer `mistral`** : le modèle `huggingface` par défaut (~1 Go) se télécharge mal depuis le Hub sur un lien bridé (débit instable → la tâche de réglages échoue en `HG_HUB failed`), et le cache modèle du conteneur (`/root/.cache/huggingface`) n'est pas persisté en volume — il repart donc de zéro à chaque recreate. Mettre dans `.env` `MEILISEARCH_HOST=http://localhost:7700` **et** `AI_PROVIDER=mistral` (la `MISTRAL_API_KEY` est déjà requise) : les embeddings passent par l'API Mistral, aucun téléchargement, `search:reindex` aboutit immédiatement. **`huggingface` reste le défaut en prod**, où le réseau est stable (cf. `docs/deploiement.md`).
- **Embedder indisponible** (API en panne ou limitée, modèle pas encore chargé) : à l'indexation, la tâche Meilisearch échoue → `SearchTaskFailedException`, le job est rejoué ; à la recherche, la requête est rejouée en mots-clés seuls.
- **Latence** : la requête est vectorisée par Meilisearch à chaque recherche hybride (sur son CPU avec `huggingface`) ; à mesurer par `search:evaluate`. Le sélecteur de produit des demandes de devis reste par mots-clés pour ne pas payer ce calcul à chaque frappe.

⚠️ **Le modèle `huggingface` n'est pas validé en local** : il ne se télécharge pas de façon fiable sur un lien bridé (voir « En local, préférer `mistral` » ci-dessus). La seconde passe du job CI `test-search` fait tourner Meilisearch avec l'embedder `huggingface` et rejoue les requêtes sémantiques ; tant qu'il n'est pas vert, le support du modèle par Meilisearch et la qualité sur le seed restent à confirmer. À valider ensuite en préproduction sur de vraies fiches multilingues. En local, la recherche hybride se vérifie avec `AI_PROVIDER=mistral` (embeddings via l'API Mistral), pas avec le modèle de prod. Les modèles e5 recommandent des préfixes `query:` / `passage:` que Meilisearch n'ajoute pas côté requête : on n'en met d'aucun côté.

## Qui déclenche une synchronisation

| Écriture                                                                   | Événement                      | Job                            |
| -------------------------------------------------------------------------- | ------------------------------ | ------------------------------ |
| Création, mise à jour, suppression d'un produit (`SupplierProductService`) | `ProductChanged`               | `IndexProductJob`              |
| Traduction automatique d'un produit (`TranslationService`)                 | `ProductChanged`               | `IndexProductJob`              |
| Décision de modération sur un produit (`ModerationService`)                | `ProductChanged`               | `IndexProductJob`              |
| Décision de modération sur une organisation                                | `OrganizationCatalogueChanged` | `IndexOrganizationProductsJob` |
| Archivage d'une organisation (`OrganizationService#archive`)               | `OrganizationCatalogueChanged` | `IndexOrganizationProductsJob` |
| Rattachement / détachement d'une fiche (`AdminSupplierLinkService`, #231)  | — (appel direct après commit)  | `IndexSupplierProductsJob`     |

`IndexProductJob` aligne aussi l'index du back-office (#340) : c'est le seul déclencheur dont il a besoin, ses documents ne portant que des champs du produit (voir « Recherche produit du back-office »).

Les services émetteurs ne connaissent pas le moteur : ils émettent l'événement, `OnProductChanged` / `OnOrganizationCatalogueChanged` appellent `SearchSyncService`, qui met le job en queue (un échec de mise en queue est loggué sans être propagé : la base est à jour, la prochaine synchronisation ou `search:reindex` rattrape l'index). Les jobs importent `ProductIndexService` **dans `execute()`** (il charge le modèle `Product`) — voir la règle DI de `CLAUDE.md`.

## Réindexation complète

```bash
node ace search:reindex
```

Parcourt tous les produits par identifiant croissant, par lots (mémoire bornée), écrit dans un index temporaire `<index>_next` puis l'**échange atomiquement** avec l'index actif (`swap-indexes`) et supprime l'ancien. Les recherches ne voient jamais un index à moitié rempli ; un échec en route laisse l'ancien index en place et la commande peut être relancée. À lancer au premier déploiement de Meilisearch, après une perte de l'index, ou après une montée de version qui l'exige.

## Recherche produit du back-office (#340)

La recherche de `/admin/products` (`AdminProductService#list`, paramètre `search`) ne fait plus de `ILIKE '%…%'` en `OR` sur `products`, `product_translations` et `product_variants` (parcours complet des trois tables, deux fois avec le `COUNT` de la pagination). Elle interroge un **index Meilisearch dédié**, séparé de l'index public pour qu'un produit non publié ne puisse jamais remonter au catalogue.

- **Index** `admin_products_<NODE_ENV>` : **tous** les produits (inactifs, masqués, archivés, fiche sans organisation compris) ; seul un produit supprimé en sort. Document `AdminProductSearchDocument` : `id`, `slug`, `reference`, `supplierReference`, `names` (noms traduits, toutes langues, dédoublonnés), `skus` (toutes les variantes). Construit par `toAdminProductSearchDocuments` (`shared/helpers/admin_product_search.ts`) à partir de requêtes SQL directes (`AdminProductIndexService`, sans modèle Lucid : il est injecté dans `IndexProductJob`).
- **Réglages** (`ADMIN_PRODUCT_INDEX_SETTINGS`) : cherchables `reference`, `supplierReference`, `skus`, `slug`, `names` (dans cet ordre de pertinence) ; **pas de tolérance aux fautes sur les identifiants** (`PS-0012` ne ramène pas `PS-0013`), tolérance conservée sur les noms ; **aucun embedder** ; `pagination.maxTotalHits` = `ADMIN_PRODUCT_SEARCH_MAX_HITS` (5000).
- **Lecture** : `AdminProductIndexService#matchingIds` demande au moteur jusqu'à 5000 identifiants (`matchingStrategy: 'all'` : tous les mots exigés, comme le motif `ILIKE` d'une seule chaîne). La liste reste construite par PostgreSQL : `products.id IN (…)` combiné aux autres filtres (fournisseur, catégorie, visibilité, qualité), tri par date de création, pagination et `COUNT`. Au-delà de 5000 correspondances, les moins pertinentes sont ignorées.
- **Nom d'organisation** : cherché dans PostgreSQL (`ILIKE` sur `organizations`, petite table), puis `products.supplier_id IN (fiches de ces organisations)`, en `OR` avec les identifiants du moteur. Il n'est donc pas dans le document : un renommage, un rattachement ou un détachement de fiche ne demandent aucune réindexation admin.
- **Repli** : recherche désactivée (pas de `MEILISEARCH_HOST`, `NullAdminProductSearchEngine` — dev, test, CI), moteur injoignable, ou index pas encore construit → `matchingIds` renvoie `null` (panne loggée en `warn`) et la liste refait les `ILIKE` d'origine (jokers échappés). Contrairement au catalogue public, la recherche admin ne tombe jamais.
- **Écart de comportement** avec les `ILIKE` : la recherche est par mots (préfixe sur le dernier mot) et non par sous-chaîne ; un fragment pris au milieu d'un mot (`0012` dans `PS0012`) ne trouve plus rien. Les noms tolèrent les fautes de frappe. Les valeurs entières (référence, référence fournisseur, SKU, slug, nom, organisation) donnent au moins les résultats d'avant (vérifié contre un vrai Meilisearch, `tests/functional/search_reference.spec.ts`).
- **Écritures** : `IndexProductJob` (`ProductChanged`, réindexation demandée depuis la fiche admin) réécrit le document puis aligne l'index public. **Tant que l'index admin n'existe pas, les écritures ciblées sont ignorées** : le premier produit modifié créerait sinon un index presque vide, que la recherche croirait complet.
- **Construction** : `node ace search:reindex-admin` (`AdminProductIndexService#reindexAll`), par lots de `SEARCH_BATCH_SIZE`, dans `admin_products_<env>_next` réglé puis échangé avec l'index actif ; au premier passage, l'index temporaire est **renommé** (`swap-indexes` avec `rename`) : l'index actif n'existe jamais vide. Rapide (aucun vecteur), sûr à relancer. À lancer au déploiement de #340, après une perte de l'index ou un changement de ses réglages. Le seed du staging (`scripts/deploy/clever_seed.sh`) l'enchaîne après `search:reindex`.
- **Interface** : inchangée. La recherche part à la validation du formulaire de filtres (bouton « Filtrer » ou Entrée), pas à chaque frappe : aucun `debounce` nécessaire.

## Fiches non rattachées (#240)

Une fiche fournisseur n'est publiée — catalogue, recherche, fiche publique, annuaire, index — que **rattachée à une organisation** vivante : le rattachement vaut accord du fournisseur (#231). Les fiches importées sans organisation restent en base et sont listées dans le back-office (`/admin/supplier-links`, filtre « En attente d'accord », compteur « Fiches à rattacher » du tableau de bord).

- **Rattacher** une fiche met ses produits en réindexation (`IndexSupplierProductsJob`) : ils entrent dans l'index. **La détacher** les en retire par le même job.
- **Traductions** : le rattrapage des traductions ne traite que les produits publiés. Rattacher une fiche met donc aussi en file la traduction de ses produits (`TranslationQueueService#queueSupplier`, `TranslationBackfillJob` restreint à la fiche).
- **Mise en place de la règle** : les fiches déjà indexées avant #240 doivent sortir de l'index. Une seule commande, sûre à relancer :

```bash
node ace search:remove-unlinked
```

`ProductIndexService#removeUnlinkedProducts` parcourt, par lots de `SEARCH_BATCH_SIZE`, les produits dont la fiche n'a pas d'organisation et les retire de l'index par identifiant (aucun document recalculé). Sans `MEILISEARCH_HOST`, la commande prévient et ne fait rien. `search:reindex` donne le même résultat, en reconstruisant tout l'index.

> ⚠️ **Ne pas déployer avant que les fiches importées soient rattachées à leurs fournisseurs** : à la mise en production, tous les produits des fiches non rattachées sortent du site.

## Supervision depuis le back-office (#176)

L'écran `/:locale/admin/search` (droit `search.manage`, admin seul) remplace le recours à la CLI pour l'exploitation courante :

- **Statut** : `SearchEngine#inspect` (santé, existence de l'index, nombre de documents, écritures en cours, 10 dernières tâches Meilisearch). Trois états : `disabled` (pas de `MEILISEARCH_HOST` — `NullSearchEngine` —, alerte aussi sur le tableau de bord), `unreachable` (sonde en erreur ou sans réponse sous 5 s) et `ready`. Un index absent n'est pas une panne : l'écran invite à réindexer.
- **Écart PostgreSQL ↔ index** : calculé **à la demande** (rechargement partiel de la prop `drift`), car il parcourt tout le catalogue. Compare `ProductIndexService#visibleProductIds` (mêmes règles de visibilité que la fiche publique) à `SearchEngine#documentIds` et renvoie les comptes et 20 exemples de chaque sens (manquants / en trop). Une panne du moteur ou une recherche désactivée sont dites séparément. Les deux ensembles d'identifiants sont tenus en mémoire (une dizaine de Mo pour un million de produits) : au-delà, comparer par fenêtres d'identifiants.
- **Réindexation** : `POST /admin/search/reindex`, complète (`reindexAll`, index construit à côté puis échangé) ou d'un fournisseur choisi dans une liste de 500 maximum, par nom (`syncSupplier`, écritures ciblées). Une ligne `search_runs` (`pending` → `running` → `completed` / `failed`) porte l'avancement (`processed` / `total`, en produits parcourus) pendant que `SearchRunJob` travaille. Une seule opération du même type à la fois (verrou applicatif). Une opération « en cours » depuis plus de 2 h est tenue pour perdue : l'écran l'affiche comme _interrompue_ sans bloquer les boutons, et la prochaine demande la referme en échec. Pendant le suivi, seul l'historique est rafraîchi (toutes les 2 s) : le moteur n'est pas sondé pendant qu'il indexe ; le statut est rechargé une fois à la fin. Pas de nouvel essai automatique : l'erreur est conservée sur l'opération et l'admin relance.
- **Évaluation** : `POST /admin/search/evaluate` rejoue le jeu de requêtes de référence (`SearchEvaluationService`). Sont conservés le rappel@10, les compteurs, les latences p50 / p95 et les requêtes en échec — pas le détail des réussies. Les dix dernières évaluations forment l'historique des scores.

`SearchRunJob` importe `AdminSearchService` (donc le modèle `Product`) dans `execute()` uniquement, comme les autres jobs d'indexation.

## Architecture

- `SearchEngine` (classe abstraite, jeton d'injection) → `MeilisearchEngine` ou `NullSearchEngine`, liés par `providers/search_provider.ts`.
- `AdminProductSearchEngine` (index du back-office, #340) → `MeilisearchAdminProductEngine` ou `NullAdminProductSearchEngine`, liés par le même provider ; `AdminProductIndexService` (synchronisation, reconstruction, recherche).
- `ProductIndexService` : construit les documents, `sync`, `syncOrganization`, `reindexAll`.
- `SearchSyncService` : met les jobs en queue (no-op si désactivé).
- L'index et ses réglages sont garantis une fois par processus, au premier envoi (`createIndex` si absent, `updateSettings` sinon — idempotent).
- Une tâche Meilisearch en échec lève `SearchTaskFailedException` : le job est rejoué (5 tentatives).

## Recherche (lecture)

`ProductSearchService` (`app/services/product_search_service.ts`) :

1. **Moteur** (`SearchEngine#search`) : `q`, filtre résolu par `toEngineFilter` puis rendu par `buildProductFilter` (`categoryId IN […] AND attributes.material IN [3, 7] AND …` : OU dans un filtre, ET entre filtres, cf. `catalogue-filters.md`), pagination `page` / `hitsPerPage`, et `hybrid: { embedder, semanticRatio }` quand l'embedder est actif et le ratio non nul — **Meilisearch vectorise `q`**. Renvoie des identifiants ordonnés et le total.
2. **Repli par mots-clés** : si la requête sémantique échoue (API d'embeddings indisponible ou limitée en débit), elle est rejouée avec `semanticRatio` 0 ; la recherche ne tombe jamais à cause de l'IA. Moteur injoignable même en mots-clés : `null`, l'écran affiche « recherche indisponible » (pas de repli PostgreSQL pour un terme, ADR 0002 décision 13).
3. **Rechargement depuis PostgreSQL**, dans l'ordre du moteur : seuls les produits visibles (mêmes scopes que la fiche publique) sont gardés et **le même filtre résolu est revérifié** (`applyProductFilter`) — il est garanti deux fois. Un produit retiré depuis la dernière synchronisation n'apparaît jamais ; la page peut alors compter moins que `perPage`.

Branchement :

| Écran                                               | Méthode                                          | Moteur inerte ou injoignable                                     |
| --------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------- |
| Catalogue public, avec terme (`ProductsController`) | `ProductSearchService#search` → paginateur       | page « recherche indisponible » (`searchUnavailable`)            |
| Catalogue public, sans terme                        | `ProductCatalogueService#list` (navigation, tri) | inchangé (PostgreSQL)                                            |
| Sélecteur de produit RFQ (`RfqsController`)         | `ProductSearchService#lookup` (mots-clés seuls)  | `productResults: null` → « recherche indisponible » du sélecteur |

Les méthodes renvoient `null` quand la recherche est indisponible et la panne est loggée (`warn`). Aucune recherche de repli sur PostgreSQL (retirée avec la PR 3 de #112) ; seule la **navigation** reste servie par la base.

## Jeu de requêtes de référence et mesure

`app/services/search/reference_queries.ts` : 48 requêtes versionnées sur le seed `full` (douze fiches, dont cinq rédigées dans une seule langue) — mots-clés, fautes de frappe, ET multi-critères (dont un ET qui ne doit rien renvoyer), requêtes **entre langues** dans les neuf langues du site, nuances (synonymes, tournures), demandes vagues, et deux requêtes image. Les requêtes entre langues et sémantiques sont ignorées sans vecteurs. `rank: N` exige les fiches attendues aux `N` premières places (mots-clés, fautes, sémantique) ; `exact` exige le résultat exact (ni plus, ni moins) et n'est demandé qu'aux requêtes **à filtres** : une recherche hybride complète toujours la liste avec les voisins sémantiques, mais un filtre est strict.

```bash
node ace db:seed                      # seed « full »
node ace search:evaluate --reindex    # reconstruit l'index puis mesure
```

`search:evaluate` rejoue chaque requête **à travers le vrai chemin** (`ProductSearchService`, rechargement PostgreSQL compris) et affiche verdict, rappel@10 et latence par requête, puis le rappel moyen et les latences p50 / p95 ; code de sortie 1 si une requête échoue. C'est l'outil qui sert à **choisir par la mesure** le modèle d'embeddings, `SEARCH_SEMANTIC_RATIO` et la quantification (ADR 0002, décisions 3, 7 et 10) : changer l'un d'eux, relancer, comparer.

En CI, le job `test-search` démarre un vrai Meilisearch et rejoue le jeu deux fois : d'abord sans embedder (requêtes non sémantiques), puis avec l'embedder `huggingface` (requêtes sémantiques en plus) (`tests/functional/search_reference.spec.ts`). `pnpm test` ignore ce fichier faute de `MEILISEARCH_HOST`.

⚠️ Le seed compte douze fiches, aux noms traduits à la main : il éprouve le pipeline (mots-clés, fautes, ET, entre langues, et le sémantique en CI) mais **pas la qualité sur le catalogue réel**. Avant de figer le modèle, rejouer la mesure sur de vraies fiches traduites par l'IA.

## Entre langues (mesure du 5 décembre 2026)

Question posée : une requête dans une langue trouve-t-elle une fiche rédigée dans une autre, par le seul modèle d'embeddings multilingue ? **Non, pas assez.** Mesure sur 44 requêtes sans filtre du jeu de référence, Meilisearch 1.55.0, recherche hybride (`semanticRatio` 0,5) :

| Configuration                                                          | Réussies |
| ---------------------------------------------------------------------- | -------- |
| `multilingual-e5-base`, texte vectorisé dans la langue source seule    | 25 / 44  |
| idem avec les préfixes e5 `query:` / `passage:` (sémantique seul)      | 28 / 44  |
| `multilingual-e5-large` (2,2 Go)                                       | 28 / 44  |
| `paraphrase-multilingual-mpnet-base-v2`                                | 28 / 44  |
| `BAAI/bge-m3` (2,2 Go)                                                 | 32 / 44  |
| `multilingual-e5-base` + noms traduits dans les 9 langues, cherchables | 32 / 44  |
| `multilingual-e5-base` + noms traduits, cherchables **et vectorisés**  | 36 / 44  |
| `BAAI/bge-m3` + noms traduits, cherchables et vectorisés               | 39 / 44  |

Ce qui échoue sans traduction : le mot isolé d'une langue à l'autre (« Regenschirm » pour un parapluie rédigé en italien, « matita » pour un crayon), et un biais du modèle vers les fiches écrites dans la langue de la requête, quel que soit le produit.

**Décision** : le nom de chaque fiche est traduit dans les neuf langues du site, y compris pour les fiches importées, et ces noms entrent dans le texte vectorisé. Le modèle reste `multilingual-e5-base` (`bge-m3` gagne trois requêtes pour plus du double de mémoire ; à réévaluer sur le catalogue réel).

- **Saisie fournisseur** : inchangé, nom et description vers les 31 autres langues de contenu (`TranslationQueueService#queue`).
- **Import de flux** : `SupplierCatalogueImporter` met en file la traduction de **tous les champs** d'une fiche publiée vers les langues de contenu, comme une saisie fournisseur, seulement quand son texte source est nouveau ou a changé (`sourceTextChanged`), ou qu'elle n'a encore aucune traduction automatique. Un flux de fiches inchangées ne met rien en file.
- **Interrupteur** : traduction active par défaut sauf en test et en CI (`AI_TRANSLATION_ENABLED=false` pour la couper), et une clé Claude ou Mistral. Éteinte ou sans clé, rien n'est traduit et la recherche entre langues retombe sur le modèle seul.
- **Rattrapage** : `node ace translation:backfill` traduit les fiches visibles déjà en base (31 langues), puis `node ace search:reindex`.
- `SEARCH_SEMANTIC_RATIO` reste à 0,5 : 0,4 à 0,6 donnent le même résultat sur le jeu, 0,7 et plus perdent quatre requêtes par mots-clés.

Après ces changements, les 46 requêtes texte du jeu passent. Limites mesurées, laissées hors du jeu :

- **Faute de frappe dans une autre langue** (« Regenshirm ») : la tolérance aux fautes est celle des mots-clés ; elle ne joue que si le nom traduit porte le mot.
- **Mots composés** (néerlandais « aquarelpotlood » cherché par « potlood ») : Meilisearch ne les découpe pas.
- **Demande très vague** (« pour boire son café au bureau ») : la bonne fiche arrive quatrième, derrière des fiches sans rapport aux scores presque égaux. C'est l'objet de l'interprétation par IA (lot 2 de la barre).
- Les noms traduits du seed sont écrits à la main : la mesure est une borne haute, pas une mesure sur le catalogue réel. Douze fiches ne disent rien non plus de la précision à grande échelle.

### Quand la traduction part

La traduction est mise en file à **chaque création ou modification** d'une fiche publiée, jamais à la main :

| Chemin                                                                                                           | Champs traduits              | Langues                          |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------- |
| Saisie fournisseur, création et modification (`SupplierProductService`)                                          | tous les champs traduisibles | les 31 autres langues de contenu |
| Publication par un administrateur (`AdminProductActionService#publish`)                                          | tous les champs traduisibles | les 31 autres langues de contenu |
| Import de flux (`SupplierCatalogueImporter`), si le texte source a changé ou si la fiche n'a jamais été traduite | tous les champs traduisibles | les 31 autres langues de contenu |
| Rattachement d'une fiche fournisseur, donc publication de son catalogue (`queueSupplier`)                        | tous les champs traduisibles | les 31 autres langues de contenu |

Une fiche dépubliée n'est pas traduite ; elle l'est quand elle est publiée. Un champ source inchangé ne déclenche aucun appel au modèle (clé d'idempotence par langue), une traduction saisie à la main n'est jamais écrasée, et chaque traduction écrite réindexe la fiche (`ProductChanged`). Tout passe par le job `TranslateEntityJob` (worker), jamais dans la requête ni dans la boucle d'import. La traduction est **active par défaut**, sauf en test (`NODE_ENV=test`, donc en CI) : `resolveTranslationEnabled` ; `AI_TRANSLATION_ENABLED=false` la coupe, et sans clé du fournisseur d'IA le job ne fait rien.

## Connu, non traité (étapes suivantes de #112)

- **Embedder à valider en conditions réelles** : voir l'avertissement de « Vectorisation » (support du modèle, débit d'indexation, mémoire de l'instance).
- **Choix du modèle, du ratio et de la quantification** : à faire avec des vecteurs réels (les valeurs par défaut — modèle `huggingface` exécuté par Meilisearch, ratio 0,5, pas de quantification — sont à confirmer).
- **Mesure de latence p95 à 1 M de produits** : `search:evaluate` la mesure sur l'index courant ; il reste à l'exécuter sur un catalogue de cette taille.
- **Traductions** (ADR 0002, décision 12) : titres traduits à l'import, descriptions à la première ouverture par langue — PR dédiée.
- Le `tsvector` par langue, le HNSW et les colonnes d'embeddings ont été retirés (migration `…drop_postgres_search_columns`, PR 3).
- Réindexation à la montée de version de Meilisearch, snapshots et supervision : voir `docs/deploiement.md`.

## Barre de recherche globale (lot 1)

La recherche de produits se fait depuis **une seule barre**, présente dans la barre du haut de toutes les pages de l'application (`inertia/components/search/global_search_bar.vue`, montée par `layouts/default.vue`) et reprise sur la page d'accueil (`discover_section.vue`, variante `hero`). Le champ de la colonne de filtres du catalogue a disparu.

| Où se trouve l'utilisateur | Pendant la frappe (pause de 300 ms, 2 caractères minimum)                                                                                                              | Entrée / loupe                                |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Hors catalogue             | aperçu de 6 produits sous la barre : `GET /:locale/search/preview?q=` (JSON, sans authentification, 120 requêtes/min, non journalisé) → `ProductSearchService#preview` | ouvre `products.index?search=…`               |
| Sur le catalogue           | la grille se met à jour : visite Inertia partielle, historique **remplacé** (une lettre ≠ une entrée d'historique), filtres et tri de l'URL conservés, page remise à 1 | même visite, sans attendre la pause de frappe |

- **L'URL du catalogue est la source de vérité** : la barre y lit le terme (`searchTermFromUrl`) et l'y écrit (`catalogueUrlWithSearch`, `shared/helpers/search_bar.ts`). Les filtres (`use_catalogue_filters.ts`) se resynchronisent avec les props du serveur à chaque réponse : un terme changé dans la barre, ou un retour arrière, ne laisse plus d'état périmé.
- **Accessibilité** : champ `combobox` + liste `listbox` pilotée aux flèches (`aria-activedescendant`), Échap referme l'aperçu, l'état (chargement, nombre de résultats, panne) est annoncé par une zone `aria-live`. Une frappe plus récente annule la requête d'aperçu précédente (`AbortController`).
- **Mobile** : une loupe ouvre la recherche en plein écran ; les filtres du catalogue sont rangés dans un tiroir (`base_drawer.vue`) ouvert par un bouton « Filtres (n) » (`countActiveFilters`).
- **Identifiants bornés** : `parsePositiveIds` ignore un identifiant au-delà d'une clé primaire 32 bits (`MAX_ENTITY_ID`), qui ferait échouer les requêtes de libellés des pastilles.
- **Lecture tolérante de la query string** : `parseProductDirectoryFilters` (`shared/helpers/product_search_params.ts`) ignore toute valeur invalide au lieu de renvoyer une erreur de validation — une URL mise en favori reste valable. Seul l'aperçu passe par un validator VineJS (`q` de 2 à 200 caractères).

### Champs cherchables, tri et seuil de pertinence

- **Champs cherchables**, par ordre de poids : noms, référence interne, SKU et GTIN des variantes, marque, mots-clés, techniques de marquage, arguments marketing, descriptions. Le nom du fournisseur n'en fait pas partie. La marque entre aussi dans le texte vectorisé (sans elle, les voisins sémantiques passent devant la fiche de la marque, requête de référence `kw-marque`) ; les mots-clés non (ils rapprochaient des fiches sans rapport, `typo-ballpoint`).
- **Tri** (`sort` dans l'URL, `PRODUCT_SEARCH_SORTS`) : `relevance` (défaut), `price_asc`, `price_desc`, `newest`, `moq_asc`. Les deux tris par prix portent sur le prix du premier palier ; un produit sans prix arrive en fin de liste, y compris en `price_desc` sans terme. Avec un terme, le tri est fait par le moteur (`sortableAttributes` : `priceMin`, `releasedAt`, `moq`) ; sans terme, par PostgreSQL (`ProductCatalogueService`).
- **Seuil de pertinence** : en tri par pertinence, les résultats dont le score est sous `SEARCH_RANKING_SCORE_THRESHOLD` (0,3 par défaut ; 0 le désactive) sont écartés — la recherche hybride ne complète plus la liste avec des voisins sémantiques lointains. Un tri explicite n'applique pas le seuil. À calibrer avec `search:evaluate` sur des données réelles.
- **Scores sémantiques recalés** : les scores bruts du modèle `huggingface` par défaut tombent tous entre 0,85 et 0,91, fiche pertinente ou non. Laissés tels quels, n'importe quel voisin sémantique passait devant une correspondance exacte par mots-clés sur un champ secondaire (marque, SKU) ou avec une faute de frappe, et le seuil de pertinence n'écartait rien. Le réglage `distribution` de l'embedder (`HUGGINGFACE_SCORE_DISTRIBUTION`, moyenne 0,88, écart-type 0,06) les ramène autour de 0,5. Pour un autre modèle, mesurer puis définir `SEARCH_EMBEDDER_SCORE_MEAN` et `SEARCH_EMBEDDER_SCORE_SIGMA` : `search:evaluate` (et le jeu de référence en CI) affiche le score de chaque fiche renvoyée. Sans mesure, un provider API n'est pas recalé, pas plus qu'un autre modèle `huggingface` choisi par `HF_EMBED_MODEL`. Les deux variables vont ensemble (sigma strictement positif) : une seule, ou un sigma nul, est ignorée avec un avertissement au démarrage. Changer ces valeurs demande une réindexation.
- **Synonymes métier** : les colonnes `synonyms` des catégories, valeurs d'attribut, certifications et techniques de marquage alimentent les synonymes de l'index (`SearchSynonymService` + `buildSynonymMap`). Les réglages sont rafraîchis (`SearchSyncService.queueSettings`) quand un de ces référentiels est créé ou modifié.
- **Facette « fournisseur »** : `supplierIds` dans l'URL, **OU** entre les fiches cochées (un produit n'a qu'un fournisseur) — `supplierId IN […]` dans le moteur (`supplierClauses`), `whereIn` en base pour la navigation sans terme et la revérification. `CatalogueSupplierFacetService` (prop `supplierFacet`) envoie les `SUPPLIER_FACET_LIMIT` (100) fournisseurs qui ont le plus de produits pour les autres filtres, plus ceux déjà cochés ; l'écran en montre `SUPPLIER_FACET_VISIBLE` (8) d'emblée, plus ceux cochés, et un champ de recherche (sans accents ni casse, `visibleSupplierFacets`) trouve les autres par leur nom quand la liste est plus longue. Réglage d'index `faceting.sortFacetValuesBy.supplierId = count` : au-delà de `maxValuesPerFacet` (1000) fournisseurs, le moteur garde les plus fournis et non les premiers identifiants (`node ace search:reindex` pour l'appliquer). Moteur indisponible : les premiers par nom, sans compteur. Seules les fiches **publiées** sont nommées (`SearchReferenceService.supplierNames`, même règle que `Supplier.fromLiveOrganization`) : un identifiant inconnu ou masqué ne renvoie aucun produit et sa pastille s'affiche « Fournisseur », sans nom. Chaque fournisseur coché a sa pastille retirable. L'interprétation en langage naturel ne pose pas ce filtre.
- **Facette « techniques de marquage »** : retirée (incrément 3 des filtres). Le champ `markingTechniqueIds` reste émis et filtrable jusqu'à l'incrément 8 ; le champ texte `markingTechniques` reste cherchable.

Ces changements de document et de réglages demandent une **réindexation complète** au déploiement (`node ace search:reindex`).

## Barre de recherche globale (lot 2)

Le lot 2 ajoute la compréhension d'une phrase, des pistes quand la recherche ne trouve rien, et des suggestions à l'ouverture de la barre. Produits uniquement.

### Interprétation de la requête (langage naturel)

« mug céramique moins de 2 € fabriqué en Europe » validé devient le terme « mug céramique » et trois filtres (catégorie, prix maximum, provenance), affichés en pastilles.

| Étape | Qui                               | Quoi                                                                                                                                                                            |
| ----- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | la barre (`use_global_search.ts`) | à la **validation** (Entrée, loupe, suggestion), si la prop partagée `searchInterpretation` est vraie et que la requête fait au moins 3 mots : `interpret=1` est ajouté à l'URL |
| 2     | `ProductsController#index`        | sur `interpret=1` : `SearchInterpretationService#apply`, puis **redirection** vers l'URL qui porte terme résiduel et filtres (`catalogueQuery`), sans `interpret`               |
| 3     | `SearchInterpretationService`     | cache → référentiel (`SearchReferenceService#vocabulary`) → `SearchQueryInterpreter` sous délai de 3 s → `sanitizeInterpretation` → trace `ai_calls`                            |
| 4     | la page catalogue                 | sert la recherche de l'URL obtenue ; `searchChips` décrit les filtres actifs                                                                                                    |

- **Jamais pendant la frappe** : la frappe en direct ne pose pas `interpret` (`catalogueUrlWithSearch` le retire même s'il traînait). Un appel IA par validation au plus, zéro si la phrase est déjà en cache.
- **L'URL reste la source de vérité** : une fois redirigé, plus rien ne distingue un filtre extrait d'un filtre posé à la main. Recharger, revenir en arrière ou partager le lien ne rappelle pas le modèle. Rien n'est cherché ni journalisé avant la redirection : le journal ne garde que la recherche aboutie (terme résiduel + filtres).
- **Abstraction** : `SearchQueryInterpreter` (classe abstraite, `app/services/search/query_interpreter/`), drivers `ClaudeSearchQueryInterpreter` et `MistralSearchQueryInterpreter` liés dans `providers/ai_provider.ts` comme `ImageDescriptionProvider`. Les deux demandent une **sortie structurée** (même schéma `interpretationSchema`, même consigne `interpretationInstructions`). Le driver rend la réponse brute ; c'est le service qui la valide.
- **On ne fait pas confiance au modèle** : le référentiel donné au modèle est fermé (catégories, matières, couleurs, certifications, zones d'origine, libellés dans la langue de l'interface) et `sanitizeInterpretation` écarte tout identifiant qui n'y figure pas, toute zone inconnue, tout nombre négatif ou non fini. La phrase de l'acheteur est transmise comme une donnée (la consigne interdit d'en suivre les instructions) et ne peut produire que des filtres valides.
- **Changement de catégorie** : les filtres extraits s'ajoutent à ceux de l'URL, mais si la phrase désigne une autre catégorie que celle affichée, les facettes d'attributs de l'ancienne (`attributeValueIds`, `attributeRanges`) sont écartées — elles n'ont pas de sens ailleurs et videraient la recherche.
- **Repli** : fonction coupée, limiteur en panne, phrase trop courte, délai dépassé, erreur ou réponse inexploitable → la recherche simple est servie avec la phrase entière. La recherche ne dépend jamais de l'IA.
- **Limite de débit** : la route du catalogue est publique et chaque appel au modèle est payant. `SearchInterpretationService` borne donc les appels à `SEARCH_INTERPRETATION_RATE` (10 par minute) par visiteur — compte connecté, adresse IP sinon (`interpretationVisitorKey`). Au-delà, la recherche simple est servie, sans erreur. Une phrase déjà en cache ne consomme rien.
- **Cache** : `SearchInterpretationCache`, en mémoire, par (requête normalisée en minuscules, langue), 1 h, 500 entrées. Propre à chaque instance de l'application ; seules les réussites sont mises en cache.
- **Matières et couleurs** : le modèle ne les pose en filtre que si la phrase en fait une exigence stricte (« uniquement en… ») ; sinon le mot reste dans le terme et c'est la recherche hybride qui s'en charge — un filtre exact écarterait les fiches dont l'attribut n'est pas renseigné.
- **Configuration** : `AI_SEARCH_INTERPRETATION_ENABLED`, `CLAUDE_SEARCH_MODEL` / `MISTRAL_SEARCH_MODEL` (`config/ai.ts`, bloc `search`). Les appels apparaissent dans le journal des appels IA du back-office avec les traductions.
- **Données personnelles** : activée, la fonction transmet les phrases saisies au fournisseur du modèle de langage. La politique de confidentialité doit le mentionner avant l'activation en production (non fait dans ce lot).

### Demandes vagues : recherche élargie (`suggestedTerms`)

Une phrase qui ne nomme aucun produit (« un cadeau pour un salon écolo », « de quoi boire au bureau ») ressemble mal à une fiche : l'embedding seul la classe au hasard. La même interprétation, sans appel supplémentaire, rend alors un champ `suggestedTerms` : 3 à 5 noms de produits concrets, dans la langue de la phrase.

- **Règle** (`sanitizeInterpretation`, `suggestedTerms`) : les propositions ne sont gardées que si le terme résiduel est vide — une phrase qui nomme un produit se cherche telle quelle. Textes nettoyés, dédoublonnés, 40 caractères et 5 propositions au plus.
- **Recherche** (`applyInterpretation`) : les propositions jointes par des virgules deviennent le terme cherché (`search=tote bag, gourde, carnet`), les filtres extraits s'appliquent comme d'habitude, et la phrase saisie est gardée dans le paramètre d'URL `expandedFrom` (champ `expandedFrom` de `ProductDirectoryFilters` : il suit toutes les visites du catalogue et n'est pas un filtre du moteur). Le journal des recherches garde la phrase tapée sous la clé `expandedFrom` de `filters`, à côté de `query` qui porte les produits cherchés ; le rapport de demande ne la compte pas parmi les filtres utilisés.
- **Écran** : prop `searchExpansion` (`{ from, terms }`, `null` sinon) et bandeau `SearchExpansionNotice` — « Recherche élargie à : tote bag, gourde, carnet. » avec un bouton « Revenir à « … » » qui cherche la phrase d'origine telle quelle (sans réinterprétation, filtres conservés). Saisir un autre terme retire `expandedFrom` (`catalogueUrlWithSearch`).
- **Mesure du 5 décembre 2026** (Meilisearch réel, 12 fiches de démo, propositions écrites à la main à la place du modèle) : « de quoi boire au bureau » place le mug 6e, « mug, gourde, bouteille isotherme » place gourde inox, gourde sport et mug aux trois premières places ; « un petit cadeau pour la rentrée » ne remonte qu'un carnet, « stylo, carnet, crayon » remonte les six fiches d'écriture en tête. La qualité des propositions d'un vrai modèle n'a pas été mesurée (pas de clé d'API dans l'environnement de développement).
- **Activation** : derrière `AI_SEARCH_INTERPRETATION_ENABLED` (éteint par défaut), même délai, même limite de débit et même cache que l'interprétation ; la phrase est envoyée au fournisseur d'IA, la mention de confidentialité reste à faire avant activation.

### Plafonds libres : `priceMax`, `moqMax`, `leadTimeMax`

Trois filtres numériques libres complètent les tranches de prix (`priceBuckets`) et le prix minimum `priceFrom` : « moins de 2 € », « pour 50 pièces », « sous 10 jours ». Bornes **incluses** ; un produit sans la donnée est écarté. Une valeur au-delà de `CATALOGUE_CEILING_MAX` (un milliard) est ignorée, dans l'URL comme dans la réponse du modèle : elle déborderait les colonnes entières de PostgreSQL.

| Filtre        | Champ d'index  | Colonne PostgreSQL        | Lecture de l'URL               |
| ------------- | -------------- | ------------------------- | ------------------------------ |
| `priceMax`    | `priceMin`     | `products.price_min`      | nombre > 0                     |
| `moqMax`      | `moq`          | `products.min_quantity`   | entier > 0 (arrondi inférieur) |
| `leadTimeMax` | `leadTimeDays` | `products.lead_time_days` | entier > 0 (arrondi inférieur) |

Comme les autres filtres, ils sont appliqués deux fois : par le moteur (`ceilingClauses` dans `buildProductFilter`) puis sur la page rechargée (`applyProductCeilings`). Ils servent aussi la navigation sans terme (`ProductCatalogueService`) et cadrent les compteurs de facettes. Les trois champs étaient déjà filtrables : pas de réindexation.

### Pastilles de filtres

`searchChips` (prop de la page catalogue) liste les filtres actifs qu'une phrase peut poser : catégorie, plafonds, provenance, valeurs d'attribut, certifications, éco-responsable. Construites par `buildFilterChips` à partir des filtres de l'URL et des libellés du référentiel (`SearchReferenceService#labels`). Le layout les affiche sous la barre (`search_filter_chips.vue`, second rang de `app_topbar.vue`, visible aussi sur mobile). Chaque pastille porte le paramètre d'URL à retirer : `catalogueUrlWithoutChip` enlève le paramètre, ou la seule valeur concernée d'une liste — quelle que soit la forme que l'URL lui donne (`x=a&x=b`, `x[]=a` écrit par une visite Inertia, `x[0]=a` écrit par la redirection du serveur ; `baseParamName`) ; retirer la catégorie retire les facettes d'attributs qui en dépendent. Une entité supprimée du référentiel garde une pastille au libellé générique, pour rester retirable.

### Zéro ou peu de résultats

Pour une recherche par terme, en première page, qui trouve au plus `SEARCH_FEW_RESULTS` (3) produits, `SearchFallbackService` remplit la prop `searchFallback` :

- **Relâcher un filtre** (zéro résultat) : `relaxationVariants` (helper pur) produit une variante par pastille — ce filtre retiré —, 8 au plus, puis « sans aucun filtre » ; `ProductSearchService#relaxations` compte chaque variante par une requête au moteur (`hitsPerPage: 1`, **mots-clés seuls** : jusqu'à neuf comptages par recherche vide, à chaque pause de frappe sur le catalogue, sans faire vectoriser la requête à chaque fois — le compteur est un plancher, la recherche relâchée peut trouver davantage) et ne garde que celles qui trouvent des produits, la plus fournie d'abord. Un clic applique la variante.
- **Produits proches** : `ProductSearchService#nearby` rejoue la même requête, filtres compris, **sans le seuil de pertinence** (`SEARCH_RANKING_SCORE_THRESHOLD`), bornée à 6 produits et sans ceux déjà affichés. Seulement en tri par pertinence : un tri explicite n'applique déjà aucun seuil, il n'y a rien de plus à montrer. C'est ce que le seuil a écarté : la section le dit (« ils ne correspondent pas exactement »). `SEARCH_NEARBY_SCORE_THRESHOLD` (0 par défaut) permet de poser un plancher : les scores sémantiques étant recalés autour de 0,5 par le réglage `distribution` de l'embedder, sans plancher les 6 voisins les plus proches sont montrés même lointains. À calibrer avec `search:evaluate` sur des données réelles avant de monter la valeur. En mots-clés seuls (embedder inactif), retirer le seuil change peu : la section est alors souvent vide.
- **Catégories suggérées** (zéro résultat) : `ProductSearchService#categoryDistribution` demande au moteur la distribution `categoryId` de la requête **sans aucun filtre**, avec le classement du catalogue (hybride, seuil de pertinence : les documents que le seuil écarte ne sont pas comptés) ; les 4 catégories les plus fournies sont proposées, hors catégorie déjà sélectionnée. Si le sémantique échoue, la distribution est rejouée par mots-clés. Le compteur reste indicatif : la page ouverte revérifie la visibilité sur PostgreSQL.

Une recherche qui trouve assez, une page suivante, une navigation sans terme ou une recherche qui vient d'échouer (moteur injoignable) ne déclenchent aucun appel au moteur. La prop est toujours un objet (vide s'il n'y a rien) : une prop absente d'une visite partielle garderait les pistes de la recherche précédente. Écrans : `search_empty_state.vue` (zéro résultat) et `nearby_products.vue` (sous la grille, peu de résultats).

### Recherches récentes et populaires

À l'ouverture de la barre vide, `search_suggestions_panel.vue` propose les recherches récentes puis les recherches populaires (`GET /:locale/search/suggestions`, JSON, sans authentification, limite de débit de l'aperçu). Les suggestions se pilotent aux flèches comme l'aperçu ; en choisir une lance la recherche.

- **Récentes, utilisateur connecté** : ses 5 derniers termes distincts dans `search_events` (source `catalogue`), le plus récent d'abord (`SearchSuggestionService#recent`). Une phrase interprétée y figure sous son terme résiduel ; la barre ne la mémorise donc pas de son côté. Elles le suivent d'un appareil à l'autre et disparaissent avec la pseudonymisation du journal (90 jours). Rien n'est écrit dans le navigateur.
- **Récentes, anonyme** : `localStorage` (clé `search:recent`, 5 termes), écrit à la validation, effaçable depuis la barre. Jamais lu pendant le rendu serveur.
- **Populaires** : table `popular_searches`, recalculée en entier chaque nuit (`RefreshPopularSearchesJob`, 4 h 20, après la purge du journal) par `SearchSuggestionService#refreshPopular` : termes du catalogue des 30 derniers jours, **avec des résultats**, saisis par **au moins 5 visiteurs distincts** (le compte pour une recherche connectée — une même personne sur plusieurs sessions ou appareils ne compte qu'une fois —, l'empreinte de session pour un anonyme), par langue ; 20 termes gardés par langue, 5 affichés. Le seuil de visiteurs empêche qu'un terme saisi par une ou deux personnes — qui peut contenir une donnée personnelle — soit montré aux autres. La table ne contient ni utilisateur ni session.

## Journal des recherches (#171)

Chaque recherche significative d'un client est enregistrée dans `search_events`, **de façon asynchrone** : `SearchEventService` met un `RecordSearchEventJob` en file (aucun impact sur la latence), et un échec de la file n'affecte jamais la recherche (warning loggé). L'écriture, le dédoublonnage et la purge sont dans `SearchEventStore`, injecté dans les jobs (le service importe le job : pas de cycle). Ce que les clients cherchent — et ne trouvent pas — ne se rattrape pas après coup ; l'exploitation (écran admin) est suivie dans #173.

| Colonne                         | Contenu                                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `source`                        | `catalogue` (`/products`), `suppliers` (`/suppliers`), `rfq_lookup` (sélecteur de produit d'une RFQ)   |
| `query`                         | terme normalisé (minuscules, espaces compactés, 200 caractères max) ; `NULL` en navigation par filtres |
| `filters`, `category_id`        | filtres actifs (`jsonb`, seulement ceux posés) et catégorie choisie                                    |
| `mode`                          | `semantic`, `keyword` (choix **ou repli** quand l'API d'embeddings échoue), `unavailable`, `browse`    |
| `results_count`, `zero_results` | total de la recherche, et drapeau indexé des recherches sans résultat                                  |
| `user_id`, `organization_id`    | `NULL` pour un visiteur anonyme ; `SET NULL` à la suppression du compte                                |
| `locale`, `created_at`          | langue de l'interface et horodatage                                                                    |

**Ce qui compte comme une recherche** : la première page uniquement (pagination et tri ne créent rien), et seulement si le visiteur a saisi un terme ou posé un filtre / une catégorie — l'ouverture nue du catalogue ou de l'annuaire n'écrit rien. Le mode réel est relevé par `ProductSearchService` via un `SearchTrace` optionnel. Le sélecteur de produit d'une RFQ n'écrit que sur le partial reload qui lance vraiment la recherche.

**Frappe en direct** : sur le catalogue, chaque pause de frappe lance une recherche. Pour ne pas journaliser « mu », « mug », « mug b »…, un terme qui **prolonge** le précédent du même visiteur (même source, moins de 30 secondes) remplace la ligne existante au lieu d'en créer une (`isTypingContinuation`, `shared/helpers/search_events.ts`). Le visiteur est reconnu par `session_key`, empreinte SHA-256 de l'identifiant de session — jamais l'identifiant lui-même —, effacée par la purge en même temps que `user_id`. L'aperçu de la barre n'est pas journalisé.

**Dédoublonnage** : un utilisateur connecté qui rejoue la même recherche (même source, terme, filtres et catégorie) dans les 30 secondes n'écrit qu'une ligne. Un visiteur anonyme n'est pas dédoublonné (rien ne permet de savoir si c'est la même personne).

**RGPD** : `PurgeSearchEventsJob` (planifié chaque nuit, `start/scheduler.ts`) détache les événements de plus de **90 jours** de leur utilisateur (`user_id` → `NULL`) et supprime ceux de plus de **24 mois**. Les durées sont dans `shared/types/search_event.ts`. La politique de confidentialité (9 langues) mentionne cette collecte, sa base légale (intérêt légitime) et ses durées. Un terme saisi peut contenir une donnée personnelle : c'est la raison de la rétention bornée.

## Recherche par image (lot 3)

Un acheteur connecté (e-mail vérifié) envoie une photo depuis la barre de recherche. Deux traitements partent **en parallèle** ; la photo n'est jamais conservée. Décision d'architecture : [ADR 0007](adr/0007-similarite-image-vecteurs-application.md).

| Traitement              | Qui                                                                       | Résultat                                                                                        |
| ----------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **Similarité visuelle** | `ImageEmbeddingProvider#embedImage`                                       | vecteur de la photo, comparé aux vecteurs des images du catalogue (embedder `image` de l'index) |
| **Description**         | `ImageDescriptionProvider#describe` (Claude ou Mistral Pixtral, ADR 0006) | mots-clés, et filtres déduits : catégorie, couleur, matière                                     |

### Parcours

1. `POST /:locale/products/image-search` (`ProductImageSearchController`, connecté + e-mail vérifié, quota `imageSearchThrottle`) → `ImageSearchService#start` : normalisation (`ImageNormalizer` : JPEG, 1024 px max, sans métadonnées), puis vecteur et description en parallèle.
2. Une **session** est créée dans `image_search_sessions` : le vecteur (ou `NULL`), le modèle, les filtres déduits, pour une heure, liée à l'utilisateur.
3. Redirection vers `products.index?image=<uuid>` avec les filtres déduits dans l'URL (`imageSearchQuery`) : ils deviennent des pastilles ordinaires, retirables une à une.
4. `ProductsController#index` lit le jeton (`filters.imageSearchId`), `ImageSearchService#resolve` retrouve la session, et la page est servie par `ProductSearchService#similar` (recherche purement vectorielle, filtres du catalogue appliqués, rechargement PostgreSQL).

### Deux modes

| Mode         | Quand                                         | Ce qui est cherché                                                                                         |
| ------------ | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `similarity` | `IMAGE_EMBEDDING_ENABLED` et vecteur obtenu   | le vecteur de la photo ; pas de terme dans l'URL                                                           |
| `keywords`   | similarité éteinte, ou vectorisation en échec | les mots-clés de la description, posés comme terme (`search=…`) modifiable — comportement d'avant le lot 3 |

Les deux traitements se couvrent : description en échec, la similarité sert seule (sans filtre déduit) ; vectorisation en échec, la description sert de terme ; les deux en échec, l'envoi est refusé avec un message. La fonction est disponible dès que l'un des deux est actif (`isImageSearchAvailable`).

### Image + texte

Sur une page qui porte `image=<uuid>`, le texte saisi dans la barre et les facettes **affinent** la photo, sans la renvoyer :

- **texte** : `ImageSearchService#queryVector` projette le terme dans l'espace des images (`embedText`) et le combine au vecteur de la photo — `combineVectors` (`shared/helpers/vectors.ts`) : chaque vecteur normalisé, `(1 − w) × photo + w × texte`, résultat renormalisé ; `w` = `SEARCH_IMAGE_TEXT_WEIGHT` (0,35). Texte non vectorisable : la photo seule ;
- **filtres** : appliqués par le moteur puis revérifiés sur PostgreSQL, comme pour toute recherche ;
- le jeton fait partie des filtres du catalogue (`ProductDirectoryFilters.imageSearchId`, paramètre `image`) : filtres, tri, pagination et frappe le conservent. « Réinitialiser » et le retrait de la pastille l'enlèvent.

Le vecteur d'un terme est mis en cache par instance (`TextVectorCache`, par modèle et terme normalisé, 1 h, 500 entrées) : pagination, facettes et rechargements ne rappellent pas le fournisseur. L'appel a un délai court (`textTimeoutMs`, 3 s) ; dépassé ou en échec, la photo seule est cherchée et rien n'est mis en cache. En mode `similarity`, les compteurs de facettes sont cadrés par les filtres seuls (`facetFilters`) : le terme, fondu dans le vecteur, n'est pas compté par mots-clés. Les pistes « zéro résultat » du lot 2 (calculées sur le terme) ne sont pas proposées en mode `similarity`.

### Sessions (`image_search_sessions`)

`id` (UUID, le jeton), `user_id`, `embedding` (`real[]`, `NULL` en mode `keywords`), `model`, `filters` (`jsonb`), `expires_at`. Le jeton n'est honoré que pour **l'utilisateur qui l'a créé** et pendant une heure (`IMAGE_SEARCH_SESSION_TTL_MINUTES`) : un lien copié ne donne rien à un autre compte ni à un visiteur anonyme — la page le signale (`imageSearch.expired`) et sert la recherche sans la photo. Il en va de même d'une session dont le vecteur vient d'un **autre modèle** que le modèle courant (changement de `MISTRAL_IMAGE_EMBED_MODEL`) : il n'est pas dans l'espace des vecteurs du catalogue. Purge chaque nuit à 3 h 55 (`PurgeImageSearchSessionsJob`) ; la suppression du compte supprime ses sessions.

### Vecteurs du catalogue

- **Fournisseur** : `ImageEmbeddingProvider` (classe abstraite, `app/services/image_embedding/`), liée dans `providers/ai_provider.ts` selon `IMAGE_EMBEDDING_PROVIDER` quand `IMAGE_EMBEDDING_ENABLED=true` : `LocalImageEmbeddingProvider` (`local`, défaut : modèle ouvert exécuté dans l'application, voir « Modèle local ») ou `MistralImageEmbeddingProvider` (`mistral`) ; sinon `NullImageEmbeddingProvider`.
- **Table** `product_image_embeddings` : `product_image_id` (unique), `model`, `checksum` (empreinte du fichier, `storage_objects.checksum`), `embedding`.
- **Images indexées** : rôles `primary` et `view`, fichier prêt sur Cellar. Pas `lifestyle`, `marked`, ni une image sans rôle ou sans fichier chez nous.
- **Déclenchement** : `ProductChanged` → `SearchSyncService#queueImageEmbeddings` → `EmbedProductImagesJob` → `ImageEmbeddingService#syncProduct`. Un vecteur n'est recalculé que si l'empreinte ou le modèle a changé ; ceux des images retirées ou qui ont changé de rôle sont supprimés. Si quelque chose a changé, le produit est réindexé. Une image qui échoue (fichier illisible, fournisseur en erreur) est comptée (`failed`) sans bloquer les autres images ni les autres produits : le job est rejoué, et `search:embed-images` sort avec le code 1.
- **Index** : `ProductIndexService` ajoute `_vectors.image` à chaque document — un vecteur par image, ou `null` — et `hasImageVector`, filtrable : une recherche par photo (seule ou avec du texte) filtre dessus (`buildSearchFilter`), sans quoi Meilisearch ajoute à la suite les fiches sans vecteur, sans rapport avec la photo. Second embedder `image`, source `userProvided`, dans `productIndexSettings` (`buildEmbedders`). Meilisearch fusionne les embedders reçus avec ceux en place : à chaque application des réglages, un embedder coupé depuis (texte ou image) est retiré nommément (`withRemovedEmbedders`, d'après les embedders lus sur l'index).
- **Rattrapage** : à la première activation, `node ace search:reindex` **d'abord** (l'index déclare l'embedder et chaque document porte `_vectors.image`), puis `node ace search:embed-images` (sûr à relancer ; il réindexe les produits dont les vecteurs ont changé). Dans l'autre ordre, Meilisearch refuse l'embedder `userProvided` sur un index dont les documents n'ont pas de vecteur ; pour la même raison, les indexations lancées entre l'activation et la reconstruction échouent et sont rejouées par la queue.

### Configuration

| Variable                                | Rôle                                                                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `IMAGE_EMBEDDING_ENABLED`               | active la similarité (défaut : éteinte). Avec le pilote `mistral`, sans modèle ou sans `MISTRAL_API_KEY`, l'application refuse de démarrer. |
| `IMAGE_EMBEDDING_PROVIDER`              | `local` (défaut : modèle exécuté dans l'application, aucune clé) ou `mistral`                                                               |
| `LOCAL_IMAGE_EMBED_MODEL`               | dépôt Hugging Face du modèle local (défaut : `onnx-community/siglip2-base-patch16-224-ONNX`, 768 dimensions)                                |
| `LOCAL_IMAGE_EMBED_REVISION`            | révision (commit Hugging Face) épinglée du modèle local ; à poser avec tout autre modèle que le défaut                                      |
| `IMAGE_EMBEDDING_CACHE_DIR`             | dossier où les poids sont téléchargés une fois (défaut : `tmp/models`)                                                                      |
| `MISTRAL_IMAGE_EMBED_MODEL`             | identifiant du modèle — **aucune valeur par défaut**                                                                                        |
| `MISTRAL_IMAGE_EMBED_URL`               | endpoint d'embeddings (défaut : API Mistral) ; permet un déploiement privé du modèle                                                        |
| `SEARCH_IMAGE_TEXT_WEIGHT`              | poids du texte qui affine une photo (0,35)                                                                                                  |
| `SEARCH_IMAGE_SCORE_THRESHOLD`          | score minimal d'un résultat (0 : pas de seuil)                                                                                              |
| `IMAGE_EMBEDDING_SCORE_MEAN` / `_SIGMA` | distribution des scores bruts, pour le recalage Meilisearch                                                                                 |
| `AI_VISION_ENABLED`                     | description de la photo (mots-clés et filtres déduits)                                                                                      |

⚠️ **État au 2026-12-04** : l'exposition de Mistral Multimodal Embed par l'API hébergée n'a pas pu être confirmée dans la documentation officielle. Le pilote Mistral n'a jamais été exécuté contre l'API réelle (format de l'entrée image supposé). La similarité est donc livrée **éteinte** : en production, la recherche par image fonctionne en mode `keywords`. Avant de l'activer : confirmer le modèle et son format d'entrée, puis mesurer les scores (`search:evaluate`) pour fixer distribution et seuil — un second embedder a sa propre distribution, sans rapport avec celle du texte.

### Modèle local (`IMAGE_EMBEDDING_PROVIDER=local`)

Le pilote `LocalImageEmbeddingProvider` exécute un modèle ouvert image + texte **dans le processus Node** (bibliothèque `@huggingface/transformers`, format ONNX, CPU) : aucune photo ni aucun texte ne sort de l'infrastructure pour le calcul des vecteurs, et il n'y a ni clé ni appel payant. Le modèle retenu est **SigLIP 2** (`onnx-community/siglip2-base-patch16-224-ONNX`, licence Apache 2.0, multilingue, 768 dimensions) : le texte qui affine une photo passe par le même modèle, donc « photo + mots en allemand » fonctionne sans traduction.

- **Découpage** : `LocalImageEmbeddingRuntime` (classe abstraite : `embedImage`, `embedText`) liée à `SiglipImageEmbeddingRuntime`, qui charge le modèle **à la première demande** (jamais au démarrage) ; le pilote normalise les vecteurs, vérifie leur dimension et convertit toute erreur en `ImageEmbeddingFailedError` (repli sur les mots-clés, comme pour Mistral).
- **Texte en minuscules** (`localImageQueryText`) : le modèle a été entraîné sur du texte en minuscules ; sans cela, un nom allemand avec majuscule rate sa cible (mesuré : 14 requêtes sur 14 après mise en minuscules).
- **Précision** : tour texte quantifiée (`q8`), tour image en `fp32` (c'est la combinaison mesurée ; les autres précisions n'ont pas été comparées sur un catalogue réel).
- **Mesuré le 5 décembre 2026** (4 cœurs, CPU) : environ 155 ms par image, 20 ms par texte, 1,4 Go de mémoire résidente une fois le modèle chargé, 660 Mo de poids sur disque ; la dépendance ajoute environ 430 Mo à l'image Docker.
- **Révision épinglée** (`LOCAL_IMAGE_EMBED_REVISION`, défaut : le commit Hugging Face mesuré ici) : si le dépôt du modèle change, les vecteurs ne bougent pas. Changer de révision, c'est changer de modèle (`search:embed-images` puis `search:reindex`).
- **Image démesurée refusée** : le nombre de pixels est lu dans l'en-tête, sans décoder ; au-delà de 50 mégapixels (`LOCAL_IMAGE_MAX_PIXELS`) ou si l'en-tête est illisible, pas de vecteur (repli sur les mots-clés).
- **Poids** : téléchargés depuis `huggingface.co` au premier usage dans `IMAGE_EMBEDDING_CACHE_DIR`. Ce dossier doit survivre aux redémarrages (ou être rempli à la construction de l'image), sinon chaque instance retélécharge 660 Mo.

**Limites connues, à lever avant d'activer en production** :

- aucune mesure sur de vraies photos de produits : les fiches de démo n'ont pas d'image. Le test du vrai modèle (`tests/unit/siglip_image_embedding_runtime.spec.ts`, lancé seulement avec `IMAGE_EMBEDDING_MODEL_TEST=1`) vérifie la dimension, la norme et qu'un texte se rapproche de l'image qu'il décrit, pas la qualité du classement du catalogue ;
- distribution des scores non mesurée : pas de recalage ni de seuil (`IMAGE_EMBEDDING_SCORE_MEAN` / `_SIGMA` absents, `SEARCH_IMAGE_SCORE_THRESHOLD` = 0) ;
- l'application web **et** le worker chargent chacun le modèle (le web pour la photo et le texte du visiteur, le worker pour le catalogue) : compter 1,4 Go de plus par processus ;
- le premier texte qui affine une photo après un démarrage attend le chargement du modèle et dépasse le délai court de l'appel : cette recherche-là se fait sur la photo seule ;
- la **description** de la photo en mots-clés (`AI_VISION_ENABLED`, le repli) passe toujours par Claude ou Mistral : pour qu'aucune photo ne sorte, la laisser éteinte.

### Interface

- **Bouton appareil photo** dans la barre (variantes barre du haut et plein écran mobile) : il ouvre un panneau — zone de dépôt, « Choisir une photo », « Prendre une photo » sur mobile (`capture="environment"`). Déposer une image sur la barre lance aussi l'envoi. Pas de coller.
- **Accès** (prop partagée `imageSearchAccess`) : `off` (fonction indisponible ou e-mail non vérifié : pas de bouton), `login` (visiteur anonyme : le bouton invite à se connecter), `enabled`.
- **Pastille « photo »** sous la barre, avec une miniature fabriquée dans le navigateur et gardée en `sessionStorage` : elle ne vient jamais du serveur, qui n'a pas la photo. Les miniatures sont rangées **par jeton** (5 au plus) : la pastille montre celle du jeton de l'URL, ou une icône générique ; rien n'est écrit avant que l'envoi ait abouti. La retirer enlève `image` de l'URL.
- **Bandeau** du catalogue selon le mode (prop `imageSearch` : `active`, `mode`, `expired`).

### Journal et données personnelles

Une recherche attachée à une photo est journalisée avec la source `catalogue_image` (mode `semantic` par similarité, même sans terme) ; le jeton de session n'est jamais enregistré. Avec le pilote `local`, la photo ne quitte pas l'application pour le calcul du vecteur (elle n'est transmise au prestataire d'IA que si `AI_VISION_ENABLED` est allumé, ou avec le pilote `mistral`) et n'est pas conservée ; seul son vecteur — non réversible en image — est gardé une heure. La mention affichée dans le panneau d'envoi le dit.

### Jeu de requêtes image

`search:evaluate` rejoue, en plus du jeu texte, des requêtes de famille `image` : celles du jeu versionné (un texte projeté dans l'espace des images, `img-texte-*`) et, dérivées de l'index, une requête par fiche qui a une image vectorisée — elle doit se retrouver **elle-même** dans les 3 premières (`img-self-<slug>` ; pas forcément en tête, deux fiches pouvant partager une photo). Un texte que le fournisseur ne vectorise pas est ignoré, le rapport sort quand même. Leurs scores sont affichés : c'est la mesure de la distribution de l'embedder `image`. Elles sont ignorées tant que la similarité est éteinte ou que les fiches attendues n'ont pas d'image vectorisée (le seed n'a pas de photos).

## Tests

- Lot 3 (recherche par image) : `tests/unit/{vectors,image_search_helper,image_embedding_helper,image_embedding_providers,siglip_image_embedding_runtime,embeddings_activation,claude_image_description_provider,mistral_image_description_provider}.spec.ts` ; `tests/functional/image_search.spec.ts` (route, sessions, catalogue par vecteur, image + texte, journal) et `tests/functional/image_embedding.spec.ts` (vectorisation du catalogue, job, commande, documents d'index, évaluation) — fournisseurs remplacés par `FakeImageEmbeddingProvider` et `FakeImageDescriptionProvider`, moteur par `FakeSearchEngine` (`vectorRequests`) ; composants et parcours navigateur : `tests/inertia/` et `tests/browser/search/image_search.spec.ts`.
- Demandes vagues : `tests/unit/search_interpretation.spec.ts` (groupe « demandes vagues »), `tests/functional/search_interpretation.spec.ts`, `tests/inertia/search_expansion_notice.spec.ts`, `tests/browser/search/vague_query.spec.ts`.
- Lot 2 (langage naturel, zéro résultat, suggestions) : `tests/unit/{search_interpretation,search_chips,search_fallback_helper,recent_searches,async_helpers,search_interpretation_cache,claude_search_query_interpreter,mistral_search_query_interpreter}.spec.ts` ; `tests/functional/{product_ceiling_filters,search_interpretation,search_fallback,search_suggestions}.spec.ts` (services contre PostgreSQL avec `FakeSearchEngine`, modèle remplacé par `FakeSearchQueryInterpreter`) ; `tests/inertia/{search_filter_chips,search_suggestions_panel,search_empty_state}.spec.ts` ; parcours `tests/browser/search/{natural_language,zero_results,suggestions}.spec.ts`.
- Barre de recherche : `tests/unit/{search_bar,catalogue_filters,product_search_params,search_events_helper,search_synonyms,search_document}.spec.ts` (helpers purs), `tests/functional/{search_preview,search_synonyms,catalogue_marking_facet}.spec.ts`, `tests/inertia/{search_box,global_search_bar,catalogue_toolbar}.spec.ts`, et le parcours complet dans `tests/browser/search/global_search.spec.ts` (aperçu, frappe en direct, tri, mobile, page d'accueil).
- `tests/functional/search_indexing.spec.ts` : documents (noms par langue, facettes `attributeValueIds`, **facettes aplaties par slug** avec couleur famille déduite de la nuance, texte vectorisé), retrait des produits invisibles ou supprimés, idempotence, archivage et modération, réindexation par lots, déclencheurs — avec un moteur factice.
- `tests/unit/meilisearch_engine.spec.ts` : le pilote contre un `fetch` simulé (création de l'index et de ses réglages une seule fois, tâche en échec, reconstruction par index temporaire et échange, requête hybride et filtre ET, **distributions de facettes** — `facets` + `limit: 0` + lecture de `facetDistribution` —, configuration de l'embedder `rest`, motif `attributes.*` des attributs filtrables).
- `tests/functional/search_sync_settings_command.spec.ts` : commande `search:sync-settings` (réglages réappliqués sans réindexer, moteur désactivé, réglages refusés).
- `tests/functional/catalogue_facet_bar.spec.ts` : barre de filtres par catégorie (`CatalogueFacetBarService`) — attributs résolus (propres + hérités), facettes demandées au moteur, fusion des compteurs, repli sans compteur (moteur inerte ou injoignable).
- `tests/functional/catalogue_certification_facet.spec.ts` : barre de filtres certifications (`CatalogueCertificationFacetService`) — référentiel exposé, fusion des compteurs (`facetDistribution` sur `certificationIds`), cadrage excluant les labels cochés, repli sans compteur (moteur inerte ou injoignable).
- `tests/functional/catalogue_certifications.spec.ts` : filtrage du catalogue par certification (écart 4, ÉTAPE 6) — sous-ensemble, ET sur plusieurs labels, combinaison avec un autre critère, transmission au moteur et revérification au rechargement PostgreSQL.
- `tests/unit/product_stock_service.spec.ts` + `tests/functional/product_stock.spec.ts` : agrégation du statut de stock (plan L98, priorité au disponible, variantes inactives ignorées, `null` sans info), colonne dérivée persistée au backfill, filtre catalogue par statut (OU) en repli PostgreSQL et transmission au moteur, saisie fournisseur round-trip.
- `tests/functional/product_search.spec.ts` : rechargement depuis PostgreSQL (ordre, visibilité, facettes revérifiées), requête transmise au moteur, ratio sémantique et repli par mots-clés si l'API d'embeddings tombe, écrans (catalogue, sélecteur, message « recherche indisponible »).
- `tests/unit/numeric_ranges.spec.ts` + `tests/functional/product_numeric_facets.spec.ts` : tranches numériques (plan L125) — sémantique `[min, max[` (bornes incluses/exclues, borne `null` ouverte), résolution des buckets, document d'index (`priceMin`/`moq`), transmission au moteur et ignorance des valeurs invalides, repli PostgreSQL (prix, MOQ, EAV). Clauses d'intervalle aussi dans `tests/unit/meilisearch_engine.spec.ts`.
- `tests/unit/catalogue_facet_counts.spec.ts` + `tests/functional/catalogue_facet_count.spec.ts` : compteurs des facettes (`CatalogueFacetCountService`) — un appel groupé sans sélection, un appel par facette en OU filtrée (sans sa propre sélection), mise en forme prix / quantité minimum / provenance / attributs, repli sans compteur (moteur inerte ou injoignable).
- `tests/unit/product_origin_service.spec.ts` : dérivation `origin_zone` (France, Europe UE/EEE ou `madeInEurope`, autre, inconnue → `null`).
- `tests/functional/product_identity_commercial.spec.ts` : persistance des champs d'identité/commercial/médias, dérivation et recalcul d'`origin_zone`, filtres provenance (OU) et « Nouveautés » du catalogue.
- `tests/functional/search_events.spec.ts` : journal des recherches (#171) — catalogue (terme normalisé, modes sémantique / mots-clés / repli / indisponible, zéro résultat, filtres seuls, pagination et ouverture nue ignorées), annuaire, sélecteur RFQ, file indisponible sans effet sur la recherche, dédoublonnage, pseudonymisation et purge.
- Recherche du back-office (#340) : `tests/unit/{admin_product_search,meilisearch_admin_product_engine,search_engine_errors}.spec.ts` (documents, pilote contre un `fetch` simulé — `tests/utils/meilisearch_stub.ts`, partagé avec `meilisearch_engine.spec.ts` —, réglages, renommage au premier passage) ; `tests/functional/admin_product_search.spec.ts` (synchronisation, job, commande, liste par les identifiants du moteur, filtres, organisation, repli `ILIKE`, route) avec `FakeAdminProductSearchEngine`, installé par `installFakeEngine` avec le moteur public ; groupe « Recherche admin » de `tests/functional/search_reference.spec.ts` contre un vrai Meilisearch (au moins les résultats `ILIKE`, pas de faute tolérée sur une référence).
- `tests/unit/search_evaluation.spec.ts` : verdict, rappel, percentiles.
- `tests/functional/search_reference.spec.ts` : le jeu de référence contre un vrai Meilisearch (job CI `test-search`).

Le pilote est testé contre un vrai Meilisearch par le jeu de référence en CI (`test-search`) ; en local, le lancer avec `docker compose up -d` puis `MEILISEARCH_HOST=http://localhost:7700 MEILISEARCH_API_KEY=… node ace test functional --files=tests/functional/search_reference.spec.ts`.
