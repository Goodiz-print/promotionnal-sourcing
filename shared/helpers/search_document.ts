import type { ContentLocale } from '../types/i18n.js'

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
