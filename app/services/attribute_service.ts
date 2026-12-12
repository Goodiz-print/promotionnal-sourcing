import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import Attribute from '#models/attribute'
import AttributeTranslation from '#models/attribute_translation'
import AttributeValue from '#models/attribute_value'
import AttributeValueTranslation from '#models/attribute_value_translation'
import AdminAuditService from '#services/admin_audit_service'
import ReferenceDataService from '#services/reference_data_service'
import TranslationQueueService from '#services/translation_queue_service'
import SearchSyncService from '#services/search_sync_service'
import {
  AttributeInUseException,
  AttributeValueInUseException,
  duplicateAttributeValueSlug,
} from '#exceptions/catalogue_errors'
import { missingSourceTranslation } from '#exceptions/translation_errors'
import { moveItem, pickDefined } from '#shared/helpers/collections'
import { CONTENT_LOCALES, type ContentLocale } from '#shared/types/i18n'
import type { AdminActionContext } from '#shared/types/admin_audit'
import type {
  AttributeValueMoveDirection,
  CreateAttributeData,
  CreateAttributeValueData,
  UpdateAttributeData,
  UpdateAttributeValueData,
} from '#shared/types/attribute'

/**
 * Réglages d'un attribut modifiables depuis le back-office : unité,
 * filtrabilité et réglages de filtre (ADR 0009). `managed_by` n'en fait pas
 * partie : une ligne du référentiel reste `spec` après une modification.
 */
const ATTRIBUTE_SETTINGS = [
  'unit',
  'isFilterable',
  'isMultiple',
  'filterMode',
  'isVariantAxis',
] as const

/**
 * Administration des facettes du catalogue (#48) : attributs (couleur, matière,
 * grammage…) et leurs valeurs. Données globales, réservées à l'admin plateforme.
 * Toute la logique ORM vit ici (controllers fins).
 *
 * Les traductions saisies sont marquées `is_auto = false` ; les autres langues
 * sont générées à partir de la langue source (#75, `TranslationQueueService`).
 * Le `slug` et le `type` d'un attribut, le `slug` d'une valeur, sont figés à la
 * création.
 */
@inject()
export default class AttributeService {
  constructor(
    private translationQueue: TranslationQueueService,
    private audit: AdminAuditService,
    private searchSync: SearchSyncService,
    private referenceData: ReferenceDataService
  ) {}

  /**
   * Liste d'administration : facettes triées par slug, avec le nombre de valeurs
   * et le nombre de produits qui les renseignent (`$extras.products_count`).
   */
  async listForAdmin(): Promise<Attribute[]> {
    const attributes = await Attribute.query()
      .preload('translations')
      .withCount('values')
      .orderBy('slug')

    const usage = await db
      .from('product_attributes')
      .select('attribute_id')
      .countDistinct('product_id as total')
      .groupBy('attribute_id')
    const totals = new Map(usage.map((row) => [Number(row.attribute_id), Number(row.total)]))
    for (const attribute of attributes) {
      attribute.$extras.products_count = totals.get(attribute.id) ?? 0
    }
    return attributes
  }

  /**
   * Facette pour l'édition : traductions et valeurs (avec leurs traductions et
   * le nombre de produits qui les portent, `$extras.products_count`). `null` si
   * introuvable.
   */
  async findForEdit(id: number): Promise<Attribute | null> {
    const attribute = await Attribute.query()
      .where('id', id)
      .preload('translations')
      .preload('values', (values) =>
        values.preload('translations').orderBy('position').orderBy('slug')
      )
      .first()
    if (!attribute) return null

    const usage = await db
      .from('product_attributes')
      .whereIn(
        'attribute_value_id',
        attribute.values.map((value) => value.id)
      )
      .select('attribute_value_id')
      .countDistinct('product_id as total')
      .groupBy('attribute_value_id')
    const totals = new Map(usage.map((row) => [Number(row.attribute_value_id), Number(row.total)]))
    for (const value of attribute.values) {
      value.$extras.products_count = totals.get(value.id) ?? 0
    }
    return attribute
  }

  findById(id: number): Promise<Attribute | null> {
    return Attribute.find(id)
  }

