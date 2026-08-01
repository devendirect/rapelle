#!/usr/bin/env bash
set -euo pipefail

# Restauration à partir d'un dump produit par backup.sh.
# Usage : scripts/restore.sh chemin/vers/rappelconso-XXXXXXXXTXXXXXXZ.sql.gz

if [[ $# -ne 1 ]]; then
  echo "Usage : $0 <fichier.sql.gz>" >&2
  exit 1
fi

FICHIER_DUMP="$1"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL n'est pas défini (voir .env)" >&2
  exit 1
fi

if [[ ! -f "${FICHIER_DUMP}" ]]; then
  echo "Fichier introuvable : ${FICHIER_DUMP}" >&2
  exit 1
fi

echo "Restauration de ${FICHIER_DUMP} vers la base désignée par DATABASE_URL..."
gunzip -c "${FICHIER_DUMP}" | psql "${DATABASE_URL}"
echo "Restauration terminée."
