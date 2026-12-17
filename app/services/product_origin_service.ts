import db from '@adonisjs/lucid/services/db'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import { deriveOriginZone, originZoneChanges } from '#shared/helpers/product_origin'
import type { DefaultOriginScope } from '#shared/types/organization'
import type { OriginZone, ProductOriginRow } from '#shared/types/product'

/**
 * Dérivation de la **zone de provenance** d'un produit (écart 9, filtre à 3
 * états). Injectable (DI) : appelée au save produit (`SupplierProductService`),
 * à l'import de flux, au seed de démo et dans le pipeline d'indexation
 * (`ProductIndexService`), qui sert aussi de backfill des fiches existantes.
 *
 * `origin_zone` n'est **jamais** saisie à la main : elle est calculée à partir
 * de l'origine propre de la fiche (`originCountry`, `madeInEurope`) et, à
 * défaut, de la provenance par défaut déclarée par son fournisseur
 * (`supplier_profiles.default_origin_scope`). La règle vit dans
 * `#shared/helpers/product_origin` ; ce service lit la base.
 *
 * Aucun modèle Lucid importé (requêtes `db`) : le service est chargé par le
 * module de `ProductIndexService`, lui-même importé par des jobs.
 */
export default class ProductOriginService {
  /**
   * Zone de provenance dérivée : `france`, `europe`, `other` selon l'origine
   * propre de la fiche ; sinon celle de la provenance par défaut du
   * fournisseur (`defaultScope`) ; `null` si rien ne la dit.
   */
  deriveZone(
    originCountry: string | null | undefined,
    madeInEurope: boolean,
    defaultScope?: DefaultOriginScope | null
  ): OriginZone | null {
    return deriveOriginZone(originCountry, madeInEurope, defaultScope)
  }

  /**
   * Provenance par défaut du fournisseur d'une fiche : celle du profil de
   * l'organisation rattachée. `null` sans organisation ou sans réponse.
   */
  async defaultScopeForSupplier(
    supplierId: number,
    client: QueryClientContract = db.connection()
  ): Promise<DefaultOriginScope | null> {
    const scopes = await this.defaultScopesForSuppliers([supplierId], client)
    return scopes.get(supplierId) ?? null
  }

  /**
   * Provenance par défaut de plusieurs fournisseurs, en une requête. Seuls les
   * fournisseurs qui ont une réponse figurent dans la table.
   */
  async defaultScopesForSuppliers(
    supplierIds: number[],
    client: QueryClientContract = db.connection()
  ): Promise<Map<number, DefaultOriginScope>> {
    const ids = [...new Set(supplierIds)]
    if (ids.length === 0) return new Map()

    const rows: { supplierId: number; scope: DefaultOriginScope }[] = await client
      .from('suppliers')
      .join('supplier_profiles', 'supplier_profiles.organization_id', 'suppliers.organization_id')
      .whereIn('suppliers.id', ids)
      .whereNotNull('supplier_profiles.default_origin_scope')
      .select('suppliers.id as supplierId', 'supplier_profiles.default_origin_scope as scope')
    return new Map(rows.map((row) => [row.supplierId, row.scope]))
  }

  /**
   * Recale la zone de tous les produits d'une organisation sur sa provenance
   * par défaut (changement de réponse du fournisseur). N'écrit que les fiches
   * dont la zone change, une requête par zone. Renvoie le nombre de fiches
   * modifiées.
   */
  async refreshOrganization(organizationId: number): Promise<number> {
    const profile: { scope: DefaultOriginScope | null } | null = await db
      .from('supplier_profiles')
      .where('organization_id', organizationId)
      .select('default_origin_scope as scope')
      .first()
    const changes = originZoneChanges(
      await this.organizationOrigins(organizationId),
      profile?.scope ?? null
    )

    const byZone = Map.groupBy(changes, (change) => change.zone)
    await Promise.all(
      [...byZone].map(([zone, rows]) =>
        db
          .from('products')
          .whereIn(
            'id',
            rows.map((row) => row.id)
          )
          .update({ origin_zone: zone, updated_at: new Date() })
      )
    )
    return changes.length
  }

  /** Origine enregistrée des produits des fiches fournisseur de l'organisation. */
  private organizationOrigins(organizationId: number): Promise<ProductOriginRow[]> {
    return db
      .from('products')
      .join('suppliers', 'suppliers.id', 'products.supplier_id')
      .where('suppliers.organization_id', organizationId)
      .select(
        'products.id',
        'products.origin_country as originCountry',
        'products.made_in_europe as madeInEurope',
        'products.origin_zone as originZone'
      )
  }
}
