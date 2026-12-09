/**
 * Politique de cache des fichiers servis depuis `public/` (issue #331).
 *
 * Les fichiers de `/assets/` sont produits par Vite avec un nom qui change à
 * chaque build (`app-CuxKWy6f.js`) : leur contenu ne peut pas changer sous la
 * même URL, ils se gardent donc un an sans revalidation. Les autres fichiers
 * de `public/` (`/img/*`, logo, favicons, `robots.txt`…) gardent leur nom
 * d'un déploiement à l'autre : cache d'un jour, puis revalidation par ETag.
 */
export const IMMUTABLE_ASSET_CACHE_CONTROL = 'public, max-age=31536000, immutable'
export const PUBLIC_FILE_CACHE_CONTROL = 'public, max-age=86400'

const VERSIONED_ASSETS_DIRECTORY = '/assets/'

/**
 * Bundle SSR (`ssr.js`, nom fixe) que `@adonisjs/vite` écrit obligatoirement
 * dans `<buildDirectory>/server`, donc sous `public/assets/server/`. Ce n'est
 * ni un fichier versionné ni un fichier destiné au navigateur.
 */
const SERVER_BUNDLE_SEGMENTS = ['assets', 'server']

/**
 * En-tête `Cache-Control` d'un fichier statique, d'après son chemin absolu
 * (`filePath`) relativement au dossier public (`publicPath`). Un fichier hors
 * du dossier public, ou du bundle SSR, reçoit le cache court, par prudence.
 */
export function staticFileCacheControl(publicPath: string, filePath: string): string {
  const root = toPosixPath(publicPath).replace(/\/+$/, '')
  const file = toPosixPath(filePath)
  if (!file.startsWith(`${root}/`)) return PUBLIC_FILE_CACHE_CONTROL

  const relative = file.slice(root.length)
  const isVersionedAsset =
    relative.startsWith(VERSIONED_ASSETS_DIRECTORY) && !isServerBundlePath(relative)
  return isVersionedAsset ? IMMUTABLE_ASSET_CACHE_CONTROL : PUBLIC_FILE_CACHE_CONTROL
}

/**
 * Vrai si le chemin d'URL vise le bundle SSR (`/assets/server` et en dessous),
 * qui ne doit jamais être servi. Le chemin est décodé et normalisé comme le
 * fait `send` avant de lire le disque (`%73erver`, `//`, `./`, `x/..`), pour
 * qu'une URL déguisée ne contourne pas le blocage.
 */
export function isServerBundlePath(urlPath: string): boolean {
  const segments = normalizedUrlSegments(urlPath)
  return SERVER_BUNDLE_SEGMENTS.every((segment, index) => segments[index] === segment)
}

/** Segments d'un chemin d'URL décodé, sans query string, `.`, `..` résolus. */
function normalizedUrlSegments(urlPath: string): string[] {
  const [pathname] = urlPath.split('?')
  return safeDecodeURIComponent(toPosixPath(pathname))
    .split('/')
    .filter((segment) => segment !== '' && segment !== '.')
    .reduce<string[]>(
      (segments, segment) => (segment === '..' ? segments.slice(0, -1) : [...segments, segment]),
      []
    )
}

/** `decodeURIComponent` qui rend la valeur brute sur un encodage invalide (`%E0`). */
function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/** Chemin aux séparateurs `/`, pour comparer les chemins Windows comme les autres. */
function toPosixPath(path: string): string {
  return path.replaceAll('\\', '/')
}
