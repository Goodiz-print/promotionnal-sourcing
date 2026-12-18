import db from '@adonisjs/lucid/services/db'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import searchConfig from '#config/search'
import {
  deriveOriginZone,
  originZoneBatches,
  originZoneChanges,
} from '#shared/helpers/product_origin'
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
   * par défaut (changement de réponse du fournisseur). À appeler dans la
   * transaction qui enregistre la réponse. Renvoie le nombre de fiches
   * modifiées.
   */
  async refreshOrganization(
    organizationId: number,
    client: QueryClientContract = db.connection()
  ): Promise<number> {
    const profile: { scope: DefaultOriginScope | null } | null = await client
      .from('supplier_profiles')
      .where('organization_id', organizationId)
      .select('default_origin_scope as scope')
      .first()
    const rows = await this.originRows(client, 'suppliers.organization_id', organizationId)
    return this.applyChanges(originZoneChanges(rows, profile?.scope ?? null), client)
  }

  /**
   * Recale la zone des produits d'une fiche fournisseur sur la provenance de
   * son organisation **actuelle** (rattachement ou détachement, #231). À
   * appeler dans la transaction qui change l'organisation de la fiche.
   */
  async refreshSupplier(
    supplierId: number,
    client: QueryClientContract = db.connection()
  ): Promise<number> {
    const scope = await this.defaultScopeForSupplier(supplierId, client)
    const rows = await this.originRows(client, 'suppliers.id', supplierId)
    return this.applyChanges(originZoneChanges(rows, scope), client)
  }

  /**
   * Écrit les nouvelles zones, une requête par lot. Lots enchaînés l'un après
   * l'autre : un client de transaction n'exécute qu'une requête à la fois.
   */
  private async applyChanges(
    changes: { id: number; zone: OriginZone | null }[],
    client: QueryClientContract
  ): Promise<number> {
    const updatedAt = new Date()
    await originZoneBatches(changes, searchConfig.batchSize).reduce(
      (previous, batch) =>
        previous.then(async () => {
          await client
            .from('products')
            .whereIn('id', batch.ids)
            .update({ origin_zone: batch.zone, updated_at: updatedAt })
        }),
      Promise.resolve()
    )
    return changes.length
  }

  /** Origine enregistrée des produits d'une organisation ou d'une fiche fournisseur. */
  private originRows(
    client: QueryClientContract,
    column: 'suppliers.organization_id' | 'suppliers.id',
    id: number
  ): Promise<ProductOriginRow[]> {
    return client
      .from('products')
      .join('suppliers', 'suppliers.id', 'products.supplier_id')
      .where(column, id)
      .select(
        'products.id',
        'products.origin_country as originCountry',
        'products.made_in_europe as madeInEurope',
        'products.origin_zone as originZone'
      )
  }
}
