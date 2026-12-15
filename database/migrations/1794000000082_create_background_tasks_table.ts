import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Registre des tâches de fond lancées depuis le back-office : il alimente le
 * bandeau des tâches en cours (une ligne par demande, rattachée à son auteur).
 * Les tables métier (`import_jobs`, `search_runs`, `announcements`) restent la
 * référence de leur flux ; ce registre n'en est que la projection pour l'auteur.
 * Voir `docs/queue.md`.
 */
export default class extends BaseSchema {
  protected tableName = 'background_tasks'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table
        .integer('user_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')
      table.string('kind', 40).notNullable()
      table.string('status', 20).notNullable().defaultTo('pending')
      // Contexte du libellé et du lien (entité, identifiant de l'import…).
      table.jsonb('params').notNullable().defaultTo('{}')
      // `null` : total inconnu (barre de progression indéterminée).
      table.integer('total').nullable()
      table.integer('processed').notNullable().defaultTo(0)
      table.integer('failed_count').notNullable().defaultTo(0)
      // Rattrapage des traductions : le total n'est sûr qu'une fois la mise en file finie.
      table.boolean('enqueue_done').notNullable().defaultTo(false)
      table.text('error').nullable()
      table.timestamp('started_at').nullable()
      table.timestamp('finished_at').nullable()
      table.timestamp('dismissed_at').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()

      table.index(['user_id', 'status'])
      table.index(['user_id', 'finished_at'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
