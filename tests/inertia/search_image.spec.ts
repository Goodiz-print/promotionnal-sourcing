import { describe, it, expect, beforeEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createSSRApp, h, reactive } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ImageSearchAccess } from '#shared/types/image_search'

const translations: Record<string, string> = {
  'common.search.label': 'Rechercher un produit',
  'common.search.placeholder': 'Produit, matière…',
  'common.search.clear': 'Effacer la recherche',
  'common.nav.login': 'Connexion',
  'products.imageSearch.button': 'Rechercher par image',
  'products.imageSearch.analysing': 'Analyse de la photo…',
  'products.imageSearch.hint': 'JPG, PNG ou WebP, 5 Mo max.',
  'products.imageSearch.privacy': 'La photo n’est pas conservée.',
  'products.imageSearch.invalid': 'Ce fichier n’est pas une image exploitable.',
  'products.imageSearch.drop': 'Glissez une photo ici',
  'products.imageSearch.choose': 'Choisir une photo',
  'products.imageSearch.capture': 'Prendre une photo',
  'products.imageSearch.loginPrompt': 'Connectez-vous pour rechercher à partir d’une photo.',
}

const post = vi.fn()
const get = vi.fn()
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
  return { usePage: () => page, router: { get }, useForm: m.makeUseForm({ post }) }
})
vi.mock('~/client', () => ({
  urlFor: (name: string, params: { locale: string }) => `/${params.locale}/${name}`,
}))
vi.mock('@adonisjs/inertia/vue', () => ({
  Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
}))

const { default: SearchBox } = await import('~/components/search/search_box.vue')
const { default: SearchImagePanel } = await import('~/components/search/search_image_panel.vue')

const PHOTO = new File(['x'], 'photo.png', { type: 'image/png' })
const PDF = new File(['x'], 'devis.pdf', { type: 'application/pdf' })

const BUTTON = '[data-testid="search-image-button"]'
const PANEL = '[data-testid="search-image-panel"]'
const DROPZONE = '[data-testid="search-image-dropzone"]'

function mountBox(props: Record<string, unknown> = {}) {
  return mount(SearchBox, { props, attachTo: document.body })
}

type Box = ReturnType<typeof mountBox>

/** Choix d'un fichier dans le champ caché du panneau. */
async function choose(wrapper: Box, file: File, selector = '[data-testid="search-image-input"]') {
  const input = wrapper.get(selector)
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
  await flushPromises()
}

/** Glisser ou déposer : `types` vaut `Files` quand des fichiers sont glissés. */
function dragEvent(type: string, files: File[], types = ['Files']) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'dataTransfer', { value: { types, files } })
  return event
}

async function dropOn(wrapper: Box, selector: string, event: Event) {
  wrapper.get(selector).element.dispatchEvent(event)
  await flushPromises()
  return event
}

/** Dépôt de fichiers sur la barre ou sur un élément du panneau. */
const dropFiles = (wrapper: Box, selector: string, files: File[]) =>
  dropOn(wrapper, selector, dragEvent('drop', files))

/** Options passées à `form.post` au dernier envoi (rappels `onSuccess`, `onError`, `onFinish`). */
const lastVisit = () => post.mock.calls.at(-1)![1]

