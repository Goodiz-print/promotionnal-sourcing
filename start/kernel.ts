/*
|--------------------------------------------------------------------------
| HTTP kernel file
|--------------------------------------------------------------------------
|
| The HTTP kernel file is used to register the middleware with the server
| or the router.
|
*/

import router from '@adonisjs/core/services/router'
import server from '@adonisjs/core/services/server'

server.errorHandler(() => import('#exceptions/handler'))

server.use([
  // En tête (#345) : la durée mesurée couvre toute la chaîne, fichiers statiques
  // compris. Il ne lit que `ctx` (pas le conteneur) et n'écrit qu'un log et, en
  // option, l'en-tête `Server-Timing` : aucun effet sur les middlewares suivants.
  () => import('#middleware/request_timing_middleware'),
  () => import('#middleware/container_bindings_middleware'),
  // Avant le middleware static : le bundle SSR vit sous public/assets/server/.
  () => import('#middleware/server_bundle_guard_middleware'),
  // Avant `static` : les assets servis par lui sont compressés aussi (ADR 0008).
  () => import('#middleware/compression_middleware'),
  () => import('@adonisjs/static/static_middleware'),
  () => import('@adonisjs/cors/cors_middleware'),
  () => import('@adonisjs/vite/vite_middleware'),
  () => import('#middleware/inertia_middleware'),
])

router.use([
  () => import('@adonisjs/core/bodyparser_middleware'),
  () => import('@adonisjs/session/session_middleware'),
  // Juste après la session : les requêtes de fond ne consomment pas les messages flash.
  () => import('#middleware/keep_flash_middleware'),
  () => import('@adonisjs/shield/shield_middleware'),
  () => import('@adonisjs/auth/initialize_auth_middleware'),
  () => import('#middleware/silent_auth_middleware'),
  () => import('#middleware/initialize_bouncer_middleware'),
  () => import('#middleware/detect_user_locale_middleware'),
])

export const middleware = router.named({
  guest: () => import('#middleware/guest_middleware'),
  auth: () => import('#middleware/auth_middleware'),
  emailVerified: () => import('#middleware/email_verified_middleware'),
  onboarded: () => import('#middleware/onboarded_middleware'),
  platformAdmin: () => import('#middleware/platform_admin_middleware'),
})
