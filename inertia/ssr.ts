import { client } from '~/client'
import Layout from '~/layouts/default.vue'
import { i18nPlugin } from '~/i18n'
import { createInertiaApp } from '@inertiajs/vue3'
import { TuyauProvider } from '@adonisjs/inertia/vue'
import { renderToString } from '@vue/server-renderer'
import { createSSRApp, h, type DefineComponent } from 'vue'
import { resolvePageComponent } from '@adonisjs/inertia/helpers'
import { withoutTranslations } from '#shared/helpers/i18n_dictionary'

export default function render(fullPage: any) {
  // #330 : le dictionnaire sert au rendu (plugin i18n) mais n'est pas sérialisé
  // dans le HTML ; le navigateur le charge à `translationsUrl` (cache immuable).
  const { page, translations } = withoutTranslations(fullPage)
  return createInertiaApp({
    page,
    render: renderToString,
    resolve: (name) => {
      return resolvePageComponent(
        `./pages/${name}.vue`,
        import.meta.glob<DefineComponent>('./pages/**/*.vue', { eager: true }),
        Layout
      )
    },
    setup: ({ App, props, plugin }) => {
      return createSSRApp({
        render: () => h(TuyauProvider, { client }, { default: () => h(App, props) }),
      })
        .use(plugin)
        .use(i18nPlugin, { translations })
    },
  })
}
