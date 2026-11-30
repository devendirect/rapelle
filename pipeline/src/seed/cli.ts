import { chargerFichierEnv, loadEnv } from "../config/env";
import { creerDb, creerPool } from "../db/client";
import type { Db } from "../db/client";
import { enseigne, enseigneAlias, risque, risqueAlias, triage } from "../db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { ENSEIGNES, RISQUES } from "./donnees";

// Alimente les référentiels curés. Idempotent : rejouable sans dupliquer.
// Ne crée jamais d'entité à partir des données source — uniquement à partir
// de cette liste explicitement revue à la main (piège n°5).
async function semer(db: Db): Promise<void> {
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
  console.log("[seed] marques : aucune — à créer via la file de triage (longue traîne, cf. ANALYSE.md)");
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
