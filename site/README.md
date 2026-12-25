# Site Rappelle

Site [Astro](https://astro.build) en rendu serveur (adaptateur Node). Chaque page lit la base PostgreSQL remplie par
le [pipeline](../pipeline) : recherche, filtres combinés et décomptes se font en SQL. Le site ne fait que lire.

## Prérequis

- Node.js ≥ 23.6
- La base du pipeline, remplie : `cd ../pipeline && npm run seed && npm run referentiels && npm run ingest`

## Installation et développement

```bash
npm install
echo "DATABASE_URL=postgres://user:pass@localhost:5432/rappelle" > .env
npm run dev        # http://localhost:4321
npm run check      # vérification des types (astro check)
npm run build      # construit dist/
npm start          # lance dist/server/entry.mjs (variables dans l'environnement)
```

Le scanner a besoin de la caméra, que les navigateurs n'ouvrent qu'en HTTPS (ou sur `localhost`) : pour l'essayer
sur un téléphone en développement, passer par le débogage à distance de Chrome (redirection de port vers
`localhost`) ou servir le site en HTTPS sur le réseau local.

## Variables d'environnement

Seule `DATABASE_URL` est obligatoire. Sans les autres, le site ne charge aucun service tiers.

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | Base PostgreSQL du pipeline. En production, un rôle en lecture seule suffit |
| `GA_ID` | Google Analytics 4 (`G-…`) ; vide : pas de mesure d'audience |
| `MATOMO_URL`, `MATOMO_SITE_ID` | Matomo (`https://stats.…/` et numéro du site) : mesure sans cookie, hors bandeau, et passages des assistants d'IA envoyés par le serveur (Matomo 5.7+) |
| `CONSENTEMENT` | `maison` (défaut : bandeau de Rappelle, Analytics seul) ou `google` (bandeau d'AdSense, une fois publié) |
| `ADSENSE_CLIENT` | Éditeur AdSense (`ca-pub-…`) ; sert aussi `/ads.txt` |
| `ADSENSE_SLOT_FICHE_COTE`, `ADSENSE_SLOT_FICHE_FIN`, `ADSENSE_SLOT_ACCUEIL`, `ADSENSE_SLOT_LISTE` | Blocs d'annonces ; un emplacement vide n'affiche rien |
| `DON_URL` | Page de don ; vide : pas de bouton « Soutenir Rappelle » |
| `VIGNETTES_DIR` | Dossier des miniatures (défaut `.cache/vignettes`), accessible en écriture en production |

## Organisation

```
src/middleware.ts          en-têtes de sécurité, politique de contenu stricte (un nonce par page)
src/layouts/Base.astro     gabarit commun : en-tête, pied de page, bandeau de consentement
src/lib/config.ts          lecture des variables d'environnement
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
src/lib/vignettes.ts       photos officielles et Open Food Facts en WebP : miniature 112 px ou grande (fiche)
src/lib/client/            code exécuté dans le navigateur : lecture des codes-barres (BarcodeDetector, ou
                           ZXing en WebAssembly sur iPhone), « Mes produits » gardés dans le navigateur
src/components/            lignes de liste, vignettes, icônes, emplacements publicitaires (Annonce.astro)…
src/pages/                 voir ci-dessous
src/styles/global.css      système visuel ; couleurs pétrole et ambre
src/content/actualites/    articles de la rubrique Actualités, un fichier Markdown chacun (voir plus bas)
src/lib/actualites.ts      articles publiés et brèves tirées des données (affaires, bilans du mois)
scripts/carte-departements.mjs  génère public/carte/departements.geojson (contours Etalab, outre-mer en encarts)
scripts/images-marque.mjs       génère les icônes PNG du logo à partir du symbole SVG
scripts/presse-locale.mjs       prépare un message par département pour la presse locale (node scripts/presse-locale.mjs AAAA-MM)
```

Pages :

- `/`, `/rappels` (liste, recherche, filtres sans rechargement), `/rappel/[numero]` (fiche)
- `/categories`, `/risques`, `/marques`, `/enseignes` et leurs pages de détail, `/etablissements/[id]` (marque de salubrité)
- `/carte`, `/pres-de-chez-moi`, `/scanner`, `/mes-produits`
- `/que-faire`, `/a-propos`, `/confidentialite`, `/mentions-legales`, 404
- `/actualites`, `/actualites/[slug]`, `/actualites/flux.xml`
- `/affaires`, `/bilan` (annuels et mensuels), `/donnees` (`rappels.csv`, `affaires.csv`), `/api/rappels`, `/methode`
- `/flux.xml` (RSS filtrable), `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/ads.txt`, `/api/codes`
- `/vignettes/[id].webp` et `/vignettes/off/…` (photos réduites, `?taille=grande` pour la fiche)

### Écrire une actualité

Créer `src/content/actualites/AAAA-MM-sujet.md` (le nom du fichier donne l'adresse `/actualites/AAAA-MM-sujet`) :

```markdown
---
titre: "Titre de l'article (110 caractères au plus)"
description: "Une ou deux phrases : chapeau de l'article et description pour les moteurs."
date: 2027-02-03
genre: Analyse        # Analyse, Bilan, Explication ou Affaire
brouillon: true       # visible seulement avec npm run dev ; passer à false pour publier
---

Texte en Markdown, avec des intertitres `##` et des liens vers les pages du site.
```

Un article daté dans le futur n'apparaît qu'à partir de sa date (heure de Paris). Il faut redéployer pour
publier : les articles font partie du build. Le fil de la page mélange les articles et des brèves calculées
(affaires mises à jour, bilans du mois et de l'année), qui renvoient vers les pages existantes.

Le numéro de fiche passe dans l'adresse avec `_` à la place de `/` : `sr/03006/26` → `/rappel/sr_03006_26`.

## Règles à respecter

- **Pas d'attribut `onclick`, `onerror`… dans le HTML** : la politique de contenu les bloque. Utiliser un
  `<script>` (voir le script commun de `Base.astro`, attributs `data-origine`, `data-cacher-si-erreur`, `data-envoi-auto`).
- **Aucun service tiers sans consentement** : Google Analytics ne se charge qu'après accord ; les polices et la carte
  sont servies par le site.
- **Nouvelle page publique** : l'ajouter à `src/pages/sitemap.xml.ts` et à `src/pages/llms.txt.ts`.
