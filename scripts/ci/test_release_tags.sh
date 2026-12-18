#!/usr/bin/env bash
#
# Tests des scripts de tags de version : release_tag.sh (quel tag vise quel
# environnement) et tag_staging.sh (calcul et pose du tag de pré-version), dans
# des dépôts git jetables. Lancé par la CI (ci.yml) ; en local :
#   bash scripts/ci/test_release_tags.sh

set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
release_tag="$root/scripts/deploy/release_tag.sh"
tag_staging="$root/scripts/deploy/tag_staging.sh"
failures=0

check() {
  local label="$1" expected="$2" actual="$3"
  if [ "$expected" = "$actual" ]; then
    echo "ok   $label"
  else
    echo "FAIL $label : attendu « $expected », obtenu « $actual »"
    failures=$((failures + 1))
  fi
}

environment_of() {
  "$release_tag" "$1" 2> /dev/null || echo refusé
}

allowed_in() {
  if "$release_tag" "$1" "$2" 2> /dev/null; then echo oui; else echo non; fi
}

test_release_tag() {
  check 'vX.Y.Z → production' production "$(environment_of v1.4.0)"
  check 'v0.1.0 → production' production "$(environment_of v0.1.0)"
  check 'vX.Y.Z-rc.N → staging' staging "$(environment_of v1.4.0-rc.1)"
  check 'rc à deux chiffres → staging' staging "$(environment_of v1.4.0-rc.12)"
  check 'sans v → refusé' refusé "$(environment_of 1.4.0)"
  check 'rc.0 → refusé' refusé "$(environment_of v1.4.0-rc.0)"
  check 'beta → refusé' refusé "$(environment_of v1.4.0-beta.1)"
  check 'zéro en tête → refusé' refusé "$(environment_of v01.4.0)"
  check 'suffixe libre → refusé' refusé "$(environment_of v1.4.0-rc.1x)"
  check 'tag de staging refusé en production' non "$(allowed_in v1.4.0-rc.1 production)"
  check 'tag de production refusé en staging' non "$(allowed_in v1.4.0 staging)"
  check 'tag de production accepté en production' oui "$(allowed_in v1.4.0 production)"
  check 'tag de staging accepté en staging' oui "$(allowed_in v1.4.0-rc.3 staging)"
}

# Dépôt jetable avec un remote nu `origin`, un commit sur main.
new_repo() {
  local dir
  dir="$(mktemp -d)"
  git init --quiet --bare "$dir/origin.git"
  git init --quiet --initial-branch=main "$dir/work"
  (
    cd "$dir/work"
    git config user.email test@example.com
    git config user.name test
    git commit --quiet --allow-empty -m 'premier'
    git remote add origin "$dir/origin.git"
    git push --quiet origin main
  )
  echo "$dir/work"
}

planned_tag() {
  (cd "$1" && shift && "$tag_staging" --dry-run "$@" 2> /dev/null | sed -n 's/^Tag : //p') || echo erreur
}

add_tag() {
  (cd "$1" && git tag "$2" && git push --quiet origin "$2")
}

test_tag_staging() {
  local repo
  repo="$(new_repo)"
  check 'aucun tag → v0.1.0-rc.1' v0.1.0-rc.1 "$(planned_tag "$repo")"
  add_tag "$repo" v1.3.2
  check 'après v1.3.2 → v1.3.3-rc.1' v1.3.3-rc.1 "$(planned_tag "$repo")"
  add_tag "$repo" v1.3.3-rc.1
  check 'pré-version en cours → rc suivant' v1.3.3-rc.2 "$(planned_tag "$repo")"
  check 'version explicite → rc.1' v1.4.0-rc.1 "$(planned_tag "$repo" v1.4.0)"
  add_tag "$repo" v1.3.3
  check 'pré-version publiée → patch suivant' v1.3.4-rc.1 "$(planned_tag "$repo")"
  check 'version déjà en production refusée' erreur "$(planned_tag "$repo" v1.3.3 || echo erreur)"
  check 'version invalide refusée' erreur "$(planned_tag "$repo" v1.4 || echo erreur)"

  check 'version sous la production refusée' erreur "$(planned_tag "$repo" v1.2.0 || echo erreur)"
  (cd "$repo" && git commit --quiet --allow-empty -m 'hors main')
  check 'commit hors de main refusé' erreur "$(planned_tag "$repo" --commit HEAD || echo erreur)"
  (cd "$repo" && git reset --quiet --hard origin/main)
  (cd "$repo" && "$tag_staging" --yes > /dev/null 2>&1)
  check 'tag poussé sur origin' v1.3.4-rc.1 "$(cd "$repo" && git ls-remote --tags origin 'refs/tags/v1.3.4-rc.1' | sed 's#.*refs/tags/##')"
  rm -rf "$(dirname "$repo")"
}

# Pré-version abandonnée puis dépassée par une release : elle n'est plus reprise.
test_abandoned_prerelease() {
  local repo
  repo="$(new_repo)"
  add_tag "$repo" v1.3.3-rc.1
  add_tag "$repo" v1.4.0
  check 'pré-version dépassée ignorée' v1.4.1-rc.1 "$(planned_tag "$repo")"
  add_tag "$repo" v1.5.0-rc.2
  check 'pré-version au-dessus reprise' v1.5.0-rc.3 "$(planned_tag "$repo")"
  check 'ordre semver (1.10 > 1.9)' v1.10.0-rc.1 "$(planned_tag "$repo" v1.10.0)"
  rm -rf "$(dirname "$repo")"
}

# Push refusé (remote inaccessible) : le tag local est retiré, le numéro est repris.
test_failed_push() {
  local repo
  repo="$(new_repo)"
  (cd "$repo" && git config remote.origin.pushurl /nonexistent/origin.git)
  (cd "$repo" && "$tag_staging" --yes > /dev/null 2>&1) || true
  check 'tag local retiré après un push en échec' '' "$(cd "$repo" && git tag --list 'v0.1.0-rc.*')"
  check 'même numéro au lancement suivant' v0.1.0-rc.1 "$(planned_tag "$repo")"
  rm -rf "$(dirname "$repo")"
}

test_release_tag
test_tag_staging
test_abandoned_prerelease
test_failed_push

if [ "$failures" -gt 0 ]; then
  echo "$failures test(s) en échec"
  exit 1
fi
echo 'Tous les tests passent.'
