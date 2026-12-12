import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import AdminAuditLog from '#models/admin_audit_log'
import Attribute from '#models/attribute'
import AttributeValue from '#models/attribute_value'
import AttributeService from '#services/attribute_service'
import SearchSyncService from '#services/search_sync_service'
import { createNamedAttribute, createValues, valueOrder } from '#tests/utils/attributes'
import { warmReferenceCache } from '#tests/utils/reference_data'
import { useDatabase } from '#tests/utils/setup'
import type { AdminActionContext } from '#shared/types/admin_audit'

/**
 * Réglages de filtre d'un attribut et ordre de ses valeurs (ADR 0009,
 * incrément 7), contre la base. Les routes sont couvertes par
 * `admin_attribute_settings.spec.ts`.
 */
const CONTEXT: AdminActionContext = { actor: null, ip: null }

const service = () => app.container.make(AttributeService)
const storedAttribute = (id: number) => Attribute.findOrFail(id)
const storedValue = (id: number) => AttributeValue.findOrFail(id)

function auditOf(action: string, targetId: number) {
  return AdminAuditLog.query().where('action', action).where('targetId', targetId)
}

test.group('AttributeService — réglages de filtre', (group) => {
  useDatabase(group)

  test('create écrit les réglages fournis', async ({ assert }) => {
    const attributes = await service()
    const created = await attributes.create(
      {
        slug: 'tailles-test',
        type: 'enum',
        isMultiple: true,
        filterMode: 'all',
        isVariantAxis: true,
        sourceLocale: 'fr',
        translations: { fr: { name: 'Tailles' } },
      },
      CONTEXT
    )

    const stored = await storedAttribute(created.id)
    assert.isTrue(stored.isMultiple)
    assert.equal(stored.filterMode, 'all')
    assert.isTrue(stored.isVariantAxis)
    assert.equal(stored.managedBy, 'admin')
  })

  test('create sans réglage garde les défauts (liste simple en OU)', async ({ assert }) => {
    const attributes = await service()
    const created = await attributes.create(
      {
        slug: 'grammage-test',
        type: 'number',
        sourceLocale: 'fr',
        translations: { fr: { name: 'Grammage' } },
      },
      CONTEXT
    )

    const stored = await storedAttribute(created.id)
    assert.isFalse(stored.isMultiple)
    assert.equal(stored.filterMode, 'any')
    assert.isFalse(stored.isVariantAxis)
    assert.isTrue(stored.isFilterable)
  })

  test('update modifie les trois réglages, trace l’avant / après et invalide le cache', async ({
    assert,
  }) => {
    const attributes = await service()
    const attribute = await createNamedAttribute('Tailles')
    const cache = await warmReferenceCache(['attributes'])

    await attributes.update(
      attribute,
      { isMultiple: true, filterMode: 'all', isVariantAxis: true },
      CONTEXT
    )

    const stored = await storedAttribute(attribute.id)
    assert.isTrue(stored.isMultiple)
    assert.equal(stored.filterMode, 'all')
    assert.isTrue(stored.isVariantAxis)
    assert.isFalse(cache.has('attributes'), 'cache des attributs invalidé')

    const audit = await auditOf('attribute.updated', attribute.id).firstOrFail()
    assert.include(audit.changes?.before, {
      isMultiple: false,
      filterMode: 'any',
      isVariantAxis: false,
    })
    assert.include(audit.changes?.after, {
      isMultiple: true,
      filterMode: 'all',
      isVariantAxis: true,
    })
  })

  test('update ne touche pas aux réglages absents de la saisie', async ({ assert }) => {
    const attributes = await service()
    const attribute = await createNamedAttribute('Tailles', {
      isMultiple: true,
      filterMode: 'all',
      isVariantAxis: true,
    })

    await attributes.update(attribute, { unit: 'cm', isVariantAxis: false }, CONTEXT)

    const stored = await storedAttribute(attribute.id)
    assert.equal(stored.unit, 'cm')
    assert.isTrue(stored.isMultiple)
    assert.equal(stored.filterMode, 'all')
    assert.isFalse(stored.isVariantAxis)
  })

  test('update efface l’unité quand elle est nulle', async ({ assert }) => {
    const attributes = await service()
    const attribute = await createNamedAttribute('Grammage', { type: 'number', unit: 'g' })

    await attributes.update(attribute, { unit: null }, CONTEXT)

    const stored = await storedAttribute(attribute.id)
    assert.isNull(stored.unit)
  })

  test('un attribut du référentiel reste géré par le référentiel après modification', async ({
    assert,
  }) => {
    const attributes = await service()
    const attribute = await createNamedAttribute('Matière', { managedBy: 'spec' })

    await attributes.update(attribute, { isMultiple: true }, CONTEXT)

    const stored = await storedAttribute(attribute.id)
    assert.isTrue(stored.isMultiple)
    assert.equal(stored.managedBy, 'spec')
  })

  test('update refuse un attribut sans nom dans sa langue source', async ({ assert }) => {
    const attributes = await service()
    const attribute = await createNamedAttribute('Matière')
    await attribute.related('translations').query().delete()

    await assert.rejects(() => attributes.update(attribute, { isMultiple: true }, CONTEXT))
    const stored = await storedAttribute(attribute.id)
    assert.isFalse(stored.isMultiple)
  })
})

