import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import type { AttributeEditType, AttributeValueEditType } from '#shared/types/attribute'

/**
 * Réglages de filtre d'un attribut (liste multiple, mode ET / OU, axe de
 * déclinaison) et ordre de ses valeurs dans le back-office (ADR 0009).
 */
const translations: Record<string, string> = {
  'attributes.form.filter': 'Filtre et déclinaisons',
  'attributes.fields.isMultiple': 'Liste multiple',
  'attributes.fields.isMultipleHint': 'Un produit peut porter plusieurs valeurs.',
  'attributes.fields.filterMode': 'Mode de filtre',
  'attributes.fields.filterModeHint': 'Façon de combiner deux valeurs cochées.',
  'attributes.fields.isVariantAxis': 'Axe de déclinaison',
  'attributes.fields.listOnlyHint': 'Réservé aux listes de valeurs.',
  'attributes.filterModes.any': 'L’une des valeurs cochées (OU)',
  'attributes.filterModes.all': 'Toutes les valeurs cochées (ET)',
  'attributes.values.moveUp': 'Monter {name}',
  'attributes.values.moveDown': 'Descendre {name}',
  'attributes.values.delete': 'Supprimer la valeur',
  'attributes.save': 'Enregistrer',
}

const post = vi.fn()
const patch = vi.fn()
const routerPatch = vi.fn()
let transformer: ((data: Record<string, unknown>) => Record<string, unknown>) | null = null
let lastForm: (Record<string, unknown> & { errors: Record<string, string> }) | null = null

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  const useForm = m.makeUseForm({
    post,
    patch,
    transform(fn: (data: Record<string, unknown>) => Record<string, unknown>) {
      transformer = fn
      return this
    },
  })
  return {
    usePage: () => m.inertiaPage(translations),
    useForm: (data: Record<string, unknown>) => {
      const form = useForm(data)
      if ('isMultiple' in data) lastForm = form
      return form
    },
    router: { patch: (...args: unknown[]) => routerPatch(...args), delete: vi.fn() },
    Head: m.HeadStub,
  }
})
vi.mock('@adonisjs/inertia/vue', async () => {
  const { LinkStub } = await import('./support/inertia_mocks')
  return { Link: LinkStub }
})
vi.mock('~/client', () => ({
  urlFor: (name: string, params: { id?: number; valueId?: number }) =>
    `/fr/${name}/${params.id ?? ''}/${params.valueId ?? ''}`,
}))

const { default: AttributeForm } = await import('~/components/attributes/form/attribute_form.vue')
const { default: ValuesSection } =
  await import('~/components/attributes/form/attribute_values_section.vue')

function attribute(extra: Partial<AttributeEditType> = {}): AttributeEditType {
  return {
    id: 7,
    slug: 'size',
    type: 'enum',
    unit: null,
    isFilterable: true,
    isMultiple: false,
    filterMode: 'any',
    isVariantAxis: false,
    managedBy: 'admin',
    sourceLocale: 'fr',
    translations: { fr: { name: 'Taille', isAuto: false } } as AttributeEditType['translations'],
    values: [],
    ...extra,
  }
}

function value(id: number, slug: string, label = slug.toUpperCase()): AttributeValueEditType {
  return {
    id,
    slug,
    sourceLocale: 'fr',
    label,
    synonyms: [],
    position: 0,
    managedBy: 'admin',
    productsCount: 0,
  }
}

const checkbox = (wrapper: VueWrapper, id: string) =>
  wrapper.find(`#${id}`).element as HTMLInputElement
const select = (wrapper: VueWrapper, id: string) =>
  wrapper.find(`#${id}`).element as HTMLSelectElement

/** Soumet le formulaire et renvoie la saisie telle qu'elle part au serveur. */
async function submitted(wrapper: VueWrapper): Promise<Record<string, unknown>> {
  await wrapper.find('form').trigger('submit')
  return transformer!({ ...lastForm! })
}

beforeEach(() => {
  vi.clearAllMocks()
  transformer = null
  lastForm = null
})

