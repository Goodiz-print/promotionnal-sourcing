import { test } from '@japa/runner'
import searchConfig from '#config/search'
import { DEFAULT_HUGGINGFACE_MODEL } from '#shared/types/search'
import {
  isScoreDistributionMisconfigured,
  resolveImageEmbeddingEnabled,
  resolveImageEmbeddingProvider,
  resolveScoreDistribution,
  resolveEmbeddingsEnabled,
  type EmbeddingsActivationInput,
} from '#shared/helpers/embeddings_activation'

const BASE: EmbeddingsActivationInput = {
  provider: 'mistral',
  requested: undefined,
  configured: true,
  nodeEnv: 'production',
}

test.group('Vectorisation — activation', () => {
  test('active par défaut dès que le provider est configuré', ({ assert }) => {
    assert.isTrue(resolveEmbeddingsEnabled(BASE))
    assert.isTrue(resolveEmbeddingsEnabled({ ...BASE, nodeEnv: 'development' }))
  })

  test('sans identifiants, elle reste coupée sans erreur (dev local, CI)', ({ assert }) => {
    assert.isFalse(resolveEmbeddingsEnabled({ ...BASE, configured: false }))
    assert.isFalse(resolveEmbeddingsEnabled({ ...BASE, configured: false, nodeEnv: 'development' }))
  })

  test('en test, coupée par défaut même avec une clé : la suite n’appelle jamais un réseau', ({
    assert,
  }) => {
    assert.isFalse(resolveEmbeddingsEnabled({ ...BASE, nodeEnv: 'test' }))
  })

  test('AI_EMBEDDINGS_ENABLED=false la coupe explicitement, même avec une clé', ({ assert }) => {
    assert.isFalse(resolveEmbeddingsEnabled({ ...BASE, requested: false }))
  })

  test('AI_EMBEDDINGS_ENABLED=true l’active, y compris en test', ({ assert }) => {
    assert.isTrue(resolveEmbeddingsEnabled({ ...BASE, requested: true, nodeEnv: 'test' }))
  })

  test('AI_EMBEDDINGS_ENABLED=true sans identifiants est une erreur de configuration', ({
    assert,
  }) => {
    assert.throws(
      () => resolveEmbeddingsEnabled({ ...BASE, requested: true, configured: false }),
      /MISTRAL_API_KEY manquant/
    )
    assert.throws(
      () =>
        resolveEmbeddingsEnabled({
          ...BASE,
          provider: 'openai-compatible',
          requested: true,
          configured: false,
        }),
      /AI_API_KEY ou AI_BASE_URL manquant/
    )
  })

  test('la suite de tests tourne avec la vectorisation coupée', ({ assert }) => {
    assert.isFalse(searchConfig.embedder.enabled)
  })
})

