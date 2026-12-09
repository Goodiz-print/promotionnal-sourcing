import './css/app.css'
import 'vue-sonner/style.css'
import { client } from '~/client'
import Layout from '~/layouts/default.vue'
import { i18nPlugin } from '~/i18n'
import {
  readInitialPage,
  recoverMissingTranslations,
  reloadForStaleDictionary,
  withInitialTranslations,
  type InitialPage,
} from '~/i18n/initial_translations'
import type { InitialTranslationsStatus } from '#shared/types/i18n'
import { createInertiaApp } from '@inertiajs/vue3'
import { TuyauProvider } from '@adonisjs/inertia/vue'
import { createSSRApp, type DefineComponent, h } from 'vue'
import { resolvePageComponent } from '@adonisjs/inertia/helpers'
import { pageTitle } from '#shared/helpers/page_title'

const appName = import.meta.env.VITE_APP_NAME || 'Promotional Sourcing'

/** Monte l'application Inertia sur la page initiale (dictionnaire déjà chargé). */
function mountApp(page: InitialPage | undefined, status: InitialTranslationsStatus) {
  return createInertiaApp({
    page,
    title: (title) => pageTitle(title, appName),
    resolve: (name) => {
      return resolvePageComponent(
        `./pages/${name}.vue`,
        import.meta.glob<DefineComponent>('./pages/**/*.vue'),
        Layout
      )
    },
    setup({ el, App, props, plugin }) {
      createSSRApp({ render: () => h(TuyauProvider, { client }, { default: () => h(App, props) }) })
        .use(plugin)
        .use(i18nPlugin)
        .mount(el)
      if (status === 'missing') recoverMissingTranslations()
    },
    // Barre de progression désactivée : le layout voile le contenu et le menu affiche un
    // spinner sur le lien cliqué (`useNavigationLoading`).
    progress: false,
  })
}

/**
 * Le dictionnaire de traductions n'est plus dans le HTML (#330) : on le charge
 * avant l'hydratation, pour que le rendu client soit identique au SSR.
 */
async function boot() {
  const initialPage = readInitialPage()
  if (!initialPage) {
    return mountApp(undefined, 'ready')
  }

  const { page, status } = await withInitialTranslations(initialPage)
  const requestedUrl = String(initialPage.props.translationsUrl)
  if (status === 'stale' && reloadForStaleDictionary(requestedUrl)) {
    return
  }
  return mountApp(page, status)
}

void boot()
