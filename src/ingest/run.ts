import { desc, eq } from "drizzle-orm";
import { resoudreEnseignes } from "../alias/enseigne";
import { resoudreMarque } from "../alias/marque";
import { resoudreRisques } from "../alias/risque";
import type { Db } from "../db/client";
import {
  categorie,
  fiche,
  ficheEnseigne,
  ficheRisque,
  ficheSnapshot,
  ingestionRun,
  produitRappele,
  sousCategorie,
} from "../db/schema";
import { analyserIdentificationProduits } from "../parsing/identification-produits";
import { analyserFichesSource, telechargerFichierSource } from "../source/fetch";
import type { RappelConsoFiche } from "../source/schema";
import { deriverEtatFiche } from "./deriver-fiche";
import { hasherPayload } from "./hash";
import { slugifier } from "./slug";

export interface OptionsIngestion {
  db: Db;
  urlSource: string;
}

export interface ResultatIngestion {
  runId: number;
  nbNouvelles: number;
  nbModifiees: number;
  nbDisparues: number;
}

// Référentiel propre (10 catégories / 57 sous-catégories, cf. point 9 du
// plan) : rattachement direct par upsert sur slug, sans alias ni triage.
async function resoudreCategorie(db: Db, nom: string): Promise<number> {
  const [ligne] = await db
    .insert(categorie)
    .values({ nom, slug: slugifier(nom) })
    .onConflictDoUpdate({ target: categorie.slug, set: { nom } })
    .returning({ id: categorie.id });
  return ligne!.id;
}

async function resoudreSousCategorie(db: Db, categorieId: number, nom: string): Promise<number> {
  const [ligne] = await db
    .insert(sousCategorie)
    .values({ categorieId, nom, slug: slugifier(nom) })
    .onConflictDoUpdate({ target: sousCategorie.slug, set: { nom, categorieId } })
    .returning({ id: sousCategorie.id });
  return ligne!.id;
}

// produit_rappele / fiche_enseigne / fiche_risque sont de l'état dérivé
// courant (pas de l'historique — voir fiche_snapshot pour ça) : on les
// remplace intégralement à chaque changement plutôt que de les diffing.
async function remplacerProduitsRappeles(db: Db, ficheId: number, tokens: readonly string[]): Promise<void> {
  await db.delete(produitRappele).where(eq(produitRappele.ficheId, ficheId));
  const produits = analyserIdentificationProduits(tokens);
  if (produits.length === 0) return;
  await db.insert(produitRappele).values(
    produits.map((p) => ({
      ficheId,
      gtinBrut: p.gtinBrut,
      gtin14: p.gtin14,
      gtinValide: p.gtinValide,
      lot: p.lot,
      dateLimite: p.dateLimite,
      typeDate: p.typeDate,
    })),
  );
}

async function remplacerEnseignes(db: Db, ficheId: number, texteDistributeurs: string | null): Promise<void> {
  await db.delete(ficheEnseigne).where(eq(ficheEnseigne.ficheId, ficheId));
  const ids = [...new Set(await resoudreEnseignes(db, texteDistributeurs))];
  if (ids.length === 0) return;
  await db.insert(ficheEnseigne).values(ids.map((enseigneId) => ({ ficheId, enseigneId })));
}

async function remplacerRisques(db: Db, ficheId: number, texteRisques: string | null): Promise<void> {
  await db.delete(ficheRisque).where(eq(ficheRisque.ficheId, ficheId));
  const ids = [...new Set(await resoudreRisques(db, texteRisques))];
  if (ids.length === 0) return;
  await db.insert(ficheRisque).values(ids.map((risqueId) => ({ ficheId, risqueId })));
}

interface TraitementFiche {
  estNouvelle: boolean;
  estModifiee: boolean;
}

