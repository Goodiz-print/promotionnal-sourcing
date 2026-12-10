/** Code d'erreur Meilisearch d'un index absent. */
const INDEX_NOT_FOUND = 'index_not_found'

/**
 * L'erreur levée par le client Meilisearch signale-t-elle un index absent ?
 * (Le SDK porte le code de l'API dans `error.cause.code`.)
 */
export function isIndexNotFoundError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const cause = (error as { cause?: unknown }).cause
  if (typeof cause !== 'object' || cause === null) return false
  return (cause as { code?: unknown }).code === INDEX_NOT_FOUND
}