test.group('Recherche — distribution des scores sémantiques', () => {
  test('le modèle huggingface par défaut a sa distribution mesurée', ({ assert }) => {
    assert.deepEqual(
      resolveScoreDistribution({
        provider: 'huggingface',
        model: DEFAULT_HUGGINGFACE_MODEL,
        mean: undefined,
        sigma: undefined,
      }),
      { mean: 0.88, sigma: 0.06 }
    )
  })

  test('un autre provider n’est pas recalé tant qu’il n’est pas mesuré', ({ assert }) => {
    assert.isNull(
      resolveScoreDistribution({
        provider: 'mistral',
        model: 'mistral-embed',
        mean: undefined,
        sigma: undefined,
      })
    )
  })

  test('un autre modèle huggingface n’hérite pas de la mesure du modèle par défaut', ({
    assert,
  }) => {
    const other = { provider: 'huggingface', model: 'BAAI/bge-m3' }
    assert.isNull(resolveScoreDistribution({ ...other, mean: undefined, sigma: undefined }))
    assert.deepEqual(resolveScoreDistribution({ ...other, mean: 0.6, sigma: 0.12 }), {
      mean: 0.6,
      sigma: 0.12,
    })
  })

  test('les deux variables définies l’emportent, quel que soit le provider', ({ assert }) => {
    assert.deepEqual(
      resolveScoreDistribution({
        provider: 'mistral',
        model: 'mistral-embed',
        mean: 0.75,
        sigma: 0.1,
      }),
      {
        mean: 0.75,
        sigma: 0.1,
      }
    )
    assert.deepEqual(
      resolveScoreDistribution({
        provider: 'huggingface',
        model: DEFAULT_HUGGINGFACE_MODEL,
        mean: 0.8,
        sigma: 0.05,
      }),
      { mean: 0.8, sigma: 0.05 }
    )
  })

  test('une mesure incomplète ou un sigma nul sont ignorés', ({ assert }) => {
    assert.isNull(
      resolveScoreDistribution({
        provider: 'mistral',
        model: 'mistral-embed',
        mean: 0.75,
        sigma: undefined,
      })
    )
    assert.isNull(
      resolveScoreDistribution({
        provider: 'mistral',
        model: 'mistral-embed',
        mean: 0.75,
        sigma: 0,
      })
    )
  })

  test('variables de distribution : absentes ou complètes, rien à signaler', ({ assert }) => {
    assert.isFalse(isScoreDistributionMisconfigured({ mean: undefined, sigma: undefined }))
    assert.isFalse(isScoreDistributionMisconfigured({ mean: 0.75, sigma: 0.1 }))
  })

  test('variables de distribution : une seule des deux ou un sigma nul sont signalés', ({
    assert,
  }) => {
    assert.isTrue(isScoreDistributionMisconfigured({ mean: 0.75, sigma: undefined }))
    assert.isTrue(isScoreDistributionMisconfigured({ mean: undefined, sigma: 0.1 }))
    assert.isTrue(isScoreDistributionMisconfigured({ mean: 0.75, sigma: 0 }))
    assert.isTrue(isScoreDistributionMisconfigured({ mean: 0.75, sigma: -0.1 }))
  })
})

test.group('Recherche — activation des embeddings d’image', () => {
  const MISTRAL = { provider: 'mistral' as const, model: 'm', apiKey: 'k' }

  test('éteints tant qu’ils ne sont pas demandés', ({ assert }) => {
    assert.isFalse(resolveImageEmbeddingEnabled({ ...MISTRAL, requested: undefined }))
    assert.isFalse(resolveImageEmbeddingEnabled({ ...MISTRAL, requested: false }))
    assert.isFalse(
      resolveImageEmbeddingEnabled({
        provider: 'local',
        requested: undefined,
        model: 'm',
        apiKey: undefined,
      })
    )
  })

  test('mistral, demandés avec modèle et clé : actifs', ({ assert }) => {
    assert.isTrue(resolveImageEmbeddingEnabled({ ...MISTRAL, requested: true }))
  })

  test('mistral, demandés sans modèle ou sans clé : échec au démarrage', ({ assert }) => {
    assert.throws(
      () => resolveImageEmbeddingEnabled({ ...MISTRAL, requested: true, model: undefined }),
      /MISTRAL_IMAGE_EMBED_MODEL manquant/
    )
    assert.throws(
      () =>
        resolveImageEmbeddingEnabled({ ...MISTRAL, requested: true, model: '', apiKey: undefined }),
      /MISTRAL_IMAGE_EMBED_MODEL et MISTRAL_API_KEY manquant/
    )
  })

  test('local, demandés : actifs sans clé ni modèle à fournir', ({ assert }) => {
    assert.isTrue(
      resolveImageEmbeddingEnabled({
        provider: 'local',
        requested: true,
        model: undefined,
        apiKey: undefined,
      })
    )
  })

  test('fournisseur : local par défaut, mistral sur demande, inconnu refusé', ({ assert }) => {
    assert.equal(resolveImageEmbeddingProvider(undefined), 'local')
    assert.equal(resolveImageEmbeddingProvider(''), 'local')
    assert.equal(resolveImageEmbeddingProvider('mistral'), 'mistral')
    assert.throws(() => resolveImageEmbeddingProvider('openai'), /IMAGE_EMBEDDING_PROVIDER=openai/)
  })
})
