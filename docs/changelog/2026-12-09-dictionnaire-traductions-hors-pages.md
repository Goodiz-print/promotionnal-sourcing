# Dictionnaire de traductions servi hors des pages Inertia

> Date : 2026-12-09

Issue #330. Le dictionnaire de la locale (~215 Ko) n'est plus embarqué dans chaque
réponse Inertia.

- **Prop `translations`** : passe de `always` à **`once`** (clé
  `translations:<locale>:<version>`). Il n'est plus renvoyé sur les rechargements
  partiels `only: [...]`, ni sur une navigation où le navigateur détient déjà le
  dictionnaire de la même langue ; il l'est au changement de langue.
- **Nouveau prop partagé `translationsUrl`** : URL versionnée du dictionnaire.
- **Nouvelle route `GET /i18n/:lang/:version`** (`translations.show`, hors préfixe de
  locale) : dictionnaire JSON, `Cache-Control: private, max-age=31536000, immutable` ;
  version périmée → redirection 302 vers la version courante ; locale inconnue → 404.
- **HTML initial** : le SSR rend avec le dictionnaire mais ne le sérialise plus dans
  le `data-page` ; le layout le précharge et `inertia/app.ts` le charge avant
  l'hydratation.
- **Cas dégradés** : dictionnaire indisponible → l'application monte puis le redemande
  par un rechargement partiel ; version périmée (déploiement) → un seul rechargement du
  document (garde `sessionStorage`).
- **Cache serveur** : `TranslationDictionaryService` (singleton) calcule une fois par
  process le dictionnaire de chaque locale (filtre `emails.*`, repli anglais) et sa
  version (hash du contenu).
- **Correctif** : sur les pages de connexion/inscription, le menu des langues passait
  sous la carte du formulaire (`<main>` au même `z-index` que l'en-tête) ; l'en-tête
  passe en `z-20`.

Mesures (build de production, local, sans compression) :

| Réponse                                   | Avant  | Après                       |
| ----------------------------------------- | ------ | --------------------------- |
| HTML `/fr`                                | 266 Ko | 52 Ko                       |
| HTML `/fr/login`                          | 231 Ko | 16 Ko                       |
| Visite Inertia `/fr` (même langue)        | 215 Ko | 1 Ko                        |
| Rechargement partiel `only: ['flash']`    | 215 Ko | 0,8 Ko                      |
| Visite Inertia après changement de langue | 215 Ko | 201 Ko                      |
| Dictionnaire `/i18n/fr/<version>`         | —      | 214 Ko, une fois puis cache |

Tests : `tests/unit/i18n_dictionary.spec.ts`, `tests/unit/translation_dictionary_service.spec.ts`,
`tests/functional/translations.spec.ts`, `tests/inertia/i18n.spec.ts`,
`tests/inertia/initial_translations.spec.ts`, `tests/browser/i18n/language_switch.spec.ts`.
