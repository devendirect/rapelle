# rappelconso-pipeline

Pipeline d'ingestion, normalisation et historisation du jeu de données [RappelConso](https://rappel.conso.gouv.fr/) (DGCCRF, Licence Ouverte 2.0). Pas de front, pas d'API HTTP publique — uniquement l'ingestion, en cron systemd.

## Prérequis

- Node.js ≥ 23.6 : le TypeScript est exécuté directement par Node, sans
  compilation ni dossier `dist/` (`tsc` ne sert qu'à vérifier les types)
- PostgreSQL 18 accessible via `DATABASE_URL`

## Installation

```bash
npm install
cp .env.example .env   # puis renseigner DATABASE_URL
npm run db:migrate
npm run seed           # référentiels territoires + risques + enseignes (indispensable)
npm run referentiels   # communes, établissements agréés et magasins (téléchargés, voir ci-dessous)
```

`npm run referentiels` télécharge trois référentiels publics et les remplace entièrement en base :

- les communes, actuelles et anciennes, avec leur position et leurs codes postaux
  (geo.api.gouv.fr, Licence Ouverte) ;
- les établissements agréés connus d'Alim'confiance (DGAL, Licence Ouverte) : nom et adresse
  derrière un numéro d'agrément. Seule l'identité est gardée, jamais les résultats d'inspection ;
- les magasins des enseignes suivies (BANCO, d'après OpenStreetMap, licence ODbL) : seuls les
  vrais magasins (supermarchés, supérettes, bazars, bricolage…) dont l'enseigne correspond à une
  des nôtres (`src/referentiels/magasins.ts`). Environ 26 000 magasins ;
- les 584 zones de production conchylicole (Sandre, Licence Ouverte) : code, nom, classement
  sanitaire par groupe de coquillages et contour simplifié (`src/referentiels/conchyliculture.ts`).
  Le site les retrouve dans le texte des fiches de coquillages, par code ou par nom.

**Open Food Facts** se charge à part, depuis l'export complet téléchargé à la main (plusieurs Go,
sans compte : `https://static.openfoodfacts.org/data/openfoodfacts-products.jsonl.gz`) :

```bash
npm run off -- /chemin/vers/openfoodfacts-products.jsonl.gz
```

Le fichier est lu en flux, sans être décompressé sur le disque ; seuls les produits dont le code-barres
figure dans nos rappels sont gardés (table `produit_off` : nom, marque, quantité, photo, allergènes,
codes emballeur). Données ODbL, photos CC BY-SA : le site cite Open Food Facts partout où il les montre.

Elle charge aussi, de façon incrémentale, les alertes européennes **Safety Gate** (produits dangereux
non alimentaires, réutilisation autorisée en citant la Commission européenne) : un rapport XML par
semaine depuis 2021 (`src/referentiels/safety-gate.ts`). Seuls les rapports absents de
`rapport_safety_gate` sont téléchargés ; le premier chargement prend quelques minutes.

Ils servent à situer la marque de salubrité des fiches (`fiche.agrements`, lue par
`src/parsing/salubrite.ts`) : « FR 29.019.001 CE » désigne l'établissement 001 de la
commune 29019. À relancer environ une fois par semaine (timer fourni).

Sans `npm run seed`, l'ingestion fonctionne mais ne rattache aucun risque ni
aucune enseigne : tout part en file de triage. Le seed est idempotent.

`DATABASE_URL` pilote seul la bascule dev/prod — aucune autre différence de code :

- Dev local (Windows, PostgreSQL en TCP) : `postgres://user:pass@localhost:5435/rappelle_database`
- Prod (VPS Debian 12, socket Unix) : `postgres://user:pass@/rappelle_database?host=/var/run/postgresql`

Le socket Unix est préféré au TCP partout où il est disponible : pas de pile
réseau à traverser, et les droits d'accès relèvent du système de fichiers.

`INDEXNOW_KEY` (production seulement) : la clé servie par le site à `/<clé>.txt` (voir `site/public/`). Elle fait
signaler à IndexNow (Bing, Yandex, Seznam…) les fiches nouvelles ou modifiées à la fin de chaque ingestion
(`src/indexnow/`). Un échec de l'envoi n'interrompt jamais l'ingestion.

## Développement

```bash
npm run typecheck       # tsc, vérification des types seulement
npm test                # vitest run
npm run ingest          # node src/ingest/cli.ts
npm run db:generate     # régénère une migration après modification du schéma
npm run db:studio       # explorateur Drizzle Studio
```

Les tests d'intégration de l'ingesteur nécessitent une base **dédiée** (son
contenu est effacé entre chaque cas) et sont ignorés si elle n'est pas fournie :

```bash
TEST_DATABASE_URL=postgres://user:pass@localhost:5435/rappelle_test npm test
```

## Curation des référentiels

Une valeur de marque, d'enseigne, de risque ou de zone de vente inconnue ne
crée **jamais** d'entité automatiquement : elle atterrit dans la table `triage`.
Pour la traiter :

```bash
npm run triage:list                       # les 50 valeurs les plus fréquentes
npm run triage:list marque 100            # filtré par axe
npm run triage:assign enseigne "monop'" monoprix "Monoprix"
npm run triage:assign zone "thionville 57" 57 -   # zone : codes département, séparés par des virgules
```

Le rattachement s'applique à **toutes** les fiches à l'ingestion suivante :
chaque fiche garde l'empreinte des règles et des alias qui l'ont produite
(`empreinte_derivation`), et toute fiche dont l'empreinte diffère est
redérivée, sans snapshot ni événement puisque sa source n'a pas changé. Même
mécanisme quand le code de dérivation évolue : incrémenter
`VERSION_REGLES_DERIVATION` dans `src/alias/engine.ts`.

Les marques ne se créent pas une par une : la liste curée est
`src/seed/marques.tsv` (clé, nom affiché, slug, enseigne si marque de
distributeur), appliquée par `npm run seed`. Pour y ajouter des candidats :

```bash
npm run --silent marques:proposer -- 5 > propositions.tsv   # marques citées par au moins 5 fiches
# relire, corriger noms et enseignes, puis ajouter les lignes à src/seed/marques.tsv
npm run seed
```

Le référentiel des communes (`src/referentiel/communes-uniques.json`) se
régénère depuis l'API Géo :

```bash
curl -o communes.json "https://geo.api.gouv.fr/communes?fields=nom,codeDepartement&format=json"
node scripts/generer-communes.mjs communes.json
```

## Déploiement (VPS Debian 12)

1. Installer Node ≥ 23.6, copier le dépôt dans `/opt/rappelconso-pipeline`, puis `npm ci`
   (dépendances de développement comprises : `drizzle-kit` applique les migrations).
2. Créer `/opt/rappelconso-pipeline/.env` (jamais commité) avec `DATABASE_URL` en socket Unix,
   puis `npm run db:migrate`, `npm run seed` et `npm run referentiels`. À chaque mise à jour du code : `npm ci`,
   `npm run db:migrate`, `npm run seed`.
3. Rendre les scripts de sauvegarde exécutables : `chmod +x scripts/backup.sh scripts/restore.sh`.
4. Copier `deploy/*.service` et `deploy/*.timer` dans `/etc/systemd/system/`, puis :

   ```bash
   systemctl daemon-reload
   systemctl enable --now rappelconso-pipeline.timer
   systemctl enable --now rappelconso-backup.timer
   systemctl enable --now rappelconso-referentiels.timer
   ```

5. Vérifier une exécution manuelle avant de compter sur le timer : `systemctl start rappelconso-pipeline.service`.

## Sauvegarde

`scripts/backup.sh` fait un `pg_dump` quotidien compressé, avec rotation locale (`BACKUP_RETENTION_JOURS`, défaut 14 jours) et dépôt hors-site optionnel via `rsync` si `BACKUP_REMOTE` est défini (ex. `user@hote:/chemin/`). Restauration : `scripts/restore.sh <fichier.sql.gz>`.

## Convention de code

Commentaires **et** identifiants en français, de même que les noms de tables et de
colonnes. Le code doit se lire dans la même langue que le domaine qu'il décrit.

## Principes du modèle de données

- `fiche_snapshot` est **append-only** : aucun `UPDATE`/`DELETE` applicatif. C'est l'historique que le fichier source ne conserve pas.
- `evenement_fiche` est **append-only** également, et enregistre les transitions observées (`creation`, `modification`, `disparition`, `reapparition`). C'est ce qui permet de répondre à « qu'est-ce qui a changé depuis tel horodatage ? » sans relire les payloads.
- Une fiche absente du fichier source n'est jamais supprimée — `presente_dans_source = false`.
- Une valeur brute (marque/enseigne/risque) sans alias connu ne crée jamais d'entité automatiquement — elle part dans `triage` pour résolution manuelle.
- Le payload brut de chaque fiche est toujours conservé en `jsonb`, indépendamment du résultat de la validation Zod, pour pouvoir rejouer l'ingestion après un changement de format côté source.

Détails complets : voir le schéma Drizzle dans `src/db/schema/`.
