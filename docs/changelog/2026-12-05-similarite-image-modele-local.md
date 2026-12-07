# Similarité d'image : modèle exécuté dans l'application

**Date** : 5 décembre 2026

## Pourquoi

La recherche par photo doit fonctionner avec un texte dans n'importe quelle langue, sans qu'aucune photo ne parte chez un prestataire. Le pilote Mistral n'a jamais pu être exécuté contre une API réelle (ADR 0007).

## Ce qui change

- **Nouveau pilote** `LocalImageEmbeddingProvider` (`app/services/image_embedding/`) : un modèle ouvert image + texte multilingue (SigLIP 2 base, Apache 2.0, 768 dimensions) exécuté dans le processus Node par `@huggingface/transformers` (ONNX, CPU). Le chargement est isolé derrière `LocalImageEmbeddingRuntime` (classe abstraite, liée à `SiglipImageEmbeddingRuntime` dans `providers/ai_provider.ts`) et n'a lieu qu'à la première demande.
- **Configuration** : `IMAGE_EMBEDDING_PROVIDER` (`local` par défaut, ou `mistral`), `LOCAL_IMAGE_EMBED_MODEL`, `IMAGE_EMBEDDING_CACHE_DIR` (`tmp/models`). Avec `local`, `IMAGE_EMBEDDING_ENABLED=true` suffit : ni clé ni modèle à renseigner.
- **Garde-fous** : révision du modèle épinglée (`LOCAL_IMAGE_EMBED_REVISION`), et une image de plus de 50 mégapixels est refusée avant d'être décodée.
- **Texte de la requête** mis en minuscules avant le modèle (`localImageQueryText`, `shared/helpers/image_embedding.ts`).
- **Inchangé** : job `EmbedProductImagesJob`, table `product_image_embeddings`, embedder `image` `userProvided`, sessions d'une heure. La similarité reste **éteinte par défaut**.

## Mise en service

1. `IMAGE_EMBEDDING_ENABLED=true` sur le web **et** le worker ; prévoir environ 1,4 Go de mémoire de plus par processus et un dossier de cache persistant (660 Mo de poids téléchargés depuis `huggingface.co` au premier usage).
2. `node ace search:reindex` **d'abord**, puis `node ace search:embed-images`. L'ordre inverse échoue : Meilisearch refuse l'embedder d'image sur un index dont les documents n'ont pas encore de vecteur. La reconstruction ne réapplique plus les réglages à l'index actif (`MeilisearchEngine#replaceAll`), sans quoi elle échouait elle aussi.

## Mesures et limites

Sur 4 cœurs : environ 155 ms par image et 20 ms par texte. Non mesuré : la qualité du classement sur de vraies photos de produits (les fiches de démo n'en ont pas) et la distribution des scores, donc pas de seuil. La description de la photo en mots-clés (`AI_VISION_ENABLED`) passe toujours par Claude ou Mistral. Détail : `docs/search.md`, « Modèle local ».

## Tests

`tests/unit/image_embedding_providers.spec.ts` (pilote local avec un faux moteur), `image_embedding_helper.spec.ts`, `embeddings_activation.spec.ts`, `meilisearch_engine.spec.ts` ; `tests/unit/siglip_image_embedding_runtime.spec.ts` exécute le vrai modèle, seulement avec `IMAGE_EMBEDDING_MODEL_TEST=1` (téléchargement des poids).

Parcours de bout en bout sans faux sur le chemin de recherche : `tests/browser/search/image_search_local_model.spec.ts` (vrai modèle, vrai Meilisearch, photo seule puis photo + un mot en allemand et en français). Ignoré par défaut ; il lui faut `MEILISEARCH_HOST`, `IMAGE_EMBEDDING_ENABLED=true` et `IMAGE_EMBEDDING_MODEL_TEST=1`. La CI le joue dans le job `test-search` (modèle mis en cache entre deux passages). Une recherche par photo (seule ou avec du texte) ne renvoie que les fiches qui ont une image vectorisée : le document porte `hasImageVector`, filtrable, et le moteur filtre dessus dès qu'un vecteur de requête est fourni. Les fiches sans image restent trouvables par le texte seul. Le champ arrive avec `search:reindex`.
