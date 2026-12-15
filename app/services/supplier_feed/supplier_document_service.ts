import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import supplierFeedsConfig from '#config/supplier_feeds'
import ProductDocument from '#models/product_document'
import PdfService from '#services/pdf_service'
import StorageService from '#services/storage/storage_service'
import SupplierHttpClient from '#services/supplier_feed/supplier_http_client'
import { sequentially } from '#shared/helpers/async'
import {
  feedDocumentChanges,
  feedDocumentName,
  uniqueFeedDocuments,
} from '#shared/helpers/feed_document'
import { hasPdfHeader } from '#shared/helpers/pdf'
import { isPresent } from '#shared/helpers/supplier_feed'
import { DOCUMENT_MAX_BYTES, DOCUMENT_MIME_TYPE } from '#shared/types/document'
import type Product from '#models/product'
import type {
  FeedDocumentCopy,
  FeedDocumentRow,
  NormalizedDocument,
  ResolvedFeedDocument,
  ResolvedFeedDocuments,
} from '#shared/types/supplier_feed'

const TABLE = 'product_documents'

/**
 * Documents PDF des flux fournisseurs (lot 4b). Chaque URL est copiée **une
 * fois** dans Cellar (compressée, 20 Mo au plus) puis réutilisée par toutes les
 * fiches qui l'annoncent. L'import ne touche qu'à ses propres lignes
 * (`source_url` renseignée) : un document déposé à la main n'est jamais retiré.
 */
@inject()
export default class SupplierDocumentService {
  constructor(
    private http: SupplierHttpClient,
    private storage: StorageService,
    private pdf: PdfService
  ) {}

  /**
   * Copies Cellar des documents du flux, **hors transaction** (réseau lent).
   * Une URL déjà copiée n'est pas retéléchargée. Un PDF injoignable, trop lourd
   * ou qui n'en est pas un est écarté (warning) sans bloquer la fiche ; une
   * autre erreur libère les copies faites et remonte.
   */
  async resolve(feed: NormalizedDocument[]): Promise<ResolvedFeedDocuments> {
    const documents = uniqueFeedDocuments(feed)
    const known = await this.copiedByUrl(documents.map((document) => document.url))
    const fresh: number[] = []
    const copyOf = async (document: NormalizedDocument): Promise<ResolvedFeedDocument | null> => {
      const copy = known.get(document.url) ?? (await this.download(document.url))
      if (copy === null) return null
      if (!known.has(document.url)) fresh.push(copy.storageObjectId)
      const { url: sourceUrl, type } = document
      return { sourceUrl, type, originalName: feedDocumentName(document), ...copy }
    }
    try {
      const resolved = await sequentially(documents, copyOf)
      return {
        announcedUrls: documents.map((document) => document.url),
        documents: resolved.filter(isPresent),
        freshStorageObjectIds: fresh,
      }
    } catch (error) {
      await this.storage.discard(fresh)
      throw error
    }
  }

  /**
   * Aligne les documents de flux de la fiche, **dans la transaction** de
   * l'import : rattache les nouveaux, recale type et nom, retire ceux dont
   * l'URL a disparu. Les nouvelles lignes sont écrites avant toute libération
   * (un fichier partagé n'est jamais purgé). Renvoie les pierres tombales à
   * purger après le commit (fichiers que plus rien ne référence).
   */
  async syncFromFeed(
    trx: TransactionClientContract,
    product: Product,
    resolved: ResolvedFeedDocuments
  ): Promise<number[]> {
    const current = await this.feedRows(trx, product)
    const changes = feedDocumentChanges(current, resolved.announcedUrls, resolved.documents)
    if (changes.insert.length > 0) {
      await ProductDocument.createMany(
        changes.insert.map((document) => ({ ...document, productId: product.id })),
        { client: trx }
      )
    }
    await Promise.all(
      changes.update.map(({ id, type, originalName }) =>
        trx.from(TABLE).where('id', id).update({ type, original_name: originalName })
      )
    )
    return this.remove(trx, changes.remove)
  }

