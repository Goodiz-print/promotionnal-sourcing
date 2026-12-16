import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import env from '#start/env'
import {
  buildStagingSeedSteps,
  formatStagingSeedStep,
  isStagingSeedAllowed,
  parseStagingSeedOptions,
} from '#shared/helpers/staging_seed'
import type { StagingSeedOptions, StagingSeedStep } from '#shared/types/staging_seed'

/**
 * Peuple le staging pour les tests utilisateurs, dans un seul process :
 * `node ace staging:seed --except=pfconcept --skip-demo`.
 *
 * Enchaîne la démo (`MainSeeder`), l'import des catalogues réels
 * (`supplier:import`), les comptes de test (`StagingAccountSeeder`), le recalcul
 * de la visibilité, puis la réindexation (docs/seed-staging.md). Une étape en
 * échec n'arrête pas les suivantes ; la commande sort alors en code 1.
 *
 * En production, refusée si l'`APP_URL` ne contient pas « staging » : les prix
 * importés sont les prix nets du compte. Relançable : tout est idempotent.
 */
export default class StagingSeed extends BaseCommand {
  static commandName = 'staging:seed'
  static description =
    'Peuple le staging : démo, catalogues fournisseurs, comptes de test, réindexation'

  static options: CommandOptions = {
    startApp: true,
  }

  @flags.string({ description: 'Catalogues : full, limit:<n> ou none', default: 'full' })
  declare catalogue: string

  @flags.string({
    description: 'Fournisseur : all, pfconcept, passot, inspirion, makito ou midocean',
    default: 'all',
  })
  declare supplier: string

  @flags.string({
    description: 'Avec --supplier=all : fournisseurs à ne pas importer, séparés par des virgules',
  })
  declare except?: string

  @flags.boolean({ description: 'Ne rejoue pas MainSeeder (rôles, catalogue fictif, démo)' })
  declare skipDemo: boolean

  @flags.boolean({ description: 'Affiche les étapes sans rien lancer' })
  declare dryRun: boolean

  async run() {
    const options = this.validatedOptions()
    if (!options) {
      this.exitCode = 1
      return
    }
    const steps = buildStagingSeedSteps(options)
    if (this.dryRun) {
      steps.forEach((step) => this.logger.info(`[dry-run] ${formatStagingSeedStep(step)}`))
      return
    }
    await this.runSteps(steps)
  }

  /** Options validées, ou `null` (erreurs déjà affichées). Journalise : méthode de la commande. */
  private validatedOptions(): StagingSeedOptions | null {
    if (!isStagingSeedAllowed(this.app.inProduction, env.get('APP_URL'))) {
      this.logger.error('Refusé : en production, l’APP_URL doit désigner le staging.')
      return null
    }
    const { options, errors } = parseStagingSeedOptions({
      catalogue: this.catalogue,
      supplier: this.supplier,
      except: this.except ?? '',
      skipDemo: this.skipDemo,
    })
    errors.forEach((error) => this.logger.error(error))
    return options
  }

  /**
   * Lance les étapes l'une après l'autre (séquentiel voulu : chacune dépend des
   * précédentes), sans s'arrêter à un échec, puis liste les étapes en échec.
   */
  private async runSteps(steps: StagingSeedStep[]) {
    const failed = await steps.reduce<Promise<string[]>>(async (previous, step, index) => {
      const failures = await previous
      const line = formatStagingSeedStep(step)
      this.logger.info(`Étape ${index + 1}/${steps.length} : ${line}`)
      return (await this.runStep(step)) ? failures : [...failures, line]
    }, Promise.resolve([]))
    if (failed.length === 0) {
      this.logger.success('Seed du staging terminé.')
      return
    }
    this.logger.error(`Étape(s) en échec : ${failed.join(' | ')}`)
    this.exitCode = 1
  }

  /** `true` si la sous-commande a réussi ; une exception compte comme un échec. */
  private async runStep(step: StagingSeedStep): Promise<boolean> {
    try {
      const command = await this.kernel.exec(step.command, step.args)
      return command.exitCode === 0
    } catch (error) {
      this.logger.error(`${step.command} : ${(error as Error).message}`)
      return false
    }
  }
}
