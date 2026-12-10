import { inject } from '@adonisjs/core'
import { BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import ProductVisibilityService from '#services/product_visibility_service'

/**
 * Recalcule la visibilité publique stockée de tout le catalogue
 * (`products.is_publicly_visible`, #337) : `node ace product:refresh-visibility`.
 *
 * Filet de sécurité : à lancer après le déploiement de la migration (l'ancien
 * code, qui tourne encore pendant le déploiement, ne maintient pas la colonne),
 * ou après une écriture passée hors des modèles (SQL à la main). Idempotent :
 * seuls les produits dont la valeur stockée est périmée sont réécrits.
 */
export default class ProductRefreshVisibility extends BaseCommand {
  static commandName = 'product:refresh-visibility'
  static description = 'Recalcule la visibilité publique stockée de tout le catalogue'

  static options: CommandOptions = {
    startApp: true,
  }

  @inject()
  async run(visibility: ProductVisibilityService) {
    this.logger.info('Recalcul de la visibilité publique des produits…')
    const { checked, changed } = await visibility.refreshAll()
    this.logger.success(`${checked} produit(s) examiné(s), ${changed} corrigé(s).`)
  }
}
