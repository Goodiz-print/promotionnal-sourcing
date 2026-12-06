# ADR 0007 : similarité visuelle par des vecteurs d'image calculés par l'application

- **Statut** : proposé
- **Date** : 2026-12-04
- **Issues liées** : #112 (recherche Meilisearch), lot 3 de la barre de recherche (recherche par image)
- **Amende** : ADR 0002, décision 3 (pour l'image seulement)

## Contexte

Jusqu'au lot 3, la recherche par image décrivait la photo en mots-clés (modèle vision, ADR 0006) puis lançait une recherche par texte. Deux produits qui se ressemblent sans se décrire de la même façon ne se retrouvaient pas. On veut une vraie **similarité visuelle** : comparer la photo de l'acheteur aux photos du catalogue.

Contraintes :

- **aucune photo chez un prestataire autre que ceux déjà utilisés** (décision produit) ;
- l'ADR 0002 (décision 3) fait calculer les vecteurs **par Meilisearch** et avait écarté les vecteurs calculés par l'application (`userProvided`) : trop de code à maintenir pour le texte (service d'embeddings, job, copie des vecteurs, backfill, cache) ;
- les embedders **multimodaux natifs de Meilisearch** (fragments d'image dans l'embedder `rest`) sont encore **expérimentaux** : activation par drapeau d'instance, format susceptible de changer d'une version à l'autre ;
- une image et un texte doivent pouvoir être combinés (la photo, affinée par du texte).

## Décision

**Un second embedder Meilisearch, `image`, en source `userProvided` : les vecteurs d'image sont calculés par l'application.** L'embedder de texte (`default`) reste calculé par Meilisearch, inchangé : l'ADR 0002 n'est amendé que pour l'image.

1. **Abstraction** `ImageEmbeddingProvider` (`embedImage`, `embedText`, `model`, `dimensions`), liée dans `providers/ai_provider.ts` : `MistralImageEmbeddingProvider` quand `IMAGE_EMBEDDING_ENABLED=true`, sinon `NullImageEmbeddingProvider`. **Éteinte par défaut.**
2. **Catalogue** : table `product_image_embeddings` (image, modèle, empreinte du fichier, vecteur). `EmbedProductImagesJob`, déclenché par `ProductChanged`, vectorise les images de rôle `primary` et `view` — la photo du produit seul, pas les mises en scène (`lifestyle`) ni les marquages (`marked`). Un vecteur n'est recalculé que si l'empreinte du fichier (`storage_objects.checksum`) ou le modèle change. `node ace search:embed-images` rattrape l'existant.
3. **Index** : chaque document porte `_vectors.image` — un vecteur **par image** (plusieurs par document ; Meilisearch garde le plus proche), ou `null` sans image. PostgreSQL reste la source de vérité : une réindexation complète relit les vecteurs en base, sans rappeler le fournisseur.
4. **Requête** : la photo de l'acheteur est normalisée, vectorisée, et **jamais conservée**. Son vecteur est gardé une heure dans `image_search_sessions` (jeton `image=<uuid>` dans l'URL, lié à l'utilisateur) pour que la frappe et les filtres affinent sans renvoyer la photo. La recherche est purement vectorielle (`hybrid: { embedder: 'image', semanticRatio: 1 }`, `vector` fourni).
5. **Image + texte** : vecteur de requête = combinaison pondérée normalisée du vecteur de la photo et du vecteur du texte (`embedText`, même espace) — `combineVectors`, poids du texte `SEARCH_IMAGE_TEXT_WEIGHT` (0,35 par défaut). Les filtres s'appliquent normalement.
6. **Repli** : similarité éteinte ou en échec, la description en mots-clés sert de terme de recherche (comportement d'avant le lot 3). La recherche par image ne dépend jamais d'un seul des deux modèles.

### Modèle visé et état de la vérification

Modèle visé : **Mistral Multimodal Embed** (1024 dimensions, image et texte dans le même espace), Mistral étant déjà un prestataire de la plateforme.

⚠️ **Non vérifié à la date de cet ADR** : la documentation officielle de Mistral n'a pas pu être consultée depuis l'environnement de développement (hôte hors de la liste autorisée). Les sources indirectes indiquent un modèle publié le 2026-12-01 en **poids ouverts** (Apache 2.0, « on-premise ou VPC »), sans identifiant de modèle API ni tarif publiés ; l'endpoint `/v1/embeddings` ne documenterait que `mistral-embed`. En conséquence :

- le pilote Mistral existe mais **n'a jamais été exécuté contre l'API réelle** ; le format de l'entrée image (`{ type: 'image_url', image_url: 'data:…' }`, celui des images de l'API de conversation) est une hypothèse ;
- aucun modèle par défaut : `MISTRAL_IMAGE_EMBED_MODEL` est obligatoire, et l'activation sans lui échoue au démarrage ;
- `MISTRAL_IMAGE_EMBED_URL` permet de viser un déploiement privé des poids ouverts derrière une API de même format — les photos restent alors dans l'infrastructure de la plateforme ;
- **le lot est livré similarité éteinte** : la production garde le comportement par mots-clés tant que l'exposition du modèle n'est pas confirmée.

Choisir un autre fournisseur d'embeddings d'image n'est pas décidé ici : cela enverrait des photos à un nouveau prestataire, ce que la décision produit exclut.

### Scores

Les scores bruts d'un embedder d'image ont leur propre distribution, différente de celle du texte. Tant qu'elle n'est pas mesurée : pas de recalage (`IMAGE_EMBEDDING_SCORE_MEAN` / `_SIGMA` absents) et pas de seuil (`SEARCH_IMAGE_SCORE_THRESHOLD` = 0), donc tous les produits qui ont une image vectorisée sont classés par proximité. `node ace search:evaluate` affiche les scores des requêtes image de référence (une fiche cherchée par sa propre image, un texte projeté dans l'espace des images) : c'est la mesure à faire avant de poser un seuil.

## Conséquences

- Du code que l'ADR 0002 avait voulu éviter revient, **borné à l'image** : un fournisseur, un job, une table, une commande de rattrapage. Pas de cache des vecteurs de requête : la session en tient lieu.
- Un terme qui affine une photo coûte un appel `embedText` (après la pause de frappe de 300 ms), puis il est servi par un cache en mémoire ; l'appel a un délai court, au-delà la photo seule est cherchée.
- Couper la similarité retire l'embedder `image` de l'index à la prochaine application des réglages ; une session dont le vecteur vient d'un autre modèle est ignorée.
- Activer ou couper la similarité, ou changer de modèle : `search:embed-images` puis `search:reindex` (les réglages de l'index déclarent l'embedder `image`).
- Données personnelles : la photo est transmise au prestataire d'IA et n'est pas conservée ; son vecteur (non réversible en image) est gardé une heure, purgé chaque nuit. La mention de confidentialité de l'écran le dit.

## Alternatives écartées

| Alternative                                                              | Raison                                                                                                                                                       |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Embedder multimodal natif de Meilisearch (`rest` avec fragments d'image) | Fonction expérimentale : drapeau d'instance, format instable. À reconsidérer quand elle sera stabilisée — elle supprimerait le job, la table et la commande. |
| Garder la seule description en mots-clés                                 | Ne trouve pas un produit qui ressemble sans se décrire pareil ; c'est le repli, pas la cible.                                                                |
| Un autre fournisseur d'embeddings d'image (CLIP hébergé, etc.)           | Enverrait les photos à un prestataire non encore utilisé : exclu par la décision produit.                                                                    |
| Vecteurs d'image dans pgvector, recherche en SQL                         | Deux moteurs de recherche à maintenir, et les filtres du catalogue à réécrire en SQL ; l'ADR 0002 a retiré la recherche PostgreSQL.                          |
| Conserver la photo le temps de la session                                | Inutile : le vecteur suffit à affiner, et ne pas la garder réduit le risque.                                                                                 |

## Addendum du 5 décembre 2026 — modèle exécuté dans l'application

**Décision** : le fournisseur par défaut des vecteurs d'image devient un modèle ouvert exécuté dans le processus de l'application (`IMAGE_EMBEDDING_PROVIDER=local`, pilote `LocalImageEmbeddingProvider`), SigLIP 2 base (`onnx-community/siglip2-base-patch16-224-ONNX`, Apache 2.0, multilingue, 768 dimensions) via `@huggingface/transformers` (ONNX, CPU). Le pilote Mistral reste disponible (`IMAGE_EMBEDDING_PROVIDER=mistral`).

**Raisons** :

- la décision produit « aucune photo chez un prestataire tiers » est tenue sans dépendre de l'exposition d'un modèle par une API : la photo du visiteur et celles du catalogue sont vectorisées chez nous ;
- le modèle est multilingue et place texte et image dans le même espace : une photo affinée par des mots dans n'importe quelle langue du site ne demande aucune traduction ;
- aucun coût à l'appel ; le coût est la mémoire (environ 1,4 Go par processus qui charge le modèle, web et worker) et 430 Mo de dépendance dans l'image Docker.

**Ce qui ne change pas** : l'embedder `image` reste `userProvided` dans Meilisearch, avec le même job, la même table et les mêmes sessions ; la similarité reste **éteinte par défaut**. Changer de pilote change le modèle, donc les dimensions : `search:embed-images` puis `search:reindex`.

**Non mesuré à cette date** : qualité du classement sur de vraies photos de produits (les fiches de démo n'en ont pas) et distribution des scores ; pas de seuil tant que ce n'est pas fait. Détail des mesures et des limites : `docs/search.md`, « Modèle local ».

**Alternative écartée** : faire exécuter le modèle d'image par Meilisearch (embedder multimodal) — toujours expérimental, voir le tableau ci-dessus.
