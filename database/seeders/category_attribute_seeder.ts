import { BaseSeeder } from '@adonisjs/lucid/seeders'
import app from '@adonisjs/core/services/app'
import CatalogueReferentialService from '#services/catalogue_referential_service'

/**
 * Rattache les attributs aux catégories (pivot `category_attributes`) et pose
 * les tranches de filtre (`category_attribute_ranges`).
 *
 * Même passage que `AttributeSeeder` : le référentiel est chargé par écart, donc
 * joué après lui (`ReferenceSeeder`) il n'écrit rien. Joué seul, ou après des
 * catégories créées entre-temps, il pose les liens qui manquent.
 */
export default class CategoryAttributeSeeder extends BaseSeeder {
  async run() {
    const referential = await app.container.make(CatalogueReferentialService)
    await referential.sync(undefined, this.client)
  }
}
