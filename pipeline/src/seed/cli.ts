import { chargerFichierEnv, loadEnv } from "../config/env.ts";
import { creerDb, creerPool } from "../db/client.ts";
import type { Db } from "../db/client.ts";
import { readFileSync } from "node:fs";
import { departement, enseigne, enseigneAlias, marque, marqueAlias, region, risque, risqueAlias, triage } from "../db/schema/index.ts";
import { slugifier } from "../ingest/slug.ts";
import { lireMarques } from "./marques.ts";
import { DEPARTEMENTS, REGIONS } from "../referentiel/territoires.ts";
import { and, eq, inArray } from "drizzle-orm";
import { ENSEIGNES, RISQUES } from "./donnees.ts";

// Alimente les référentiels curés. Idempotent : rejouable sans dupliquer.
// Ne crée jamais d'entité à partir des données source — uniquement à partir
// de cette liste explicitement revue à la main (piège n°5).
async function semerTerritoires(db: Db): Promise<void> {
  for (const r of REGIONS) {
    await db
      .insert(region)
      .values({ code: r.code, nom: r.nom, slug: slugifier(r.nom) })
      .onConflictDoUpdate({ target: region.code, set: { nom: r.nom, slug: slugifier(r.nom) } });
  }
  for (const d of DEPARTEMENTS) {
    // Slug préfixé du code : "guadeloupe" est à la fois une région et un département.
    const slug = slugifier(`${d.code} ${d.nom}`);
    await db
      .insert(departement)
      .values({ code: d.code, nom: d.nom, slug, regionCode: d.region })
      .onConflictDoUpdate({ target: departement.code, set: { nom: d.nom, slug, regionCode: d.region } });
  }
  console.log(`[seed] territoires : ${REGIONS.length} régions, ${DEPARTEMENTS.length} départements`);
}

async function semerMarques(db: Db): Promise<void> {
  const lignes = lireMarques(readFileSync(new URL("./marques.tsv", import.meta.url), "utf8"));
  const enseignes = new Map((await db.select({ id: enseigne.id, slug: enseigne.slug }).from(enseigne)).map((e) => [e.slug, e.id]));

  const slugs = new Set<string>();
  for (const l of lignes) {
    const enseigneId = l.enseigneSlug ? enseignes.get(l.enseigneSlug) : null;
    if (enseigneId === undefined) throw new Error(`marques.tsv : enseigne inconnue « ${l.enseigneSlug} » (${l.cle})`);
    const [ligne] = await db
      .insert(marque)
      .values({ nom: l.nom, slug: l.slug, enseigneId })
      .onConflictDoUpdate({ target: marque.slug, set: { nom: l.nom, enseigneId } })
      .returning({ id: marque.id });
    await db
      .insert(marqueAlias)
      .values({ valeurBrute: l.cle, marqueId: ligne!.id })
      .onConflictDoUpdate({ target: marqueAlias.valeurBrute, set: { marqueId: ligne!.id } });
    slugs.add(l.slug);
  }
  const cles = lignes.map((l) => l.cle);
  if (cles.length > 0) await db.delete(triage).where(and(eq(triage.typeAxe, "marque"), inArray(triage.valeurBrute, cles)));
  console.log(`[seed] marques : ${slugs.size} entités, ${lignes.length} alias (src/seed/marques.tsv)`);
}

async function semer(db: Db): Promise<void> {
  await semerTerritoires(db);
  let nbRisques = 0;
  let nbAliasRisque = 0;

  for (const definition of RISQUES) {
    const [ligne] = await db
      .insert(risque)
      .values({ libelle: definition.libelle, slug: definition.slug, famille: definition.famille })
      .onConflictDoUpdate({
        target: risque.slug,
        set: { libelle: definition.libelle, famille: definition.famille },
      })
      .returning({ id: risque.id });
    nbRisques++;

    for (const valeurBrute of definition.alias) {
      await db
        .insert(risqueAlias)
        .values({ valeurBrute, risqueId: ligne!.id })
        .onConflictDoUpdate({ target: risqueAlias.valeurBrute, set: { risqueId: ligne!.id } });
      nbAliasRisque++;
    }
  }

  let nbEnseignes = 0;
  let nbAliasEnseigne = 0;

  for (const definition of ENSEIGNES) {
    const [ligne] = await db
      .insert(enseigne)
      .values({ nom: definition.nom, slug: definition.slug, type: definition.type })
      .onConflictDoUpdate({ target: enseigne.slug, set: { nom: definition.nom, type: definition.type } })
      .returning({ id: enseigne.id });
    nbEnseignes++;

    for (const valeurBrute of definition.alias) {
      await db
        .insert(enseigneAlias)
        .values({ valeurBrute, enseigneId: ligne!.id })
        .onConflictDoUpdate({ target: enseigneAlias.valeurBrute, set: { enseigneId: ligne!.id } });
      nbAliasEnseigne++;
    }
  }

  // Les valeurs désormais résolues n'ont plus rien à faire dans la file.
  const valeursRisque = RISQUES.flatMap((d) => [...d.alias]);
  const valeursEnseigne = ENSEIGNES.flatMap((d) => [...d.alias]);
  if (valeursRisque.length > 0) {
    await db.delete(triage).where(and(eq(triage.typeAxe, "risque"), inArray(triage.valeurBrute, valeursRisque)));
  }
  if (valeursEnseigne.length > 0) {
    await db.delete(triage).where(and(eq(triage.typeAxe, "enseigne"), inArray(triage.valeurBrute, valeursEnseigne)));
  }

  console.log(`[seed] risques   : ${nbRisques} entités, ${nbAliasRisque} alias`);
  console.log(`[seed] enseignes : ${nbEnseignes} entités, ${nbAliasEnseigne} alias`);
  await semerMarques(db);
}

async function main(): Promise<void> {
  chargerFichierEnv();
  const env = loadEnv();
  const pool = creerPool(env);
  await semer(creerDb(pool));
  await pool.end();
}

main()
  .then(() => process.exit(0))
  .catch((erreur: unknown) => {
    console.error("[seed] échec :", erreur);
    process.exit(1);
  });
