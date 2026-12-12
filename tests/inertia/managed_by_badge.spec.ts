import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const translations = {
  'attributes.managedBy.badge': 'Géré par le référentiel',
  'attributes.managedBy.hint': 'Réécrit à chaque déploiement.',
}

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return { usePage: () => m.inertiaPage(translations) }
})

const { default: ManagedByBadge } = await import('~/components/admin/managed_by_badge.vue')

describe('ManagedByBadge', () => {
  it('affiche le badge, son icône et son infobulle pour une ligne du référentiel', () => {
    const wrapper = mount(ManagedByBadge, { props: { managedBy: 'spec' } })

    const badge = wrapper.find('[data-testid="managed-by-badge"]')
    expect(badge.text()).toBe('Géré par le référentiel')
    expect(badge.attributes('title')).toBe('Réécrit à chaque déploiement.')
    expect(badge.find('svg').attributes('aria-hidden')).toBe('true')
  })

  it("n'affiche rien pour une ligne gérée par l'admin", () => {
    const wrapper = mount(ManagedByBadge, { props: { managedBy: 'admin' } })

    expect(wrapper.find('[data-testid="managed-by-badge"]').exists()).toBe(false)
    expect(wrapper.text()).toBe('')
  })
})
