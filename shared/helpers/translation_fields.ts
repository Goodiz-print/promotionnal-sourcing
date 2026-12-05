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

/**
 * Restreint des champs source à ceux demandés (`only`), dans l'ordre d'origine.
 * Sans restriction, les champs sont rendus tels quels.
 */
export function pickFields(
  fields: Record<string, string>,
  only: readonly string[] | undefined
): Record<string, string> {
  if (!only) return fields
  return Object.fromEntries(Object.entries(fields).filter(([field]) => only.includes(field)))
}
