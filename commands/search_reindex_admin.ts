import { inject } from '@adonisjs/core'
import { BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import AdminProductIndexService from '#services/admin_product_index_service'

/**
 * Reconstruit l'index de recherche du back-office depuis PostgreSQL (#340) :
 * `node ace search:reindex-admin`. À lancer au premier déploiement (tant que
 * l'index n'existe pas, la recherche admin reste servie par PostgreSQL), après
 * une perte de l'index ou un changement de ses réglages.
 *
 * Sûre à relancer : l'index est construit à côté puis échangé atomiquement, un
 * échec laisse l'ancien en place. Rapide : aucun vecteur à calculer.
 */
export default class SearchReindexAdmin extends BaseCommand {
  static commandName = 'search:reindex-admin'
  static description = "Reconstruit l'index de recherche des produits du back-office"

  static options: CommandOptions = {
    startApp: true,
  }

  @inject()
  async run(index: AdminProductIndexService) {
    if (!index.enabled) {
      this.logger.warning('MEILISEARCH_HOST est absent : renseignez-le, puis relancez.')
      return
    }

    this.logger.info('Réindexation de l’index admin en cours…')
    const count = await index.reindexAll()
    this.logger.success(`${count} produit(s) indexé(s).`)
  }
}
