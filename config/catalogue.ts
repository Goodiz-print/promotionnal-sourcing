import app from '@adonisjs/core/services/app'
import env from '#start/env'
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

const catalogueConfig = { referential }

export default catalogueConfig
