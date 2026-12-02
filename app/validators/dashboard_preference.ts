import vine from '@vinejs/vine'
import { ADMIN_DASHBOARD_WIDGETS, ORGANIZATION_DASHBOARD_WIDGETS } from '#shared/types/dashboard'

/**
 * Disposition envoyée par le panneau « Personnaliser » : widgets du catalogue
 * du tableau de bord visé, chacun une seule fois, dans l'ordre d'affichage.
 * Construction de schéma VineJS (pas un calcul) : elle reste ici.
 */
function widgetsSchema<Key extends string>(keys: readonly Key[]) {
  return vine
    .array(vine.object({ key: vine.enum(keys), visible: vine.boolean() }))
    .maxLength(keys.length)
    .distinct('key')
}

export const updateAdminDashboardWidgetsValidator = vine.create({
  widgets: widgetsSchema(ADMIN_DASHBOARD_WIDGETS),
})

export const updateOrganizationDashboardWidgetsValidator = vine.create({
  widgets: widgetsSchema(ORGANIZATION_DASHBOARD_WIDGETS),
})
