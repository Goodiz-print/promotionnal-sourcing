import type { SynonymGroup, SynonymMap } from '../types/search.js'

/** Forme comparée d'un terme : sans espaces superflus, en minuscules. */
function normalizeTerm(term: string): string {
  return term.trim().replace(/\s+/g, ' ').toLowerCase()
}

/** Termes distincts et non vides d'un groupe, normalisés. */
function distinctTerms(group: SynonymGroup): string[] {
  return [...new Set(group.map(normalizeTerm).filter((term) => term.length > 0))]
}

/**
 * Synonymes du moteur (format Meilisearch) à partir de groupes de termes
 * équivalents : chaque terme pointe vers tous les autres termes de son groupe.
 *
 * - les termes sont normalisés (minuscules, espaces) et dédoublonnés ;
 * - un groupe d'un seul terme n'apporte rien et est ignoré ;
 * - un terme présent dans plusieurs groupes cumule leurs équivalents, sans que
 *   les groupes fusionnent entre eux (« bleu » proche de « marine » et de
 *   « azur » ne rend pas « marine » synonyme d'« azur ») ;
 * - les équivalents sont triés : la sortie est stable d'un appel à l'autre, donc
 *   réappliquer les réglages sans changement ne déclenche aucune réindexation.
 */
export function buildSynonymMap(groups: readonly SynonymGroup[]): SynonymMap {
  const pairs = groups
    .map(distinctTerms)
    .filter((terms) => terms.length > 1)
    .flatMap((terms) =>
      terms.map((term) => [term, terms.filter((other) => other !== term)] as const)
    )

  const byTerm = Map.groupBy(pairs, ([term]) => term)
  return Object.fromEntries(
    [...byTerm.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([term, entries]) => [
        term,
        [...new Set(entries.flatMap(([, others]) => others))].sort((a, b) => a.localeCompare(b)),
      ])
  )
}
