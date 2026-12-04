import { computed, onMounted, ref, type Ref } from 'vue'
import { router, useForm, usePage } from '@inertiajs/vue3'
import { urlFor } from '~/client'
import { useI18n } from '~/i18n'
import { CATALOGUE_PAGE, CATALOGUE_PARTIAL_PROPS } from '~/composables/use_catalogue_visit'
import { useDismissable } from '~/composables/use_dismissable'
import {
  imageThumbnail,
  loadImageThumbnail,
  renderImageThumbnail,
  setImageThumbnail,
} from '~/composables/use_image_thumbnail'
import {
  catalogueUrlWithoutImage,
  firstImageFile,
  imageSearchTokenFromUrl,
} from '#shared/helpers/image_search_client'
import type { ImageSearchAccess, ImageSearchStateType } from '#shared/types/image_search'

/**
 * Envoi d'une photo : miniature locale rangée dans l'onglet (pour la pastille
 * « photo »), puis envoi en multipart. Le serveur ouvre une session de recherche
 * et redirige vers le catalogue, dont l'URL porte le jeton (`image=<uuid>`) ;
 * `onStarted` est alors appelé. La photo n'est jamais conservée.
 */
function useImageUpload(onStarted: () => void) {
  const page = usePage()
  const { locale } = useI18n()
  const form = useForm<{ image: File | null }>({ image: null })
  // Couvre la fabrication de la miniature puis l'envoi (`form.processing` ne couvre que l'envoi).
  const sending = ref(false)

  const currentToken = () => imageSearchTokenFromUrl(page.url ?? '')

  async function send(file: File) {
    if (sending.value) return
    sending.value = true
    form.clearErrors()
    // Envoi refusé : la miniature de la recherche précédente (s'il y en a une) reprend sa place.
    const previous = { thumbnail: imageThumbnail.value, token: currentToken() }
    const restore = () => setImageThumbnail(previous.thumbnail)
    setImageThumbnail(await renderImageThumbnail(file))

    form.image = file
    form.post(urlFor('products.image_search', { locale: locale.value }), {
      forceFormData: true,
      // Repart d'un état neuf : la page d'arrivée est le catalogue de la photo.
      preserveState: false,
      // Refus signalé par un message flash (retour sur la page) : le jeton n'a pas changé.
      onSuccess: () => (currentToken() === previous.token ? restore() : onStarted()),
      onError: restore,
      onFinish: () => {
        sending.value = false
        form.image = null
      },
    })
  }

  return { form, sending, send }
}

/**
 * Recherche par image depuis la barre de recherche : panneau (refermé par Échap
 * ou un clic hors de `root`, le formulaire de la barre) et envoi de la photo.
 */
export function useImageSearch(root: Ref<HTMLElement | null>) {
  const page = usePage()
  const { t } = useI18n()
  const { open, toggle, close } = useDismissable(root)
  const { form, sending, send } = useImageUpload(close)

  const access = computed<ImageSearchAccess>(
    () => (page.props.imageSearchAccess as ImageSearchAccess | undefined) ?? 'off'
  )
  const error = computed(() => form.errors.image ?? '')

  /**
   * Fichiers choisis ou déposés : le panneau s'ouvre (il porte l'état d'analyse
   * et l'erreur éventuelle) et la première image part. Visiteur anonyme : le
   * panneau invite à se connecter, rien n'est envoyé.
   */
  function receive(files: File[]) {
    if (access.value === 'off' || files.length === 0) return
    open.value = true
    if (access.value !== 'enabled') return

    const file = firstImageFile(files)
    if (!file) return form.setError('image', t('products.imageSearch.invalid'))
    void send(file)
  }

  return { access, open, toggle, close, sending, error, receive }
}

/**
 * Pastille « photo » du catalogue : affichée quand une session de recherche par
 * image est attachée à l'URL (`imageSearch.active`). La retirer visite l'URL
 * courante sans le jeton, en gardant terme et filtres, puis oublie la miniature.
 */
export function useImageSearchChip() {
  const page = usePage()

  const active = computed(() => {
    if (page.component !== CATALOGUE_PAGE) return false
    return Boolean((page.props.imageSearch as ImageSearchStateType | undefined)?.active)
  })

  onMounted(loadImageThumbnail)

  function remove() {
    router.get(
      catalogueUrlWithoutImage(page.url ?? ''),
      {},
      {
        preserveState: true,
        preserveScroll: true,
        only: CATALOGUE_PARTIAL_PROPS,
        onSuccess: () => setImageThumbnail(null),
      }
    )
  }

  return { active, thumbnail: imageThumbnail, remove }
}
