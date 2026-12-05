/**
 * Calcul vectoriel de la recherche par image : normalisation et combinaison
 * pondérée de deux vecteurs d'un même espace (image + texte).
 */

/** Norme euclidienne. */
export function vectorNorm(vector: readonly number[]): number {
  return Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0))
}

/** Vecteur ramené à la norme 1 ; un vecteur nul est rendu tel quel. */
export function normalizeVector(vector: readonly number[]): number[] {
  const norm = vectorNorm(vector)
  return norm === 0 ? [...vector] : vector.map((value) => value / norm)
}

/** Le tableau est-il un vecteur exploitable : nombres finis, dimension attendue ? */
export function isVector(value: unknown, dimensions: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === dimensions &&
    value.every((entry) => typeof entry === 'number' && Number.isFinite(entry))
  )
}

/** Poids ramené dans [0, 1] ; une valeur non finie vaut 0. */
function clampWeight(weight: number): number {
  return Number.isFinite(weight) ? Math.min(Math.max(weight, 0), 1) : 0
}

/**
 * Combinaison pondérée **normalisée** de deux vecteurs du même espace : chacun
 * est d'abord normalisé (le poids ne dépend pas de leurs normes), puis
 * `(1 - weight) × base + weight × other`, le résultat étant renormalisé.
 * `weight` est borné à [0, 1]. Dimensions différentes : `base` normalisé seul —
 * les deux vecteurs ne viennent pas du même modèle, on ne les mélange pas.
 */
export function combineVectors(
  base: readonly number[],
  other: readonly number[],
  weight: number
): number[] {
  const unitBase = normalizeVector(base)
  if (other.length !== base.length) return unitBase

  const share = clampWeight(weight)
  const unitOther = normalizeVector(other)
  return normalizeVector(
    unitBase.map((value, index) => (1 - share) * value + share * unitOther[index])
  )
}

/** Similarité cosinus de deux vecteurs de même dimension (0 si l'un est nul). */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  const norms = vectorNorm(a) * vectorNorm(b)
  if (norms === 0 || a.length !== b.length) return 0
  return a.reduce((sum, value, index) => sum + value * b[index], 0) / norms
}
