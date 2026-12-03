import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Recherches populaires (lot 2 de la recherche) : agrégat quotidien du journal
 * `search_events`, par langue — les termes qui ont trouvé des résultats et que
 * plusieurs sessions distinctes ont saisis. Recalculé en entier chaque nuit par
 * `RefreshPopularSearchesJob` : aucune donnée personnelle (ni utilisateur, ni
 * session), seulement un terme et un compteur.
 */
export default class extends BaseSchema {
  protected tableName = 'popular_searches'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table.string('locale', 5).notNullable()
      table.string('query', 200).notNullable()
      table.integer('sessions_count').unsigned().notNullable()
      table.timestamp('computed_at').notNullable()

      table.unique(['locale', 'query'])
      table.index(['locale', 'sessions_count'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
