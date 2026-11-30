# Site Rappelle

Site Astro en rendu serveur (adaptateur Node). Chaque page lit la base PostgreSQL du
pipeline (`../pipeline`) : recherche, filtres combinés et décomptes se font en SQL.

## Prérequis

- Node.js ≥ 23.6
- La base du pipeline, remplie (`cd ../pipeline && npm run seed && npm run ingest`)

## Installation et développement

```bash
npm install
echo "DATABASE_URL=postgres://user:pass@localhost:5435/rappelle_database" > .env
npm run dev        # http://localhost:4321
npm run check      # vérification des types (astro check)
npm run build      # construit dist/
npm start          # lance dist/server/entry.mjs (DATABASE_URL dans l'environnement)
```

En production, le site ne devrait lire la base qu'avec un rôle PostgreSQL en lecture seule.

## Organisation

```
src/lib/db.ts              connexion (pg), dates « AAAA-MM-JJ » gardées en texte
src/lib/requetes.ts        toutes les lectures, en SQL paramétré (schéma : ../pipeline/src/db/schema)
src/lib/reperes.ts         « Suis-je concerné ? » : produits → repères à comparer avec l'emballage
src/lib/format.ts          mise en forme des textes de la source (dates, libellés, consignes, téléphone)
src/lib/risques-en-clair.ts familles de risques et explications « en clair »
src/pages/                 accueil, /rappels (liste, recherche), /rappel/[numero], catégories, risques, marques, enseignes
src/styles/global.css      système visuel (piste « Notice ») ; couleur principale provisoire : prune
```

Le numéro de fiche passe dans l'adresse avec `_` à la place de `/` : `sr/03006/26` → `/rappel/sr_03006_26`.
