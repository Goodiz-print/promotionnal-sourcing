/**
 * Inventaire des clés réelles d'un flux fournisseur (`node ace
 * supplier:feed-keys`) : chemins, fréquences, natures des valeurs, clés que
 * nos types ignorent, valeurs distinctes de champs non tarifaires. Fonctions
 * pures : elles ne lisent que le JSON déjà chargé. Aucune n'est appelée sur un
 * champ de prix pour en afficher la valeur.
 */
import type {
  FeedFieldSet,
  FeedKeySchema,
  FeedKeyStat,
  FeedValueKind,
  FeedValueStat,
} from '#shared/types/supplier_feed'

/** Clés d'un ensemble exhaustif de champs (`{ sku: true, … }`), dans l'ordre de déclaration. */
export function feedFieldNames<T>(set: FeedFieldSet<T>): string[] {
  return Object.keys(set)
}

/** Nature d'une valeur JSON. */
export function feedValueKind(value: unknown): FeedValueKind {
  if (value === null || value === undefined) return 'null'
  if (Array.isArray(value)) return 'array'
  const kind = typeof value
  if (kind === 'string' || kind === 'number' || kind === 'boolean') return kind
  return 'object'
}

/** Vrai pour un objet JSON (ni liste, ni valeur scalaire). */
export function isFeedRecord(value: unknown): value is Record<string, unknown> {
  return feedValueKind(value) === 'object'
}

/** Chemin d'une clé sous un nœud (`[]` + `sku` → `[].sku`, racine objet : `sku`). */
export function childFeedPath(parent: string, key: string): string {
  return parent === '' ? key : `${parent}.${key}`
}

/**
 * Accumule dans `stats` les clés de `node` et de ses descendants. Non exportée :
 * étape interne de `feedKeyStats` (testée à travers elle), qui mute un
 * accumulateur local pour parcourir un flux de plusieurs dizaines de Mo sans
 * créer un tableau intermédiaire par nœud.
 */
function tallyFeedKeys(
  stats: Map<string, { count: number; kinds: Set<FeedValueKind> }>,
  node: unknown,
  path: string
): void {
  if (Array.isArray(node)) {
    node.forEach((item) => tallyFeedKeys(stats, item, `${path}[]`))
    return
  }
  if (!isFeedRecord(node)) return
  Object.entries(node).forEach(([key, value]) => {
    const child = childFeedPath(path, key)
    const stat = stats.get(child) ?? { count: 0, kinds: new Set<FeedValueKind>() }
    stats.set(child, { count: stat.count + 1, kinds: stat.kinds.add(feedValueKind(value)) })
    tallyFeedKeys(stats, value, child)
  })
}

/**
 * Toutes les clés d'un flux, triées par chemin : nombre de nœuds qui les
 * portent et natures de leurs valeurs (jamais les valeurs elles-mêmes).
 */
export function feedKeyStats(feed: unknown): FeedKeyStat[] {
  const stats = new Map<string, { count: number; kinds: Set<FeedValueKind> }>()
  tallyFeedKeys(stats, feed, '')
  return [...stats.entries()]
    .map(([path, stat]) => ({ path, count: stat.count, kinds: [...stat.kinds].sort() }))
    .sort((a, b) => a.path.localeCompare(b.path))
}

/** Champs connus de chaque nœud décrit par `schema`, par chemin de nœud. */
export function knownFeedNodes(schema: FeedKeySchema, nodePath: string): Map<string, Set<string>> {
  const children = Object.entries(schema.children ?? {}).flatMap(([field, child]) => [
    ...knownFeedNodes(child, `${childFeedPath(nodePath, field)}[]`),
  ])
  return new Map([[nodePath, new Set(schema.fields)], ...children])
}

/** Nœud parent et nom d'une clé (`[].variants[].sku` → `[].variants[]`, `sku`). */
export function splitFeedPath(path: string): { parent: string; key: string } {
  const dot = path.lastIndexOf('.')
  return dot === -1
    ? { parent: '', key: path }
    : { parent: path.slice(0, dot), key: path.slice(dot + 1) }
}

/**
 * Clés présentes dans le flux mais absentes de nos types : celles d'un nœud
 * décrit par `schema` qui ne figurent pas dans ses champs. Le contenu d'un
 * champ opaque ou d'une clé inconnue n'est pas détaillé (seule la clé est citée).
 */
export function unknownFeedKeys(
  stats: FeedKeyStat[],
  schema: FeedKeySchema,
  rootPath: string
): string[] {
  const nodes = knownFeedNodes(schema, rootPath)
  return stats
    .map((stat) => splitFeedPath(stat.path))
    .filter(({ parent, key }) => nodes.get(parent)?.has(key) === false)
    .map(({ parent, key }) => childFeedPath(parent, key))
}

/** Valeur d'une clé d'un objet JSON, `undefined` hors objet ou sans la clé. */
export function feedRecordValue(node: unknown, key: string): unknown {
  return isFeedRecord(node) ? node[key] : undefined
}

/**
 * Valeurs d'un nœud au segment `segment` d'un chemin : `clé` (la valeur),
 * `clé[]` (les éléments de la liste), `[]` (les éléments du nœud lui-même).
 */
export function feedPathStep(node: unknown, segment: string): unknown[] {
  const isList = segment.endsWith('[]')
  const key = isList ? segment.slice(0, -2) : segment
  const value = key === '' ? node : feedRecordValue(node, key)
  if (value === undefined) return []
  if (!isList) return [value]
  return Array.isArray(value) ? value : []
}

/** Toutes les valeurs d'un flux au chemin donné (`[].variants[].category_level1`). */
export function feedValuesAt(feed: unknown, path: string): unknown[] {
  return path
    .split('.')
    .reduce<unknown[]>(
      (nodes, segment) => nodes.flatMap((node) => feedPathStep(node, segment)),
      [feed]
    )
}

/** Valeur affichable : texte tel quel, autre valeur en JSON (`null`, `["a"]`). */
export function feedValueLabel(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value ?? null)
}

/**
 * Valeurs distinctes et leur fréquence, de la plus fréquente à la plus rare
 * (puis par ordre alphabétique). À réserver aux champs non tarifaires.
 */
export function feedValueStats(values: unknown[]): FeedValueStat[] {
  const counts = values.reduce<Map<string, number>>((map, value) => {
    const label = feedValueLabel(value)
    return map.set(label, (map.get(label) ?? 0) + 1)
  }, new Map())
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
}

/** Ligne d'inventaire d'une clé : `chemin  fréquence  natures`. */
export function formatFeedKeyStat(stat: FeedKeyStat, width: number): string {
  return `${stat.path.padEnd(width)}  ${String(stat.count).padStart(8)}  ${stat.kinds.join('|')}`
}

/** Lignes d'inventaire de toutes les clés d'un flux, chemins alignés. */
export function formatFeedKeyStats(stats: FeedKeyStat[]): string[] {
  const width = Math.max(0, ...stats.map((stat) => stat.path.length))
  return stats.map((stat) => formatFeedKeyStat(stat, width))
}

/** Valeurs distinctes en une ligne (`a (12), b (3) … (+4)`), `limit` au plus. */
export function formatFeedValueStats(stats: FeedValueStat[], limit: number): string {
  const shown = stats.slice(0, limit).map((stat) => `${stat.value} (${stat.count})`)
  const more = stats.length > limit ? [`… (+${stats.length - limit})`] : []
  return [...shown, ...more].join(', ') || '(aucune)'
}
