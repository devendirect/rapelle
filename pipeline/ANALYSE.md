# Analyse technique — pipeline RappelConso

> Audit initial du 2026-08-01 sur le fichier source réel (18 276 fiches, 44,87 Mo).
> **Mis à jour après correction.** Tous les chiffres cités ont été mesurés, avant et
> après. Les hypothèses testées et réfutées sont signalées comme telles.

## État des lieux

**18 points corrigés, 2 écartés volontairement, 2 découverts pendant la correction.**

| # | Point | Gravité | État |
|---|---|---|---|
| P0-1 | Rappel en cours affiché comme clos | Critique | ✅ Corrigé |
| P0-2 | Axes normalisés vides, aucun outillage | Critique | ✅ Corrigé |
| P0-3 | Une fiche en erreur avorte le run | Critique | ✅ Corrigé |
| P1-1 | 18 276 transactions par run | Majeur | ✅ Corrigé |
| P1-2 | `dev:ingest` cassé | Majeur | ✅ Corrigé |
| P1-3 | Erreur d'origine masquée, non persistée | Majeur | ✅ Corrigé |
| P1-4 | ~500 Mo de mémoire | Majeur | ✅ Corrigé |
| P1-5 | Réapparition silencieuse | Majeur | ✅ Corrigé |
| P1-6 | Aucun verrou entre runs | Majeur | ✅ Corrigé |
| P2-1 | Dérive de schéma en `console.warn` | Moyen | ✅ Corrigé |
| P2-2 | `marque.nb_fiches` jamais alimenté | Moyen | ✅ Corrigé |
| P2-3 | Dernier snapshot trié par `observe_a` | Moyen | ✅ Corrigé |
| P2-4 | Date française sans validation calendaire | Moyen | ✅ Corrigé |
| P2-5 | `produit_rappele` réécrit intégralement | Moyen | ⏸️ **Écarté** |
| P2-6 | Marges `varchar` serrées | Moyen | ✅ Corrigé |
| P2-7 | Tests d'intégration absents | Moyen | ✅ Corrigé |
| P3-1 | `detecterDerive` réalloue par fiche | Faible | ✅ Corrigé |
| P3-2 | Upsert catégorie par fiche | Faible | ✅ Corrigé |
| P3-3 | `.env` local contient un mot de passe | Faible | ⏸️ **Écarté** |
| P3-4 | Enseignes génériques non seedées | Faible | ✅ Corrigé |
| **P2-8** | **`risques_encourus` : séparateur `\|` ignoré** | **Moyen** | ✅ Corrigé *(découvert pendant la correction)* |
| **P0-3b** | **Seuil d'échec inopérant à petit effectif** | **Majeur** | ✅ Corrigé *(découvert par un test)* |

### Résultats mesurés, avant / après

Ingestion du fichier complet (18 276 fiches) sur PostgreSQL 17 local :

| Indicateur | Avant | Après |
|---|---|---|
| Durée, régime permanent (cas quotidien) | ~91 380 allers-retours SQL, 18 276 commits | **3,0 s** |
| Durée, chargement à froid | non mesurable (échec probable) | **42,3 s**, 0 erreur |
| Mémoire (heap) | ~500 Mo projetés | **140 Mo** à froid, **39 Mo** en régime permanent |
| Fiches avec ≥ 1 risque rattaché | **0 %** | **100 %** (18 276) |
| Fiches avec ≥ 1 enseigne rattachée | **0 %** | 8 256 (~51 % de celles ayant un distributeur) |
| Valeurs risque en attente de triage | 320 | **3** |
| Fiches à date de fin future marquées closes | **237** | **0** |

---

## Détail des corrections

### P0-1 · Rappel en cours affiché comme clos ✅

`resoudreStatut` renvoyait `close` dès qu'une date de fin existait, sans la comparer à
aujourd'hui : 237 fiches dont la procédure court encore étaient présentées comme
terminées. Pour un service d'alerte grand public, c'est l'erreur qui va dans la
direction dangereuse.

`src/parsing/statut.ts` reçoit désormais une `dateObservation` et compare :

```ts
function statutSelonDateFin(dateFin: string, dateObservation: string): Statut {
  return dateFin < dateObservation ? "close" : "en_cours";
}
```