// Algorithme d'ingestion (étapes 2-4 du plan), pour une fiche du fichier
// source. Chaque fiche est traitée dans sa propre transaction : en cas
// d'échec à mi-parcours, ni l'état courant ni les tables dérivées ne
// restent partiellement écrits (idempotence à la reprise).
async function traiterFiche(
  db: Db,
  runId: number,
  source: RappelConsoFiche,
  payload: Record<string, unknown>,
): Promise<TraitementFiche> {
  return db.transaction(async (tx) => {
    const hash = hasherPayload(payload);
    const maintenant = new Date();

    const [existante] = await tx.select().from(fiche).where(eq(fiche.numeroFiche, source.numero_fiche)).limit(1);

    if (existante) {
      const [dernierSnapshot] = await tx
        .select({ contenuHash: ficheSnapshot.contenuHash })
        .from(ficheSnapshot)
        .where(eq(ficheSnapshot.ficheId, existante.id))
        .orderBy(desc(ficheSnapshot.observeA))
        .limit(1);

      const hashInchange = dernierSnapshot?.contenuHash === hash;

      // Hash inchangé et la fiche était déjà marquée présente : rien à
      // recalculer, on ne touche que le marqueur d'observation (étape 3).
      if (hashInchange && existante.presenteDansSource) {
        await tx.update(fiche).set({ derniereObservation: maintenant }).where(eq(fiche.id, existante.id));
        return { estNouvelle: false, estModifiee: false };
      }

      const categorieId = await resoudreCategorie(tx, source.categorie_produit);
      const sousCategorieId = await resoudreSousCategorie(tx, categorieId, source.sous_categorie_produit);
      const marqueId = await resoudreMarque(tx, source.marque_produit);
      const etat = deriverEtatFiche(source, {
        presenteDansSource: true,
        categorieId,
        sousCategorieId,
        marqueId,
        maintenant,
      });

      await tx.update(fiche).set({ ...etat, updatedAt: maintenant }).where(eq(fiche.id, existante.id));

      if (!hashInchange) {
        await tx.insert(ficheSnapshot).values({
          ficheId: existante.id,
          numeroVersion: source.numero_version,
          contenuHash: hash,
          payload,
          ingestionRunId: runId,
        });
      }

      await remplacerProduitsRappeles(tx, existante.id, source.identification_produits);
      await remplacerEnseignes(tx, existante.id, source.distributeurs);
      await remplacerRisques(tx, existante.id, source.risques_encourus);

      return { estNouvelle: false, estModifiee: !hashInchange };
    }

    // Étape 4 : nouvelle fiche.
    const categorieId = await resoudreCategorie(tx, source.categorie_produit);
    const sousCategorieId = await resoudreSousCategorie(tx, categorieId, source.sous_categorie_produit);
    const marqueId = await resoudreMarque(tx, source.marque_produit);
    const etat = deriverEtatFiche(source, {
      presenteDansSource: true,
      categorieId,
      sousCategorieId,
      marqueId,
      maintenant,
    });

    const [creee] = await tx.insert(fiche).values(etat).returning({ id: fiche.id });
    await tx.insert(ficheSnapshot).values({
      ficheId: creee!.id,
      numeroVersion: source.numero_version,
      contenuHash: hash,
      payload,
      ingestionRunId: runId,
    });

    await remplacerProduitsRappeles(tx, creee!.id, source.identification_produits);
    await remplacerEnseignes(tx, creee!.id, source.distributeurs);
    await remplacerRisques(tx, creee!.id, source.risques_encourus);

    return { estNouvelle: true, estModifiee: false };
  });
}

// Étape 5 du plan : toute fiche connue en base, marquée présente, mais
// absente du fichier de cette exécution. Jamais de DELETE (piège n°3).
async function marquerFichesDisparues(db: Db, numerosFichesVus: ReadonlySet<string>, maintenant: Date): Promise<number> {
  const presentesEnBase = await db
    .select({ id: fiche.id, numeroFiche: fiche.numeroFiche, dateFinProcedure: fiche.dateFinProcedure, statut: fiche.statut })
    .from(fiche)
    .where(eq(fiche.presenteDansSource, true));

  const disparues = presentesEnBase.filter((f) => !numerosFichesVus.has(f.numeroFiche));

  for (const f of disparues) {
    await db
      .update(fiche)
      .set({
        presenteDansSource: false,
        // Si la fiche avait déjà une date de fin résolue, sa disparition ne
        // change rien à ce fait. Sinon, on ne peut plus savoir si elle
        // s'est close silencieusement -> statut 'inconnu'.
        statut: f.dateFinProcedure ? f.statut : "inconnu",
        updatedAt: maintenant,
      })
      .where(eq(fiche.id, f.id));
  }

  return disparues.length;
}

// Point d'entrée : orchestre les étapes 1 à 7 de l'algorithme d'ingestion.
export async function executerIngestion({ db, urlSource }: OptionsIngestion): Promise<ResultatIngestion> {
  const [run] = await db.insert(ingestionRun).values({ demarreA: new Date() }).returning({ id: ingestionRun.id });
  const runId = run!.id;

  let nbNouvelles = 0;
  let nbModifiees = 0;
  let nbDisparues = 0;

  try {
    const brut = await telechargerFichierSource(urlSource);
    const donnees = JSON.parse(brut.toString("utf8"));
    const resultats = analyserFichesSource(donnees);

    const numerosFichesVus = new Set<string>();

    for (const resultat of resultats) {
      if (!resultat.fiche) {
        // Piège n°6 : une fiche qui échoue la validation Zod est journalisée
        // (le payload brut reste malgré tout disponible dans `resultat`)
        // mais n'interrompt jamais le run.
        console.warn(`[ingestion] fiche invalide ignorée (id=${resultat.payload["id"]}) : ${resultat.erreur}`);
        continue;
      }
      if (resultat.derive.champsInconnus.length > 0 || resultat.derive.champsDisparus.length > 0) {
        console.warn(
          `[ingestion] dérive de schéma détectée sur ${resultat.fiche.numero_fiche} — inconnus: ${resultat.derive.champsInconnus.join(", ")}, disparus: ${resultat.derive.champsDisparus.join(", ")}`,
        );
      }

      numerosFichesVus.add(resultat.fiche.numero_fiche);
      const { estNouvelle, estModifiee } = await traiterFiche(db, runId, resultat.fiche, resultat.payload);
      if (estNouvelle) nbNouvelles++;
      if (estModifiee) nbModifiees++;
    }

    nbDisparues = await marquerFichesDisparues(db, numerosFichesVus, new Date());

    await db
      .update(ingestionRun)
      .set({ termineA: new Date(), statut: "succes", nbNouvelles, nbModifiees, nbDisparues })
      .where(eq(ingestionRun.id, runId));
  } catch (erreur) {
    await db
      .update(ingestionRun)
      .set({ termineA: new Date(), statut: "echec", nbNouvelles, nbModifiees, nbDisparues })
      .where(eq(ingestionRun.id, runId));
    throw erreur;
  }

  return { runId, nbNouvelles, nbModifiees, nbDisparues };
}
