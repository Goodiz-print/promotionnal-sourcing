import db from '@adonisjs/lucid/services/db'
import { REFERENCE_DATA_KINDS } from '#shared/types/reference_data'
import type { ReferenceDataKind, ReferenceDataVersionStore } from '#shared/types/reference_data'

const TABLE = 'reference_data_versions'

/**
 * Compteurs de version du cache des données de référence, en base : ils
 * propagent une invalidation d'un process à l'autre (web, worker, imports).
 * Accès par `db` (aucun modèle Lucid) : le cache est utilisé depuis les jobs.
 */
export default class DatabaseReferenceDataVersionStore implements ReferenceDataVersionStore {
  async read(): Promise<ReadonlyMap<ReferenceDataKind, number>> {
    const rows: { kind: string; version: string | number }[] = await db
      .from(TABLE)
      .select('kind', 'version')
    const known = new Set<string>(REFERENCE_DATA_KINDS)
    return new Map(
      rows
        .filter((row) => known.has(row.kind))
        .map((row) => [row.kind as ReferenceDataKind, Number(row.version)])
    )
  }

  async bump(kinds: readonly ReferenceDataKind[]): Promise<void> {
    if (kinds.length === 0) return
    const values = kinds.map(() => '(?, 1)').join(', ')
    await db.rawQuery(
      `insert into ${TABLE} (kind, version) values ${values}
       on conflict (kind) do update set version = ${TABLE}.version + 1`,
      [...kinds]
    )
  }
}
