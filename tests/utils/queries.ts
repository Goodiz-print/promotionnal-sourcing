import pg from 'pg'

/**
 * Requêtes SQL émises pendant un bloc de test, lues au niveau du pilote `pg`.
 *
 * Pourquoi pas l'événement `db:query` de Lucid : il n'est émis que si `debug`
 * est actif sur la connexion, et la transaction globale des tests fige ce
 * réglage à son ouverture. Le pilote voit tout, transaction comprise ; les
 * ordres de transaction (`BEGIN`, `SAVEPOINT`, `ROLLBACK`…) sont écartés pour
 * ne garder que les lectures et écritures.
 */
export interface QueryRecorder {
  /** Texte SQL des requêtes enregistrées, dans l'ordre d'émission. */
  readonly queries: string[]
  /** Arrête l'enregistrement (à appeler même si le test échoue : `cleanup`). */
  stop(): void
}

const TRANSACTION_STATEMENT = /^\s*(begin|commit|rollback|savepoint|release)\b/i

function sqlOf(config: unknown): string {
  if (typeof config === 'string') return config
  const text = (config as { text?: unknown } | null)?.text
  return typeof text === 'string' ? text : ''
}

export function recordQueries(): QueryRecorder {
  const queries: string[] = []
  const original = pg.Client.prototype.query

  pg.Client.prototype.query = function (this: pg.Client, ...args: unknown[]) {
    const sql = sqlOf(args[0])
    if (!TRANSACTION_STATEMENT.test(sql)) queries.push(sql)
    return (original as (...params: unknown[]) => unknown).apply(this, args)
  } as typeof original

  return {
    queries,
    stop: () => {
      pg.Client.prototype.query = original
    },
  }
}

/**
 * Requêtes SQL émises pendant `action`, enregistrement arrêté même en cas
 * d'échec. Sert à verrouiller le nombre de requêtes d'un chemin chaud (#338).
 */
export async function queriesDuring(action: () => Promise<unknown>): Promise<string[]> {
  const recorder = recordQueries()
  try {
    await action()
  } finally {
    recorder.stop()
  }
  return recorder.queries
}

/** Requêtes qui lisent l'adhésion d'un utilisateur (`organization_users`). */
export function membershipQueries(queries: string[]): string[] {
  return queries.filter((sql) => /from "organization_users"/i.test(sql))
}
