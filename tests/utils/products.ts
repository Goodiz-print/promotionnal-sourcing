/** Compteur partagé par toutes les specs d'un même processus de test. */
let sequence = 0

/**
 * Référence fournisseur unique pour un produit créé par le formulaire ou par
 * `SupplierProductService.create` : deux créations dans le même test (même
 * fournisseur) ne doivent pas entrer en collision.
 */
export function nextSupplierReference(): string {
  sequence += 1
  return `TEST-${sequence}`
}
