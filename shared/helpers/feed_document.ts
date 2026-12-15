/**
 * Documents PDF des flux fournisseurs (lot 4b) : calculs purs, sans base ni
 * réseau. `SupplierDocumentService` orchestre téléchargements et écritures.
 */
import type {
  FeedDocumentChanges,
  FeedDocumentRow,
  NormalizedDocument,
  ResolvedFeedDocument,
} from '#shared/types/supplier_feed'

/** Longueur de `product_documents.original_name`. */
const NAME_MAX_LENGTH = 255

/** Dernier segment du chemin d'une URL, décodé ; `null` s'il est vide ou illisible. */
export function urlFileName(url: string): string | null {
  try {
    const segment = new URL(url).pathname.split('/').pop() ?? ''
    return decodeURIComponent(segment).trim() || null
  } catch {
    return null
  }
}

/**
 * Nom affiché d'un document de flux : celui du connecteur, sinon le nom du
 * fichier dans l'URL, sinon `<type>.pdf`. Tronqué à la longueur de la colonne.
 */
export function feedDocumentName(document: NormalizedDocument): string {
  const name = document.name?.trim() || urlFileName(document.url) || `${document.type}.pdf`
  return name.slice(0, NAME_MAX_LENGTH)
}

/** Documents du flux sans doublon d'URL (le premier l'emporte). */
export function uniqueFeedDocuments(documents: NormalizedDocument[]): NormalizedDocument[] {
  return documents.filter(
    (document, index) => documents.findIndex(({ url }) => url === document.url) === index
  )
}

/**
 * Écart entre les documents de flux d'une fiche et le flux du jour :
 *  - `insert` : documents copiés dont l'URL n'est pas encore rattachée ;
 *  - `update` : URL déjà rattachée dont le type ou le nom a changé ;
 *  - `remove` : URL absente du flux (`feedUrls`). Une URL encore annoncée mais
 *    non téléchargée cette fois (échec réseau) est **gardée**.
 * Les documents saisis à la main n'entrent jamais dans `current`.
 */
export function feedDocumentChanges(
  current: FeedDocumentRow[],
  feedUrls: string[],
  resolved: ResolvedFeedDocument[]
): FeedDocumentChanges {
  const announced = new Set(feedUrls)
  const byUrl = new Map(current.map((row) => [row.sourceUrl, row]))
  return {
    insert: resolved.filter((document) => !byUrl.has(document.sourceUrl)),
    update: resolved.flatMap((document) => {
      const row = byUrl.get(document.sourceUrl)
      const changed =
        row !== undefined &&
        (row.type !== document.type || row.originalName !== document.originalName)
      return changed
        ? [{ id: row.id, type: document.type, originalName: document.originalName }]
        : []
    }),
    remove: current.filter((row) => !announced.has(row.sourceUrl)),
  }
}
