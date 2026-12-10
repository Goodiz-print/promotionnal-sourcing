import { inject } from '@adonisjs/core'
import emitter from '@adonisjs/core/services/emitter'
import db from '@adonisjs/lucid/services/db'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import ProductChanged from '#events/product_changed'
import {
  isProductPubliclyVisible,
  planVisibilityChanges,
  productVisibilityInputSql,
  productVisibilityRowsSql,
  toProductVisibilityInput,
  toProductVisibilityRow,
} from '#shared/helpers/product_visibility'
import type {
  ProductVisibilityQuery,
  ProductVisibilityRefreshResult,
  ProductVisibilityRow,
  ProductVisibilityTarget,
} from '#shared/types/product_visibility'

/** Produits lus et réécrits par requête lors d'un recalcul complet. */
const DEFAULT_BATCH_SIZE = 1000

/**
 * Visibilité publique stockée des produits (`products.is_publicly_visible`,
 * #337). Le catalogue, la recherche et les enchères filtrent sur cette colonne
 * au lieu de réévaluer la modération et l'organisation ligne par ligne.
 *
 * La règle est `isProductPubliclyVisible` ; ce service lit les faits et réécrit
 * la colonne. Il est appelé par les hooks des modèles, dans la transaction de
 * l'écriture qui change la visibilité :
 * - `Product` : création, `is_active` ou fiche fournisseur modifiés ;
 * - `ModerationDecisionRecord` : décision sur le produit ou l'organisation ;
 * - `Organization` : archivage, restauration, suppression ;
 * - `Supplier` : rattachement ou détachement de l'organisation.
 *
 * Il ne dépend d'aucun modèle (requêtes `db`) : les modèles l'appellent sans
 * import circulaire. La réindexation des produits touchés reste à la charge de
 * l'appelant (`ModerationService`, archivage, rattachement), sauf pour le
 * recalcul complet qui émet lui-même `ProductChanged`.
 */
@inject()
export default class ProductVisibilityService {
  /** Visibilité d'un produit en cours d'écriture (avant son insertion ou sa mise à jour). */
  async visibilityOf(
    product: ProductVisibilityTarget,
    client: QueryClientContract = db.connection()
  ): Promise<boolean> {
    if (!product.isActive) return false
    const { rows } = await client.rawQuery(productVisibilityInputSql(product.id), [
      product.supplierId,
    ])
    const [raw] = rows as Record<string, unknown>[]
    if (!raw) return false
    return isProductPubliclyVisible(toProductVisibilityInput(raw, true))
  }

  /** Recalcule des produits ; renvoie le nombre de produits dont la visibilité a changé. */
  async refreshProducts(productIds: number[], client?: QueryClientContract): Promise<number> {
    if (productIds.length === 0) return 0
    return this.refresh({ scope: 'products', bindings: [productIds], client })
  }

  /** Recalcule les produits d'une fiche fournisseur (rattachement, détachement). */
  async refreshSupplier(supplierId: number, client?: QueryClientContract): Promise<number> {
    return this.refresh({ scope: 'supplier', bindings: [supplierId], client })
  }

  /** Recalcule les produits d'une organisation (archivage, restauration, modération). */
  async refreshOrganization(organizationId: number, client?: QueryClientContract): Promise<number> {
    return this.refresh({ scope: 'organization', bindings: [organizationId], client })
  }

  /**
   * Masque les produits d'une organisation **avant sa suppression** : la clé
   * étrangère `suppliers.organization_id` passe ensuite à NULL sans hook, et une
   * fiche sans organisation n'est pas publiée (#240).
   */
  async hideOrganization(organizationId: number, client?: QueryClientContract): Promise<void> {
    await (client ?? db.connection())
      .from('products')
      .whereIn('supplier_id', (suppliers) =>
        suppliers.from('suppliers').select('id').where('organization_id', organizationId)
      )
      .where('is_publicly_visible', true)
      .update({ is_publicly_visible: false })
  }

  /**
   * Recalcule tout le catalogue, par lots d'identifiants croissants : filet de
   * sécurité (`product:refresh-visibility`) après un déploiement ou une écriture
   * passée hors des modèles. Idempotent : un second passage ne change rien. Les
   * produits corrigés sont réindexés (`ProductChanged`) : l'index de recherche
   * public suit la colonne.
   */
  async refreshAll(batchSize = DEFAULT_BATCH_SIZE): Promise<ProductVisibilityRefreshResult> {
    return this.refreshFrom(0, batchSize, { checked: 0, changed: 0 })
  }

  /**
   * Un lot après `afterId`, puis le suivant. Récursif plutôt qu'une boucle
   * (règle « readability ») : la profondeur reste le nombre de lots.
   */
  private async refreshFrom(
    afterId: number,
    batchSize: number,
    total: ProductVisibilityRefreshResult
  ): Promise<ProductVisibilityRefreshResult> {
    const rows = await this.readRows({ scope: 'batch', bindings: [afterId, batchSize] })
    if (rows.length === 0) return total
    const changed = await this.apply(rows)
    await Promise.all(changed.map((id) => emitter.emit(ProductChanged, new ProductChanged(id))))
    return this.refreshFrom(rows[rows.length - 1].id, batchSize, {
      checked: total.checked + rows.length,
      changed: total.changed + changed.length,
    })
  }

  /** Recalcule un périmètre ; renvoie le nombre de produits dont la visibilité a changé. */
  private async refresh(query: ProductVisibilityQuery): Promise<number> {
    const rows = await this.readRows(query)
    const changed = await this.apply(rows, query.client)
    return changed.length
  }

  private async readRows(query: ProductVisibilityQuery): Promise<ProductVisibilityRow[]> {
    const client = query.client ?? db.connection()
    const { rows } = await client.rawQuery(productVisibilityRowsSql(query.scope), query.bindings)
    return (rows as Record<string, unknown>[]).map(toProductVisibilityRow)
  }

  /**
   * Réécrit les seuls produits dont la visibilité stockée est périmée, en **une**
   * requête (deux écritures parallèles sur le client d'une transaction se
   * disputeraient la même connexion). Renvoie leurs identifiants.
   */
  private async apply(
    rows: ProductVisibilityRow[],
    client: QueryClientContract = db.connection()
  ): Promise<number[]> {
    const { show, hide } = planVisibilityChanges(rows)
    const stale = [...show, ...hide]
    if (stale.length === 0) return []
    await client
      .from('products')
      .whereRaw('id = ANY(?)', [stale])
      .update({ is_publicly_visible: db.raw('id = ANY(?)', [show]) })
    return stale
  }
}
