import { and, desc, eq, sql } from "drizzle-orm";
import { chargerFichierEnv, loadEnv } from "../config/env.ts";
import { creerDb, creerPool, type Db } from "../db/client.ts";
import {
  enseigne,
  enseigneAlias,
  marque,
  marqueAlias,
  risque,
  risqueAlias,
  triage,
  zoneAlias,
} from "../db/schema/index.ts";
import { normaliserValeur, type TypeAxe } from "../alias/engine.ts";
import { cleMarque } from "../alias/marque.ts";
import { slugifier } from "../ingest/slug.ts";

const AXES: readonly TypeAxe[] = ["marque", "enseigne", "risque", "zone"];

function estAxe(valeur: string): valeur is TypeAxe {
  return (AXES as readonly string[]).includes(valeur);
}

// Liste les valeurs non résolues, du plus fréquent au plus rare : c'est
// l'ordre dans lequel la curation a le meilleur rendement.
async function lister(db: Db, axe: TypeAxe | undefined, limite: number): Promise<void> {
  const lignes = await db
    .select()
    .from(triage)
    .where(axe ? eq(triage.typeAxe, axe) : undefined)
    .orderBy(desc(triage.nbOccurrences))
    .limit(limite);

  if (lignes.length === 0) {
    console.log("File de triage vide.");
    return;
  }

  const [{ total } = { total: 0 }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(triage)
    .where(axe ? eq(triage.typeAxe, axe) : undefined);

  console.log(`${lignes.length} valeur(s) affichée(s) sur ${total} en attente\n`);
  for (const ligne of lignes) {
    console.log(`${String(ligne.nbOccurrences).padStart(6)}  [${ligne.typeAxe}]  ${ligne.valeurBrute}`);
  }
}

/**
 * Rattache une valeur brute à une entité, en la créant si le slug est inconnu.
 * La création est explicite et manuelle : c'est exactement la garantie posée
 * par le piège n°5 — l'ingestion, elle, n'en crée jamais.
 */
async function rattacher(db: Db, axe: TypeAxe, valeurBrute: string, slug: string, nom: string): Promise<void> {
  // Les marques sont indexées par leur clé de regroupement, comme dans le triage.
  const valeurNormalisee = axe === "marque" ? cleMarque(valeurBrute) : normaliserValeur(valeurBrute);
  const slugFinal = slugifier(slug);

  if (axe === "zone") {
    // Pour une zone, le « slug » est une liste de codes département : "01" ou "57,54".
    const codes = slug.split(",").map((c) => c.trim().toUpperCase()).filter((c) => c.length > 0);
    await db.delete(zoneAlias).where(eq(zoneAlias.valeurBrute, valeurNormalisee));
    await db.insert(zoneAlias).values(codes.map((departementCode) => ({ valeurBrute: valeurNormalisee, departementCode })));
    await db.delete(triage).where(and(eq(triage.typeAxe, axe), eq(triage.valeurBrute, valeurNormalisee)));
    console.log(`"${valeurNormalisee}" rattachée aux départements ${codes.join(", ")} — retirée de la file.`);
    console.log("Toutes les fiches seront redérivées à la prochaine ingestion (empreinte des alias modifiée).");
    return;
  }

  if (axe === "marque") {
    const [entite] = await db
      .insert(marque)
      .values({ nom, slug: slugFinal })
      .onConflictDoUpdate({ target: marque.slug, set: { nom } })
      .returning({ id: marque.id });
    await db
      .insert(marqueAlias)
      .values({ valeurBrute: valeurNormalisee, marqueId: entite!.id })
      .onConflictDoUpdate({ target: marqueAlias.valeurBrute, set: { marqueId: entite!.id } });
  } else if (axe === "enseigne") {
    const [entite] = await db
      .insert(enseigne)
      .values({ nom, slug: slugFinal, type: "enseigne" })
      .onConflictDoUpdate({ target: enseigne.slug, set: { nom } })
      .returning({ id: enseigne.id });
    await db
      .insert(enseigneAlias)
      .values({ valeurBrute: valeurNormalisee, enseigneId: entite!.id })
      .onConflictDoUpdate({ target: enseigneAlias.valeurBrute, set: { enseigneId: entite!.id } });
  } else {
    const [entite] = await db
      .insert(risque)
      .values({ libelle: nom, slug: slugFinal })
      .onConflictDoUpdate({ target: risque.slug, set: { libelle: nom } })
      .returning({ id: risque.id });
    await db
      .insert(risqueAlias)
      .values({ valeurBrute: valeurNormalisee, risqueId: entite!.id })
      .onConflictDoUpdate({ target: risqueAlias.valeurBrute, set: { risqueId: entite!.id } });
  }

  await db.delete(triage).where(and(eq(triage.typeAxe, axe), eq(triage.valeurBrute, valeurNormalisee)));
  console.log(`"${valeurNormalisee}" rattachée à ${axe}/${slugFinal} — retirée de la file.`);
  console.log("Toutes les fiches seront redérivées à la prochaine ingestion (empreinte des alias modifiée).");
}

const AIDE = `Usage :
  pnpm run triage:list [axe] [limite]
      Liste les valeurs non résolues (axe : marque | enseigne | risque | zone).

  pnpm run triage:assign <axe> <valeur brute> <slug> <nom affiché>
      Rattache une valeur brute à une entité, créée si nécessaire.

Exemples :
  pnpm run triage:assign enseigne "monop'" monoprix "Monoprix"
  pnpm run triage:assign zone "thionville 57" 57 -`;

async function main(): Promise<void> {
  chargerFichierEnv();
  const env = loadEnv();
  const pool = creerPool(env);
  const db = creerDb(pool);

  const [commande, ...args] = process.argv.slice(2);

  try {
    if (commande === "list") {
      const axe = args[0] && estAxe(args[0]) ? args[0] : undefined;
      const limite = Number(args[axe ? 1 : 0] ?? 50);
      await lister(db, axe, Number.isFinite(limite) && limite > 0 ? limite : 50);
    } else if (commande === "assign") {
      const [axe, valeurBrute, slug, nom] = args;
      if (!axe || !estAxe(axe) || !valeurBrute || !slug || !nom) {
        console.error(AIDE);
        process.exitCode = 1;
        return;
      }
      await rattacher(db, axe, valeurBrute, slug, nom);
    } else {
      console.log(AIDE);
    }
  } finally {
    await pool.end();
  }
}

main().catch((erreur: unknown) => {
  console.error("[triage] échec :", erreur);
  process.exit(1);
});
