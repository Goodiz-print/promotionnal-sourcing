import { IMAGE_SEARCH_PARAM } from '../types/image_search.js'

/**
 * Recherche par image, côté navigateur : calculs purs de la barre de recherche
 * (URL du catalogue, choix du fichier déposé, cadrage de la miniature locale).
 */

/** Base factice : seuls le chemin et la query string des URL relatives nous intéressent. */
const BASE = 'http://local'

/** Paramètre de pagination : remis à zéro quand la recherche change. */
const PAGE_PARAM = 'page'

/** Jeton de recherche par image porté par une URL du catalogue (`null` s'il n'y en a pas). */
export function imageSearchTokenFromUrl(url: string): string | null {
  return new URL(url, BASE).searchParams.get(IMAGE_SEARCH_PARAM) || null
}

/**
 * URL du catalogue **sans** la photo : le paramètre `image` est retiré et la
 * pagination repart de la première page ; le terme, les filtres et le tri sont
 * conservés. Renvoie une URL relative (chemin + query string).
 */
export function catalogueUrlWithoutImage(currentUrl: string): string {
  const url = new URL(currentUrl, BASE)
  url.searchParams.delete(IMAGE_SEARCH_PARAM)
  url.searchParams.delete(PAGE_PARAM)

  const query = url.searchParams.toString()
  return query ? `${url.pathname}?${query}` : url.pathname
}

/**
 * Premier fichier image d'un dépôt ou d'un choix de fichiers (`FileList`), ou
 * `null` : un texte ou un PDF glissé sur la barre n'est pas envoyé. Le format
 * exact (jpg, png, webp) est validé par le serveur.
 */
export function firstImageFile<T extends { type: string }>(
  files: ArrayLike<T> | null | undefined
): T | null {
  return Array.from(files ?? []).find((file) => file.type.startsWith('image/')) ?? null
}

/** Le glisser en cours porte-t-il des fichiers (et non du texte ou un lien) ? */
export function isFileDrag(types: ArrayLike<string> | null | undefined): boolean {
  return Array.from(types ?? []).includes('Files')
}

/** Zone source d'une image, à dessiner dans un carré. */
export interface SquareCrop {
  x: number
  y: number
  side: number
}

/**
 * Carré centré le plus grand d'une image `width` × `height` : la miniature
 * remplit sa pastille sans déformer la photo. `null` si l'image est vide.
 */
export function centeredSquareCrop(width: number, height: number): SquareCrop | null {
  const side = Math.min(width, height)
  if (!(side > 0)) return null
  return { x: (width - side) / 2, y: (height - side) / 2, side }
}
