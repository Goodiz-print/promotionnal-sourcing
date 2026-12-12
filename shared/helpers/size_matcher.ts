import { normalizeLabel } from '#shared/helpers/supplier_feed'
import { KIDS_SIZE_SLUG, type SizeReferenceEntry } from '#shared/types/supplier_feed'

/** Âge le plus élevé encore rangé en « Tailles enfant » ; au-delà, une pointure (« 38 »). */
const KIDS_MAX_AGE = 16

/** « 8 », « 5-6 », « 12 ans », « 4 years » : un âge ou une plage d'âges. */
const AGE_SIZE = /^(\d{1,3})(?:\s*-\s*(\d{1,3}))?(?:\s*(?:ans|years?|yrs|y))?$/i

/**
 * Clé de comparaison d'une taille : sans casse, accents ni espaces, et les
 * `X` répétés écrits en chiffre (« xxl » → `2XL`, « XXXL » → `3XL`).
 */
export function sizeKey(label: string): string {
  const compact = normalizeLabel(label).replace(/ /g, '').toUpperCase()
  const repeated = /^(X{2,})L$/.exec(compact)
  return repeated ? `${repeated[1].length}XL` : compact
}

/** Taille exprimée en âge d'enfant (16 ans au plus). Une pointure (« 38 », « 40-41 ») n'en est pas une. */
export function isChildAgeSize(part: string): boolean {
  const match = AGE_SIZE.exec(part.trim())
  if (!match) return false
  return [match[1], match[2]]
    .filter((age): age is string => age !== undefined)
    .map(Number)
    .every((age) => age > 0 && age <= KIDS_MAX_AGE)
}

/**
 * Rapproche une taille brute de fournisseur des valeurs de l'attribut `size`
 * par **égalité** de clé (`sizeKey`) : « S » ne doit pas reconnaître « XS »,
 * ce que la correspondance par mots de `ReferenceMatcher` ne garantit pas (elle
 * écarte de plus les libellés d'une lettre). Une taille double (« M/L ») donne
 * les deux valeurs ; un âge (« 5-6 ») donne « Tailles enfant ». Rien d'inventé :
 * sans correspondance, aucune valeur.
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
    if (!raw) return []
    const ids = raw
      .split('/')
      .map((part) => this.matchPart(part))
      .filter((id): id is number => id !== null)
    return [...new Set(ids)]
  }

  private matchPart(part: string): number | null {
    const id = this.ids.get(sizeKey(part))
    if (id !== undefined) return id
    return isChildAgeSize(part) ? this.kidsId : null
  }
}
