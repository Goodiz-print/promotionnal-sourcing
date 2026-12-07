import type { ContentLocale } from '#shared/types/i18n'

/**
 * Langues dans lesquelles les données de démonstration (seeders) sont rédigées.
 * Hors de `database/seeders/` : le runner exécute chaque fichier de ce dossier.
 */
export type SeedLocale = Extract<ContentLocale, 'fr' | 'en'>

/**
 * Langues des fiches produit de démonstration. Plus large que `SeedLocale` : des
 * fiches rédigées dans **une seule** langue (allemand, espagnol, italien…)
 * éprouvent la recherche entre langues (jeu de référence, `docs/search.md`).
 */
export type ProductSeedLocale = Extract<ContentLocale, 'fr' | 'en' | 'de' | 'es' | 'it'>
