import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, h, reactive, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import {
  IMAGE_SEARCH_THUMBNAIL_KEY,
  IMAGE_SEARCH_THUMBNAIL_SIZE,
  type ImageSearchAccess,
} from '#shared/types/image_search'

const translations: Record<string, string> = {
  'products.imageSearch.invalid': 'Ce fichier n’est pas une image exploitable.',
}

const TOKEN = '0b0f6f3a-6f0e-4a55-9d5c-3a6f0e2b1c4d'
const OTHER_TOKEN = '7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
const OLD_THUMBNAIL = 'data:image/jpeg;base64,OLD'
const NEW_THUMBNAIL = 'data:image/jpeg;base64,NEW'

const post = vi.fn()
const page = reactive({
  component: 'dashboard/show',
  url: '/fr/dashboard',
  props: {
    locale: 'fr',
    supportedLocales: ['fr', 'en'],
    translations,
    imageSearchAccess: 'enabled' as ImageSearchAccess | undefined,
  },
})

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return { usePage: () => page, router: { get: vi.fn() }, useForm: m.makeUseForm({ post }) }
})
vi.mock('~/client', () => ({
  urlFor: (name: string, params: { locale: string }) => `/${params.locale}/${name}`,
}))

const { useImageSearch } = await import('~/composables/use_image_search')
const { useFileDrop } = await import('~/composables/use_file_drop')
const {
  forgetImageThumbnail,
  imageThumbnails,
  loadImageThumbnails,
  rememberImageThumbnail,
  renderImageThumbnail,
} = await import('~/composables/use_image_thumbnail')

/** Table des miniatures rangée dans l'onglet (`null` : rien n'y a été écrit). */
const stored = (): Record<string, string> | null =>
  JSON.parse(window.sessionStorage.getItem(IMAGE_SEARCH_THUMBNAIL_KEY) ?? 'null')

const PHOTO = new File(['x'], 'photo.png', { type: 'image/png' })
const PDF = new File(['x'], 'devis.pdf', { type: 'application/pdf' })

/** Composant hôte : expose ce que rend le composable. */
function mountHost() {
  let exposed!: ReturnType<typeof useImageSearch>
  const Host = defineComponent({
    setup() {
      const root = ref<HTMLElement | null>(null)
      exposed = useImageSearch(root)
      return () => h('div', { ref: root })
    },
  })
  mount(Host, { attachTo: document.body })
  return exposed
}

/** Navigateur capable de fabriquer une miniature : `createImageBitmap` + canvas 2D. */
function stubCanvas(dataUrl = NEW_THUMBNAIL) {
  const bitmap = { width: 400, height: 200, close: vi.fn() }
  const context = { fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() }
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => bitmap)
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(dataUrl)
  return { bitmap, context }
}

const lastVisit = () => post.mock.calls.at(-1)![1]

