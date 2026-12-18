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

/**
 * Copie de `items` où l'élément d'indice `index` a échangé sa place avec son
 * voisin (`up` = le précédent, `down` = le suivant). `null` si l'indice est hors
 * liste ou si l'élément est déjà en bout de liste dans ce sens.
 */
export function moveItem<T>(
  items: readonly T[],
  index: number,
  direction: 'up' | 'down'
): T[] | null {
  const target = direction === 'up' ? index - 1 : index + 1
  const isInside = (position: number) => position >= 0 && position < items.length
  if (!isInside(index) || !isInside(target)) return null
  return items.map((item, position) => {
    if (position === index) return items[target]
    return position === target ? items[index] : item
  })
}

/**
 * Trie des éléments selon un ordre de référence de leurs clés. Les éléments
 * absents de la référence viennent après, dans leur ordre d'origine.
 */
export function sortedByReference<T, K>(items: T[], keyOf: (item: T) => K, reference: K[]): T[] {
  const rank = new Map(reference.map((key, index) => [key, index]))
  const rankOf = (item: T) => rank.get(keyOf(item)) ?? reference.length
  return [...items].sort((a, b) => rankOf(a) - rankOf(b))
}
