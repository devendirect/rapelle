# Rappelle

**Les rappels de produits en France, en clair.** Votre produit est-il concerné, que faire, quels risques.

[![Site](https://img.shields.io/badge/site-rappelle.fr-0e4a57)](https://rappelle.fr)
[![Licence : AGPL-3.0](https://img.shields.io/badge/licence-AGPL--3.0-blue)](LICENSE)
[![Données : Licence Ouverte 2.0](https://img.shields.io/badge/donn%C3%A9es-Licence%20Ouverte%202.0-lightgrey)](#sources-des-données)

![Aperçu de Rappelle](site/public/og.png)

Rappelle reprend chaque jour les fiches officielles de [RappelConso](https://rappel.conso.gouv.fr) (DGCCRF)
et les rend lisibles : les codes-barres, lots et dates à comparer avec l'emballage, la consigne à suivre, le risque
pour la santé expliqué simplement, et l'historique des modifications de chaque fiche. C'est un service indépendant
et gratuit, sans lien avec l'administration ; la fiche officielle fait toujours foi.

## Fonctionnalités

- **Suis-je concerné ?** Pour chaque rappel, les repères à vérifier sur l'emballage, avec vérification du lot et de la date.
- **Scanner** de code-barres dans le navigateur (BarcodeDetector, ou ZXing en WebAssembly sur iPhone).
- **Mes produits** : suivre des codes-barres, gardés sur l'appareil, avec alerte en cas de rappel.
- **Près de chez moi** : les rappels en cours dans les magasins d'une commune, et une **carte** des rappels locaux.
- **Explorer** par catégorie, risque, marque, enseigne ou établissement agréé.
- **Que faire ?** Un guide pratique sourcé (remboursement, refus du magasin, signalement, santé).
- **Flux RSS** filtrables, plan du site, `llms.txt` et envoi IndexNow pour les moteurs.

## Architecture

```
pipeline/   Ingestion quotidienne de RappelConso et des référentiels, normalisation et historisation
            dans PostgreSQL (Node.js, TypeScript exécuté par Node, Drizzle ORM)
site/       Site Astro en rendu serveur (adaptateur Node) : lit la base du pipeline à chaque requête
docs/       Documentation produit
```

Le pipeline écrit, le site lit : aucune autre dépendance entre les deux.
Le détail est dans [`pipeline/README.md`](pipeline/README.md) (dont l'analyse technique
[`pipeline/ANALYSE.md`](pipeline/ANALYSE.md)) et [`site/README.md`](site/README.md).

## Démarrage

Prérequis : **Node.js ≥ 23.6** et **PostgreSQL 18**.

```bash
# 1. Base de données et ingestion
cd pipeline
npm install
cp .env.example .env          # renseigner DATABASE_URL
npm run db:migrate
npm run seed                  # territoires, risques, enseignes, marques (indispensable)
npm run referentiels          # communes, établissements, magasins, zones conchylicoles (quelques minutes)
npm run ingest                # les rappels

# 2. Site
cd ../site
npm install
echo "DATABASE_URL=postgres://user:pass@localhost:5432/rappelle" > .env
npm run dev                   # http://localhost:4321
```

Les variables d'environnement facultatives du site (mesure d'audience, publicité) sont listées dans
[`site/README.md`](site/README.md#variables-denvironnement) ; sans elles, le site fonctionne sans aucun service tiers.

## Tests et vérifications

```bash
cd pipeline && npm run typecheck && npm test   # les tests d'intégration demandent TEST_DATABASE_URL
cd site && npm run check
```

## Sources des données

| Source | Utilisation | Licence |
|---|---|---|
| [RappelConso](https://www.data.gouv.fr/datasets/rappelconso-v2-rappels-de-produits) (DGCCRF) | Les rappels | Licence Ouverte 2.0 |
| [Alim'confiance](https://dgal.opendatasoft.com/explore/dataset/export_alimconfiance/) (ministère de l'Agriculture) | Établissements agréés | Licence Ouverte 2.0 |
| [API Découpage administratif](https://geo.api.gouv.fr) | Communes et populations (Insee) | Licence Ouverte 2.0 |
| [Contours administratifs](https://www.data.gouv.fr/datasets/contours-administratifs) (Etalab, d'après l'IGN) | Carte des départements | Licence Ouverte 2.0 |
| [Zones conchylicoles](https://www.data.gouv.fr/datasets/zones-de-production-ou-de-parcage-conchylicole-metropole) (Sandre) | Zones de production des coquillages | Licence Ouverte 2.0 |
| [BAse Nationale des Commerces Ouverte](https://www.data.gouv.fr/datasets/base-nationale-des-commerces-ouverte) (d'après OpenStreetMap) | Magasins | ODbL |
| [Open Food Facts](https://fr.openfoodfacts.org) | Nom courant et photo de secours des produits | ODbL, photos CC BY-SA |
| [Safety Gate](https://ec.europa.eu/safety-gate-alerts/) (Commission européenne) | Alertes européennes sur les produits non alimentaires | Réutilisation autorisée avec mention de la source |

## Contribuer

Les signalements d'erreur et les propositions sont les bienvenus : voir [`.github/CONTRIBUTING.md`](.github/CONTRIBUTING.md).
Pour une faille de sécurité, ne pas ouvrir d'issue publique : voir [`.github/SECURITY.md`](.github/SECURITY.md).

## Licence

- **Code** : [GNU AGPL-3.0](LICENSE). Vous pouvez le réutiliser et le modifier ; si vous mettez en ligne une version
  modifiée, vous devez en publier le code source sous la même licence.
- **Nom et logo « Rappelle »** : non couverts par la licence du code. Ne les utilisez pas pour faire croire à un
  partenariat ou à un service officiel.
- **Données** : chacune reste sous sa propre licence (voir [Sources des données](#sources-des-données)).
