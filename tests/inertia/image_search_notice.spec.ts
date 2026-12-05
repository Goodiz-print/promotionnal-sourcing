import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type { ImageSearchStateType } from '#shared/types/image_search'

const translations = {
  'products.imageSearch.banner':
    'Résultats pour votre photo : « {query} ». Vous pouvez modifier la recherche.',
  'products.imageSearch.similarity': 'Résultats visuellement proches de votre photo.',
  'products.imageSearch.expired': 'Cette recherche par photo a expiré.',
}

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return { usePage: () => m.inertiaPage(translations) }
})

const { default: ImageSearchNotice } =
  await import('~/components/catalogue/image_search_notice.vue')

const state = (overrides: Partial<ImageSearchStateType>): ImageSearchStateType => ({
  active: true,
  mode: 'similarity',
  expired: false,
  ...overrides,
})

const notice = (props: { state?: ImageSearchStateType; term?: string | null }) =>
  mount(ImageSearchNotice, { props })

describe('ImageSearchNotice', () => {
  it('similarité : résultats visuellement proches', () => {
    const wrapper = notice({ state: state({}), term: null })

    expect(wrapper.text()).toBe('Résultats visuellement proches de votre photo.')
  })

  it('similarité affinée par un terme : toujours le bandeau de similarité', () => {
    const wrapper = notice({ state: state({}), term: 'bleu' })

    expect(wrapper.text()).toBe('Résultats visuellement proches de votre photo.')
  })

  it('repli mots-clés : le terme tiré de la photo, modifiable', () => {
    const wrapper = notice({ state: state({ mode: 'keywords' }), term: 'gourde inox' })

    expect(wrapper.text()).toBe(
      'Résultats pour votre photo : « gourde inox ». Vous pouvez modifier la recherche.'
    )
  })

  it('repli mots-clés sans terme (effacé par l’acheteur) : aucun bandeau', () => {
    expect(notice({ state: state({ mode: 'keywords' }), term: null }).text()).toBe('')
    expect(notice({ state: state({ mode: 'keywords' }), term: '' }).text()).toBe('')
  })

  it('jeton périmé : alerte qui invite à renvoyer la photo', () => {
    const wrapper = notice({ state: { active: false, mode: null, expired: true }, term: 'mug' })

    expect(wrapper.get('[data-testid="image-search-expired"]').text()).toBe(
      'Cette recherche par photo a expiré.'
    )
  })

  it('aucune recherche par image : rien', () => {
    expect(notice({ term: 'mug' }).text()).toBe('')
    expect(notice({ state: { active: false, mode: null, expired: false } }).text()).toBe('')
  })
})
