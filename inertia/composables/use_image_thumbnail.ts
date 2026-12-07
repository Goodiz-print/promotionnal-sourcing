import { ref } from 'vue'
import {
  centeredSquareCrop,
  parseStoredThumbnails,
  withThumbnail,
  withoutThumbnail,
} from '#shared/helpers/image_search_client'
import { IMAGE_SEARCH_THUMBNAIL_KEY, IMAGE_SEARCH_THUMBNAIL_SIZE } from '#shared/types/image_search'

/** Qualité JPEG de la miniature : elle tient dans quelques kilo-octets. */
const THUMBNAIL_QUALITY = 0.8

/**
 * Miniatures locales des photos cherchées (data URL JPEG), rangées par jeton de
 * recherche (`image=<uuid>` de l'URL) : la pastille montre celle du jeton de
 * l'URL courante, y compris après « Précédent ». Elles ne vivent que dans le
 * navigateur (`sessionStorage`) : une photo n'est jamais relue depuis le serveur.
 *
 * État de module : il n'est écrit que depuis un gestionnaire d'événement ou après
 * montage, donc jamais pendant un rendu serveur (où il serait commun aux requêtes).
 */
export const imageThumbnails = ref<Record<string, string>>({})

/** Miniatures rangées dans l'onglet ; `null` si le stockage est indisponible. */
function readStoredThumbnails(): Record<string, string> | null {
  try {
    return parseStoredThumbnails(window.sessionStorage.getItem(IMAGE_SEARCH_THUMBNAIL_KEY))
  } catch {
    // Stockage indisponible (navigation privée, cookies refusés).
    return null
  }
}

/** Pose la table des miniatures, à l'écran et dans l'onglet. */
function saveThumbnails(thumbnails: Record<string, string>): void {
  imageThumbnails.value = thumbnails
  try {
    window.sessionStorage.setItem(IMAGE_SEARCH_THUMBNAIL_KEY, JSON.stringify(thumbnails))
  } catch {
    // Stockage indisponible ou plein : les miniatures restent affichées jusqu'au rechargement.
  }
}

/** Table à jour : celle de l'onglet, sinon (stockage indisponible) celle en mémoire. */
const currentThumbnails = () => readStoredThumbnails() ?? imageThumbnails.value

/** Relit les miniatures rangées dans l'onglet. À appeler après montage (pas de `window` en SSR). */
export function loadImageThumbnails(): void {
  // Stockage indisponible : aucune miniature, la pastille montre une icône générique.
  imageThumbnails.value = readStoredThumbnails() ?? {}
}

/** Range la miniature de la recherche `token` ; la plus ancienne est évincée au-delà de la borne. */
export function rememberImageThumbnail(token: string, dataUrl: string): void {
  saveThumbnails(withThumbnail(currentThumbnails(), { token, dataUrl }))
}

/** Oublie la miniature de la recherche `token`, et seulement celle-là. */
export function forgetImageThumbnail(token: string): void {
  saveThumbnails(withoutThumbnail(currentThumbnails(), token))
}

/** Dessine le carré centré de la photo dans un canvas de la taille de la miniature. */
function drawThumbnail(bitmap: ImageBitmap): string | null {
  const crop = centeredSquareCrop(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = IMAGE_SEARCH_THUMBNAIL_SIZE
  canvas.height = IMAGE_SEARCH_THUMBNAIL_SIZE
  const context = canvas.getContext('2d')
  if (!crop || !context) return null

  // Fond blanc : un PNG transparent deviendrait noir une fois en JPEG.
  context.fillStyle = 'white'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, crop.x, crop.y, crop.side, crop.side, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', THUMBNAIL_QUALITY)
}

/**
 * Fabrique la miniature d'une photo dans le navigateur. `null` — sans jamais
 * lever — si l'API manque (pas de canvas, vieux navigateur) ou si l'image est
 * illisible : la pastille montre alors une icône générique.
 */
export async function renderImageThumbnail(file: Blob): Promise<string | null> {
  if (typeof createImageBitmap !== 'function') return null

  try {
    const bitmap = await createImageBitmap(file)
    const dataUrl = drawThumbnail(bitmap)
    bitmap.close()
    return dataUrl?.startsWith('data:image/') ? dataUrl : null
  } catch {
    return null
  }
}
