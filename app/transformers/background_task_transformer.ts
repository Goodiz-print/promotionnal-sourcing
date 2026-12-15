import { BaseTransformer } from '@adonisjs/core/transformers'
import { urlFor } from '@adonisjs/core/services/url_builder'
import { taskProgressPercent, taskRouteOf } from '#shared/helpers/background_task'
import { DEFAULT_LOCALE, type Locale } from '#shared/types/i18n'
import type { BackgroundTaskRow, BackgroundTaskView } from '#shared/types/background_task'

/**
 * Tâche de fond affichée dans le bandeau du back-office. N'expose ni l'auteur ni
 * les identifiants internes de `params` : seulement le libellé, l'avancement et
 * le lien vers l'écran du flux, résolu ici dans la langue de l'utilisateur.
 */
export default class BackgroundTaskTransformer extends BaseTransformer<BackgroundTaskRow> {
  constructor(
    resource: BackgroundTaskRow,
    protected locale: Locale = DEFAULT_LOCALE
  ) {
    super(resource)
  }

  toObject(): BackgroundTaskView {
    const task = this.resource
    return {
      id: task.id,
      kind: task.kind,
      status: task.status,
      processed: task.processed,
      total: task.total,
      failedCount: task.failedCount,
      percent: taskProgressPercent(task),
      label: {
        entity: task.params.entity ?? null,
        supplierName: task.params.supplierName ?? null,
        title: task.params.title ?? null,
      },
      href: this.href(),
      error: task.error,
      finishedAt: task.finishedAt?.toISOString() ?? null,
    }
  }

  /** Fiche de l'import quand on la connaît, sinon l'écran du flux. */
  private href(): string {
    const { kind, params } = this.resource
    if (kind === 'import' && typeof params.importJobId === 'number') {
      return urlFor('admin.imports.show', { locale: this.locale, id: params.importJobId })
    }
    return urlFor(taskRouteOf(kind), { locale: this.locale })
  }
}
