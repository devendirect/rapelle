import { and, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import type { Pool, PoolClient } from "pg";
import { chargerMoteurAlias, noterTriage, viderFileTriage, type MoteurAlias } from "../alias/engine.ts";
import { resoudreEnseignes } from "../alias/enseigne.ts";
import { resoudreMarque } from "../alias/marque.ts";
import { resoudreRisques } from "../alias/risque.ts";
import type { Db } from "../db/client.ts";
import {
  categorie,
  evenementFiche,
  fiche,
  ficheDepartement,
  ficheEnseigne,
  ficheRisque,
  ficheSnapshot,
  ingestionRun,
  marque,
  produitRappele,
  sousCategorie,
} from "../db/schema/index.ts";
import { analyserIdentificationProduits } from "../parsing/identification-produits.ts";
import { analyserLot } from "../parsing/lot.ts";
import { analyserZoneVente, type ZoneVente } from "../parsing/zone-vente.ts";
import { analyserFichesSource, telechargerFichierSource } from "../source/fetch.ts";
import type { RappelConsoFiche } from "../source/schema.ts";
import { deriverEtatFiche } from "./deriver-fiche.ts";
import { hasherPayload } from "./hash.ts";
import { slugifier } from "./slug.ts";

export interface OptionsIngestion {
  db: Db;
  pool: Pool;
  urlSource: string;
}

export interface ResultatIngestion {
  runId: number;
  nbNouvelles: number;
  nbModifiees: number;
  nbDisparues: number;
  nbReapparues: number;
  nbErreurs: number;
  /** Fiches au contenu inchangé, redérivées parce que les règles ont changé. */
  nbRederivees: number;
  /** Rappels passés de « en cours » à « clos » parce que leur date de fin est échue. */
  nbCloses: number;
}

// Identifiant arbitraire mais stable du verrou consultatif d'ingestion.
const CLE_VERROU_INGESTION = 4711;
// Au-delà, un problème systémique est plus probable qu'une fiche isolée.
// Le ratio seul ne suffit pas : sur un fichier de deux fiches, une seule
// erreur ferait 50 %. On exige donc aussi un nombre absolu d'échecs, pour que
// le garde-fou ne se déclenche que sur un volume significatif.
const SEUIL_ECHEC_RATIO = 0.05;
const SEUIL_ECHEC_ABSOLU = 20;
const TAILLE_LOT_MISE_A_JOUR = 5000;

/** État courant d'une fiche déjà connue, chargé en une passe au démarrage. */
interface EtatConnu {
  id: number;
  numeroFiche: string;
  contenuHash: string;
  presenteDansSource: boolean;
  aUneDateDeFin: boolean;
  empreinteDerivation: string;
}

// ---------------------------------------------------------------- verrou

// systemd empêche deux démarrages de la même unité, mais rien n'empêche une
// exécution manuelle de chevaucher celle du timer. Le verrou est posé sur une
// connexion dédiée : un verrou consultatif est lié à la session, or Drizzle
// emprunte une connexion différente à chaque requête.
async function acquerirVerrou(pool: Pool): Promise<PoolClient | null> {
  const client = await pool.connect();
  try {
    const { rows } = await client.query<{ obtenu: boolean }>(
      "SELECT pg_try_advisory_lock($1) AS obtenu",
      [CLE_VERROU_INGESTION],
    );
    if (rows[0]?.obtenu) return client;
  } catch (erreur) {
    client.release();
    throw erreur;
  }
  client.release();
  return null;
}

async function libererVerrou(client: PoolClient): Promise<void> {
  try {
    await client.query("SELECT pg_advisory_unlock($1)", [CLE_VERROU_INGESTION]);
  } finally {
    client.release();
  }
}

// ------------------------------------------------------------ référentiels

// Le référentiel catégorie/sous-catégorie est propre et minuscule (10 et 57
// valeurs) : un cache évite un upsert par fiche. Résolu sur la connexion
// racine et non dans la transaction de la fiche, pour que le cache reste
// valide même si cette transaction échoue ensuite.
interface CacheReferentiel {
  categories: Map<string, number>;
  sousCategories: Map<string, number>;
}

async function resoudreCategorie(db: Db, cache: CacheReferentiel, nom: string): Promise<number> {
  const enCache = cache.categories.get(nom);
  if (enCache !== undefined) return enCache;

  const [ligne] = await db
    .insert(categorie)
    .values({ nom, slug: slugifier(nom) })
    .onConflictDoUpdate({ target: categorie.slug, set: { nom } })
    .returning({ id: categorie.id });

  cache.categories.set(nom, ligne!.id);
  return ligne!.id;
}

async function resoudreSousCategorie(
  db: Db,
  cache: CacheReferentiel,
  categorieId: number,
  nom: string,
): Promise<number> {
  const enCache = cache.sousCategories.get(nom);
  if (enCache !== undefined) return enCache;

  const [ligne] = await db
    .insert(sousCategorie)
    .values({ categorieId, nom, slug: slugifier(nom) })
    .onConflictDoUpdate({ target: sousCategorie.slug, set: { nom, categorieId } })
    .returning({ id: sousCategorie.id });

  cache.sousCategories.set(nom, ligne!.id);
  return ligne!.id;
}

// --------------------------------------------------------- tables dérivées

// produit_rappele / fiche_enseigne / fiche_risque décrivent l'état courant
// (l'historique est dans fiche_snapshot) : on les remplace intégralement
// plutôt que de calculer un différentiel.
async function remplacerProduitsRappeles(db: Db, ficheId: number, tokens: readonly string[]): Promise<void> {
  await db.delete(produitRappele).where(eq(produitRappele.ficheId, ficheId));
  const produits = analyserIdentificationProduits(tokens);
  if (produits.length === 0) return;
  await db.insert(produitRappele).values(
    produits.map((p) => {
      // Sans lot, une référence datée (période de fabrication d'un véhicule)
      // en tient lieu.
      const lot = analyserLot(p.lot ?? (p.reference && /\d/.test(p.reference) ? p.reference : null));
      return {
        ficheId,
        ...p,
        typeLot: lot.type,
        lotMotifs: lot.motifs.length > 0 ? lot.motifs : null,
        periodeDebut: lot.periodeDebut,
        periodeFin: lot.periodeFin,
        gtinMagasin: p.gtin14 !== null && p.gtin14.slice(1).startsWith("2"),
      };
    }),
  );
}

async function remplacerEnseignes(db: Db, moteur: MoteurAlias, ficheId: number, texte: string | null): Promise<void> {
  await db.delete(ficheEnseigne).where(eq(ficheEnseigne.ficheId, ficheId));
  const enseignes = resoudreEnseignes(moteur, texte);
  if (enseignes.length === 0) return;
  await db.insert(ficheEnseigne).values(
    enseignes.map((e) => ({
      ficheId,
      enseigneId: e.enseigneId,
      pointsDeVente: e.pointsDeVente.length > 0 ? e.pointsDeVente : null,
    })),
  );
}

async function remplacerDepartements(db: Db, ficheId: number, zone: ZoneVente): Promise<void> {
  await db.delete(ficheDepartement).where(eq(ficheDepartement.ficheId, ficheId));
  if (zone.departements.length === 0) return;
  await db
    .insert(ficheDepartement)
    .values(
      zone.departements.map((departementCode) => ({ ficheId, departementCode, parRegion: zone.parRegion.includes(departementCode) })),
    );
}

async function remplacerRisques(db: Db, moteur: MoteurAlias, ficheId: number, texte: string | null): Promise<void> {
  await db.delete(ficheRisque).where(eq(ficheRisque.ficheId, ficheId));
  const ids = resoudreRisques(moteur, texte);
  if (ids.length === 0) return;
  await db.insert(ficheRisque).values(ids.map((risqueId) => ({ ficheId, risqueId })));
}

// ------------------------------------------------------- traitement fiche

interface ContexteTraitement {
  db: Db;
  runId: number;
  moteur: MoteurAlias;
  cache: CacheReferentiel;
  maintenant: Date;
}

/**
 * Écrit une fiche nouvelle, modifiée ou réapparue (mode "ecriture"), ou
 * redérive une fiche au contenu inchangé dont les règles de dérivation ont
 * évolué (mode "rederivation" : ni snapshot ni événement, la source n'a pas
 * bougé). Les fiches inchangées et à jour ne passent jamais ici.
 */
async function ecrireFiche(
  ctx: ContexteTraitement,
  source: RappelConsoFiche,
  payload: Record<string, unknown>,
  hash: string,
  connue: EtatConnu | undefined,
  mode: "ecriture" | "rederivation" = "ecriture",
): Promise<void> {
  const { db, moteur, cache, maintenant, runId } = ctx;

  // Les référentiels sont résolus hors transaction : ce sont des données de
  // référence partagées, dont la création ne doit pas être annulée par
  // l'échec d'une fiche particulière.
  const categorieId = await resoudreCategorie(db, cache, source.categorie_produit);
  const sousCategorieId = await resoudreSousCategorie(db, cache, categorieId, source.sous_categorie_produit);
  const marqueId = resoudreMarque(moteur, source.marque_produit);
  const zone = analyserZoneVente(source.zone_geographique_de_vente, moteur.zones);
  for (const fragment of zone.nonReconnus) noterTriage(moteur, "zone", fragment);

  const etat = deriverEtatFiche(source, {
    presenteDansSource: true,
    categorieId,
    sousCategorieId,
    marqueId,
    maintenant,
    contenuHash: hash,
    zone,
    empreinteDerivation: moteur.empreinte,
  });

  await db.transaction(async (tx) => {
    let ficheId: number;
    if (connue) {
      await tx.update(fiche).set({ ...etat, updatedAt: maintenant }).where(eq(fiche.id, connue.id));
      ficheId = connue.id;
    } else {
      const [creee] = await tx.insert(fiche).values(etat).returning({ id: fiche.id });
      ficheId = creee!.id;
    }

    await remplacerProduitsRappeles(tx, ficheId, source.identification_produits);
    await remplacerEnseignes(tx, moteur, ficheId, source.distributeurs);
    await remplacerRisques(tx, moteur, ficheId, source.risques_encourus);
    await remplacerDepartements(tx, ficheId, zone);

    if (mode === "rederivation") return;

    const [snapshot] = await tx
      .insert(ficheSnapshot)
      .values({
        ficheId,
        numeroVersion: source.numero_version,
        contenuHash: hash,
        payload,
        ingestionRunId: runId,
      })
      .returning({ id: ficheSnapshot.id });

    // Une fiche revenue *avec* un contenu modifié produit deux événements,
    // ce qui est cohérent avec les compteurs du run (nbModifiees et
    // nbReapparues s'incrémentent tous deux dans ce cas).
    const types: Array<"creation" | "modification" | "reapparition"> = [];
    if (!connue) types.push("creation");
    else {
      if (connue.contenuHash !== hash) types.push("modification");
      if (!connue.presenteDansSource) types.push("reapparition");
    }

    if (types.length > 0) {
      await tx.insert(evenementFiche).values(
        types.map((type) => ({
          ficheId,
          type,
          ingestionRunId: runId,
          snapshotId: snapshot!.id,
          survenuA: maintenant,
        })),
      );
    }
  });
}

// ------------------------------------------------------ opérations en masse

async function marquerObservees(db: Db, ids: readonly number[], maintenant: Date): Promise<void> {
  for (let i = 0; i < ids.length; i += TAILLE_LOT_MISE_A_JOUR) {
    await db
      .update(fiche)
      .set({ derniereObservation: maintenant })
      .where(inArray(fiche.id, ids.slice(i, i + TAILLE_LOT_MISE_A_JOUR)));
  }
}

// Piège n°3 : jamais de DELETE. Une fiche qui avait déjà une date de fin
// conserve son statut (sa disparition n'infirme pas cette date) ; les autres
// passent en 'inconnu' — on ne peut plus savoir si elles se sont closes.
//
// L'ensemble tient dans une transaction : l'état des fiches et les événements
// correspondants ne doivent pas pouvoir diverger. Les événements de
// disparition n'ont pas de snapshot associé — une absence n'a pas de contenu.
async function marquerDisparues(
  db: Db,
  disparues: readonly EtatConnu[],
  runId: number,
  maintenant: Date,
): Promise<void> {
  if (disparues.length === 0) return;

  const avecDateDeFin = disparues.filter((f) => f.aUneDateDeFin).map((f) => f.id);
  const sansDateDeFin = disparues.filter((f) => !f.aUneDateDeFin).map((f) => f.id);

  await db.transaction(async (tx) => {
    for (const [ids, champs] of [
      [avecDateDeFin, { presenteDansSource: false, updatedAt: maintenant }],
      [sansDateDeFin, { presenteDansSource: false, statut: "inconnu" as const, updatedAt: maintenant }],
    ] as const) {
      for (let i = 0; i < ids.length; i += TAILLE_LOT_MISE_A_JOUR) {
        await tx.update(fiche).set(champs).where(inArray(fiche.id, ids.slice(i, i + TAILLE_LOT_MISE_A_JOUR)));
      }
    }

    for (let i = 0; i < disparues.length; i += TAILLE_LOT_MISE_A_JOUR) {
      await tx.insert(evenementFiche).values(
        disparues.slice(i, i + TAILLE_LOT_MISE_A_JOUR).map((f) => ({
          ficheId: f.id,
          type: "disparition" as const,
          ingestionRunId: runId,
          survenuA: maintenant,
        })),
      );
    }
  });
}

// Le statut se dérive d'une date de fin comparée au jour d'observation : il
// change donc avec le temps, sans que la fiche source ne bouge. Le chemin
// rapide ne recalculant rien, sans cette passe un rappel échu restait
// « en cours » indéfiniment. Comparaison stricte, comme resoudreStatut : le
// jour de fin lui-même est encore « en cours ».
async function cloreRappelsEchus(db: Db, maintenant: Date): Promise<number> {
  const aujourdhui = maintenant.toISOString().slice(0, 10);
  const closes = await db
    .update(fiche)
    .set({ statut: "close", updatedAt: maintenant })
    .where(and(eq(fiche.statut, "en_cours"), isNotNull(fiche.dateFinProcedure), lt(fiche.dateFinProcedure, aujourdhui)))
    .returning({ id: fiche.id });
  return closes.length;
}

// Compteur dénormalisé, recalculé en fin de run plutôt que maintenu au fil de
// l'eau : la table marque est petite et le calcul exact évite toute dérive.
// Ne comptabilise que les fiches encore présentes dans la source.
async function recalculerCompteursMarque(db: Db): Promise<void> {
  await db.update(marque).set({
    nbFiches: sql`(
      SELECT count(*) FROM ${fiche}
      WHERE ${fiche.marqueId} = ${marque.id} AND ${fiche.presenteDansSource}
    )`,
  });
}

// ------------------------------------------------------------ orchestration

export async function executerIngestion({ db, pool, urlSource }: OptionsIngestion): Promise<ResultatIngestion> {
  const verrou = await acquerirVerrou(pool);
  if (!verrou) {
    throw new Error("Une ingestion est déjà en cours (verrou consultatif non obtenu)");
  }

  const [run] = await db.insert(ingestionRun).values({ demarreA: new Date() }).returning({ id: ingestionRun.id });
  const runId = run!.id;

  let nbNouvelles = 0;
  let nbModifiees = 0;
  let nbDisparues = 0;
  let nbReapparues = 0;
  let nbErreurs = 0;
  let nbRederivees = 0;
  let nbCloses = 0;

  try {
    const brut = await telechargerFichierSource(urlSource);
    const donnees: unknown = JSON.parse(brut.toString("utf8"));

    const [connues, moteur] = await Promise.all([
      db
        .select({
          id: fiche.id,
          numeroFiche: fiche.numeroFiche,
          contenuHash: fiche.contenuHash,
          presenteDansSource: fiche.presenteDansSource,
          aUneDateDeFin: sql<boolean>`${fiche.dateFinProcedure} IS NOT NULL`,
          empreinteDerivation: fiche.empreinteDerivation,
        })
        .from(fiche),
      chargerMoteurAlias(db),
    ]);

    const parNumeroFiche = new Map<string, EtatConnu>(connues.map((f) => [f.numeroFiche, f]));
    const cache: CacheReferentiel = { categories: new Map(), sousCategories: new Map() };
    const maintenant = new Date();
    const ctx: ContexteTraitement = { db, runId, moteur, cache, maintenant };

    const vues = new Set<string>();
    const inchangees: number[] = [];
    const champsInconnus = new Set<string>();
    const champsDisparus = new Set<string>();
    let nbFiches = 0;

    for (const resultat of analyserFichesSource(donnees)) {
      nbFiches++;

      if (!resultat.fiche) {
        // Piège n°6 : une fiche invalide est écartée, jamais bloquante. Son
        // payload brut reste consultable dans le fichier source d'origine.
        nbErreurs++;
        console.warn(`[ingestion] fiche invalide écartée (id=${resultat.payload["id"]}) : ${resultat.erreur}`);
        continue;
      }

      // La dérive est agrégée sur le run et non journalisée par fiche : un
      // champ ajouté par la source produisait 18 276 lignes identiques.
      for (const champ of resultat.derive.champsInconnus) champsInconnus.add(champ);
      for (const champ of resultat.derive.champsDisparus) champsDisparus.add(champ);

      const source = resultat.fiche;
      vues.add(source.numero_fiche);

      const hash = hasherPayload(resultat.payload);
      const connue = parNumeroFiche.get(source.numero_fiche);

      const contenuInchange = connue !== undefined && connue.contenuHash === hash && connue.presenteDansSource;

      // Chemin rapide : contenu identique, fiche présente, règles inchangées.
      // Aucune requête ici — l'observation est enregistrée en masse en fin de run.
      if (connue && contenuInchange && connue.empreinteDerivation === moteur.empreinte) {
        inchangees.push(connue.id);
        continue;
      }

      if (contenuInchange) {
        try {
          await ecrireFiche(ctx, source, resultat.payload, hash, connue, "rederivation");
          nbRederivees++;
        } catch (erreur) {
          nbErreurs++;
          console.error(`[ingestion] échec de redérivation sur la fiche ${source.numero_fiche} :`, erreur);
        }
        continue;
      }

      try {
        await ecrireFiche(ctx, source, resultat.payload, hash, connue);
        if (!connue) nbNouvelles++;
        else {
          if (connue.contenuHash !== hash) nbModifiees++;
          // Une réapparition est un événement au même titre qu'une
          // disparition : elle est comptée et laisse un snapshot daté.
          if (!connue.presenteDansSource) nbReapparues++;
        }
      } catch (erreur) {
        // P0-3 : une fiche en échec ne doit pas emporter le run entier.
        nbErreurs++;
        console.error(`[ingestion] échec sur la fiche ${source.numero_fiche} :`, erreur);
      }
    }

    if (nbErreurs >= SEUIL_ECHEC_ABSOLU && nbErreurs / nbFiches > SEUIL_ECHEC_RATIO) {
      throw new Error(
        `Trop de fiches en échec (${nbErreurs}/${nbFiches}) : problème systémique probable, run interrompu`,
      );
    }

    await marquerObservees(db, inchangees, maintenant);

    const disparues = connues.filter((f) => f.presenteDansSource && !vues.has(f.numeroFiche));
    await marquerDisparues(db, disparues, runId, maintenant);
    nbDisparues = disparues.length;

    nbCloses = await cloreRappelsEchus(db, maintenant);
    // Aucune fiche passée par le chemin rapide : le décompte de la file est complet.
    await viderFileTriage(db, moteur, inchangees.length === 0);
    await recalculerCompteursMarque(db);

    if (champsInconnus.size > 0 || champsDisparus.size > 0) {
      console.warn(
        `[ingestion] dérive de schéma — inconnus: [${[...champsInconnus].join(", ")}], disparus: [${[...champsDisparus].join(", ")}]`,
      );
    }

    await db
      .update(ingestionRun)
      .set({
        termineA: new Date(),
        statut: "succes",
        nbNouvelles,
        nbModifiees,
        nbDisparues,
        nbReapparues,
        nbErreurs,
        nbRederivees,
        nbCloses,
        champsInconnus: champsInconnus.size > 0 ? [...champsInconnus] : null,
        champsDisparus: champsDisparus.size > 0 ? [...champsDisparus] : null,
      })
      .where(eq(ingestionRun.id, runId));
  } catch (erreur) {
    // Cette mise à jour peut échouer à son tour (base injoignable, par
    // exemple) : on ne doit jamais laisser cet échec masquer la cause réelle.
    try {
      await db
        .update(ingestionRun)
        .set({
          termineA: new Date(),
          statut: "echec",
          nbNouvelles,
          nbModifiees,
          nbDisparues,
          nbReapparues,
          nbErreurs,
          erreur: erreur instanceof Error ? `${erreur.message}\n${erreur.stack ?? ""}`.trim() : String(erreur),
        })
        .where(eq(ingestionRun.id, runId));
    } catch (erreurSecondaire) {
      console.error("[ingestion] impossible d'enregistrer l'échec du run :", erreurSecondaire);
    }
    throw erreur;
  } finally {
    await libererVerrou(verrou);
  }

  return { runId, nbNouvelles, nbModifiees, nbDisparues, nbReapparues, nbErreurs, nbRederivees, nbCloses };
}
