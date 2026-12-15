import { inject } from '@adonisjs/core'
import transmit from '@adonisjs/transmit/services/main'
import { userTasksChannel, type RealtimeEvent } from '#shared/types/realtime'

export type TaskUpdatedEvent = Extract<RealtimeEvent, { type: 'task.updated' }>

/**
 * Diffuse l'avancement d'une tâche de fond à son auteur (bandeau du
 * back-office). Appelé depuis le worker comme depuis le web : avec le transport
 * `postgres`, `transmit.broadcast` passe par `NOTIFY` et atteint les instances
 * web ; avec `memory`, un appel du worker n'atteint personne et le bandeau se
 * relit périodiquement. Le temps réel n'est qu'un confort : l'état fait foi en base.
 *
 * Séparé de `RealtimeService` parce que ce dernier importe des modèles Lucid,
 * interdits aux dépendances des jobs (chargés au boot, cf. CLAUDE.md).
 */
@inject()
export default class TaskEventPublisher {
  publish(userId: number, event: TaskUpdatedEvent): void {
    transmit.broadcast(userTasksChannel(userId), event)
  }
}