describe('AttributeForm — réglages de filtre', () => {
  it('reprend les réglages enregistrés', () => {
    const wrapper = mount(AttributeForm, {
      props: {
        mode: 'edit',
        attribute: attribute({ isMultiple: true, filterMode: 'all', isVariantAxis: true }),
      },
    })

    expect(checkbox(wrapper, 'isMultiple').checked).toBe(true)
    expect(select(wrapper, 'filterMode').value).toBe('all')
    expect(checkbox(wrapper, 'isVariantAxis').checked).toBe(true)
    expect(wrapper.find('#filterMode').text()).toContain('Toutes les valeurs cochées (ET)')
  })

  it('envoie les trois réglages modifiés sur la route de mise à jour', async () => {
    const wrapper = mount(AttributeForm, { props: { mode: 'edit', attribute: attribute() } })

    await wrapper.find('#isMultiple').setValue(true)
    await wrapper.find('#filterMode').setValue('all')
    await wrapper.find('#isVariantAxis').setValue(true)
    const payload = await submitted(wrapper)

    expect(payload).toMatchObject({ isMultiple: true, filterMode: 'all', isVariantAxis: true })
    // Slug et type sont figés : ils ne partent pas à l'édition.
    expect(payload).not.toHaveProperty('slug')
    expect(payload).not.toHaveProperty('type')
    expect(patch).toHaveBeenCalledWith(
      '/fr/admin.attributes.update/7/',
      expect.objectContaining({ preserveScroll: true })
    )
  })

  it('un attribut du référentiel garde ses réglages modifiables', () => {
    const wrapper = mount(AttributeForm, {
      props: { mode: 'edit', attribute: attribute({ managedBy: 'spec' }) },
    })

    expect(checkbox(wrapper, 'isMultiple').disabled).toBe(false)
    expect(select(wrapper, 'filterMode').disabled).toBe(false)
    expect(checkbox(wrapper, 'isVariantAxis').disabled).toBe(false)
  })

  it('réserve « liste multiple » et le mode de filtre aux listes de valeurs', async () => {
    const wrapper = mount(AttributeForm, {
      props: { mode: 'edit', attribute: attribute({ type: 'number', unit: 'g' }) },
    })

    expect(checkbox(wrapper, 'isMultiple').disabled).toBe(true)
    expect(select(wrapper, 'filterMode').disabled).toBe(true)
    expect(checkbox(wrapper, 'isVariantAxis').disabled).toBe(false)
    expect(wrapper.text()).toContain('Réservé aux listes de valeurs.')
    expect(wrapper.text()).not.toContain('Un produit peut porter plusieurs valeurs.')

    expect(await submitted(wrapper)).toMatchObject({ isMultiple: false, filterMode: 'any' })
  })

  it('à la création, repasser à un type non liste neutralise les réglages de liste', async () => {
    const wrapper = mount(AttributeForm, { props: { mode: 'create' } })

    await wrapper.find('#isMultiple').setValue(true)
    await wrapper.find('#filterMode').setValue('all')
    await wrapper.find('#isVariantAxis').setValue(true)
    await wrapper.find('#type').setValue('number')
    const payload = await submitted(wrapper)

    expect(payload).toMatchObject({
      type: 'number',
      isMultiple: false,
      filterMode: 'any',
      isVariantAxis: true,
    })
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('à la création d’une liste, envoie les réglages cochés', async () => {
    const wrapper = mount(AttributeForm, { props: { mode: 'create' } })

    await wrapper.find('#isMultiple').setValue(true)
    await wrapper.find('#filterMode').setValue('all')

    expect(await submitted(wrapper)).toMatchObject({
      type: 'enum',
      isMultiple: true,
      filterMode: 'all',
      isVariantAxis: false,
    })
  })

  it('affiche les erreurs de validation des réglages', async () => {
    const wrapper = mount(AttributeForm, { props: { mode: 'edit', attribute: attribute() } })

    lastForm!.errors = { isMultiple: 'Réservé aux listes', filterMode: 'Mode refusé' }
    await wrapper.vm.$nextTick()

    const alerts = wrapper.findAll('[role="alert"]').map((alert) => alert.text())
    expect(alerts).toEqual(['Réservé aux listes', 'Mode refusé'])
  })
})

describe('AttributeValuesSection — ordre des valeurs', () => {
  const values = [value(21, 's'), value(22, 'm'), value(23, 'l', '')]
  const mountSection = () => mount(ValuesSection, { props: { attribute: attribute({ values }) } })
  const button = (wrapper: VueWrapper, label: string) =>
    wrapper.find(`button[aria-label="${label}"]`)

  it('désactive « monter » sur la première valeur et « descendre » sur la dernière', () => {
    const wrapper = mountSection()

    expect(button(wrapper, 'Monter S').attributes('disabled')).toBeDefined()
    expect(button(wrapper, 'Descendre S').attributes('disabled')).toBeUndefined()
    expect(button(wrapper, 'Monter M').attributes('disabled')).toBeUndefined()
    expect(button(wrapper, 'Descendre M').attributes('disabled')).toBeUndefined()
    // Sans libellé, le slug nomme la valeur.
    expect(button(wrapper, 'Monter l').attributes('disabled')).toBeUndefined()
    expect(button(wrapper, 'Descendre l').attributes('disabled')).toBeDefined()
  })

  it('descend une valeur par un PATCH Inertia', async () => {
    const wrapper = mountSection()

    await button(wrapper, 'Descendre S').trigger('click')

    expect(routerPatch).toHaveBeenCalledWith(
      '/fr/admin.attribute_values.move/7/21',
      { direction: 'down' },
      expect.objectContaining({ preserveScroll: true })
    )
  })

  it('monte une valeur par un PATCH Inertia', async () => {
    const wrapper = mountSection()

    await button(wrapper, 'Monter M').trigger('click')

    expect(routerPatch).toHaveBeenCalledWith(
      '/fr/admin.attribute_values.move/7/22',
      { direction: 'up' },
      expect.objectContaining({ preserveScroll: true })
    )
  })

  it('bloque les flèches pendant l’envoi', async () => {
    const wrapper = mountSection()
    routerPatch.mockImplementation((_url, _data, options: { onStart: () => void }) =>
      options.onStart()
    )

    await button(wrapper, 'Descendre S').trigger('click')

    expect(button(wrapper, 'Descendre S').attributes('disabled')).toBeDefined()
    // Les autres lignes restent utilisables : chacune suit son propre envoi.
    expect(button(wrapper, 'Monter M').attributes('disabled')).toBeUndefined()
  })

  it('le formulaire d’ajout n’a pas de flèches', () => {
    const wrapper = mount(ValuesSection, { props: { attribute: attribute({ values: [] }) } })

    expect(wrapper.findAll('form')).toHaveLength(1)
    expect(wrapper.find('button[aria-label^="Monter"]').exists()).toBe(false)
  })
})
