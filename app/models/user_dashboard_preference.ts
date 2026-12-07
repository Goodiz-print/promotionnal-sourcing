import { belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { UserDashboardPreferenceSchema } from '#database/schema'
import User from '#models/user'
import type { DashboardKind, DashboardWidgetState } from '#shared/types/dashboard'

/**
 * Disposition des widgets d'un tableau de bord choisie par un utilisateur.
 * Lue et écrite par `DashboardPreferenceService`.
 */
export default class UserDashboardPreference extends UserDashboardPreferenceSchema {
  static table = 'user_dashboard_preferences'

  declare dashboard: DashboardKind
  /**
   * `pg` envoie un tableau JS comme un tableau SQL, pas comme du JSON : on
   * sérialise explicitement pour que la colonne `jsonb` reçoive un document.
   */
  @column({ prepare: (value: DashboardWidgetState[]) => JSON.stringify(value) })
  declare widgets: DashboardWidgetState[]

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>
}
