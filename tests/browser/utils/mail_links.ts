import type { BaseMail } from '@adonisjs/mail'
import type { BrowserApp } from '#tests/browser/utils/browser_setup'

type MailClass = abstract new (...args: never[]) => BaseMail

/** Valeurs des `href` d'un HTML de mail, entités `&amp;` décodées. */
export function extractLinks(html: string): string[] {
  return [...html.matchAll(/href="([^"]+)"/g)].map(([, href]) => href.replaceAll('&amp;', '&'))
}

/**
 * Chemin + query string d'une URL absolue : le navigateur de test la visite
 * relativement à son `baseURL` (l'hôte de `APP_URL` peut différer du serveur
 * de test).
 */
export function relativePath(url: string): string {
  const parsed = new URL(url, 'http://localhost')
  return `${parsed.pathname}${parsed.search}`
}

/**
 * Lien du dernier mail `Mail` envoyé dont le chemin contient `fragment`
 * (`/email/verify/`, `/password/reset/`…), prêt pour `visit()`.
 */
export function lastMailLink(app: BrowserApp, Mail: MailClass, fragment: string): string {
  const sent = app.mails.sent((candidate) => candidate instanceof Mail)
  const last = sent.at(-1)
  if (!last) throw new Error(`Aucun mail ${Mail.name} envoyé`)
  const html = last.message.toJSON().message.html ?? ''
  const link = extractLinks(String(html)).find((href) => href.includes(fragment))
  if (!link) throw new Error(`Aucun lien « ${fragment} » dans le mail ${Mail.name}`)
  return relativePath(link)
}
