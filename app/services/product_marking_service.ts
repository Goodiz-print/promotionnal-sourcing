import { inject } from '@adonisjs/core'
import MarkingTechnique from '#models/marking_technique'
import ProductDocument from '#models/product_document'
import ProductMarkingPosition from '#models/product_marking_position'
import ProductMarkingPositionTechnique from '#models/product_marking_position_technique'
import ProductMarkingPriceTier from '#models/product_marking_price_tier'
import StorageService from '#services/storage/storage_service'
import { invalidMarkingInput } from '#exceptions/catalogue_errors'
import { sequentially } from '#shared/helpers/async'
import {
  defaultTechniqueId,
  hasSeveralDefaultTechniques,
  markingImageObjectIds,
  positionImage,
} from '#shared/helpers/marking'
import { isPresent } from '#shared/helpers/supplier_feed'
import type Product from '#models/product'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type {
  PreviousMarkingPosition,
  ProductMarkingPositionInput,
  ProductMarkingPositionTechniqueInput,
  ProductMarkingPriceTierInput,
} from '#shared/types/marking'

/**
 * Marquage structuré d'un produit (écart 2) : positions, techniques possibles par
 * position, et grille de prix de marquage. Appelé par `SupplierProductService`
 * **dans la transaction du produit** : toute incohérence (technique inconnue,
 * technique dupliquée, gabarit étranger…) lève une erreur de validation qui
 * annule l'ensemble.
 *
 * Sémantique « remplace l'ensemble » (comme variantes / paliers) : `undefined` =
 * inchangé ; un tableau (même vide) devient l'état cible, réécrit en entier.
 *
 * Renvoie les pierres tombales des photos de zone (lot 4c) que plus rien ne
 * référence, à passer à `StorageService.dispatchDeletions` après le commit.
 */
@inject()
export default class ProductMarkingService {
  constructor(private storage: StorageService) {}

  async sync(
    trx: TransactionClientContract,
    product: Product,
    positions: ProductMarkingPositionInput[] | undefined,
    priceTiers: ProductMarkingPriceTierInput[] | undefined
  ): Promise<number[]> {
    if (positions === undefined && priceTiers === undefined) return []

    // Techniques référencées par les positions **et** la grille, résolues en une
    // seule requête d'existence partagée par les deux synchronisations.
    const referenced = [
      ...(positions ?? []).flatMap((position) =>
        (position.techniques ?? []).map((technique) => technique.markingTechniqueId)
      ),
      ...(priceTiers ?? []).map((tier) => tier.markingTechniqueId),
    ]
    const knownTechniques = await this.knownTechniqueIds(trx, referenced)

    const tombstones =
      positions === undefined
        ? []
        : await this.syncPositions(trx, product, positions, knownTechniques)
    if (priceTiers !== undefined)
      await this.syncPriceTiers(trx, product, priceTiers, knownTechniques)
    return tombstones
  }

  /**
   * Positions réécrites à chaque synchronisation (leurs techniques partent en
   * cascade). Chaque position reçoit son `position` = ordre dans le tableau. Le
   * gabarit, s'il est fourni, doit être un document **du produit** de type
   * `marking_template` ; une technique doit exister et n'apparaître qu'une fois
   * par position. Une seule technique « par défaut » par position ; quand
   * l'entrée ne renseigne `isDefault` nulle part sur une position (formulaire),
   * celle déjà connue pour la position de même nom est conservée, comme sa
   * photo quand l'entrée n'en fournit pas. Les anciennes photos sont libérées
   * après l'écriture des nouvelles lignes (une photo gardée n'est jamais purgée).
   */
  private async syncPositions(
    trx: TransactionClientContract,
    product: Product,
    inputs: ProductMarkingPositionInput[],
    knownTechniques: Set<number>
  ): Promise<number[]> {
    // Gabarits valides : documents du produit de type `marking_template`.
    const validTemplates = await this.validTemplateIds(trx, product, inputs)
    this.assertTemplates(inputs, validTemplates)
    // Lu avant la suppression : les lignes partent en cascade.
    const previous = await this.previousPositions(trx, product)
    const previousByName = new Map(previous.map((position) => [position.name, position]))

    // Remplacement d'ensemble : supprime tout, puis recrée (techniques en cascade).
    await ProductMarkingPosition.query({ client: trx }).where('productId', product.id).delete()

    for (const [index, input] of inputs.entries()) {
      const techniques = input.techniques ?? []
      const known = previousByName.get(input.name)
      const defaultId = this.defaultTechniqueOf(index, techniques, known?.defaultTechniqueId)

      const position = await ProductMarkingPosition.create(
        {
          productId: product.id,
          name: input.name,
          maxWidthMm: input.maxWidthMm ?? null,
          maxHeightMm: input.maxHeightMm ?? null,
          templateDocumentId: input.templateDocumentId ?? null,
          ...positionImage(input, known?.image),
          position: index,
        },
        { client: trx }
      )

      const seen = new Set<number>()
      const rows = techniques.map((technique, techniqueIndex) => {
        const field = `markingPositions.${index}.techniques.${techniqueIndex}.markingTechniqueId`
        if (!knownTechniques.has(technique.markingTechniqueId)) {
          throw invalidMarkingInput(field, 'Unknown marking technique', 'exists')
        }
        if (seen.has(technique.markingTechniqueId)) {
          throw invalidMarkingInput(field, 'Duplicate technique on position', 'unique')
        }
        seen.add(technique.markingTechniqueId)
        return {
          markingPositionId: position.id,
          markingTechniqueId: technique.markingTechniqueId,
          maxColors: technique.maxColors ?? null,
          defaultSetupCharge:
            typeof technique.defaultSetupCharge === 'number'
              ? String(technique.defaultSetupCharge)
              : null,
          isDefault: technique.markingTechniqueId === defaultId,
        }
      })
      if (rows.length > 0) {
        await ProductMarkingPositionTechnique.createMany(rows, { client: trx })
      }
    }
    return this.releaseImages(trx, previous)
  }

