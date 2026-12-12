import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { AttributeFactory } from '#database/factories/attribute_factory'
import { CategoryAttributeFactory } from '#database/factories/category_attribute_factory'
import { CategoryFactory } from '#database/factories/category_factory'
import AdminAuditLog from '#models/admin_audit_log'
import CategoryAttribute from '#models/category_attribute'
import CategoryAttributeService from '#services/category_attribute_service'
import { useDatabase } from '#tests/utils/setup'
import type { AdminActionContext } from '#shared/types/admin_audit'

/**
 * Réglage « affiché par défaut » d'un lien catégorie-attribut (ADR 0009,
 * incrément 7), contre la base. Les routes sont couvertes par
 * `admin_attribute_settings.spec.ts` et `admin_category_attributes.spec.ts`.
 */
const CONTEXT: AdminActionContext = { actor: null, ip: null }

const service = () => app.container.make(CategoryAttributeService)

async function makePivot(overrides: Partial<CategoryAttribute> = {}): Promise<CategoryAttribute> {
  const category = await CategoryFactory.create()
  const attribute = await AttributeFactory.create()
  return CategoryAttributeFactory.merge({
    categoryId: category.id,
    attributeId: attribute.id,
    isRequiredForPublication: false,
    isFilter: true,
    position: 3,
    ...overrides,
  }).create()
}

function updatesOf(pivot: CategoryAttribute) {
  return AdminAuditLog.query()
    .where('action', 'category_attribute.updated')
    .where('targetId', pivot.id)
}

test.group('CategoryAttributeService — affiché par défaut', (group) => {
  useDatabase(group)

  test('add rend le lien visible par défaut', async ({ assert }) => {
    const links = await service()
    const category = await CategoryFactory.create()
    const attribute = await AttributeFactory.create()

    const pivot = await links.add(category, { attributeId: attribute.id }, CONTEXT)

    const stored = await CategoryAttribute.findOrFail(pivot.id)
    assert.isTrue(stored.isDefaultVisible)
    assert.equal(stored.managedBy, 'admin')
  })

  test('add range le lien sous « plus de filtres » quand c’est demandé', async ({ assert }) => {
    const links = await service()
    const category = await CategoryFactory.create()
    const attribute = await AttributeFactory.create()

    const pivot = await links.add(
      category,
      { attributeId: attribute.id, isFilter: true, isDefaultVisible: false },
      CONTEXT
    )

    const stored = await CategoryAttribute.findOrFail(pivot.id)
    assert.isFalse(stored.isDefaultVisible)
    assert.isTrue(stored.isFilter)
  })

  test('update bascule « affiché par défaut » et trace l’avant / après', async ({ assert }) => {
    const links = await service()
    const pivot = await makePivot()

    const result = await links.update(pivot, { isDefaultVisible: false }, CONTEXT)

    assert.isTrue(result.changed)
    const stored = await CategoryAttribute.findOrFail(pivot.id)
    assert.isFalse(stored.isDefaultVisible)
    const audit = await updatesOf(pivot).firstOrFail()
    assert.deepEqual(audit.changes?.before, {
      isRequiredForPublication: false,
      isFilter: true,
      isDefaultVisible: true,
      position: 3,
    })
    assert.deepEqual(audit.changes?.after, {
      isRequiredForPublication: false,
      isFilter: true,
      isDefaultVisible: false,
      position: 3,
    })
  })

  test('update ne modifie que les champs fournis', async ({ assert }) => {
    const links = await service()
    const pivot = await makePivot({ isDefaultVisible: false })

    await links.update(pivot, { isRequiredForPublication: true, position: 9 }, CONTEXT)

    const stored = await CategoryAttribute.findOrFail(pivot.id)
    assert.isTrue(stored.isRequiredForPublication)
    assert.equal(stored.position, 9)
    assert.isTrue(stored.isFilter)
    assert.isFalse(stored.isDefaultVisible)
  })

  test('update sans changement n’écrit rien et ne trace rien', async ({ assert }) => {
    const links = await service()
    const pivot = await makePivot()

    const result = await links.update(
      pivot,
      { isDefaultVisible: true, isFilter: true, position: 3 },
      CONTEXT
    )

    assert.isFalse(result.changed)
    assert.lengthOf(await updatesOf(pivot), 0)
  })

  test('un lien du référentiel reste géré par le référentiel après modification', async ({
    assert,
  }) => {
    const links = await service()
    const pivot = await makePivot({ managedBy: 'spec' })

    await links.update(pivot, { isDefaultVisible: false }, CONTEXT)

    const stored = await CategoryAttribute.findOrFail(pivot.id)
    assert.isFalse(stored.isDefaultVisible)
    assert.equal(stored.managedBy, 'spec')
  })
})
