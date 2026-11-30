import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import OrderService from '#services/order_service'
import { QuoteFactory } from '#database/factories/quote_factory'
import { QuoteItemFactory } from '#database/factories/quote_item_factory'
import { RfqFactory } from '#database/factories/rfq_factory'
import { RfqItemFactory } from '#database/factories/rfq_item_factory'
import { RfqSupplierFactory } from '#database/factories/rfq_supplier_factory'
import type Order from '#models/order'
import type Organization from '#models/organization'
import type Quote from '#models/quote'
import type Rfq from '#models/rfq'
import type RfqSupplier from '#models/rfq_supplier'

/**
 * Crée une RFQ publiée et envoyée avec un item, et un destinataire `sent`.
 * Utile pour sauter l'étape de création dans les tests centés sur la réponse.
 */
export async function publishedRfqWithRecipient(
  buyerOrg: Organization,
  supplierOrg: Organization
): Promise<{ rfq: Rfq; recipient: RfqSupplier }> {
  const rfq = await RfqFactory.apply('published')
    .merge({
      buyerOrganizationId: buyerOrg.id,
      deadline: DateTime.now().plus({ days: 14 }),
    })
    .create()
  await RfqItemFactory.merge({
    rfqId: rfq.id,
    name: 'Tote bag personnalisé',
    quantity: 100,
  }).create()
  const recipient = await RfqSupplierFactory.apply('sent')
    .merge({ rfqId: rfq.id, supplierOrganizationId: supplierOrg.id })
    .create()
  return { rfq, recipient }
}

/**
 * Crée un devis structuré remis (`submitted`) par le fournisseur, prêt à être
 * accepté par l'acheteur. Passe par la voie factory (pas par l'UI).
 */
export async function submittedQuote(
  rfq: Rfq,
  recipient: RfqSupplier,
  supplierOrg: Organization
): Promise<Quote> {
  const rfqItems = await rfq.related('items').query()
  const quote = await QuoteFactory.apply('submitted')
    .merge({ rfqId: rfq.id, supplierOrganizationId: supplierOrg.id })
    .create()
  await Promise.all(
    rfqItems.map((item) =>
      QuoteItemFactory.merge({
        quoteId: quote.id,
        rfqItemId: item.id,
        unitPrice: '5.5000',
        quantity: item.quantity,
        totalPrice: (5.5 * item.quantity).toFixed(2),
        leadTimeDays: 21,
      }).create()
    )
  )
  // Marque le destinataire responded
  await recipient.merge({ status: 'responded' }).save()
  return quote
}

/**
 * Fait expédier une commande par le fournisseur (confirmer → produire →
 * expédier) via `OrderService`, sans repasser par l'UI déjà couverte : les
 * règles de transition et les événements restent ceux de l'application.
 */
export async function shipOrder(order: Order): Promise<Order> {
  const orders = await app.container.make(OrderService)
  const steps = ['confirm', 'startProduction', 'ship'] as const
  // Transitions séquentielles : chacune part du statut posé par la précédente.
  return steps.reduce<Promise<Order>>(
    (previous, action) =>
      previous.then((current) => orders.transition(current, action, 'supplier')),
    Promise.resolve(order)
  )
}