  /** Rejette un gabarit qui n'est pas un document `marking_template` du produit. */
  private assertTemplates(inputs: ProductMarkingPositionInput[], validTemplates: Set<number>) {
    const index = inputs.findIndex(
      ({ templateDocumentId }) => templateDocumentId && !validTemplates.has(templateDocumentId)
    )
    if (index === -1) return
    throw invalidMarkingInput(
      `markingPositions.${index}.templateDocumentId`,
      'Template must be a product document of type marking_template',
      'exists'
    )
  }

  /**
   * Libère les photos des positions réécrites, l'une après l'autre (même
   * transaction, verrou par clé). `release` renvoie `null` pour une photo
   * encore référencée (gardée, ou partagée avec une autre fiche).
   */
  private async releaseImages(
    trx: TransactionClientContract,
    previous: PreviousMarkingPosition[]
  ): Promise<number[]> {
    const objectIds = markingImageObjectIds(previous.map(({ image }) => image))
    const tombstones = await sequentially(objectIds, (id) => this.storage.release(trx, id))
    return tombstones.filter(isPresent)
  }

  /**
   * Grille de prix de marquage : réécrite à chaque synchronisation. Technique
   * existante, unicité (technique, quantité), devise reprise du produit.
   */
  private async syncPriceTiers(
    trx: TransactionClientContract,
    product: Product,
    inputs: ProductMarkingPriceTierInput[],
    knownTechniques: Set<number>
  ): Promise<void> {
    const seen = new Set<string>()
    const rows = inputs.map((input, index) => {
      if (!knownTechniques.has(input.markingTechniqueId)) {
        throw invalidMarkingInput(
          `markingPriceTiers.${index}.markingTechniqueId`,
          'Unknown marking technique',
          'exists'
        )
      }
      const key = `${input.markingTechniqueId}:${input.minQuantity}`
      if (seen.has(key)) {
        throw invalidMarkingInput(
          `markingPriceTiers.${index}.minQuantity`,
          'Duplicate marking tier',
          'unique'
        )
      }
      seen.add(key)

      return {
        productId: product.id,
        markingTechniqueId: input.markingTechniqueId,
        minQuantity: input.minQuantity,
        unitPrice: String(input.unitPrice),
        currency: product.currency ?? 'EUR',
      }
    })

    await ProductMarkingPriceTier.query({ client: trx }).where('productId', product.id).delete()
    if (rows.length > 0) await ProductMarkingPriceTier.createMany(rows, { client: trx })
  }

  /**
   * Technique « par défaut » à écrire sur la position `index` (helper
   * `defaultTechniqueId`) ; rejette une saisie qui en marque plusieurs.
   */
  private defaultTechniqueOf(
    index: number,
    techniques: ProductMarkingPositionTechniqueInput[],
    previousId: number | null | undefined
  ): number | null {
    if (hasSeveralDefaultTechniques(techniques)) {
      throw invalidMarkingInput(
        `markingPositions.${index}.techniques`,
        'Only one default technique per position',
        'unique'
      )
    }
    return defaultTechniqueId(techniques, previousId ?? null)
  }

  /** Nom, technique « par défaut » et photo actuels de chaque position du produit. */
  private async previousPositions(
    trx: TransactionClientContract,
    product: Product
  ): Promise<PreviousMarkingPosition[]> {
    const positions = await ProductMarkingPosition.query({ client: trx })
      .where('productId', product.id)
      .select('id', 'name', 'imageStorageObjectId', 'imageSourceUrl')
      .preload('techniques', (query) =>
        query.where('isDefault', true).select('markingPositionId', 'markingTechniqueId')
      )
    return positions.map((position) => ({
      name: position.name,
      defaultTechniqueId: position.techniques[0]?.markingTechniqueId ?? null,
      image: {
        imageStorageObjectId: position.imageStorageObjectId,
        imageSourceUrl: position.imageSourceUrl,
      },
    }))
  }

  /**
   * Identifiants de techniques **existants** parmi ceux fournis (garde contre un
   * id inconnu ou forgé, comme `syncFacets` pour les facettes).
   */
  private async knownTechniqueIds(
    trx: TransactionClientContract,
    ids: number[]
  ): Promise<Set<number>> {
    const unique = [...new Set(ids)]
    if (unique.length === 0) return new Set<number>()
    const rows = await MarkingTechnique.query({ client: trx }).whereIn('id', unique).select('id')
    return new Set(rows.map((row) => row.id))
  }

  /**
   * Gabarits (documents) utilisables par les positions : les documents **du
   * produit** de type `marking_template` parmi les `templateDocumentId` fournis.
   */
  private async validTemplateIds(
    trx: TransactionClientContract,
    product: Product,
    inputs: ProductMarkingPositionInput[]
  ): Promise<Set<number>> {
    const wanted = new Set<number>()
    for (const input of inputs) if (input.templateDocumentId) wanted.add(input.templateDocumentId)
    if (wanted.size === 0) return new Set<number>()

    const documents = await ProductDocument.query({ client: trx })
      .where('productId', product.id)
      .where('type', 'marking_template')
      .whereIn('id', [...wanted])
      .select('id')
    return new Set(documents.map((document) => document.id))
  }
}
