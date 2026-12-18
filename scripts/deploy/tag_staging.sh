#!/usr/bin/env bash
#
# Déploie un commit de main en staging : pose et pousse le tag de pré-version
# suivant (`vX.Y.Z-rc.N`), que le workflow Staging (staging.yml) déploie.
# Ne déploie jamais en production : il ne crée que des tags `-rc`, que
# release.yml ignore et refuse (release_tag.sh).
#
# Version visée, si elle n'est pas donnée : la pré-version en cours (une version
# qui a déjà des tags -rc mais pas encore de tag final), sinon la dernière
# version de production + 1 au dernier chiffre (patch), sinon v0.1.0.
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

# Tags de production (vX.Y.Z), du plus récent au plus ancien.
production_tags() {
  git tag --list 'v*' --sort=-v:refname | while read -r tag; do
    if "$script_dir/release_tag.sh" "$tag" production 2> /dev/null; then echo "$tag"; fi
  done
}

# Versions qui ont des tags -rc mais pas encore de tag final, de la plus haute à la plus basse.
pending_versions() {
  git tag --list 'v*-rc.*' | sed 's/-rc\.[0-9]*$//' | sort -u -V -r | while read -r candidate; do
    if ! git rev-parse --verify --quiet "refs/tags/$candidate" > /dev/null; then echo "$candidate"; fi
  done
}

next_patch() {
  local major minor patch
  IFS=. read -r major minor patch <<< "${1#v}"
  echo "v$major.$minor.$((patch + 1))"
}

default_version() {
  local pending latest
  pending="$(pending_versions | head -n 1)"
  if [ -n "$pending" ]; then echo "$pending"; return; fi
  latest="$(production_tags | head -n 1)"
  if [ -n "$latest" ]; then next_patch "$latest"; return; fi
  echo v0.1.0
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
  [ -n "$version" ] || version="$(default_version)"
  "$script_dir/release_tag.sh" "$version" production > /dev/null 2>&1 || fail "version invalide : « $version » (attendu vX.Y.Z)."
  if git rev-parse --verify --quiet "refs/tags/$version" > /dev/null; then
    fail "la version $version est déjà en production : choisir une version plus récente."
  fi

  local sha tag
  sha="$(git rev-parse --verify --quiet "$commit^{commit}")" || fail "commit introuvable : $commit."
  git merge-base --is-ancestor "$sha" "$remote/main" || fail "$sha n'est pas sur $remote/main."
  tag="$(next_rc_tag "$version")"
  "$script_dir/release_tag.sh" "$tag" staging

  echo "Tag : $tag"
  echo "Commit : $(git log -1 --format='%h %s' "$sha")"
  if [ "$dry_run" = true ]; then echo "(dry-run : rien n'est créé)"; return 0; fi
  confirm "$tag" "$(git rev-parse --short "$sha")" || fail "annulé."

  git tag --annotate "$tag" "$sha" --message "Staging $tag"
  git push "$remote" "refs/tags/$tag"
  echo "Tag poussé : le workflow Staging déploie $tag (onglet Actions du dépôt)."
}

main "$@"
