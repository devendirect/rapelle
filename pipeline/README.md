# Pipeline Rappelle

Ingestion, normalisation et historisation du jeu de données [RappelConso](https://rappel.conso.gouv.fr/)
(DGCCRF, Licence Ouverte 2.0) et des référentiels qui l'enrichissent, dans PostgreSQL. Pas d'interface ni d'API
HTTP : le pipeline écrit dans la base, le [site](../site) la lit.

## Prérequis

- Node.js ≥ 23.6 : le TypeScript est exécuté directement par Node, sans compilation ni dossier `dist/`
  (`tsc` ne sert qu'à vérifier les types)
- PostgreSQL 18

## Installation

```bash
npm install
cp .env.example .env   # puis renseigner DATABASE_URL
npm run db:migrate
npm run seed           # territoires, risques, enseignes, marques (indispensable, idempotent)
npm run referentiels   # référentiels publics téléchargés (quelques minutes)
npm run ingest         # les rappels
```

Sans `npm run seed`, les départements n'existent pas en base : les fiches qui en citent un sont écartées en erreur,
et aucun risque ni aucune enseigne n'est reconnu. Le seed se relance sans risque après chaque mise à jour du code.

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | Obligatoire. TCP en développement (`postgres://user:pass@localhost:5432/rappelle`), socket Unix en production (`postgres://user:pass@/rappelle?host=/var/run/postgresql`). C'est la seule différence entre les environnements |
| `RAPPELCONSO_SOURCE_URL` | Fichier source sur data.gouv.fr (valeur par défaut fournie) |
| `INDEXNOW_KEY` | Production seulement : la clé servie par le site à `/<clé>.txt` (voir `site/public/`). Signale à IndexNow (Bing, Yandex, Seznam…) les fiches nouvelles ou modifiées à la fin de chaque ingestion. Vide : aucun envoi |
| `SITE_URL` | Adresse du site pour IndexNow (défaut `https://rappelle.fr`) |
| `BACKUP_DIR`, `BACKUP_RETENTION_JOURS`, `BACKUP_REMOTE` | Sauvegardes (voir plus bas) |
| `TEST_DATABASE_URL` | Base dédiée aux tests d'intégration |

## Commandes

| Commande | Rôle | Fréquence |
|---|---|---|
| `npm run ingest` | Rappels : nouvelles fiches, modifications, disparitions, clôtures à échéance, puis IndexNow | Chaque jour |
| `npm run referentiels` | Référentiels publics et alertes Safety Gate | Chaque semaine |
| `npm run off -- <fichier>` | Open Food Facts, depuis l'export complet | Chaque mois, à la main |
| `npm run seed` | Référentiels curés (`src/seed/`) | Après chaque mise à jour |
| `npm run db:migrate` | Migrations du schéma | Après chaque mise à jour |

### Référentiels (`npm run referentiels`)

Chacun est téléchargé puis remplacé entièrement en base :

- **Communes**, actuelles et anciennes, avec position, codes postaux et population (geo.api.gouv.fr, Licence Ouverte).
- **Établissements agréés** d'Alim'confiance (DGAL, Licence Ouverte) : nom et adresse derrière un numéro d'agrément,
  jamais les résultats d'inspection. Ils situent la marque de salubrité des fiches (`src/parsing/salubrite.ts`) :
  « FR 29.019.001 CE » désigne l'établissement 001 de la commune 29019.
- **Magasins** des enseignes suivies (BANCO, d'après OpenStreetMap, ODbL) : seuls les vrais magasins dont
  l'enseigne correspond à une des nôtres (`src/referentiels/magasins.ts`), environ 26 000.
- **Zones de production conchylicole** (Sandre, Licence Ouverte) : code, nom, classement sanitaire par groupe de
  coquillages et contour simplifié (`src/referentiels/conchyliculture.ts`).

Les alertes européennes **Safety Gate** (produits dangereux non alimentaires, réutilisation autorisée en citant la
Commission européenne) sont chargées de façon incrémentale : un rapport XML par semaine depuis 2021
(`src/referentiels/safety-gate.ts`). Seuls les rapports absents de `rapport_safety_gate` sont téléchargés.

### Open Food Facts (`npm run off`)

Depuis l'export complet, téléchargé à la main (plusieurs Go, sans compte :
`https://static.openfoodfacts.org/data/openfoodfacts-products.jsonl.gz`) :

```bash
npm run off -- /chemin/vers/openfoodfacts-products.jsonl.gz
```

Le fichier est lu en flux, sans être décompressé sur le disque ; seuls les produits dont le code-barres figure dans
nos rappels sont gardés (table `produit_off`). Données ODbL, photos CC BY-SA : le site cite Open Food Facts partout
où il les montre.

## Développement

```bash
npm run typecheck       # vérification des types
npm test                # tests (vitest)
npm run db:generate     # nouvelle migration après modification du schéma
npm run db:studio       # explorateur Drizzle Studio
```

Les tests d'intégration de l'ingesteur demandent une base **dédiée** (son contenu est effacé entre chaque cas) et
sont ignorés sans elle :

```bash
TEST_DATABASE_URL=postgres://user:pass@localhost:5432/rappelle_test npm test
```

## Curation des référentiels

Une valeur de marque, d'enseigne, de risque ou de zone de vente inconnue ne crée **jamais** d'entité
automatiquement : elle atterrit dans la table `triage`. Pour la traiter :

```bash
npm run triage:list                       # les 50 valeurs les plus fréquentes
npm run triage:list marque 100            # filtré par axe
npm run triage:assign enseigne "monop'" monoprix "Monoprix"
npm run triage:assign zone "thionville 57" 57 -   # zone : codes département, séparés par des virgules
```

Le rattachement s'applique à **toutes** les fiches à l'ingestion suivante : chaque fiche garde l'empreinte des règles
et des alias qui l'ont produite (`empreinte_derivation`), et toute fiche dont l'empreinte diffère est redérivée, sans
snapshot ni événement puisque sa source n'a pas changé. Même mécanisme quand le code de dérivation évolue :
incrémenter `VERSION_REGLES_DERIVATION` dans `src/alias/engine.ts`.

Les marques ne se créent pas une par une : la liste curée est `src/seed/marques.tsv` (clé, nom affiché, slug,
enseigne si marque de distributeur), appliquée par `npm run seed`. Pour y ajouter des candidats :

```bash
npm run --silent marques:proposer -- 5 > propositions.tsv   # marques citées par au moins 5 fiches
# relire, corriger noms et enseignes, puis ajouter les lignes à src/seed/marques.tsv
npm run seed
```

Le référentiel des communes uniques (`src/referentiel/communes-uniques.json`) se régénère depuis l'API Géo :

```bash
curl -o communes.json "https://geo.api.gouv.fr/communes?fields=nom,codeDepartement&format=json"
node scripts/generer-communes.mjs communes.json
```

## Déploiement

Les tâches à planifier sont `ingest` (chaque jour), `referentiels` (chaque semaine) et la sauvegarde. Exemple avec
systemd sur Debian (des unités sont fournies dans `deploy/`) ; un planificateur de tâches (cron, Plesk…) convient
aussi, avec les mêmes commandes.

1. Installer Node ≥ 23.6, copier le dépôt dans `/opt/rappelconso-pipeline`, puis `npm ci` (dépendances de
   développement comprises : `drizzle-kit` applique les migrations).
2. Créer `.env` (jamais commité) avec `DATABASE_URL` en socket Unix, puis `npm run db:migrate`, `npm run seed` et
   `npm run referentiels`. À chaque mise à jour du code : `npm ci`, `npm run db:migrate`, `npm run seed`.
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

`scripts/backup.sh` fait un `pg_dump` compressé dans `BACKUP_DIR`, avec rotation locale (`BACKUP_RETENTION_JOURS`,
14 jours par défaut) et copie hors site par `rsync` si `BACKUP_REMOTE` est défini (`user@hote:/chemin/`).
Restauration : `scripts/restore.sh <fichier.sql.gz>`.

## Principes du modèle de données

- `fiche_snapshot` est **append-only** : aucun `UPDATE` ni `DELETE` applicatif. C'est l'historique que le fichier
  source ne conserve pas (RappelConso remplace chaque fiche par sa nouvelle version).
- `evenement_fiche` est **append-only** également et enregistre les transitions observées (`creation`,
  `modification`, `disparition`, `reapparition`).
- Une fiche absente du fichier source n'est jamais supprimée : `presente_dans_source = false`.
- Une valeur brute sans alias connu ne crée jamais d'entité : elle part dans `triage`.
- Le payload brut de chaque fiche est toujours conservé en `jsonb`, quel que soit le résultat de la validation Zod,
  pour pouvoir rejouer l'ingestion après un changement de format de la source.

Le schéma complet est dans `src/db/schema/`.

## Convention de code

Commentaires **et** identifiants en français, de même que les noms de tables et de colonnes : le code se lit dans la
même langue que le domaine qu'il décrit.
