import {
  afterUpdate,
  beforeDelete,
  beforeUpdate,
  hasMany,
  hasOne,
  manyToMany,
} from '@adonisjs/lucid/orm'
import type { HasMany, HasOne, ManyToMany } from '@adonisjs/lucid/types/relations'
import app from '@adonisjs/core/services/app'
import { OrganizationSchema } from '#database/schema'
import ProductVisibilityService from '#services/product_visibility_service'
import type { AgencyReviewReason } from '#shared/types/agency_signup'
import OrganizationUser from '#models/organization_user'
import Supplier from '#models/supplier'
import SupplierProfile from '#models/supplier_profile'
import User from '#models/user'
import OrganizationDocument from '#models/organization_document'
import AgencyProfile from '#models/agency_profile'
import BillingProfile from '#models/billing_profile'
import Category from '#models/category'
import LegalConsent from '#models/legal_consent'
import SupplierContact from '#models/supplier_contact'
import SupplierNews from '#models/supplier_news'
import SupplierTradeShow from '#models/supplier_trade_show'
import type {
  OrganizationKind,
  OrganizationSize,
  SubscriptionPlan,
} from '#shared/types/organization'

/**
 * Organisations archivées ou restaurées pendant l'écriture en cours : `$dirty`
 * est vidé avant `afterUpdate`, on le relève donc en `beforeUpdate`.
 */
const archiveChanged = new WeakSet<Organization>()

export default class Organization extends OrganizationSchema {
  static table = 'organizations'

  @beforeUpdate()
  static markArchiveChange(organization: Organization) {
    if ('archivedAt' in organization.$dirty) archiveChanged.add(organization)
  }

  /**
   * Archivage ou restauration (#54) : la visibilité publique stockée des
   * produits de l'organisation (#337) est recalculée dans la même transaction.
   */
  @afterUpdate()
  static async refreshProductVisibility(organization: Organization) {
    if (!archiveChanged.delete(organization)) return
    const visibility = await app.container.make(ProductVisibilityService)
    await visibility.refreshOrganization(organization.id, organization.$trx)
  }

  /**
   * Suppression : `suppliers.organization_id` passe à NULL par la clé
   * étrangère, sans hook. Les produits sont masqués avant (#240, #337).
   */
  @beforeDelete()
  static async hideProducts(organization: Organization) {
    const visibility = await app.container.make(ProductVisibilityService)
    await visibility.hideOrganization(organization.id, organization.$trx)
  }

  declare size: OrganizationSize | null
  declare organizationType: OrganizationKind
  declare subscriptionPlan: SubscriptionPlan
  declare reviewReasons: AgencyReviewReason[]

  @hasMany(() => OrganizationUser)
  declare organizationUsers: HasMany<typeof OrganizationUser>

  @manyToMany(() => User, {
    pivotTable: 'organization_users',
    pivotColumns: ['role_id', 'joined_at'],
    pivotTimestamps: false,
  })
  declare users: ManyToMany<typeof User>

  @hasOne(() => SupplierProfile)
  declare supplierProfile: HasOne<typeof SupplierProfile>

  @hasMany(() => Supplier)
  declare suppliers: HasMany<typeof Supplier>

  @hasMany(() => OrganizationDocument)
  declare documents: HasMany<typeof OrganizationDocument>

  @hasOne(() => AgencyProfile)
  declare agencyProfile: HasOne<typeof AgencyProfile>

  @hasOne(() => BillingProfile)
  declare billingProfile: HasOne<typeof BillingProfile>

  @hasMany(() => LegalConsent)
  declare legalConsents: HasMany<typeof LegalConsent>

  @hasMany(() => SupplierContact)
  declare contacts: HasMany<typeof SupplierContact>

  @hasMany(() => SupplierNews)
  declare news: HasMany<typeof SupplierNews>

  @hasMany(() => SupplierTradeShow)
  declare tradeShows: HasMany<typeof SupplierTradeShow>

  /** Spécialités d'un fournisseur, choisies dans l'arbre de catégories. */
  @manyToMany(() => Category, {
    pivotTable: 'organization_categories',
    pivotTimestamps: false,
  })
  declare specialties: ManyToMany<typeof Category>

  /** Fournisseurs favoris d'une agence. */
  @manyToMany(() => Supplier, {
    pivotTable: 'agency_favorite_suppliers',
    pivotTimestamps: { createdAt: 'created_at', updatedAt: false },
  })
  declare favoriteSuppliers: ManyToMany<typeof Supplier>
}
