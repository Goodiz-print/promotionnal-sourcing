import { describe, it, expect, vi } from 'vitest'
import { reactive } from 'vue'
import { mount } from '@vue/test-utils'

const translations: Record<string, string> = {
  'common.search.history.label': 'Suggestions de recherche',
  'common.search.history.recent': 'Recherches récentes',
  'common.search.history.popular': 'Recherches populaires',
  'common.search.history.clearRecent': 'Effacer',
}

const page = reactive({ props: { locale: 'fr', supportedLocales: ['fr', 'en'], translations } })
vi.mock('@inertiajs/vue3', () => ({ usePage: () => page }))

const { default: SearchSuggestionsPanel } =
  await import('~/components/search/search_suggestions_panel.vue')

const BASE = {
  listId: 'list',
  recent: ['mug bleu', 'gourde'],
  popular: ['tote bag'],
  activeIndex: -1,
}

const mountPanel = (props: Record<string, unknown> = {}) =>
  mount(SearchSuggestionsPanel, { props: { ...BASE, ...props } })

describe('SearchSuggestionsPanel', () => {
  it('liste les récentes puis les populaires, indexées dans l’ordre d’affichage', () => {
    const wrapper = mountPanel()

    expect(wrapper.attributes('role')).toBe('listbox')
    expect(wrapper.attributes('aria-label')).toBe('Suggestions de recherche')
    const options = wrapper.findAll('[role="option"]')
    expect(options.map((option) => option.text())).toEqual(['mug bleu', 'gourde', 'tote bag'])
    expect(options.map((option) => option.attributes('id'))).toEqual([
      'list-option-0',
      'list-option-1',
      'list-option-2',
    ])
    expect(wrapper.findAll('[role="group"]').map((group) => group.find('p').text())).toEqual([
      'Recherches récentes',
      'Recherches populaires',
    ])
  })

  it('un groupe vide n’est pas rendu', () => {
    const wrapper = mountPanel({ recent: [] })

    expect(wrapper.find('[data-testid="search-suggestions-recent"]').exists()).toBe(false)
    expect(wrapper.get('[role="option"]').attributes('id')).toBe('list-option-0')
  })

  it('surligne l’option active', () => {
    const wrapper = mountPanel({ activeIndex: 2 })

    const selected = wrapper
      .findAll('[role="option"]')
      .map((option) => option.attributes('aria-selected'))
    expect(selected).toEqual(['false', 'false', 'true'])
  })

  it('émet le terme choisi et l’option survolée', async () => {
    const wrapper = mountPanel()
    const popular = wrapper.findAll('[role="option"]')[2]

    await popular.trigger('mouseenter')
    await popular.trigger('click')

    expect(wrapper.emitted('activate')).toEqual([[2]])
    expect(wrapper.emitted('pick')).toEqual([['tote bag']])
  })

  it('« Effacer » n’existe que pour des récentes effaçables', async () => {
    expect(mountPanel().text()).not.toContain('Effacer')

    const wrapper = mountPanel({ clearable: true })
    await wrapper.get('[data-testid="search-suggestions-recent"] button').trigger('click')

    expect(wrapper.emitted('clear')).toHaveLength(1)
    // Les populaires ne s'effacent pas.
    expect(wrapper.findAll('[data-testid="search-suggestions-popular"] button')).toHaveLength(1)
  })

  it('`inline` rend la liste dans le flux (recherche plein écran)', () => {
    expect(mountPanel().classes()).toContain('absolute')
    expect(mountPanel({ inline: true }).classes()).not.toContain('absolute')
  })

  it('le clic ne fait pas perdre le focus au champ (Safari ne focalise pas un bouton cliqué)', () => {
    const wrapper = mountPanel({ clearable: true })
    const pressed = (selector: string) => {
      const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
      wrapper.get(selector).element.dispatchEvent(event)
      return event.defaultPrevented
    }

    // `mousedown` neutralisé : le champ garde le focus, le panneau reste ouvert jusqu'au clic.
    expect(pressed('[role="option"]')).toBe(true)
    expect(pressed('[data-testid="search-suggestions-recent"] button')).toBe(true)
  })
})
