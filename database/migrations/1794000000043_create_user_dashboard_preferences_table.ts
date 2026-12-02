import { BaseSchema } from '@adonisjs/lucid/schema'
import { DASHBOARD_KINDS } from '#shared/types/dashboard'

/**
 * Disposition des widgets d'un tableau de bord, par utilisateur : `widgets`
 * liste `{ key, visible }` dans l'ordre d'affichage. Une ligne par utilisateur
 * et par tableau de bord (`admin`, `organization`) ; sans ligne, la disposition
 * par défaut s'applique.
 */
export default class extends BaseSchema {
  protected tableName = 'user_dashboard_preferences'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table
        .integer('user_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')
      table.enum('dashboard', [...DASHBOARD_KINDS]).notNullable()
      table.jsonb('widgets').notNullable().defaultTo('[]')
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()

      table.unique(['user_id', 'dashboard'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
