import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import SupplierFeedSnapshot from '#models/supplier_feed_snapshot'
import type { SupplierFeedSnapshotInput } from '#shared/types/supplier_feed'

/**
 * États globaux des flux d'un fournisseur (`supplier_feed_snapshots`) : une
 * ligne par fournisseur et par flux, écrasée à chaque import. Lecture réservée
 * au back-end (prix nets dans `payload`).
 */
@inject()
export default class SupplierFeedSnapshotService {
  /**
   * Enregistre l'état de chaque flux lu à cet import (`fetchedAt` = maintenant) :
   * crée la ligne du flux ou la remplace entièrement. Les flux absents de la
   * liste (indisponibles cette fois) gardent leur dernier état connu.
   */
  async record(supplierId: number, snapshots: SupplierFeedSnapshotInput[]): Promise<void> {
    const fetchedAt = DateTime.now()
    // Écritures en série : une poignée de lignes, et jamais deux requêtes à la
    // fois sur la connexion d'une transaction englobante.
    await snapshots.reduce(
      (previous, snapshot) =>
        previous.then(async () => {
          await SupplierFeedSnapshot.updateOrCreate(
            { supplierId, feed: snapshot.feed },
            { ...this.columns(snapshot), fetchedAt }
          )
        }),
      Promise.resolve()
    )
  }

  /** Dernier état connu des flux d'un fournisseur, par nom de flux. */
  async forSupplier(supplierId: number): Promise<SupplierFeedSnapshot[]> {
    return SupplierFeedSnapshot.query().where('supplierId', supplierId).orderBy('feed')
  }

  /**
   * Dates `AAAA-MM-JJ` en dates Lucid. Reste ici (et non dans `shared/helpers/`) :
   * produit des `DateTime` luxon pour le modèle.
   */
  private columns(snapshot: SupplierFeedSnapshotInput) {
    const toDate = (value: string | null) => (value === null ? null : DateTime.fromISO(value))
    return {
      sourceDate: toDate(snapshot.sourceDate),
      validFrom: toDate(snapshot.validFrom),
      validUntil: toDate(snapshot.validUntil),
      currency: snapshot.currency?.slice(0, 3) ?? null,
      recordCount: snapshot.recordCount,
      payload: snapshot.payload,
    }
  }
}