  /**
   * Gabarits de zones de marquage (lot 4c) rattachés à la fiche : id du document
   * `marking_template` par URL du flux. Lu dans la transaction, après
   * `syncFromFeed`. Une URL rattachée sous un autre type (déjà annoncée comme
   * certificat…) n'est pas un gabarit et reste absente.
   */
  async templateIds(
    trx: TransactionClientContract,
    product: Product,
    urls: string[]
  ): Promise<Map<string, number>> {
    if (urls.length === 0) return new Map()
    const rows = await ProductDocument.query({ client: trx })
      .select('id', 'sourceUrl')
      .where('productId', product.id)
      .where('type', 'marking_template')
      .whereIn('sourceUrl', urls)
    return new Map(rows.map((row) => [row.sourceUrl ?? '', row.id]))
  }

  /** Supprime les lignes et libère leurs fichiers, dans la transaction. */
  private async remove(trx: TransactionClientContract, rows: FeedDocumentRow[]): Promise<number[]> {
    if (rows.length === 0) return []
    await trx
      .from(TABLE)
      .whereIn(
        'id',
        rows.map((row) => row.id)
      )
      .delete()
    const objectIds = [...new Set(rows.map((row) => row.storageObjectId).filter(isPresent))]
    // Libérations l'une après l'autre : même transaction, verrou par clé.
    const tombstones = await sequentially(objectIds, (id) => this.storage.release(trx, id))
    // `null` : fichier encore référencé (autre fiche, autre ligne), rien à purger.
    return tombstones.filter(isPresent)
  }

  /** Lignes de la fiche écrites par l'import. */
  private async feedRows(
    trx: TransactionClientContract,
    product: Product
  ): Promise<FeedDocumentRow[]> {
    const rows = await ProductDocument.query({ client: trx })
      .select('id', 'sourceUrl', 'type', 'originalName', 'storageObjectId')
      .where('productId', product.id)
      .whereNotNull('sourceUrl')
    return rows.map((row) => ({
      id: row.id,
      sourceUrl: row.sourceUrl ?? '',
      type: row.type,
      originalName: row.originalName,
      storageObjectId: row.storageObjectId,
    }))
  }

  /** URL déjà copiées dans Cellar, toutes fiches confondues. */
  private async copiedByUrl(urls: string[]): Promise<Map<string, FeedDocumentCopy>> {
    if (urls.length === 0) return new Map()
    const rows = await ProductDocument.query()
      .select('sourceUrl', 'storageObjectId', 'sizeBytes')
      .whereIn('sourceUrl', urls)
      .whereNotNull('storageObjectId')
    return new Map(
      rows.map((row) => [
        row.sourceUrl ?? '',
        { storageObjectId: row.storageObjectId ?? 0, sizeBytes: row.sizeBytes },
      ])
    )
  }

  /**
   * Télécharge, vérifie l'en-tête PDF, compresse (repli sans Ghostscript) et
   * stocke. `null` si le document est écarté.
   */
  private async download(url: string): Promise<FeedDocumentCopy | null> {
    const content = await this.fetchPdf(url)
    if (content === null) return null
    const { content: compressed } = await this.pdf.compress(content)
    const object = await this.storage.storeContent(compressed, 'pdf', DOCUMENT_MIME_TYPE)
    return { storageObjectId: object.id, sizeBytes: compressed.length }
  }

  /**
   * Contenu du PDF, ou `null` (warning) s'il est injoignable, plus lourd que
   * `DOCUMENT_MAX_BYTES` ou sans en-tête `%PDF-`. Le prochain import réessaiera.
   * Le message d'erreur du client HTTP porte déjà l'URL masquée.
   */
  private async fetchPdf(url: string): Promise<Buffer | null> {
    try {
      const { content } = await this.http.getBuffer(url, {
        maxBytes: DOCUMENT_MAX_BYTES,
        timeoutMs: supplierFeedsConfig.http.documentTimeoutMs,
      })
      if (hasPdfHeader(content)) return content
      logger.warn('supplier document is not a PDF, skipped')
    } catch (error) {
      logger.warn({ err: error }, 'supplier document download failed, skipped')
    }
    return null
  }
}