beforeEach(() => {
  post.mockClear()
  page.component = 'dashboard/show'
  page.url = '/fr/dashboard'
  page.props.imageSearchAccess = 'enabled'
  window.sessionStorage.clear()
  loadImageThumbnails()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('useImageSearch', () => {
  it('lit l’accès dans les props partagées ; absent, la fonction est éteinte', () => {
    expect(mountHost().access.value).toBe('enabled')

    page.props.imageSearchAccess = 'login'
    expect(mountHost().access.value).toBe('login')

    page.props.imageSearchAccess = undefined
    expect(mountHost().access.value).toBe('off')
  })

  it('envoie la première image reçue, en multipart, panneau ouvert', async () => {
    const search = mountHost()

    search.receive([PDF, PHOTO])
    await flushPromises()

    expect(search.open.value).toBe(true)
    expect(search.sending.value).toBe(true)
    const [url, options] = post.mock.calls[0]
    expect(url).toBe('/fr/products.image_search')
    expect(options).toMatchObject({ forceFormData: true, preserveState: false })
    // Le formulaire est réactif : le fichier y est enveloppé, on le reconnaît à son nom.
    expect((post.mock.contexts[0] as { image: File }).image.name).toBe('photo.png')
  })

  it('un envoi en cours n’est pas doublé', async () => {
    const search = mountHost()

    search.receive([PHOTO])
    search.receive([PHOTO])
    await flushPromises()

    expect(post).toHaveBeenCalledTimes(1)
  })

  it('aucun fichier, ou fonction éteinte : rien ne se passe', async () => {
    const search = mountHost()
    search.receive([])
    expect(search.open.value).toBe(false)

    page.props.imageSearchAccess = 'off'
    search.receive([PHOTO])
    await flushPromises()

    expect(search.open.value).toBe(false)
    expect(post).not.toHaveBeenCalled()
  })

  it('visiteur anonyme : le panneau s’ouvre, rien n’est envoyé', async () => {
    page.props.imageSearchAccess = 'login'
    const search = mountHost()

    search.receive([PHOTO])
    await flushPromises()

    expect(search.open.value).toBe(true)
    expect(post).not.toHaveBeenCalled()
  })

  it('fichier qui n’est pas une image : erreur locale, sans envoi', async () => {
    const search = mountHost()

    search.receive([PDF])
    await flushPromises()

    expect(search.error.value).toBe('Ce fichier n’est pas une image exploitable.')
    expect(post).not.toHaveBeenCalled()

    // L'envoi suivant efface l'erreur.
    search.receive([PHOTO])
    await flushPromises()
    expect(search.error.value).toBe('')
  })

  it('fin de visite : l’envoi est terminé, le fichier relâché', async () => {
    const search = mountHost()
    search.receive([PHOTO])
    await flushPromises()

    lastVisit().onFinish()

    expect(search.sending.value).toBe(false)
    expect((post.mock.contexts[0] as { image: File | null }).image).toBeNull()
  })

  it('sans canvas (happy-dom, vieux navigateur) : recherche lancée sans miniature', async () => {
    const search = mountHost()

    search.receive([PHOTO])
    await flushPromises()
    page.component = 'products/index'
    page.url = `/fr/products?image=${TOKEN}`
    lastVisit().onSuccess()

    expect(post).toHaveBeenCalledTimes(1)
    expect(imageThumbnails.value).toEqual({})
    expect(stored()).toBeNull()
    expect(search.open.value).toBe(false)
  })

  it('rien n’est rangé avant l’envoi : la miniature attend le jeton', async () => {
    stubCanvas()
    const search = mountHost()

    search.receive([PHOTO])
    await flushPromises()

    expect(post).toHaveBeenCalledTimes(1)
    expect(imageThumbnails.value).toEqual({})
    expect(stored()).toBeNull()
  })

  it('recherche lancée (nouveau jeton dans l’URL) : miniature rangée sous ce jeton, panneau refermé', async () => {
    stubCanvas()
    page.component = 'products/index'
    page.url = `/fr/products?image=${OTHER_TOKEN}`
    rememberImageThumbnail(OTHER_TOKEN, OLD_THUMBNAIL)
    const search = mountHost()
    search.receive([PHOTO])
    await flushPromises()

    page.url = `/fr/products?image=${TOKEN}`
    lastVisit().onSuccess()

    // La miniature de la recherche précédente reste, pour « Précédent ».
    const expected = { [OTHER_TOKEN]: OLD_THUMBNAIL, [TOKEN]: NEW_THUMBNAIL }
    expect(imageThumbnails.value).toEqual(expected)
    expect(stored()).toEqual(expected)
    expect(search.open.value).toBe(false)
  })

  it('première recherche (aucun jeton avant l’envoi) : miniature rangée', async () => {
    stubCanvas()
    const search = mountHost()
    search.receive([PHOTO])
    await flushPromises()

    page.component = 'products/index'
    page.url = `/fr/products?image=${TOKEN}`
    lastVisit().onSuccess()

    expect(stored()).toEqual({ [TOKEN]: NEW_THUMBNAIL })
    expect(search.open.value).toBe(false)
  })

  it('au-delà de 5 recherches, la miniature la plus ancienne est évincée', async () => {
    stubCanvas()
    const olderTokens = ['t1', 't2', 't3', 't4', 't5']
    olderTokens.forEach((token) => rememberImageThumbnail(token, OLD_THUMBNAIL))
    const search = mountHost()
    search.receive([PHOTO])
    await flushPromises()

    page.component = 'products/index'
    page.url = `/fr/products?image=${TOKEN}`
    lastVisit().onSuccess()

    expect(Object.keys(stored()!)).toEqual(['t2', 't3', 't4', 't5', TOKEN])
    expect(Object.keys(imageThumbnails.value)).toEqual(['t2', 't3', 't4', 't5', TOKEN])
  })

  describe('envoi en échec : la table des miniatures est inchangée', () => {
    const BEFORE = { [OTHER_TOKEN]: OLD_THUMBNAIL }

    /** Une recherche par photo est affichée ; une autre photo part. */
    async function sendFromCatalogue() {
      stubCanvas()
      page.component = 'products/index'
      page.url = `/fr/products?image=${OTHER_TOKEN}`
      rememberImageThumbnail(OTHER_TOKEN, OLD_THUMBNAIL)
      const search = mountHost()
      search.receive([PHOTO])
      await flushPromises()
      return search
    }

    function expectUnchanged() {
      expect(imageThumbnails.value).toEqual(BEFORE)
      expect(stored()).toEqual(BEFORE)
    }

    it('refus par message flash (visite réussie, jeton inchangé)', async () => {
      const search = await sendFromCatalogue()

      lastVisit().onSuccess()
      lastVisit().onFinish()

      expectUnchanged()
      expect(search.open.value).toBe(true)
    })

    it('erreur de validation (`onError`)', async () => {
      const search = await sendFromCatalogue()

      // Inertia remplit `form.errors` lui-même : aucun rappel `onError` n'est nécessaire.
      lastVisit().onError?.()
      lastVisit().onFinish()

      expectUnchanged()
      expect(search.open.value).toBe(true)
      expect(search.sending.value).toBe(false)
    })

    it('erreur 500, 429, panne réseau ou visite annulée (`onFinish` seul)', async () => {
      const search = await sendFromCatalogue()

      lastVisit().onFinish()

      expectUnchanged()
      expect(search.open.value).toBe(true)
      expect(search.sending.value).toBe(false)
    })

    it('aucune recherche avant l’envoi : rien n’est écrit', async () => {
      stubCanvas()
      const search = mountHost()
      search.receive([PHOTO])
      await flushPromises()

      lastVisit().onFinish()

      expect(imageThumbnails.value).toEqual({})
      expect(stored()).toBeNull()
      expect(search.sending.value).toBe(false)
    })
  })
})

describe('miniature locale', () => {
  it('cadre le carré centré de la photo sur un canvas à la taille de la miniature', async () => {
    const { bitmap, context } = stubCanvas()

    expect(await renderImageThumbnail(PHOTO)).toBe(NEW_THUMBNAIL)

    const size = IMAGE_SEARCH_THUMBNAIL_SIZE
    expect(context.drawImage).toHaveBeenCalledWith(bitmap, 100, 0, 200, 200, 0, 0, size, size)
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, size, size)
    expect(bitmap.close).toHaveBeenCalled()
    expect(HTMLCanvasElement.prototype.toDataURL).toHaveBeenCalledWith('image/jpeg', 0.8)
  })

  it('`null` sans jamais lever : API absente, image illisible, canvas sans contexte', async () => {
    expect(await renderImageThumbnail(PHOTO)).toBeNull()

    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        throw new Error('undecodable')
      })
    )
    expect(await renderImageThumbnail(PHOTO)).toBeNull()

    stubCanvas()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    expect(await renderImageThumbnail(PHOTO)).toBeNull()

    // Canvas qui ne sait pas encoder : la valeur rendue n'est pas une image.
    stubCanvas('data:,')
    expect(await renderImageThumbnail(PHOTO)).toBeNull()
  })

  it('range, relit et oublie les miniatures par jeton', () => {
    rememberImageThumbnail(TOKEN, OLD_THUMBNAIL)
    rememberImageThumbnail(OTHER_TOKEN, NEW_THUMBNAIL)
    expect(stored()).toEqual({ [TOKEN]: OLD_THUMBNAIL, [OTHER_TOKEN]: NEW_THUMBNAIL })

    forgetImageThumbnail(TOKEN)
    expect(imageThumbnails.value).toEqual({ [OTHER_TOKEN]: NEW_THUMBNAIL })
    expect(stored()).toEqual({ [OTHER_TOKEN]: NEW_THUMBNAIL })

    // Écrit par un autre montage de la page : l'onglet fait foi.
    window.sessionStorage.setItem(
      IMAGE_SEARCH_THUMBNAIL_KEY,
      JSON.stringify({ [TOKEN]: OLD_THUMBNAIL })
    )
    loadImageThumbnails()
    expect(imageThumbnails.value).toEqual({ [TOKEN]: OLD_THUMBNAIL })
  })

  it('ranger une miniature garde celles de l’onglet, même non relues', () => {
    window.sessionStorage.setItem(
      IMAGE_SEARCH_THUMBNAIL_KEY,
      JSON.stringify({ [OTHER_TOKEN]: OLD_THUMBNAIL })
    )

    rememberImageThumbnail(TOKEN, NEW_THUMBNAIL)

    expect(stored()).toEqual({ [OTHER_TOKEN]: OLD_THUMBNAIL, [TOKEN]: NEW_THUMBNAIL })
  })

  it('ancien format rangé dans l’onglet (data URL nue) : ignoré puis remplacé', () => {
    window.sessionStorage.setItem(IMAGE_SEARCH_THUMBNAIL_KEY, OLD_THUMBNAIL)

    loadImageThumbnails()
    expect(imageThumbnails.value).toEqual({})

    rememberImageThumbnail(TOKEN, NEW_THUMBNAIL)
    expect(stored()).toEqual({ [TOKEN]: NEW_THUMBNAIL })
  })

  it('stockage indisponible : repli silencieux', () => {
    // Stockage bloqué (cookies refusés) : l'accès même à `sessionStorage` lève.
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError')
    })

    expect(() => rememberImageThumbnail(TOKEN, OLD_THUMBNAIL)).not.toThrow()
    expect(() => rememberImageThumbnail(OTHER_TOKEN, NEW_THUMBNAIL)).not.toThrow()
    // Les miniatures restent affichées, en mémoire, jusqu'au rechargement.
    expect(imageThumbnails.value).toEqual({ [TOKEN]: OLD_THUMBNAIL, [OTHER_TOKEN]: NEW_THUMBNAIL })

    expect(() => forgetImageThumbnail(TOKEN)).not.toThrow()
    expect(imageThumbnails.value).toEqual({ [OTHER_TOKEN]: NEW_THUMBNAIL })

    expect(() => loadImageThumbnails()).not.toThrow()
    expect(imageThumbnails.value).toEqual({})
  })
})