  /**
   * Valeur `valueId` de `attribute`, traductions préchargées. `null` si elle
   * n'appartient pas à cet attribut.
   */
  findValue(attribute: Attribute, valueId: number): Promise<AttributeValue | null> {
    return AttributeValue.query()
      .where('id', valueId)
      .where('attributeId', attribute.id)
      .preload('translations')
      .first()
  }

  async create(data: CreateAttributeData, context: AdminActionContext): Promise<Attribute> {
    if (!data.translations[data.sourceLocale]) throw missingSourceTranslation(data.sourceLocale)

    const attribute = await db.transaction(async (trx) => {
      const created = await Attribute.create(this.newAttributeRow(data), { client: trx })
      await this.writeAttributeTranslations(created, data.translations, trx)
      await this.audit.record(
        {
          action: 'attribute.created',
          targetType: 'attribute',
          targetId: created.id,
          changes: { after: { slug: created.slug, type: created.type } },
        },
        { ...context, client: trx }
      )
      return created
    })
    // Cache des données de référence (#338) : local à ce process, les autres
    // instances rechargent à expiration.
    this.referenceData.invalidate('attributes')
    await this.translationQueue.queue('attribute', attribute.id, data.sourceLocale)
    return attribute
  }

  /** Colonnes d'un nouvel attribut : les réglages absents prennent le défaut de la base. */
  private newAttributeRow(data: CreateAttributeData) {
    return {
      slug: data.slug,
      type: data.type,
      unit: data.unit ?? null,
      isFilterable: data.isFilterable ?? true,
      isMultiple: data.isMultiple ?? false,
      filterMode: data.filterMode ?? 'any',
      isVariantAxis: data.isVariantAxis ?? false,
      sourceLocale: data.sourceLocale,
    }
  }

  /**
   * Mise à jour partielle (unité, filtrabilité, réglages de filtre,
   * traductions). Seul ce qui est fourni est modifié. La cohérence « liste
   * multiple / mode ET ⇒ liste de valeurs » est contrôlée par le validateur.
   */
  async update(
    attribute: Attribute,
    data: UpdateAttributeData,
    context: AdminActionContext
  ): Promise<Attribute> {
    const sourceLocale = (data.sourceLocale ?? attribute.sourceLocale) as ContentLocale
    if (!data.translations?.[sourceLocale]?.name) {
      const existing = await AttributeTranslation.query()
        .where('attributeId', attribute.id)
        .where('locale', sourceLocale)
        .first()
      if (!existing) throw missingSourceTranslation(sourceLocale)
    }

    const snapshot = (source: Attribute) => ({
      unit: source.unit,
      isFilterable: source.isFilterable,
      isMultiple: source.isMultiple,
      filterMode: source.filterMode,
      isVariantAxis: source.isVariantAxis,
      sourceLocale: source.sourceLocale,
    })
    const before = snapshot(attribute)

    await db.transaction(async (trx) => {
      attribute.useTransaction(trx)
      attribute.sourceLocale = sourceLocale
      attribute.merge(pickDefined(data, ATTRIBUTE_SETTINGS))
      await attribute.save()
      await this.writeAttributeTranslations(attribute, data.translations, trx)
      await this.audit.record(
        {
          action: 'attribute.updated',
          targetType: 'attribute',
          targetId: attribute.id,
          changes: { before, after: snapshot(attribute) },
        },
        { ...context, client: trx }
      )
    })
    this.referenceData.invalidate('attributes')
    await this.translationQueue.queue('attribute', attribute.id, sourceLocale)
    return attribute
  }

  /**
   * Supprime la facette (traductions et valeurs partent en cascade DB). Refusé
   * si des produits la renseignent ou si une catégorie l'a retenue.
   */
  async delete(attribute: Attribute, context: AdminActionContext): Promise<void> {
    if (await this.exists('product_attributes', 'attribute_id', attribute.id)) {
      throw new AttributeInUseException('products')
    }
    if (await this.exists('category_attributes', 'attribute_id', attribute.id)) {
      throw new AttributeInUseException('categories')
    }
    await db.transaction(async (trx) => {
      await attribute.useTransaction(trx).delete()
      await this.audit.record(
        {
          action: 'attribute.deleted',
          targetType: 'attribute',
          targetId: attribute.id,
          changes: { before: { slug: attribute.slug, type: attribute.type } },
        },
        { ...context, client: trx }
      )
    })
    // Les valeurs de l'attribut partent en cascade.
    this.referenceData.invalidate('attributes', 'attributeValues')
  }

