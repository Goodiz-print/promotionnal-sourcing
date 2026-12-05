import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type { SearchExpansionType } from '#shared/types/search_interpretation'

const translations = {
  'products.searchExpansion.notice': 'Recherche élargie à : {terms}.',
  'products.searchExpansion.revert': 'Revenir à « {query} »',
}

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return { usePage: () => m.inertiaPage(translations) }
})

const { default: SearchExpansionNotice } =
  await import('~/components/catalogue/search_expansion_notice.vue')

const EXPANSION: SearchExpansionType = {
  from: 'cadeau pour un salon écolo',
  terms: ['tote bag', 'gourde', 'carnet'],
}

describe('SearchExpansionNotice', () => {
  it('annonce les produits cherchés à la place de la phrase', () => {
    const wrapper = mount(SearchExpansionNotice, { props: { expansion: EXPANSION } })

    expect(wrapper.text()).toContain('Recherche élargie à : tote bag, gourde, carnet.')
    expect(wrapper.get('button').text()).toBe('Revenir à « cadeau pour un salon écolo »')
  })

  it('le bouton demande de revenir à la phrase d’origine', async () => {
    const wrapper = mount(SearchExpansionNotice, { props: { expansion: EXPANSION } })

    await wrapper.get('button').trigger('click')

    expect(wrapper.emitted('revert')).toEqual([['cadeau pour un salon écolo']])
  })

  it('hors recherche élargie : rien n’est affiché', () => {
    const wrapper = mount(SearchExpansionNotice, { props: {} })

    expect(wrapper.find('[data-testid="search-expansion"]').exists()).toBe(false)
  })
})