test.group('AttributeService — ordre des valeurs', (group) => {
  useDatabase(group)

  test('moveValue descend une valeur et renumérote des positions toutes à zéro', async ({
    assert,
  }) => {
    const attributes = await service()
    const attribute = await createNamedAttribute('Tailles')
    const [a] = await createValues(attribute, ['a', 'b', 'c'])
    const cache = await warmReferenceCache(['attributeValues'])

    const moved = await attributes.moveValue(a, 'down', CONTEXT)

    assert.isTrue(moved)
    assert.deepEqual(await valueOrder(attribute), ['b', 'a', 'c'])
    const positions = await AttributeValue.query()
      .where('attributeId', attribute.id)
      .orderBy('position')
    assert.deepEqual(
      positions.map((value) => [value.slug, value.position]),
      [
        ['b', 0],
        ['a', 1],
        ['c', 2],
      ]
    )
    assert.isFalse(cache.has('attributeValues'), 'cache des valeurs invalidé')
  })

  test('moveValue monte une valeur en suivant les positions, pas les slugs', async ({ assert }) => {
    const attributes = await service()
    const attribute = await createNamedAttribute('Tailles')
    // Ordre affiché : z (0), m (1), a (2).
    const values = await createValues(attribute, ['z', 'm', 'a'], (index) => index)

    const moved = await attributes.moveValue(values[2], 'up', CONTEXT)

    assert.isTrue(moved)
    assert.deepEqual(await valueOrder(attribute), ['z', 'a', 'm'])
  })

  test('moveValue trace l’ordre avant / après', async ({ assert }) => {
    const attributes = await service()
    const attribute = await createNamedAttribute('Tailles')
    const [a, b] = await createValues(attribute, ['a', 'b'])

    await attributes.moveValue(a, 'down', CONTEXT)

    const audit = await auditOf('attribute_value.reordered', a.id).firstOrFail()
    assert.equal(audit.targetType, 'attribute_value')
    assert.deepEqual(audit.changes?.before, { order: `${a.id},${b.id}` })
    assert.deepEqual(audit.changes?.after, { order: `${b.id},${a.id}`, direction: 'down' })
  })

  test('moveValue est sans effet en bout de liste : ni écriture, ni audit, ni invalidation', async ({
    assert,
  }) => {
    const attributes = await service()
    const attribute = await createNamedAttribute('Tailles')
    const [a, , c] = await createValues(attribute, ['a', 'b', 'c'])
    const cache = await warmReferenceCache(['attributeValues'])

    const up = await attributes.moveValue(a, 'up', CONTEXT)
    const down = await attributes.moveValue(c, 'down', CONTEXT)

    assert.isFalse(up)
    assert.isFalse(down)
    const positions = await AttributeValue.query().where('attributeId', attribute.id)
    assert.isTrue(positions.every((value) => value.position === 0))
    assert.lengthOf(await AdminAuditLog.query().where('action', 'attribute_value.reordered'), 0)
    assert.isTrue(cache.has('attributeValues'))
  })

  test('moveValue ne touche pas aux valeurs d’un autre attribut', async ({ assert }) => {
    const attributes = await service()
    const attribute = await createNamedAttribute('Tailles')
    const other = await createNamedAttribute('Couleurs')
    const [a] = await createValues(attribute, ['a', 'b'])
    await createValues(other, ['x', 'y'], () => 7)

    await attributes.moveValue(a, 'down', CONTEXT)

    const untouched = await AttributeValue.query().where('attributeId', other.id)
    assert.isTrue(untouched.every((value) => value.position === 7))
  })

  test('moveValue garde le gestionnaire des valeurs et ne rafraîchit pas l’index', async ({
    assert,
  }) => {
    const attributes = await service()
    const attribute = await createNamedAttribute('Tailles', { managedBy: 'spec' })
    const [a, b] = await createValues(attribute, ['a', 'b'])
    await a.merge({ managedBy: 'spec' }).save()
    let settingsRefreshes = 0
    app.container.swap(SearchSyncService, () => {
      return {
        queueSettings: async () => {
          settingsRefreshes++
        },
      } as unknown as SearchSyncService
    })

    try {
      await attributes.moveValue(a, 'down', CONTEXT)
    } finally {
      app.container.restore(SearchSyncService)
    }

    const [storedA, storedB] = [await storedValue(a.id), await storedValue(b.id)]
    assert.equal(storedA.managedBy, 'spec')
    assert.equal(storedB.managedBy, 'admin')
    assert.equal(settingsRefreshes, 0)
  })
})
