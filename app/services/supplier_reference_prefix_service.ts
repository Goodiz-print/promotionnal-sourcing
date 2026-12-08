import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import logger from '@adonisjs/core/services/logger'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import Supplier from '#models/supplier'
import { escapeLikePattern } from '#shared/helpers/slug'
import { retryOnceOnUniqueViolation } from '#shared/helpers/database'
import {
  normalizePrefixSource,
  pickReferencePrefix,
  REFERENCE_PREFIX_CONSTRAINT,
  REFERENCE_PREFIX_LENGTH,
} from '#shared/helpers/product_reference'
import type { NewSupplierColumns } from '#shared/types/supplier'

/**
 * Préfixe de référence interne d'un fournisseur (`PFC` pour PF Concept).
 * Calculé une seule fois, à la création de la fiche : les 3 premiers
 * caractères du nom, ou plus si un autre fournisseur les porte déjà.
 */
@inject()
export default class SupplierReferencePrefixService {
  /** Premier préfixe libre pour un fournisseur nommé `name`. */
  async pick(name: string, client: QueryClientContract = db.connection()): Promise<string> {
    const base = normalizePrefixSource(name).slice(0, REFERENCE_PREFIX_LENGTH)
    const rows: { reference_prefix: string }[] = await client
      .from('suppliers')
      .select('reference_prefix')
      .whereILike('reference_prefix', `${escapeLikePattern(base)}%`)
    return pickReferencePrefix(name, new Set(rows.map((row) => row.reference_prefix)))
  }

  /**
   * Crée une fiche fournisseur avec son préfixe. Deux créations simultanées
   * peuvent choisir le même préfixe entre la lecture et l'insertion : l'index
   * unique rejette la seconde, rejouée une fois avec un préfixe recalculé.
   * Chaque essai a sa propre transaction (savepoint sous une transaction
   * englobante) : l'échec du premier n'annule pas le second.
   */
  create(name: string, columns: NewSupplierColumns): Promise<Supplier> {
    return retryOnceOnUniqueViolation(
      () =>
        db.transaction(async (trx) =>
          Supplier.create(
            { ...columns, referencePrefix: await this.pick(name, trx) },
            { client: trx }
          )
        ),
      [REFERENCE_PREFIX_CONSTRAINT],
      () => logger.warn({ name }, 'supplier reference prefix taken concurrently, retrying')
    )
  }
}
