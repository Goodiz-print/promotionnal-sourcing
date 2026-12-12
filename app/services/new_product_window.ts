import { DateTime } from 'luxon'
import catalogueConfig from '#config/catalogue'

/**
 * Début de la fenêtre « Nouveautés » : minuit, il y a
 * `catalogueConfig.newProductWindowMonths` mois (6 par défaut). **Seul** endroit
 * où ce seuil est calculé : le moteur de recherche et PostgreSQL le reçoivent
 * par le filtre résolu (`CatalogueFilterService`).
 */
export function newProductWindowStart(now: DateTime = DateTime.now()): DateTime {
  return now.minus({ months: catalogueConfig.newProductWindowMonths }).startOf('day')
}