describe('useFileDrop', () => {
  function dragEvent(type: string, files: File[], types = ['Files']) {
    const event = new Event(type, { cancelable: true }) as DragEvent
    Object.defineProperty(event, 'dataTransfer', { value: { types, files } })
    return event
  }

  it('remet les fichiers déposés et suit le survol', () => {
    const onFiles = vi.fn()
    const { dragging, handlers } = useFileDrop(onFiles)

    const over = dragEvent('dragover', [])
    handlers.dragover(over)
    expect(over.defaultPrevented).toBe(true)
    expect(dragging.value).toBe(true)

    const drop = dragEvent('drop', [PHOTO])
    handlers.drop(drop)
    expect(drop.defaultPrevented).toBe(true)
    expect(dragging.value).toBe(false)
    expect(onFiles).toHaveBeenCalledWith([PHOTO])
  })

  it('le survol d’un enfant ne termine pas le survol de l’élément', () => {
    const { dragging, handlers } = useFileDrop(vi.fn())
    const element = document.createElement('div')
    const child = element.appendChild(document.createElement('span'))
    handlers.dragover(dragEvent('dragover', []))

    const toChild = dragEvent('dragleave', [])
    Object.defineProperty(toChild, 'currentTarget', { value: element })
    Object.defineProperty(toChild, 'relatedTarget', { value: child })
    handlers.dragleave(toChild)
    expect(dragging.value).toBe(true)

    const outside = dragEvent('dragleave', [])
    Object.defineProperty(outside, 'currentTarget', { value: element })
    Object.defineProperty(outside, 'relatedTarget', { value: null })
    handlers.dragleave(outside)
    expect(dragging.value).toBe(false)
  })

  it('ignore un glisser sans fichier et un dépôt refusé par `enabled`', () => {
    const onFiles = vi.fn()
    const text = useFileDrop(onFiles)
    const textDrop = dragEvent('drop', [], ['text/plain'])
    text.handlers.dragover(dragEvent('dragover', [], ['text/plain']))
    text.handlers.drop(textDrop)
    expect(text.dragging.value).toBe(false)
    expect(textDrop.defaultPrevented).toBe(false)

    const disabled = useFileDrop(onFiles, () => false)
    const refused = dragEvent('drop', [PHOTO])
    disabled.handlers.drop(refused)
    expect(refused.defaultPrevented).toBe(false)
    expect(onFiles).not.toHaveBeenCalled()
  })
})
