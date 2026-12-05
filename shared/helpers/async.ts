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
