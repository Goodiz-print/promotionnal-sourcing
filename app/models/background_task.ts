import { belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { BackgroundTaskSchema } from '#database/schema'
import User from '#models/user'
import type {
  BackgroundTaskKind,
  BackgroundTaskParams,
  BackgroundTaskStatus,
} from '#shared/types/background_task'

/**
 * Tâche de fond suivie dans le bandeau du back-office. Les écritures passent par
 * `BackgroundTaskService` (en `db`, utilisable depuis les jobs) ; le modèle sert
 * aux factories et aux lectures de test.
 */
export default class BackgroundTask extends BackgroundTaskSchema {
  static table = 'background_tasks'

  declare kind: BackgroundTaskKind
  declare status: BackgroundTaskStatus

  /** `pg` envoie un objet JS tel quel : on sérialise pour la colonne `jsonb`. */
  @column({ prepare: (value: BackgroundTaskParams) => JSON.stringify(value) })
  declare params: BackgroundTaskParams

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>
}
