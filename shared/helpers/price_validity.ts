/**
 * Validité des prix nets fournisseurs (`price_valid_until`) : mention affichée
 * sur une fiche et plafond de la validité d'un devis. Dates `AAAA-MM-JJ`,
 * comparées comme des chaînes (ordre lexicographique = ordre chronologique).
 */
import { earliestDate } from '#shared/helpers/supplier_feed'
import type { PriceValidityStatus } from '#shared/types/product'

/**
 * Statut des prix d'une fiche au jour `today` : `valid` jusqu'à l'échéance
 * incluse, `expired` ensuite ; `null` sans échéance connue (rien à afficher).
 */
export function priceValidityStatus(
  validUntil: string | null,
  today: string
): PriceValidityStatus | null {
  if (validUntil === null) return null
  return validUntil < today ? 'expired' : 'valid'
}

/**
 * Validité d'un devis plafonnée par les prix de ses produits : jamais au-delà
 * de la plus proche des `price_valid_until` encore valables (une échéance
 * déjà passée ne plafonne rien). Sans validité demandée, le plafond devient la
 * validité ; sans plafond, la validité demandée est gardée telle quelle.
 */
export function capQuoteValidity(
  requested: string | null,
  priceValidUntil: ReadonlyArray<string | null>,
  today: string
): string | null {
  const cap = earliestDate(priceValidUntil.filter((date) => date !== null && date >= today))
  return cap === null ? requested : earliestDate([requested, cap])
}