  async createValue(
    attribute: Attribute,
    data: CreateAttributeValueData,
    context: AdminActionContext
  ): Promise<AttributeValue> {
    if (!data.translations[data.sourceLocale]) throw missingSourceTranslation(data.sourceLocale)

    const taken = await AttributeValue.query()
      .where('attributeId', attribute.id)
      .where('slug', data.slug)
      .first()
    if (taken) throw duplicateAttributeValueSlug()

    const value = await db.transaction(async (trx) => {
      const created = await AttributeValue.create(
        {
          attributeId: attribute.id,
          slug: data.slug,
          value: data.slug,
          synonyms: data.synonyms ?? [],
          sourceLocale: data.sourceLocale,
        },
        { client: trx }
      )
      await this.writeValueTranslations(created, data.translations, trx)
      await this.audit.record(
        {
          action: 'attribute_value.created',
          targetType: 'attribute_value',
          targetId: created.id,
          changes: { after: { attributeId: attribute.id, slug: created.slug } },
        },
        { ...context, client: trx }
      )
      return created
    })
    this.referenceData.invalidate('attributeValues')
    await this.translationQueue.queue('attribute_value', value.id, data.sourceLocale)
    // Les noms et synonymes de valeur d'attribut alimentent la map de synonymes de l'index.
    await this.searchSync.queueSettings()
    return value
  }

  async updateValue(
    value: AttributeValue,
    data: UpdateAttributeValueData,
    context: AdminActionContext
  ): Promise<AttributeValue> {
    const sourceLocale = (data.sourceLocale ?? value.sourceLocale) as ContentLocale
    if (!data.translations?.[sourceLocale]?.label) {
      const existing = await AttributeValueTranslation.query()
        .where('attributeValueId', value.id)
        .where('locale', sourceLocale)
        .first()
      if (!existing) throw missingSourceTranslation(sourceLocale)
    }

    const before = { sourceLocale: value.sourceLocale }

    await db.transaction(async (trx) => {
      value.useTransaction(trx)
      value.sourceLocale = sourceLocale
      if (data.synonyms !== undefined) value.synonyms = data.synonyms
      await value.save()
      await this.writeValueTranslations(value, data.translations, trx)
      await this.audit.record(
        {
          action: 'attribute_value.updated',
          targetType: 'attribute_value',
          targetId: value.id,
          changes: { before, after: { sourceLocale: value.sourceLocale } },
        },
        { ...context, client: trx }
      )
    })
    this.referenceData.invalidate('attributeValues')
    await this.translationQueue.queue('attribute_value', value.id, sourceLocale)
    // Les noms et synonymes de valeur d'attribut alimentent la map de synonymes de l'index.
    await this.searchSync.queueSettings()
    return value
  }

  /**
   * Déplace la valeur d'un cran dans l'ordre d'affichage de son attribut
   * (`position` puis `slug`, comme l'écran d'édition). Les valeurs de l'attribut
   * sont verrouillées (`FOR UPDATE`) puis renumérotées 0..n-1, ce qui départage
   * aussi les positions en doublon (toutes à 0 tant que rien n'a été ordonné).
   * Retourne `false`, sans écriture ni audit, si la valeur est déjà en bout de
   * liste dans ce sens.
   *
   * L'ordre ne touche pas l'index de recherche (ni document ni synonymes) :
   * seul le cache des valeurs est invalidé.
   */
  async moveValue(
    value: AttributeValue,
    direction: AttributeValueMoveDirection,
    context: AdminActionContext
  ): Promise<boolean> {
    const moved = await db.transaction(async (trx) => {
      const siblings = await this.lockedValues(value.attributeId, trx)
      const index = siblings.findIndex((sibling) => sibling.id === value.id)
      const reordered = moveItem(siblings, index, direction)
      if (!reordered) return false

      await this.renumberValues(reordered, trx)
      const order = (rows: AttributeValue[]) => rows.map((row) => row.id).join(',')
      const changes = {
        before: { order: order(siblings) },
        after: { order: order(reordered), direction },
      }
      await this.audit.record(
        {
          action: 'attribute_value.reordered',
          targetType: 'attribute_value',
          targetId: value.id,
          changes,
        },
        { ...context, client: trx }
      )
      return true
    })
    if (moved) this.referenceData.invalidate('attributeValues')
    return moved
  }