describe('Recherche par image dans la barre', () => {
  beforeEach(() => {
    post.mockClear()
    get.mockClear()
    page.component = 'dashboard/show'
    page.url = '/fr/dashboard'
    page.props.imageSearchAccess = 'enabled'
    document.body.innerHTML = ''
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, json: async () => ({}) }))
    )
  })

  describe('bouton', () => {
    it('absent quand la fonction est indisponible (`off` ou prop absente)', () => {
      page.props.imageSearchAccess = 'off'
      expect(mountBox().find(BUTTON).exists()).toBe(false)

      page.props.imageSearchAccess = undefined
      expect(mountBox().find(BUTTON).exists()).toBe(false)
    })

    it('absent du champ de la page d’accueil (`hero`)', () => {
      expect(mountBox({ variant: 'hero' }).find(BUTTON).exists()).toBe(false)
    })

    it('présent dans la barre du haut et la recherche plein écran', () => {
      expect(mountBox().find(BUTTON).exists()).toBe(true)
      expect(mountBox({ variant: 'overlay' }).find(BUTTON).exists()).toBe(true)
    })

    it('nommé, fermé par défaut ; le bouton « effacer » se décale', async () => {
      const wrapper = mountBox()
      const button = wrapper.get(BUTTON)

      expect(button.attributes('aria-label')).toBe('Rechercher par image')
      expect(button.attributes('aria-expanded')).toBe('false')
      expect(wrapper.find(PANEL).exists()).toBe(false)

      await wrapper.get('input[role="combobox"]').setValue('mug')
      const clear = wrapper.get('button[aria-label="Effacer la recherche"]')
      expect(clear.classes()).toContain('right-10')
      expect(button.classes()).toContain('right-2')
    })

    it('sans bouton photo, le bouton « effacer » garde sa place', async () => {
      page.props.imageSearchAccess = 'off'
      const wrapper = mountBox()

      await wrapper.get('input[role="combobox"]').setValue('mug')

      expect(wrapper.get('button[aria-label="Effacer la recherche"]').classes()).toContain(
        'right-2'
      )
    })

    it('rendu côté serveur sans accès au navigateur, panneau fermé', async () => {
      const html = await renderToString(createSSRApp({ render: () => h(SearchBox) }))

      expect(html).toContain('data-testid="search-image-button"')
      expect(html).not.toContain('data-testid="search-image-panel"')
      expect(html).not.toContain('teleport')
    })
  })

  describe('panneau', () => {
    it('le clic ouvre le panneau : dépôt, choix, prise de photo, mentions', async () => {
      const wrapper = mountBox()
      await wrapper.get(BUTTON).trigger('click')

      const panel = wrapper.get(PANEL)
      expect(wrapper.get(BUTTON).attributes('aria-expanded')).toBe('true')
      expect(wrapper.get(BUTTON).attributes('aria-controls')).toBe(panel.attributes('id'))
      expect(panel.text()).toContain('Glissez une photo ici')
      expect(panel.text()).toContain('JPG, PNG ou WebP, 5 Mo max.')
      expect(panel.text()).toContain('La photo n’est pas conservée.')
      expect(panel.findAll('button').map((button) => button.text())).toEqual([
        'Choisir une photo',
        'Prendre une photo',
      ])
      // « Prendre une photo » n'a de sens que sur mobile.
      expect(panel.findAll('button')[1].classes()).toContain('md:hidden')

      const file = panel.get('[data-testid="search-image-input"]')
      expect(file.attributes('accept')).toBe('.jpg,.jpeg,.png,.webp')
      const camera = panel.get('[data-testid="search-image-capture"]')
      expect(camera.attributes('accept')).toBe('image/*')
      expect(camera.attributes('capture')).toBe('environment')
      wrapper.unmount()
    })

    it('un second clic, Échap ou un clic extérieur le referment', async () => {
      const wrapper = mountBox()
      const button = wrapper.get(BUTTON)

      await button.trigger('click')
      await button.trigger('click')
      expect(wrapper.find(PANEL).exists()).toBe(false)

      await button.trigger('click')
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      await flushPromises()
      expect(wrapper.find(PANEL).exists()).toBe(false)

      await button.trigger('click')
      document.body.click()
      await flushPromises()
      expect(wrapper.find(PANEL).exists()).toBe(false)
      wrapper.unmount()
    })

    it('un clic dans le panneau ne le referme pas', async () => {
      const wrapper = mountBox()
      await wrapper.get(BUTTON).trigger('click')

      wrapper.get<HTMLElement>(DROPZONE).element.click()
      await flushPromises()

      expect(wrapper.find(PANEL).exists()).toBe(true)
      wrapper.unmount()
    })

    it('Échap dans le champ referme le panneau sans fermer la recherche plein écran', async () => {
      const wrapper = mountBox({ variant: 'overlay' })
      await wrapper.get(BUTTON).trigger('click')

      await wrapper.get('input[role="combobox"]').trigger('keydown', { key: 'Escape' })

      expect(wrapper.find(PANEL).exists()).toBe(false)
      expect(wrapper.emitted('dismiss')).toBeUndefined()
      wrapper.unmount()
    })

    it('la frappe referme le panneau ; il remplace les suggestions', async () => {
      const wrapper = mountBox()
      await wrapper.get(BUTTON).trigger('click')
      expect(wrapper.get('input[role="combobox"]').attributes('aria-expanded')).toBe('false')

      await wrapper.get('input[role="combobox"]').setValue('mug')

      expect(wrapper.find(PANEL).exists()).toBe(false)
      wrapper.unmount()
    })

    it('plein écran : le panneau est dans le flux, sans cadre flottant', async () => {
      const wrapper = mountBox({ variant: 'overlay' })
      await wrapper.get(BUTTON).trigger('click')

      expect(wrapper.get(PANEL).classes()).not.toContain('absolute')
      wrapper.unmount()
    })
  })

  describe('envoi', () => {
    it('choisir une photo l’envoie en multipart et affiche l’analyse en cours', async () => {
      const wrapper = mountBox()
      await wrapper.get(BUTTON).trigger('click')

      await choose(wrapper, PHOTO)

      expect(post).toHaveBeenCalledTimes(1)
      expect(post.mock.calls[0][0]).toBe('/fr/products.image_search')
      expect(lastVisit()).toMatchObject({ forceFormData: true, preserveState: false })
      expect(wrapper.get(`${PANEL} [role="status"]`).text()).toBe('Analyse de la photo…')
      // Pendant l'analyse, plus de champ fichier : pas de second envoi.
      expect(wrapper.find('input[type="file"]').exists()).toBe(false)
      wrapper.unmount()
    })

    it('la photo prise à l’appareil part de la même façon', async () => {
      const wrapper = mountBox()
      await wrapper.get(BUTTON).trigger('click')

      await choose(wrapper, PHOTO, '[data-testid="search-image-capture"]')

      expect(post).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('déposer une photo sur la barre ouvre le panneau et lance l’envoi', async () => {
      const wrapper = mountBox()

      const event = await dropFiles(wrapper, 'form', [PHOTO])

      expect(event.defaultPrevented).toBe(true)
      expect(post).toHaveBeenCalledTimes(1)
      expect(wrapper.get(`${PANEL} [role="status"]`).text()).toBe('Analyse de la photo…')
      wrapper.unmount()
    })

    it('déposer une photo sur la zone du panneau lance un seul envoi', async () => {
      const wrapper = mountBox()
      await wrapper.get(BUTTON).trigger('click')

      await dropFiles(wrapper, DROPZONE, [PDF, PHOTO])

      expect(post).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('état visuel pendant le survol d’un fichier, retiré à la sortie', async () => {
      const wrapper = mountBox()
      await wrapper.get(BUTTON).trigger('click')
      const form = wrapper.get('form').element

      const over = dragEvent('dragover', [])
      form.dispatchEvent(over)
      await flushPromises()
      expect(over.defaultPrevented).toBe(true)
      expect(wrapper.get(DROPZONE).classes()).toContain('border-indigo-500')
      expect(wrapper.get('input[role="combobox"]').classes()).toContain('border-indigo-500')

      form.dispatchEvent(dragEvent('dragleave', []))
      await flushPromises()
      expect(wrapper.get(DROPZONE).classes()).not.toContain('border-indigo-500')
      wrapper.unmount()
    })

    it('un texte glissé sur la barre n’est pas intercepté', async () => {
      const wrapper = mountBox()

      const event = await dropOn(wrapper, 'form', dragEvent('drop', [], ['text/plain']))

      expect(event.defaultPrevented).toBe(false)
      expect(post).not.toHaveBeenCalled()
      expect(wrapper.find(PANEL).exists()).toBe(false)
      wrapper.unmount()
    })

    it('un fichier qui n’est pas une image est refusé sans envoi', async () => {
      const wrapper = mountBox()

      await dropFiles(wrapper, 'form', [PDF])

      expect(post).not.toHaveBeenCalled()
      expect(wrapper.get(`${PANEL} [role="alert"]`).text()).toBe(
        'Ce fichier n’est pas une image exploitable.'
      )
      wrapper.unmount()
    })

    it('fonction indisponible ou page d’accueil : un dépôt n’est pas intercepté', async () => {
      page.props.imageSearchAccess = 'off'
      const off = await dropFiles(mountBox(), 'form', [PHOTO])
      expect(off.defaultPrevented).toBe(false)

      page.props.imageSearchAccess = 'enabled'
      const hero = await dropFiles(mountBox({ variant: 'hero' }), 'form', [PHOTO])
      expect(hero.defaultPrevented).toBe(false)

      expect(post).not.toHaveBeenCalled()
    })

    it('erreur de validation : affichée dans le panneau, qui reste ouvert', async () => {
      const wrapper = mountBox()
      await wrapper.get(BUTTON).trigger('click')
      await choose(wrapper, PHOTO)

      // Le serveur refuse le fichier : Inertia remplit `form.errors` puis termine la visite.
      const form = post.mock.contexts.at(-1) as { errors: Record<string, string> }
      form.errors = { image: 'Le fichier dépasse 5 Mo.' }
      lastVisit().onError()
      lastVisit().onFinish()
      await flushPromises()

      expect(wrapper.get(`${PANEL} [role="alert"]`).text()).toBe('Le fichier dépasse 5 Mo.')
      // Le champ fichier est de retour : une autre photo peut être choisie.
      expect(wrapper.find('[data-testid="search-image-input"]').exists()).toBe(true)

      await choose(wrapper, PHOTO)
      expect(post).toHaveBeenCalledTimes(2)
      wrapper.unmount()
    })

    it('recherche lancée (le jeton arrive dans l’URL) : le panneau se referme', async () => {
      const wrapper = mountBox()
      await wrapper.get(BUTTON).trigger('click')
      await choose(wrapper, PHOTO)

      page.component = 'products/index'
      page.url = '/fr/products?image=0b0f6f3a-6f0e-4a55-9d5c-3a6f0e2b1c4d'
      lastVisit().onSuccess()
      lastVisit().onFinish()
      await flushPromises()

      expect(wrapper.find(PANEL).exists()).toBe(false)
      wrapper.unmount()
    })

    it('refus signalé par un message flash (retour sur la page) : le panneau reste ouvert', async () => {
      const wrapper = mountBox()
      await wrapper.get(BUTTON).trigger('click')
      await choose(wrapper, PHOTO)

      lastVisit().onSuccess()
      lastVisit().onFinish()
      await flushPromises()

      expect(wrapper.find('[data-testid="search-image-input"]').exists()).toBe(true)
      wrapper.unmount()
    })
  })

  describe('visiteur anonyme (`login`)', () => {
    beforeEach(() => (page.props.imageSearchAccess = 'login'))

    it('le panneau invite à se connecter, sans aucun champ fichier', async () => {
      const wrapper = mountBox()
      await wrapper.get(BUTTON).trigger('click')

      const panel = wrapper.get(PANEL)
      expect(panel.text()).toContain('Connectez-vous pour rechercher à partir d’une photo.')
      const link = panel.get('a')
      expect(link.text()).toBe('Connexion')
      expect(link.attributes('href')).toBe('/fr/session.create')
      expect(panel.find('input[type="file"]').exists()).toBe(false)
      expect(panel.find('[data-testid="search-image-dropzone"]').exists()).toBe(false)
      wrapper.unmount()
    })

    it('un dépôt ouvre l’invitation, rien n’est envoyé', async () => {
      const wrapper = mountBox()

      const event = await dropFiles(wrapper, 'form', [PHOTO])

      expect(event.defaultPrevented).toBe(true)
      expect(wrapper.get(PANEL).text()).toContain('Connectez-vous')
      expect(post).not.toHaveBeenCalled()
      wrapper.unmount()
    })
  })
})

describe('SearchImagePanel', () => {
  it('émet les fichiers choisis puis vide le champ (même photo rechoisie après un refus)', async () => {
    const wrapper = mount(SearchImagePanel, { props: { panelId: 'panel', access: 'enabled' } })
    const input = wrapper.get<HTMLInputElement>('[data-testid="search-image-input"]')
    Object.defineProperty(input.element, 'files', { value: [PHOTO], configurable: true })
    const reset = vi.spyOn(input.element, 'value', 'set')

    await input.trigger('change')

    expect(wrapper.emitted('files')).toEqual([[[PHOTO]]])
    expect(reset).toHaveBeenCalledWith('')
  })

  it('affiche l’erreur avec `role="alert"` et l’état de dépôt', () => {
    const wrapper = mount(SearchImagePanel, {
      props: { panelId: 'panel', access: 'enabled', error: 'Image refusée', dragging: true },
    })

    expect(wrapper.get('[role="alert"]').text()).toBe('Image refusée')
    expect(wrapper.get(DROPZONE).classes()).toContain('bg-brand-subtle')
  })
})
