/**
 * Champs texte renseignés d'une ligne source, parmi les champs traduisibles de
 * l'entité : une valeur absente, non textuelle ou vide n'est pas à traduire.
 */
export function filledFields(
  source: Record<string, unknown>,
  fields: readonly string[]
): Record<string, string> {
  return Object.fromEntries(
    fields.flatMap((field) => {
      const value = source[field]
      return typeof value === 'string' && value.trim() ? [[field, value] as const] : []
    })
  )
}

/** Texte source d'une fiche, tel qu'il est écrit dans sa langue d'origine. */
export interface SourceText {
  name: string | null
  description: string | null
  keywords: readonly string[] | null
}

/**
 * Le texte source d'une fiche a-t-il changé entre deux écritures ? Sert à ne
 * mettre une fiche importée en file de traduction que lorsqu'il y a quelque
 * chose à retraduire. Sans texte précédent (fiche nouvelle) : oui.
 */
export function sourceTextChanged(previous: SourceText | null, next: SourceText): boolean {
  if (!previous) return true
  const keywords = (text: SourceText) => JSON.stringify(text.keywords ?? [])
  return (
    previous.name !== next.name ||
    previous.description !== next.description ||
    keywords(previous) !== keywords(next)
  )
}