  /** Valeurs d'un attribut dans l'ordre d'affichage, verrouillées pour la transaction. */
  private lockedValues(
    attributeId: number,
    trx: TransactionClientContract
  ): Promise<AttributeValue[]> {
    return AttributeValue.query({ client: trx })
      .where('attributeId', attributeId)
      .forUpdate()
      .orderBy('position')
      .orderBy('slug')
  }

  /** Écrit `position = rang` sur les seules valeurs dont le rang a changé. */
  private async renumberValues(
    ordered: AttributeValue[],
    trx: TransactionClientContract
  ): Promise<void> {
    await Promise.all(
      ordered.map(async (row, position) => {
        if (row.position === position) return
        await row.useTransaction(trx).merge({ position }).save()
      })
    )
  }

  /**
   * Supprime une valeur. Refusé si des produits la portent ou si des nuances de
   * couleur lui sont rattachées (`parent_value_id`).
   */
  async deleteValue(value: AttributeValue, context: AdminActionContext): Promise<void> {
    if (await this.exists('product_attributes', 'attribute_value_id', value.id)) {
      throw new AttributeValueInUseException('products')
    }
    if (await this.exists('attribute_values', 'parent_value_id', value.id)) {
      throw new AttributeValueInUseException('children')
    }
    await db.transaction(async (trx) => {
      await value.useTransaction(trx).delete()
      await this.audit.record(
        {
          action: 'attribute_value.deleted',
          targetType: 'attribute_value',
          targetId: value.id,
          changes: { before: { attributeId: value.attributeId, slug: value.slug } },
        },
        { ...context, client: trx }
      )
    })
    this.referenceData.invalidate('attributeValues')
  }

  private async exists(table: string, column: string, id: number): Promise<boolean> {
    const row = await db.from(table).where(column, id).select('id').first()
    return row !== null
  }

  /**
   * Écrit les noms **saisis** (`is_auto = false`). Une ligne inchangée garde son
   * marquage ; une langue absente du payload n'est pas touchée.
   */
  private async writeAttributeTranslations(
    attribute: Attribute,
    translations: UpdateAttributeData['translations'],
    trx: TransactionClientContract
  ): Promise<void> {
    if (!translations) return
    for (const locale of CONTENT_LOCALES) {
      const name = translations[locale]?.name
      if (!name) continue

      const existing = await AttributeTranslation.query({ client: trx })
        .where('attributeId', attribute.id)
        .where('locale', locale)
        .first()
      if (!existing) {
        await AttributeTranslation.create(
          { attributeId: attribute.id, locale, name, isAuto: false },
          { client: trx }
        )
      } else if (existing.name !== name) {
        await existing.useTransaction(trx).merge({ name, isAuto: false }).save()
      }
    }
  }

  /**
   * Écrit les libellés **saisis** d'une valeur (`is_auto = false`), comme
   * `writeAttributeTranslations`.
   */
  private async writeValueTranslations(
    value: AttributeValue,
    translations: UpdateAttributeValueData['translations'],
    trx: TransactionClientContract
  ): Promise<void> {
    if (!translations) return
    for (const locale of CONTENT_LOCALES) {
      const label = translations[locale]?.label
      if (!label) continue

      const existing = await AttributeValueTranslation.query({ client: trx })
        .where('attributeValueId', value.id)
        .where('locale', locale)
        .first()
      if (!existing) {
        await AttributeValueTranslation.create(
          { attributeValueId: value.id, locale, label, isAuto: false },
          { client: trx }
        )
      } else if (existing.label !== label) {
        await existing.useTransaction(trx).merge({ label, isAuto: false }).save()
      }
    }
  }
}
