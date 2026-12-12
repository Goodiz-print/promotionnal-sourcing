import { belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { SupplierFeedSnapshotSchema } from '#database/schema'
import Supplier from '#models/supplier'

/**
 * Dernier état connu d'un flux fournisseur (une ligne par fournisseur et par
 * flux, mise à jour à chaque import). `payload` garde brutes les données
 * globales du flux, qui portent des prix nets : ce modèle n'a **aucun**
 * transformer, il n'est jamais envoyé au front ni indexé.
 */
export default class SupplierFeedSnapshot extends SupplierFeedSnapshotSchema {
  static table = 'supplier_feed_snapshots'

  @column({
    prepare: (value: Record<string, unknown> | null) => (value ? JSON.stringify(value) : null),
  })
  declare payload: Record<string, unknown> | null

  @belongsTo(() => Supplier)
  declare supplier: BelongsTo<typeof Supplier>
}
