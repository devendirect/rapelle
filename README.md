# rappelconso-pipeline

Pipeline d'ingestion, normalisation et historisation du jeu de données [RappelConso](https://rappel.conso.gouv.fr/) (DGCCRF, Licence Ouverte 2.0). Pas de front, pas d'API HTTP publique — uniquement l'ingestion, en cron systemd.

## Prérequis

- Node.js ≥ 22
- pnpm (`npm install -g pnpm` si absent)
- PostgreSQL 17 accessible via `DATABASE_URL`

## Installation

```bash
pnpm install
cp .env.example .env   # puis renseigner DATABASE_URL
pnpm run db:migrate
```

`DATABASE_URL` pilote seul la bascule dev/prod — aucune autre différence de code :

- Dev local (Windows, PostgreSQL en TCP) : `postgres://user:pass@localhost:5432/rappelle_database`
- Prod (VPS Debian, socket Unix) : `postgres://user:pass@/rappelle_database?host=/var/run/postgresql`

## Développement

```bash
pnpm run typecheck      # tsc --noEmit
pnpm run test            # vitest run
pnpm run dev:ingest      # exécute l'ingestion via tsx, sans build
pnpm run db:generate     # régénère une migration après modification du schéma
pnpm run db:studio       # explorateur Drizzle Studio
```

## Build et exécution en production

```bash
pnpm run build           # tsc -> dist/
pnpm run ingest           # node --env-file=.env dist/ingest/cli.js
```

## Déploiement (VPS Debian 12)

1. Copier le dépôt dans `/opt/rappelconso-pipeline`, `pnpm install --prod`, `pnpm run build`.
2. Créer `/opt/rappelconso-pipeline/.env` (jamais commité) avec `DATABASE_URL` en socket Unix.
3. Rendre les scripts de sauvegarde exécutables : `chmod +x scripts/backup.sh scripts/restore.sh`.
4. Copier `deploy/*.service` et `deploy/*.timer` dans `/etc/systemd/system/`, puis :

   ```bash
   systemctl daemon-reload
   systemctl enable --now rappelconso-pipeline.timer
   systemctl enable --now rappelconso-backup.timer
   ```

5. Vérifier une exécution manuelle avant de compter sur le timer : `systemctl start rappelconso-pipeline.service`.

## Sauvegarde

`scripts/backup.sh` fait un `pg_dump` quotidien compressé, avec rotation locale (`BACKUP_RETENTION_JOURS`, défaut 14 jours) et dépôt hors-site optionnel via `rsync` si `BACKUP_REMOTE` est défini (ex. `user@hote:/chemin/`). Restauration : `scripts/restore.sh <fichier.sql.gz>`.

## Principes du modèle de données

- `fiche_snapshot` est **append-only** : aucun `UPDATE`/`DELETE` applicatif. C'est l'historique que le fichier source ne conserve pas.
- Une fiche absente du fichier source n'est jamais supprimée — `presente_dans_source = false`.
- Une valeur brute (marque/enseigne/risque) sans alias connu ne crée jamais d'entité automatiquement — elle part dans `triage` pour résolution manuelle.
- Le payload brut de chaque fiche est toujours conservé en `jsonb`, indépendamment du résultat de la validation Zod, pour pouvoir rejouer l'ingestion après un changement de format côté source.

Détails complets : voir le schéma Drizzle dans `src/db/schema/`.
