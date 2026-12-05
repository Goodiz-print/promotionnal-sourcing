import { inject } from '@adonisjs/core'
import { BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import ImageEmbeddingService from '#services/image_embedding_service'
import ProductIndexService from '#services/product_index_service'

/**
 * Rattrapage des vecteurs d'image du catalogue (lot 3, ADR 0007) :
 * `node ace search:embed-images`. Vectorise les images de rôle `primary` et
 * `view` qui ne le sont pas encore (ou dont le fichier ou le modèle a changé),
 * puis réindexe les produits concernés. Sûre à relancer : rien n'est recalculé
 * pour une image inchangée. À lancer à l'activation de `IMAGE_EMBEDDING_ENABLED`
 * et après un changement de modèle.
 */
export default class SearchEmbedImages extends BaseCommand {
  static commandName = 'search:embed-images'
  static description = 'Vectorise les images du catalogue pour la recherche par similarité'

  static options: CommandOptions = {
    startApp: true,
  }

  @inject()
  async run(embeddings: ImageEmbeddingService, index: ProductIndexService) {
    if (!embeddings.enabled) {
      this.logger.warning('IMAGE_EMBEDDING_ENABLED est éteint : rien à vectoriser.')
      return
    }

    const total = await embeddings.backfill(async (changedProductIds, progress) => {
      if (index.enabled) await index.sync(changedProductIds)
      this.logger.info(`${progress.embedded} image(s) vectorisée(s)…`)
    })
    this.logger.success(
      `${total.embedded} vectorisée(s), ${total.unchanged} inchangée(s), ${total.removed} retirée(s).`
    )
    if (total.failed > 0) {
      this.logger.error(`${total.failed} image(s) en échec (voir les logs) : relancer la commande.`)
      this.exitCode = 1
    }
    if (!index.enabled) {
      this.logger.warning('MEILISEARCH_HOST est absent : les vecteurs ne sont pas dans l’index.')
    }
  }
}
