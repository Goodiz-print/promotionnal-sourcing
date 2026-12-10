import { afterEach, describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type { SupplierOptionType } from '#shared/types/rfq'

const translations = {
  'rfq.suppliers.empty': 'Aucun fournisseur',
  'rfq.suppliers.noMatch': 'Aucun résultat',
  'rfq.suppliers.searchLabel': 'Rechercher',
  'rfq.suppliers.searchPlaceholder': 'Nom',
  'rfq.suppliers.selected': '{count} sélectionnés',
}

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return { usePage: () => m.inertiaPage(translations), router: { reload: vi.fn() } }
})

const { default: RfqSupplierPicker } = await import('~/components/rfqs/rfq_supplier_picker.vue')
const { router } = await import('@inertiajs/vue3')

function option(id: number, name: string): SupplierOptionType {
  return { id, name, slug: name.toLowerCase(), logoUrl: null }
}

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('rfq_supplier_picker.vue', () => {
  it('relance une recherche serveur (partial reload) après la saisie', async () => {
    vi.useFakeTimers()
    const wrapper = mount(RfqSupplierPicker, {
      props: { modelValue: [], options: [option(1, 'Alpha')] },
    })

    await wrapper.find('input[type="search"]').setValue(' zeta ')
    vi.advanceTimersByTime(300)

    expect(router.reload).toHaveBeenCalledWith(
      expect.objectContaining({ data: { supplierSearch: 'zeta' }, only: ['supplierOptions'] })
    )
  })

  it('garde affiché un fournisseur coché absent des nouveaux résultats', async () => {
    const wrapper = mount(RfqSupplierPicker, {
      props: { modelValue: [1], options: [option(1, 'Alpha'), option(2, 'Beta')] },
    })

    await wrapper.setProps({ options: [option(3, 'Zeta')] })

    const labels = wrapper.findAll('label').map((label) => label.text())
    expect(labels).toEqual(expect.arrayContaining(['Alpha', 'Zeta']))
    expect(labels).not.toContain('Beta')
  })

  it('distingue « aucun fournisseur » et « aucun résultat »', async () => {
    const wrapper = mount(RfqSupplierPicker, { props: { modelValue: [], options: [] } })
    expect(wrapper.text()).toContain('Aucun fournisseur')

    await wrapper.find('input[type="search"]').setValue('xyz')
    expect(wrapper.text()).toContain('Aucun résultat')
  })
})
