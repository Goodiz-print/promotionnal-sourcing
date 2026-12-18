import { isEuEeaCountry, isKnownCountry } from '#shared/types/country'
import type { DefaultOriginScope } from '#shared/types/organization'
import type { OriginZone, ProductOriginRow } from '#shared/types/product'

/**
 * Zone de provenance que donne la réponse du fournisseur à « d'où viennent vos
 * produits ? » (`supplier_profiles.default_origin_scope`, saisie à
 * l'activation). « Selon le produit » ne dit rien d'une fiche : pas de zone.
 */
const ZONE_BY_ORIGIN_SCOPE: Record<DefaultOriginScope, OriginZone | null> = {
  france: 'france',
  europe: 'europe',
  outside_europe: 'other',
  per_product: null,
}

/**
 * Zone de repli d'une fiche sans origine connue, tirée de la provenance par
 * défaut de son fournisseur. `null` sans réponse ou pour « selon le produit ».
 */
export function zoneFromOriginScope(
  scope: DefaultOriginScope | null | undefined
): OriginZone | null {
  return scope ? ZONE_BY_ORIGIN_SCOPE[scope] : null
}

/**
 * Zone tirée de l'origine **propre** de la fiche :
 *
 * - `france` si le pays est `FR` ;
 * - `europe` si le pays est dans l'UE/EEE, **ou** si `madeInEurope` est vrai
 *   (fabrication européenne déclarée sans préciser le pays) ;
 * - `other` si le pays est connu mais hors Europe ;
 * - `null` si l'origine est inconnue (pays absent/inconnu, pas de drapeau).
 */
export function ownOriginZone(
  originCountry: string | null | undefined,
  madeInEurope: boolean
): OriginZone | null {
  const country = originCountry?.trim().toUpperCase() || null

  if (country === 'FR') return 'france'
  if (country && isEuEeaCountry(country)) return 'europe'
  if (madeInEurope) return 'europe'
  if (country && isKnownCountry(country)) return 'other'
  return null
}

/**
 * Zone de provenance d'une fiche : son origine propre d'abord, sinon la
 * provenance par défaut de son fournisseur. `null` = origine inconnue (la fiche
 * est exclue des cases France / Europe).
 */
export function deriveOriginZone(
  originCountry: string | null | undefined,
  madeInEurope: boolean,
  defaultScope?: DefaultOriginScope | null
): OriginZone | null {
  return ownOriginZone(originCountry, madeInEurope) ?? zoneFromOriginScope(defaultScope)
}

/** Fiches dont la zone enregistrée diffère de la zone dérivée, avec leur nouvelle zone. */
export function originZoneChanges(
  rows: ProductOriginRow[],
  defaultScope: DefaultOriginScope | null
): { id: number; zone: OriginZone | null }[] {
  return rows
    .map((row) => ({
      id: row.id,
      current: row.originZone,
      zone: deriveOriginZone(row.originCountry, row.madeInEurope, defaultScope),
    }))
    .filter((row) => row.zone !== row.current)
    .map(({ id, zone }) => ({ id, zone }))
}

/**
 * Vrai si la saisie change la provenance par défaut enregistrée. Absente de la
 * saisie (`undefined`) = inchangée ; un profil neuf part de « pas de réponse ».
 */
export function hasOriginScopeChanged(
  previous: DefaultOriginScope | null | undefined,
  next: DefaultOriginScope | null | undefined
): boolean {
  if (next === undefined) return false
  return (previous ?? null) !== next
}

/** Lot de fiches à passer à une même zone, en une requête. */
export interface OriginZoneBatch {
  zone: OriginZone | null
  ids: number[]
}

/**
 * Regroupe les changements de zone par zone, en lots d'au plus `size` fiches :
 * une requête `UPDATE … WHERE id IN (…)` par lot reste sous la limite de
 * paramètres de PostgreSQL quel que soit le volume du catalogue.
 */
export function originZoneBatches(
  changes: { id: number; zone: OriginZone | null }[],
  size: number
): OriginZoneBatch[] {
  const byZone = Map.groupBy(changes, (change) => change.zone)
  return [...byZone].flatMap(([zone, rows]) =>
    Array.from({ length: Math.ceil(rows.length / size) }, (_, index) => ({
      zone,
      ids: rows.slice(index * size, (index + 1) * size).map((row) => row.id),
    }))
  )
}
