/**
 * Utilitaires purs du marquage structuré d'un produit.
 */
import type { ProductMarkingPositionTechniqueInput } from '#shared/types/marking'

/**
 * Technique « par défaut » d'une position à l'écriture. Si l'entrée renseigne
 * `isDefault` sur au moins une technique, elle fait foi (aucune à `true` :
 * `null`). Si elle ne le renseigne nulle part (« absent = inchangé »), la
 * technique par défaut déjà en base (`previousId`) est conservée.
 */
export function defaultTechniqueId(
  techniques: ProductMarkingPositionTechniqueInput[],
  previousId: number | null
): number | null {
  const explicit = techniques.filter((technique) => technique.isDefault !== undefined)
  if (explicit.length === 0) return previousId
  return explicit.find((technique) => technique.isDefault)?.markingTechniqueId ?? null
}

/** Vrai si plus d'une technique de la position est marquée « par défaut ». */
export function hasSeveralDefaultTechniques(
  techniques: ProductMarkingPositionTechniqueInput[]
): boolean {
  return techniques.filter((technique) => technique.isDefault).length > 1
}
