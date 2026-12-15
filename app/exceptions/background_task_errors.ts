import { Exception } from '@adonisjs/core/exceptions'

/**
 * Tâche de fond introuvable pour cet utilisateur : absente, ou lancée par un
 * autre membre de l'équipe (on ne révèle pas son existence).
 */
export class BackgroundTaskNotFoundException extends Exception {
  static status = 404
  static code = 'E_BACKGROUND_TASK_NOT_FOUND'
  static message = 'Background task not found'
}
