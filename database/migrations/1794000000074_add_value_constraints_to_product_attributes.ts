import { BaseSchema } from '@adonisjs/lucid/schema'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import { createIndexConcurrently, dropIndexesConcurrently } from '#database/concurrent_index'
import type { ConcurrentIndex } from '#shared/types/database'

const TABLE = 'product_attributes'
const SINGLE_VALUE_CHECK = 'product_attributes_single_value_check'

/** Une seule valeur scalaire (nombre, texte, oui / non) par produit et par attribut. */
const SCALAR_INDEX: ConcurrentIndex = {
  name: 'product_attributes_scalar_unique',
  table: TABLE,
  columns: 'product_id, attribute_id',
  where: 'attribute_value_id IS NULL',
  unique: true,
}

/** Lignes qui ne portent pas exactement une des quatre valeurs. */
const INVALID_ROWS_SQL = `
  SELECT count(*)::int AS total FROM ${TABLE}
  WHERE num_nonnulls(attribute_value_id, value_number, value_string, value_boolean) <> 1`

/** Couples (produit, attribut) qui portent plusieurs valeurs scalaires. */
const DUPLICATE_SCALARS_SQL = `
  SELECT count(*)::int AS total FROM (
    SELECT 1 FROM ${TABLE} WHERE attribute_value_id IS NULL
    GROUP BY product_id, attribute_id HAVING count(*) > 1
  ) AS duplicates`

/**
 * Garde-fous de `product_attributes` (ADR 0009), posés hors transaction pour ne
 * pas bloquer les écritures des imports :
 *
 * - index unique partiel `(product_id, attribute_id) WHERE attribute_value_id IS
 *   NULL`, construit `CONCURRENTLY` : un produit ne porte qu'un nombre, un texte
 *   ou un oui / non par attribut (plusieurs valeurs de liste restent permises,
 *   l'unicité existante `(product_id, attribute_id, attribute_value_id)` les couvre) ;
 * - `CHECK` « exactement une des quatre valeurs renseignée », ajouté `NOT VALID`
 *   (verrou bref, sans lecture de la table) puis validé (lecture sans bloquer
 *   les écritures).
 *
 * La migration compte d'abord les lignes en infraction et s'arrête avec un
 * message clair s'il y en a : rien n'est alors modifié, elle se relance telle
 * quelle après correction des données.
 */
export default class extends BaseSchema {
  static disableTransactions = true

  async up() {
    this.defer(async (db) => {
      await assertNoViolation(db, INVALID_ROWS_SQL, 'sans valeur ou avec plusieurs valeurs')
      await assertNoViolation(db, DUPLICATE_SCALARS_SQL, 'en double pour un même attribut scalaire')
      await createIndexConcurrently(db, SCALAR_INDEX)
      await db.rawQuery(`ALTER TABLE ${TABLE} DROP CONSTRAINT IF EXISTS ${SINGLE_VALUE_CHECK}`)
      await db.rawQuery(
        `ALTER TABLE ${TABLE} ADD CONSTRAINT ${SINGLE_VALUE_CHECK}
         CHECK (num_nonnulls(attribute_value_id, value_number, value_string, value_boolean) = 1) NOT VALID`
      )
      await db.rawQuery(`ALTER TABLE ${TABLE} VALIDATE CONSTRAINT ${SINGLE_VALUE_CHECK}`)
    })
  }

  async down() {
    this.defer(async (db) => {
      await db.rawQuery(`ALTER TABLE ${TABLE} DROP CONSTRAINT IF EXISTS ${SINGLE_VALUE_CHECK}`)
      await dropIndexesConcurrently(db, [SCALAR_INDEX.name])
    })
  }
}

/** Arrête la migration si la requête de comptage trouve des lignes en infraction. */
async function assertNoViolation(
  db: QueryClientContract,
  countSql: string,
  description: string
): Promise<void> {
  const { rows } = await db.rawQuery(countSql)
  const total = Number((rows as { total: number }[])[0]?.total ?? 0)
  if (total === 0) return
  throw new Error(
    `product_attributes : ${total} ligne(s) ${description}. Corriger ces lignes puis relancer la migration (rien n'a été modifié).`
  )
}
