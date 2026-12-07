import { computed, onMounted, ref, type Ref } from 'vue'
import { router, useForm, usePage } from '@inertiajs/vue3'
import { urlFor } from '~/client'
import { useI18n } from '~/i18n'
import { CATALOGUE_PAGE, CATALOGUE_PARTIAL_PROPS } from '~/composables/use_catalogue_visit'
import { useDismissable } from '~/composables/use_dismissable'
import {
  forgetImageThumbnail,
  imageThumbnails,
  loadImageThumbnails,
  rememberImageThumbnail,
  renderImageThumbnail,
} from '~/composables/use_image_thumbnail'
import {
  catalogueUrlWithoutImage,
  firstImageFile,
  imageSearchTokenFromUrl,
} from '#shared/helpers/image_search_client'
import type { ImageSearchAccess, ImageSearchStateType } from '#shared/types/image_search'

/** Jeton de recherche par image porté par l'URL de la page courante (`null` s'il n'y en a pas). */
const tokenOf = (page: { url?: string }) => imageSearchTokenFromUrl(page.url ?? '')

/**
 * Envoi d'une photo en multipart. Le serveur ouvre une session de recherche et
 * redirige vers le catalogue, dont l'URL porte le jeton (`image=<uuid>`) : la
 * miniature locale est alors rangée sous ce jeton (pour la pastille « photo ») et
 * `onStarted` est appelé. Rien n'est écrit avant : un envoi qui échoue, de quelque
 * façon que ce soit, ne touche à aucune miniature. La photo n'est jamais conservée.
 */
function useImageUpload(onStarted: () => void) {
  const page = usePage()
  const { locale } = useI18n()
  const form = useForm<{ image: File | null }>({ image: null })
  // Couvre la fabrication de la miniature puis l'envoi (`form.processing` ne couvre que l'envoi).
  const sending = ref(false)

  /**
   * Visite réussie. Un refus signalé par un message flash ramène sur la page de
   * départ : le jeton n'a pas changé, il n'y a ni recherche ni miniature à ranger.
   */
  function onArrived(previousToken: string | null, thumbnail: string | null) {
    const token = tokenOf(page)
    if (token === previousToken) return
    if (token && thumbnail) rememberImageThumbnail(token, thumbnail)
    onStarted()
  }

  async function send(file: File) {
    if (sending.value) return
    sending.value = true
    form.clearErrors()
    const previousToken = tokenOf(page)
    const thumbnail = await renderImageThumbnail(file)

    form.image = file
    form.post(urlFor('products.image_search', { locale: locale.value }), {
      forceFormData: true,
      // Repart d'un état neuf : la page d'arrivée est le catalogue de la photo.
      preserveState: false,
      onSuccess: () => onArrived(previousToken, thumbnail),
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
 * image est attachée à l'URL (`imageSearch.active`). Sa miniature est celle du
 * jeton de l'URL courante (`null` si elle est inconnue : icône générique). La
 * retirer visite l'URL courante sans le jeton, en gardant terme et filtres, puis
 * oublie la miniature de ce jeton-là.
 */
export function useImageSearchChip() {
  const page = usePage()

  const active = computed(() => {
    if (page.component !== CATALOGUE_PAGE) return false
    return Boolean((page.props.imageSearch as ImageSearchStateType | undefined)?.active)
  })
  const token = computed(() => tokenOf(page))
  const thumbnail = computed(() => {
    if (!token.value) return null
    return imageThumbnails.value[token.value] ?? null
  })

  onMounted(loadImageThumbnails)

  function remove() {
    // Lu avant la visite : à l'arrivée, l'URL ne porte plus le jeton.
    const removed = token.value
    router.get(
      catalogueUrlWithoutImage(page.url ?? ''),
      {},
      {
        preserveState: true,
        preserveScroll: true,
        only: CATALOGUE_PARTIAL_PROPS,
        onSuccess: () => {
          if (removed) forgetImageThumbnail(removed)
        },
      }
    )
  }

  return { active, token, thumbnail, remove }
}
