import { readFile } from 'node:fs/promises'
import { inject } from '@adonisjs/core'
import type { MultipartFile } from '@adonisjs/core/bodyparser'
import logger from '@adonisjs/core/services/logger'
import searchConfig from '#config/search'
import {
  ImageDescriptionFailedError,
  ImageSearchDisabledError,
} from '#exceptions/image_search_errors'
import type User from '#models/user'
import ImageEmbeddingProvider from '#services/image_embedding/image_embedding_provider'
import ImageNormalizer from '#services/image_normalizer'
import TextVectorCache from '#services/image_embedding/text_vector_cache'
import ImageSearchSessionStore from '#services/image_search_session_store'
import SearchReferenceService from '#services/search/search_reference_service'
import ImageDescriptionProvider from '#services/vision/image_description_provider'
import {
  isImageDescriptionAvailable,
  isImageSearchAvailable,
  isImageSimilarityAvailable,
} from '#services/vision/image_search_availability'
import {
  NO_IMAGE_FILTERS,
  pickImageVocabulary,
  sanitizeImageDescription,
} from '#shared/helpers/image_search'
import { withTimeout } from '#shared/helpers/async'
import { textVectorCacheKey } from '#shared/helpers/image_embedding'
import { combineVectors, isVector } from '#shared/helpers/vectors'
import type {
  ImageSearchContext,
  ImageSearchDescription,
  ImageSearchStart,
} from '#shared/types/image_search'
import type { ProductDirectoryFilters } from '#shared/types/product'

const NO_IMAGE_SEARCH: ImageSearchContext = {
  state: { active: false, mode: null, expired: false },
  vector: null,
}

const EXPIRED_IMAGE_SEARCH: ImageSearchContext = {
  state: { active: false, mode: null, expired: true },
  vector: null,
}

/**
 * Recherche par image (lot 3, ADR 0007). À l'envoi d'une photo : normalisation,
 * puis **en parallèle** son vecteur (similarité visuelle) et sa description
 * (mots-clés + filtres déduits). La photo n'est ni stockée ni journalisée : seuls
 * le vecteur et les filtres déduits sont gardés une heure, dans une session liée
 * à l'utilisateur.
 *
 * Similarité éteinte ou en échec : la description sert de terme de recherche
 * (comportement d'avant le lot 3). Description indisponible ou en échec : la
 * similarité seule, sans filtre déduit. Les deux en échec : erreur.
 */
@inject()
export default class ImageSearchService {
  constructor(
    private descriptions: ImageDescriptionProvider,
    private embeddings: ImageEmbeddingProvider,
    private reference: SearchReferenceService,
    private sessions: ImageSearchSessionStore,
    private normalizer: ImageNormalizer,
    private textVectors: TextVectorCache
  ) {}

  /** Traite la photo envoyée par `user` et ouvre sa session de recherche. */
  async start(file: MultipartFile, user: User, locale: string): Promise<ImageSearchStart> {
    if (!isImageSearchAvailable()) throw new ImageSearchDisabledError()

    const image = await this.normalizer.normalize(await this.read(file))
    const [embedding, description] = await Promise.all([
      this.embed(image),
      this.describe(image, locale),
    ])
    const query = description?.query || null
    // Ni vecteur ni mots-clés : rien à chercher.
    if (!embedding && !query) throw new ImageDescriptionFailedError('no vector, no description')

    const filters = description?.filters ?? NO_IMAGE_FILTERS
    const model = embedding ? this.embeddings.model : null
    const session = await this.sessions.create({ userId: user.id, embedding, model, filters })
    return embedding
      ? { sessionId: session.id, mode: 'similarity', query: null, filters }
      : { sessionId: session.id, mode: 'keywords', query, filters }
  }

  /**
   * Session désignée par l'URL du catalogue (`image=<uuid>`). Jeton absent : pas
   * de recherche par image. Jeton périmé, inconnu, d'un autre compte ou visiteur
   * anonyme : `expired`, le jeton est ignoré. Il en va de même d'un vecteur
   * calculé par un **autre modèle** que le modèle courant : il n'est pas dans
   * l'espace des vecteurs du catalogue, s'en servir rendrait des produits au hasard.
   */
  async resolve(filters: ProductDirectoryFilters, user: User | null): Promise<ImageSearchContext> {
    if (!filters.imageSearchId) return NO_IMAGE_SEARCH

    const session = user ? await this.sessions.find(filters.imageSearchId, user.id) : null
    if (!session) return EXPIRED_IMAGE_SEARCH

    const similar = isImageSimilarityAvailable() && session.embedding !== null
    if (similar && session.model !== this.embeddings.model) return EXPIRED_IMAGE_SEARCH
    return {
      state: { active: true, mode: similar ? 'similarity' : 'keywords', expired: false },
      vector: similar ? session.embedding : null,
    }
  }

  /**
   * Vecteur de requête : celui de la photo, **combiné** à celui du texte saisi
   * quand il y en a un (même espace, pondération `textWeight`). Si le texte ne
   * peut pas être vectorisé à temps, la photo seule est cherchée.
   */
  async queryVector(image: number[], search: string | null): Promise<number[]> {
    const text = search?.trim()
    if (!text) return image

    const vector = await this.textVector(text)
    return vector ? combineVectors(image, vector, searchConfig.imageEmbedder.textWeight) : image
  }

  /**
   * Vecteur d'un texte dans l'espace des images, depuis le cache quand il y est :
   * cette vectorisation a lieu à chaque page du catalogue (frappe, pagination,
   * facette). Délai court ; `null` en cas d'échec ou de dépassement (non mis en cache).
   */
  private async textVector(text: string): Promise<number[] | null> {
    const key = textVectorCacheKey(this.embeddings.model, text)
    const cached = this.textVectors.get(key)
    if (cached) return cached

    try {
      const vector = await withTimeout(
        this.embeddings.embedText(text),
        searchConfig.imageEmbedder.textTimeoutMs
      )
      if (!isVector(vector, this.embeddings.dimensions)) return null
      this.textVectors.set(key, vector)
      return vector
    } catch (error) {
      logger.warn({ err: error }, 'image search: text could not be embedded, photo alone')
      return null
    }
  }

  /** Une erreur de lecture du fichier temporaire est une panne serveur : elle remonte. */
  private read(file: MultipartFile): Promise<Buffer> {
    if (!file.tmpPath) throw new Error('Uploaded image has no temporary path')
    return readFile(file.tmpPath)
  }

  /** Vecteur de la photo, ou `null` (similarité éteinte, erreur, dimension inattendue). */
  private async embed(image: Buffer): Promise<number[] | null> {
    if (!isImageSimilarityAvailable()) return null

    try {
      const vector = await this.embeddings.embedImage(image)
      if (isVector(vector, this.embeddings.dimensions)) return vector
      logger.warn('image search: unexpected embedding dimension')
    } catch (error) {
      logger.warn({ err: error }, 'image search: embedding failed, falling back to keywords')
    }
    return null
  }

  /** Description validée contre le référentiel, ou `null` (fonction coupée, échec du modèle). */
  private async describe(image: Buffer, locale: string): Promise<ImageSearchDescription | null> {
    if (!isImageDescriptionAvailable()) return null

    try {
      const vocabulary = await this.reference.vocabulary(locale)
      const raw = await this.descriptions.describe({
        image,
        mimeType: 'image/jpeg',
        locale,
        vocabulary: pickImageVocabulary(vocabulary),
      })
      return sanitizeImageDescription(raw, vocabulary)
    } catch (error) {
      logger.warn({ err: error }, 'image search: description failed')
      return null
    }
  }
}
