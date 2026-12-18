#!/usr/bin/env bash
#
# Donne l'environnement qu'un tag de version a le droit de viser. C'est la seule
# règle qui associe un tag à un environnement : release.yml, staging.yml et
# tag_staging.sh s'appuient tous sur elle.
#
#   vX.Y.Z        → production
#   vX.Y.Z-rc.N   → staging
#   autre chose   → refusé (code 1)
#
# Un tag de pré-version ne peut donc jamais être pris pour une release : il ne
# correspond pas au motif de production, et inversement.
#
# Usage :
#   release_tag.sh <tag>                   affiche `production` ou `staging`
#   release_tag.sh <tag> <environnement>   code 0 si le tag vise cet environnement, 1 sinon

set -euo pipefail

if [ $# -lt 1 ] || [ $# -gt 2 ]; then
  echo "Usage : release_tag.sh <tag> [production|staging]" >&2
  exit 2
fi

tag="$1"
expected="${2:-}"

if [[ "$tag" =~ ^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]]; then
  environment=production
elif [[ "$tag" =~ ^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)-rc\.[1-9][0-9]*$ ]]; then
  environment=staging
else
  echo "Tag invalide : « $tag » (attendu vX.Y.Z pour la production, vX.Y.Z-rc.N pour le staging)." >&2
  exit 1
fi

if [ -z "$expected" ]; then
  echo "$environment"
  exit 0
fi

if [ "$environment" != "$expected" ]; then
  echo "Le tag « $tag » vise $environment, pas $expected." >&2
  exit 1
fi
