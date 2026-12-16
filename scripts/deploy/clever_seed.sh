#!/usr/bin/env bash
#
# Peuple la base du STAGING pour les tests utilisateurs (docs/deploiement.md
# § Données du staging), depuis l'image déployée et avec les variables de
# l'application web Clever Cloud. Relançable : tout est idempotent.
#
# Lance une seule commande, `node ace staging:seed`, dans un seul conteneur ;
# elle enchaîne :
#   1. seeders de démo (MainSeeder : rôles, catalogue fictif, 3 comptes de démo) ;
#   2. catalogues réels des fournisseurs (supplier:import, prix nets) ;
#   3. comptes de test (StagingAccountSeeder : admins nominatifs, agences et
#      fournisseurs fictifs ; rattache les fiches importées) ;
#   4. recalcul de la visibilité publique stockée des produits (#337) ;
#   5. réindexation de la recherche (le rattachement ne passe pas par la queue).
#
# Usage :
#   clever_seed.sh --app <app_id_web> --image <ref> \
#     [--catalogue full|limit:<n>|none] [--supplier all|<clé>] [--exclude <clé>,<clé>…]
#     [--skip-demo] [--dry-run]
#
# --supplier : n'importe qu'un fournisseur (pfconcept, passot, inspirion, makito,
# midocean), « all » par défaut. Un catalogue complet peut dépasser à lui seul le
# timeout du workflow : le lancer seul évite de bloquer les suivants.
# --exclude : avec « all », fournisseurs à ne pas importer, séparés par des virgules.
#
# Refusé si l'APP_URL de l'application ne contient pas « staging ». Un import en
# échec (un fournisseur injoignable) n'empêche pas les étapes suivantes ; la
# commande, et donc le script, sort alors en code 1 à la fin.
# Authentification : CLEVER_TOKEN et CLEVER_SECRET. Requiert docker et jq.

set -euo pipefail

app=''
image=''
catalogue='full'
supplier='all'
exclude=''
skip_demo=false
dry_run=()

while [ $# -gt 0 ]; do
  case "$1" in
    --app) app="$2"; shift 2 ;;
    --image) image="$2"; shift 2 ;;
    --catalogue) catalogue="$2"; shift 2 ;;
    --supplier) supplier="$2"; shift 2 ;;
    --exclude) exclude="$2"; shift 2 ;;
    --skip-demo) skip_demo=true; shift ;;
    --dry-run) dry_run=(--dry-run); shift ;;
    -h | --help) sed -n '3,29p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Option inconnue : $1" >&2; exit 2 ;;
  esac
done

if [ -z "$app" ] || [ -z "$image" ]; then
  echo "--app et --image sont obligatoires." >&2
  exit 2
fi

# Les options sont validées par la commande elle-même, avant toute étape.
# La commande est découpée sur les espaces : les valeurs n'en gardent aucun.
seed="node ace staging:seed --catalogue=${catalogue// /} --supplier=${supplier// /}"
exclude="${exclude// /}"
if [ -n "$exclude" ]; then
  seed="$seed --except=$exclude"
fi
if [ "$skip_demo" = true ]; then
  seed="$seed --skip-demo"
fi

exec "$(dirname "$0")/clever_exec.sh" --app "$app" --image "$image" --require-url staging \
  "${dry_run[@]}" -- "$seed"
