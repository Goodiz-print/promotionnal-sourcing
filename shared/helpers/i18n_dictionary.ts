import {
  ENGLISH_FALLBACK_NAMESPACES,
  SERVER_ONLY_NAMESPACES,
  TRANSLATIONS_PROP,
  type Locale,
  type Translations,
} from '../types/i18n.js'

/**
 * Dictionnaire envoyé au navigateur (#330) : calcul pur, partagé entre le serveur
 * (construction, cache) et le client (URL, clé `once`, page sans dictionnaire).
 * Pas de dépendance Node ici : le hash de version vit dans `i18n_dictionary_version`.
 */

/** Domaine d'une clé plate (`landing.hero.title` → `landing`). */
export function namespaceOf(key: string): string {
  return key.split('.', 1)[0]
}

/** Retire les messages réservés au serveur (`emails.*`). */
export function withoutServerOnlyMessages(messages: Translations): Translations {
  const serverOnly = new Set<string>(SERVER_ONLY_NAMESPACES)
  return Object.fromEntries(
    Object.entries(messages).filter(([key]) => !serverOnly.has(namespaceOf(key)))
  )
}

/**
 * Domaines de repli anglais absents de la locale (cf. `ENGLISH_FALLBACK_NAMESPACES`).
 */
export function missingFallbackNamespaces(messages: Translations): string[] {
  const present = new Set(Object.keys(messages).map(namespaceOf))
  return ENGLISH_FALLBACK_NAMESPACES.filter((namespace) => !present.has(namespace))
}

/**
 * Dictionnaire client d'une locale : ses propres messages (sans `emails.*`),
 * complétés par l'anglais pour les domaines qu'elle n'a pas. Les messages de la
 * locale l'emportent toujours sur l'anglais.
 */
export function buildClientDictionary(own: Translations, english: Translations): Translations {
  const messages = withoutServerOnlyMessages(own)
  const missing = new Set(missingFallbackNamespaces(messages))
  if (missing.size === 0) {
    return messages
  }

  const fallback = Object.fromEntries(
    Object.entries(english).filter(([key]) => missing.has(namespaceOf(key)))
  )
  return { ...fallback, ...messages }
}

/**
 * Clé du prop `once` : le client ne la redemande pas tant qu'il détient le même
 * dictionnaire ; une autre locale ou une autre version change la clé.
 */
export function translationsOnceKey(locale: Locale, version: string): string {
  return `${TRANSLATIONS_PROP}:${locale}:${version}`
}

/** URL versionnée du dictionnaire (route `translations.show`). */
export function translationsUrl(locale: Locale, version: string): string {
  return `/i18n/${locale}/${version}`
}

/** Page Inertia minimale manipulée par le SSR et l'amorçage client. */
export interface PageWithProps {
  props: Record<string, unknown>
}

/**
 * Sépare le dictionnaire de la page : le SSR rend avec, mais sérialise dans le
 * HTML (`data-page`) une page qui ne le contient pas.
 */
export function withoutTranslations<P extends PageWithProps>(
  page: P
): { page: P; translations: Translations | undefined } {
  const { [TRANSLATIONS_PROP]: translations, ...props } = page.props
  return { page: { ...page, props }, translations: translations as Translations | undefined }
}

/** Réinjecte le dictionnaire chargé dans la page initiale, avant l'hydratation. */
export function withTranslations<P extends PageWithProps>(page: P, translations: Translations): P {
  return { ...page, props: { ...page.props, [TRANSLATIONS_PROP]: translations } }
}

/** La page porte-t-elle déjà son dictionnaire ? */
export function hasTranslations(page: PageWithProps): boolean {
  return page.props[TRANSLATIONS_PROP] !== undefined
}

/**
 * Faut-il recharger le document pour un dictionnaire périmé ? Une seule fois par
 * URL demandée : si le HTML rechargé réclame encore la même version (déploiement
 * en cours, ancienne instance), on garde le dictionnaire courant au lieu de boucler.
 */
export function shouldReloadForStaleDictionary(
  lastReloadedUrl: string | null,
  requestedUrl: string
): boolean {
  return lastReloadedUrl !== requestedUrl
}
