import { DateTime } from 'luxon'
import { BaseSeeder } from '@adonisjs/lucid/seeders'
import app from '@adonisjs/core/services/app'
import SupplierReferencePrefixService from '#services/supplier_reference_prefix_service'
import SupplierConnectorRegistry from '#services/supplier_feed/supplier_connector_registry'
import SupplierReferenceService from '#services/supplier_feed/supplier_reference_service'
import Organization from '#models/organization'
import Supplier from '#models/supplier'
import SupplierTranslation from '#models/supplier_translation'
import type { SeedLocale } from '#database/seed_locale'
import type { SupplierFeedIdentity } from '#shared/types/supplier_feed'

type Text = { name: string; description: string }

/** Organisation fournisseur à créer si son slug n'existe pas encore. */
type OrganizationSeed = { slug: string; name: string; country: string }

type SupplierSeed = {
  slug: string
  country: string
  website: string
  /** Organisation fournisseur de la fiche (#240 : sans organisation, rien n'est publié). */
  organizationSlug: string
  translations: Record<SeedLocale, Text>
}

const SUPPLIERS: SupplierSeed[] = [
  {
    slug: 'eurogoods',
    country: 'FR',
    website: 'https://eurogoods.example',
    organizationSlug: 'eurogoods-org',
    translations: {
      fr: { name: 'EuroGoods', description: "Fournisseur francais d'objets publicitaires" },
      en: { name: 'EuroGoods', description: 'French promotional products supplier' },
    },
  },
  {
    slug: 'nordic-promo',
    country: 'SE',
    website: 'https://nordicpromo.example',
    organizationSlug: 'nordic-promo-org',
    translations: {
      fr: { name: 'Nordic Promo', description: 'Goodies scandinaves eco-concus' },
      en: { name: 'Nordic Promo', description: 'Eco-designed Scandinavian goodies' },
    },
  },
  {
    slug: 'iberia-gifts',
    country: 'ES',
    website: 'https://iberiagifts.example',
    organizationSlug: 'iberia-gifts-org',
    translations: {
      fr: { name: 'Iberia Gifts', description: "Cadeaux d'affaires fabriques en Espagne" },
      en: { name: 'Iberia Gifts', description: 'Corporate gifts made in Spain' },
    },
  },
]

export default class SupplierSeeder extends BaseSeeder {
  /**
   * Fiches écrites **l'une après l'autre** : le préfixe de référence interne
   * d'une fiche dépend de ceux déjà attribués.
   */
  async run() {
    const prefixes = await app.container.make(SupplierReferencePrefixService)
    await SUPPLIERS.reduce(
      (previous, seed) => previous.then(() => this.seedSupplier(seed, prefixes)),
      Promise.resolve()
    )
    await this.linkFeedSuppliers()
  }

  /**
   * Fiches des flux fournisseurs (PF Concept, Makito…) : créées ici si aucun
   * import n'est encore passé, puis rattachées à une organisation `<slug>-org`.
   * Sans elle, le catalogue importé n'est ni publié ni indexé (#240). Écrites
   * l'une après l'autre (préfixes de référence), un rattachement existant
   * (fait par un admin) est conservé.
   */
  private async linkFeedSuppliers(): Promise<void> {
    const registry = await app.container.make(SupplierConnectorRegistry)
    const references = await app.container.make(SupplierReferenceService)
    await registry
      .all()
      .reduce(
        (previous, connector) =>
          previous.then(() => this.linkFeedSupplier(connector.identity, references)),
        Promise.resolve()
      )
  }

  private async linkFeedSupplier(
    identity: SupplierFeedIdentity,
    references: SupplierReferenceService
  ): Promise<void> {
    const supplier = await references.upsertSupplier(identity, 'fr')
    // Une fiche tout juste créée a `organizationId` à `undefined`, pas à `null`.
    if (supplier.organizationId) return

    const organization = await this.organization({
      slug: `${identity.slug}-org`,
      name: identity.name,
      country: identity.country,
    })
    await supplier.merge({ organizationId: organization.id, linkedAt: DateTime.now() }).save()
  }

  /**
   * Une fiche, rattachée à son organisation, et ses traductions. Une fiche déjà
   * rattachée (par un admin, à une autre organisation) garde son rattachement.
   */
  private async seedSupplier(
    seed: SupplierSeed,
    prefixes: SupplierReferencePrefixService
  ): Promise<void> {
    const existing = await Supplier.findBy('slug', seed.slug)
    const organizationId = existing?.organizationId ?? (await this.organizationIdFor(seed))
    const columns = { country: seed.country, website: seed.website, isActive: true, organizationId }
    const supplier = existing
      ? await existing.merge(columns).save()
      : await prefixes.create(seed.translations.fr.name, { ...columns, slug: seed.slug })

    const locales = Object.keys(seed.translations) as SeedLocale[]
    await Promise.all(
      locales.map((locale) =>
        SupplierTranslation.updateOrCreate(
          { supplierId: supplier.id, locale },
          seed.translations[locale]
        )
      )
    )
  }

  private async organizationIdFor(seed: SupplierSeed): Promise<number> {
    const organization = await this.organization({
      slug: seed.organizationSlug,
      name: seed.translations.fr.name,
      country: seed.country,
    })
    return organization.id
  }

  /**
   * Organisation fournisseur d'une fiche : `eurogoods-org` est créée (avec ses
   * membres) par DevUserSeeder ; les autres le sont ici, sans membre. Une fiche
   * n'est publiée que rattachée à une organisation (#240).
   */
  private organization(seed: OrganizationSeed): Promise<Organization> {
    return Organization.firstOrCreate(
      { slug: seed.slug },
      { ...seed, organizationType: 'supplier' }
    )
  }
}
