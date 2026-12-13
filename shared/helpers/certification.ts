import type {
  FeedCertificationChanges,
  ProductCertificationLink,
} from '#shared/types/certification'

/**
 * Aligne les labels d'un produit sur ceux de son flux (lot 4a) : ajoute en
 * `feed` ce que le flux annonce et qui n'est pas encore rattaché, retire les
 * lignes `feed` qu'il n'annonce plus. Une ligne `manual` n'est jamais retirée,
 * et un label déjà saisi à la main reste `manual` même si le flux l'annonce.
 */
export function feedCertificationChanges(
  current: ProductCertificationLink[],
  wanted: number[]
): FeedCertificationChanges {
  const attached = new Set(current.map((link) => link.certificationId))
  const wantedIds = new Set(wanted)
  return {
    attach: [...wantedIds].filter((id) => !attached.has(id)),
    detach: current
      .filter((link) => link.source === 'feed' && !wantedIds.has(link.certificationId))
      .map((link) => link.certificationId),
  }
}
