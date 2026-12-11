import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type {
  AttributeAdminType,
  AttributeEditType,
  AttributeValueEditType,
} from '#shared/types/attribute'

const translations = {
  'attributes.managedBy.badge': 'Géré par le référentiel',
  'attributes.managedBy.hint': 'Réécrit à chaque déploiement.',
  'attributes.managedBy.warning': 'Cet attribut est géré par le référentiel.',
  'attributes.index.title': 'Attributs',
  'attributes.update.title': "Modifier l'attribut",
  'attributes.values.title': 'Valeurs',
}

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return {
    usePage: () => m.inertiaPage(translations),
    useForm: m.makeUseForm(),
    router: { delete: vi.fn() },
    Head: m.HeadStub,
  }
})
vi.mock('~/client', () => ({ urlFor: () => '/fr/admin/attributes' }))
vi.mock('@adonisjs/inertia/vue', async () => {
  const { LinkStub } = await import('./support/inertia_mocks')
  return { Link: LinkStub }
})

const { default: Index } = await import('~/pages/admin/attributes/index.vue')
const { default: Edit } = await import('~/pages/admin/attributes/edit.vue')

const BADGE = '[data-testid="managed-by-badge"]'
const WARNING = '[data-testid="managed-by-warning"]'

function listed(extra: Partial<AttributeAdminType>): AttributeAdminType {
  return {
    id: 1,
    slug: 'material',
    name: 'Matière',
    type: 'enum',
    unit: null,
    isFilterable: true,
    isMultiple: false,
    filterMode: 'any',
    isVariantAxis: false,
    managedBy: 'admin',
    valuesCount: 2,
    productsCount: 0,
    ...extra,
  }
}

function value(extra: Partial<AttributeValueEditType>): AttributeValueEditType {
  return {
    id: 21,
    slug: 'cotton',
    sourceLocale: 'fr',
    label: 'Coton',
    synonyms: [],
    position: 0,
    managedBy: 'admin',
    productsCount: 0,
    ...extra,
  }
}

function edited(extra: Partial<AttributeEditType>): AttributeEditType {
  return {
    id: 1,
    slug: 'material',
    type: 'enum',
    unit: null,
    isFilterable: true,
    isMultiple: false,
    filterMode: 'any',
    isVariantAxis: false,
    managedBy: 'admin',
    sourceLocale: 'fr',
    translations: {} as AttributeEditType['translations'],
    values: [],
    ...extra,
  }
}

// Le formulaire principal n'est pas l'objet de ces cas : il est remplacé par un témoin.
const mountEdit = (attribute: AttributeEditType) =>
  mount(Edit, { props: { attribute }, global: { stubs: { AttributeForm: true } } })

describe('admin/attributes/index.vue — lignes du référentiel', () => {
  it('ne marque que les attributs gérés par le référentiel', () => {
    const wrapper = mount(Index, {
      props: {
        attributes: [
          listed({ id: 1, name: 'Matière', managedBy: 'spec' }),
          listed({ id: 2, slug: 'custom', name: 'Maison', managedBy: 'admin' }),
        ],
      },
    })

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0].find(BADGE).text()).toBe('Géré par le référentiel')
    expect(rows[1].find(BADGE).exists()).toBe(false)
  })
})

describe('admin/attributes/edit.vue — attribut du référentiel', () => {
  it("affiche le badge et l'encart d'avertissement pour un attribut du référentiel", () => {
    const wrapper = mountEdit(edited({ managedBy: 'spec' }))

    expect(wrapper.find(`header ${BADGE}`).exists()).toBe(true)
    expect(wrapper.find(WARNING).text()).toBe('Cet attribut est géré par le référentiel.')
  })

  it("n'affiche ni badge ni encart pour un attribut géré par l'admin", () => {
    const wrapper = mountEdit(edited({ values: [value({})] }))

    expect(wrapper.find(BADGE).exists()).toBe(false)
    expect(wrapper.find(WARNING).exists()).toBe(false)
  })

  it('marque chaque valeur du référentiel, pas les valeurs ajoutées par un admin', () => {
    const wrapper = mountEdit(
      edited({
        values: [
          value({ id: 21, slug: 'cotton', managedBy: 'spec' }),
          value({ id: 22, slug: 'custom-fibre', managedBy: 'admin' }),
        ],
      })
    )

    // Trois formulaires : les deux valeurs existantes, puis celui d'ajout.
    const forms = wrapper.findAll('form')
    expect(forms).toHaveLength(3)
    expect(forms[0].find(BADGE).exists()).toBe(true)
    expect(forms[1].find(BADGE).exists()).toBe(false)
    expect(forms[2].find(BADGE).exists()).toBe(false)
    // L'attribut lui-même reste géré par l'admin : pas d'encart.
    expect(wrapper.find(WARNING).exists()).toBe(false)
  })
})