Comparaison **stricte** : une procédure se terminant aujourd'hui reste `en_cours`
jusqu'au lendemain (8 fiches concernées au moment de l'audit). On préfère annoncer
un rappel actif un jour de trop que l'inverse. La date reste exposée dans
`date_fin_procedure` — une clôture programmée est une information utile.

*Vérifié en base après ingestion complète : 238 fiches à date future, toutes `en_cours`.*

### P0-2 · Axes normalisés vides ✅

Il manquait deux livrables : un référentiel initial et un moyen de dépiler la file.

- **`src/seed/donnees.ts`** — 52 risques et 25 enseignes curés à la main à partir des
  valeurs réellement présentes, avec leurs alias. Appliqué par `pnpm run seed`,
  idempotent.
- **`src/triage/cli.ts`** — `pnpm run triage:list` (par fréquence décroissante) et
  `pnpm run triage:assign`, qui crée l'entité **explicitement** et retire la valeur de
  la file. La règle du piège n°5 est préservée : seule cette commande manuelle crée une
  entité, jamais l'ingestion.
- **Rattachement par inclusion** pour les enseignes (`src/alias/engine.ts`), qui capture
  les points de vente que l'alias exact ne peut pas énumérer (`"e.leclerc dieppe"`).
  Liste conservatrice : `"match"` et `"fresh"`, trop ambigus, restent en alias exact.

Résultat : **100 % des fiches ont au moins un risque rattaché**, 3 valeurs seulement
restant en triage — les fragments issus de découpages douteux côté source (`"porc"`,
`"sanglier"`, `"(ex : trichinella)"`), volontairement laissés là.

### P0-3 · Une fiche en erreur avorte le run ✅

Chaque fiche est traitée dans un `try/catch`, avec un compteur `nb_erreurs` persisté.
Le run n'échoue globalement que sur un faisceau d'échecs.

### P0-3b · Seuil d'échec inopérant à petit effectif ✅ *(découvert par un test)*

Le garde-fou écrit pour P0-3 utilisait un ratio seul (5 %). Le test d'intégration l'a
pris en défaut : sur un fichier de 2 fiches, une seule erreur fait 50 % et interrompt
le run — alors que c'est précisément le cas isolé qu'on voulait tolérer. Un ratio n'a
pas de sens à faible effectif. Correction : exiger **aussi** un plancher absolu.

```ts
if (nbErreurs >= SEUIL_ECHEC_ABSOLU && nbErreurs / nbFiches > SEUIL_ECHEC_RATIO) { … }
```

### P1-1 · Performance ✅

Trois changements combinés :

1. **`fiche.contenu_hash`** — le hash du dernier payload est recopié sur la fiche. L'état
   complet est chargé en **une** requête au démarrage, et la comparaison se fait en
   mémoire. Une fiche inchangée ne déclenche plus aucune requête.
2. **Opérations en masse** — `derniere_observation` et les disparitions sont écrites par
   lots de 5 000, au lieu d'un `UPDATE` par fiche.
3. **Moteur d'alias en mémoire** — les tables d'alias (petites par construction) sont
   chargées une fois ; la résolution devient synchrone. Le triage est accumulé en
   mémoire puis vidé en une passe groupée, au lieu d'un upsert par occurrence.

De ~91 380 allers-retours quotidiens à **3,0 s** de bout en bout.

### P1-4 · Mémoire ✅

`analyserFichesSource` est devenu un générateur, et surtout : le schéma Zod étant en
`.passthrough()` **sans aucune transformation**, sa sortie est structurellement
identique à son entrée. On valide donc avec Zod mais on réutilise l'objet d'origine au
lieu de conserver les deux. Mesuré : **140 Mo** à froid, **39 Mo** en régime permanent.

### P1-5 · Réapparition silencieuse ✅

Une fiche qui repasse de `presente_dans_source = false` à `true` incrémente
`nb_reapparues` et laisse un snapshot daté. Le snapshot peut donc porter un hash déjà vu :
c'est assumé — un snapshot est l'**observation** d'un contenu à un instant, et la
réapparition est un événement au même titre que la disparition.

### P1-6 · Verrou ✅

