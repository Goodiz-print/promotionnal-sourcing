import SendMailJob from '#jobs/send_mail_job'
import type { SendMailPayload } from '#shared/types/mail'

/** Mise en file d'un mail observée par `spyMailDispatches`. */
export interface ObservedMailDispatch {
  payload: SendMailPayload
  /** Priorité passée à `.priority()`, `undefined` si la priorité par défaut est gardée. */
  priority: number | undefined
}

/**
 * Observe les `SendMailJob.dispatch` (#333) : le driver `sync` des tests ignore
 * la priorité, on la lit donc à l'appel. Le job est toujours réellement dispatché
 * (les mails partent dans `mail.fake()`). Restauration par `cleanup` de Japa.
 */
export function spyMailDispatches(cleanup: (fn: () => void) => void): ObservedMailDispatch[] {
  const observed: ObservedMailDispatch[] = []
  const original = SendMailJob.dispatch

  SendMailJob.dispatch = ((payload: SendMailPayload) => {
    const entry: ObservedMailDispatch = { payload, priority: undefined }
    observed.push(entry)
    const dispatcher = original.call(SendMailJob, payload)
    const setPriority = dispatcher.priority.bind(dispatcher)
    dispatcher.priority = (value: number) => {
      entry.priority = value
      return setPriority(value)
    }
    return dispatcher
  }) as typeof SendMailJob.dispatch

  cleanup(() => {
    SendMailJob.dispatch = original
  })
  return observed
}
