import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const translations = {
  'products.quality.alert.supplier': 'Produits incomplets',
  'products.quality.alert.platform': 'Produits de la plateforme incomplets',
  'products.quality.alert.missingImage':
    '{count, plural, one {# produit sans image} other {# produits sans image}}',
  'products.quality.alert.missingTranslation':
    '{count, plural, one {# produit sans texte} other {# produits sans texte}}',
  'products.quality.alert.view': 'Voir',
  'products.quality.edit.title': 'Fiche incomplète',
  'products.quality.edit.missing_image': 'Ajoutez une image.',
  'products.quality.edit.missing_translation': 'Renseignez {locales}.',
  'organization.switch.otherNotice': 'Ce lien concerne {name}.',
  'organization.switch.action': 'Passer sur {name}',
}

const post = vi.fn()
vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return { usePage: () => m.inertiaPage(translations), router: { post } }
})
vi.mock('~/client', () => ({
  urlFor: (_name: string, params: { id: number }) => `/fr/organization/switch/${params.id}`,
}))
vi.mock('@adonisjs/inertia/vue', async () => {
  const { LinkStub } = await import('./support/inertia_mocks')
  return { Link: LinkStub }
})

const { default: ProductQualityAlert } =
  await import('~/components/products/product_quality_alert.vue')
const { default: ProductQualityBanner } =
  await import('~/components/products/product_quality_banner.vue')

const { default: OrganizationSwitchNotice } =
  await import('~/components/organization/organization_switch_notice.vue')

const hrefs = { imageHref: '/fr/x?quality=missing_image', translationHref: '/fr/x?quality=t' }

describe('product_quality_alert.vue', () => {
  it('affiche chaque famille de manque avec son lien', () => {
    const wrapper = mount(ProductQualityAlert, {
      props: {
        counts: { missingImage: 2, missingTranslation: 1, total: 2 },
        scope: 'supplier',
        ...hrefs,
      },
    })
    expect(wrapper.text()).toContain('Produits incomplets')
    expect(wrapper.find('[data-testid="product-quality-alert-image"]').text()).toContain(
      '2 produits sans image'
    )
    expect(wrapper.find('[data-testid="product-quality-alert-translation"]').text()).toContain(
      '1 produit sans texte'
    )
    expect(wrapper.html()).toContain('/fr/x?quality=missing_image')
  })

  it('ne montre que les familles concernées, et rien sans manque', () => {
    const partial = mount(ProductQualityAlert, {
      props: {
        counts: { missingImage: 0, missingTranslation: 3, total: 3 },
        scope: 'platform',
        ...hrefs,
      },
    })
    expect(partial.text()).toContain('Produits de la plateforme incomplets')
    expect(partial.find('[data-testid="product-quality-alert-image"]').exists()).toBe(false)

    const none = mount(ProductQualityAlert, {
      props: {
        counts: { missingImage: 0, missingTranslation: 0, total: 0 },
        scope: 'supplier',
        ...hrefs,
      },
    })
    expect(none.find('[data-testid="product-quality-alert"]').exists()).toBe(false)
  })
})

describe('product_quality_banner.vue', () => {
  it('liste les manques de la fiche et les langues absentes', () => {
    const wrapper = mount(ProductQualityBanner, {
      props: {
        quality: { issues: ['missing_image', 'missing_translation'], missingLocales: ['fr', 'en'] },
      },
    })
    expect(wrapper.text()).toContain('Fiche incomplète')
    expect(wrapper.text()).toContain('Ajoutez une image.')
    expect(wrapper.text()).toContain('Renseignez FR, EN.')
  })

  it('fiche complète : aucun bandeau', () => {
    const wrapper = mount(ProductQualityBanner, {
      props: { quality: { issues: [], missingLocales: [] } },
    })
    expect(wrapper.find('[data-testid="product-quality-banner"]').exists()).toBe(false)
  })
})

describe('organization_switch_notice.vue', () => {
  it("nomme l'organisation visée et bascule au clic", async () => {
    const wrapper = mount(OrganizationSwitchNotice, {
      props: { organization: { id: 4, name: 'Acme' } },
    })
    expect(wrapper.text()).toContain('Ce lien concerne Acme.')

    await wrapper.get('button').trigger('click')

    expect(post).toHaveBeenCalledWith('/fr/organization/switch/4', {}, { preserveScroll: true })
  })
})