`pg_try_advisory_lock`, posé sur une **connexion dédiée** prise dans le pool et conservée
pour la durée du run : un verrou consultatif est lié à la session, or Drizzle emprunte
une connexion différente à chaque requête. C'est la raison pour laquelle `creerPool` et
`creerDb` sont désormais séparés.

### P2-8 · Séparateur `|` ignoré dans `risques_encourus` ✅ *(découvert pendant la correction)*

En construisant le seed à partir des données réelles, j'ai constaté que le champ combine
**deux** séparateurs : la virgule et la barre verticale (`"blessures|incendie"`, 111
occurrences ; `"étouffement|risque chimique"`, 40). Mon tokenizer ne gérait que la
virgule — 248 des 320 valeurs distinctes étaient en réalité des composés non découpés.

Contrairement au cas des distributeurs (voir plus bas), l'ajout est ici sans ambiguïté :

| | Avant | Après |
|---|---|---|
| Valeurs distinctes | 320 | **74** |
| Couverture des 35 premiers alias | 91,6 % | **96,4 %** |
| Couverture des 50 premiers alias | 94,5 % | **99,2 %** |

C'est ce qui rend possible le résultat de 100 % de fiches rattachées. **Cette analyse
initiale était donc incomplète sur ce point** : j'avais audité le tokenizer distributeurs
et conclu à tort que celui des risques était correct.

### Autres corrections

- **P1-2** — le chargement de `.env` est fait par le code (`chargerFichierEnv`), donc
  identique sous `tsx`, sous `node` et sous systemd, sans drapeau à l'appelant.
- **P1-3** — l'`UPDATE` de secours est lui-même protégé, et `ingestion_run.erreur`
  conserve message et pile.
- **P2-1** — la dérive est agrégée sur le run (`champs_inconnus` / `champs_disparus`,
  colonnes `text[]`) et journalisée une seule fois, non plus par fiche.
- **P2-2** — `marque.nb_fiches` est recalculé en fin de run, sur les fiches encore
  présentes dans la source.
- **P2-3** — tri par `id` (`bigserial`, strictement monotone) et index
  `(fiche_id, id DESC)`.
- **P2-4** — validation calendaire par reconstruction, factorisée dans
  `src/parsing/date-iso.ts`. Elle couvre **deux** chemins : le parsing français et les
  tokens de forme ISO d'`identification_produits`, qui pouvaient tous deux produire une
  date inexistante et faire échouer l'insertion.
