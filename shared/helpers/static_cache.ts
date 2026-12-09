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
 * En-tête `Cache-Control` d'un fichier statique, d'après son chemin absolu
 * (`filePath`) relativement au dossier public (`publicPath`). Un fichier hors
 * du dossier public reçoit le cache court, par prudence.
 */
export function staticFileCacheControl(publicPath: string, filePath: string): string {
  const root = toPosixPath(publicPath).replace(/\/+$/, '')
  const file = toPosixPath(filePath)
  if (!file.startsWith(`${root}/`)) return PUBLIC_FILE_CACHE_CONTROL

  const isVersionedAsset = file.slice(root.length).startsWith(VERSIONED_ASSETS_DIRECTORY)
  return isVersionedAsset ? IMMUTABLE_ASSET_CACHE_CONTROL : PUBLIC_FILE_CACHE_CONTROL
}

/** Chemin aux séparateurs `/`, pour comparer les chemins Windows comme les autres. */
function toPosixPath(path: string): string {
  return path.replaceAll('\\', '/')
}
