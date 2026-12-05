# Recherche par image : similarité visuelle dans la barre de recherche (lot 3)

> Date : 2026-12-04

La recherche par image passe dans la barre de recherche globale et gagne une vraie similarité visuelle (ADR 0007). Détail : `docs/search.md`, § « Recherche par image (lot 3) ».

- **Barre de recherche** : bouton appareil photo (glisser-déposer, choix de fichier, appareil photo sur mobile). La photo envoyée reste en pastille, avec une miniature qui ne quitte pas le navigateur ; le texte saisi et les filtres l'affinent. Un visiteur anonyme voit le bouton et une invitation à se connecter. Le bouton de la colonne de filtres du catalogue et le terme porté par un message flash disparaissent.
- **Route** : `POST /:locale/products/image-search` (inchangée : connecté, e-mail vérifié, même quota) redirige vers `products.index?image=<uuid>` avec les filtres déduits de la photo (catégorie, couleur, matière).
- **Sessions** : table `image_search_sessions` — le vecteur de la photo et les filtres déduits, une heure, pour l'utilisateur qui l'a envoyée. La photo n'est jamais conservée. Purge chaque nuit (`PurgeImageSearchSessionsJob`).
- **Similarité** : abstraction `ImageEmbeddingProvider` (Mistral / inerte), table `product_image_embeddings`, job `EmbedProductImagesJob` sur `ProductChanged` (images de rôle `primary` et `view`, recalcul seulement si le fichier ou le modèle change), commande `node ace search:embed-images`, second embedder Meilisearch `image` en source `userProvided`.
- **Image + texte** : vecteur de requête = combinaison pondérée du vecteur de la photo et de celui du texte (`shared/helpers/vectors.ts`).
- **Éteinte par défaut** : `IMAGE_EMBEDDING_ENABLED`, `MISTRAL_IMAGE_EMBED_MODEL`, `MISTRAL_IMAGE_EMBED_URL`, `IMAGE_EMBEDDING_SCORE_MEAN`, `IMAGE_EMBEDDING_SCORE_SIGMA`, `SEARCH_IMAGE_SCORE_THRESHOLD`, `SEARCH_IMAGE_TEXT_WEIGHT`. Sans elle, la photo est cherchée par les mots-clés de sa description, comme avant. L'exposition du modèle Mistral Multimodal Embed par l'API n'a pas pu être confirmée : le pilote n'a pas été exécuté contre l'API réelle.
- **Évaluation** : `search:evaluate` rejoue un jeu de requêtes image et affiche leurs scores.
- **Mise en production de la similarité** (quand elle sera activée) : migrations, `search:embed-images`, puis `search:reindex`.
- **Robustesse** : une image illisible ne bloque pas la vectorisation des autres ; le vecteur d'un terme est mis en cache et vectorisé sous un délai court ; une session d'un autre modèle est ignorée ; un embedder coupé est retiré de l'index ; les miniatures sont rangées par jeton de session.
