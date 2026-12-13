# Contribuer à Rappelle

Merci de votre intérêt. Rappelle est un petit projet maintenu sur le temps libre : les réponses peuvent prendre
quelques jours.

## Signaler une erreur

Ouvrez une [issue](../../issues) en précisant :

- l'adresse de la page concernée (par exemple `https://rappelle.fr/rappel/2026-12-0157`) ;
- ce qui est affiché, et ce qui devrait l'être ;
- si l'erreur porte sur un rappel, le lien vers la fiche officielle de RappelConso.

Rappelle reprend les fiches telles que les entreprises les déclarent. Une erreur présente sur la fiche officielle
doit être signalée à l'entreprise ou à RappelConso, pas ici. Une erreur de **mise en forme** par Rappelle (lieu,
enseigne, marque, risque mal reconnus) a sa place ici.

## Proposer une modification

1. Ouvrez d'abord une issue pour tout changement important, afin d'en discuter.
2. Créez une branche, faites des commits courts, en français.
3. Vérifiez avant d'ouvrir la demande de fusion :

   ```bash
   cd pipeline && npm run typecheck && npm test
   cd site && npm run check
   ```

4. Décrivez ce qui change et pourquoi.

## Conventions

- Code, noms et commentaires en français, comme le reste du dépôt.
- TypeScript exécuté directement par Node (pas de compilation) dans `pipeline/`.
- Le site n'écrit jamais dans la base : seul le pipeline écrit.
- Aucun service tiers chargé sans consentement ; voir `site/src/middleware.ts` pour la politique de contenu.
- Toute nouvelle page publique est ajoutée au plan du site (`site/src/pages/sitemap.xml.ts`) et à `llms.txt`.

En contribuant, vous acceptez que votre contribution soit publiée sous la licence du projet (AGPL-3.0).
