/**
 * Sépare les éléments qui satisfont `keep` des autres, en conservant l'ordre :
 * `[gardés, écartés]`.
 */
export function partition<T>(items: readonly T[], keep: (item: T) => boolean): [T[], T[]] {
  return [items.filter(keep), items.filter((item) => !keep(item))]
}

/**
 * Paramètre de requête répété (`?a=1&a=2`) ou unique (`?a=1`) ramené à une
 * liste ; absent → liste vide.
 */
export function toArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  if (value === undefined) return []
  return [value]
}

/**
 * Comparateur de tri par code UTF-16 (ordre de `<` / `>`, indépendant de la
 * locale) : `-1`, `0` ou `1`. Sert aux sérialisations stables (clés d'idempotence).
 */
export function compareCodeUnits(a: string, b: string): number {
  return Number(a > b) - Number(a < b)
}

/**
 * Sous-objet des `keys` dont la valeur est définie : `undefined` (champ absent
 * d'une saisie partielle) est écarté, `null` (champ effacé) est conservé.
 */
export function pickDefined<T extends object, K extends keyof T>(
  source: T,
  keys: readonly K[]
): Partial<Pick<T, K>> {
  return Object.fromEntries(
    keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]])
  ) as Partial<Pick<T, K>>
}
