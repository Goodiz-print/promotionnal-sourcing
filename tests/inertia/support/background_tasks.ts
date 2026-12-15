import type { BackgroundTaskView } from '#shared/types/background_task'

/** Fabriques et dictionnaire des specs du bandeau des tâches de fond. */

export const backgroundTaskTranslations: Record<string, string> = {
  'admin.backgroundTasks.region': 'Tâches en cours',
  'admin.backgroundTasks.kinds.translation_backfill': 'Rattrapage des traductions',
  'admin.backgroundTasks.kinds.import': 'Import du catalogue',
  'admin.backgroundTasks.kinds.search_reindex': 'Réindexation de la recherche',
  'admin.backgroundTasks.statuses.pending': 'En attente',
  'admin.backgroundTasks.statuses.succeeded': 'Terminé',
  'admin.backgroundTasks.failedReason': 'La tâche a échoué.',
  'admin.backgroundTasks.progressLabel': 'Avancement : {label}',
  'admin.backgroundTasks.view': 'Voir',
  'admin.backgroundTasks.dismiss': 'Fermer',
  'admin.backgroundTasks.previous': 'Tâche précédente',
  'admin.backgroundTasks.next': 'Tâche suivante',
  'admin.backgroundTasks.counter': '{index} / {count}',
  'admin.backgroundTasks.toast.succeeded': '{label} : terminé.',
  'admin.backgroundTasks.toast.failed': '{label} : échec.',
  'admin.ai.entities.product': 'Produit',
}

export function makeBackgroundTask(
  overrides: Partial<BackgroundTaskView> = {}
): BackgroundTaskView {
  return {
    id: 1,
    kind: 'translation_backfill',
    status: 'running',
    processed: 412,
    total: 1834,
    failedCount: 0,
    percent: 22,
    label: { entity: null, supplierName: null, title: null },
    href: '/fr/admin/ai',
    error: null,
    finishedAt: null,
    ...overrides,
  }
}
