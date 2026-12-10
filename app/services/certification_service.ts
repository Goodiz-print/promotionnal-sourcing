import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import Certification from '#models/certification'
import CertificationTranslation from '#models/certification_translation'
import AdminAuditService from '#services/admin_audit_service'
import ReferenceDataService from '#services/reference_data_service'
import TranslationQueueService from '#services/translation_queue_service'
import SearchSyncService from '#services/search_sync_service'
import { CertificationInUseException } from '#exceptions/catalogue_errors'
import { missingSourceTranslation } from '#exceptions/translation_errors'
import { CONTENT_LOCALES, type ContentLocale } from '#shared/types/i18n'
import type { AdminActionContext } from '#shared/types/admin_audit'
import type { CreateCertificationData, UpdateCertificationData } from '#shared/types/certification'

/**
 * Administration des certifications du catalogue (#165) : labels de conformité
 * (écart 4). Données globales, réservées à l'admin plateforme.
 *
 * Les traductions saisies sont marquées `is_auto = false` ; les autres langues
 * sont générées à partir de la langue source (`TranslationQueueService`).
 * Le `slug` est figé à la création.
 *
 * **Effets de bord** : modifier `is_eco` ou supprimer une certification change
 * la dérivation `products.is_eco` des produits concernés. Le recalcul passe par
 * `ProductEcoService` et la réindexation par `SearchSyncService` (jamais
 * d'appel Meilisearch dans la requête HTTP).
 */
@inject()
export default class CertificationService {
  constructor(
    private translationQueue: TranslationQueueService,
    private audit: AdminAuditService,
    private searchSync: SearchSyncService,
    private referenceData: ReferenceDataService
  ) {}

  /**
   * Liste d'administration : certifications triées par slug, avec le nombre de
   * produits qui les portent (`$extras.products_count`).
   */
  async listForAdmin(): Promise<Certification[]> {
    const certifications = await Certification.query().preload('translations').orderBy('slug')

    const usage = await db
      .from('product_certifications')
      .select('certification_id')
      .count('* as total')
      .groupBy('certification_id')
    const totals = new Map(usage.map((row) => [Number(row.certification_id), Number(row.total)]))
    for (const certification of certifications) {
      certification.$extras.products_count = totals.get(certification.id) ?? 0
    }
    return certifications
  }

  /**
   * Certification pour l'édition : traductions préchargées. `null` si introuvable.
   */
  async findForEdit(id: number): Promise<Certification | null> {
    return Certification.query().where('id', id).preload('translations').first()
  }

  findById(id: number): Promise<Certification | null> {
    return Certification.find(id)
  }

  async create(data: CreateCertificationData, context: AdminActionContext): Promise<Certification> {
    if (!data.translations[data.sourceLocale]) throw missingSourceTranslation(data.sourceLocale)

    const certification = await db.transaction(async (trx) => {
      const created = await Certification.create(
        {
          slug: data.slug,
          domain: data.domain,
          isEco: data.isEco,
          synonyms: data.synonyms ?? [],
          sourceLocale: data.sourceLocale,
        },
        { client: trx }
      )
      await this.writeTranslations(created, data.translations, trx)
      await this.audit.record(
        {
          action: 'certification.created',
          targetType: 'certification',
          targetId: created.id,
          changes: { after: { slug: created.slug, domain: created.domain, isEco: created.isEco } },
        },
        { ...context, client: trx }
      )
      return created
    })
    // Cache des données de référence (#338) : local à ce process, les autres
    // instances rechargent à expiration.
    this.referenceData.invalidate('certifications')
    await this.translationQueue.queue('certification', certification.id, data.sourceLocale)
    // Les noms et synonymes de certification alimentent la map de synonymes de l'index.
    await this.searchSync.queueSettings()
    return certification
  }

