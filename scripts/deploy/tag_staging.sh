#!/usr/bin/env bash
#
# Déploie un commit de main en staging : pose et pousse le tag de pré-version
# suivant (`vX.Y.Z-rc.N`), que le workflow Staging (staging.yml) déploie.
# Ne déploie jamais en production : il ne crée que des tags `-rc`, que
# release.yml ignore et refuse (release_tag.sh).
#
# Version visée, si elle n'est pas donnée : la pré-version en cours (une version
# au-dessus de la production, qui a déjà des tags -rc mais pas encore de tag
# final), sinon la dernière version de production + 1 au patch, sinon v0.1.0.
# Une version donnée doit être au-dessus de la dernière version en production.
#
# Usage :
#   tag_staging.sh [vX.Y.Z] [--commit <ref>] [--dry-run] [--yes]
#
#   vX.Y.Z      version à préparer (ex. v1.5.0 pour une version mineure)
#   --commit    commit de main à déployer (défaut : dernier commit de origin/main)
#   --dry-run   affiche le tag sans le créer ni le pousser
#   --yes       ne demande pas de confirmation
#
# Mise en production une fois le staging validé, sur le même commit :
#   git tag vX.Y.Z <commit> && git push origin vX.Y.Z

set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
remote="${REMOTE:-origin}"
version=''
commit="$remote/main"
dry_run=false
assume_yes=false

usage() {
  sed -n '/^# Usage/,/^# Mise en production/p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//' >&2
  exit 2
}

fail() {
  echo "Erreur : $1" >&2
  exit 1
}

parse_args() {
  while [ $# -gt 0 ]; do
    case "$1" in
      --commit) commit="${2:?--commit attend un commit}"; shift 2 ;;
      --dry-run) dry_run=true; shift ;;
      --yes) assume_yes=true; shift ;;
      -h | --help) usage ;;
      v*) version="$1"; shift ;;
      *) usage ;;
    esac
  done
}

# Dernier tag de production (vX.Y.Z), vide s'il n'y en a pas. Pas de `| head` :
# avec pipefail, la fermeture du tube par head (SIGPIPE) ferait échouer le script.
latest_production_tag() {
  local tags tag
  tags="$(git tag --list 'v*' --sort=-v:refname)"
  for tag in $tags; do
    if "$script_dir/release_tag.sh" "$tag" production 2> /dev/null; then
      echo "$tag"
      return
    fi
  done
}

# Code 0 si la version $1 est strictement supérieure à $2 (ordre semver, `sort -V`).
version_above() {
  [ "$1" != "$2" ] && [ "$(printf '%s\n%s\n' "$1" "$2" | sort -V | tail -n 1)" = "$1" ]
}

# Plus haute version au-dessus de la production ($1, éventuellement vide) qui a
# des tags -rc mais pas encore de tag final ; vide s'il n'y en a pas. Une
# pré-version abandonnée, dépassée depuis par une release, est ignorée.
pending_version() {
  local latest="$1" candidates candidate
  candidates="$(git tag --list 'v*-rc.*' | sed 's/-rc\.[0-9]*$//' | sort -u -V -r)"
  for candidate in $candidates; do
    if git rev-parse --verify --quiet "refs/tags/$candidate" > /dev/null; then continue; fi
    if [ -n "$latest" ] && ! version_above "$candidate" "$latest"; then return; fi
    echo "$candidate"
    return
  done
}

next_patch() {
  local major minor patch
  IFS=. read -r major minor patch <<< "${1#v}"
  echo "v$major.$minor.$((patch + 1))"
}

default_version() {
  local latest="$1" pending
  pending="$(pending_version "$latest")"
  if [ -n "$pending" ]; then echo "$pending"; return; fi
  if [ -n "$latest" ]; then next_patch "$latest"; return; fi
  echo v0.1.0
}

# Refuse une version invalide, ou qui n'est pas au-dessus de la production ($2).
check_version() {
  "$script_dir/release_tag.sh" "$1" production > /dev/null 2>&1 || fail "version invalide : « $1 » (attendu vX.Y.Z)."
  if git rev-parse --verify --quiet "refs/tags/$1" > /dev/null; then
    fail "la version $1 est déjà en production : choisir une version plus récente."
  fi
  if [ -n "$2" ] && ! version_above "$1" "$2"; then
    fail "la version $1 n'est pas au-dessus de la production ($2)."
  fi
}

# Pose le tag localement puis le pousse ; si le push échoue, retire le tag local
# pour que le prochain lancement reprenne le même numéro.
create_and_push_tag() {
  git tag --annotate "$1" "$2" --message "Staging $1"
  if ! git push "$remote" "refs/tags/$1"; then
    git tag --delete "$1" > /dev/null
    fail "push du tag $1 impossible : tag local retiré, rien n'est déployé."
  fi
}

next_rc_tag() {
  local last
  last="$(git tag --list "$1-rc.*" | sed 's/.*-rc\.//' | sort -n | tail -n 1)"
  echo "$1-rc.$(( ${last:-0} + 1 ))"
}

confirm() {
  [ "$assume_yes" = true ] && return 0
  local answer
  read -r -p "Déployer $1 ($2) en staging ? [o/N] " answer
  [[ "$answer" =~ ^[oOyY]$ ]]
}

main() {
  parse_args "$@"
  git fetch --quiet --tags "$remote" main
  local latest sha tag
  latest="$(latest_production_tag)"
  [ -n "$version" ] || version="$(default_version "$latest")"
  check_version "$version" "$latest"

  sha="$(git rev-parse --verify --quiet "$commit^{commit}")" || fail "commit introuvable : $commit."
  git merge-base --is-ancestor "$sha" "$remote/main" || fail "$sha n'est pas sur $remote/main."
  tag="$(next_rc_tag "$version")"
  "$script_dir/release_tag.sh" "$tag" staging

  echo "Tag : $tag"
  echo "Commit : $(git log -1 --format='%h %s' "$sha")"
  if [ "$dry_run" = true ]; then echo "(dry-run : rien n'est créé)"; return 0; fi
  confirm "$tag" "$(git rev-parse --short "$sha")" || fail "annulé."

  create_and_push_tag "$tag" "$sha"
  echo "Tag poussé : le workflow Staging déploie $tag (onglet Actions du dépôt)."
}

main "$@"
