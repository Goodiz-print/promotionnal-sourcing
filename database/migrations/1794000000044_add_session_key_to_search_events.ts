import { BaseSchema } from '@adonisjs/lucid/schema'
import { createIndexConcurrently } from '#database/concurrent_index'
import { dropIndexConcurrentlySql } from '#shared/helpers/database'

const TABLE = 'search_events'
const SESSION_INDEX = 'search_events_session_key_source_created_at_index'

/**
 * Journal des recherches : `session_key` (empreinte de la session du visiteur,
 * jamais son identifiant) permet de reconnaître les recherches successives d'un
 * même visiteur anonyme — fusion des frappes partielles de la recherche en
 * direct, dédoublonnage. Effacée avec `user_id` à la pseudonymisation (90 jours).
 *
 * `search_events` reçoit en continu les écritures de la queue : l'index est
 * construit et retiré `CONCURRENTLY`, hors transaction, sans les bloquer.
 * L'ajout d'une colonne nullable ne réécrit pas la table. Après un échec, la
 * migration se relance telle quelle.
 */
export default class extends BaseSchema {
  static disableTransactions = true

  async up() {
    this.defer(async (db) => {
      await db.rawQuery(`ALTER TABLE ${TABLE} ADD COLUMN IF NOT EXISTS session_key varchar(64)`)
      await createIndexConcurrently(db, {
        name: SESSION_INDEX,
        table: TABLE,
        columns: 'session_key, source, created_at',
      })
    })
  }

  async down() {
    this.defer(async (db) => {
      await db.rawQuery(dropIndexConcurrentlySql(SESSION_INDEX))
      await db.rawQuery(`ALTER TABLE ${TABLE} DROP COLUMN IF EXISTS session_key`)
    })
  }
}
