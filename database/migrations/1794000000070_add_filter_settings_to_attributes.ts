import { BaseSchema } from '@adonisjs/lucid/schema'

const FILTER_MODE_CHECK = 'attributes_filter_mode_check'
const MANAGED_BY_CHECK = 'attributes_managed_by_check'

/**
 * Réglages de filtre d'un attribut (filtres par catégorie, ADR 0009) :
 *
 * - `is_multiple` : « liste multiple », un produit porte plusieurs valeurs ;
 * - `filter_mode` : `any` = deux valeurs cochées se combinent en OU, `all` = en
 *   ET. Distinct de `is_multiple` (couleur et matière : multiples mais en OU) ;
 * - `is_variant_axis` : proposé sur chaque déclinaison (couleur, nuance, taille) ;
 * - `managed_by` : `spec` = ligne gérée par le référentiel versionné, réécrite
 *   à chaque déploiement ; `admin` = ligne créée ou reprise par l'admin.
 *
 * Uniquement des ajouts avec défaut en base : l'ancienne version de
 * l'application, qui tourne encore pendant la bascule, écrit sans ces colonnes.
 */
export default class extends BaseSchema {
  protected tableName = 'attributes'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.boolean('is_multiple').notNullable().defaultTo(false)
      table.string('filter_mode', 10).notNullable().defaultTo('any')
      table.boolean('is_variant_axis').notNullable().defaultTo(false)
      table.string('managed_by', 10).notNullable().defaultTo('admin')
    })
    this.schema.raw(
      `ALTER TABLE ${this.tableName} ADD CONSTRAINT ${FILTER_MODE_CHECK} CHECK (filter_mode IN ('any', 'all'))`
    )
    this.schema.raw(
      `ALTER TABLE ${this.tableName} ADD CONSTRAINT ${MANAGED_BY_CHECK} CHECK (managed_by IN ('admin', 'spec'))`
    )
  }

  async down() {
    this.schema.raw(`ALTER TABLE ${this.tableName} DROP CONSTRAINT IF EXISTS ${FILTER_MODE_CHECK}`)
    this.schema.raw(`ALTER TABLE ${this.tableName} DROP CONSTRAINT IF EXISTS ${MANAGED_BY_CHECK}`)
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumns('is_multiple', 'filter_mode', 'is_variant_axis', 'managed_by')
    })
  }
}
