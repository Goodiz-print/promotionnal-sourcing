/**
 * Erreurs WebAuthn qui ne sont pas des échecs : l'utilisateur a fermé ou refusé
 * la fenêtre de l'authentificateur (`NotAllowedError`), ou la cérémonie a été
 * abandonnée au profit d'une autre — clic sur le bouton pendant que la saisie
 * automatique attendait, départ de la page (`AbortError`).
 */
export function isCancelledCeremony(error: unknown): boolean {
  return error instanceof Error && (error.name === 'NotAllowedError' || error.name === 'AbortError')
}
