import { normalizeLabel } from '#shared/helpers/supplier_feed'
import { KIDS_SIZE_SLUG, type SizeReferenceEntry } from '#shared/types/supplier_feed'

/** Âge le plus élevé encore rangé en « Tailles enfant » ; au-delà, une pointure (« 38 »). */
const KIDS_MAX_AGE = 16

/** « 5-6 », « 4/6 », « 12 ans », « 4 years » : un âge (avec unité) ou une plage d'âges. */
const AGE_SIZE = /^(\d{1,2})(?:\s*[-/]\s*(\d{1,2}))?\s*(ans|years?|yrs|y)?$/i

/** Séparateurs d'une taille multiple : « M/L », « S, M ». Le tiret est traité à part. */
const SIZE_LIST_SEPARATOR = /[/,]/

/**
 * Clé de comparaison d'une taille : sans casse, accents ni espaces, et les
 * `X` répétés écrits en chiffre (« xxl » → `2XL`, « XXXL » → `3XL`).
 */
export function sizeKey(label: string): string {
  const compact = normalizeLabel(label).replace(/ /g, '').toUpperCase()
  const repeated = /^(X{2,})L$/.exec(compact)
  return repeated ? `${repeated[1].length}XL` : compact
}

/**
 * Taille exprimée en âge d'enfant (16 ans au plus) : une **plage** (« 5-6 »,
 * « 4/6 ») ou un âge **avec unité** (« 12 ans »). Un nombre seul (« 12 ») n'en
 * est pas un : ce peut être une taille femme UK/US ou une pointure.
 */
export function isChildAgeSize(label: string): boolean {
  const match = AGE_SIZE.exec(label.trim())
  if (!match) return false
  const [, from, to, unit] = match
  const isExplicitAge = to !== undefined || unit !== undefined
  return (
    isExplicitAge &&
    [from, to]
      .filter((age): age is string => age !== undefined)
      .map(Number)
      .every((age) => age > 0 && age <= KIDS_MAX_AGE)
  )
}

/**
 * Rapproche une taille brute de fournisseur des valeurs de l'attribut `size`
 * par **égalité** de clé (`sizeKey`) : « S » ne doit pas reconnaître « XS »,
 * ce que la correspondance par mots de `ReferenceMatcher` ne garantit pas (elle
 * écarte de plus les libellés d'une lettre). Une taille multiple (« M/L »,
 * « S-M », « S, M ») donne chaque valeur ; un âge (« 5-6 ») donne « Tailles
 * enfant ». Rien d'inventé : sans correspondance, aucune valeur.
 */
export default class SizeMatcher {
  private ids: Map<string, number>
  private kidsId: number | null

  constructor(entries: SizeReferenceEntry[]) {
    this.ids = new Map(
      entries
        .flatMap((entry) =>
          [entry.slug, ...entry.labels].map((label) => [sizeKey(label), entry.id])
        )
        .filter((pair): pair is [string, number] => pair[0] !== '')
    )
    this.kidsId = entries.find((entry) => entry.slug === KIDS_SIZE_SLUG)?.id ?? null
  }

  /** Valeurs reconnues dans le libellé, sans doublon, dans l'ordre du libellé. */
  match(raw: string | null | undefined): number[] {
    const ids = this.resolve(raw)
      .map((part) => part.id)
      .filter((id): id is number => id !== null)
    return [...new Set(ids)]
  }

  /** Parties du libellé sans correspondance (« XX » dans « XL/XX »), dans l'ordre. */
  unmatchedParts(raw: string | null | undefined): string[] {
    return this.resolve(raw)
      .filter((part) => part.id === null)
      .map((part) => part.label)
  }

  /** Découpe le libellé en parties et rapproche chacune (`null` si inconnue). */
  private resolve(raw: string | null | undefined): Array<{ label: string; id: number | null }> {
    if (!raw?.trim()) return []
    if (isChildAgeSize(raw)) return [{ label: raw.trim(), id: this.kidsId }]
    return raw.split(SIZE_LIST_SEPARATOR).flatMap((part) => this.resolvePart(part))
  }

  /**
   * Une partie : valeur connue telle quelle (un synonyme peut contenir un
   * tiret), âge d'enfant, sinon une plage de tailles « S-M » découpée au tiret.
   */
  private resolvePart(part: string): Array<{ label: string; id: number | null }> {
    const label = part.trim()
    if (label === '') return []
    const id = this.ids.get(sizeKey(label))
    if (id !== undefined) return [{ label, id }]
    if (isChildAgeSize(label)) return [{ label, id: this.kidsId }]
    return label
      .split('-')
      .map((piece) => piece.trim())
      .filter((piece) => piece !== '')
      .map((piece) => ({ label: piece, id: this.ids.get(sizeKey(piece)) ?? null }))
  }
}
