import { CategoryFactory } from '#database/factories/category_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { ProductTranslationFactory } from '#database/factories/product_translation_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { createMember } from '#tests/utils/organizations'
import type Organization from '#models/organization'
import type Product from '#models/product'
import type User from '#models/user'

export interface SupplierOrg {
  organization: Organization
  owner: User
}

export interface SupplierOrgWithProduct extends SupplierOrg {
  product: Product
}

/**
 * Organisation fournisseur (`supplier`) avec son owner : point de départ de
 * la quasi-totalité des specs de l'espace fournisseur.
 */
export async function createSupplierOrg(
  overrides: Partial<{ name: string }> = {}
): Promise<SupplierOrg> {
  const organization = await OrganizationFactory.apply('supplier').merge(overrides).create()
  const owner = await createMember(organization, 'owner')
  return { organization, owner }
}

/**
 * Organisation fournisseur avec un produit français prêt à être affiché.
 * Utilisé par les tests qui ont besoin d'un produit existant (édition,
 * suppression, campagne publicitaire).
 */
export async function createSupplierOrgWithProduct(
  productName: string
): Promise<SupplierOrgWithProduct> {
  const { organization, owner } = await createSupplierOrg()
  const category = await CategoryFactory.create()
  const supplier = await SupplierFactory.merge({ organizationId: organization.id }).create()
  const product = await ProductFactory.merge({
    supplierId: supplier.id,
    categoryId: category.id,
  }).create()
  await ProductTranslationFactory.merge({
    productId: product.id,
    locale: 'fr',
    name: productName,
  }).create()
  return { organization, owner, product }
}
