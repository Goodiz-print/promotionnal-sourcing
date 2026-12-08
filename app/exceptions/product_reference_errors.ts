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
