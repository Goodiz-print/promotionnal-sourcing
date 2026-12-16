# Connecteurs de flux fournisseurs

Import des **catalogues réels** des fournisseurs (produits, déclinaisons, prix nets, stock, marquage, images) pour peupler les bases de **dev / staging** avec des données réalistes : `node ace supplier:import`.

> Les identifiants sont des **accès réels** et les prix importés sont les **prix nets confidentiels du compte**. Ils ne vont que dans `.env` et dans une base de dev/staging, jamais dans le code, les fixtures, la doc ni un commit.

## Usage

```sh
node ace supplier:import pfconcept --limit=20 --dry-run   # récupère et normalise, n'écrit rien
node ace supplier:import pfconcept --limit=200            # import (200 produits par défaut)
node ace supplier:import passot --locale=en
node ace supplier:import all                              # les connecteurs configurés, les autres sont ignorés
node ace supplier:import all --except=pfconcept          # tous sauf PF Concept
node ace supplier:import all --except=pfconcept,makito --limit=50 --dry-run
node ace supplier:import makito --full --dry-run          # catalogue entier, sans écriture
node ace supplier:import midocean --limit=20 --dry-run
pnpm db:populate                                          # = supplier:import all --full
```

Sur le staging, l'import passe par le workflow **Seed staging**, qui rattache aussi les fiches importées à des comptes fournisseurs fictifs pour les publier ([`deploiement.md` § Données du staging](deploiement.md#données-du-staging)).

`pnpm db:populate` peuple une base de dev / staging avec **tous les catalogues complets** des connecteurs configurés (lancer `node ace migration:run` avant). Avec `all`, l'ordre est celui du registre (`SupplierConnectorRegistry`) : Passot, Inspirion, Makito, MidOcean, puis PF Concept, le plus long, en dernier. Un fournisseur en échec n'arrête pas les suivants ; la commande sort en code 1 s'il y a eu un échec. L'indexation Meilisearch suit par la queue (`ProductChanged`) ; si le worker ne tourne pas, rattraper avec `node ace search:reindex`.

