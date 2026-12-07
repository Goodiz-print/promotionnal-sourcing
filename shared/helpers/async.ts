/** Levée par `withTimeout` quand le délai est dépassé. */
export class TimeoutError extends Error {
  constructor(delayMs: number) {
    super(`timed out after ${delayMs} ms`)
    this.name = 'TimeoutError'
  }
}

/**
 * Résultat de `work`, ou rejet par `TimeoutError` si `delayMs` s'écoule avant.
 * `onTimeout` permet d'interrompre le travail en cours (`AbortController`) : la
 * promesse d'origine n'est pas annulée d'elle-même.
 */
export async function withTimeout<T>(
  work: Promise<T>,
  delayMs: number,
  onTimeout?: () => void
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      onTimeout?.()
      reject(new TimeoutError(delayMs))
    }, delayMs)
  })
  try {
    return await Promise.race([work, timeout])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Applique `work` à chaque élément **l'un après l'autre** (jamais en parallèle :
 * appels à une API limitée en débit, écritures ordonnées) et rend les résultats
 * dans l'ordre. Un rejet interrompt la suite.
 */
export function sequentially<T, R>(
  items: readonly T[],
  work: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  return items.reduce<Promise<R[]>>(
    async (previous, item, index) => [...(await previous), await work(item, index)],
    Promise.resolve([])
  )
}
