import { computed, getCurrentInstance, inject, type App, type InjectionKey } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { IntlMessageFormat } from 'intl-messageformat'
import type { Data } from '@generated/data'
import { DEFAULT_LOCALE, type Locale, type Translations } from '#shared/types/i18n'

/**
 * Valeurs interpolables dans un message ICU (ex: { count }, { name }).
 */
export type TranslateData = Record<string, string | number | boolean | Date>

/**
 * Cache des formatteurs ICU. Instancier un IntlMessageFormat est coûteux,
 * on mémoïse donc par couple locale + clé.
 */
const formatterCache = new Map<string, IntlMessageFormat>()

/**
 * Résout une clé de traduction dans le dictionnaire fourni et applique
 * le formatage ICU (interpolation, pluriels, dates…) si nécessaire.
 *
 * Retourne la clé elle-même lorsqu'aucune traduction n'est trouvée, ce
 * qui rend les oublis visibles sans faire planter le rendu.
 */
export function translate(
  translations: Translations,
  locale: Locale,
  key: string,
  data?: TranslateData
): string {
  const message = translations[key]
  if (message === undefined) {
    return key
  }

  // Pas de placeholder ICU : on évite le coût du parsing.
  if (!message.includes('{')) {
    return message
  }

  const cacheKey = `${locale}::${key}`
  let formatter = formatterCache.get(cacheKey)
  if (!formatter) {
    formatter = new IntlMessageFormat(message, locale)
    formatterCache.set(cacheKey, formatter)
  }

  return String(formatter.format(data))
}

/**
 * Dictionnaire fourni par le rendu serveur (#330) : le SSR retire `translations`
 * de la page sérialisée dans le HTML et le passe au plugin. Côté navigateur, le
 * dictionnaire vit dans les props de la page (prop `once`).
 */
export const SSR_TRANSLATIONS_KEY: InjectionKey<Translations | undefined> =
  Symbol('ssrTranslations')

/** Options du plugin : le SSR y passe le dictionnaire retiré de la page. */
export interface I18nPluginOptions {
  translations?: Translations
}

function readSharedProps(fallback?: Translations) {
  const props = usePage<Data.SharedProps>().props
  const locale = (props.locale ?? DEFAULT_LOCALE) as Locale
  const translations = (props.translations ?? fallback ?? {}) as Translations
  return { locale, translations }
}

/** Dictionnaire du SSR, lisible seulement dans le `setup` d'un composant. */
function injectedTranslations(): Translations | undefined {
  return getCurrentInstance() ? inject(SSR_TRANSLATIONS_KEY, undefined) : undefined
}

/**
 * Composable i18n pour le `<script setup>`.
 *
 * @example
 * const { t, locale } = useI18n()
 * t('auth.login.title')
 * t('common.greeting', { name: user.fullName })
 */
export function useI18n() {
  const fallback = injectedTranslations()
  const locale = computed<Locale>(() => readSharedProps(fallback).locale)

  function t(key: string, data?: TranslateData): string {
    const { locale: currentLocale, translations } = readSharedProps(fallback)
    return translate(translations, currentLocale, key, data)
  }

  return { t, locale }
}

/**
 * Plugin Vue exposant `t()` comme propriété globale, utilisable
 * directement dans les templates : {{ t('common.nav.login') }}
 */
export const i18nPlugin = {
  install(app: App, options: I18nPluginOptions = {}) {
    app.provide(SSR_TRANSLATIONS_KEY, options.translations)
    app.config.globalProperties.t = (key: string, data?: TranslateData): string => {
      const { locale, translations } = readSharedProps(options.translations)
      return translate(translations, locale, key, data)
    }
  },
}

declare module 'vue' {
  interface ComponentCustomProperties {
    t: (key: string, data?: TranslateData) => string
  }
}
