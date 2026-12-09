import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent, type Plugin } from 'vue'
import { mount } from '@vue/test-utils'

const FR_MESSAGES = {
  'common.nav.login': 'Connexion',
  'common.greeting': 'Bonjour {name}',
  'cart.items': 'Vous avez {count, plural, =0 {aucun article} one {# article} other {# articles}}',
}

// Props de la page courante, modifiables d'un test à l'autre (SSR : sans dictionnaire).
const pageProps: { props: Record<string, unknown> } = { props: {} }

vi.mock('@inertiajs/vue3', () => ({ usePage: () => pageProps }))

import type { I18nPluginOptions } from '~/i18n'

const { translate, useI18n, i18nPlugin } = await import('~/i18n')

beforeEach(() => {
  pageProps.props = { locale: 'fr', supportedLocales: ['fr', 'en'], translations: FR_MESSAGES }
})

describe('translate', () => {
  it('renvoie la clé quand la traduction est absente', () => {
    expect(translate({}, 'fr', 'missing.key')).toBe('missing.key')
  })

  it('renvoie le message brut sans placeholder ICU', () => {
    expect(translate({ 'a.b': 'Bonjour' }, 'fr', 'a.b')).toBe('Bonjour')
  })

  it('interpole les variables ICU', () => {
    expect(translate({ 'a.b': 'Bonjour {name}' }, 'fr', 'a.b', { name: 'Malo' })).toBe(
      'Bonjour Malo'
    )
  })

  it('gère les pluriels ICU', () => {
    const messages = {
      items: 'Vous avez {count, plural, =0 {aucun article} one {# article} other {# articles}}',
    }
    expect(translate(messages, 'fr', 'items', { count: 0 })).toBe('Vous avez aucun article')
    expect(translate(messages, 'fr', 'items', { count: 3 })).toBe('Vous avez 3 articles')
  })
})

describe('useI18n', () => {
  it('expose la locale active et un t() branché sur les props partagées', () => {
    const { t, locale } = useI18n()
    expect(locale.value).toBe('fr')
    expect(t('common.nav.login')).toBe('Connexion')
    expect(t('common.greeting', { name: 'Malo' })).toBe('Bonjour Malo')
  })
})

describe('dictionnaire fourni par le SSR (#330)', () => {
  // Une sonde : `fromComposable` passe par useI18n(), `t` par la propriété globale.
  const Probe = defineComponent({
    setup() {
      const { t: fromComposable } = useI18n()
      return { fromComposable }
    },
    template: "<p>{{ fromComposable('common.nav.login') }}|{{ t('common.nav.login') }}</p>",
  })
  const ssrPlugin: [Plugin, I18nPluginOptions] = [
    i18nPlugin,
    { translations: { 'common.nav.login': 'Log in' } },
  ]

  it('useI18n et le t() global lisent le dictionnaire du plugin hors des props', () => {
    pageProps.props = { locale: 'en' }
    const wrapper = mount(Probe, { global: { plugins: [ssrPlugin] } })
    expect(wrapper.text()).toBe('Log in|Log in')
  })

  it('le dictionnaire de la page prime (navigateur, après un changement de langue)', () => {
    const wrapper = mount(Probe, { global: { plugins: [ssrPlugin] } })
    expect(wrapper.text()).toBe('Connexion|Connexion')
  })

  it('sans dictionnaire du tout, la clé reste visible', () => {
    pageProps.props = { locale: 'fr' }
    const wrapper = mount(Probe, { global: { plugins: [i18nPlugin] } })
    expect(wrapper.text()).toBe('common.nav.login|common.nav.login')
  })
})
