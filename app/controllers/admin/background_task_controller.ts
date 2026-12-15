import type { HttpContext } from '@adonisjs/core/http'
import { inject } from '@adonisjs/core'
import BackgroundTaskService from '#services/background_task_service'

/**
 * Bandeau des tâches de fond du back-office : seule action, fermer un échec.
 * La liste voyage dans la prop partagée `backgroundTasks`.
 */
@inject()
export default class BackgroundTaskController {
  constructor(private service: BackgroundTaskService) {}

  /** Ferme une tâche en échec ; une tâche d'un autre utilisateur donne une 404. */
  async dismiss({ auth, bouncer, params, response }: HttpContext) {
    await bouncer.authorize('viewBackgroundTasks')
    await this.service.dismiss(auth.getUserOrFail().id, Number(params.id))
    return response.redirect().back()
  }
}
