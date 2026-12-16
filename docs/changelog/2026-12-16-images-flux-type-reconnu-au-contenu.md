# Images des flux fournisseurs : type reconnu au contenu

> Date : 2026-12-16

Midocean sert une partie de ses photos de zones de marquage en `application/octet-stream`.
Elles étaient écartées à l'import (`supplier marking image is not an image, skipped`) et la
zone restait sans photo.

Le type d'une image téléchargée (galerie produit et photos de zones) vient toujours de
l'en-tête `Content-Type` quand c'est un type accepté. Sinon, il est reconnu aux premiers
octets du fichier : JPEG, PNG, GIF, WebP. Une réponse qui n'est rien de tout cela (HTML,
PDF, SVG…) reste écartée avec le même warning.

- Helpers : `feedImageType` et `sniffFeedImageMimeType` (`shared/helpers/supplier_feed.ts`),
  qui remplacent `feedImageExtension`.
- Les photos écartées par les imports précédents sont récupérées au prochain import (elles
  n'ont pas de copie dans Cellar, donc sont retéléchargées).

Tests : unitaires du helper (type annoncé, octet-stream reconnu, contenu non reconnu),
photo de zone et image de galerie servies en `application/octet-stream`.
