import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Version de chaque jeu de données de référence (#338) : un compteur par `kind`
 * du cache (`REFERENCE_DATA_KINDS`), incrémenté à chaque invalidation. Le cache
 * est propre à chaque process ; il lit ces compteurs (au plus toutes les
 * `REFERENCE_DATA_VERSION_CHECK_MS`) pour oublier un jeu modifié par un autre
 * process (worker, import, autre instance web).
 */
export default class extends BaseSchema {
  protected tableName = 'reference_data_versions'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.string('kind', 50).primary()
      table.bigInteger('version').notNullable().defaultTo(0)
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
