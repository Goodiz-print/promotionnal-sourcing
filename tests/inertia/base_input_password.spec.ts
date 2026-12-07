import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const translations = {
  'common.passwordVisibility.show': 'Afficher le mot de passe',
  'common.passwordVisibility.hide': 'Masquer le mot de passe',
}

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return { usePage: () => m.inertiaPage(translations) }
})

const { default: BaseInput } = await import('~/components/base/base_input.vue')

function mountPassword(props: Record<string, unknown> = {}) {
  return mount(BaseInput, {
    props: { id: 'password', modelValue: 'secret', type: 'password', ...props },
  })
}

describe('base_input — mot de passe', () => {
  it('masque la saisie par défaut et propose de l’afficher', () => {
    const wrapper = mountPassword()
    const toggle = wrapper.find('[data-test="password-toggle"]')

    expect(wrapper.find('input').attributes('type')).toBe('password')
    expect(toggle.attributes('type')).toBe('button')
    expect(toggle.attributes('aria-label')).toBe('Afficher le mot de passe')
    expect(toggle.attributes('aria-controls')).toBe('password')
    expect(wrapper.find('input').classes()).toContain('pr-10')
  })

  it('bascule entre saisie visible et masquée au clic', async () => {
    const wrapper = mountPassword()
    const toggle = wrapper.find('[data-test="password-toggle"]')

    await toggle.trigger('click')
    expect(wrapper.find('input').attributes('type')).toBe('text')
    expect(toggle.attributes('aria-label')).toBe('Masquer le mot de passe')

    await toggle.trigger('click')
    expect(wrapper.find('input').attributes('type')).toBe('password')
    expect(toggle.attributes('aria-label')).toBe('Afficher le mot de passe')
  })

  it('désactive le bouton quand le champ est désactivé', () => {
    const wrapper = mountPassword({ disabled: true })

    expect(wrapper.find('[data-test="password-toggle"]').attributes('disabled')).toBeDefined()
  })

  it('n’affiche pas de bouton sur un champ qui n’est pas un mot de passe', () => {
    const wrapper = mount(BaseInput, { props: { id: 'email', modelValue: '', type: 'email' } })

    expect(wrapper.find('[data-test="password-toggle"]').exists()).toBe(false)
    expect(wrapper.find('input').classes()).not.toContain('pr-10')
  })
})
