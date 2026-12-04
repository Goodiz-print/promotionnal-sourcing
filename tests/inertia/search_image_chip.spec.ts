import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h, reactive } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { IMAGE_SEARCH_THUMBNAIL_KEY, type ImageSearchStateType } from '#shared/types/image_search'

const translations: Record<string, string> = {
  'products.imageSearch.chip': 'Photo',
  'products.imageSearch.removeChip': 'Retirer la photo de la recherche',
}

const TOKEN = '0b0f6f3a-6f0e-4a55-9d5c-3a6f0e2b1c4d'
const THUMBNAIL = 'data:image/jpeg;base64,AAAA'
const ACTIVE: ImageSearchStateType = { active: true, mode: 'similarity', expired: false }

const get = vi.fn()
const page = reactive({
  component: 'products/index',
  url: `/fr/products?search=mug&image=${TOKEN}&categoryId=3&page=2`,
  props: {
    locale: 'fr',
    supportedLocales: ['fr', 'en'],
    translations,
    imageSearch: ACTIVE as ImageSearchStateType | undefined,
  },
})

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return { usePage: () => page, router: { get }, useForm: m.makeUseForm() }
})
vi.mock('~/client', () => ({
  urlFor: (name: string, params: { locale: string }) => `/${params.locale}/${name}`,
}))

const { default: SearchImageChip } = await import('~/components/search/search_image_chip.vue')
const { useImageSearchChip } = await import('~/composables/use_image_search')
const { setImageThumbnail } = await import('~/composables/use_image_thumbnail')

describe('SearchImageChip', () => {
  it('avec miniature : la photo locale, décorative, et le libellé', () => {
    const wrapper = mount(SearchImageChip, { props: { thumbnail: THUMBNAIL } })

    expect(wrapper.attributes('data-testid')).toBe('search-image-chip')
    expect(wrapper.text()).toBe('Photo')
    const image = wrapper.get('img')
    expect(image.attributes('src')).toBe(THUMBNAIL)
    expect(image.attributes('alt')).toBe('')
    expect(wrapper.find('svg.lucide-image').exists()).toBe(false)
  })

  it('sans miniature : une icône générique à la place', () => {
    const wrapper = mount(SearchImageChip, { props: { thumbnail: null } })

    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('svg.lucide-image').exists()).toBe(true)
    expect(wrapper.text()).toBe('Photo')
  })

  it('le bouton de retrait est nommé et émet `remove`', async () => {
    const wrapper = mount(SearchImageChip)

    const button = wrapper.get('button')
    expect(button.attributes('aria-label')).toBe('Retirer la photo de la recherche')
    await button.trigger('click')

    expect(wrapper.emitted('remove')).toHaveLength(1)
  })
})

describe('useImageSearchChip', () => {
  /** Composant hôte : expose ce que rend le composable, une fois monté. */
  function mountHost() {
    let exposed!: ReturnType<typeof useImageSearchChip>
    const Host = defineComponent({
      setup() {
        exposed = useImageSearchChip()
        return () => h('div')
      },
    })
    mount(Host)
    return exposed
  }

  beforeEach(() => {
    get.mockClear()
    page.component = 'products/index'
    page.url = `/fr/products?search=mug&image=${TOKEN}&categoryId=3&page=2`
    page.props.imageSearch = ACTIVE
    setImageThumbnail(null)
  })

  it('active sur le catalogue quand une session est attachée à l’URL', () => {
    expect(mountHost().active.value).toBe(true)
  })

  it('inactive hors catalogue, sans la prop, ou jeton périmé', () => {
    page.component = 'dashboard/show'
    expect(mountHost().active.value).toBe(false)

    page.component = 'products/index'
    page.props.imageSearch = undefined
    expect(mountHost().active.value).toBe(false)

    page.props.imageSearch = { active: false, mode: null, expired: true }
    expect(mountHost().active.value).toBe(false)
  })

  it('relit la miniature de l’onglet au montage', () => {
    window.sessionStorage.setItem(IMAGE_SEARCH_THUMBNAIL_KEY, THUMBNAIL)

    expect(mountHost().thumbnail.value).toBe(THUMBNAIL)
  })

  it('sans miniature rangée : `null`', () => {
    expect(mountHost().thumbnail.value).toBeNull()
  })

  it('retirer : visite partielle vers l’URL sans `image`, page 1, terme et filtres gardés', () => {
    mountHost().remove()

    const [url, data, options] = get.mock.calls[0]
    expect(url).toBe('/fr/products?search=mug&categoryId=3')
    expect(data).toEqual({})
    expect(options).toMatchObject({ preserveState: true, preserveScroll: true })
    expect(options.only).toEqual(expect.arrayContaining(['products', 'imageSearch', 'filters']))
  })

  it('la miniature n’est oubliée qu’une fois la visite réussie', async () => {
    setImageThumbnail(THUMBNAIL)
    const chip = mountHost()

    chip.remove()
    expect(chip.thumbnail.value).toBe(THUMBNAIL)

    get.mock.calls[0][2].onSuccess()
    await flushPromises()
    expect(chip.thumbnail.value).toBeNull()
    expect(window.sessionStorage.getItem(IMAGE_SEARCH_THUMBNAIL_KEY)).toBeNull()
  })
})
