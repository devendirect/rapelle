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

Le scanner a besoin de la caméra, que les navigateurs n'ouvrent qu'en HTTPS (ou sur `localhost`) :
pour l'essayer sur un téléphone avant la mise en ligne, passer par le débogage à distance de Chrome
(redirection de port vers `localhost`) ou servir le site en HTTPS sur le réseau local.

Les miniatures des photos sont générées à la première demande et gardées dans
`.cache/vignettes` (à changer avec `VIGNETTES_DIR`) : en production, ce dossier doit
être accessible en écriture par le service.

En production, le site ne devrait lire la base qu'avec un rôle PostgreSQL en lecture seule.

## Organisation

```
src/lib/db.ts              connexion (pg), dates « AAAA-MM-JJ » gardées en texte
src/lib/requetes.ts        toutes les lectures, en SQL paramétré (schéma : ../pipeline/src/db/schema)
src/lib/reperes.ts         « Suis-je concerné ? » : produits → repères à comparer avec l'emballage
src/lib/format.ts          mise en forme des textes de la source (dates, libellés, consignes, téléphone)
src/lib/risques-en-clair.ts familles de risques et explications « en clair »
src/lib/orthographe.ts     « Vouliez-vous dire » : correction des fautes de frappe sur le vocabulaire des fiches
src/lib/historique.ts      « ce qui a changé » entre deux versions d'une fiche
src/lib/ligne.ts           ce qu'une ligne de liste affiche (seulement les exceptions : lieu limité, statut clos)
src/lib/series.ts          regroupement des rappels d'une même marque publiés le même jour
src/lib/accents.ts         accents rétablis dans les noms de produits, d'après les formes accentuées des fiches
src/lib/vignettes.ts       miniatures WebP des photos officielles et Open Food Facts (/vignettes, /vignettes/off)
src/pages/                 accueil, /rappels (liste, recherche), /rappel/[numero], catégories, risques, marques, enseignes,
                           à propos, mentions légales, 404, sitemap.xml, robots.txt,
                           /vignettes/[id].webp (miniatures des photos officielles),
                           /carte (départements, MapLibre), /etablissements/[id] (marque de salubrité),
                           /scanner et /mes-produits (code-barres), /flux.xml (flux RSS filtrables), /api/codes
src/lib/client/            code exécuté dans le navigateur : lecture des codes-barres (BarcodeDetector, ou
                           ZXing en WebAssembly sur iPhone), « Mes produits » gardés dans le navigateur
scripts/carte-departements.mjs  génère public/carte/departements.geojson (contours IGN/Etalab, outre-mer en encarts)
src/styles/global.css      système visuel (piste « Notice ») ; couleurs pétrole et ambre
```

Le numéro de fiche passe dans l'adresse avec `_` à la place de `/` : `sr/03006/26` → `/rappel/sr_03006_26`.

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | base PostgreSQL du pipeline (obligatoire) |
| `GA_ID` | Google Analytics 4 (`G-…`) ; vide : pas de mesure d'audience |
| `DON_URL` | page de don ; vide : pas de bouton « Soutenir Rappelle » |
| `ADSENSE_CLIENT` | éditeur AdSense (`ca-pub-…`) ; sert aussi `/ads.txt` |
| `ADSENSE_SLOT_FICHE_COTE`, `ADSENSE_SLOT_FICHE_FIN`, `ADSENSE_SLOT_ACCUEIL`, `ADSENSE_SLOT_LISTE` | blocs d'annonces ; un emplacement vide n'affiche rien |
| `CONSENTEMENT` | `maison` (défaut : bandeau de Rappelle, Analytics seul) ou `google` (bandeau AdSense, une fois publié) |
| `VIGNETTES_DIR` | dossier des miniatures (défaut `.cache/vignettes`) |
