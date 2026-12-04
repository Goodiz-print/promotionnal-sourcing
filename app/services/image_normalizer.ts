import logger from '@adonisjs/core/services/logger'
import sharp from 'sharp'
import { InvalidImageError } from '#exceptions/image_search_errors'
import {
  IMAGE_SEARCH_MAX_DIMENSION,
  IMAGE_SEARCH_MAX_INPUT_PIXELS,
} from '#shared/types/image_search'

/**
 * Normalisation d'une image avant de l'envoyer à un modèle (vision, embeddings) :
 * orientation EXIF corrigée, côté borné, JPEG, métadonnées retirées. La même
 * pour la photo d'un acheteur et pour les images du catalogue, afin que leurs
 * vecteurs soient comparables.
 */
export default class ImageNormalizer {
  /** Lève `InvalidImageError` si le contenu n'est pas une image décodable. */
  async normalize(source: Buffer): Promise<Buffer> {
    try {
      return await sharp(source, { limitInputPixels: IMAGE_SEARCH_MAX_INPUT_PIXELS })
        .rotate()
        .resize(IMAGE_SEARCH_MAX_DIMENSION, IMAGE_SEARCH_MAX_DIMENSION, {
          fit: 'inside',
          withoutEnlargement: true,
        })
        .jpeg({ quality: 80 })
        .toBuffer()
    } catch (error) {
      logger.warn({ err: error }, 'image could not be decoded')
      throw new InvalidImageError()
    }
  }
}
