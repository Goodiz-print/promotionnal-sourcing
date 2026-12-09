import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import {
  createIndexConcurrently,
  createIndexesConcurrently,
  dropIndexesConcurrently,
  isInvalidIndex,
} from '#database/concurrent_index'
import { isUniqueViolation } from '#shared/helpers/database'

const TABLE = 'concurrent_index_probe'
const INDEX = {
  name: 'concurrent_index_probe_code_unique',
  table: TABLE,
  columns: 'code',
  unique: true,
}

/**
 * `createIndexConcurrently` (migrations 035 et 036, #225). Pas de
 * `useDatabase` : `CREATE INDEX CONCURRENTLY` est interdit dans une
 * transaction, le groupe travaille donc sur sa propre table, créée et retirée.
 */
test.group('createIndexConcurrently', (group) => {
  group.each.setup(async () => {
    await db.rawQuery(`DROP TABLE IF EXISTS ${TABLE}`)
    await db.rawQuery(`CREATE TABLE ${TABLE} (id serial PRIMARY KEY, code text)`)
    return () => db.rawQuery(`DROP TABLE IF EXISTS ${TABLE}`)
  })

  test('construit un index valide, qui fait respecter l’unicité', async ({ assert }) => {
    await createIndexConcurrently(db.connection(), INDEX)

    assert.isFalse(await isInvalidIndex(db.connection(), INDEX.name))
    await db.table(TABLE).insert({ code: 'A' })
    const error = await db
      .table(TABLE)
      .insert({ code: 'A' })
      .catch((err: unknown) => err)
    assert.isTrue(isUniqueViolation(error))
  })

  test('après un échec, retire l’index invalide et le reconstruit', async ({ assert }) => {
    await db.table(TABLE).multiInsert([{ code: 'A' }, { code: 'A' }])
    await assert.rejects(() => createIndexConcurrently(db.connection(), INDEX))
    assert.isTrue(await isInvalidIndex(db.connection(), INDEX.name))

    await db.rawQuery(`DELETE FROM ${TABLE} WHERE id = (SELECT max(id) FROM ${TABLE})`)
    await createIndexConcurrently(db.connection(), INDEX)

    assert.isFalse(await isInvalidIndex(db.connection(), INDEX.name))
  })

  test('un index absent n’est pas invalide', async ({ assert }) => {
    assert.isFalse(await isInvalidIndex(db.connection(), 'concurrent_index_probe_missing'))
  })
})

/** Index présents sur la table sonde, par nom. */
async function probeIndexNames(): Promise<string[]> {
  const result = await db.rawQuery(`SELECT indexname FROM pg_indexes WHERE tablename = ?`, [TABLE])
  return (result.rows as { indexname: string }[]).map((row) => row.indexname).sort()
}

/** Un index simple et un index partiel, comme ceux de la migration des chemins chauds (#335). */
const INDEXES = [
  { name: 'concurrent_index_probe_code_index', table: TABLE, columns: 'code' },
  {
    name: 'concurrent_index_probe_code_id_index',
    table: TABLE,
    columns: 'code, id',
    where: 'code IS NOT NULL',
  },
]

test.group('createIndexesConcurrently / dropIndexesConcurrently', (group) => {
  group.each.setup(async () => {
    await db.rawQuery(`DROP TABLE IF EXISTS ${TABLE}`)
    await db.rawQuery(`CREATE TABLE ${TABLE} (id serial PRIMARY KEY, code text)`)
    return () => db.rawQuery(`DROP TABLE IF EXISTS ${TABLE}`)
  })

  test('construit chaque index, valide, et se rejoue sans erreur', async ({ assert }) => {
    await createIndexesConcurrently(db.connection(), INDEXES)
    await createIndexesConcurrently(db.connection(), INDEXES)

    const names = await probeIndexNames()
    assert.includeMembers(
      names,
      INDEXES.map((index) => index.name)
    )
    const invalid = await Promise.all(
      INDEXES.map((index) => isInvalidIndex(db.connection(), index.name))
    )
    assert.deepEqual(invalid, [false, false])
  })

  test('crée l’index partiel avec son prédicat', async ({ assert }) => {
    await createIndexesConcurrently(db.connection(), INDEXES)

    const result = await db.rawQuery(`SELECT indexdef FROM pg_indexes WHERE indexname = ?`, [
      INDEXES[1].name,
    ])
    assert.include(result.rows[0].indexdef, 'WHERE (code IS NOT NULL)')
  })

  test('retire les index nommés et ignore les absents', async ({ assert }) => {
    await createIndexesConcurrently(db.connection(), INDEXES)

    await dropIndexesConcurrently(db.connection(), [
      ...INDEXES.map((index) => index.name),
      'concurrent_index_probe_missing',
    ])

    assert.deepEqual(await probeIndexNames(), [`${TABLE}_pkey`])
  })

  test('sans index à traiter, ne fait rien', async ({ assert }) => {
    await createIndexesConcurrently(db.connection(), [])
    await dropIndexesConcurrently(db.connection(), [])

    assert.deepEqual(await probeIndexNames(), [`${TABLE}_pkey`])
  })
})
