import aiConfig from '#config/ai'

/**
 * Active la traduction automatique pour un test, indépendamment de l'environnement :
 * `TranslateEntityJob` ne s'exécute que si `ai.translation.enabled` est vrai **et**
 * qu'une clé d'API existe pour le fournisseur actif. La CI fournit une clé factice
 * (`MISTRAL_API_KEY: test`), pas un `.env` local copié de `.env.example` : on pose
 * donc ici une clé factice, jamais utilisée puisque le test remplace
 * `TranslationProvider` par un faux (`container.swap`).
 *
 * Rend la fonction qui restaure la configuration d'origine (à renvoyer depuis
 * `group.each.setup`).
 */
export function enableFakeTranslation(): () => void {
  // Le fournisseur est figé ici : un test peut changer `aiConfig.provider` entre
  // l'appel et la restauration, la clé factice doit quand même être retirée.
  const provider = aiConfig.provider
  const saved = {
    enabled: aiConfig.translation.enabled,
    apiKey: aiConfig[provider].apiKey,
  }
  aiConfig.translation.enabled = true
  aiConfig[provider].apiKey = saved.apiKey || 'fake-test-key'

  return () => {
    aiConfig.translation.enabled = saved.enabled
    aiConfig[provider].apiKey = saved.apiKey
  }
}
