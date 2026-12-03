import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Journal des recherches : `session_key` (empreinte de la session du visiteur,
 * jamais son identifiant) permet de reconnaître les recherches successives d'un
 * même visiteur anonyme — fusion des frappes partielles de la recherche en
 * direct, dédoublonnage. Effacée avec `user_id` à la pseudonymisation (90 jours).
 */
export default class extends BaseSchema {
  protected tableName = 'search_events'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('session_key', 64).nullable()
      table.index(['session_key', 'source', 'created_at'])
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropIndex(['session_key', 'source', 'created_at'])
      table.dropColumn('session_key')
    })
  }
}
