import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h, reactive } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { IMAGE_SEARCH_THUMBNAIL_KEY, type ImageSearchStateType } from '#shared/types/image_search'

const translations: Record<string, string> = {
  'products.imageSearch.chip': 'Photo',
  'products.imageSearch.removeChip': 'Retirer la photo de la recherche',
}

const TOKEN = '0b0f6f3a-6f0e-4a55-9d5c-3a6f0e2b1c4d'
const OTHER_TOKEN = '7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
const THUMBNAIL = 'data:image/jpeg;base64,AAAA'
const OTHER_THUMBNAIL = 'data:image/jpeg;base64,BBBB'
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
const { loadImageThumbnails, rememberImageThumbnail } =
  await import('~/composables/use_image_thumbnail')

/** Table des miniatures rangée dans l'onglet. */
const stored = (): Record<string, string> =>
  JSON.parse(window.sessionStorage.getItem(IMAGE_SEARCH_THUMBNAIL_KEY) ?? '{}')

describe('SearchImageChip', () => {
  it('avec miniature : la photo locale, décorative, et le libellé', () => {
    const wrapper = mount(SearchImageChip, { props: { thumbnail: THUMBNAIL, token: TOKEN } })

    expect(wrapper.attributes('data-testid')).toBe('search-image-chip')
    expect(wrapper.text()).toBe('Photo')
    const image = wrapper.get('img')
    expect(image.attributes('src')).toBe(THUMBNAIL)
    expect(image.attributes('alt')).toBe('')
    // Jeton auquel la miniature appartient : vérifiable sans comparer les pixels.
    expect(image.attributes('data-token')).toBe(TOKEN)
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
    window.sessionStorage.clear()
    loadImageThumbnails()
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

  it('relit au montage la miniature rangée sous le jeton de l’URL', () => {
    window.sessionStorage.setItem(
      IMAGE_SEARCH_THUMBNAIL_KEY,
      JSON.stringify({ [OTHER_TOKEN]: OTHER_THUMBNAIL, [TOKEN]: THUMBNAIL })
    )

    const chip = mountHost()

    expect(chip.token.value).toBe(TOKEN)
    expect(chip.thumbnail.value).toBe(THUMBNAIL)
  })

  it('sans miniature rangée : `null`', () => {
    expect(mountHost().thumbnail.value).toBeNull()
  })

  it('jeton sans miniature connue : `null`, jamais la miniature d’une autre photo', () => {
    rememberImageThumbnail(OTHER_TOKEN, OTHER_THUMBNAIL)

    expect(mountHost().thumbnail.value).toBeNull()
  })

  it('ancien format (data URL nue) ou stockage illisible : `null`', () => {
    window.sessionStorage.setItem(IMAGE_SEARCH_THUMBNAIL_KEY, THUMBNAIL)
    expect(mountHost().thumbnail.value).toBeNull()

    window.sessionStorage.setItem(IMAGE_SEARCH_THUMBNAIL_KEY, '{"jeton":')
    expect(mountHost().thumbnail.value).toBeNull()
  })

  it('URL sans jeton : ni jeton ni miniature', () => {
    rememberImageThumbnail(TOKEN, THUMBNAIL)
    page.url = '/fr/products?search=mug'

    const chip = mountHost()

    expect(chip.token.value).toBeNull()
    expect(chip.thumbnail.value).toBeNull()
  })

  it('« Précédent » sur la photo A après une recherche B : la miniature de A', async () => {
    rememberImageThumbnail(TOKEN, THUMBNAIL)
    rememberImageThumbnail(OTHER_TOKEN, OTHER_THUMBNAIL)
    page.url = `/fr/products?image=${OTHER_TOKEN}`
    const chip = mountHost()
    expect(chip.thumbnail.value).toBe(OTHER_THUMBNAIL)

    // Retour dans l'historique : seule l'URL change, la miniature suit son jeton.
    page.url = `/fr/products?image=${TOKEN}`
    await flushPromises()

    expect(chip.token.value).toBe(TOKEN)
    expect(chip.thumbnail.value).toBe(THUMBNAIL)
  })

  it('retirer : visite partielle vers l’URL sans `image`, page 1, terme et filtres gardés', () => {
    mountHost().remove()

    const [url, data, options] = get.mock.calls[0]
    expect(url).toBe('/fr/products?search=mug&categoryId=3')
    expect(data).toEqual({})
    expect(options).toMatchObject({ preserveState: true, preserveScroll: true })
    expect(options.only).toEqual(expect.arrayContaining(['products', 'imageSearch', 'filters']))
  })

  it('la miniature n’est oubliée qu’une fois la visite réussie, et seulement celle de ce jeton', async () => {
    rememberImageThumbnail(OTHER_TOKEN, OTHER_THUMBNAIL)
    rememberImageThumbnail(TOKEN, THUMBNAIL)
    const chip = mountHost()

    chip.remove()
    expect(chip.thumbnail.value).toBe(THUMBNAIL)
    expect(stored()).toEqual({ [OTHER_TOKEN]: OTHER_THUMBNAIL, [TOKEN]: THUMBNAIL })

    // À l'arrivée, l'URL ne porte plus le jeton : c'est celui d'avant la visite qui est oublié.
    page.url = '/fr/products?search=mug&categoryId=3'
    get.mock.calls[0][2].onSuccess()
    await flushPromises()

    expect(chip.thumbnail.value).toBeNull()
    expect(stored()).toEqual({ [OTHER_TOKEN]: OTHER_THUMBNAIL })

    // De retour sur l'autre recherche, sa miniature est intacte.
    page.url = `/fr/products?image=${OTHER_TOKEN}`
    expect(chip.thumbnail.value).toBe(OTHER_THUMBNAIL)
  })

  it('retirer une pastille sans jeton dans l’URL n’oublie rien', () => {
    rememberImageThumbnail(TOKEN, THUMBNAIL)
    page.url = '/fr/products?search=mug'
    const chip = mountHost()

    chip.remove()
    get.mock.calls[0][2].onSuccess()

    expect(stored()).toEqual({ [TOKEN]: THUMBNAIL })
  })
})
