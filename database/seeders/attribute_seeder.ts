import { BaseSeeder } from '@adonisjs/lucid/seeders'
import app from '@adonisjs/core/services/app'
import CatalogueReferentialService from '#services/catalogue_referential_service'

/**
 * Attributs du catalogue, leurs valeurs et leurs liens de catégorie : couleur
 * (famille et nuance), matière, attributs propres aux sous-catégories.
 *
 * Le contenu vient du référentiel (`database/data/catalogue/` et classeurs de
 * `database/data/catalogue/spec/`), chargé par `CatalogueReferentialService` :
 * par écart, dans une transaction, sans perte. La portée et le mode viennent de
 * `config/catalogue.ts`. Les liens d'une catégorie absente sont ignorés, et
 * posés par le passage suivant (`CategoryAttributeSeeder`).
 */
export default class AttributeSeeder extends BaseSeeder {
  async run() {
    const referential = await app.container.make(CatalogueReferentialService)
    await referential.sync(undefined, this.client)
  }
}
