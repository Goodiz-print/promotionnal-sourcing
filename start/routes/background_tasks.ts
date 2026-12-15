import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

/**
 * Bandeau des tâches de fond du back-office. Enregistrées dans le groupe du
 * back-office (`start/routes.ts`) : préfixe de locale, authentification.
 */
export function registerAdminBackgroundTaskRoutes(): void {
  router
    .post('admin/background-tasks/:id/dismiss', [controllers.admin.BackgroundTask, 'dismiss'])
    .where('id', router.matchers.number())
    .as('admin.background_tasks.dismiss')
}
