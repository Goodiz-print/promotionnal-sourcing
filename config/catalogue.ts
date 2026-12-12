import app from '@adonisjs/core/services/app'
import env from '#start/env'
import { newProductWindowMonths } from '#shared/helpers/catalogue_filters'
import type { ReferentialOptions } from '#shared/types/catalogue_spec'

/**
 * Référentiel du catalogue (attributs, valeurs, liens de catégorie), chargé à
 * chaque déploiement par `ReferenceSeeder`. Voir `docs/catalogue-filters.md`.
 */
const referential: ReferentialOptions = {
  /**
   * `reviewed` : référentiel d'aujourd'hui + lignes « Validé » des classeurs.
   * `all` : toutes les lignes sauf « Supprimer ». Par défaut `all` en
   * développement, `reviewed` ailleurs (production, staging, tests).
   */
  scope: env.get('CATALOGUE_REFERENTIAL_SCOPE') ?? (app.inDev ? 'all' : 'reviewed'),
  /**
   * `authoritative` : le référentiel fait foi (lignes marquées `spec`, écrasées
   * à chaque passage, retirées si elles disparaissent). `bootstrap` : ne crée
   * que ce qui manque et n'écrase rien, l'admin a la main.
   */
  mode: env.get('CATALOGUE_REFERENTIAL_MODE') ?? 'authoritative',
}

const catalogueConfig = {
  referential,
  /**
   * Fenêtre du filtre « Nouveautés », en mois : un produit est une nouveauté
   * tant que sa date de sortie a moins de N mois (`new_product_window.ts`).
   */
  newProductWindowMonths: newProductWindowMonths(env.get('CATALOGUE_NEW_PRODUCT_MONTHS')),
}

export default catalogueConfig
