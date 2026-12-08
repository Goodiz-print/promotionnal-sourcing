import { errors } from '@vinejs/vine'

/**
 * Référence fournisseur déjà portée par un autre produit du fournisseur,
 * détectée par l'index unique (saisie concurrente passée entre la validation
 * et l'écriture). Erreur de validation (422) rattachée au champ, rendue comme
 * les autres erreurs de formulaire Inertia — même règle que le validateur.
 */
export function supplierReferenceTaken() {
  return new errors.E_VALIDATION_ERROR([
    {
      field: 'supplierReference',
      message: 'The supplier reference is already used',
      rule: 'database.unique',
    },
  ])
}

/**
 * Produit créé pour un fournisseur introuvable : aucun numéro de référence
 * interne ne peut lui être attribué.
 */
export class UnknownProductSupplierError extends Error {
  constructor(supplierId: number) {
    super(`Cannot assign an internal reference: supplier ${supplierId} not found`)
    this.name = 'UnknownProductSupplierError'
  }
}