| Option                      | Effet                                                                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--except`                  | Avec `all` : connecteurs à ne pas importer, séparés par des virgules (`--except=pfconcept,makito`) ; refusé avec un seul connecteur ou une clé inconnue |
| `--limit`                   | Nombre maximal de produits (modèles) par fournisseur, 200 par défaut                                                                                    |
| `--full`                    | Catalogue entier (ignore `--limit`) ; les fiches absentes du flux sont désactivées                                                                      |
| `--allow-mass-deactivation` | Désactive les fiches absentes du flux même au-delà du garde-fou (voir « Activation »)                                                                   |
| `--refresh`                 | Retélécharge les flux au lieu de réutiliser le cache disque (voir « Cache des flux »)                                                                   |
| `--locale`                  | Langue du flux : `fr` (défaut), `en`, `de`, `es`                                                                                                        |
| `--dry-run`                 | Bilan (produits, catégories, techniques et tailles non reconnues) sans aucune écriture en base                                                          |
| `--skip-images`             | Ne touche pas à la galerie ni aux photos des zones de marquage (sinon copiées dans Cellar)                                                              |
| `--skip-documents`          | Ne touche pas aux documents PDF ni aux gabarits (sinon copiés dans Cellar, « Documents PDF »)                                                           |
| `--force`                   | Autorise l'exécution avec `NODE_ENV=production` (refusée sinon)                                                                                         |

Relançable sans risque : un second import met les fiches à jour, sans doublon.

### Inventaire des clés d'un flux (`supplier:feed-keys`)

```sh
node ace supplier:import midocean --dry-run --full   # remplit le cache local des flux
node ace supplier:feed-keys midocean                 # inventaire, lecture seule
node ace supplier:feed-keys midocean --locale=en     # flux products dans une autre langue
```

Lecture seule : la commande lit la copie locale des flux (`tmp/supplier_feeds/`, voir « Cache des flux »), quel que soit son âge, n'appelle **jamais** l'API et n'écrit rien. `MIDOCEAN_API_KEY` reste nécessaire : elle désigne la copie du compte (clé de cache). Seul `midocean` est pris en charge. Pour chaque flux en cache :

- chaque clé réelle (`[].variants[].sku`, `[]` = élément de liste), le nombre de nœuds qui la portent et la nature de ses valeurs (`string`, `number`, `null`…), **jamais les valeurs** ;
- les clés absentes de nos types (`shared/types/supplier_feed_midocean.ts`, recopiés dans `midocean_feed_keys.ts` sous une forme vérifiée à la compilation) ;
- les valeurs distinctes de quelques champs **non tarifaires** : `price[].valid_until` (varie-t-elle d'un SKU à l'autre ?), `date` et `currency` de `pricelist`, période de `printpricelist`, forme de `themes`, `top_seller`, `printable` et `type_of_products` ;
- le nombre de fiches dont les déclinaisons divergent sur `category_level1/2/3` (le connecteur ne lit que la première déclinaison).

Aucune valeur de prix n'est affichée (le test de la commande le vérifie sur toute la fixture).

## Configuration (`.env`)

| Variable                   | Fournisseur | Rôle                                                                                                                        |
| -------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------- |
| `PFCONCEPT_FEED_CODE`      | PF Concept  | Code distributeur dans les URLs des flux prix / stock / prix de marquage (`pricefeed_<code>_v3.json`)                       |
| `PASSOT_API_KEY`           | Passot      | En-tête `PI-API-KEY` de l'API PiDesign                                                                                      |
| `INSPIRION_API_KEY`        | Inspirion   | En-tête `X-Gateway-API-Key` de la LEO API (clé **client**)                                                                  |
| `MAKITO_EMAIL`             | Makito      | Identifiant du compte client (`POST /api/login`)                                                                            |
| `MAKITO_PASSWORD`          | Makito      | Mot de passe du compte client ; le jeton renvoyé par le login n'est jamais stocké                                           |
| `MIDOCEAN_API_KEY`         | Midocean    | En-tête `x-Gateway-APIKey` de l'API « gateway » ; la base `https://api.midocean.com/gateway` est fixée dans la config       |
| `SUPPLIER_FEED_TIMEOUT_MS` | tous        | Timeout HTTP des flux (images : 30 s fixes), 300 s par défaut (flux PF Concept ~200 Mo, API Makito jusqu'à 2 min par appel) |
| `SUPPLIER_FEED_USER_AGENT` | tous        | User-Agent annoncé, `GoodizprintSourcing/1.0` par défaut                                                                    |

Les URLs journalisées passent par `redactUrl` : tout segment `feed_<…>_v3` hors code langue est masqué, quel que soit le format du code, ainsi que les valeurs exactes des secrets configurés et la query string.

### Flux annexes indisponibles

Chaque connecteur lit d'abord le flux produits (obligatoire), puis des flux annexes : prix, stock, marquage, catégories… Un flux annexe en échec (pas encore activé côté fournisseur, timeout) est journalisé et listé au bilan (`missingFeeds`), et le catalogue est normalisé sans ces données.

- **Import intégral (`--full`)** : l'import est **annulé avant toute écriture** (`SupplierFeedIncompleteException`, code de sortie 1). Variantes, paliers et marquages sont écrits en « remplace l'ensemble » : écrire un catalogue sans son flux prix effacerait tous les prix existants du fournisseur.
- **Import limité (`--limit`)** et `--dry-run` : l'import continue, le bilan avertit des flux manquants. Les fiches réimportées perdent alors les données du flux manquant jusqu'au prochain import réussi.

### Cache des flux

Les connecteurs lisent leurs flux par `SupplierHttpClient.getJson(url, headers, cache)` : la réponse est écrite en flux dans `tmp/supplier_feeds/<sha256>.json` (dossier ignoré par git) puis relue. Une copie de moins de 12 h (`http.cacheTtlMs`) est réutilisée : enchaîner `--dry-run` puis l'import réel ne retélécharge rien. `--refresh` force le téléchargement. Le nom de fichier est une empreinte de l'URL et du compte, sans secret en clair, mais **le contenu porte les prix nets** : ne pas partager ce dossier. Stock et prix peuvent donc dater de 12 h au plus sans `--refresh`. Le login Makito (`postJson`) et les images ne passent jamais par le cache. Une coupure pendant le téléchargement est retentée (2 nouveaux essais) et ne laisse jamais de copie tronquée.

Toutes sont optionnelles (`Env.schema.secret.optional()`) : sans elles l'application démarre, et le connecteur concerné lève `SupplierConnectorNotConfiguredException` à l'usage.

## Architecture

```
commands/supplier_import.ts             commande ace (DI sur run())
app/services/supplier_feed/
  supplier_connector.ts                 classe abstraite : key, identity, isConfigured(), fetchCatalogue()
  pfconcept_connector.ts                PF Concept (flux JSON v3)
  passot_connector.ts                   Passot / PiDesign (API REST Magento)
  inspirion_connector.ts                Inspirion (LEO API) : lecture des flux seulement
  inspirion_feed_index.ts               … index des flux annexes (fonctions pures, une par flux)
  inspirion_feed_mapper.ts              … fiche → NormalizedProduct (fonctions pures)
  makito_connector.ts                   Makito (Products API, login par identifiants) : lecture des flux seulement
  makito_feed_index.ts                  … index des flux annexes (fonctions pures, une par flux)
  makito_feed_mapper.ts                 … fiche → NormalizedProduct (fonctions pures)
  midocean_connector.ts                 Midocean (API gateway, clé d'API) : lecture des flux seulement
  midocean_feed_index.ts                … index des flux annexes (fonctions pures, une par flux)
  midocean_feed_mapper.ts               … fiche → NormalizedProduct (fonctions pures)
  supplier_connector_registry.ts        résolution par clé
  supplier_http_client.ts               GET / POST JSON, cache disque, timeout, nouvel essai sur 5xx ; URLs masquées dans les logs
  feed_tree.ts                          parcours tolérant des JSON (nœuds trouvés par leurs clés)
  supplier_reference_service.ts         référentiels (catégories, couleurs, matières, tailles, techniques) + fiche fournisseur
  supplier_catalogue_importer.ts        persistance
shared/types/supplier_feed.ts           NormalizedProduct & co
shared/types/supplier_feed_midocean.ts  flux bruts Midocean et leur index
shared/helpers/supplier_feed.ts         parsing (« 17,5 », pays, cm→mm, redactUrl…)
shared/helpers/reference_matcher.ts     rapprochement libellé brut → référentiel
```

Un connecteur **ne fait que lire** : il traduit le flux en `NormalizedProduct[]`. Tout l'écrit en base passe par `SupplierCatalogueImporter`, commun à tous les fournisseurs.

### Modèle normalisé

`NormalizedProduct` (`shared/types/supplier_feed.ts`) est calé sur le flux **le plus complet**, celui de Midocean, fournisseur de référence : le modèle et la base savent porter tout ce que son API expose. Un connecteur qui ne dispose pas d'une donnée la laisse à `null` (ou tableau vide) ; les helpers `blankProductExtras()`, `blankVariantExtras()`, `blankPackagingExtras()` et `blankMarkingPositionExtras()` (`shared/helpers/supplier_feed.ts`) fournissent ces valeurs vides, que le connecteur étale puis surcharge.

| Champ normalisé                                                     | Persisté dans                                                                                   |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `lengthMm`, `widthMm`, `heightMm`, `diameterMm`                     | `products.length_mm`, `width_mm`, `height_mm`, `diameter_mm` (mm)                               |
| `dimensionsRaw` (texte brut, « 38X42CM »)                           | `products.dimensions_raw`                                                                       |
| `netWeightG`, `capacityMl`                                          | `products.net_weight_g` (g), `products.capacity_ml` (ml)                                        |
| `gender` (libellé brut, « Hommes »)                                 | `products.gender`                                                                               |
| `releasedAt` (`AAAA-MM-JJ`)                                         | `products.released_at`                                                                          |
| Variante : `colorLabel`, `colorCode`, `pantone`                     | `product_variants.color_label`, `color_code`, `pantone`                                         |
| Variante : `colorGroupLabel` (famille annoncée, « Bleu »)           | Non stocké : sert au rapprochement de la couleur quand `colorLabel` échoue                      |
| Variante : `nextArrivalDate` (`AAAA-MM-JJ`), `nextArrivalQty`       | `product_variants.next_arrival_date`, `next_arrival_qty`                                        |
| Variante : `priceValidUntil` (`AAAA-MM-JJ`)                         | `product_variants.price_valid_until` (fiche : voir « Validité des prix »)                       |
| `markingPriceValidUntil` (`AAAA-MM-JJ`)                             | `products.marking_price_valid_until`                                                            |
| Conditionnement : `innerCartonQty`, `outerCartonVolumeM3`           | `product_packagings.inner_carton_qty`, `outer_carton_volume_m3`                                 |
| Technique d'une position : `isDefault`                              | `product_marking_position_techniques.is_default`                                                |
| Variante : `sizeLabel`                                              | Attribut `size` : `product_variant_attributes` et `product_attributes` (voir « Rapprochement ») |
| `certificationLabels`                                               | `product_certifications`, origine `feed` (voir « Certifications »)                              |
| `documents` (URL, type `ProductDocumentType`, nom)                  | `product_documents` (copie Cellar, `source_url`), voir « Documents PDF »                        |
| Position : `imageWithAreaUrl`, `imageWithoutAreaUrl`, `templateUrl` | `product_marking_positions.image_*` et document `marking_template`, voir « Zones de marquage »  |

Tous ces champs sont désormais persistés. Certifications, documents PDF, photos et gabarits des zones de marquage sont affichés sur la fiche produit (voir leurs sections ci-dessous), comme la validité des prix (voir « Validité des prix »).

Une date « sans échéance » (`9999-12-31`, valeur conventionnelle de Midocean) est ramenée à `null` par `openEndedDate` : elle n'est jamais affichée ni comparée.

Ce que les connecteurs existants renseignent déjà : PF Concept le `colorCode` ; Makito le `colorCode` et la taille dans `sizeLabel` (le libellé couleur ne contient plus la taille) ; Inspirion le `netWeightG` ; Midocean tous (voir sa section). Passot laisse tous ces champs vides.

### Persistance

- **Fournisseur** créé / mis à jour par slug (`pf-concept`, `passot-innovation`, `inspirion`, `makito`, `midocean`), sans organisation rattachée. Son préfixe de référence interne (`reference_prefix`, ex. `PFC`) est attribué à la création, d'après le nom du flux, puis figé ; `reference_counter` numérote ses produits.
- **Références** : `supplier_reference` reprend `external_id` tel quel (jamais montrée aux acheteurs) ; la référence interne `reference` vaut `<reference_prefix>-<numéro>` (`PFC-000123`), attribuée par le modèle `Product` à la création de la fiche puis figée (un ré-import ne la change pas).
- **Produit** rapproché par `(supplier_id, external_id)` : la colonne `products.external_id` (code modèle PF Concept, SKU parent Passot, `sku` Inspirion, `ref` Makito, `master_code` Midocean) porte un index unique. Slug `<fournisseur>-<external_id>`, suffixé `-2`, `-3`… si deux codes donnent le même slug (`AB 12` / `AB-12`) : le premier suffixe libre est calculé en mémoire après **une seule** lecture (`slug = base OR (slug LIKE 'base-%' AND slug ~ '^base-[0-9]+$')`, helper `firstFreeSlug`) : le `LIKE` est servi par l'index `products_slug_pattern_index` (`varchar_pattern_ops`), la regex écarte les codes voisins (`…-ab-12-extra`). La base est tronquée à 247 caractères pour que le suffixe tienne dans la colonne (`truncateSlugBase`) ; un code sans caractère sluggable garde la base `<fournisseur>-`. Une violation d'unicité sur le slug ou sur `(supplier_id, external_id)`, due à un import concurrent, est journalisée (`warn`) et relance une fois la transaction de la fiche ; toute autre violation (SKU en double…) est comptée en échec sans nouvel essai.
- **Activation** : une fiche est active à sa création ; un import ne touche plus jamais `is_active` ensuite (une fiche désactivée par un admin n'est pas republiée). Sur un flux **complet** (`--full`, ou moins de `--limit` produits récupérés ; et au moins un produit), les fiches du fournisseur absentes du flux sont désactivées (`deactivated` au bilan). Un flux à `--limit` pile peut être tronqué : rien n'est désactivé. Une fiche réapparue dans le flux reste désactivée : la réactiver à la main. **Garde-fou** : seul Makito annonce le total de son catalogue ; pour les autres, un JSON valide mais amputé ne se distingue pas d'un catalogue réduit. Si plus de 10 fiches **et** plus de 20 % des fiches actives du fournisseur devaient être désactivées d'un coup (`massDeactivation` dans `config/supplier_feeds.ts`), rien n'est désactivé, le bilan l'indique (`deactivationSkipped`) et la commande sort en code 1 ; après vérification, relancer avec `--allow-mass-deactivation`.
- **Caractéristiques et date de sortie** : dimensions, poids net, contenance et genre sont réécrits à chaque import (un champ que le flux ne donne plus repasse à `null`). `released_at` prend la date du flux quand elle est fournie et valide ; sinon la date déjà en base est conservée, et une nouveauté (`lifecycleStatus = new`) sans date reçoit la date d'import à sa création.
- **Conditionnement** : la ligne `product_packagings` est créée ou mise à jour dès qu'un champ est renseigné ; un conditionnement entièrement vide dans le flux laisse la ligne existante intacte.
- **Une transaction par produit** : une fiche invalide est comptée en échec (bilan) sans bloquer les autres.
- Traduction dans la langue du flux (`is_auto = false`), `source_locale` = cette langue.
- Variantes, paliers et marquage via `ProductVariantService` / `ProductMarkingService`, avec la sémantique « remplace l'ensemble » des formulaires fournisseur. Les champs de flux d'une variante (`color_label`, `color_code`, `pantone`, réassort) suivent la règle des autres champs optionnels : absents de la saisie = inchangés, `null` = effacés. Un formulaire fournisseur, qui ne les envoie pas, ne les modifie donc pas ; l'import les envoie toujours, donc les efface quand le flux ne les donne plus. Une seule technique est « par défaut » (`is_default`) par position : si le flux en marque plusieurs, la première l'emporte, et `ProductMarkingService` rejette une saisie qui en marque deux. Même règle « absent = inchangé » : une position ressaisie au formulaire, qui n'envoie `isDefault` sur aucune technique, garde la technique par défaut déjà connue (rapprochée par nom de position, tant que la technique y reste proposée) ; une position renommée la perd jusqu'au prochain import. Les paliers propres à une variante ne sont écrits que s'ils diffèrent de ceux de la fiche. `price_min` / `price_max` sont recalculés.
- Colonnes dérivées recalculées comme ailleurs : `origin_zone` (`ProductOriginService`), `is_eco` (`ProductEcoService`, en tenant compte des labels éco saisis au back-office), `stock_status` (`ProductStockService` : stock > 0 → `in_stock`, 0 → `out_of_stock`, 0 avec une date de réassort à venir, jour de l'import inclus → `on_order` ; une date passée reste enregistrée mais la variante est `out_of_stock`, inconnu → `null`).
- **Validité des prix** : voir la section dédiée ci-dessous.
- **État des flux** (`supplier_feed_snapshots`) : une ligne par fournisseur et par flux (`supplier_id`, `feed` = chemin d'API, unique ensemble), réécrite à chaque import non dry-run par `SupplierFeedSnapshotService.record` : `fetched_at`, date du flux (`source_date`), période de validité (`valid_from`, `valid_until`), devise, nombre d'enregistrements, et dans `payload` (jsonb) les données globales du flux qui ne s'attachent à aucune fiche. Un connecteur les remonte par le callback `onFeedSnapshot` de `fetchCatalogue` (seul Midocean le fait). Un flux indisponible à cet import garde son dernier état connu. **Ces données portent des prix nets** : le modèle `SupplierFeedSnapshot` n'a aucun transformer, rien n'est envoyé au front ni indexé.
- Réindexation Meilisearch par l'événement `ProductChanged`, jamais d'appel direct.
- **Champs sans colonne** (`product_feed_extras`) : un connecteur qui renseigne `NormalizedProduct.feedExtras` (Midocean seulement pour l'instant) voit ces champs archivés dans une ligne par fiche, écrite par `ProductFeedExtrasService` **dans la transaction de la fiche**, seulement si l'empreinte `content_hash` a changé : un import identique ne réécrit rien (`updated_at` inchangé). Un connecteur qui ne renseigne pas `feedExtras` ne touche pas la table. Voir « Midocean › Champs archivés ».
- **Images** : au plus 5 par produit (galerie puis images de variantes). L'URL d'origine est gardée dans `product_images.source_url`. Les images sont **toujours copiées dans Cellar** : aucune URL fournisseur n'est servie (`secure_url` pointe vers la copie, `storage_object_id` renseigné). Chaque image passe par `StorageService.storeContent`, **sauf** si elle a déjà été copiée pour cette fiche (même `source_url`) : l'objet existant est réutilisé, sans re-téléchargement. Un téléchargement en échec (timeout, 5xx) laisse la galerie existante **intacte** (le prochain import réessaie) ; une réponse qui n'est pas une image est seulement écartée. Le type vient de l'en-tête `Content-Type` ; s'il n'est pas un type d'image accepté (Midocean sert certaines photos en `application/octet-stream`), il est reconnu aux premiers octets du fichier (`feedImageType`). Une galerie modifiée est remplacée dans la transaction : nouvelles lignes d'abord, puis `release` des anciens objets (un objet dédoublonné encore référencé n'est jamais libéré), et purge après commit. Après le commit, `GenerateImageVariantsJob` est mis en file pour chaque nouvelle image (miniatures `card` / `detail` / `zoom`, comme un upload, voir `docs/storage.md`) ; une galerie inchangée dont une variante manque est replanifiée au prochain import. Un échec de mise en file est seulement loggé. Le worker de la queue doit tourner pour que les miniatures soient produites.

### Validité des prix

La date de fin de validité des prix nets (`price_valid_until`) est une donnée jugée **très importante** : elle suit toute la chaîne.

- **Import** : `product_variants.price_valid_until` est **toujours écrasée** par celle du flux (`variantFeedFields` l'envoie même à `null`) : un SKU absent de `pricelist`, ou sans date, repasse à `null`. `ProductVariantService.sync` recalcule ensuite `products.price_valid_until` : la date **la plus proche** parmi les déclinaisons **actives** (`earliestDate`), `null` si aucune n'en a. Un formulaire fournisseur, qui n'envoie pas ce champ, ne le modifie pas. `products.marking_price_valid_until` reprend la validité de la grille de marquage (`pricelist_valid_until` chez Midocean), réécrite à chaque import.
- **Prix expiré à l'import** : importé quand même, compté au bilan (`expiredPrices`, affiché par la commande) et journalisé en `warn` (une ligne par fiche, avec ses SKU, sans prix). Le dry-run le compte aussi.
- **Affichage** : `priceValidUntil` est exposé par `ProductTransformer` (fiche vue par les agences, listes), `ProductEditTransformer` (fournisseur) et `AdminProductDetailTransformer` (back-office). Le composant `PriceValidityBadge` affiche « Prix valables jusqu'au … » (échéance incluse, jour de Paris) puis « Prix expirés », sur la fiche produit et dans la tarification du back-office (`products.priceValidity.*`, 9 langues). Rien dans Meilisearch ni dans le panier de devis ; la validité de la grille de marquage n'est pas exposée.
- **Devis** : `QuoteService` plafonne la validité d'un devis (`quotes.valid_until`, à la création et à la mise à jour d'un brouillon) à la plus proche des `price_valid_until` de ses produits catalogue (`capQuoteValidity`). Une échéance déjà passée ne plafonne rien ; sans validité saisie, le plafond devient la validité ; une validité saisie plus courte est gardée.

### Rapprochement des référentiels

Les libellés bruts des fournisseurs sont rapprochés des slugs, noms traduits et `synonyms` existants, par **mots entiers**, sans tenir compte de la casse, des accents ni des pluriels simples. **Rien n'est inventé** : ce qui n'est pas reconnu reste brut.

| Donnée             | Règle                                                                                                                                                                                                                                                                                                                   | Non reconnu                                                                                                                           |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Catégorie          | Score cumulé des libellés reconnus dans « catégorie fournisseur + nom produit » ; sous-catégorie prioritaire                                                                                                                                                                                                            | Catégorie `non-classe` (« Non classé »), listée au bilan                                                                              |
| Couleur            | Libellé le plus long : une nuance (`color-shade`, ex. « Bleu marine 02 ») entraîne sa famille (`color`)                                                                                                                                                                                                                 | Famille annoncée par le flux (`colorGroupLabel`), sinon variante sans valeur couleur                                                  |
| Matière            | Toutes les matières reconnues                                                                                                                                                                                                                                                                                           | Ignorée                                                                                                                               |
| Technique marquage | Libellé le plus long                                                                                                                                                                                                                                                                                                    | Technique ignorée, listée au bilan                                                                                                    |
| Certification      | Libellé le plus long (slug, synonymes, noms traduits du label)                                                                                                                                                                                                                                                          | Ignorée, listée au bilan (`unmatchedCertifications`)                                                                                  |
| Taille             | Égalité stricte avec une valeur de `size` (« S » ne reconnaît pas « XS » ; « XXL » = 2XL, « XXXL » = 3XL) ; taille multiple (« M/L », « S-M », « S, M ») = chaque valeur ; âge de 16 ans au plus, en plage ou avec unité (« 5-6 », « 4/6 », « 12 ans ») = « Tailles enfant » ; un nombre seul (« 12 ») n'est pas un âge | Ignorée (pointures « 38 », nombre seul, « MUJ »…), listée au bilan (`unmatchedSizes`), comme un libellé reconnu en partie (« XL/XX ») |

Pour améliorer le rapprochement, on enrichit les `synonyms` des référentiels (back-office) : le prochain import en profite.

La taille reconnue va aux facettes de la fiche (`product_attributes`, filtre « Tailles disponibles ») et à la déclinaison (`product_variant_attributes`, axe de déclinaison). Une déclinaison ne porte qu'une valeur par attribut (contrainte unique `variant_id, attribute_id`) : une taille double n'est posée qu'à la fiche. Le libellé brut n'est pas stocké en colonne ; chez Midocean, `size_textile` reste archivé dans `product_feed_extras`. L'attribut `size` vient du référentiel (lignes « Tailles disponibles » validées, voir `docs/catalogue-filters.md`) : s'il manque, aucune taille n'est rapprochée.

### Certifications

Les labels reconnus sont rattachés à la fiche dans `product_certifications`, avec leur origine dans la colonne `source` : `feed` pour l'import, `manual` (défaut) pour le formulaire fournisseur. `ProductCertificationService.syncFromFeed` aligne les lignes `feed` sur le flux à chaque import :

- un label annoncé et pas encore rattaché est ajouté en `feed` ;
- une ligne `feed` que le flux n'annonce plus est retirée ;
- une ligne `manual` n'est jamais retirée, et un label déjà saisi à la main reste `manual` même si le flux l'annonce.

Le formulaire fournisseur remplace la liste par sa saisie : un label ajouté y est `manual`, un label gardé conserve son origine. Un label `feed` retiré au formulaire revient au prochain import tant que le flux l'annonce. Les labels éco, importés ou saisis, comptent pour `is_eco`. Les certifications de la fiche sont indexées dans Meilisearch (`certificationIds`) par la réindexation habituelle.

### Documents PDF

Les PDF annoncés par un flux (`NormalizedProduct.documents` : certificats, tests, notices…) sont copiés dans Cellar et rattachés à la fiche dans `product_documents`, avec leur URL d'origine dans `source_url`. Un document sans `source_url` a été déposé à la main : l'import n'y touche jamais.

- **Copie** (`SupplierDocumentService.resolve`, hors transaction) : chaque URL est copiée **une seule fois**, toutes fiches confondues. Une URL déjà présente dans `product_documents` est réutilisée sans être retéléchargée. Sinon le PDF est téléchargé (timeout `http.documentTimeoutMs`, 2 min), son en-tête `%PDF-` vérifié, puis il est compressé par Ghostscript et stocké par `StorageService.storeContent`.
- **Plafond de 20 Mo** (`DOCUMENT_MAX_BYTES`) : un fichier annoncé plus lourd (`Content-Length`) n'est pas lu, et un fichier qui dépasse le plafond une fois lu est écarté.
- **Échecs** : un PDF injoignable, trop lourd ou qui n'est pas un PDF est écarté avec un warning, sans faire échouer la fiche. Le prochain import réessaie. Toute autre erreur (Cellar indisponible…) libère les copies déjà faites et fait échouer la fiche.
- **Rattachement** (`syncFromFeed`, dans la transaction de la fiche) :
  - une URL nouvelle est ajoutée, avec le type et le nom donnés par le connecteur (à défaut, le nom du fichier dans l'URL) ;
  - le type et le nom d'une URL déjà rattachée sont mis à jour ;
  - une ligne dont l'URL a disparu du flux est supprimée et son fichier libéré (`release`), puis purgé après le commit s'il n'est plus référencé nulle part ;
  - une URL encore annoncée mais en échec cette fois garde sa ligne.
- Unicité `(product_id, source_url)`. Un document de flux supprimé au formulaire fournisseur revient au prochain import tant que le flux l'annonce.
- Affichage : section « Fiche technique » de la fiche produit, avec un lien vers la copie Cellar, jamais vers l'URL du fournisseur.

### Zones de marquage

Chaque zone (`NormalizedMarkingPosition`) peut annoncer deux photos (zone dessinée, `imageWithAreaUrl`, ou non, `imageWithoutAreaUrl`) et un gabarit PDF (`templateUrl`).

- **Gabarit** : ajouté aux documents du flux avec le type `marking_template` (sans nom : celui du fichier dans l'URL) et traité comme eux (voir « Documents PDF » : copie unique, 20 Mo, retrait quand le flux ne l'annonce plus). La zone pointe ensuite ce document (`template_document_id`, retrouvé par `SupplierDocumentService.templateIds`). Une URL déjà annoncée sous un autre type (certificat…) n'est pas un gabarit : la zone reste sans gabarit.
- **Photo** : une seule par zone, la zone dessinée d'abord, sinon l'autre (`markingImageUrl`). `SupplierMarkingImageService.resolve` la copie **une fois** dans Cellar, toutes fiches confondues, retrouvée par `product_marking_positions.image_source_url` ; la copie est référencée par `image_storage_object_id` (`STORAGE_REFERENCES`). Une photo injoignable ou qui n'est pas une image (JPEG, PNG, WebP, GIF, d'après l'en-tête ou, à défaut, les premiers octets) est écartée avec un warning : la zone garde sa photo connue. Jamais d'URL fournisseur servie.
- **Réécriture des zones** : `ProductMarkingService` réécrit toutes les zones à chaque synchronisation. Une zone sans photo fournie (formulaire fournisseur, `--skip-images`, copie en échec) reprend celle de la zone de même nom ; une zone renommée ou retirée perd la sienne. Les anciennes photos sont libérées après l'écriture des nouvelles lignes, purgées après le commit si plus rien ne les référence (une photo partagée avec une autre fiche est gardée). Supprimer un produit libère aussi ses photos de zone.
- **Ordre dans la transaction** : documents d'abord, puis zones (qui pointent leurs gabarits).
- Affichage : section « Marquage » de la fiche produit, vignette de la photo et lien « Gabarit » vers la copie Cellar.

## PF Concept

Manuel « Data feeds » v3.6.5. Base `https://www.pfconcept.com/portal/datafeed/`.

| Flux                               | Accès  | Usage                                                                          |
| ---------------------------------- | ------ | ------------------------------------------------------------------------------ |
| `productfeed_fr_v3.json` (~200 Mo) | public | Un _model_ = un produit, un _item_ = une déclinaison                           |
| `pricefeed_<code>_v3.json`         | compte | `scales[].scale[]` : `priceBar` (quantité) / `nettPrice` ; `promotion` ignorée |
| `stockfeed_<code>_v3.json`         | compte | `stockDirect`                                                                  |
| `printdata_cfr1_fr_v3.json`        | public | `printfeedrefs[].ref` → `printFeedRows` : emplacement, technique, taille       |
| `printpricefeed_<code>_v3.json`    | compte | Prix d'appel par `printCode` : première taille de logo, une couleur            |

- Images : `https://images.pfconcept.com/ProductImages_All/JPG/1600x1600/<fichier>`. `imageMain` → principale, `imageMood*` / `imageModel` / `imageGroup` → ambiance, `imageLogo*` → marquée.
- `--limit` s'applique aux _models_ **avant** la jointure avec les autres flux.
- Pays d'origine `PRC` → `CN`. Le code douane est conservé tel quel (chiffres seulement, 10 au plus) : retirer les zéros de fin corromprait les codes significatifs (`8471300000` → `84713`).
- Prix de la fiche : la grille **entière** de l'article le moins cher (prix d'appel, puis prix au plus grand palier). Les grilles ne sont jamais mélangées palier par palier ; un article à grille différente garde ses propres paliers.

## Passot Innovation (PiDesign)

Doc « PiDesign.eu API » v1.0.3. Base `https://www.pidesign.eu/<langue>/rest/V1/`, en-tête `PI-API-KEY`.

| Route                 | Usage                                                                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `catalog/products`    | `configurable` = fiche parente, `simple` = déclinaison, reliées par `main_sku` (sinon préfixe avant `#`)                                 |
| `catalog/prices`      | `tier_prices[]` (`qty`, `value`) par SKU ; prix de la fiche = ceux du parent s'il en a, sinon la grille de la déclinaison la moins chère |
| `catalog/stock`       | `quantity` par SKU                                                                                                                       |
| `customization/zones` | Zone = position, méthode = technique (`order_fee` = frais fixes, `prices` = paliers) ; méthodes express `is_priority` ignorées           |

- Images : `https://media.pidesign.eu/media/catalog/product<file>`.
- Les SKU de couleur « Echantillon » (échantillons) ne sont pas importés comme déclinaisons.
- `catalogue_status` `DES` / `ANR` ou option `FDS` → fin de série ; option « Nouveautés » → nouveauté.
- `categories` (liste de rubriques) → catégorie fournisseur brute.

## Inspirion (LEO API)

Doc en ligne `https://leoapi.inspirion.eu/documentation`. Base `https://leoapi.inspirion.eu`, en-tête `X-Gateway-API-Key` (clé client ; une clé partenaire utilise un autre en-tête et n'a pas accès aux prix).

| Route                                | Usage                                                                                                         |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `api/v2/products?language=<langue>`  | Sans pagination. `sku` = fiche, `variants[].article_id` = déclinaison (`colour`, `ean`, `images_300`…)        |
| `api/v2/pricelist`                   | `pricelist[]` par `article_id` : `bulk_volume` (quantité) / `price` (prix du compte) ; `catalog_price` ignoré |
| `api/v1/stock`                       | `stock_france` par `article_id`                                                                               |
| `api/v1/products/categories`         | « rubrique parente > rubrique » traduites → catégorie fournisseur brute                                       |
| `api/v1/printdata?language=<langue>` | Position d'impression = position ; méthode = technique, décrite par son code d'impression par défaut          |
| `api/v2/print-prices`                | Par `printcode` : `setup` (frais fixes) et `pricelist[]` (`quantity` / `price`)                               |
| `api/v2/delivery-time`               | Délai d'expédition en jours ouvrés : le plus court avec marquage, sinon sans marquage                         |

- Galerie : images 300 px de la première déclinaison, puis images de détail de la fiche.
- Conditionnement : poids brut unitaire (`weight`), carton `pu` (quantité, dimensions, poids brut), converti selon l'unité annoncée.
- `commodity_code` (`7323 9400 000`) → code douane sans espaces, 10 chiffres au plus. Les balises HTML des descriptions sont retirées.
- Le mapping est écrit **d'après la documentation et ses exemples** : au 2026-11-20 la clé `INSPIRION_API_KEY` fournie est refusée par l'API (`401 Invalid API key`), il n'a donc pas pu être validé sur le flux réel.

## Makito

« Makito's Products API Docs » v1.06. Base `https://data.makito.es/api`. `POST /login` (`MAKITO_EMAIL` / `MAKITO_PASSWORD`) renvoie le jeton, envoyé ensuite en `Authorization: Bearer`. La doc annonce un champ `token` ; l'API réelle le renvoie dans `msg` (`{ "status": 1, "msg": "<id>|<jeton>" }`) : les deux sont acceptés.

Langues : `fr` → 4, `en` → 2, `de` → 6, `es` → 1. Seul `/products` est paginé (1 000 fiches par page) ; les autres routes renvoient le catalogue entier, **lentement** (jusqu'à 2 min par appel, ~15 min pour tout le catalogue) : elles sont appelées l'une après l'autre et mises en cache.

| Route                                       | Usage                                                                                                                       |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `products?page=&per_page=`                  | `ref` = fiche ; `intrastat`, `country_of_origin`, `brand`, poids (g), carton maître `ptc_*` (cm, kg)                        |
| `descriptionslang/<langue>`                 | `type` (« Foulard ») préfixe le nom de modèle (« Betty ») ; `comp` = matière ; `info` complète la description               |
| `descriptionextlang/<langue>`               | `desc` + `commercial_desc` → description                                                                                    |
| `keywords/<langue>`, `categories/<langue>`  | Mots-clés ; rubriques → catégorie brute (« Nouveautés » → nouveauté, « Destockage » / « Outlet » → fin de série)            |
| `variants`, `colors/<langue>`               | `matnr` = SKU de déclinaison ; libellé et code couleur ; taille dans `sizeLabel` (sauf `S/T`, sans taille) ; `img100`       |
| `stockVariants`                             | Une ligne par date : seul `stock_availability = immediately` compte ; `"24.000"` = 24 000 (points de milliers)              |
| `prices`                                    | `section_n` / `price_n` : seuils **bas** (`-500, 500, 2000` = dès 1, 500, 2 000 pièces)                                     |
| `imgResources`                              | Dossier `principal` → principale, `bodegones` → ambiance, `detalles` → vue ; `variantes`, `areas`, `cajas` ignorés          |
| `markings`, `markingsTranslations/<langue>` | `print_area_id` = position (libellé traduit, sinon « Zone <id> ») ; `width` / `height` en cm                                |
| `markingTechniques/<langue>`                | Libellé de la technique par `technique_ref` (balises HTML retirées)                                                         |
| `markingTechniquesPrices`                   | `cliche` = frais fixes ; `section_n` lues comme des bornes **hautes** (`250, 500, 2000` = dès 1, 251, 501) ; prix 1 couleur |
| `leadtimes`                                 | Délai de marquage zone export (`EXP`, jours) le plus court des techniques de la fiche                                       |

- L'API ne fournit pas de code EAN : `gtin` reste vide.
- Un login refusé arrête l'import avant tout autre appel. Un catalogue entier (`--full`) doit compter autant de fiches que le `total` annoncé par `page_info` : sinon (page vide, pagination absente) l'import échoue, pour ne pas désactiver les fiches « absentes ».
- Plusieurs images `main = 1` pour une fiche : la première seule est principale, les suivantes sont des vues.
- **Hypothèse à confirmer avec Makito** : la doc ne décrit pas le sens de `section_n` pour les prix de marquage. La lecture « bornes hautes » est déduite des données (grilles `250, 500, 2000…`, grille unique `100000`) ; si ce sont des seuils bas comme pour `prices`, les paliers de marquage sont décalés d'un cran.
- La doc ne précise pas si `prices` renvoie le tarif catalogue ou le prix net du compte : à confirmer avec Makito avant d'utiliser ces prix pour un chiffrage.

## Midocean

API « gateway ». Base `https://api.midocean.com/gateway`, en-tête `x-Gateway-APIKey` (`MIDOCEAN_API_KEY`). Les prix sont les **prix nets du compte**. Mapping validé sur le flux réel le 2026-12-11 (`--full --dry-run` : 2 764 fiches, 21 709 déclinaisons, 9 304 positions de marquage, aucune fiche en échec ; 24 fiches sans prix, 6 sans stock, 24 sans marquage).

| Route                            | Usage                                                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `products/2.0?language=<langue>` | Sans pagination (~36 Mo). `master_code` = fiche, `variants[].sku` = déclinaison ; `digital_assets` = images et documents       |
| `pricelist/2.0`                  | Par `sku` : `price` (palier unique dès 1 pièce) ou `scale[]` (`minimum_quantity` / `price`) quand le SKU a des prix dégressifs |
| `stock/2.0`                      | Par `sku` : `qty`, puis deux arrivées annoncées `first_arrival_*` et `next_arrival_*` (date, quantité)                         |
| `printdata/1.0`                  | Par `master_code` : `printing_positions[]`, code de manutention, gabarit ; libellés des techniques dans toutes les langues     |
| `printpricelist/2.0`             | Par technique : `setup` et `var_costs[]` (tranches de surface, `scales[]`) ; prix de manutention par code (`A` … `E`, `Z`)     |

Validité des prix : `valid_until` par `sku` dans `pricelist`, période `pricelist_valid_from` / `pricelist_valid_until` dans `printpricelist`.

`products` et `stock` répondent par une **redirection 303 vers un fichier pré-signé**, que le client HTTP suit ; l'URL signée n'est jamais journalisée (seule l'URL de l'API l'est). Formats : prix à virgule décimale (« 0,45 »), quantités de `printpricelist` à points de milliers (« 1.000 » = 1 000).

Fiche et déclinaisons :

- Nom : `short_description` (« Mug 250 ml ») suivi de `product_name` (nom de modèle), le `master_code` à défaut. Description : `commercial_description`, sinon `long_description`, balises HTML retirées. Le flux n'a pas de mots-clés : `keywords` reste vide.
- Catégorie brute : « `category_level1` > `category_level2` > `category_level3` » de la première déclinaison.
- Statut d'après `plc_status_description` des déclinaisons : toutes `NEW` → nouveauté, toutes `OUTLET` → fin de série, sinon (y compris un mélange) standard. `releasedAt` : la plus ancienne `release_date`.
- Unités converties d'après l'unité annoncée : dimensions cm → mm (`dimensions` conservé brut dans `dimensionsRaw`), poids kg → g, `liquid_volume` ml → `capacityMl`, carton maître m → mm et volume en m³. `packaging_after_printing` → type d'emballage. `gender` est nettoyé de sa tabulation de tête.
- Déclinaison : `color_description` → `colorLabel`, `color_group` → `colorGroupLabel`, `color_code`, `pms_color` → `pantone` (la valeur `SKIP` des multicolores est écartée), `size_textile` → `sizeLabel`, `gtin`.
- Couleur : les libellés Midocean sont souvent des noms de teinte (« Royal », « Abyss ») absents du référentiel ; l'importeur se replie alors sur la famille `color_group` (« Bleu »).
- Stock : `qty`. Prochain réassort : la première des deux arrivées (`first_arrival_*`, puis `next_arrival_*`) datée du jour ou après. `first_arrival_*` est l'arrivée la plus proche et reste souvent dans le flux après sa date : la lire seule annoncerait des réassorts passés.
- Prix de la fiche : la grille entière de la déclinaison la moins chère (comme PF Concept).
- Validité : `valid_until` de chaque SKU → `priceValidUntil` (`9999-12-31`, absente ou illisible → `null`) ; `pricelist_valid_until` → `markingPriceValidUntil` de toutes les fiches (voir « Validité des prix »).
- État des flux (`midocean_feed_snapshot.ts`) : `products` (nombre de fiches du flux complet), `pricelist` (date, devise, nombre de SKU, et en `valid_until` la plus proche des validités par SKU), `stock` (`modified_at`), `printdata` (nombre de fiches ; `payload` = `printing_technique_descriptions`, libellés multilingues bruts), `printpricelist` (période, devise, nombre de techniques ; `payload` = `print_manipulations` avec leur description et `print_techniques` complètes : `pricing_type`, `next_colour_cost_indicator`, `setup_repeat`, `var_costs`, `next_price`).
- Images : celles de la déclinaison (`url_highress`, sinon `url`), dans un ordre stable : face, ambiance (`lifestyle`), exemple marqué (`marked`), dos, côté, dessus, ouvert, détail, vues numérotées, emballage. Galerie de la fiche : les images de la première déclinaison illustrée (5 au plus sont copiées, voir « Persistance »).
- Documents (`digital_assets` de type `document`, de la fiche et de ses déclinaisons, dédoublonnés par URL) → `documents`, typés par `subtype` : certificats et tests → `certificate`, tests batterie et UN 38.3 → `safety`, guide des tailles → `spec_sheet`, notice et sous-type inconnu → `other`.
- `certificationLabels` : seulement ce qu'un document atteste sans ambiguïté : `fsc_certificate` → FSC, `gots_certificate` → GOTS, `ocs_certificate` → OCS, `grs_certificate` → GRS, `oeko-tex_certificate` → OEKO-TEX, `test_reach` → REACH, `test_rohs` → RoHS, `test_toys` → EN71. Une déclaration de conformité ou un test alimentaire ne donne aucune certification.

Marquage :

- Une position par `printing_positions[]` : nom `position_id` (« FRONT », « SIDE 1 », en anglais quelle que soit la langue), dimensions maximales en mm, photos de zone (`imageWithAreaUrl` / `imageWithoutAreaUrl` : celles de la première couleur qui en fournit), gabarit `print_template` de la fiche.
- Techniques : libellé de `printing_technique_descriptions` dans la langue du flux, en anglais à défaut, identifiant brut sinon ; `default` → `isDefault` ; `max_colours` (« 0 » = quadrichromie → `null`).
- Prix d'appel : `setup` = frais fixes ; paliers = grille **une couleur, une position** de la technique, **majorée à chaque palier du prix de manutention** de la fiche (`print_manipulation`). Pour les techniques tarifées à la surface (`AreaRange`, `ColourAreaRange`, `Area`), la tranche retenue est celle qui contient la **surface maximale de la position**, en **cm²** (largeur × hauteur ; rectangle englobant pour une ellipse ou un polygone). L'unité des bornes `area_from` / `area_to` n'est pas documentée : le cm² est déduit des données (une broderie 100 × 100 mm = 100 cm² tombe dans les tranches 0-20 … 800+ ; en mm² toutes les positions dépasseraient la dernière tranche).

Champs archivés (`product_feed_extras`) :

Midocean est le fournisseur de référence du modèle de données : tout ce que ses flux décrivent doit rester disponible, même sans colonne. Le connecteur archive donc, pour chaque fiche, les champs bruts qui n'ont pas de colonne, dans la table `product_feed_extras` (une ligne par fiche, `product_id` unique, suppression en cascade avec la fiche) :

| Colonne        | Contenu                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `product`      | Fiche : `master_id`, `type_of_products`, `commodity_code` brut (« 6109 1000 »), `number_of_print_positions`, `product_name`, `short_description`, `long_description`, `category_code`, `product_class`, `volume` / `volume_unit`, `material` brut, `printable`, `themes`, `top_seller`, `timestamp`, `sleeve`, `neck`, `details_textile`. Sous-clé `printdata` : `master_id`, `item_color_numbers`, `print_manipulation`, `print_template` |
| `variants`     | Par SKU : `variant_id`, `release_date`, `discontinued_date`, `plc_status`, `plc_status_description`, `product_proposition_category`, `category_level1` … `category_level3`, `color_group`, `size_textile`, `pms_color` quand il vaut `SKIP`, `digital_assets` (toutes les images : `subtype`, `url`, `url_highress`). Sous-clé `stock` : les deux arrivées brutes `first_arrival_*` et `next_arrival_*`                                    |
| `positions`    | Par `position_id` : `rotation`, `print_position_type`, `category`, `distance_of_mirror_position`, `points`, `images` (photos de toutes les couleurs), `printing_techniques` réduites à leur code brut (`id`)                                                                                                                                                                                                                               |
| `content_hash` | sha256 de la sérialisation canonique (clés triées) des trois colonnes                                                                                                                                                                                                                                                                                                                                                                      |

- **Calcul par soustraction** (`midocean_feed_extras.ts`) : le helper générique `feedExtras(node, persistedKeys)` (`shared/helpers/feed_extras.ts`) garde toutes les clés d'un nœud **absentes** de `MIDOCEAN_PERSISTED_KEYS` (fiche, déclinaison, ligne de stock, marquage, position, technique), et retire les valeurs vides (`null`, chaîne blanche, liste ou objet vides, en profondeur). Un champ que Midocean ajoutera plus tard entre donc seul dans les extras ; un champ promu en colonne (lots 3, 4 et 6) en sort dès qu'il est ajouté à la liste.
- `MIDOCEAN_PERSISTED_KEYS` ne liste que les clés persistées **sans perte**. Une clé lue mais transformée avec perte reste archivée brute : nom concaténé (`product_name`, `short_description`), code douanier réduit aux chiffres, matière rapprochée des facettes, catégorie agrégée sur trois niveaux, statut et date de sortie agrégés sur les déclinaisons, libellé de technique traduit, une seule des deux arrivées de stock, photos de zone d'une seule couleur.
- `MIDOCEAN_PARTIAL_KEYS` : clés persistées **en partie**, archivées par une règle dédiée : `pms_color` (seulement `SKIP`, écarté du Pantone), `digital_assets` d'une déclinaison (images seules) et `printing_techniques` d'une position (ce que la technique n'a pas en colonne).
- **Exclus** : les flux de prix (`pricelist`, `printpricelist`) n'y entrent jamais (prix nets confidentiels du compte) ; les documents PDF (`digital_assets` de type `document`) sont copiés dans Cellar (voir « Documents PDF »). `valid_until` et les données globales des flux relèvent d'un autre lot.
- **Écriture** : dans la transaction de la fiche, seulement si `content_hash` diffère de l'empreinte stockée. Sur un catalogue qui change peu, l'import ne réécrit presque aucune ligne (pas de bloat jsonb ni de WAL inutile).
- **Pas exposés** : aucune relation sur `Product`, aucun transformer, rien dans le document Meilisearch. La table sert d'archive et de réserve pour promouvoir un champ en colonne sans rappeler l'API.
- **Pourquoi une table dédiée** : une colonne `jsonb` sur `products` serait relue et réécrite avec chaque fiche (requêtes de catalogue, hooks, index) ; une table 1:1 isole ce volume, ne se lit qu'à la demande, et l'empreinte évite les réécritures inutiles. Indexer par SKU et par `position_id` plutôt que recopier les listes du flux garde le lien direct avec `product_variants` et `product_marking_positions`.
- **Champs non confirmés sur le flux réel** : `distance_of_mirror_position` et `details_textile` sont décrits par la documentation Midocean mais n'ont pas été relevés dans le flux du 2026-12-11 ; ils sont archivés s'ils apparaissent (règle par soustraction).
- Un import limité (`--limit`) dont un flux annexe manque écrit des extras amputés de ce flux (positions vides sans `printdata`), comme pour le marquage ; un import intégral est alors annulé.

Limites :

- Une technique a **une seule grille par fiche** en base (celle de la première position qui la propose) : si deux positions d'une fiche tombent dans des tranches de surface différentes, la seconde garde la grille de la première.
- La grille complète de marquage n'est pas **exploitée** : couleur supplémentaire (`next_price`), réassort (`setup_repeat`), prix par nombre de positions. Seul le prix d'appel alimente les fiches ; la grille entière est conservée brute dans `supplier_feed_snapshots` (`printpricelist/2.0`).
- Sans colonne, donc seulement archivés dans `product_feed_extras` (voir ci-dessus) : `themes`, `product_class`, `category_code`, `volume` (encombrement en dm³), `top_seller`, `printable`, `discontinued_date`, coupe textile (`sleeve`, `neck`, `details_textile`), seconde arrivée de stock, géométrie des zones (`points`, `rotation`, `print_position_type`), photos de zone par couleur.
- Les libellés de techniques absents du référentiel (« Embossage », « Étiquette numérique », « Insertion numérique », « Boutons ») sont ignorés et listés au bilan : enrichir les `synonyms` des techniques pour les rattacher.
- `certificationLabels` est rattaché à la fiche (voir « Certifications ») ; « PETA » n'a pas de label au référentiel et reste au bilan. `documents` est copié dans Cellar et rattaché (voir « Documents PDF ») ; photos de zone et gabarit sont copiés dans Cellar et affichés (voir « Zones de marquage »). La taille `size_textile` est rapprochée de l'attribut `size` (voir « Rapprochement des référentiels ») et reste archivée brute.
- **À confirmer sur le flux réel** (`node ace supplier:feed-keys midocean`) : que `valid_until` varie bien d'un SKU à l'autre (la fixture le suppose ; sinon `products.price_valid_until` vaudra la même date partout) et que `9999-12-31` y signifie « sans échéance » comme dans `printpricelist` ; la forme de `themes`, `top_seller`, `printable` et `type_of_products` ; les écarts de `category_level*` entre déclinaisons ; d'éventuelles clés que nos types ignorent.

## Écrire un connecteur

Un connecteur ne fait que **lire** les flux (authentification, pagination, flux annexes facultatifs). La logique de données vit à côté, en **fonctions pures exportées et testées une à une**, sans boucle imbriquée :

- `<fournisseur>_feed_index.ts` : une fonction par flux annexe (`indexMakitoStock`, `indexInspirionPrices`, `indexMidoceanStock`…), assemblées par `build<Fournisseur>Index` ;
- `<fournisseur>_feed_mapper.ts` : une fonction par morceau de fiche (déclinaison, conditionnement, marquage…), assemblées par `normalize<Fournisseur>Product`.
- `<fournisseur>_feed_extras.ts` (facultatif, Midocean) : les champs sans colonne, calculés par soustraction (`feedExtras` et une liste de clés persistées par niveau de nœud), à renseigner dans `NormalizedProduct.feedExtras`. Jamais de prix.

Ce qui sert à plusieurs fournisseurs va dans `shared/helpers/supplier_feed.ts` (parsing, conversions d'unités, `isoDate`, `sortedPriceTiers`, `indexBy`, `groupBy`, `lowestByKey`, `sumByKey`, valeurs vides `blank*Extras`) ou `feed_tree.ts` (parcours des nœuds) ; ce qui encode le format d'un seul fournisseur reste dans ses modules.

## Tests

Sans réseau, sur des fixtures **anonymisées à prix fictifs** (`tests/fixtures/supplier_feed/`) qui reproduisent la structure réelle des flux. Le faux client HTTP et le connecteur en mémoire sont dans `tests/utils/supplier_feed.ts`.

- `tests/unit/supplier_feed_connectors.spec.ts` : utilitaires, rapprochement, paliers numérotés et points de milliers, normalisation PF Concept, Passot, Inspirion, Makito (login, pagination, catalogue incomplet, flux annexes manquants signalés) et Midocean (clé en en-tête, langue, flux annexes manquants), connecteur non configuré.
- `tests/unit/supplier_feed_helpers.spec.ts` : utilitaires communs (`stripHtml`, conversions d'unités, `sortedPriceTiers`, `indexBy`, `groupBy`, agrégats par clé, `openEndedDate`, `earliestDate`, `expiredPriceSkus`).
- `tests/unit/price_validity.spec.ts` : `priceValidityStatus`, `capQuoteValidity` ; `tests/unit/feed_keys.spec.ts` : inventaire des clés (`feed_keys.ts`) et schémas Midocean ; `tests/unit/supplier_feed_midocean_snapshot.spec.ts` : état de chaque flux Midocean.
- `tests/unit/supplier_feed_inspirion.spec.ts`, `tests/unit/supplier_feed_makito.spec.ts`, `tests/unit/supplier_feed_midocean.spec.ts` : chaque fonction d'index et de traduction, une à une (cas nominal et valeurs de repli).
- `tests/unit/feed_extras.spec.ts` : soustraction, valeurs vides, empreinte (indépendante de l'ordre des clés) ; `tests/unit/idempotency.spec.ts` : `canonicalJson`.
- `tests/unit/size_matcher.spec.ts` : clé de taille, âge d'enfant, rapprochement (égalité stricte, taille double ou au tiret, âge, nombre seul, pointure), parties non reconnues ; `tests/unit/supplier_feed_attributes.spec.ts` : couleur et taille d'une déclinaison (taille double réservée à la fiche), libellés de taille et de technique non reconnus au bilan.
- `tests/functional/supplier_reference_service.spec.ts` : tailles chargées par `load` (slug, synonyme, traduction, autre attribut écarté, sans attribut `size`), dry-run sans catégorie de repli ; `tests/functional/supplier_import_command.spec.ts` : avertissement « Tailles non reconnues » de `supplier:import`.
- `tests/unit/supplier_feed_midocean_extras.spec.ts` : contenu attendu des extras sur la fixture, **exhaustivité** (chaque clé brute non vide est persistée ou archivée, jamais les deux), aucun prix.
- `tests/functional/product_feed_extras_service.spec.ts` : création, aucune réécriture à empreinte égale (`updated_at` inchangé), réécriture sur changement, cascade, rollback avec la transaction de la fiche.
- `tests/unit/supplier_http_client.spec.ts` : client réel (`fetch` simulé, dossier temporaire). Requêtes : en-têtes, nouvel essai sur 5xx et panne réseau, arrêt immédiat sur 4xx, réponse illisible, secrets masqués dans les messages, `postJson`, `getBuffer`. Cache disque : réutilisation, `--refresh`, péremption, rattachement au compte, téléchargement coupé puis retenté, réponse illisible.
- `tests/functional/supplier_feed_snapshot_service.spec.ts` : écriture et remplacement de l'état des flux ; `tests/functional/supplier_feed_keys_command.spec.ts` : commande `supplier:feed-keys` (clés, valeurs contrôlées, aucune valeur de prix, cache vide, refus).
- `tests/browser/products/catalogue_size_filter.spec.ts` : T-shirts importés, filtre « Tailles disponibles » sur « M » (taille simple et taille double retenues, autre taille écartée), retrouvé au rechargement.
- `tests/unit/certification_helpers.spec.ts` : alignement des labels sur le flux (ajout, retrait des seules lignes `feed`, saisie manuelle gardée), et `tests/unit/supplier_feed_attributes.spec.ts` : labels reconnus d'une fiche, libellés inconnus au bilan ; `tests/functional/product_certification_service.spec.ts` : `syncFromFeed` et `hasEcoCertification` contre la base ; `tests/functional/supplier_reference_service.spec.ts` : labels rapprochés par slug, synonyme et nom traduit ; `tests/functional/product_compliance.spec.ts` : origine des labels au formulaire.
- `tests/browser/products/imported_certifications.spec.ts` : label importé affiché dans « Conformité » (avec « Éco-responsable »), retrouvé au rechargement.
- `tests/browser/catalogue/price_validity.spec.ts` : mention « Prix valables jusqu'au » / « Prix expirés » sur la fiche (agence) et au back-office.
- `tests/functional/supplier_feed_import.spec.ts` : validité des prix Midocean (date écrite, recalculée, remise à `null`, prix expiré compté, état des flux enregistré), création, idempotence, couleurs (nuance + famille, repli sur la famille annoncée par le flux), tailles (déclinaison, facettes, taille double ou au tiret, âge, nombre seul, pointure et taille tronquée au bilan, réimport), certifications (rattachées en `feed`, label inconnu au bilan, réimport sans toucher aux saisies, dry-run), techniques, catégorie de repli, dry-run sans écriture, échec isolé, activation et désactivation (flux complet, import intégral, flux tronqué), import intégral annulé si un flux annexe manque, slug unique, label éco conservé, images copiées (réutilisation, échec de téléchargement, miniatures générées et replanifiées), registre, extras Midocean (écrits, aucune réécriture au second import identique, réécriture sur changement, aucun prix, rien dans le document Meilisearch).
