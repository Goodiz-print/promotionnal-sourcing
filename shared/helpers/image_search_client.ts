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

/** Nombre de miniatures gardées dans l'onglet : les dernières recherches par photo. */
export const IMAGE_SEARCH_THUMBNAILS_MAX = 5

/** Préfixe d'une miniature valide : une data URL d'image, rien d'autre. */
const THUMBNAIL_PREFIX = 'data:image/'

/** Lecture tolérante d'un JSON : `null` si le texte n'en est pas un. */
function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/**
 * Miniatures rangées dans l'onglet, par jeton de recherche (`{ jeton: data URL }`).
 * Lecture tolérante : valeur absente, JSON invalide, valeur qui n'est pas un objet
 * (dont l'ancien format, une data URL nue) → objet vide ; une entrée dont la
 * valeur n'est pas une data URL d'image est écartée.
 */
export function parseStoredThumbnails(raw: string | null): Record<string, string> {
  const parsed = raw ? parseJson(raw) : null
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}

  return Object.fromEntries(
    Object.entries(parsed).filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === 'string' && entry[1].startsWith(THUMBNAIL_PREFIX)
    )
  )
}

/** Miniatures sans celle de ce jeton (nouvel objet, l'ordre des autres est gardé). */
export function withoutThumbnail(
  thumbnails: Record<string, string>,
  token: string
): Record<string, string> {
  return Object.fromEntries(Object.entries(thumbnails).filter(([key]) => key !== token))
}

/** Miniature locale d'une recherche par photo : son jeton et sa data URL. */
export interface ThumbnailEntry {
  token: string
  dataUrl: string
}

/**
 * Miniatures avec `entry` ajoutée **en dernier** (réinsérée si son jeton
 * existait) ; au-delà de `max`, les plus anciennes sont évincées. L'ordre
 * d'insertion des clés fait foi : les jetons sont des UUID, jamais des entiers
 * (qu'un objet JavaScript rangerait en tête).
 */
export function withThumbnail(
  thumbnails: Record<string, string>,
  entry: ThumbnailEntry,
  max: number = IMAGE_SEARCH_THUMBNAILS_MAX
): Record<string, string> {
  const others = Object.entries(withoutThumbnail(thumbnails, entry.token))
  const entries = [...others, [entry.token, entry.dataUrl]]
  return Object.fromEntries(entries.slice(Math.max(entries.length - Math.max(max, 0), 0)))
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
