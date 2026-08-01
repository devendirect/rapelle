#!/usr/bin/env bash
set -euo pipefail

# Sauvegarde quotidienne de la base RappelConso, avec dépôt hors-site.
#
# Variables d'environnement attendues (via .env / EnvironmentFile systemd) :
#   DATABASE_URL            - obligatoire (TCP ou socket Unix, cf. .env.example)
#   BACKUP_DIR              - répertoire local des sauvegardes
#                             (défaut : /var/backups/rappelconso-pipeline)
#   BACKUP_RETENTION_JOURS  - jours de sauvegardes locales conservées (défaut : 14)
#   BACKUP_REMOTE           - destination rsync hors-site (ex. user@hote:/chemin/),
#                             optionnelle mais fortement recommandée en production

BACKUP_DIR="${BACKUP_DIR:-/var/backups/rappelconso-pipeline}"
BACKUP_RETENTION_JOURS="${BACKUP_RETENTION_JOURS:-14}"
HORODATAGE="$(date -u +%Y%m%dT%H%M%SZ)"
FICHIER_DUMP="${BACKUP_DIR}/rappelconso-${HORODATAGE}.sql.gz"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL n'est pas défini (voir .env)" >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"

# --no-owner/--no-privileges : le dump doit pouvoir être restauré sur un
# rôle Postgres différent (ex. environnement de secours) sans friction.
pg_dump --format=plain --no-owner --no-privileges "${DATABASE_URL}" | gzip -9 > "${FICHIER_DUMP}"
echo "Sauvegarde locale créée : ${FICHIER_DUMP}"

find "${BACKUP_DIR}" -name 'rappelconso-*.sql.gz' -mtime +"${BACKUP_RETENTION_JOURS}" -delete

if [[ -n "${BACKUP_REMOTE:-}" ]]; then
  rsync -az "${FICHIER_DUMP}" "${BACKUP_REMOTE}"
  echo "Copié hors-site vers ${BACKUP_REMOTE}"
else
  echo "BACKUP_REMOTE non défini : sauvegarde locale uniquement, pas de dépôt hors-site." >&2
fi
