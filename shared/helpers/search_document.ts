import { SUPPORTED_LOCALES, type ContentLocale } from '../types/i18n.js'

/** Liste de valeurs rattachée à une langue de contenu. */
export interface LocalizedValues {
  locale: string
  values: readonly string[]
}

/** Valeurs distinctes et non vides (espaces retirés), dans l'ordre d'apparition. */
export function distinctValues(values: readonly (string | null | undefined)[]): string[] {
  const cleaned = values.flatMap((value) => {
    const trimmed = value?.trim()
    return trimmed ? [trimmed] : []
  })
  return [...new Set(cleaned)]
}

/**
 * Regroupe des listes de valeurs par langue pour un champ multilingue de l'index
 * (`keywords.fr`, `markingTechniques.en`…) : les entrées d'une même langue sont
 * réunies et dédoublonnées, une langue sans valeur n'apparaît pas.
 */
export function localizedLists(
  entries: readonly LocalizedValues[]
): Partial<Record<ContentLocale, string[]>> {
  const byLocale = Map.groupBy(entries, (entry) => entry.locale)
  return Object.fromEntries(
    [...byLocale.entries()]
      .map(([locale, rows]) => [locale, distinctValues(rows.flatMap((row) => row.values))] as const)
      .filter(([, values]) => values.length > 0)
  )
}

/** Nom d'une fiche dans une langue (ligne de traduction réduite au nécessaire). */
export interface LocalizedName {
  locale: string
  name: string | null
}

/**
 * Noms d'une fiche à vectoriser : celui de la langue source d'abord, puis ceux
 * des langues du site (`SUPPORTED_LOCALES`) déjà traduits, dédoublonnés.
 *
 * Mesuré sur le jeu de référence (`docs/search.md`) : un modèle d'embeddings
 * multilingue rapproche mal un mot isolé d'une fiche rédigée dans une autre
 * langue, et bien d'une fiche qui porte ce mot dans sa propre langue. Les
 * autres langues de contenu n'y entrent pas : le texte resterait court pour
 * neuf langues, pas pour trente-deux.
 */
export function embeddingNames(names: readonly LocalizedName[], sourceLocale: string): string[] {
  const siteLocales: readonly string[] = SUPPORTED_LOCALES
  const source = names.filter((row) => row.locale === sourceLocale)
  const translated = names
    .filter((row) => row.locale !== sourceLocale && siteLocales.includes(row.locale))
    .toSorted((a, b) => siteLocales.indexOf(a.locale) - siteLocales.indexOf(b.locale))
  return distinctValues([...source, ...translated].map((row) => row.name))
}
