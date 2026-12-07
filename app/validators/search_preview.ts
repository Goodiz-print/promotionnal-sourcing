import vine from '@vinejs/vine'
import { SEARCH_MAX_QUERY_LENGTH, SEARCH_MIN_QUERY_LENGTH } from '#shared/types/search'

/** Terme de l'aperçu de la barre de recherche (`GET /:locale/search/preview?q=`). */
export const searchPreviewValidator = vine.create({
  q: vine.string().trim().minLength(SEARCH_MIN_QUERY_LENGTH).maxLength(SEARCH_MAX_QUERY_LENGTH),
})
