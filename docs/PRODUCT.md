# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Astro en rendu serveur (adaptateur Node), sur le même VPS Debian 12 que la base
PostgreSQL 18. Le site lit la base directement, via le schéma Drizzle partagé avec
le pipeline (`pipeline/`) et un rôle en lecture seule. Pas d'API publique en V1.

## Users

Grand public français. La situation type : une personne debout devant son frigo
ou dans un rayon, qui a entendu parler d'un rappel ou suivi un lien partagé, et qui
veut savoir en quelques secondes si le produit qu'elle a en main est concerné.
Une part importante du trafic arrive de Google (« rappel [produit] », « rappel
[enseigne] », « rappel listeria ») et de liens partagés, souvent sur mobile.

## Product Purpose

Republier les rappels de produits du jeu de données public RappelConso (DGCCRF,
Licence Ouverte 2.0) sous une forme lisible : dire si un produit est concerné,
quoi faire, et quels risques sont en jeu. Réussir, c'est qu'une personne sache
si elle est concernée sans être effrayée, et sache quel geste faire ensuite.

## Positioning

Service indépendant, ni administration ni média d'actualité. Ce qui le distingue :
la comparaison guidée avec l'emballage (code-barres, lot, date), le statut du
rappel exprimé honnêtement (en cours, clos, inconnu), et l'historique des
modifications de chaque fiche, que le pipeline conserve et que la source ne montre
pas.

## Operating Context

- Données mises à jour une fois par jour par le pipeline d'ingestion (cron systemd).
- Environ 18 300 fiches, avec catégories, risques, marques et enseignes normalisés.
- Usage majoritairement mobile, souvent pressé ou inquiet.

## Capabilities and Constraints

- V1 : consultation. Accueil, recherche (nom, marque, code-barres), listes
  filtrées (catégorie, risque, statut, date), fiche de rappel, pages marque et
  enseigne.
- Plus tard, non décidé : scan de code-barres dans le navigateur, alertes par
  e-mail, suivi des produits scannés. Les maquettes peuvent les montrer comme des
  emplacements futurs.
- Identifiant public d'une fiche : `numero_fiche` (ex. `2024-07-0212`).
- 230 fiches ont une date de fin antérieure à leur publication : c'est la donnée
  source, à afficher telle quelle et à signaler.
- Statuts possibles : en cours, clos, inconnu.

## Brand Commitments

- Nom : **Rappelle** (rappelle.fr). Signature : « Les rappels produits, en clair. »
- Rien d'officiel : ni tricolore, ni Marianne, ni sceau, ni bleu administratif, ni
  rouge d'alarme ou triangle de danger.
- Chaque page affiche la source (« Source : DGCCRF / RappelConso ») et la mention
  « service indépendant, sans lien avec l'administration ».
- Le logo « écho » et l'ancien univers visuel (vert forêt, terre cuite) ne sont
  pas imposés : ce sont des pistes de référence.

## Evidence on Hand

- Ébauches antérieures : `D:\Téléchargements\Service de rappels produits mobiles\`
  (système de design, nommage, écrans mobile et desktop, alertes).
- Données réelles : le jeu de données public RappelConso (la base locale du
  pipeline est vide pour l'instant). Aucun témoignage, chiffre d'audience
  ou partenariat : ne pas en inventer.

## Product Principles

1. La réponse avant tout : l'écran dit d'abord si le produit est concerné.
2. Le fait avant le risque, puis toujours le geste à faire.
3. Rassurer sans minimiser : un rappel clos ne fait pas paniquer, un rappel en
   cours n'est pas banalisé.
4. Le statut n'est jamais porté par la couleur seule.
5. La source est toujours citée, l'indépendance toujours affichée.