  /**
   * Mise à jour partielle. Le slug est figé. Si `isEco` change, les produits
   * concernés sont réindexés après commit.
   *
   * **Règle no-op** (docs/admin.md) : si rien ne change (ni champs, ni
   * traductions saisies), aucune trace d'audit ni de file de traduction.
   */
  async update(
    certification: Certification,
    data: UpdateCertificationData,
    context: AdminActionContext
  ): Promise<{ certification: Certification; changed: boolean }> {
    const sourceLocale = (data.sourceLocale ?? certification.sourceLocale) as ContentLocale
    if (!data.translations?.[sourceLocale]?.name) {
      const existing = await CertificationTranslation.query()
        .where('certificationId', certification.id)
        .where('locale', sourceLocale)
        .first()
      if (!existing) throw missingSourceTranslation(sourceLocale)
    }

    // Charger les traductions existantes pour la comparaison
    const existingTranslations = await CertificationTranslation.query().where(
      'certificationId',
      certification.id
    )
    const existingTranslationsMap = new Map(existingTranslations.map((t) => [t.locale, t.name]))

    const snapshot = (source: Certification) => ({
      domain: source.domain,
      isEco: source.isEco,
      sourceLocale: source.sourceLocale,
      synonyms: JSON.stringify(source.synonyms ?? []),
    })
    const before = snapshot(certification)
    const wasEco = certification.isEco

    // Calculer si des traductions changent
    const translationChanges = this.detectTranslationChanges(
      data.translations,
      existingTranslationsMap
    )

    // Simuler les changements pour détecter le no-op
    const newSourceLocale = sourceLocale
    const newDomain = data.domain !== undefined ? data.domain : certification.domain
    const newIsEco = data.isEco !== undefined ? data.isEco : certification.isEco
    const newSynonyms =
      data.synonyms !== undefined
        ? JSON.stringify(data.synonyms)
        : JSON.stringify(certification.synonyms ?? [])

    const wouldChange =
      before.sourceLocale !== newSourceLocale ||
      before.domain !== newDomain ||
      before.isEco !== newIsEco ||
      before.synonyms !== newSynonyms ||
      translationChanges

    // Aucun changement : retour sans écriture ni audit
    if (!wouldChange) {
      return { certification, changed: false }
    }

    await db.transaction(async (trx) => {
      certification.useTransaction(trx)
      certification.sourceLocale = sourceLocale
      if (data.domain !== undefined) certification.domain = data.domain
      if (data.isEco !== undefined) certification.isEco = data.isEco
      if (data.synonyms !== undefined) certification.synonyms = data.synonyms
      await certification.save()
      await this.writeTranslations(certification, data.translations, trx)
      await this.audit.record(
        {
          action: 'certification.updated',
          targetType: 'certification',
          targetId: certification.id,
          changes: { before, after: snapshot(certification) },
        },
        { ...context, client: trx }
      )
    })
    this.referenceData.invalidate('certifications')
    await this.translationQueue.queue('certification', certification.id, sourceLocale)
    // Les noms et synonymes de certification alimentent la map de synonymes de l'index.
    await this.searchSync.queueSettings()

    // Si is_eco a changé, recalculer et réindexer les produits concernés
    if (wasEco !== certification.isEco) {
      await this.reindexProductsWithCertification(certification.id)
    }

    return { certification, changed: true }
  }

  /**
   * Détecte si des traductions saisies changent par rapport à l'existant.
   */
  private detectTranslationChanges(
    translations: UpdateCertificationData['translations'],
    existingMap: Map<string, string>
  ): boolean {
    if (!translations) return false
    for (const locale of CONTENT_LOCALES) {
      const name = translations[locale]?.name
      if (name && existingMap.get(locale) !== name) {
        return true
      }
    }
    return false
  }

  /**
   * Supprime la certification. Refusee si des produits la portent.
   * La verification est faite dans la transaction avec verrou pour eviter
   * les races.
   */
  async delete(certification: Certification, context: AdminActionContext): Promise<void> {
    await db.transaction(async (trx) => {
      // Verrou sur la certification pour eviter les races
      await Certification.query({ client: trx })
        .where('id', certification.id)
        .forUpdate()
        .firstOrFail()

      // Verifier l'usage dans la transaction
      const usage = await trx
        .from('product_certifications')
        .where('certification_id', certification.id)
        .select('product_id')
        .first()
      if (usage) {
        throw new CertificationInUseException()
      }

      await certification.useTransaction(trx).delete()
      await this.audit.record(
        {
          action: 'certification.deleted',
          targetType: 'certification',
          targetId: certification.id,
          changes: { before: { slug: certification.slug, domain: certification.domain } },
        },
        { ...context, client: trx }
      )
    })
    this.referenceData.invalidate('certifications')
  }

  /**
   * Taille des lots pour la réindexation des produits.
   */
  private static readonly REINDEX_BATCH_SIZE = 50

  /**
   * Met en queue la réindexation des produits portant cette certification.
   * Appelé après changement de is_eco. Traite par lots pour éviter de charger
   * tous les IDs en mémoire et parallélise chaque lot.
   */
  private async reindexProductsWithCertification(certificationId: number): Promise<void> {
    let lastId = 0

    while (true) {
      // Pagination curseur : charge un lot d'IDs après le dernier traité
      const rows = await db
        .from('product_certifications')
        .where('certification_id', certificationId)
        .where('product_id', '>', lastId)
        .orderBy('product_id', 'asc')
        .limit(CertificationService.REINDEX_BATCH_SIZE)
        .select('product_id')

      if (rows.length === 0) break

      // Met en queue en parallèle pour ce lot
      const productIds = rows.map((row) => row.product_id as number)
      await Promise.all(productIds.map((id) => this.searchSync.queueProduct(id)))

      lastId = productIds[productIds.length - 1]
    }
  }

  /**
   * Écrit les noms **saisis** (`is_auto = false`). Une ligne inchangée garde son
   * marquage ; une langue absente du payload n'est pas touchée.
   */
  private async writeTranslations(
    certification: Certification,
    translations: UpdateCertificationData['translations'],
    trx: TransactionClientContract
  ): Promise<void> {
    if (!translations) return
    for (const locale of CONTENT_LOCALES) {
      const name = translations[locale]?.name
      if (!name) continue

      const existing = await CertificationTranslation.query({ client: trx })
        .where('certificationId', certification.id)
        .where('locale', locale)
        .first()
      if (!existing) {
        await CertificationTranslation.create(
          { certificationId: certification.id, locale, name, isAuto: false },
          { client: trx }
        )
      } else if (existing.name !== name) {
        await existing.useTransaction(trx).merge({ name, isAuto: false }).save()
      }
    }
  }
}
