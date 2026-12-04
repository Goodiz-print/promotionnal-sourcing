import { ref } from 'vue'
import { isFileDrag } from '#shared/helpers/image_search_client'

/**
 * Dépôt de fichiers sur un élément : `handlers` se branche par `v-on`, `dragging`
 * est vrai pendant le survol (état visuel). Un glisser sans fichier (texte, lien)
 * et un dépôt refusé par `enabled` gardent le comportement du navigateur.
 */
export function useFileDrop(onFiles: (files: File[]) => void, enabled: () => boolean = () => true) {
  const dragging = ref(false)

  const accepts = (event: DragEvent) => enabled() && isFileDrag(event.dataTransfer?.types)

  function dragover(event: DragEvent) {
    if (!accepts(event)) return
    // Sans `preventDefault`, le navigateur refuse le dépôt et ouvre le fichier.
    event.preventDefault()
    dragging.value = true
  }

  /** Le survol d'un enfant émet aussi `dragleave` : on ne sort que hors de l'élément. */
  function dragleave(event: DragEvent) {
    const element = event.currentTarget as Node | null
    if (!element?.contains(event.relatedTarget as Node | null)) dragging.value = false
  }

  function drop(event: DragEvent) {
    if (!accepts(event)) return
    event.preventDefault()
    dragging.value = false
    onFiles(Array.from(event.dataTransfer?.files ?? []))
  }

  return { dragging, handlers: { dragover, dragleave, drop } }
}
