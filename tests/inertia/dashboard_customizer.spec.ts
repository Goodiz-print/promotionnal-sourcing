import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import type { DashboardWidgetState } from '#shared/types/dashboard'

const translations = {
  'dashboard.widgets.customize': 'Personnaliser',
  'dashboard.widgets.title': 'Widgets du tableau de bord',
  'dashboard.widgets.description': 'Choisissez les widgets à afficher et leur ordre.',
  'dashboard.widgets.save': 'Enregistrer',
  'dashboard.widgets.cancel': 'Annuler',
  'dashboard.widgets.moveUp': 'Monter',
  'dashboard.widgets.moveDown': 'Descendre',
  'dashboard.widgets.empty.title': 'Aucun widget affiché',
  'dashboard.widgets.empty.description': 'Utilisez « Personnaliser » pour réafficher des widgets.',
  'dashboard.widgets.labels.counters': 'Compteurs de la plateforme',
  'dashboard.widgets.labels.queueHealth': 'Santé de la file d’attente',
  'dashboard.widgets.labels.kpis': 'Indicateurs KPI',
}

const put = vi.hoisted(() => vi.fn())
vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return { usePage: () => m.inertiaPage(translations), useForm: m.makeUseForm({ put }) }
})
vi.mock('~/client', () => ({
  urlFor: (name: string, params: Record<string, string>) => `/${params.locale}/${name}`,
}))
vi.mock('@adonisjs/inertia/vue', async () => {
  const { LinkStub } = await import('./support/inertia_mocks')
  return { Link: LinkStub }
})

import DashboardCustomizer from '~/components/dashboard/dashboard_customizer.vue'
import DashboardHeader from '~/components/dashboard/dashboard_header.vue'

const WIDGETS: DashboardWidgetState[] = [
  { key: 'counters', visible: true },
  { key: 'queueHealth', visible: true },
  { key: 'kpis', visible: false },
]

function mountCustomizer(widgets = WIDGETS) {
  return mount(DashboardCustomizer, {
    props: { widgets, route: 'admin.dashboard.widgets.update' },
  })
}

/** Widgets envoyés au dernier `form.put` (le formulaire factice est le `this` de l'appel). */
function sentWidgets() {
  const form = put.mock.contexts.at(-1) as { widgets: DashboardWidgetState[] }
  return form.widgets
}

describe('DashboardCustomizer', () => {
  beforeEach(() => {
    put.mockReset()
  })

  it('liste les widgets dans l’ordre, avec leur visibilité', () => {
    const wrapper = mountCustomizer()

    const labels = wrapper.findAll('li').map((item) => item.text())
    expect(labels).toEqual([
      'Compteurs de la plateforme',
      'Santé de la file d’attente',
      'Indicateurs KPI',
    ])
    const checkbox = wrapper.find<HTMLInputElement>('#widget-kpis').element
    expect(checkbox.checked).toBe(false)
  })

  it('désactive « monter » sur le premier et « descendre » sur le dernier', () => {
    const wrapper = mountCustomizer()

    expect(wrapper.find('[data-testid="widget-up-counters"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="widget-down-kpis"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="widget-up-kpis"]').attributes('disabled')).toBeUndefined()
  })

  it('envoie l’ordre et la visibilité modifiés au tableau de bord visé', async () => {
    const wrapper = mountCustomizer()

    await wrapper.find('#widget-kpis').setValue(true)
    await wrapper.find('[data-testid="widget-up-kpis"]').trigger('click')
    await wrapper.find('[data-testid="widget-up-kpis"]').trigger('click')
    await wrapper.find('form').trigger('submit')

    expect(put).toHaveBeenCalledWith(
      '/fr/admin.dashboard.widgets.update',
      expect.objectContaining({ preserveScroll: true })
    )
    expect(sentWidgets()).toEqual([
      { key: 'kpis', visible: true },
      { key: 'counters', visible: true },
      { key: 'queueHealth', visible: true },
    ])
  })

  it('ne modifie pas les props reçues', async () => {
    const widgets = WIDGETS.map((widget) => ({ ...widget }))
    const wrapper = mountCustomizer(widgets)

    await wrapper.find('#widget-counters').setValue(false)

    expect(widgets[0].visible).toBe(true)
  })

  it('affiche l’erreur d’un widget renvoyée par le serveur', async () => {
    put.mockImplementation(function (this: { errors: Record<string, string> }) {
      this.errors = { 'widgets.0.key': 'Widget inconnu' }
    })
    const wrapper = mountCustomizer()

    await wrapper.find('form').trigger('submit')

    expect(wrapper.find('[data-testid="dashboard-customizer-error"]').text()).toBe('Widget inconnu')
  })

  it('se ferme après l’enregistrement et sur « Annuler »', async () => {
    put.mockImplementation((_url: string, options: { onSuccess: () => void }) =>
      options.onSuccess()
    )
    const wrapper = mountCustomizer()

    await wrapper.find('form').trigger('submit')
    const cancel = wrapper.findAll('button').find((button) => button.text() === 'Annuler')
    await cancel?.trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(2)
  })
})

describe('DashboardHeader', () => {
  function mountHeader(widgets: DashboardWidgetState[]) {
    return mount(DashboardHeader, {
      props: {
        title: 'Administration',
        description: 'Vue d’ensemble',
        widgets,
        route: 'admin.dashboard.widgets.update',
      },
    })
  }

  it('ouvre et referme le panneau de personnalisation', async () => {
    const wrapper = mountHeader(WIDGETS)
    expect(wrapper.find('[data-testid="dashboard-customizer"]').exists()).toBe(false)

    await wrapper.find('[data-testid="dashboard-customize"]').trigger('click')
    expect(wrapper.find('[data-testid="dashboard-customizer"]').exists()).toBe(true)

    await wrapper.find('[data-testid="dashboard-customize"]').trigger('click')
    expect(wrapper.find('[data-testid="dashboard-customizer"]').exists()).toBe(false)
  })

  it('invite à réafficher des widgets quand tout est masqué', () => {
    const wrapper = mountHeader(WIDGETS.map((widget) => ({ ...widget, visible: false })))

    expect(wrapper.find('[data-testid="dashboard-empty"]').text()).toContain('Aucun widget affiché')
  })

  it('sans widget disponible, ne propose pas de personnaliser', () => {
    const wrapper = mountHeader([])

    expect(wrapper.find('[data-testid="dashboard-customize"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="dashboard-empty"]').exists()).toBe(false)
  })
})
