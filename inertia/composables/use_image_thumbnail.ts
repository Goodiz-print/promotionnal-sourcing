import { ref } from 'vue'
import { centeredSquareCrop } from '#shared/helpers/image_search_client'
import { IMAGE_SEARCH_THUMBNAIL_KEY, IMAGE_SEARCH_THUMBNAIL_SIZE } from '#shared/types/image_search'

/** Qualité JPEG de la miniature : elle tient dans quelques kilo-octets. */
const THUMBNAIL_QUALITY = 0.8

/**
 * Miniature locale de la photo cherchée (data URL JPEG), partagée entre la barre
 * de recherche qui la fabrique et la pastille qui l'affiche. Elle ne vit que dans
 * le navigateur (`sessionStorage`) : la photo n'est jamais relue depuis le serveur.
 *
 * État de module : il n'est écrit que depuis un gestionnaire d'événement ou après
 * montage, donc jamais pendant un rendu serveur (où il serait commun aux requêtes).
 */
export const imageThumbnail = ref<string | null>(null)

/** Relit la miniature rangée dans l'onglet. À appeler après montage (pas de `window` en SSR). */
export function loadImageThumbnail(): void {
  try {
    imageThumbnail.value = window.sessionStorage.getItem(IMAGE_SEARCH_THUMBNAIL_KEY)
  } catch {
    // Stockage indisponible (navigation privée, quota) : icône générique.
    imageThumbnail.value = null
  }
}

/** Pose (ou retire, avec `null`) la miniature, à l'écran et dans l'onglet. */
export function setImageThumbnail(dataUrl: string | null): void {
  imageThumbnail.value = dataUrl
  try {
    if (dataUrl) window.sessionStorage.setItem(IMAGE_SEARCH_THUMBNAIL_KEY, dataUrl)
    else window.sessionStorage.removeItem(IMAGE_SEARCH_THUMBNAIL_KEY)
  } catch {
    // Stockage indisponible : la miniature reste affichée jusqu'au rechargement.
  }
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
