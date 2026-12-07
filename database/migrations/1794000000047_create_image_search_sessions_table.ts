import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Sessions de recherche par image (lot 3 de la recherche) : le **vecteur** de la
 * photo envoyée et les filtres que sa description a déduits, gardés une heure
 * pour que la frappe et les facettes affinent la recherche sans renvoyer la
 * photo. La photo elle-même n'est jamais conservée. Le jeton (`id`, UUID) voyage
 * dans l'URL (`image=<uuid>`) et n'est honoré que pour l'utilisateur qui l'a
 * créé. `embedding` est `NULL` quand la similarité est éteinte (repli sur les
 * mots-clés). Purge nocturne par `PurgeImageSearchSessionsJob`.
 */
export default class extends BaseSchema {
  protected tableName = 'image_search_sessions'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table
        .integer('user_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')
      table.string('model', 100).nullable()
      table.specificType('embedding', 'real[]').nullable()
      table.jsonb('filters').notNullable().defaultTo('{}')
      table.timestamp('expires_at').notNullable()
      table.timestamp('created_at').notNullable()

      table.index(['expires_at'])
      table.index(['user_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
