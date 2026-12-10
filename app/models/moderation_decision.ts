import { afterCreate, belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import app from '@adonisjs/core/services/app'
import { ModerationDecisionSchema } from '#database/schema'
import User from '#models/user'
import ProductVisibilityService from '#services/product_visibility_service'
import type { ModerationDecision, ModerationTargetType } from '#shared/types/moderation'

/**
 * Une décision de modération, ajoutée à l'historique. La cible n'est pas une
 * relation Lucid : elle est polymorphe (`targetType` + `targetId`).
 */
export default class ModerationDecisionRecord extends ModerationDecisionSchema {
  static table = 'moderation_decisions'

  declare targetType: ModerationTargetType
  declare status: ModerationDecision

  /**
   * Un rejet (ou sa levée) change la visibilité publique stockée du produit, ou
   * de tout le catalogue de l'organisation (#337) : recalcul dans la
   * transaction de la décision.
   */
  @afterCreate()
  static async refreshProductVisibility(decision: ModerationDecisionRecord) {
    const visibility = await app.container.make(ProductVisibilityService)
    if (decision.targetType === 'product') {
      await visibility.refreshProducts([decision.targetId], decision.$trx)
    } else if (decision.targetType === 'organization') {
      await visibility.refreshOrganization(decision.targetId, decision.$trx)
    }
  }

  @belongsTo(() => User, { foreignKey: 'decidedByUserId' })
  declare decidedBy: BelongsTo<typeof User>
}
