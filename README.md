# Rappelle

Les rappels produits, en clair. Service indépendant qui republie les rappels de produits du jeu
de données public [RappelConso](https://rappel.conso.gouv.fr/) (DGCCRF, Licence Ouverte 2.0) :
dire si un produit est concerné, quoi faire, et quels risques sont en jeu.

## Structure

```
pipeline/   Ingestion quotidienne, normalisation et historisation dans PostgreSQL (Node / TypeScript)
site/       Site Astro, à venir : lit la base du pipeline
docs/       Documentation versionnée (PRODUCT.md)
```

La documentation du pipeline est dans `pipeline/README.md` et l'analyse technique dans
`pipeline/ANALYSE.md`. Les documents de travail (`documents-projet/`) et les maquettes
(`maquettes/`) ne sont pas versionnés.
