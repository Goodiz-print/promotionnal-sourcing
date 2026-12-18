#!/usr/bin/env bash
#
# Trouve l'image à déployer pour un tag de version, sans reconstruction : celle
# que docker.yml a construite et poussée pour le commit du tag (…:<sha>). La
# première fois, pose aussi le tag de version sur cette image (…:<tag>).
#
# Refuse :
#   - un tag qui ne vise pas l'environnement demandé (release_tag.sh) : un tag
#     de staging `vX.Y.Z-rc.N` ne part jamais en production, et inversement ;
#   - un commit qui n'est pas sur main ;
#   - une image de version qui ne correspond plus au commit du tag (tag déplacé).
#
# Si le build Docker du commit est encore en file ou en cours (tag poussé juste
# après le merge, CI complète rejouée), attend qu'il se termine, au plus
# WAIT_MINUTES (50 par défaut : CI complète puis build).
#
# Usage :
#   resolve_release_image.sh <tag> <production|staging>
#
# Écrit `image=<dépôt>@<digest>` et `version=<sha>` dans $GITHUB_OUTPUT (sinon
# sur la sortie standard). Prérequis : checkout complet (fetch-depth: 0), login
# GHCR, docker buildx, GH_TOKEN (actions: read) et GITHUB_REPOSITORY.

set -euo pipefail

if [ $# -ne 2 ]; then
  echo "Usage : resolve_release_image.sh <tag> <production|staging>" >&2
  exit 2
fi

tag="$1"
environment="$2"
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# GHCR refuse les majuscules, et le nom de l'organisation en contient.
repository="ghcr.io/${GITHUB_REPOSITORY,,}"
wait_seconds=$(( ${WAIT_MINUTES:-50} * 60 ))

fail() {
  echo "::error::$1"
  exit 1
}

digest_of() {
  docker buildx imagetools inspect "$1" --format '{{json .Manifest}}' 2> /dev/null | jq -r '.digest'
}

# Un build Docker du commit est-il encore en file ou en cours ?
build_pending() {
  local count
  count="$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/docker.yml/runs?head_sha=$1&per_page=20" \
    --jq '[.workflow_runs[] | select(.status != "completed")] | length' 2> /dev/null || echo 0)"
  [ "$count" -gt 0 ]
}

# Attend l'image du commit tant que son build tourne ; affiche son digest.
# Code 1 : aucun build en cours et pas d'image. Code 2 : build toujours en cours
# au bout de WAIT_MINUTES.
wait_for_commit_image() {
  local sha="$1" waited=0 digest
  while true; do
    digest="$(digest_of "$repository:$sha" || true)"
    if [ -n "$digest" ]; then
      echo "$digest"
      return 0
    fi
    build_pending "$sha" || return 1
    [ "$waited" -lt "$wait_seconds" ] || return 2
    echo "Build Docker de $sha en cours, nouvel essai dans 30 s…" >&2
    sleep 30
    waited=$(( waited + 30 ))
  done
}

# Message d'échec selon le code de wait_for_commit_image.
missing_image_message() {
  if [ "$1" -eq 2 ]; then
    echo "Le build Docker de $2 tourne encore après ${WAIT_MINUTES:-50} min : relancer ce déploiement une fois le workflow Docker terminé."
    return
  fi
  echo "Aucune image pour $2 et aucun build Docker en cours : le workflow Docker a échoué, a été annulé ou n'a pas tourné sur ce commit. Le relancer, puis relancer ce déploiement."
}

"$script_dir/release_tag.sh" "$tag" "$environment" || fail "Le tag $tag ne peut pas être déployé en $environment."

git rev-parse --verify --quiet "refs/tags/$tag" > /dev/null || fail "Le tag git $tag n'existe pas."
sha="$(git rev-list -n 1 "refs/tags/$tag")"
tag_digest="$(digest_of "$repository:$tag" || true)"

if [ -z "$tag_digest" ]; then
  # Nouvelle version. Elle part d'un commit de main : c'est là que l'image a été construite.
  git merge-base --is-ancestor "$sha" origin/main || fail "Le tag $tag ne pointe pas sur un commit de main."
  status=0
  sha_digest="$(wait_for_commit_image "$sha")" || status=$?
  [ "$status" -eq 0 ] || fail "$(missing_image_message "$status" "$sha")"
  # Pose le tag de version sur l'image du commit : aucune reconstruction.
  docker buildx imagetools create --tag "$repository:$tag" "$repository:$sha"
  tag_digest="$sha_digest"
else
  sha_digest="$(digest_of "$repository:$sha" || true)"
  # Version déjà publiée, mais le tag git ne désigne plus le même commit : on
  # refuse de redéployer en silence une image qui n'est pas celle du tag.
  [ "$tag_digest" = "$sha_digest" ] \
    || fail "L'image $tag existe déjà et ne correspond pas au commit $sha du tag git (tag déplacé ?). Publier une nouvelle version plutôt que de déplacer un tag."
fi

{
  echo "image=$repository@$tag_digest"
  echo "version=$sha"
} >> "${GITHUB_OUTPUT:-/dev/stdout}"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  echo "Version $tag ($environment, commit \`$sha\`) → \`$repository@$tag_digest\`" >> "$GITHUB_STEP_SUMMARY"
fi