- **P2-6** — `valeur_brute` passe en `text` sur `triage` et les trois tables d'alias
  (la marge n'était que de 5 caractères sur les distributeurs).
- **P2-7** — 11 tests d'intégration couvrant création, idempotence, correction
  silencieuse, disparition, réapparition, fiche invalide, seuil d'échec, dérive de
  schéma, non-création d'entité, cumul du triage et extraction GTIN. Plus 11 tests
  unitaires sur `hash` et `slug`. **Total : 77 tests.**
- **P3-1** — chemin rapide sans allocation quand il n'y a pas de dérive.
- **P3-2** — cache des catégories, résolues hors transaction pour rester valides même si
  la transaction d'une fiche échoue.
- **P3-4** — six valeurs génériques seedées (`tous distributeurs`, `gms`, `grossistes`,
  `pharmacies`, `détaillants`, `vente en ligne`).

---

## Points écartés volontairement

### P2-5 · `produit_rappele` réécrit intégralement ⏸️

**Pourquoi c'est écarté** : le correctif dépend d'une décision produit qui n'est pas
encore prise. Aujourd'hui, chaque modification de fiche supprime puis réinsère ses lignes
produit, ce qui rend les identifiants instables. Cela n'a aucune conséquence tant que rien
n'y fait référence — et le site, seul consommateur envisagé, n'existe pas encore.

Le corriger maintenant supposerait de choisir une clé de rapprochement stable
(`gtin_14` + `lot` ?) alors que 40 % des lignes n'ont pas de GTIN valide. Ce serait
concevoir contre une hypothèse plutôt que contre un besoin.

**À rouvrir si** : le site doit exposer des URL permanentes vers un produit rappelé, ou
si une fonctionnalité d'alerte doit suivre un produit précis dans le temps.

**Coût actuel** : nul en correction, faible en performance (32 547 lignes au total, et
seules les fiches modifiées sont réécrites — quelques dizaines par jour).

### P3-3 · Mot de passe en clair dans `.env` ⏸️

**Pourquoi c'est écarté** : il n'y a rien à corriger dans le code. `.env` est
correctement exclu par `.gitignore` (vérifié), et `.env.example` ne contient aucun
secret. C'est un point d'hygiène opérationnelle, pas un défaut logiciel.

**Ce qui vous revient** : le fichier existe en clair sur le disque de développement. À
garder en tête au moment de partager, sauvegarder ou synchroniser le répertoire de
travail. En production, `EnvironmentFile` systemd doit être en `0600` et appartenir à
l'utilisateur de service.

---

## Langue du code — tranché

Le brief demandait « commentaires en français, code en anglais ». Les identifiants sont
en réalité en français (`executerIngestion`, `resoudreStatut`, `tokeniserRisques`…),
écart introduit dès le départ. **Décision prise : on conserve le français**, pour éviter
un renommage massif sans effet fonctionnel. La convention effective du dépôt est donc :
commentaires et identifiants en français, noms de tables et de colonnes en français
également.

---

## Analyse de données : l'effort de curation

*(Section conservée de l'audit initial, actualisée après correction du tokenizer.)*

### Risques — résolu

Après prise en compte du séparateur `|` (P2-8), il ne reste que **74 valeurs distinctes**.
Le seed livré en couvre l'essentiel :

| Alias | Couverture |
|---|---|
| 20 | 86,9 % |
| 35 | 96,4 % |
| 50 | 99,2 % |
| **52 (livrés)** | **~100 % — 3 valeurs résiduelles en triage** |

### Marques — longue traîne inévitable

| Alias à créer | Couverture |
|---|---|
| 50 | 22,2 % |
| 250 | 40,7 % |
| 550 | 51,9 % |
| 2 049 | 74,9 % |

6 192 valeurs distinctes. Aucun seed n'est livré : curer les 550 marques ayant ≥ 5 fiches
plafonne à ~52 %. C'est un travail de fond à étaler via `pnpm run triage:list marque`,
qui les présente par fréquence décroissante — l'ordre de meilleur rendement.

### Enseignes — l'alias exact ne suffit pas

13 732 tokens distincts pour ~60 enseignes réelles, dont **77,4 % n'apparaissent qu'une
seule fois**. Le champ mélange enseignes, points de vente, adresses et prose :

```
"e.leclerc dieppe"
"hyper leclerc béziers - sas marandis"
"bretelle est - autoroute a9 - 34500 béziers"
"tel: 04.67.11.64.00 fax 04.67.11.64.20"
```

> **Hypothèse testée et réfutée.** J'ai supposé que le tokenizer sous-découpait, sur la
> foi du cas réel `"auchan - systeme u - cora - carrefour - itm - e.leclerc - monoprix"`
> qui reste un seul token. Mesure faite : ajouter `" - "`, `";"` et `"/"` aux séparateurs
> **dégrade** le résultat — 14 810 valeurs distinctes au lieu de 13 732 — car le tiret
> sert aussi à l'intérieur de noms légitimes (`"l'oasis - épicerie & drive b!o"`). Seuls
> 730 tokens (2,6 % des occurrences) sont des composés mal découpés. **Le tokenizer
> distributeurs n'a donc pas été modifié.**

C'est ce qui a motivé le rattachement par inclusion, qui atteint ~51 % des fiches
pourvues d'un distributeur avec seulement 21 motifs. Le reste relève du triage manuel,
et une partie (adresses, téléphones) n'a tout simplement pas vocation à devenir une
enseigne.

---

## Ce qui était solide et l'est resté

Vérifié à nouveau après refonte, sur le fichier complet :

- **Validateur GTIN** — 22 534 codes valides sur 25 346 candidats (88,9 %), identique à
  la mesure indépendante faite hors du code.
- **Classification de tokens** — 0 exception sur 18 276 fiches, 32 547 lignes produit.
- **Append-only et non-suppression** — 18 276 snapshots pour 18 276 fiches au premier
  run, aucun `DELETE` sur `fiche` ni `fiche_snapshot` dans tout le code.
- **Tokenizer de risques sensible aux parenthèses** — `"inertes (verre, métal,
  plastique…)"` reste un token unique, y compris après l'ajout du séparateur `|`.
- **Bascule dev/prod par `DATABASE_URL` seule** — inchangée, aucune détection
  d'environnement.

---

## Historisation : la limite comblée

L'audit relevait que **les disparitions ne laissaient aucune trace horodatée** : seul le
dernier épisode était reconstituable, via `derniere_observation`. Une fiche disparue,
revenue, puis redisparue perdait sa séquence.

La table **`evenement_fiche`** (append-only, comme `fiche_snapshot`) enregistre désormais
les transitions : `creation`, `modification`, `disparition`, `reapparition`. Elle porte
`ingestion_run_id`, `survenu_a` et un `snapshot_id` — renseigné pour les trois types qui
écrivent un snapshot, nul pour `disparition`, une absence n'ayant pas de contenu.

**Pourquoi maintenant plutôt que plus tard** : une disparition non enregistrée le jour où
elle survient est définitivement perdue, puisque rien dans le fichier source ne permet de
la reconstituer — la fiche en est justement absente. Chaque jour d'exécution sans cette
table était une perte sèche sur l'actif même du projet. Coût mesuré : **~140 Ko/an**
(18 276 lignes au socle initial, puis ~299 nouvelles/mois).

Elle rend également possible, côté API, l'accès qui distingue réellement ce service :
*« qu'est-ce qui a changé depuis tel horodatage ? »* — un parcours d'index sur
`survenu_a`, là où data.gouv.fr impose de retélécharger 45 Mo par jour.

Deux garanties vérifiées par les tests : un run sans changement ne produit **aucun**
événement (le chemin rapide n'est pas contourné), et les mises à jour de disparition sont
enveloppées avec leurs événements dans une même transaction, pour qu'ils ne puissent pas
diverger de l'état des fiches.

## Vues matérialisées : différées volontairement ⏸️

Les métriques historiques (fréquence de révision, délai avant correction, épisodes de
disparition) calculent sur un historique **qui n'existe pas encore** : au premier run il y
a exactement un snapshot par fiche et zéro correction observée. Elles renverraient des
résultats vides pendant des mois.

Contrairement à la table d'événements, **les différer n'entraîne aucune perte** : elles se
dérivent de données déjà stockées, donc s'ajoutent à tout moment avec effet rétroactif
complet.

Quant aux agrégats de façade (rappels par catégorie, par risque, par mois), ils portent
sur 18 276 lignes — PostgreSQL les calcule en millisecondes. Les précalculer ajouterait un
chemin de rafraîchissement, donc un risque de désynchronisation, pour un gain nul : c'est
exactement le défaut relevé en P2-2.

**Critères de réouverture** : au moins 6 mois d'historique accumulé, ou un temps
d'agrégation mesuré au-delà de ~200 ms. Employer alors des **vues matérialisées**
rafraîchies en fin de run plutôt que des tables entretenues à la main — une vue ne peut
pas diverger de sa source.

## Qualité de donnée : deux constats supplémentaires

- **Sentinelle `9999-12-31`** (fiche `2024-07-0212`) : la source l'emploie pour « pas de
  fin prévue ». Elle est désormais neutralisée en `null` — le statut reste `en_cours`
  (comportement inchangé) mais l'API n'exposera pas « fin prévue le 31/12/9999 », et les
  futures métriques de durée ne seront pas corrompues. Le payload brut du snapshot
  conserve la valeur d'origine.
- **230 fiches (1,7 %) dont la date de fin précède la publication** — par exemple
  `2021-04-0043`, publiée le 07/06/2021 pour une fin au 19/04/2021. **Non corrigé
  volontairement** : ce sont les données de la source, les réécrire serait falsifier. À
  signaler côté API, et à exclure explicitement de tout calcul de durée.

## Reste à faire

Rien de bloquant. Par ordre de valeur :

1. **Curer les marques** via `pnpm run triage:list marque` — c'est le dernier axe vide,
   et le seul travail réellement manuel qui subsiste.
2. **Compléter les enseignes** au fil des remontées de triage.
3. **Rouvrir les vues matérialisées** une fois l'historique constitué (critères ci-dessus).
4. **Rouvrir P2-5** si le site a besoin d'identifiants produit stables.

*(La langue du code a été tranchée : les identifiants restent en français.)*
