/**
 * Files de la queue (#333). Chaque job déclare la sienne dans `static options`.
 *
 * - `critical` : ce qu'un utilisateur attend (mails transactionnels, mails entrants).
 * - `default`  : indexation unitaire, crons, purges, événements.
 * - `bulk`     : traitements de masse (imports, miniatures, traductions, réindexations).
 *
 * L'ordre du tableau est l'ordre de priorité : un worker qui sert plusieurs files
 * vide `critical` avant de regarder `default`, puis `bulk`.
 */
export const QUEUE_NAMES = ['critical', 'default', 'bulk'] as const
export type QueueName = (typeof QUEUE_NAMES)[number]

export const QUEUES = {
  critical: 'critical',
  default: 'default',
  bulk: 'bulk',
} as const satisfies Record<QueueName, QueueName>

/** Concurrence d'un worker quand `QUEUE_CONCURRENCY` est absente. */
export const QUEUE_DEFAULT_CONCURRENCY = 5

/**
 * Priorités d'un job dans sa file (plus petit = plus prioritaire).
 * `normal` : priorité par défaut de @boringnode/queue (mail transactionnel).
 * `background` : envois de masse (annonces, rappels, mails d'abonnement, rejeu
 * groupé de la dead-letter) qui ne doivent pas passer devant un mail
 * transactionnel de la même file `critical`.
 */
export const QUEUE_PRIORITIES = {
  normal: 5,
  background: 8,
} as const
