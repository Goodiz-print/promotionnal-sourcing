import type { ProductSearchHits, ReferenceQuery, ReferenceQueryResult } from '#shared/types/search'

/** Score de pertinence par identifiant, pour retrouver celui d'un produit rechargé. */
export function scoresById(hits: ProductSearchHits): Record<number, number> {
  return Object.fromEntries(hits.ids.flatMap((id, index) => scoreEntry(id, hits.scores?.[index])))
}

function scoreEntry(id: number, score: number | undefined): [number, number][] {
  return score === undefined ? [] : [[id, score]]
}

/**
 * Fiches renvoyées par une requête de référence, dans l'ordre, chacune suivie de
 * son score : « crayon-hb-bleu (0.93), stylo-bille-noir (0.71) ». C'est ce qu'il
 * faut lire pour calibrer le seuil de pertinence ou la distribution de l'embedder.
 */
export function formatScoredResults(result: Pick<ReferenceQueryResult, 'returned' | 'scores'>) {
  return result.returned
    .map((slug, index) => {
      const score = result.scores?.[index]
      return typeof score === 'number' ? `${slug} (${score.toFixed(2)})` : slug
    })
    .join(', ')
}

/** Résultat d'une requête de référence non évaluée (vecteurs indisponibles). */
export function skippedResult(
  query: Pick<ReferenceQuery, 'id' | 'kind' | 'query'>
): ReferenceQueryResult {
  return {
    id: query.id,
    kind: query.kind,
    query: query.query,
    status: 'skipped',
    recallAt10: 0,
    returned: [],
    missing: [],
    unexpected: [],
    latencyMs: 0,
  }
}
