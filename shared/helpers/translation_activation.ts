/**
 * La traduction automatique est-elle active ? Valeur explicite de
 * `AI_TRANSLATION_ENABLED` si elle est posée ; sinon **active partout sauf en
 * test** (`NODE_ENV=test`, donc en CI) : une suite de tests ne doit ni appeler un
 * modèle payant ni dépendre d'une clé d'API. Sans clé du fournisseur, le job de
 * traduction ne fait rien et le journalise.
 */
export function resolveTranslationEnabled(explicit: boolean | undefined, nodeEnv: string): boolean {
  return explicit ?? nodeEnv !== 'test'
}
