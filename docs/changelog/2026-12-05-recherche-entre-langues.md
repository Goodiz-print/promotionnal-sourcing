# Recherche entre langues : noms traduits et vectorisés

**Date** : 5 décembre 2026

## Pourquoi

Mesure sur un Meilisearch réel : le modèle d'embeddings multilingue seul ne rapproche pas assez une requête d'une fiche rédigée dans une autre langue (25 requêtes réussies sur 44). Avec le nom de chaque fiche traduit dans les neuf langues du site, cherchable et vectorisé, 36 sur 44. Détail : `docs/search.md`, « Entre langues ».

## Ce qui change

- **Texte vectorisé** (`ProductIndexService.embeddingText`) : le nom source est suivi des noms traduits dans les langues du site (`embeddingNames`, `shared/helpers/search_document.ts`). Prend effet à la prochaine indexation de chaque fiche ; `node ace search:reindex` pour tout le catalogue.
- **Publication par un administrateur** (`AdminProductActionService#publish`) : la fiche est mise en file de traduction. Une fiche enregistrée dépubliée n'était pas traduite, et le restait après sa publication.
- **Import de flux** : une fiche publiée importée est mise en file de traduction complète (tous les champs traduisibles, toutes les langues de contenu), comme une saisie fournisseur, par le job `TranslateEntityJob` — seulement si son texte source est nouveau ou a changé, ou si elle n'a encore aucune traduction automatique. Une fiche désactivée n'est pas traduite.
- **Activation** : la traduction automatique est active par défaut, sauf en test et en CI (`resolveTranslationEnabled`, `shared/helpers/translation_activation.ts`). `AI_TRANSLATION_ENABLED=false` la coupe ; sans clé du fournisseur d'IA, le job ne fait rien.
- **`TranslationService`** : les champs à traduire sont lus par `filledFields` (`shared/helpers/translation_fields.ts`) ; comportement inchangé.
- **Configuration** : `HF_EMBED_MODEL` est déclarée dans `start/env.ts`.
- **Jeu de référence** : 48 requêtes (16 avant), dont 24 entre langues dans les neuf langues du site, des nuances et des demandes vagues. Le seed de démonstration passe à 12 fiches, dont 5 rédigées dans une seule langue (fr, en, de, es, it), toutes nommées dans les neuf langues.

## À faire en production

1. Une clé Claude ou Mistral sur le web et le worker (appels IA payants : un par fiche créée, modifiée ou importée dont le texte source a changé). La traduction est active par défaut.
2. `node ace translation:backfill` pour les fiches déjà en base (nom et description vers 31 langues).
3. `node ace search:reindex`.

## Limites connues

Faute de frappe dans une autre langue, mots composés (néerlandais, suédois), demandes très vagues : voir `docs/search.md`.
