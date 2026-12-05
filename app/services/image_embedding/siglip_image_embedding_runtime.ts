import sharp from 'sharp'
import searchConfig from '#config/search'
import LocalImageEmbeddingRuntime from '#services/image_embedding/local_image_embedding_runtime'
import {
  LOCAL_IMAGE_TEXT_MAX_TOKENS,
  LOCAL_IMAGE_TEXT_PRECISION,
  LOCAL_IMAGE_VISION_PRECISION,
} from '#shared/types/image_search'

/** Modèles chargés : la bibliothèque, le découpage du texte et les deux tours. */
type SiglipModels = Awaited<ReturnType<SiglipImageEmbeddingRuntime['loadModels']>>

/**
 * SigLIP 2 (Google, Apache 2.0, multilingue) exécuté dans le processus par
 * `@huggingface/transformers` (ONNX, CPU) : aucune photo ne quitte
 * l'infrastructure (ADR 0007, addendum). Les poids sont téléchargés une fois
 * depuis Hugging Face dans `IMAGE_EMBEDDING_CACHE_DIR`, à une **révision épinglée**
 * (`LOCAL_IMAGE_EMBED_REVISION`), puis relus du disque.
 *
 * Chargement **à la première demande**, partagé entre appels concurrents ; un
 * échec n'est pas mémorisé (réseau indisponible au démarrage : l'appel suivant
 * réessaie). Mesuré : ~1,4 Go de mémoire, ~155 ms par image et ~20 ms par texte
 * sur 4 cœurs (`docs/search.md`).
 */
export default class SiglipImageEmbeddingRuntime extends LocalImageEmbeddingRuntime {
  private models: Promise<SiglipModels> | null = null

  async pixelCount(image: Buffer): Promise<number> {
    const { width = 0, height = 0 } = await sharp(image).metadata()
    return width * height
  }

  async embedImage(image: Buffer): Promise<number[]> {
    const { transformers, processor, vision } = await this.load()
    const picture = await transformers.RawImage.fromBlob(new Blob([new Uint8Array(image)]))
    const { pooler_output: output } = await vision(await processor(picture))
    return Array.from(output.data as Float32Array)
  }

  async embedText(text: string): Promise<number[]> {
    const { tokenizer, textModel } = await this.load()
    // SigLIP est entraîné sur des textes complétés à longueur fixe.
    const inputs = tokenizer([text], {
      padding: 'max_length',
      max_length: LOCAL_IMAGE_TEXT_MAX_TOKENS,
      truncation: true,
    })
    const { pooler_output: output } = await textModel(inputs)
    return Array.from(output.data as Float32Array)
  }

  private load(): Promise<SiglipModels> {
    this.models ??= this.loadModels().catch((error: unknown) => {
      this.models = null
      throw error
    })
    return this.models
  }

  private async loadModels() {
    // Import dynamique, exception à la règle « imports en haut du fichier » :
    // la bibliothèque charge le moteur ONNX natif dès son import. Elle ne doit
    // l'être que dans un processus qui calcule réellement des vecteurs d'image,
    // pas à chaque démarrage de l'application, similarité éteinte comprise.
    const transformers = await import('@huggingface/transformers')
    const { model, revision, cacheDir } = searchConfig.imageEmbedder
    transformers.env.cacheDir = cacheDir

    const [tokenizer, textModel, processor, vision] = await Promise.all([
      transformers.AutoTokenizer.from_pretrained(model, { revision }),
      transformers.SiglipTextModel.from_pretrained(model, {
        revision,
        dtype: LOCAL_IMAGE_TEXT_PRECISION,
      }),
      transformers.AutoProcessor.from_pretrained(model, { revision }),
      transformers.SiglipVisionModel.from_pretrained(model, {
        revision,
        dtype: LOCAL_IMAGE_VISION_PRECISION,
      }),
    ])
    return { transformers, tokenizer, textModel, processor, vision }
  }
}
