import factory from '@adonisjs/lucid/factories'
import SupplierProfile from '#models/supplier_profile'

/**
 * Profil fournisseur minimal (aucune réponse d'activation). `organizationId` est
 * à fournir par l'appelant ; `.merge({ defaultOriginScope })` pose la
 * provenance par défaut.
 */
export const SupplierProfileFactory = factory
  .define(SupplierProfile, () => ({
    defaultOriginScope: null,
  }))
  .build()
